'use strict';
// Dedicated market-data verification producer. No production accounts, writes or provider calls at import.
const {frozen,validateBatch,ENGINE,CUTOFF,hash}=require('./score.cjs');
const {adapter,OBS,EVID}=require('./cloud-runner.cjs');
const fs=require('node:fs');
const iso=t=>new Date(t).toISOString();
const day=t=>iso(t).slice(0,10),dateOK=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d+'T00:00:00Z'))&&day(Date.parse(d+'T00:00:00Z'))===d;
const validTicker=s=>typeof s==='string'&&/^[A-Z0-9][A-Z0-9.-]{0,14}$/.test(s);
const px=['open','high','low','close'],same=(a,b)=>a&&b&&px.every(k=>a[k]===b[k]);
const valid=b=>px.every(k=>Number.isFinite(b[k])&&b[k]>0)&&b.high>=Math.max(b.open,b.close)&&b.low<=Math.min(b.open,b.close);
const fail=(code,fatal=false)=>Object.assign(Error(code),{code,fatal});
const pause=ms=>new Promise(r=>setTimeout(r,ms));
const format=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
function range(C,from,to,asOf){
 if(!dateOK(from)||!dateOK(to)||from>to||to>CUTOFF||C.closeTime(to)>asOf)throw fail('invalid-window',true);
 const dates=[];for(let t=Date.parse(from+'T00:00:00Z');t<=Date.parse(to+'T00:00:00Z');t+=86400000){const d=day(t);if(C.session(d)===null)throw fail('unknown-session',true);if(C.session(d))dates.push(d);}
 if(dates[0]!==from||dates.at(-1)!==to)throw fail('invalid-session',true);return dates;
}
function canonical(rows,ticker,dates){
 if(!Array.isArray(rows))throw fail('malformed-bars');
 const m=new Map();for(const b of rows){
  if(!valid(b)||!dateOK(b.date)||!dates.includes(b.date)||m.has(b.date))throw fail('invalid-bar');
  m.set(b.date,{symbol:ticker,date:b.date,open:b.open,high:b.high,low:b.low,close:b.close});
 }
 // Missing dates remain missing rather than bridging a gap.
 return dates.filter(d=>m.has(d)).map(d=>m.get(d));
}
function dailyDate(t,C,provider){
 if(!Number.isFinite(t))throw fail('bad-timestamp');
 if(provider==='finnhub'&&t%86400000===0)return day(t);
 if(format.format(t)!=='00:00:00')throw fail('unverified-daily-timestamp');
 return C.state(t).day;
}
function providers({alpacaId,alpacaSecret,finnhubToken,C,fetcher=fetch,sleep=pause,clock=Date.now,minInterval=1100}){
 if(!alpacaId||!alpacaSecret||!finnhubToken)throw fail('missing-research-credentials',true);
 let next=0,requests=0;
 async function get(host,path,params,headers){
  for(let i=0;i<3;i++){
   const t=clock(),at=Math.max(t,next);next=at+minInterval;if(at>t)await sleep(at-t);
   if(++requests>2000)throw fail('request-budget-exhausted',true);
   let r;try{r=await fetcher(host+path+'?'+new URLSearchParams(params),{headers,signal:AbortSignal.timeout(20000),redirect:'error'});}catch{if(i===2)throw fail('provider-network');await sleep(1000*2**i);continue;}
   if(r.status===401||r.status===403)throw fail('provider-entitlement-or-auth',true);
   if(r.ok){try{return await r.json();}catch{throw fail('provider-invalid-json');}}
   if(i===2||!(r.status===429||r.status>=500))throw fail('provider-http-'+r.status);
   const retry=Number(r.headers?.get('retry-after'));await sleep(Math.max(1000*2**i,Number.isFinite(retry)?Math.min(30,retry)*1000:0));
  }
 }
 const aHeaders={'APCA-API-KEY-ID':alpacaId,'APCA-API-SECRET-KEY':alpacaSecret},fHeaders={'X-Finnhub-Token':finnhubToken};
 return {
  get requests(){return requests;},
  async alpaca(ticker,from,to,dates){
   if(!validTicker(ticker)||to>CUTOFF)throw fail('invalid-symbol-window',true);
   const p={timeframe:'1Day',start:from+'T00:00:00Z',end:to+'T23:59:59Z',adjustment:'split',feed:'sip',limit:'10000',sort:'asc',asof:to},rows=[],seen=new Set();
   for(let i=0;i<5;i++){
    const j=await get('https://data.alpaca.markets','/v2/stocks/'+encodeURIComponent(ticker)+'/bars',p,aHeaders);
    if(!j||j.symbol!==ticker||!Array.isArray(j.bars))throw fail('malformed-alpaca');
    for(const b of j.bars)rows.push({date:dailyDate(Date.parse(b.t),C,'alpaca'),open:b.o,high:b.h,low:b.l,close:b.c});
    if(!j.next_page_token)return canonical(rows,ticker,dates);
    if(typeof j.next_page_token!=='string'||seen.has(j.next_page_token))throw fail('invalid-pagination');
    seen.add(j.next_page_token);p.page_token=j.next_page_token;
   }throw fail('pagination-limit');
  },
  async finnhub(ticker,from,to,dates){
   if(!validTicker(ticker)||to>CUTOFF)throw fail('invalid-symbol-window',true);
   const j=await get('https://finnhub.io','/api/v1/stock/candle',{symbol:ticker,resolution:'D',from:String(Date.parse(from+'T00:00:00Z')/1000),to:String(Date.parse(to+'T23:59:59Z')/1000)},fHeaders);
   if(j?.s==='no_data')return [];
   if(j?.s!=='ok'||!Array.isArray(j.t)||!['o','h','l','c'].every(k=>Array.isArray(j[k])&&j[k].length===j.t.length))throw fail('malformed-finnhub');
   return canonical(j.t.map((t,i)=>({date:dailyDate(t*1000,C,'finnhub'),open:j.o[i],high:j.h[i],low:j.l[i],close:j.c[i]})),ticker,dates);
  },
  async splits(ticker,from,to){
   if(!validTicker(ticker)||to>CUTOFF)throw fail('invalid-symbol-window',true);
   const j=await get('https://finnhub.io','/api/v1/stock/split',{symbol:ticker,from,to},fHeaders);
   if(!Array.isArray(j)||j.some(x=>!dateOK(x.date)||x.date<from||x.date>to||x.symbol&&x.symbol!==ticker))throw fail('malformed-split-review');
   return j.map(x=>x.date).sort();
  }
 };
}
function evidenceName(a,record){
 return EVID+a.record.issueSession+'/'+a.sha256+'/'+record.asOf.replace(/:/g,'-')+'-'+hash(record)+'.json';
}
async function produce({storage,observationBucket,evidenceBucket,universe,C,source,asOf=Date.now(),dryRun=true}){
 if(hash(universe)!=='13a18d060cc6660c8dc4e3c1cfabb2fab0cf95932c36727a99365b1c01f7f798')throw fail('manifest-mismatch',true);
 if(observationBucket===evidenceBucket||![observationBucket,evidenceBucket].every(b=>typeof b==='string'&&/^[a-z0-9][a-z0-9._-]{1,220}[a-z0-9]$/.test(b)))throw fail('separate-evidence-bucket-required',true);
 const today=C.state(asOf).day;
 if(!today||today>CUTOFF||today<'2026-12-01')return {status:'outside-pilot',requests:0};
 // Late-session finalization buffer. At 21:00 ET the normal closing bar is at least five hours old.
 const through=C.expectedCompleted(asOf-5*3600000,1)?.[0];
 if(!through||through>CUTOFF)return {status:'no-completed-session',requests:0};
 const names=(await storage.list(observationBucket,OBS)).filter(n=>typeof n==='string'&&n.startsWith(OBS)&&/^\d{2}\.json\.gz$/.test(n.slice(OBS.length))&&n.slice(-18,-8)<=through).sort();
 if(new Set(names).size!==names.length)throw fail('duplicate-archive',true);
 const batches=[],requests=new Map(),perBatch=new Map();
 for(const name of names){
  const a=validateBatch(await storage.read(observationBucket,name,64*1024*1024),{C,universe});
  if(name!=='observations/v1/'+ENGINE+'/'+a.record.issueSession+'.json.gz'||a.record.issueSession>through)throw fail('archive-name-mismatch',true);
  batches.push(a);perBatch.set(a.sha256,{rows:[],captured:0,unavailable:0,failures:{}});
  for(const v of a.record.results){
   if(v.status!=='captured')continue;
   perBatch.get(a.sha256).captured++;
   const existing=requests.get(v.ticker)||{from:v.snapshot.record.lastSession,origins:[]};
   if(v.snapshot.record.lastSession<existing.from)existing.from=v.snapshot.record.lastSession;
   existing.origins.push({a,v});requests.set(v.ticker,existing);
  }
 }
 function reject(a,code){const p=perBatch.get(a.sha256);p.unavailable++;p.failures[code]=(p.failures[code]||0)+1;}
 // One fetch per provider/symbol for all matured archives. Do not write any evidence on entitlement failures.
 for(const [ticker,r] of requests){
  try{
   const dates=range(C,r.from,through,asOf),primary=await source.alpaca(ticker,r.from,through,dates),independent=await source.finnhub(ticker,r.from,through,dates),splits=await source.splits(ticker,r.from,through);
   const pm=new Map(primary.map(b=>[b.date,b])),im=new Map(independent.map(b=>[b.date,b]));
   for(const {a,v} of r.origins){
    const from=v.snapshot.record.lastSession,anchor=v.history.at(-1),events=splits.filter(d=>d>=from);
    if(events.length){reject(a,'split-event');continue;}
    if(!same(anchor,pm.get(from))||!same(anchor,im.get(from))){reject(a,'anchor-mismatch');continue;}
    // Preserve only the contiguous, independently matching prefix of completed outcomes.
    const accepted=[];for(const d of dates.filter(d=>d>=from)){const p=pm.get(d),q=im.get(d);if(!same(p,q))break;accepted.push(d);}
    if(accepted.length<2){reject(a,'no-corroborated-outcome');continue;}
    const end=accepted.at(-1);
    perBatch.get(a.sha256).rows.push({ticker,batchSha256:a.sha256,snapshotSha256:v.snapshot.sha256,primary:{source:'Alpaca SIP',adjustment:'split',bars:accepted.map(d=>pm.get(d))},independent:{source:'Finnhub',adjustment:'split',bars:accepted.map(d=>im.get(d))},actionReview:{source:'independent corporate-action review',from,through:end,splitEvents:[],provider:'Finnhub stock split',checkedThrough:through}});
   }
  }catch(e){if(e.fatal)throw e;for(const {a} of r.origins)reject(a,e.code||'unexpected-provider-failure');}
 }
 let captured=0,verified=0,unavailable=0,written=0;const failures={};
 for(const a of batches){
  const p=perBatch.get(a.sha256),record={schema:1,producer:'dual-provider-v1',engineCommit:ENGINE,batchSha256:a.sha256,issueSession:a.record.issueSession,asOf:iso(asOf),through,captured:p.captured,unavailable:p.unavailable,failures:p.failures,rows:p.rows};
  captured+=p.captured;verified+=p.rows.length;unavailable+=p.unavailable;for(const [k,v] of Object.entries(p.failures))failures[k]=(failures[k]||0)+v;
  if(!dryRun){await storage.create(evidenceBucket,evidenceName(a,record),Buffer.from(JSON.stringify({record,sha256:hash(record)})));written++;}
 }
 return {status:dryRun?'dry-run':'evidence-created',through,batches:batches.length,symbols:requests.size,captured,verified,unavailable,failures,requests:source.requests??null,written};
}
if(require.main===module){
 try{
  const e=process.env,{E,C}=frozen(e.FROZEN_VALIDATION_ROOT),universe=JSON.parse(fs.readFileSync(e.VALIDATION_UNIVERSE,'utf8'));
  if(!e.OBSERVATION_BUCKET||!e.EVIDENCE_BUCKET||e.EVIDENCE_BUCKET===e.OBSERVATION_BUCKET)throw fail('separate-evidence-bucket-required',true);
  produce({storage:adapter(),observationBucket:e.OBSERVATION_BUCKET,evidenceBucket:e.EVIDENCE_BUCKET,universe,C,source:providers({alpacaId:e.ALPACA_RESEARCH_ID,alpacaSecret:e.ALPACA_RESEARCH_SECRET,finnhubToken:e.FINNHUB_RESEARCH_TOKEN,C}),dryRun:e.ENABLE_EVIDENCE_WRITES!=='true'}).then(x=>console.log(JSON.stringify(x))).catch(e=>{console.error('evidence job failed: '+(e.code||'internal'));process.exitCode=1;});
 }catch{console.error('evidence configuration invalid');process.exitCode=1;}
}
module.exports={produce,providers,evidenceName,range};
