"""Offline end-to-end reproduction of delayed, partial and failed SEC sections."""
from pathlib import Path
import json
h=Path(__file__).with_name('smoke_fundamental.py')
prefix=h.read_text().split(' # Complete data and calculations')[0]

prefix=prefix.replace('fiRequests++;',"""fiRequests++;
    window.startSEC=performance.now();
    if(fiRequests===1)await new Promise(resolve=>window.releaseSEC=resolve);
    return new Response(JSON.stringify(window.core));""")
prefix=prefix.replace('fiFilingRequests++;','fiFilingRequests++; return new Response("{}",{status:503});')
prefix=prefix.replace("if(path==='sec-financials')","if(path==='sec-financials')window.duplicate=true; if(path==='sec-financials')")
for symbol in ("NBIS", "TOST", "PLTR"):
 live=json.loads((h.parents[1]/f"assets/sec/history/{symbol}.json").read_bytes())
 exec(compile(prefix.replace("TEST",symbol)+"""
 page.set_default_timeout(6000)
 page.evaluate('window.finishName?.()')
 page.evaluate("window.core={ticker:'SYMBOL',identityVerified:true,source:'SEC EDGAR',partial:true,quarterly:[],annual:[],health:{},ttm:{},asOf:'2026-12-24'}")
 page.locator('#earnOpen').click()
 page.wait_for_function("document.querySelectorAll('#fiChart .fi-bar-value').length===COUNT")
 print('SYMBOL display latency in local replay (ms)',page.evaluate('performance.now()-startSEC'))
 assert page.evaluate('fiRequests===1&&fiFilingRequests===0&&!window.duplicate')
 assert live['asOf'] in page.locator('#fiMetricFreshness').text_content()
 assert format((live['quarterly'] or live['annual'])[0]['revenue'],',') in page.locator('#fiChartDetail').text_content()
 page.evaluate('releaseSEC()')
 page.wait_for_function("fiFilingRequests===1&&!document.querySelector('#fiLoad').disabled")
 assert page.locator('#fiChart .fi-bar-value').count()==COUNT
 assert 'partial' in page.locator('#fiLoadStatus').text_content()
 print(page.locator('#fiLoadStatus').text_content())
 page.evaluate("window.core.identityVerified=false")
 page.locator('#fiLoad').click()
 page.wait_for_function("fiRequests===2&&!document.querySelector('#fiLoad').disabled")
 assert page.locator('#fiChart .fi-bar-value').count()==0
 assert 'identity mismatch' in page.locator('#fiLoadStatus').text_content()
 page.evaluate('c=>window.core=c',live)
 page.locator('#fiLoad').click()
 page.wait_for_function("fiRequests===3&&!document.querySelector('#fiLoad').disabled")
 assert 'Saved SEC' not in page.locator('#fiLoadStatus').text_content()
 assert page.locator('#fiChart .fi-bar-value').count()==COUNT
 assert not errors,errors
 print('PASS partial recovery, issuer mismatch suppression and live replacement')
 browser.close()
""".replace("SYMBOL",symbol).replace("COUNT",str(len(live["quarterly"] or live["annual"]))),str(h),'exec'),{'__file__':str(h),'live':live})

# No bundled file for this synthetic symbol. Exercise the normal scoped cache.
original=h.read_text().split(' # Explicit opening starts')[0]
original=original.replace('window.fiTestRows=()',"""window.ageStatement=(age)=>{
  const entry=fiCache.get(fiCurrent());entry.core.at=Date.now()-age;
  delete entry.filings;
 };
 window.fiTestRows=()""")
original=original.replace('if(fiFail)return',"""if(fiFail)return""").replace("asOf:'SYNTHETIC FIXTURE — NOT MARKET DATA'", "asOf:'2026-12-13'")
exec(compile(original+"""
 page.set_default_timeout(6000)
 page.locator('#earnOpen').click()
 page.wait_for_function("fiRequests===1&&!document.querySelector('#fiLoad').disabled")
 page.evaluate("ageStatement(1800000);fiFail=true;fiFilingFail=true")
 page.locator('#fiLoad').click()
 page.wait_for_function("fiRequests===2&&!document.querySelector('#fiLoad').disabled")
 print(page.locator('#fiLoadStatus').text_content())
 assert 'Saved SEC' in page.locator('#fiLoadStatus').text_content()
 assert page.locator('#fiChart .fi-bar-value').count()==8
 page.evaluate('ageStatement(86400001)')
 page.locator('#fiLoad').click()
 page.wait_for_function("fiRequests===3&&!document.querySelector('#fiLoad').disabled")
 assert page.locator('#fiChart .fi-bar-value').count()==0
 assert not errors,errors
 print('PASS unbundled stock cache fallback and one-day cutoff')
 browser.close()
""",str(h),'exec'),{'__file__':str(h)})
