"""Deterministic control of the EXISTING identity timer for a selector/selection race.
No elapsed-time metric; actual dashboard code with fake accounts/providers and OS networking disabled.
The timer wrapper records the existing function and allows explicit test interleavings;
no runtime source bytes changed. Actual selector and nav event handlers execute.
"""
import os, sys, re, hashlib,json
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright
assert os.environ.get('DP_DISCONNECTED_FIXTURE')=='1'
assert {x.split(':')[0].strip() for x in Path('/proc/net/dev').read_text().splitlines()[2:] if ':' in x}<= {'lo'}
assert not any(len(l.split())>1 and l.split()[1]=='00000000' for l in Path('/proc/net/route').read_text().splitlines())
assert not Path('/proc/net/dev_snmp6').is_dir() or set(os.listdir('/proc/net/dev_snmp6'))<= {'lo'}
root=Path(sys.argv[1]).resolve()
source=(root/'tests/benchmark_selection.py').read_text()
setup=source[source.index('mock="""'):source.index('    result=page.evaluate')]
def one(old,new):
 global setup
 assert setup.count(old)==1,old
 setup=setup.replace(old,new)
one("if url.hostname=='www.gstatic.com' and 'firebase' in url.path:","if url.hostname=='dewey999.github.io' and url.path.startswith('/dp-capital/__offline_sdk__/'):")
one('page=browser.new_page()','page=browser.new_page(viewport={\'width\':1540,\'height\':950},service_workers=\'block\')\n    page.context.set_offline(True)\n    page.add_init_script("(()=>{const original=setInterval;window._diagIdentityPoll=null;window._diagPauseIdentityPoll=false;window.setInterval=function(fn,ms,...args){if(ms===300&&fn?.name===\'syncResearchIdentity\'){window._diagIdentityPoll=fn;return original(()=>{if(!window._diagPauseIdentityPoll)fn()},ms,...args)}return original(fn,ms,...args)}})()")')
one("if ROOT in f.parents and f.is_file():r.fulfill(path=f)",'''if ROOT in f.parents and f.name=='index.html' and f.is_file():
                markup=''.join(line for line in f.read_text().splitlines(keepends=True) if 'rel="preconnect"' not in line and 'rel="dns-prefetch"' not in line)
                markup=markup.replace('https://www.gstatic.com/firebasejs/','/dp-capital/__offline_sdk__/')
                assert 'securetoken.googleapis.com' not in markup
                r.fulfill(content_type='text/html',body=markup)
            elif ROOT in f.parents and f.is_file():r.fulfill(path=f)''')
exec(setup+'    return page,errors')
case="""async mode=>{
 const wait=ms=>new Promise(r=>setTimeout(r,ms)),until=async(pred,label)=>{for(let i=0;i<300&&!pred();i++)await wait(10);if(!pred())throw Error('Await '+label)};
 const state=()=>({account:currentAccount,rows:last?.history?.length||0,firstVolume:last?.history?.[0]?.volume??null,status:document.querySelector('#paMarketStatus').textContent,ticker:last?.ticker||''});
 if(typeof window._diagIdentityPoll!=='function')throw Error('Could not identify original identity poll');
 window._diagPauseIdentityPoll=true;window._diagIdentityPoll(); // settle original mock account before starting.
 const today=Date.now(),calls=[],events=[];let last=null,pending=null,delay=false;
 accounts={Main:normalizeAccount(),Second:normalizeAccount()};
 currentAccount='Main';updateAccountSelect();window._diagIdentityPoll();
 const rows=dpExchange.expectedCompleted(today,210).map((date,i)=>{let p=100+i/10;return{date,open:p,low:p-1,high:p+1,close:p,volume:1000}});
 const sinc=DPPriceChart.sync;
 DPPriceChart.sync=s=>{if(s.ticker==='TEST'||!s.ticker){last=s;events.push({ticker:s.ticker,n:s.history?.length||0,v:s.history?.[0]?.volume??null,account:currentAccount})}return sinc(s)};
 dpMarket=async(path,body,signal)=>{
   const ticker=body.target||body.symbols?.[0];
   if(path==='finn-search')return{candidates:[{ticker,company:ticker+' Synthetic'}]};
   if(path==='finn-quotes')return{quotes:{[ticker]:{source:'Finnhub stock quote',asOf:new Date(today).toISOString(),price:100,previousClose:99}}};
   if(path!=='market')return{};
   const account=currentAccount;calls.push({account,ticker});
   if(delay)await new Promise(r=>pending=r);
   return {ticker,bars:rows.map(r=>({...r,volume:account==='Second'?2000:1000})),historySource:'Alpaca IEX daily',fetchedAt:new Date(today).toISOString()};
 };
 const fetchButton=document.querySelector('#paFetch'),nav=document.querySelector('#proNav');
 nav.querySelector('[data-pro=market]').click();
 window.dpResearchSelect('TEST');
 await until(()=>!fetchButton.disabled&&state().firstVolume===1000,'initial history');
 const start=state();
 nav.querySelector('[data-pro=journal]').click();const selector=document.querySelector('#accountSelect');
 selector.value='Second';selector.dispatchEvent(new Event('change',{bubbles:true}));
 if(currentAccount!=='Second')throw Error('Actual selector handler did not switch');
 const afterSelector=state();
 nav.querySelector('[data-pro=market]').click();
 const afterNav=state();
 if(mode==='before')window._diagIdentityPoll(); // ordinary synchronous identity reset before reselection.
 delay=mode==='during';
 const index=events.length;
 window.dpResearchSelect('TEST');
 if(delay){
   await until(()=>!!pending,'new portfolio history flight');
   window._diagIdentityPoll();const release=pending;pending=null;release();delay=false;
 }
 await until(()=>!fetchButton.disabled,'selection settle');
 const afterSelection=state();
 if(mode==='after')window._diagIdentityPoll(); // simulate tick delayed until current rows have been admitted.
 const afterPoll=state();
 const firstPass=afterPoll.firstVolume===2000&&afterPoll.rows===210;
 const afterIndex=events.length;
 if(!firstPass){window.dpResearchSelect('TEST');await until(()=>!fetchButton.disabled&&state().firstVolume===2000,'recovery after poll');}
 const final=state();
 return{mode,accountChangedViaSelector:true,start,afterSelector,afterNav,afterSelection,afterPoll,firstPass,final,calls,staleDuringNewSelection:events.slice(index).some(e=>e.v===1000),recovery:final.rows===210&&final.firstVolume===2000,syncs:events.slice(index,afterIndex),navOldRows:afterNav.firstVolume===1000};
}"""
assets=['index.html','assets/js/journal.js','assets/js/market-intelligence.js','assets/js/price-chart.js','client-services.js']
def hashes():return {a:hashlib.sha256((root/a).read_bytes()).hexdigest() for a in assets}
locked=hashes()
with sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path=os.environ['CHROMIUM'],args=['--no-sandbox','--disable-background-networking','--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND'])
 for mode in ('after','during','before'):
  page,errors=measure(browser,root)
  try:
   result=page.evaluate(case,mode);result['errors']=errors
   print(json.dumps({'root':root.name,'assetSHA256':locked,'browser':browser.version,'result':result}),flush=True)
  finally:page.close()
 browser.close()
 assert hashes()==locked,'Runtime source changed during test'
