"""Non-timed Linux smoke of the generated LOCAL chart component HTML; not native qualification.
Run only under DP_DISCONNECTED_FIXTURE=1 unshare --user --map-root-user --net ...
"""
from pathlib import Path
from urllib.parse import urlsplit
import hashlib,os,sys,json,re,time
from playwright.sync_api import sync_playwright
assert os.environ.get('DP_DISCONNECTED_FIXTURE')=='1' and Path('/proc/net/route').is_file()
assert not any(len(x.split())>1 and x.split()[1]=='00000000' for x in Path('/proc/net/route').read_text().splitlines())
if Path('/proc/net/dev_snmp6').is_dir():assert set(os.listdir('/proc/net/dev_snmp6'))<={'lo'}
artifact=Path(sys.argv[1]).resolve();manifest=json.loads(artifact.with_suffix('.manifest.json').read_text());assert hashlib.sha256(artifact.read_bytes()).hexdigest()==manifest['htmlSha256'] and manifest['noLiveApp'] is True
assert manifest['runtimeCommit']=='41f810a92c0994fb820035e1497206e066b90542' and manifest['runtimeTree']=='d860647a484810578775a331517e483fa15da0da'
requests=[];errors=[];console_errors=[];steps=[]
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ['CHROMIUM'],args=['--no-sandbox','--no-proxy-server','--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND'])
 c=b.new_context(offline=True,service_workers='block',viewport={'width':1440,'height':900})
 p=c.new_page();p.set_default_timeout(8000)
 p.on('request',lambda r:requests.append(r.url));p.on('pageerror',lambda e:errors.append(str(e)));p.on('console',lambda m:console_errors.append(m.text) if m.type=='error' else None)
 # No external route even if an unexpected request were attempted; actual file itself is never remapped or hosted.
 def route(r):
  if r.request.url==artifact.as_uri():r.continue_()
  else:r.abort()
 p.route('**/*',route)
 p.goto(artifact.as_uri(),wait_until='load')
 # Playwright's wait_for_function uses eval under the page's CSP; never bypass CSP.
 # Direct read-only browser debug expressions explicitly disallow unsafe eval, normal trusted controls remain locators.
 cdp=c.new_cdp_session(p)
 def js(expression,awaitPromise=False):
  r=cdp.send('Runtime.evaluate',{'expression':expression,'returnByValue':True,'awaitPromise':awaitPromise,'allowUnsafeEvalBlockedByCSP':False})
  if 'exceptionDetails' in r:raise RuntimeError(str(r['exceptionDetails']))
  return r['result'].get('value')
 def wait(expression,timeout=8000):
  end=time.monotonic()+timeout/1000
  while time.monotonic()<end:
   if js(expression):return
   p.wait_for_timeout(50)
  raise AssertionError('Local fixture condition timed out: '+expression+'; state='+json.dumps(js("({period:document.querySelector('[data-pc-period][aria-pressed=true]')?.dataset.pcPeriod,readout:document.querySelector('#dpPcReadout')?.textContent,empty:document.querySelector('#dpPcEmpty')?.textContent,hidden:document.querySelector('#dpPcEmpty')?.hidden,error:document.querySelector('#fixtureError')?.textContent,selected:document.querySelector('#fixtureSelected')?.textContent,stamp:document.querySelector('#dpPcStamp')?.textContent})"))+'; completed='+json.dumps(steps)+'; page errors='+json.dumps(errors)+'; console errors='+json.dumps(console_errors))
 wait("document.querySelector('#fixtureSelected').textContent.includes('DEMO-A')&&document.querySelector('#dpPcEmpty').hidden&&document.querySelector('#dpPcReadout').textContent.includes(' · O $')")
 script_hashes=[hashlib.sha256(v.encode()).hexdigest() for v in js("Array.from(document.scripts,s=>s.textContent)")];assert script_hashes==manifest['scriptHashes'];assert p.locator('script[src]').count()==0 and p.locator('form').count()==0 and p.locator('input[type=password]').count()==0
 assert p.locator('meta[http-equiv="Content-Security-Policy"]').get_attribute('content')==manifest['contentSecurityPolicy']
 assert js("""(()=>{const c=document.querySelector('#dpPcCanvas');return c.width>0&&c.height>0&&c.getContext('2d').getImageData(0,0,c.width,c.height).data.some((x,i)=>i%4===3&&x>0)})()""")
 steps.append({'case':'exact source, inert file URL, CSP script hash and nonblank canvas','pass':True})
 def frames():js('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true))))',True)
 def loaded():wait("(()=>{const text=document.querySelector('#dpPcReadout').textContent,period=document.querySelector('[data-pc-period][aria-pressed=true]')?.dataset.pcPeriod;return document.querySelector('#dpPcEmpty').hidden&&!text.includes('NaN')&&(text.includes(' · O $')||(period==='1D'&&text.includes(' · Developing quote-only · observed O $')&&text.includes('V unavailable')))})()")
 for period in ['1D','1W','1M','3M','6M','YTD','1Y','MAX']:
  target=p.locator(f'[data-pc-period="{period}"]');assert target.count()==1,period;target.click();loaded();frames();assert target.get_attribute('aria-pressed')=='true';steps.append({'case':'timeframe '+period,'pass':True,'readout':p.locator('#dpPcReadout').text_content()})
 for mode in ['line','candles']:
  t=p.locator(f'[data-pc-type="{mode}"]');t.click();frames();assert t.get_attribute('aria-pressed')=='true'
 canvas=p.locator('#dpPcCanvas');canvas.focus();canvas.press('+');frames();assert not p.locator('#dpPcReset').is_disabled();p.locator('#dpPcReset').click();frames();assert p.locator('#dpPcReset').is_disabled()
 canvas.focus();canvas.press('ArrowLeft');frames();assert not js("document.querySelector('#dpPcHoverReadout').hidden");assert p.locator('#dpPcHoverReadout').text_content()
 for k in ['dpPcSR','dpPcVolume']:
  q=p.locator('#'+k);before=q.is_checked();q.click();frames();assert q.is_checked()!=before;q.click();frames()
 p.locator('#dpPcExpand').click();frames();assert js("document.querySelector('#dpPriceChart').classList.contains('dp-pc-expanded')");p.keyboard.press('Escape');frames();assert not js("document.querySelector('#dpPriceChart').classList.contains('dp-pc-expanded')")
 steps.append({'case':'line/candle, keyboard zoom/reset/hover, S/R and volume, Expand/Escape','pass':True})
 a=p.locator('#fixtureSelected').text_content();d0=p.locator('#dpPcReadout').text_content();p.locator('[data-fixture-ticker="DEMO-B"]').click();loaded();frames();assert p.locator('#fixtureSelected').text_content().startswith('DEMO-B') and a!=p.locator('#fixtureSelected').text_content() and d0!=p.locator('#dpPcReadout').text_content();p.locator('[data-fixture-ticker="DEMO-A"]').click();loaded();frames();assert p.locator('#fixtureSelected').text_content().startswith('DEMO-A')
 steps.append({'case':'two explicit synthetic series selections distinct chart','pass':True})
 for theme in ['light','dark','oled']:
  p.locator(f'[data-fixture-theme="{theme}"]').click();frames();assert p.locator('html').get_attribute('data-mode')==('light' if theme=='light' else 'dark');assert p.locator('html').get_attribute('data-theme')==('mono' if theme=='oled' else None)
  for w in ['1120px','720px','420px']:
   p.locator(f'[data-fixture-width="{w}"]').click();frames();assert js('document.querySelector("#proApp").clientWidth<=parseFloat(getComputedStyle(document.querySelector("#proApp")).getPropertyValue("--fixture-width"))');assert js('document.documentElement.scrollWidth<=innerWidth+2');loaded()
 p.set_viewport_size({'width':390,'height':844});frames();loaded();assert js('document.documentElement.scrollWidth<=innerWidth+2')
 steps.append({'case':'light/dark/OLED and wide/compact/narrow, 390px viewport no horizontal overflow','pass':True})
 old=p.locator('#fixtureSelected').text_content();p.locator('#fixturePulse').click();wait('document.querySelector("#fixtureSelected").textContent!=='+json.dumps(old));p.locator('#fixturePulse').click();assert p.locator('#fixturePulse').get_attribute('aria-pressed')=='false';steps.append({'case':'bounded local quote pulse start/stop only','pass':True})
 p.locator('#fixtureCadence').click();wait("document.querySelector('#fixtureResult').textContent.includes('Browser callback cadence ONLY')",12000);steps.append({'case':'browser callback diagnostic explicit physical-display limitation','pass':True,'cadenceNotNative':p.locator('#fixtureResult').text_content()})
 assert p.locator('#fixtureError').is_hidden() and not errors and not console_errors,(errors,console_errors)
 assert all(urlsplit(u).scheme in ['file','blob','data'] for u in requests),requests
 if os.environ.get('DP_FIXTURE_SCREENSHOT'):
  p.set_viewport_size({'width':1440,'height':900});p.locator('[data-fixture-width="1120px"]').click();p.locator('[data-fixture-theme="oled"]').click();frames();p.screenshot(path=os.environ['DP_FIXTURE_SCREENSHOT'],full_page=True)
 steps.append({'case':'zero observed external request attempts and page/console errors','pass':True,'localRequestCount':len(requests)})
 print(json.dumps({'scope':'Actual Linux Chrome local file component smoke; not Windows/macOS native and not full app or authentication','artifactSha256':manifest['htmlSha256'],'version':b.version,'steps':steps,'errors':errors,'consoleErrors':console_errors,'requests':[{'scheme':urlsplit(u).scheme} for u in requests]},indent=2));b.close()
