"""Select through actual search field and Enter key in an intercepted, in-memory fixture.
No account sign-in, external HTTP/WebSocket or provider access. Does not change production.
Usage: CHROMIUM=/path/to/chrome python selected-quote-dom.py /path/to/checkout
"""
import json, os, re, sys
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright
root=Path(sys.argv[1]).resolve()
template=(root/'tests/benchmark_selection.py').read_text()
setup=template[template.index('mock="""'):template.index('    result=page.evaluate')]
exec(setup+'    return page,errors,requests')
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
    page,errors,requests=measure(browser,root)
    assert page.evaluate("()=> typeof dpResearchSelect === 'function' && typeof DPPriceChart.sync === 'function'")
    page.evaluate("""async()=>{
      if(quoteRefresh)await quoteRefresh;
      const rows=dpExchange.expectedCompleted(Date.now(),210).map((date,i)=>({date,open:100+i/100,high:102+i/100,low:98+i/100,close:100+i/100,volume:1e6}));
      window.quoteProbe={selectedRequests:0, completed:0, chart:null};
      const sync=DPPriceChart.sync;
      DPPriceChart.sync=s=>{sync(s); if(s.ticker==='QTEST')quoteProbe.chart={ticker:s.ticker,rows:s.history?.length??0,price:s.quote?.price??null};};
      const original=dpMarket;
      dpMarket=async(path,body,signal)=>{
        if(path==='market'&&body.target==='QTEST')return {ticker:'QTEST',bars:rows,fetchedAt:new Date(Date.now()).toISOString(),historySource:'Alpaca IEX daily',warnings:[]};
        if(path==='finn-search')return {candidates:[]};
        if(path==='finn-quotes'&&body.symbols?.includes('QTEST')){
          quoteProbe.selectedRequests++;
          const bad={source:'Finnhub stock quote',symbol:'WRONG',price:7351.25,previousClose:85,asOf:new Date(Date.now()).toISOString()};
          quoteProbe.completed++;
          return {quotes:{QTEST:bad}};
        }
        return original(path,body,signal);
      };
    }""")
    page.locator('#paTarget').fill('QTEST');page.locator('#paTarget').press('Enter')
    page.wait_for_function("quoteProbe.completed>0 && !document.querySelector('#paFetch').disabled && quoteProbe.chart?.rows===210",timeout=12000)
    evidence=page.evaluate("""()=>({ticker:quoteProbe.chart.ticker,selectedPrice:quoteProbe.chart.price,canonicalPrice:dpSharedQuote('QTEST')?.price??null,header:document.querySelector('#dpStockPrice').textContent,rows:quoteProbe.chart.rows,requests:quoteProbe.selectedRequests})""")
    assert evidence['ticker']=='QTEST' and evidence['rows']==210,evidence
    assert not errors,errors
    print(json.dumps({'fixture':'all traffic intercepted; invalid response deliberately tagged with different symbol','chromium':browser.version,'data':evidence,'pass':evidence['selectedPrice'] is None and evidence['canonicalPrice'] is None and 'unavailable' in evidence['header'].lower()},indent=2))
    browser.close()
