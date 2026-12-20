import pathlib,json,hashlib,sys
if len(sys.argv)!=3:
 raise SystemExit('Usage: python integrations/build_decision_worker.py <unpacked-approved-rc> <output-js>')
r=pathlib.Path(sys.argv[1])
out=pathlib.Path(sys.argv[2])
manifest={}
for line in (r/'SHA256SUMS').read_text().splitlines():
 digest,name=line.split(maxsplit=1)
 manifest[name.lstrip('*')]=digest

files=['dpdi-work/decision.cjs','dpdi-work/quantitative.cjs','dpdi-work/input.cjs','dpdi-work/paths.cjs','dpdi-work/technical.cjs','dpv2-work/analyst/lifecycle.cjs','dpv2-work/integration/context.cjs','dpv2-work/integration/engine.cjs','dpv2-work/structure/structure.cjs','dpv2-work/volume/events.cjs','dpv2-work/strike/index.cjs','dpv52-tai/comparator/prior/candidates/technical-v2.cjs','dpv52-tai/comparator/prior/frozen/assets/js/exchange-calendar.js','dpv52-tai/comparator/prior/frozen/v9-engine-refactor.js']+[str(p.relative_to(r)) for p in (r/'dpv52-tai/tai').rglob('*.cjs')]
data={}
for f in files:
 raw=(r/f).read_bytes()
 if hashlib.sha256(raw).hexdigest()!=manifest.get(f):raise ValueError('Frozen module mismatch: '+f)
 s=raw.decode('utf-8')
 # Pack as browser-worker modules. Only replace host-specific integrity I/O;
 # original source bytes are checked against the approved package manifest before packing.
 if f=='dpdi-work/input.cjs':
  a=s.index('for (const [file,want]');b=s.index('const calendar=',a);s=s[:a]+s[b:]
  a=s.index('  return crypto.createHash');b=s.index('\n}',a);s=s[:a]+'  return fingerprint;'+s[b:]
 if f=='dpdi-work/technical.cjs':
  a=s.index('    if(!verified){');b=s.index('    return require(',a);s=s[:a]+s[b:]
 if f=='dpv52-tai/tai/engine.cjs':
  a=s.index('for(const [f,h]');b=s.index('const C=',a);s=s[:a]+s[b:]
 # Production-only calendar admission: the 2027 research cutoff stays in the
 # archived source. Remove only the experimental upper year cutoff in
 # production; the shared verified production exchange calendar is authoritative.
 # Dated research-strike modules stay frozen.
 if f in ['dpdi-work/decision.cjs','dpdi-work/input.cjs','dpv2-work/analyst/lifecycle.cjs','dpv2-work/structure/structure.cjs','dpv2-work/volume/events.cjs','dpv52-tai/tai/engine.cjs','dpv52-tai/tai/modules/volume.cjs']:
  for cut in ["&&x<'2027-01-01'","&&d<'2027-01-01'","||d>='2027-01-01'","||d>='2027'","||s>='2027'","||b.date>='2027-01-01'","||opts.asOf>='2027-01-01'"]:
   s=s.replace(cut,'')
  s=s.replace('pre-2027','calendar-supported')
 # Production-only feed admission: recognize verified IEX independently;
 # retain the SIP-only dated research path and the archived input contracts.
 if f=='dpdi-work/input.cjs':
  s=s.replace("feed!=='sip'","!['sip','iex'].includes(feed)").replace('completed split-consistent SIP market-session data','completed split-consistent SIP or IEX market-session data')
 if f=='dpdi-work/quantitative.cjs':
  s=s.replace("historySource:'Alpaca SIP daily'","historySource:'Alpaca '+feed.toUpperCase()+' daily'")
 if f=='dpv52-tai/tai/engine.cjs':
  s=s.replace("s.feed!=='sip'","(dated?s.feed!=='sip':!['sip','iex'].includes(s.feed))")
  s=s.replace('split-consistent SIP series','split-consistent verified provider series')
  s=s.replace("source='Alpaca SIP daily',reason=E.historyProblem(b,now,s.ticker,'SIP',null)","source='Alpaca '+s.feed.toUpperCase()+' daily',reason=E.historyProblem(b,now,s.ticker,s.feed.toUpperCase(),null)")
 if f=='dpv2-work/integration/engine.cjs':
  s=s.replace("issue:s.issue, source, frozenProduction","issue:s.issue, source:s.feed==='sip'?source:'completed split-IEX daily OHLC, single exchange', frozenProduction")
  s=s.replace("E.historyProblem(bars, now, s.ticker, 'SIP', null)","E.historyProblem(bars, now, s.ticker, s.feed.toUpperCase(), null)")
 data['/'+f]=s
header="""/* Decision Intelligence V1 — browser-only isolated worker.
 * Frozen approved 2026-12-19 package: SHA256SUMS verified before packaging.
 * Node filesystem/hash checks replaced by build-time checks and Web Crypto in this worker.
 * Production date guards defer to the shared verified exchange calendar, not historical research access.
 * No provider credentials, requests, persistence, research receipts or feedback into market engine.
 */
'use strict';
const process={env:{}},global=globalThis;
importScripts('exchange-calendar.js');
const productionCalendar=globalThis.dpExchange;
let fingerprint='';
const modules=Object.create(null),cache=Object.create(null);
const normalize=s=>{const parts=[];for(const p of s.split('/')){if(!p||p==='.')continue;if(p==='..')parts.pop();else parts.push(p);}return '/'+parts.join('/');};
const dirname=s=>s.slice(0,s.lastIndexOf('/'))||'/';
const path={join:(...p)=>normalize(p.join('/')),resolve:(...p)=>normalize(p.join('/'))};
function load(id){
 if(id==='/dpv52-tai/comparator/prior/frozen/assets/js/exchange-calendar.js')return productionCalendar;
 if(id==='node:path')return path;
 if(id==='node:fs'||id==='node:crypto')return Object.freeze({});
 if(cache[id])return cache[id].exports;
 if(!modules[id])throw Error('Unknown packaged module');
 const m={exports:{}};cache[id]=m;
 const req=p=>load(p.startsWith('node:')?p:normalize(p.startsWith('/')?p:dirname(id)+'/'+p));
 modules[id](req,m,m.exports,dirname(id));return m.exports;
}
"""
tail="""
const {calendar}=load('/dpdi-work/input.cjs');
const {runQuantitative}=load('/dpdi-work/quantitative.cjs');
const {runTechnical}=load('/dpdi-work/technical.cjs');
const {combine}=load('/dpdi-work/decision.cjs');
async function evaluateLive(payload){
 const {ticker,issue,expiry,rows,now,feed}=payload;
 if(!['sip','iex'].includes(feed))throw Error('Verified Alpaca SIP or IEX history is required.');
 if(!Number.isSafeInteger(now)||Math.abs(Date.now()-now)>120000||calendar.session(calendar.state(now)?.day)===null)throw Error('Current exchange calendar coverage or capture freshness unavailable.');
 if(!Array.isArray(rows)||rows.length<61||rows.length>750||issue!==calendar.expectedCompleted(now,1)?.[0]||now-calendar.closeTime(issue)<60000||!calendar.inspectRecent(rows,now,rows.length).ok)throw Error('Latest completed exchange history unavailable.');
 const input={ticker,issue,expiry,feed,adjustment:'split',atCompletedClose:true,bars:rows};
 const tuple=rows.map(b=>[b.date,b.open,b.high,b.low,b.close,b.volume??null,b.symbol??null,b.ticker??null,b.feed??null,b.adjustment??null,b.basisId??null]);
 fingerprint=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify([ticker,issue,feed,'split',tuple])))),b=>b.toString(16).padStart(2,'0')).join('');
 const q=runQuantitative(input),t=runTechnical(input),decision=combine(q,t);
 return {decision,meta:{expiry,feed,source:'Alpaca '+feed.toUpperCase()+' daily · completed close'+(feed==='iex'?' · single exchange':'')}};
}
let started=false;
globalThis.onmessage=async ({data})=>{
 if(started)return;started=true;
 try{globalThis.postMessage({id:data.id,ok:true,result:await evaluateLive(data.input)});}
 catch(e){globalThis.postMessage({id:data.id,ok:false,reason:String(e.message||'Technical context unavailable.').slice(0,240)});}
};
"""
out.write_text(header+''.join('modules['+json.dumps(k)+']=(require,module,exports,__dirname)=>{\n'+v+'\n};\n' for k,v in data.items())+tail)
