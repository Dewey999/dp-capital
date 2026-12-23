"""Offline Fundamental Intelligence preview and behavior; synthetic data only, no provider traffic."""
from playwright.sync_api import sync_playwright
from pathlib import Path
from urllib.parse import urlsplit
import os
import json
ROOT=Path(__file__).resolve().parents[1]
mock="""
const testUser={uid:'mock',email:'demo@example.test'};
const testAuth={currentUser:testUser,onAuthStateChanged(fn){setTimeout(()=>fn(testUser),80)}};
const testRef={on(k,fn){setTimeout(()=>fn({val:()=>null}),20)},child(){return this},off(){},set(){return Promise.resolve()}};
window.firebase={initializeApp(){},auth:()=>testAuth,database:()=>({ref(){return testRef},goOffline(){},goOnline(){}})};
"""
with sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'),args=['--no-sandbox'])
 page=browser.new_page()
 errors=[]
 page.on('pageerror',lambda err:errors.append(str(err)))
 def route(r):
    url=urlsplit(r.request.url)
    if url.hostname=='www.gstatic.com' and 'firebase' in url.path:
        r.fulfill(content_type='text/javascript',body=mock if 'firebase-app-' in url.path else '')
    elif url.hostname=='dewey999.github.io' and url.path.startswith('/dp-capital/'):
        f=(ROOT/(url.path[len('/dp-capital/'):] or 'index.html')).resolve()
        if ROOT in f.parents and f.is_file():
            if f.name=='market-intelligence.js' and os.environ.get('FI_OFFICIAL_REPLAY'):
                code=f.read_text()
                anchor='window.DPProTest={parseCSV,indicators:DPV9.indicators};})();'
                assert code.count(anchor)==1
                hook="""window.fiVerifiedReplay=(sample)=>{
                  fiClear();earnFlight?.abort();earnFlight=null;fiEnabled=false;
                  earnStock={ticker:'NVDA',company:'NVIDIA Corporation · offline SEC replay'};
                  earnData={};fiData=sample;fiDataKey=fiCurrent();fiParts={core:'ready',filings:'ready'};
                  fiStatus='OFFLINE SEC FILING REPLAY · no live quote, estimates or account data';
                  fiPeriod='quarterly';fiSeries='income';earnIdentity();earnRender();
                };"""
                r.fulfill(content_type='text/javascript',body=code.replace(anchor,hook+anchor))
            else:r.fulfill(path=f)
        else:r.abort()
    else:
        if 'engineProgress' in r.request.url:errors.append('study traffic')
        r.abort()
 page.route('**/*',route)
 page.add_init_script('Date.now=()=>Date.parse("2026-12-14T15:00Z")')
 page.goto('https://dewey999.github.io/dp-capital/')
 page.wait_for_timeout(700)
 assert not errors,errors
 assert page.locator('body.dashboard-ready').count()
 assert page.locator('#proNav button').count()==2
 assert page.evaluate('dpCloudRenderPending===true'), 'Hidden journal should be deferred'
 assert page.locator('link[rel=icon]').get_attribute('href')=='assets/dp-favicon.svg?v=1'
 for tab,sel in [('journal','.container>.shell'),('market','#proApp')]:
    page.locator('#proNav [data-pro='+tab+']').click(timeout=3000)
    assert page.locator(sel).is_visible()
    if tab=='journal':
        assert page.evaluate('dpCloudRenderPending===false'), 'Journal should render on first open'
 assert not errors,errors
 page.evaluate("""()=>{window.fiRequests=0;window.fiFilingRequests=0;window.fiFail=false;window.fiFilingFail=false;window.fiFilingDelay=0;window.fiCalendarCalls=0;window.fiReactionCalls=0;window.fiTimingMissing=false;
  const base=dpApi;
  dpApi=async(path,opts)=>{
   if(path==='sec-financials')return new Response(JSON.stringify({ticker:'TEST',quarterly:{revenue:[{end:'2026-09-30',value:40000000000}],netIncome:[{end:'2026-09-30',value:10000000000}]},filings:[]}));
   if(path==='sec-fundamental-filings'){
    fiFilingRequests++;
    if(fiFilingDelay)await new Promise(resolve=>setTimeout(resolve,fiFilingDelay));
    if(fiFilingFail)return new Response('{}',{status:429});
    const ticker=JSON.parse(opts.body).target;
    return new Response(JSON.stringify({ticker,segments:[{name:'Reported segment A (fixture)',value:32e9},{name:'Reported segment B (fixture)',value:8e9}],segmentPeriod:'Synthetic quarter',ownership:{institutionalPct:null,insiderPct:null},insiders:[{name:'Synthetic insider',description:'Open-market or private sale',code:'S',date:'2026-09-15',filed:'2026-09-17',shares:100,value:10000}],filings:[],earningsEvents:[{date:'2026-11-12',form:'8-K',url:'https://www.sec.gov/Archives/edgar/data/1/000000000126000001/fixture.htm',timingVerified:false,evidence:'Synthetic fixture: results issued on November 12, 2026.'}]}));
   }
   if(path==='sec-fundamentals'){
    fiRequests++;
    if(fiFail)return new Response('{}',{status:429});
    const ticker=JSON.parse(opts.body).target;
    const quarterly=Array.from({length:8},(_,i)=>({end:new Date(Date.UTC(2024,11+3*i,31)).toISOString().slice(0,10),revenue:(20+i*6)*1e9,netIncome:(5+i*2)*1e9,dilutedEps:.5+i*.2,fcf:(3+i*1.4)*1e9,yoy:{revenue:12.5}}));
    return new Response(JSON.stringify({ticker,source:'SEC EDGAR',asOf:'SYNTHETIC FIXTURE — NOT MARKET DATA',profile:{sector:'Test technology'},quarterly,annual:[{end:'2025-12-31',revenue:100e9,netIncome:35e9,dilutedEps:4.2,fcf:25e9}],ttm:{end:'2026-09-30',revenue:160e9,netIncome:48e9,fcf:36e9,grossMargin:70,operatingMargin:-3.2,netMargin:30,fcfMargin:22.5},health:{end:'2026-09-30',cash:40e9,debt:11e9,netCash:29e9,currentRatio:2.4,debtEquity:0.2},filings:[]}));
   }return base(path,opts);
  };
  const data=dpExchange.expectedCompleted(Date.now(),210).map((date,i)=>{
   const p=100+.03*i+5*Math.sin(i/5)+1.5*Math.sin(i*1.7);
   return {date,open:p,high:p+1,low:p-1,close:p,volume:1e6};
  });
  const price=data.at(-1).close;
  window.recorded=[];
  const native=window.Worker;
  window.Worker=class extends native {
   constructor(...args){super(...args);this.addEventListener("message",e=>window.recorded.push(e.data.ok));}
  };
  dpHasFinn=()=>true;dpHasKeys=()=>true;
  dpMarket=async function(name){
   if(name==='finn-calendar'){fiCalendarCalls++;return {events:fiTimingMissing?[]:[{ticker:'TEST',date:'2026-11-12',actual:2.1,hour:'amc'}]};}
   if(name==='earnings-reaction'){fiReactionCalls++;return {source:'Synthetic Alpaca fixture',returns:{1:.025,3:-.01,5:.03}};}
   if(name==='finn-search')return new Promise(resolve=>{window.nameRequests=(window.nameRequests||0)+1;window.finishName=()=>resolve({candidates:[{ticker:'TEST',company:'Synthetic Company'}]})});
   if(name==='market')return {bars:data,ticker:'TEST',historySource:'Alpaca SIP daily',fetchedAt:new Date(Date.now()).toISOString()};
   if(name==='intraday')return {ticker:'TEST',day:'2026-12-14',source:'Alpaca SIP',bars:Array.from({length:6},(_,i)=>({time:new Date(Date.parse('2026-12-14T14:30Z')+i*300000).toISOString(),open:price+i*.1,high:price+i*.1+1,low:price+i*.1-1,close:price+i*.1+.2,volume:1000}))};
   if(name==='finn-valuation'){window.valuationRequests=(window.valuationRequests||0)+1;return {ticker:'TEST',source:'Finnhub',marketCapUsd:3470000000000,peTtm:32.5,peBasis:'peTTM',forwardEps:4};}
   if(name==='finn-quotes')return {quotes:{TEST:{source:'Finnhub stock quote',price,previousClose:price,asOf:new Date(Date.now()).toISOString()}}};
   return {};
  };
  const input=document.querySelector('#paTarget');
  input.value='TEST';input.dispatchEvent(new Event('input'));
  document.querySelector('#paFetch').click();
 }""")
 page.wait_for_function('window.recorded.includes(true)',timeout=8000)
 # Complete data and calculations before the optional company lookup returns.
 page.evaluate("window.finishName()")
 page.wait_for_function("document.getElementById('dpStockTitle').textContent==='TEST · Synthetic Company'",timeout=2000)
 assert not errors,errors
 assert page.evaluate('window.nameRequests===1')
 # Stock selection automatically opens the earnings details overlay.
 # Dismiss it with the actual user control before exercising the strike presets.
 page.locator('#earnPanel').wait_for(state='visible',timeout=5000)
 assert page.evaluate('fiRequests===0&&fiFilingRequests===0'),'No additional requests on automatic open'
 page.evaluate('fiFilingDelay=500')
 page.locator('#fiLoad').click()
 page.wait_for_function("document.querySelector('#fiLoadStatus').textContent.includes('SEC statements: loaded')&&document.querySelector('#fiLoadStatus').textContent.includes('Filing details: loading')")
 assert page.locator('#fiOverview .fi-kpi').count()==6
 page.wait_for_function("document.querySelector('#fiLoadStatus').textContent.includes('Filing details: loaded')")
 assert page.evaluate('fiFilingRequests')==1
 assert page.evaluate('fiRequests')==1
 assert page.locator('#fiOverview .fi-kpi').count()==6
 assert page.locator('#fiChart svg g[tabindex]').count()==8
 assert page.locator('#fiMargins .negative').count()==1
 assert page.locator('#fiSegments svg circle').count()==2
 assert page.evaluate('fiCalendarCalls===0&&fiReactionCalls===0')
 page.locator('#fiReactionRun').click()
 page.wait_for_function("document.querySelector('#fiReactionStatus').textContent.includes('not issuer-verified')")
 assert page.locator('#fiReactions').inner_text().find('2.5%')>=0
 assert page.evaluate('fiCalendarCalls===1&&fiReactionCalls===1')
 page.evaluate('fiTimingMissing=true')
 page.locator('#fiReactionRun').click()
 page.wait_for_function("document.querySelector('#fiReactionStatus').textContent.includes('No matching')")
 assert page.evaluate('fiCalendarCalls===2&&fiReactionCalls===1')
 page.evaluate('fiTimingMissing=false')
 page.locator('[data-fi-period=annual]').click()
 assert page.locator('#fiChart svg g[tabindex]').count()==1
 page.locator('[data-fi-period=quarterly]').click()
 page.locator('[data-fi-series=eps]').click()
 assert page.locator('#fiChart svg text').filter(has_text='EPS').count()==1
 page.locator('[data-fi-series=income]').click()
 page.locator('#fiChart svg g[tabindex]').last.focus()
 assert 'reported YoY' in page.locator('#fiChartDetail').inner_text()
 page.locator('#earnClose').click()
 page.locator('#earnOpen').click()
 page.wait_for_function("document.querySelector('#fiLoadStatus').textContent.includes('cached')")
 assert page.evaluate('fiRequests===1&&fiFilingRequests===1')
 preview=os.environ.get('FI_PREVIEW_DIR')
 for width,height,device_label in [(1440,900,'desktop'),(390,844,'mobile')]:
  page.set_viewport_size({'width':width,'height':height})
  for mode in ['light','dark']:
   page.evaluate(f"applyMode('{mode}')")
   page.locator('#earnBody').evaluate('(e)=>e.scrollTop=0')
   page.wait_for_timeout(120)
   assert page.locator('#earnPanel').is_visible()
   box=page.locator('#earnPanel').bounding_box()
   assert box['x']>=0 and box['x']+box['width']<=width+.1,(mode,box)
   assert page.locator('#earnBody').evaluate('(e)=>e.scrollWidth<=e.clientWidth+2'),mode
   assert page.locator('#earnBody').evaluate('(e)=>e.scrollHeight>e.clientHeight')
   if preview:
    # Expand the scroll area for a full design review without changing runtime files.
    page.set_viewport_size({'width':width,'height':2800})
    review=page.add_style_tag(content="#proApp #earnPanel{position:absolute!important;left:8px!important;right:auto!important;top:8px!important;bottom:auto!important;max-height:none!important;width:"+("calc(100vw - 16px)" if device_label=="mobile" else "710px")+"!important} #earnBody{overflow:visible!important;max-height:none!important}")
    page.evaluate('scrollTo(0,0)')
    page.wait_for_timeout(80)
    page.locator('#earnPanel').screenshot(path=f'{preview}/Fundamental-{device_label}-{mode}.png')
    review.evaluate('(e)=>e.remove()')
    page.set_viewport_size({'width':width,'height':height})
    page.evaluate('scrollTo(0,0)')
 page.evaluate("dpCredentialGeneration++;fiFail=true;fiFilingDelay=0")
 page.locator('#fiLoad').click()
 page.wait_for_function("document.querySelector('#fiLoadStatus').textContent.includes('unavailable')")
 page.wait_for_function("!document.querySelector('#fiLoad').disabled")
 assert page.evaluate('fiRequests===2&&fiFilingRequests===2'),'Failure performs no automatic retry'
 assert page.locator('#fiSegments svg circle').count()==2,'Core failure must not block filings'
 page.evaluate("fiFail=false")
 page.locator('#fiLoad').click()
 page.wait_for_function("document.querySelector('#fiLoadStatus').textContent.includes('SYNTHETIC FIXTURE')")
 page.wait_for_function("!document.querySelector('#fiLoad').disabled")
 assert page.evaluate('fiRequests===3&&fiFilingRequests===2'),'Retry only failed core'
 page.evaluate('dpCredentialGeneration++;fiFilingFail=true')
 page.locator('#fiLoad').click()
 page.wait_for_function("!document.querySelector('#fiLoad').disabled")
 assert page.evaluate('fiRequests===4&&fiFilingRequests===3')
 assert page.locator('#fiChart svg g[tabindex]').count()==8,'Filing failure must not block core'
 page.evaluate('fiFilingFail=false')
 page.locator('#fiLoad').click()
 page.wait_for_function("!document.querySelector('#fiLoad').disabled")
 assert page.evaluate('fiRequests===4&&fiFilingRequests===4'),'Retry only failed filings'
 assert page.locator('#fiSegments svg circle').count()==2
 assert not errors,errors
 # Optional actual SEC filing replay for owner review, never served as production data.
 verified=os.environ.get('FI_OFFICIAL_REPLAY')
 if preview and verified:
  sample=json.loads(Path(verified).read_text())
  assert sample.get('fixtureOnly') is True and sample.get('ticker')=='NVDA'
  page.evaluate('(sample)=>window.fiVerifiedReplay(sample)',sample)
  assert 'OFFLINE SEC FILING REPLAY' in page.locator('#fiLoadStatus').inner_text()
  assert page.locator('#fiPrice').inner_text()=='N/A'
  for width,height,device_label in [(1440,900,'desktop'),(390,844,'mobile')]:
   page.set_viewport_size({'width':width,'height':2800})
   for mode in ['light','dark']:
    page.evaluate(f"applyMode('{mode}')")
    review=page.add_style_tag(content="#proApp #earnPanel{position:absolute!important;left:8px!important;right:auto!important;top:8px!important;bottom:auto!important;max-height:none!important;width:"+("calc(100vw - 16px)" if device_label=="mobile" else "710px")+"!important} #earnBody{overflow:visible!important;max-height:none!important}")
    page.evaluate('scrollTo(0,0)')
    page.wait_for_timeout(80)
    page.locator('#earnPanel').screenshot(path=f'{preview}/NVDA-offline-{device_label}-{mode}.png')
    review.evaluate('(e)=>e.remove()')
 print('Fundamental popup: startup zero new calls, explicit request/cache, quarterly/annual/EPS, negative margins, segments, theme, mobile scroll and no overflow passed. Synthetic fixtures only.')
 browser.close()
