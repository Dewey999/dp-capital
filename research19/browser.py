"""Reuse repository's offline browser harness. Never contact deployed services."""
from pathlib import Path
import json
h=Path(__file__).resolve().parents[1]/'tests/smoke_fundamental.py'
prefix=h.read_text().split(' # Stock selection automatically opens')[0]
prefix=prefix.replace('TEST','HOOD').replace('fiRequests++;','fiRequests++;return new Response(JSON.stringify(window.localCore));')
prefix=prefix.replace('fiFilingRequests++;','fiFilingRequests++;return new Response("{}",{status:503});')
prefix=prefix.replace(" page.evaluate(\"\"\"()=>{window.fiRequests", " page.evaluate('v=>window.localCore=v',core)\n page.evaluate(\"\"\"()=>{window.fiRequests")
exec(compile(prefix+"""
 page.set_default_timeout(5000)
 assert page.evaluate('fiRequests===0')
 if not page.locator('#earnPanel').is_visible():
    page.locator('#earnOpen').click()
 else:
    page.locator('#fiLoad').click()
 page.wait_for_function("fiRequests===1&&fiFilingRequests===1&&document.querySelector('#fiLoadStatus').textContent.includes('unavailable')",timeout=5000)
 print(page.locator('#fiOverview').text_content())
 print(page.locator('#fiLoadStatus').text_content())
 assert page.locator('#fiChart svg g[tabindex] .fi-bar-value').count()==8
 assert '5.08' in page.locator('#fiOverview').text_content()
 page.locator('#earnClose').click()
 page.locator('#earnOpen').click()
 page.wait_for_function("fiFilingRequests===2",timeout=5000)
 assert page.evaluate('fiRequests===1')
 assert not errors,errors
 browser.close()
 print('PASS. Eight revenue bars, core cache reused, failed filing detail retried on reopen.')
""",str(h),'exec'),{'__file__':str(h),'core':json.load(open('receipts.json'))['HOOD']['core']})
