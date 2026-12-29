"""Selected stock recovery after simulated 503 errors with Playwright. No provider traffic."""
from playwright.sync_api import sync_playwright
from pathlib import Path
from urllib.parse import urlsplit
import os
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
    if (url.hostname=='www.gstatic.com' and 'firebase' in url.path) or (url.hostname=='dewey999.github.io' and url.path.startswith('/dp-capital/assets/vendor/firebase/')):
        r.fulfill(content_type='text/javascript',body=mock if 'firebase-app-' in url.path else '')
    elif url.hostname=='dewey999.github.io' and url.path.startswith('/dp-capital/'):
        f=(ROOT/(url.path[len('/dp-capital/'):] or 'index.html')).resolve()
        if ROOT in f.parents and f.is_file():r.fulfill(path=f)
        else:r.abort()
    else:
        if 'engineProgress' in r.request.url:errors.append('study traffic')
        r.abort()
 page.route('**/*',route)
 page.add_init_script('Date.now=()=>Date.parse("2026-12-14T15:00Z")+Math.floor(performance.now())')
 page.goto('https://dewey999.github.io/dp-capital/')
 page.wait_for_timeout(700)
 assert not errors,errors
 assert page.locator('body.dashboard-ready').count()
 assert page.locator('#proNav button').count()==2
 assert page.evaluate('dpCloudRenderPending===true'), 'Hidden journal should be deferred'
 assert page.locator('link[rel=icon]').get_attribute('href')=='assets/dp-favicon.svg?v=1'
 page.evaluate("""()=>{
  dpHasFinn=()=>true;dpHasKeys=()=>true;window.calls={};
  const bars=dpExchange.expectedCompleted(Date.now(),210).map((date,i)=>({date,open:100,close:100,high:102,low:98,volume:1000}));
  dpMarket=async(name,b)=>{
    const ticker=b.target||b.symbols?.[0],key=ticker+name;
    calls[key]=(calls[key]||0)+1;
    if(name==='market')return {bars,ticker,historySource:'Alpaca SIP daily',fetchedAt:new Date(Date.now()).toISOString()};
    if(['finn-earnings','finn-valuation','finn-quotes'].includes(name)&&calls[key]===1)throw Object.assign(Error('temporary'),{httpStatus:503});
    if(name==='finn-earnings')return {...b,ticker,events:[{date:new Date(Date.parse(b.from)+4*86400000).toISOString().slice(0,10)}]};
    if(name==='finn-valuation')return {ticker,source:'Finnhub',marketCapUsd:5000000000,peTtm:22,peBasis:'peTTM'};
    if(name==='finn-quotes')return {quotes:{[ticker]:{source:'Finnhub stock quote',price:100,previousClose:99,asOf:new Date(Date.now()).toISOString()}}};
    return {};
  };
 }""")
 for t in ['COST','NVDA','XYZ']:
    page.evaluate('t=>dpResearchSelect(t)',t)
    page.wait_for_function("t=>calls[t+'finn-valuation']===1 && calls[t+'finn-earnings']===1",arg=t,timeout=3000)
    assert page.locator("#dpValCap").text_content()=="Loading…"
    assert page.locator("#dpHeaderEarnNoteText").text_content()=="Checking date…"
    page.wait_for_function("""()=>
      document.querySelector('#dpStockPrice').textContent==='$100.00' &&
      document.querySelector('#dpValCap').textContent==='$5B' &&
      document.querySelector('#dpValTrailing').textContent==='22×' &&
      document.querySelector('#dpHeaderEarnNoteText').textContent.includes('Estimated')
    """,timeout=8500)
    counts=page.evaluate("t=>['market','finn-quotes','finn-valuation','finn-earnings'].map(k=>calls[t+k])",t)
    assert counts==[1,2,2,2],(t,counts)
    print(t,'recovered without reloading history')
 assert not errors,errors
 browser.close()
