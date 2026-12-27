"""Run with a baseline worktree path. All traffic intercepted, all values synthetic."""
import sys, statistics
from playwright.sync_api import sync_playwright
from pathlib import Path
from urllib.parse import urlsplit
import json, os, re

ROOT=Path(__file__).resolve().parents[1]
mock="""
const testUser={uid:'mock',email:'demo@example.test',getIdToken:async()=> 'mock-id-token'};
const testAuth={currentUser:testUser,onAuthStateChanged(fn){setTimeout(()=>fn(testUser),80)}};
const testRef={on(k,fn){setTimeout(()=>fn({val:()=>null}),20)},child(){return this},off(){},set(){return Promise.resolve()}};
window.firebase={initializeApp(){},auth:()=>testAuth,database:()=>({ref(){return testRef},goOffline(){},goOnline(){}})};
"""
def measure(browser,ROOT):
    page=browser.new_page()
    errors=[]; requests=[]; sockets=[]
    state={'finnhub':{'saved':True},'alpaca':{'saved':True,'feed':'iex','environment':'paper'},'claude':{'saved':True}}
    page.on('pageerror',lambda err:errors.append(str(err)))
    def route(r):
        url=urlsplit(r.request.url)
        if (url.hostname=='www.gstatic.com' and 'firebase' in url.path) or (url.hostname=='dewey999.github.io' and url.path.startswith('/dp-capital/assets/vendor/firebase/')):
            r.fulfill(content_type='text/javascript',body=mock if 'firebase-app-' in url.path else '')
        elif url.hostname=='dewey999.github.io' and url.path.startswith('/dp-capital/'):
            f=(ROOT/(url.path[len('/dp-capital/'):] or 'index.html')).resolve()
            if ROOT in f.parents and f.is_file():r.fulfill(path=f)
            else:r.abort()
        elif url.hostname=='dpcapitalvaultpilot-yb2ljno5wq-uc.a.run.app' or url.hostname=='us-central1-tracker-807d7.cloudfunctions.net':
            if r.request.method=='OPTIONS':
                r.fulfill(status=204,headers={'Access-Control-Allow-Origin':'https://dewey999.github.io','Access-Control-Allow-Headers':'Authorization, Content-Type','Access-Control-Allow-Methods':'POST, OPTIONS'})
                return
            name=url.path.rsplit('/',1)[-1]
            body=r.request.post_data_json or {}
            requests.append((name,body))
            if name=='vault-status': data={'providers':state}
            elif name=='finn-quotes':
                data={'quotes':{s:{'price':100,'previousClose':99,'source':'Finnhub stock quote','asOf':'2026-12-14T15:00:00Z'} for s in body.get('symbols',[])}}
            elif name=='market':data={'bars':[{'date':'2026-12-11','close':100}],'ticker':'SPY'}
            elif name=='claude-connect':data={'connected':True,'model':body.get('model')}
            elif name=='finn-crypto':data={'symbol':'COINBASE:BTC-USD' if body.get('pair')=='BTC/USD' else 'COINBASE:ETH-USD'}
            else:data={}
            r.fulfill(content_type='application/json',body=json.dumps(data),headers={'Access-Control-Allow-Origin':'https://dewey999.github.io'})
        else:r.abort()
    def socket(ws):
        def receive(message):
            obj=json.loads(message);sockets.append(obj)
            if obj.get('type')=='auth':ws.send(json.dumps({'type':'ready'}))
        ws.on_message(receive)
    page.route('**/*',route)
    page.route_web_socket(re.compile(r'wss://.*'),socket)
    page.add_init_script('Date.now=()=>Date.parse("2026-12-14T15:00Z")')
    page.add_init_script("""(()=>{
      window.times={};
      const original=fetch;
      window.fetch=async (...args)=>{
        const name=String(args[0]).split('/').pop();
        times[name]??=performance.now();
        await new Promise(resolve=>setTimeout(resolve,80));
        return original(...args);
      };
      new MutationObserver(()=>{
        if(typeof dpHasKeys!=='function')return;
        if(dpHasKeys())times.alpaca??=performance.now();
        if(dpHasFinn())times.finn??=performance.now();
        if(document.querySelector('#dpClaudeTop')?.dataset.state==='on')times.claude??=performance.now();
      }).observe(document,{attributes:true,childList:true,subtree:true});
    })()""")
    page.goto('https://dewey999.github.io/dp-capital/')
    page.wait_for_function('times.alpaca && times.finn && times.claude && document.body.classList.contains("dashboard-ready")',timeout=6000)
    page.wait_for_function('finnRelayReady',timeout=6000)
    result=page.evaluate("""async simulate=>{
      // Optional 25-row replay through the production socket handler and DOM.
      let tickerTimer, seq=0, last=0, finished;
      const starts=[],costs=[];
      const latency=[], base=Date.now();
      const tickers=['SPY','QQQ','SPCX',...Array.from({length:22},(_,i)=>'T'+i)];
      if(simulate){
        document.documentElement.dataset.watch='on';
        watchlist=tickers;
        dpStreamTick();
        const orig=paintWatchlist;
        paintWatchlist=function(){
          const before=performance.now();
          orig();
          const q=watchRows.get('SPY');
          if(q?.quote?.updatedAt>base&&q.quote.updatedAt>last){
            last=q.quote.updatedAt;
            latency.push(performance.now()-starts[last-base]);
            costs.push(performance.now()-before);
            if(q.price.textContent!==fmtPrice(q.quote.price))throw Error('Price mismatch');
          }
        };
        const send=()=>{
          seq++;starts[seq]=performance.now();
          if(seq===80){clearInterval(tickerTimer);finished();}
          const t=base+seq;
          finnSocket.onmessage({data:JSON.stringify({type:'trade',data:tickers.map((s,i)=>({s,t,p:100+i+seq/100}))})});
        };
        var complete=new Promise(resolve=>{finished=resolve});
        send();tickerTimer=setInterval(send,32);
      }
      const rows=dpExchange.expectedCompleted(Date.now(),210).map((date,i)=>{
        const p=100+.03*i+5*Math.sin(i/5)+1.5*Math.sin(i*1.7);
        return {date,open:p,high:p+1,low:p-1,close:p,volume:1e6};
      });
      const price=rows.at(-1).close, calls=[], headerCalls=[];
      let expectedDate;
      const dateFormat=new Intl.DateTimeFormat(undefined,{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});
      dpMarket=async (path,body,signal)=>{
        const ticker=body.target||body.symbols?.[0];
        if(simulate&&path==='finn-search'){
          await new Promise(resolve=>setTimeout(resolve,120));
          return {candidates:[{ticker,company:ticker+' Synthetic'}]};
        }
        if(path==='finn-valuation'||path==='finn-earnings'){
          headerCalls.push([path,ticker]);
          await new Promise(resolve=>setTimeout(resolve,80));
          if(path==='finn-valuation')return {ticker,source:'Finnhub',peBasis:'peTTM',peTtm:22,marketCapUsd:5e9};
          const date=new Date(Date.parse(body.from)+4*86400000);
          if(ticker==='WXYZ')expectedDate=dateFormat.format(date);
          return {...body,ticker,events:[{date:date.toISOString().slice(0,10),hour:'amc'}]};
        }
        if(path!=='market'&&path!=='finn-quotes')return {};
        calls.push([path,ticker]);
        await new Promise((resolve,reject)=>{
          const timer=setTimeout(resolve,path==='market'?180:120);
          signal?.addEventListener('abort',()=>{clearTimeout(timer);reject(signal.reason)},{once:true});
        });
        const stamp=new Date(Date.now()).toISOString();
        if(path==='market')return {bars:rows,ticker,historySource:'Alpaca IEX daily',fetchedAt:stamp};
        return {quotes:{[ticker]:{source:'Finnhub stock quote',price,previousClose:price,asOf:stamp}}};
      };
      document.querySelector('[data-pc-period="1Y"]').click();
      const sync=DPPriceChart.sync;
      let done, wanted, started;
      DPPriceChart.sync=s=>{
        sync(s);
        if(s.ticker===wanted&&s.history?.length===210&&s.quote?.price===price&&done){
          const finish=done;done=null;
          requestAnimationFrame(()=>finish(performance.now()-started));
        }
      };
      function select(t){
        wanted=t;started=performance.now();
        return new Promise((resolve,reject)=>{
          const timer=setTimeout(()=>reject(Error(t+JSON.stringify(calls))),4000);
          done=ms=>{clearTimeout(timer);resolve(ms)};
          dpResearchSelect(t);
        });
      }
      const first=await select('TEST');
      dpResearchSelect('ABCD');
      await new Promise(resolve=>setTimeout(resolve,45));
      const switchMs=await select('WXYZ');
      for(const ticker of ['TEST','WXYZ'])for(const name of ['market','finn-quotes']){
        if(calls.filter(([n,t])=>n===name&&t===ticker).length!==1)throw Error(JSON.stringify(calls));
      }
      if(document.querySelector('#paTarget').value!=='WXYZ')throw Error('Stale selection');
      const headerReady=()=>document.getElementById('dpValCap').textContent==='$5B'&&
        document.getElementById('dpValTrailing').textContent==='22×'&&
        document.getElementById('dpHeaderEarnDate').textContent===expectedDate;
      while(!headerReady()){
        if(performance.now()-started>3000)throw Error('Missing or incorrect valuation or earnings date');
        await new Promise(requestAnimationFrame);
      }
      if(headerCalls.some(([,t])=>t==='ABCD'))throw Error('Transient selection fetched issuer data');
      let metrics={headerMs:performance.now()-started,headerRequests:headerCalls.length};
      if(simulate){
        await complete;
        clearInterval(tickerTimer);
        await new Promise(resolve=>setTimeout(resolve,100));
        if(!latency.length||tickers.some(s=>watchRows.get(s)?.quote?.updatedAt!==base+seq))throw Error('Lost last trade');
        if(!document.getElementById('dpStockTitle').textContent.includes('WXYZ Synthetic'))throw Error('Late name overwrote selection');
        latency.sort((a,b)=>a-b);costs.sort((a,b)=>a-b);
        metrics={...metrics,rowWorkMs:costs[Math.floor(costs.length/2)],paintMedian:latency[Math.floor(latency.length/2)],paintP95:latency[Math.floor(latency.length*.95)],updates:latency.length,emitted:seq};
      }
      return {...metrics,requests:calls.length,vaultStart:times['vault-status'],finn:times.finn,alpaca:times.alpaca,claude:times.claude,first,switchMs};
    }""", "--traffic" in sys.argv)
    assert not errors,errors
    assert sum(n=='vault-status' for n,b in requests)==1
    assert not any(n=='advanced-research' for n,b in requests)
    page.close()
    return result

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'),args=['--no-sandbox'])
    roots=[Path(sys.argv[1]).resolve(),ROOT]
    runs=[[],[]]
    for i in range(int(sys.argv[2]) if len(sys.argv)>2 else 7):
        for j in (i%2,1-i%2):
            runs[j].append(measure(browser,roots[j]))
    for name,rows in zip(['baseline','candidate'],runs):
        print(name,{k:round(statistics.median(r[k] for r in rows),1) for k in rows[0]})
    browser.close()
