#!/usr/bin/env python3
"""Cold selection pipeline, disjoint synthetic issuer values; real local app and worker.
Run inside a network-disconnected namespace; routes serve only local source and fixtures.
No account, live provider, quote, credential or holdout data. Browser timing is descriptive.
"""
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright
import argparse, hashlib, json, os, re, subprocess, time

P=argparse.ArgumentParser();P.add_argument('baseline',type=Path);P.add_argument('candidate',type=Path);P.add_argument('--pairs',type=int,default=4);P.add_argument('--output',type=Path,required=True);P.add_argument('--functional-only',action='store_true');P.add_argument('--aa',type=int,default=0);A=P.parse_args()
# Hard network separation is a prerequisite, not just request interception.
assert all(line.split(':')[0].strip()=='lo' for line in Path('/proc/net/dev').read_text().splitlines()[2:]),'run with unshare --user --map-root-user --net'
assert all(line.split()[0] in ('Iface','lo') for line in Path('/proc/net/route').read_text().splitlines() if line.strip()),'unexpected IPv4 route'
assert all(line.split()[-1]=='lo' for line in Path('/proc/net/ipv6_route').read_text().splitlines() if line.strip()),'unexpected IPv6 route'
root=A.baseline.resolve(); frozen='2026-12-14T15:00:00Z'
# Make fixtures from the public frozen calendar before timing, not from the tested browser.
dates=json.loads(subprocess.check_output(['node','-e',f'const c=require({json.dumps(str(root / "assets/js/exchange-calendar.js"))});console.log(JSON.stringify(c.expectedCompleted(Date.parse({json.dumps(frozen)}),750)))'],text=True))
tickers={s:i for i,s in enumerate(['COLD1','COLD2','COLD3','SLOW1','COLD4','COLD5'],1)}
series={}
import math
for s,k in tickers.items():
    n=750 if k==1 else 210
    rs=[dict(date=d,open=k*100+.03*i+5*math.sin(i/5)+1.5*math.sin(i*1.7),volume=k*1000000+i,symbol=s,feed='IEX') for i,d in enumerate(dates[-n:])]
    for b in rs: b.update(high=b['open']+1,low=b['open']-1,close=b['open'])
    series[s]=rs
synthetic={s:{'n':len(rows),'first':rows[0]['close'],'last':rows[-1]['close'],'volume':rows[0]['volume']} for s,rows in series.items()}
base_mock="""
const testUser={uid:'mock',email:'demo@example.test',getIdToken:async()=> 'mock-id-token'};
const testAuth={currentUser:testUser,onAuthStateChanged(fn){setTimeout(()=>fn(testUser),80)}};
const testRef={on(k,fn){setTimeout(()=>fn({val:()=>null}),20)},child(){return this},off(){},set(){return Promise.resolve()}};
window.firebase={initializeApp(){},auth:()=>testAuth,database:()=>({ref(){return testRef},goOffline(){},goOnline(){}})};
"""
trace="""(()=>{
 window.trace=[];window.mark=(k,fields={})=>trace.push({k,at:performance.now(),...fields});
 window.armed=false;Date.now=()=>Date.parse('2026-12-14T15:00:00Z');
 const rawFetch=fetch, rawJSON=Response.prototype.json;
 window.fetch=async (u,o)=>{
   const route=String(u).split('/').pop(),b=JSON.parse(o?.body||'{}'),s=b.target||b.symbols?.[0]||'';
   const use=armed&&['market','finn-quotes','finn-search','finn-earnings','finn-valuation','intraday'].includes(route);
   if(use)mark('fetch-start',{route,s});
   const wait=armed?(route==='market'?(s==='SLOW1'?420:180):route==='finn-quotes'?(s==='COLD2'?360:120):route==='finn-search'?60:route==='finn-earnings'?250:30):80;
   await new Promise(r=>setTimeout(r,wait));
   // Deliberately simulate an old uncancellable response, while keeping real
   // app identity/sequence checks unchanged. No live network is reachable.
   if(armed&&route==='market'&&s==='SLOW1')o={...o,signal:undefined};
   if(use)mark('fetch-dispatch',{route,s});
   try{const r=await rawFetch(u,o);if(use){r._trace={route,s};mark('fetch-response',{route,s});}return r;}
   catch(e){if(use)mark('fetch-rejected',{route,s});throw e;}
 };
 Response.prototype.json=async function(...args){const f=this._trace,t=performance.now(),r=await rawJSON.apply(this,args);if(f)mark('json-finish',{...f,ms:performance.now()-t});return r;};
 const W=Worker;
 window.Worker=class extends W{constructor(...args){super(...args);if(armed)mark('worker-new');this.jobs=new Map();this.addEventListener('message',e=>{const x=this.jobs.get(e.data.id);if(x){mark('worker-result',{s:x.s,ms:performance.now()-x.t,ok:e.data.ok,spot:e.data.snapshot?.spot,basis:e.data.snapshot?.priceBasis});this.jobs.delete(e.data.id)}})}postMessage(m,...others){if(armed){mark('worker-post',{s:m.input?.ticker||'',rows:m.dataset?.bars?.length??0});this.jobs.set(m.id,{s:m.input?.ticker,t:performance.now()})}return super.postMessage(m,...others)}};
 new PerformanceObserver(l=>{if(armed)for(const e of l.getEntries())mark('longtask',{start:e.startTime,ms:e.duration});}).observe({type:'longtask'});
})()"""
check_js="""async({values,functional})=>{
 const sleep=ms=>new Promise(r=>setTimeout(r,ms)),frame=()=>new Promise(r=>requestAnimationFrame(r));
 const assert=(yes,why)=>{if(!yes)throw Error(why+' '+JSON.stringify(trace.slice(-20)))};
 const selected=()=>document.querySelector('#paTarget').value;
 const marker=()=>document.querySelector('#dpStockTitle').textContent;
 const sig=()=>Object.fromEntries(['dpStockTitle','dpStockPrice','dpStockChange','dpLevelBasis','v113Support','v113Resistance','v114SupportSecondary','v114ResistanceSecondary','v116SupportMid','v116ResistanceMid','v115SupportMajor','v115ResistanceMajor','dpSL-put-0','dpSL-put-1','dpSL-put-2','dpSL-call-0','dpSL-call-1','dpSL-call-2','dpTIRSI','dpTIATR','dpTIMACD','dpTISMA','dpTITrend'].map(k=>[k,document.getElementById(k)?.textContent]));
 const rawSync=DPPriceChart.sync;
 const snapshots=[];
 DPPriceChart.sync=function(s){const t=performance.now();rawSync(s);const v=values[s.ticker];if(armed){const x={ticker:s.ticker,n:s.history?.length||0,first:s.history?.[0]?.close??null,last:s.history?.at(-1)?.close??null,volume:s.history?.[0]?.volume??null,price:s.quote?.price??null,levels:!!s.levels?.support?.length};mark('chart-sync',{...x,ms:performance.now()-t});snapshots.push(x)}if(v&&s.history?.length){assert(s.history.length===v.n&&s.history[0].symbol===s.ticker&&s.history[0].close===v.first&&s.history.at(-1).close===v.last&&s.history[0].volume===v.volume,'wrong history for '+s.ticker);}if(v&&s.quote)assert(s.quote.price===v.last&&s.quote.symbol===s.ticker,'wrong quote for '+s.ticker);};
 const rawEngine=DPV9.technicalSnapshot;
 DPV9.technicalSnapshot=function(input,...args){const t=performance.now(),out=rawEngine(input,...args);if(armed)mark('sync-engine',{s:input?.ticker||'',rows:input?.bars?.length||0,ms:performance.now()-t});return out;};
 const start=()=>{trace.length=0;snapshots.length=0;armed=true;};
 document.querySelector('[data-pc-period="1Y"]').click();await frame();await sleep(120);start();
 async function choose(t){
   const value=values[t],at=performance.now(),eventsAt=trace.length,old=snapshots.length;
   mark('select',{s:t});dpResearchSelect(t);const returnMs=performance.now()-at;
   for(let i=0;i<600;i++){
    if(snapshots.slice(old).some(s=>s.ticker===t&&s.n===value.n&&s.price===value.last&&s.levels)&&trace.slice(eventsAt).some(e=>e.k==='worker-result'&&e.s===t&&e.basis==='Live Finnhub price'&&e.spot===value.last)&&selected()===t&&!document.querySelector('#paFetch').disabled&&document.querySelector('#dpLevelBasis').textContent.includes('validated quote'))break;
    await frame();
   }
   assert(selected()===t&&!document.querySelector('#paFetch').disabled,'selection incomplete: '+t);
   const newSnaps=snapshots.slice(old);
   assert(newSnaps.some(s=>s.ticker===t&&s.n===value.n&&s.price===value.last&&s.levels),'missing usable chart and levels: '+t);
   const frameMs=performance.now()-at;
   // Complete pending scheduled/queued analysis and allow display-only valuation.
   await sleep(900);await frame();
   const ev=trace.slice(eventsAt),first=(k,f)=>{const x=ev.find(e=>e.k===k&&f(e));return x?x.at-at:null};
   const firstChart=first('chart-sync',x=>x.ticker===t&&x.n===value.n),firstQuote=first('chart-sync',x=>x.ticker===t&&x.price===value.last),firstBoth=first('chart-sync',x=>x.ticker===t&&x.n===value.n&&x.price===value.last),firstLevels=first('chart-sync',x=>x.ticker===t&&x.n===value.n&&x.price===value.last&&x.levels);
   const firstLiveWorker=first('worker-result',x=>x.s===t&&x.basis==='Live Finnhub price'&&x.spot===value.last);assert(firstLiveWorker!==null,'missing verified live worker result');
   const events=ev.filter(e=>['fetch-start','fetch-response','json-finish'].includes(e.k)&&e.s===t);
   return {s:t,returnMs,firstChart,firstQuote,firstBoth,firstLevels,firstLiveWorker,frameMs,signature:sig(),fetches:events.map(e=>({k:e.k,route:e.route,ms:e.at-at,...(e.ms===undefined?{}:{parseMs:e.ms})})),syncEngine:ev.filter(e=>e.k==='sync-engine').map(e=>({s:e.s,rows:e.rows,ms:e.ms})),worker:ev.filter(e=>e.k.startsWith('worker')).map(e=>({...e,at:e.at-at})),chartSync:ev.filter(e=>e.k==='chart-sync').map(e=>({...e,at:e.at-at})),raw:ev.map(e=>({...e,at:e.at-at}))};
 }
 const out=[];out.push(await choose('COLD1'));out.push(await choose('COLD2'));out.push(await choose('COLD1'));
 if(functional){
   // Different requested symbols while the prior aborted response can still arrive.
   mark('select',{s:'SLOW1'});dpResearchSelect('SLOW1');await sleep(40);out.push(await choose('COLD3'));
   const old=trace.filter(e=>e.k==='chart-sync'&&e.ticker==='SLOW1'&&e.n);assert(!old.length,'superseded history displayed');
   out.push(await choose('COLD3')); // same-symbol remains the original reset behavior
   document.querySelector('#earnOpen').click();await sleep(100);out.push(await choose('COLD4'));
   assert(document.querySelector('#fiHeaderTicker').textContent==='COLD4','popup ticker stale');
   document.querySelector('#earnClose')?.click();
   // Real manual input must clear previous charts and quote synchronously.
   const field=document.querySelector('#paTarget');field.value='COLD5';field.dispatchEvent(new Event('input'));assert(!marker(),'manual typing left selected header');
   await frame();assert(!snapshots.at(-1).ticker&&!snapshots.at(-1).n,'manual typing left previous history');
   v105FinnEnabled=false;dpResearchSelect('COLD5');await frame();assert(!marker()&&document.querySelector('#paMarketStatus').textContent.includes('Connect Finnhub'),'disconnected selection left stale title');
 }
 return {out,trace,final:selected()};
}"""

def run(browser,path,block,order,functional):
    root=Path(path).resolve();errors=[];requests=[];unknown=[]
    ctx=browser.new_context(viewport={'width':1540,'height':950},device_scale_factor=1,offline=True,service_workers='block')
    page=ctx.new_page();page.on('pageerror',lambda e:errors.append(str(e)))
    state={'finnhub':{'saved':True},'alpaca':{'saved':True,'feed':'iex','environment':'paper'},'claude':{'saved':True}}
    def route(r):
        u=urlsplit(r.request.url);common={'Access-Control-Allow-Origin':'https://dewey999.github.io'}
        if u.hostname=='www.gstatic.com' and 'firebase' in u.path:
            r.fulfill(content_type='text/javascript',body=base_mock if 'firebase-app-' in u.path else '')
        elif u.hostname=='dewey999.github.io' and u.path.startswith('/dp-capital/'):
            f=(root/(u.path[len('/dp-capital/'):] or 'index.html')).resolve()
            if root in f.parents and f.is_file():
                if f.name=='index.html':
                    html=re.sub(r'<link\b[^>]*rel=["\'](?:dns-prefetch|preconnect)["\'][^>]*>', '', f.read_text(),flags=re.I)
                    r.fulfill(content_type='text/html',body=html)
                else:r.fulfill(path=f)
            else:r.abort()
        elif u.hostname in ('dpcapitalvaultpilot-yb2ljno5wq-uc.a.run.app','us-central1-tracker-807d7.cloudfunctions.net'):
            if r.request.method=='OPTIONS':r.fulfill(status=204,headers={**common,'Access-Control-Allow-Headers':'Authorization, Content-Type','Access-Control-Allow-Methods':'POST, OPTIONS'});return
            name=u.path.rsplit('/',1)[-1];b=r.request.post_data_json or {};s=b.get('target') or (b.get('symbols') or [''])[0];requests.append((name,s))
            if name=='vault-status': data={'providers':state}
            elif name=='finn-quotes':
                data={'quotes':{k:{'symbol':k,'price':series[k][-1]['close'] if k in series else 100,'previousClose':series[k][-1]['close'] if k in series else 99,'source':'Finnhub stock quote','asOf':frozen} for k in b.get('symbols',[])}}
            elif name=='market':data={'bars':series.get(s,[{'date':'2026-12-11','close':100}]),'ticker':s or 'SPY','historySource':'Alpaca IEX daily','fetchedAt':frozen}
            elif name=='finn-search':data={'candidates':[{'ticker':s,'company':s+' Synthetic'}]}
            elif name=='finn-earnings':data={'ticker':s,'from':b.get('from'),'to':b.get('to'),'events':[]}
            elif name=='finn-valuation':data={'ticker':s,'source':'Finnhub','marketCapUsd':123456789,'peTtm':20,'peBasis':'peTTM'}
            elif name=='claude-connect':data={'connected':True,'model':b.get('model')}
            elif name=='finn-crypto':data={'symbol':'COINBASE:BTC-USD' if b.get('pair')=='BTC/USD' else 'COINBASE:ETH-USD'}
            else:data={}
            r.fulfill(content_type='application/json',body=json.dumps(data),headers=common)
        else:unknown.append(u.hostname);r.abort()
    def socket(ws):
        ws.on_message(lambda m:ws.send(json.dumps({'type':'ready'})) if json.loads(m).get('type')=='auth' else None)
    page.route('**/*',route);page.route_web_socket(re.compile(r'wss://.*'),socket);page.add_init_script(trace)
    hashes={p:hashlib.sha256((root/p).read_bytes()).hexdigest() for p in ['index.html','assets/js/market-intelligence.js','assets/js/price-chart.js','assets/js/exchange-calendar.js','assets/js/journal.js','analysis-worker-refactor.js','v9-engine-refactor.js']}
    record={'hashes':hashes,'block':block,'order':order,'build':root.name,'functional':functional,'utc':time.strftime('%Y-%m-%dT%H:%M:%SZ',time.gmtime())}
    try:
        page.goto('https://dewey999.github.io/dp-capital/')
        page.wait_for_function("typeof dpHasKeys==='function' && dpHasKeys() && dpHasFinn() && finnRelayReady && document.body.classList.contains('dashboard-ready')",timeout=12000)
        assert page.evaluate('auth.currentUser.uid')=='mock'
        record.update(page.evaluate(check_js,{'values':synthetic,'functional':functional}));record.update(ok=not errors,errors=errors,requests=requests,blockedOrigins=sorted(set(unknown)))
    except Exception as exc: record.update(ok=False,error=str(exc),errors=errors,requests=requests,blockedOrigins=sorted(set(unknown)))
    finally:ctx.close()
    return record

with A.output.open('a') as f, sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ['CHROMIUM'],args=['--no-sandbox','--disable-background-networking','--no-proxy-server'])
    controls={round((i+1)*A.pairs/(A.aa+1)) for i in range(A.aa)}
    def pair(block,control=False):
        for order,j in enumerate((block%2,1-block%2)):
            rec=run(browser,[A.baseline,A.baseline if control else A.candidate][j],block,order,A.functional_only);rec['arm']='AB'[j];rec['comparison']='AA' if control else 'AB';f.write(json.dumps(rec)+'\n');f.flush();print(rec['comparison'],rec['arm'],block,'OK' if rec['ok'] else 'FAIL',[(x['s'],round(x['firstBoth'],1),round(x['frameMs'],1)) for x in rec.get('out',[])],flush=True)
    for block in range(A.pairs):
        if block in controls:pair(block,True)
        pair(block)
    browser.close()
