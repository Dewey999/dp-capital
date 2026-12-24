"""Reuse repository's offline browser harness. Never contact deployed services."""
from pathlib import Path
import json
h=Path(__file__).resolve().parents[1]/'tests/smoke_fundamental.py'
prefix=h.read_text().split(' # Explicit opening starts')[0]
prefix=prefix.replace('fiRequests++;','fiRequests++;return new Response(JSON.stringify(window.localCore));')
prefix=prefix.replace('fiFilingRequests++;','fiFilingRequests++;return new Response("{}",{status:503});')
prefix=prefix.replace(" page.evaluate(\"\"\"()=>{window.fiRequests", " page.evaluate('v=>window.localCore=v',core)\n page.evaluate(\"\"\"()=>{window.fiRequests")
prefix=prefix[:prefix.index(' # Complete data and calculations')]+" page.evaluate('window.finishName?.()')\n"
receipts=json.loads(Path('receipts.json').read_text())
for ticker,n,years in [('HOOD',8,5),('COIN',8,5),('MSTR',8,5),('ANT',7,3),('SPCX',6,3)]:
 exec(compile(prefix.replace('TEST',ticker)+"""
 page.set_default_timeout(5000)
 assert page.evaluate('fiRequests===0')
 if not page.locator('#earnPanel').is_visible():
    page.locator('#earnOpen').click()
 else:
    page.locator('#fiLoad').click()
 page.wait_for_function("fiRequests===1&&fiFilingRequests===1&&document.querySelector('#fiLoadStatus').textContent.includes('unavailable')",timeout=5000)
 print(page.locator('#fiOverview').text_content())
 print(page.locator('#fiLoadStatus').text_content())
 assert page.locator('#fiChart svg g[tabindex] .fi-bar-value').count()==n,ticker
 page.locator('[data-fi-period=annual]').click()
 assert page.locator('#fiChart svg g[tabindex] .fi-bar-value').count()==years,ticker
 page.locator('[data-fi-period=quarterly]').click()
 if ticker=='HOOD':assert '5.08' in page.locator('#fiOverview').text_content()
 page.locator('#earnClose').click()
 page.locator('#earnOpen').click()
 page.wait_for_function("fiFilingRequests===2",timeout=5000)
 assert page.evaluate('fiRequests===1')
 assert not errors,errors
 browser.close()
 print('PASS',ticker,n,years,'core cache reused, failed filing detail retried on reopen.')
""",str(h),'exec'),{'__file__':str(h),'core':receipts[ticker]['core'],'ticker':ticker,'n':n,'years':years})
