#!/usr/bin/env python3
"""Offline dedicated startup and quiet cold/cached ticker pipeline, balanced arms.
Usage: DP_DISCONNECTED_FIXTURE=1 CHROMIUM=/path/to/chrome-headless-shell
 unshare --user --map-root-user --net python perf/phase4-cold-startup.py
 --build main=/path --build p1=/path --build p2=/path --build p3=/path
 --build p3a=/same/p3/path --build p3b=/same/p3/path --blocks 6 --output OUT.jsonl
 --profile: separate diagnostic (CPU sampling, NOT pooled with timing). Each run
 launches fresh browser process and context. No actual account/provider traffic.
"""
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright
import argparse, hashlib, json, math, os, random, re, subprocess, time

p=argparse.ArgumentParser();p.add_argument('--build',action='append',required=True);p.add_argument('--blocks',type=int,default=6);p.add_argument('--seed',type=int,default=20261224);p.add_argument('--output',type=Path,required=True);p.add_argument('--profile',action='store_true');p.add_argument('--startup-only',action='store_true');a=p.parse_args()
assert os.environ.get('DP_DISCONNECTED_FIXTURE')=='1'
assert all(line.split(':')[0].strip()=='lo' for line in Path('/proc/net/dev').read_text().splitlines()[2:]),'run in a disconnected user+network namespace'
assert all(line.split()[0] in ('Iface','lo') for line in Path('/proc/net/route').read_text().splitlines() if line.strip()),'unexpected IPv4 route'
assert all(line.split()[-1]=='lo' for line in Path('/proc/net/ipv6_route').read_text().splitlines() if line.strip()),'unexpected IPv6 route'
builds={label:Path(value).resolve() for label,value in (v.split('=',1) for v in a.build)};assert len(builds)==len(a.build)
assert a.blocks>=1
root=next(iter(builds.values()));frozen='2026-12-14T15:00:00Z'
# Use public, pre-2027 calendar sessions as synthetic date labels; no real price data.
dates=json.loads(subprocess.check_output(['node','-e',f'const c=require({json.dumps(str(root / "assets/js/exchange-calendar.js"))});console.log(JSON.stringify(c.expectedCompleted(Date.parse({json.dumps(frozen)}),750)))'],text=True))
series={}
for s,k,n in [('COLD1',1,750),('COLD2',2,210)]:
    rs=[dict(date=d,open=k*100+.03*i+5*math.sin(i/5)+1.5*math.sin(i*1.7),volume=k*1000000+i,symbol=s,feed='IEX') for i,d in enumerate(dates[-n:])]
    for b in rs:b.update(high=b['open']+1,low=b['open']-1,close=b['open'])
    series[s]=rs
synthetic={s:{'n':len(rows),'first':rows[0]['close'],'last':rows[-1]['close'],'volume':rows[0]['volume']} for s,rows in series.items()}
base_mock="""
const testUser={uid:'mock',email:'demo@example.test',getIdToken:async()=> {mark('mock-token');return 'mock-id-token'}};
const testAuth={currentUser:testUser,onAuthStateChanged(fn){mark('auth-registered');setTimeout(()=>{mark('auth-callback');fn(testUser)},80)}};
const testRef={on(k,fn){mark('database-listener');setTimeout(()=>{mark('database-callback');fn({val:()=>null})},20)},child(){return this},off(){},set(){return Promise.resolve()}};
window.firebase={initializeApp(){mark('mock-firebase-init')},auth:()=>testAuth,database:()=>({ref(){return testRef},goOffline(){},goOnline(){}})};
"""
trace="""(()=>{
 window.trace=[];window.mark=(k,fields={})=>trace.push({k,at:performance.now(),...fields});window.milestones={};
 window.armed=false;Date.now=()=>Date.parse('2026-12-14T15:00:00Z');
 const once=k=>{if(milestones[k]===undefined){milestones[k]=performance.now();mark(k)}};
 document.addEventListener('dpAuthAccountChanged',()=>once('auth-identity-event'));
 document.addEventListener('dpDashboardVisibility',()=>{if(document.body?.classList.contains('dashboard-ready'))once('dashboard-ready')});
 document.addEventListener('DOMContentLoaded',()=>once('dom-content-loaded'));
 addEventListener('load',()=>once('load-event'));
 window.observeReady=()=>{
  if(document.body?.classList.contains('dashboard-ready'))once('dashboard-ready');
  if(typeof dpHasKeys==='function'&&dpHasKeys())once('alpaca-ready');
  if(typeof dpHasFinn==='function'&&dpHasFinn())once('finn-ready');
  if(document.getElementById('dpClaudeTop')?.dataset.state==='on')once('claude-ready');
  if(typeof finnRelayReady!=='undefined'&&finnRelayReady)once('finn-relay-ready');
 };
 const bootstrap=new MutationObserver(()=>{
  const b=document.body,els=['dpAlpacaTop','dpFinnTop','dpClaudeTop'].map(id=>document.getElementById(id));
  if(!b||!els.every(Boolean))return;
  bootstrap.disconnect();const o=new MutationObserver(observeReady);o.observe(b,{attributes:true,attributeFilter:['class']});
  for(const e of els)o.observe(e,{attributes:true,attributeFilter:['data-state']});observeReady();
 });bootstrap.observe(document,{childList:true,subtree:true});
 const actualFetch=fetch,rawJSON=Response.prototype.json;
 window.fetch=async (u,o)=>{
   const href=String(u),url=new URL(href,location.href),route=url.pathname.split('/').pop();
   let body={};try{if(typeof o?.body==='string')body=JSON.parse(o.body)}catch{}
   const s=body.target||body.symbols?.[0]||'',lane=armed?'cold':'startup',provider=/cloudfunctions\\.net$|run\\.app$/.test(url.hostname);
   const wait=armed?(route==='market'?180:route==='finn-quotes'?(s==='COLD2'?360:120):route==='finn-search'?60:route==='finn-earnings'?250:30):80;
   const record={lane,route,s,provider,wait},started=performance.now();mark('fetch-start',record);
   await new Promise(r=>setTimeout(r,wait));
   mark('fetch-dispatch',{...record,overshoot:performance.now()-started-wait});
   try{const r=await actualFetch(u,o);r._trace=record;mark('fetch-response',record);return r;}
   catch(e){mark('fetch-rejected',record);throw e;}
 };
 Response.prototype.json=async function(...args){const fields=this._trace,t=performance.now(),r=await rawJSON.apply(this,args);if(fields)mark('json-finish',{...fields,ms:performance.now()-t});return r;};
 const W=Worker;
 window.Worker=class extends W{constructor(...args){super(...args);if(armed)mark('worker-new');this.jobs=new Map();this.addEventListener('message',e=>{const x=this.jobs.get(e.data.id);if(x){mark('worker-result',{s:x.s,ms:performance.now()-x.t,ok:e.data.ok,spot:e.data.snapshot?.spot,basis:e.data.snapshot?.priceBasis});this.jobs.delete(e.data.id)}})}postMessage(m,...others){if(armed){mark('worker-post',{s:m.input?.ticker||'',rows:m.dataset?.bars?.length??m.input?.bars?.length??0});this.jobs.set(m.id,{s:m.input?.ticker,t:performance.now()})}return super.postMessage(m,...others)}};
 const types=PerformanceObserver.supportedEntryTypes||[];window.perfSupported=types;
 if(types.includes('longtask'))new PerformanceObserver(l=>{for(const e of l.getEntries())mark('longtask',{start:e.startTime,ms:e.duration});}).observe({type:'longtask'});
 if(types.includes('long-animation-frame'))new PerformanceObserver(l=>{for(const e of l.getEntries())mark('loaf',{start:e.startTime,ms:e.duration,blocking:e.blockingDuration,scripts:(e.scripts||[]).map(z=>({source:(z.sourceURL||'').split('/').pop().split('?')[0],name:z.sourceFunctionName,ms:z.duration,forced:z.forcedStyleAndLayoutDuration}))})}).observe({type:'long-animation-frame'});
})()"""
check_js="""async values=>{
 const sleep=ms=>new Promise(r=>setTimeout(r,ms)),frame=()=>new Promise(r=>requestAnimationFrame(r));
 const assert=(yes,why)=>{if(!yes)throw Error(why+' '+JSON.stringify(trace.slice(-10)))};
 const sig=()=>Object.fromEntries(['dpStockTitle','dpStockPrice','dpStockChange','dpLevelBasis','v113Support','v113Resistance','v114SupportSecondary','v114ResistanceSecondary','v116SupportMid','v116ResistanceMid','v115SupportMajor','v115ResistanceMajor','dpSL-put-0','dpSL-put-1','dpSL-put-2','dpSL-call-0','dpSL-call-1','dpSL-call-2','dpTIRSI','dpTIATR','dpTIMACD','dpTISMA','dpTITrend'].map(k=>[k,document.getElementById(k)?.textContent]));
 const rawSync=DPPriceChart.sync,snapshots=[];
 DPPriceChart.sync=function(s){const t=performance.now();rawSync(s);const v=values[s.ticker];if(armed){const x={ticker:s.ticker,n:s.history?.length||0,first:s.history?.[0]?.close??null,last:s.history?.at(-1)?.close??null,volume:s.history?.[0]?.volume??null,price:s.quote?.price??null,levels:!!s.levels?.support?.length};mark('chart-sync',{...x,ms:performance.now()-t});snapshots.push(x)}if(v&&s.history?.length){assert(s.history.length===v.n&&s.history[0].symbol===s.ticker&&s.history[0].close===v.first&&s.history.at(-1).close===v.last&&s.history[0].volume===v.volume,'wrong history for '+s.ticker);}if(v&&s.quote)assert(s.quote.price===v.last&&s.quote.symbol===s.ticker,'wrong quote for '+s.ticker);};
 const rawEngine=DPV9.technicalSnapshot;
 DPV9.technicalSnapshot=function(input,...args){const t=performance.now(),out=rawEngine(input,...args);if(armed)mark('sync-engine',{s:input?.ticker||'',rows:input?.bars?.length||0,ms:performance.now()-t});return out;};
 const rawHistory=DPV9.historyProblem;
 DPV9.historyProblem=function(rows,...args){const t=performance.now(),out=rawHistory(rows,...args);if(armed&&rows?.length)mark('history-check',{rows:rows.length,ok:!out,ms:performance.now()-t});return out;};
 await frame();await sleep(120);document.querySelector('[data-pc-period="1Y"]').click();await frame();armed=true;mark('cold-start');
 async function choose(t){
   const value=values[t],at=performance.now(),eventsAt=trace.length,old=snapshots.length;
   mark('select',{s:t});dpResearchSelect(t);const returnMs=performance.now()-at;
   let ready=false;
   for(let i=0;i<600;i++){
    if(snapshots.slice(old).some(s=>s.ticker===t&&s.n===value.n&&s.price===value.last&&s.levels)&&trace.slice(eventsAt).some(e=>e.k==='worker-result'&&e.s===t&&e.basis==='Live Finnhub price'&&e.spot===value.last)&&document.querySelector('#paTarget').value===t&&!document.querySelector('#paFetch').disabled&&document.querySelector('#dpLevelBasis').textContent.includes('validated quote')){ready=true;break;}
    await frame();
   }
   assert(ready,'verified-ready timeout '+t);
   const frameMs=performance.now()-at;
   await sleep(900);await frame(); // Do not overlap the next selection with existing deferred valuation / scheduled render.
   const ev=trace.slice(eventsAt),first=(k,f)=>{const x=ev.find(e=>e.k===k&&f(e));return x?x.at-at:null};
   const firstChart=first('chart-sync',x=>x.ticker===t&&x.n===value.n),firstQuote=first('chart-sync',x=>x.ticker===t&&x.price===value.last),firstBoth=first('chart-sync',x=>x.ticker===t&&x.n===value.n&&x.price===value.last),firstLevels=first('chart-sync',x=>x.ticker===t&&x.n===value.n&&x.price===value.last&&x.levels);
   const firstLiveWorker=first('worker-result',x=>x.s===t&&x.basis==='Live Finnhub price'&&x.spot===value.last);
   const firstDraw=first('chart-draw',x=>x.ticker===t&&x.n===value.n&&x.price===value.last),firstLiveDraw=first('chart-draw',x=>x.ticker===t&&x.n===value.n&&x.price===value.last&&x.levels&&x.at-at>=firstLiveWorker);
   assert(firstLiveWorker!==null&&firstChart!==null&&firstBoth!==null,'missing timing landmark');
   return {s:t,returnMs,firstChart,firstQuote,firstBoth,firstLevels,firstLiveWorker,firstDraw,firstLiveDraw,frameMs,signature:sig(),events:ev.map(e=>({...e,at:e.at-at}))};
 }
 const out=[];out.push(await choose('COLD1'));out.push(await choose('COLD2'));out.push(await choose('COLD1'));return out;
}"""

# The current app uses exact canonical paths. SDK interception remains local.
assets=['index.html','assets/js/market-intelligence.js','assets/js/price-chart.js','assets/js/exchange-calendar.js','assets/js/journal.js','assets/js/account-and-watchlist.js','analysis-worker-refactor.js','v9-engine-refactor.js','client-services.js']
def fingerprint(root):
    return {'ref':subprocess.check_output(['git','-C',str(root),'rev-parse','HEAD'],text=True).strip(), 'sha256':{p:hashlib.sha256((root/p).read_bytes()).hexdigest() for p in assets}}
manifest={label:fingerprint(path) for label,path in builds.items()}
# Even-sized Williams balanced Latin square; each arm visits every position.
labels=list(builds);rng=random.Random(a.seed);rng.shuffle(labels);n=len(labels)
pattern=[0]+[k for i in range(1,n) for k in ([((i+1)//2) if i%2 else n-i//2])]
assert sorted(pattern)==list(range(n));latin=[[labels[(v+shift)%n] for v in pattern] for shift in range(n)];rng.shuffle(latin)
orders=[latin[b%n] for b in range(a.blocks)]

def metrics(session):return {x['name']:x['value'] for x in session.send('Performance.getMetrics')['metrics']}
def run(pw,path,label,block,order):
    root=Path(path).resolve();errors=[];route_requests=[];unknown=[]
    browser=pw.chromium.launch(executable_path=os.environ['CHROMIUM'],args=['--no-sandbox','--disable-background-networking','--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND'])
    ctx=browser.new_context(viewport={'width':1540,'height':950},device_scale_factor=1,offline=True,service_workers='block')
    page=ctx.new_page();page.on('pageerror',lambda e:errors.append(str(e)))
    state={'finnhub':{'saved':True},'alpaca':{'saved':True,'feed':'iex','environment':'paper'},'claude':{'saved':True}}
    def route(r):
        u=urlsplit(r.request.url);common={'Access-Control-Allow-Origin':'https://dewey999.github.io'}
        if u.hostname=='dewey999.github.io' and u.path.startswith('/dp-capital/__offline_sdk__/'):
            r.fulfill(content_type='text/javascript',body=base_mock if 'firebase-app-' in u.path else '')
        elif u.hostname=='dewey999.github.io' and u.path.startswith('/dp-capital/'):
            f=(root/(u.path[len('/dp-capital/'):] or 'index.html')).resolve()
            if root in f.parents and f.is_file():
                if f.name=='index.html':
                    html=re.sub(r'<link\b[^>]*rel=["\'](?:dns-prefetch|preconnect)["\'][^>]*>', '', f.read_text(),flags=re.I)
                    html=html.replace('https://www.gstatic.com/firebasejs/','/dp-capital/__offline_sdk__/');assert 'securetoken.googleapis.com' not in html
                    r.fulfill(content_type='text/html',body=html)
                elif f.name=='price-chart.js':
                    chart=f.read_text();anchor='frame=0;draw();';assert chart.count(anchor)==1
                    chart=chart.replace(anchor,"frame=0;const phase4DrawStart=performance.now();draw();if(globalThis.armed)globalThis.mark('chart-draw',{ticker:s.ticker,n:s.history?.length||0,price:s.quote?.price??null,levels:!!s.levels?.support?.length,period,ms:performance.now()-phase4DrawStart});")
                    r.fulfill(content_type='text/javascript',body=chart)
                else:r.fulfill(path=f)
            else:r.abort()
        elif u.hostname in ('dpcapitalvaultpilot-yb2ljno5wq-uc.a.run.app','us-central1-tracker-807d7.cloudfunctions.net'):
            if r.request.method=='OPTIONS':r.fulfill(status=204,headers={**common,'Access-Control-Allow-Headers':'Authorization, Content-Type','Access-Control-Allow-Methods':'POST, OPTIONS'});return
            name=u.path.rsplit('/',1)[-1];b=r.request.post_data_json or {};s=b.get('target') or (b.get('symbols') or [''])[0];route_requests.append((name,s))
            if name=='vault-status': data={'providers':state}
            elif name=='finn-quotes':data={'quotes':{k:{'symbol':k,'price':series[k][-1]['close'] if k in series else 100,'previousClose':series[k][-1]['close'] if k in series else 99,'source':'Finnhub stock quote','asOf':frozen} for k in b.get('symbols',[])}}
            elif name=='market':data={'bars':series.get(s,[{'date':'2026-12-11','close':100}]),'ticker':s or 'SPY','historySource':'Alpaca IEX daily','fetchedAt':frozen}
            elif name=='finn-search':data={'candidates':[{'ticker':s,'company':s+' Synthetic'}]}
            elif name=='finn-earnings':data={'ticker':s,'from':b.get('from'),'to':b.get('to'),'events':[]}
            elif name=='finn-valuation':data={'ticker':s,'source':'Finnhub','marketCapUsd':123456789,'peTtm':20,'peBasis':'peTTM'}
            elif name=='claude-connect':data={'connected':True,'model':b.get('model')}
            elif name=='finn-crypto':data={'symbol':'COINBASE:BTC-USD' if b.get('pair')=='BTC/USD' else 'COINBASE:ETH-USD'}
            else:data={}
            r.fulfill(content_type='application/json',body=json.dumps(data),headers=common)
        else:unknown.append(u.hostname);r.abort()
    def socket(ws):ws.on_message(lambda m:ws.send(json.dumps({'type':'ready'})) if json.loads(m).get('type')=='auth' else None)
    page.route('**/*',route);page.route_web_socket(re.compile(r'wss://.*'),socket);page.add_init_script(trace)
    session=ctx.new_cdp_session(page);session.send('Performance.enable')
    rec={'block':block,'order':order,'arm':label,'profile':a.profile,'startupOnly':a.startup_only,'manifest':manifest[label],'utc':time.strftime('%Y-%m-%dT%H:%M:%SZ',time.gmtime()),'browser':browser.version}
    try:
        if a.profile:session.send('Profiler.enable');session.send('Profiler.setSamplingInterval',{'interval':1000});session.send('Profiler.start')
        page.goto('https://dewey999.github.io/dp-capital/')
        page.wait_for_function("typeof dpHasKeys==='function' && dpHasKeys() && dpHasFinn() && finnRelayReady && document.querySelector('#dpClaudeTop')?.dataset.state==='on' && document.body.classList.contains('dashboard-ready')",timeout=15000)
        assert page.evaluate('auth.currentUser.uid')=='mock'
        rec['startup']=page.evaluate("""()=>{observeReady();return {milestones:{...milestones},observed:performance.now(),trace:trace.slice(),perfSupported,navigation:performance.getEntriesByType('navigation').map(x=>({domInteractive:x.domInteractive,domContentLoaded:x.domContentLoadedEventEnd,loadEventEnd:x.loadEventEnd,responseEnd:x.responseEnd})),resources:performance.getEntriesByType('resource').map(e=>({name:new URL(e.name).pathname.split('/').pop(),start:e.startTime,elapsed:e.duration,transfer:e.transferSize}))}}""")
        rec['startupRequests']=route_requests[:];rec['startupCDP']=metrics(session)
        if a.profile:rec['startupCPU']=session.send('Profiler.stop')['profile']
        for k in ['dashboard-ready','alpaca-ready','finn-ready','claude-ready']:assert rec['startup']['milestones'].get(k) is not None,k
        if not a.startup_only:
            if a.profile:session.send('Profiler.start')
            before=metrics(session);rec['selections']=page.evaluate(check_js,synthetic);after=metrics(session)
            rec['coldCDP']={k:after[k]-before[k] for k in ['LayoutCount','RecalcStyleCount','TaskDuration','ScriptDuration','LayoutDuration','RecalcStyleDuration','JSHeapUsedSize','Nodes'] if k in before and k in after}
            if a.profile:rec['coldCPU']=session.send('Profiler.stop')['profile']
        rec.update(ok=not errors,errors=errors,requests=route_requests,blockedOrigins=sorted(set(unknown)))
    except Exception as exc:rec.update(ok=False,error=str(exc),errors=errors,requests=route_requests,blockedOrigins=sorted(set(unknown)))
    finally:ctx.close();browser.close()
    assert fingerprint(root)==manifest[label],'control files or checkout changed during trial'
    return rec

# Preserve all raw attempts. Refuse to overwrite the frozen protocol.
assert not a.output.exists()
protocol={'seed':a.seed,'orders':orders,'builds':manifest,'profile':a.profile,'startupOnly':a.startup_only,'fixture':'fixed synthetic auth/RTDB and provider, disjoint COLD1 750 rows, COLD2 210 rows, cached return, no stream','browser':os.path.basename(os.environ['CHROMIUM'])}
a.output.with_suffix('.protocol.json').write_text(json.dumps(protocol,indent=2))
with a.output.open('x') as f,sync_playwright() as pw:
    for block,sequence in enumerate(orders):
        for order,label in enumerate(sequence):
            rec=run(pw,builds[label],label,block,order);f.write(json.dumps(rec)+'\n');f.flush();m=rec.get('startup',{}).get('milestones',{});print(block,order,label,'OK' if rec['ok'] else 'FAIL',round(m.get('dashboard-ready',0),1),round(m.get('alpaca-ready',0),1),[(x['s'],round(x['firstBoth'],1),round(x['frameMs'],1)) for x in rec.get('selections',[])],flush=True)
