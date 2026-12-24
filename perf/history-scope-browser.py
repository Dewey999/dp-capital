"""Offline UI regression: next selection must not reuse bars across scope or clock.

Uses only the existing mock identity, fake providers and intercepted local files.
Pass an existing checkout. --assert requires fixed candidate; without it the
same script records an original control for comparison.
"""
import json, os, re, sys
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright
lab=Path(__file__).resolve().parent
src=(lab.parent/'tests/benchmark_selection.py').read_text()
setup=src[src.index('mock="""'):src.index('    result=page.evaluate')]
exec(setup+'    return page,errors')
case="""async kind=>{
 const wait=ms=>new Promise(r=>setTimeout(r,ms)),time=Date.now(),calls=[],early=[];
 let clock=time,feed='iex',repeat=false,capturing=false,last=null;
 Date.now=()=>clock;
 const realCredentials=dpCredentials;
 dpCredentials=()=>({...realCredentials(),feed});
 const rows=dpExchange.expectedCompleted(clock,210).map((date,i)=>{
   let p=100+i/10;return{date,open:p,low:p-1,high:p+1,close:p,volume:1000}
 });
 dpMarket=async(path,body,signal)=>{
   const ticker=body.target||body.symbols?.[0];
   if(path==='finn-search')return{candidates:[{ticker,company:ticker+' Synthetic'}]};
   if(path==='finn-quotes')return{quotes:{[ticker]:{source:'Finnhub stock quote',asOf:new Date(clock).toISOString(),price:100,previousClose:99}}};
   if(path!=='market')return{};
   if(body.shadowHistory)throw Error('unexpected shadow lookup in test');
   calls.push({feed,account:currentAccount});await wait(10);
   return {ticker,bars:rows.map(r=>({...r,volume:feed==='sip'?2000:1000})),historySource:'Alpaca '+feed.toUpperCase()+' daily',fetchedAt:new Date(clock+(!repeat&&kind==='future'?1000:0)).toISOString()};
 };
 const sync=DPPriceChart.sync;DPPriceChart.sync=s=>{if(s.ticker==='TEST'&&s.history?.length)last=s.history;if(capturing&&s.ticker==='TEST'&&s.history?.length)early.push(s.history.length);return sync(s)};
 const input=document.querySelector('#paTarget');input.value='TEST';
 const fetch=document.querySelector('#paFetch');
 window.dpResearchSelect('TEST');for(let i=0;i<1000&&(fetch.disabled||!last);i++)await wait(10);
 if(!last||!calls.length)throw Error('Initial chart missing');repeat=true;
 if(kind==='clock')clock-=200;
 if(kind==='feed')feed='sip';
 if(kind==='gen')dpAlpacaGeneration++;
 if(kind==='account')currentAccount='Second mock portfolio';
 if(kind==='expiry')clock+=120000;
 if(kind==='future')clock+=1500;
 if(kind==='scope-switch'){currentAccount='Second mock portfolio';input.value='SWAP';fetch.click();
   for(let i=0;i<1000&&fetch.disabled;i++)await wait(10);input.value='TEST';}
 const expected=kind==='same'?1:kind==='scope-switch'?3:2;
 const count=calls.length;last=null;capturing=true;fetch.click();capturing=false;
 for(let i=0;i<1000&&fetch.disabled;i++)await wait(10);
 return{kind,expected,providerReads:calls.length,previousReads:count,synchronousChartSyncsWithRows:early.length,
   feedMatches:last?.[0]?.volume===(feed==='sip'?2000:1000),
   rows:last?.length??0,pass:calls.length===expected&&last?.length===210&&
   (kind==='same'||!early.length)&&last?.[0]?.volume===(feed==='sip'?2000:1000)};
}"""
if __name__=='__main__':
 root=Path(sys.argv[1]).resolve()
 with sync_playwright() as pw:
  browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
  results=[]
  for k in ['same','clock','feed','gen','account','expiry','future','scope-switch']:
   page,errors=measure(browser,root)
   try:
    result=page.evaluate(case,k);result['errors']=errors.copy()
    results.append(result);print(json.dumps(result),flush=True)
   finally:page.close()
  browser.close()
  if '--assert' in sys.argv:assert all(r['pass'] and not r['errors'] for r in results),results
