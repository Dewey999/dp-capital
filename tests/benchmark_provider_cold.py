"""Cold browser contexts against a frozen Git checkout; synthetic providers only."""
import argparse, asyncio, json, os, re
from pathlib import Path
from statistics import median
from urllib.parse import urlsplit
from playwright.async_api import async_playwright

ROOT=Path(__file__).resolve().parents[1]
ORIGIN='https://dewey999.github.io'
URL=ORIGIN+'/dp-capital/'
SYMBOLS='SPY QQQ NVDA TSLA AMZN META MSFT AAPL AMD SOFI PLTR GOOGL AVGO IWM DIA NFLX JPM BAC'.split()
MOCK="""
const u={uid:'cold-mock',email:'mock@example.test',getIdToken:async()=> 'synthetic-token'};
const testDb={ref(){return {child(){return this},set(){return Promise.resolve()},on(k,f){setTimeout(()=>f({val:()=>({watchlist:SYMBOLS,preferences:{watchOpen:true,marketWatchOpen:true}})}),100)},off(){}}},goOnline(){},goOffline(){}};
window.firebase={initializeApp(){},auth:()=>({currentUser:u,onAuthStateChanged(f){setTimeout(()=>f(u),80)}}),database:()=>testDb};
""".replace('SYMBOLS',json.dumps(SYMBOLS))
HEADERS={'Access-Control-Allow-Origin':ORIGIN,'Access-Control-Allow-Headers':'Authorization, Content-Type','Access-Control-Allow-Methods':'POST, OPTIONS'}
async def run(browser,root,profile,external_sdk_ms):
    context=await browser.new_context()
    page=await context.new_page()
    errors=[]; requests=[]; subscriptions=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    async def route(r):
        u=urlsplit(r.request.url)
        if (u.hostname=='www.gstatic.com' and 'firebase' in u.path) or (u.hostname=='dewey999.github.io' and u.path.startswith('/dp-capital/assets/vendor/firebase/')):
            if u.hostname=='www.gstatic.com' and external_sdk_ms:
                await asyncio.sleep(external_sdk_ms/1000)
            await r.fulfill(content_type='text/javascript',body=MOCK if 'firebase-app-' in u.path else '')
        elif u.hostname=='dewey999.github.io' and u.path.startswith('/dp-capital/'):
            f=(root/(u.path[len('/dp-capital/'):] or 'index.html')).resolve()
            if root in f.parents and f.is_file(): await r.fulfill(path=f)
            else: await r.abort()
        elif u.hostname=='dpcapitalvaultpilot-yb2ljno5wq-uc.a.run.app':
            if r.request.method=='OPTIONS':
                await r.fulfill(status=204,headers=HEADERS);return
            n=u.path.rsplit('/',1)[-1]; b=r.request.post_data_json or {}
            requests.append((n,b))
            stamp='2026-12-17T15:00:00Z'
            if n=='vault-status':
                delay=350; data={'providers':{'finnhub':{'saved':True},'alpaca':{'saved':True,'feed':'iex','environment':'paper'},'claude':{'saved':True}}}
            elif n=='finn-quotes':
                delay=700 if profile=='mixed' and 'NVDA' in b['symbols'] else 150
                data={'quotes':{s:{'price':100,'previousClose':99,'source':'Finnhub stock quote','asOf':stamp} for s in b['symbols']}}
            elif n=='market':
                delay=1100; data={'bars':[{'date':'2026-12-16','close':100}],'ticker':'SPY'}
            elif n=='claude-connect':
                delay=300; data={'connected':True,'model':b['model']}
            elif n=='quotes':
                delay=200; data={'quotes':{s:{'price':101,'previousClose':99,'source':'Alpaca IEX (single exchange)','asOf':'2026-12-17T15:00:01Z'} for s in b['symbols']}}
            else: delay=100; data={}
            await asyncio.sleep(delay/1000)
            await r.fulfill(content_type='application/json',body=json.dumps(data),headers=HEADERS)
        else: await r.abort()
    async def socket(ws):
        async def receive(raw):
            m=json.loads(raw)
            if m['type']=='auth':
                await asyncio.sleep(.1)
                ws.send(json.dumps({'type':'ready'}))
            elif m['type']=='subscribe': subscriptions.append(m['symbol'])
        ws.on_message(lambda raw: asyncio.create_task(receive(raw)))
    await page.route('**/*',route)
    await page.route_web_socket(re.compile(r'wss://.*'),socket)
    await page.add_init_script("""
    Date.now=()=>Date.parse('2026-12-17T15:00:03Z')+Math.floor(performance.now());
    window.cold={};
    setInterval(()=>{
      const t=performance.now(), state=id=>document.getElementById(id)?.dataset.state;
      if(document.body?.classList.contains('dashboard-ready'))cold.ui??=t;
      if(state('dpFinnTop')==='on')cold.finn??=t;
      if(state('dpAlpacaTop')==='on')cold.alpaca??=t;
      if(state('dpClaudeTop')==='on')cold.claude??=t;
      if(typeof watchSession!=='undefined'&&watchSession?.status?.startsWith('IEX snapshots:'))cold.snapshot??=t;
      if(typeof quotes!=='undefined'&&SYMBOLS.every(s=>quotes[s]?.price===100))cold.quotes??=t;
    },10);
    """.replace('SYMBOLS',json.dumps(SYMBOLS)))
    try:
        await page.goto(URL)
        await page.wait_for_function("['ui','finn','alpaca','claude','snapshot','quotes'].every(k=>cold[k]!=null)",timeout=12000)
        result=await page.evaluate('cold')
        assert set(SYMBOLS)<=set(subscriptions), subscriptions
        assert not errors,errors
        assert all(not any(k in b for k in ('finnhubKey','alpacaKey','alpacaSecret','claudeKey')) for n,b in requests),requests
        result['finnRequests']=sum(n=='finn-quotes' for n,b in requests)
        result['finnSymbols']=sum(len(b['symbols']) for n,b in requests if n=='finn-quotes')
        result['vaultRequests']=sum(n=='vault-status' for n,b in requests)
        result['snapshotRequests']=sum(n=='quotes' for n,b in requests)
        return result
    finally: await context.close()

async def main():
    p=argparse.ArgumentParser();p.add_argument('baseline',type=Path);p.add_argument('--runs',type=int,default=3);p.add_argument('--engines',nargs='+',default=['chromium','webkit','firefox']);p.add_argument('--external-sdk-ms',type=int,default=0);a=p.parse_args()
    async with async_playwright() as pw:
        for engine in a.engines:
            try:
                browser=await getattr(pw,engine).launch(**({'executable_path':os.environ.get('CHROMIUM'),'args':['--no-sandbox']} if engine=='chromium' else {}))
            except Exception as e:
                print(engine,'UNAVAILABLE',str(e).splitlines()[0],flush=True);continue
            for profile in ('mixed','uniform'):
                results={'baseline':[],'candidate':[]}
                for i in range(a.runs):
                    order=[('baseline',a.baseline.resolve()),('candidate',ROOT)]
                    for name,root in (order if i%2==0 else order[::-1]):
                        results[name].append(await run(browser,root,profile,a.external_sdk_ms))
                for name,rows in results.items():
                    print(engine,profile,name,json.dumps({k:round(median(r[k] for r in rows),1) for k in rows[0]}),flush=True)
            await browser.close()
if __name__=='__main__': asyncio.run(main())
