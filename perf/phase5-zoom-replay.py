"""Serial focused chart timing. Actual intercepted dashboard, no live accounts or providers.
Run only in disconnected namespace. Profiler mode separate from qualification timings."""
from pathlib import Path
from urllib.parse import urlsplit
import sys,os,json,re,gzip,hashlib
from playwright.sync_api import sync_playwright
assert os.environ.get('DP_DISCONNECTED_FIXTURE')=='1'
assert not any(len(l.split())>1 and l.split()[1]=='00000000' for l in Path('/proc/net/route').read_text().splitlines()),'Default IPv4 route exists'
assert not Path('/proc/net/dev_snmp6').is_dir() or set(os.listdir('/proc/net/dev_snmp6')) <= {'lo'},'Non-loopback IPv6 interface exists'
lab=Path(__file__).resolve().parent
root=Path(sys.argv[1]).resolve()
source=(lab.parent/'tests/benchmark_selection.py').read_text()
setup=source[source.index('mock="""'):source.index('    result=page.evaluate')]
def one(old,new):
 global setup
 assert setup.count(old)==1,old
 setup=setup.replace(old,new)
one("if url.hostname=='www.gstatic.com' and 'firebase' in url.path:","if url.hostname=='dewey999.github.io' and url.path.startswith('/dp-capital/__offline_sdk__/'):")
one("page=browser.new_page()","""page=browser.new_page(viewport={'width':1540,'height':950},device_scale_factor=2,service_workers='block')
    page.context.set_offline(True)
    session=page.context.new_cdp_session(page)
    session.send('Performance.enable')
    page.add_init_script('''window.dpDrawTrace=[];window.focusLong=[];window.focusLoaf=[];const kinds=PerformanceObserver.supportedEntryTypes||[];window.focusPerf=kinds;if(kinds.includes("longtask"))new PerformanceObserver(l=>focusLong.push(...l.getEntries().map(x=>({start:x.startTime,duration:x.duration})))).observe({type:"longtask"});if(kinds.includes("long-animation-frame"))new PerformanceObserver(l=>focusLoaf.push(...l.getEntries().map(x=>({start:x.startTime,duration:x.duration,blocking:x.blockingDuration,renderStart:x.renderStart,styleStart:x.styleAndLayoutStart,scripts:x.scripts.map(s=>({start:s.startTime,duration:s.duration,source:s.sourceURL,fn:s.sourceFunctionName,layout:s.forcedStyleAndLayoutDuration}))})))).observe({type:"long-animation-frame"});''')
    """)
one("if ROOT in f.parents and f.is_file():r.fulfill(path=f)",'''if ROOT in f.parents and f.name=='index.html' and f.is_file():
                markup=''.join(line for line in f.read_text().splitlines(keepends=True) if 'rel="preconnect"' not in line and 'rel="dns-prefetch"' not in line)
                markup=markup.replace('https://www.gstatic.com/firebasejs/','/dp-capital/__offline_sdk__/')
                assert 'securetoken.googleapis.com' not in markup
                r.fulfill(content_type='text/html',body=markup)
            elif ROOT in f.parents and f.name=='price-chart.js' and f.is_file():
                js=f.read_text()
                assert js.count('frame=0;draw();')==1
                js=js.replace('frame=0;draw();','frame=0;const start=performance.now();draw();const end=performance.now();window.dpDrawTrace.push({start,end,view:geometry&&shown.length?{period,count:shown.length,first:shown[0].date,last:shown.at(-1).date,firstClose:shown[0].close,lastClose:shown.at(-1).close,pw:geometry.pw,step:geometry.step,ph:geometry.ph,left:geometry.left,offset,limit:Number.isFinite(limit)?limit:null}:null});')
                r.fulfill(content_type='text/javascript',body=js)
            elif ROOT in f.parents and f.is_file():r.fulfill(path=f)''')
exec(setup+'    return page,session,errors,requests')
def metrics(s):return {x['name']:x['value'] for x in s.send('Performance.getMetrics')['metrics']}
keys=['JSHeapUsedSize','Nodes','JSEventListeners','Documents','Frames','TaskDuration','ScriptDuration','LayoutCount','RecalcStyleCount','LayoutDuration','RecalcStyleDuration']
with sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path=os.environ['CHROMIUM'],args=['--no-sandbox','--disable-background-networking','--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND'])
 page,s,errors,requests=measure(browser,root)
 count=int(os.getenv('FOCUS_FRAMES','60'));profile_path=os.getenv('FOCUS_PROFILE')
 init=page.evaluate((lab/'phase5-zoom-focus.js').read_text(),{'trafficFirst':os.getenv('FOCUS_TRAFFIC_FIRST')=='1','count':count})
 page.evaluate('dpFocused.resetInstrumentation()')
 s.send('HeapProfiler.collectGarbage');start=metrics(s)
 if profile_path:
  s.send('Profiler.enable');s.send('Profiler.setSamplingInterval',{'interval':1000});s.send('Profiler.start')
 results=[]
 for mode in init['modeOrder']:
  before=metrics(s)
  r=page.evaluate('([mode,n])=>dpFocused.run(mode,n)',[mode,count])
  after=metrics(s)
  r['metrics']={key:after.get(key,0)-before.get(key,0) for key in keys};results.append(r)
 if profile_path:
  profile=s.send('Profiler.stop')['profile'];s.send('Profiler.disable')
  with gzip.open(profile_path,'wt') as f:json.dump(profile,f)
 # Real chart keyboard handler outside timing. Keep chart scope and
 # verify the zoom change and restored full viewport, not a period control.
 def visual():
  v=page.evaluate('dpFocused.visual()');v['rasterSHA256']=hashlib.sha256(v.pop('raster').encode()).hexdigest();return v
 page.locator('#dpPcReset').evaluate('e=>e.click()');page.evaluate('()=>new Promise(r=>requestAnimationFrame(r))')
 original=visual()
 page.locator('#dpPcCanvas').focus();page.keyboard.press('=');page.evaluate('()=>new Promise(r=>requestAnimationFrame(r))')
 zoomed=visual();assert zoomed['active']=='dpPcCanvas' and zoomed['view']['count']<original['view']['count'] and not zoomed['resetDisabled']
 page.keyboard.press('-');page.evaluate('()=>new Promise(r=>requestAnimationFrame(r))')
 restored=visual();assert restored['active']=='dpPcCanvas' and restored['view']['count']==original['view']['count'] and restored['resetDisabled']
 assert restored['view']==original['view'] and restored['rasterSHA256']==original['rasterSHA256']
 page.locator('#dpPcCanvas').evaluate('e=>e.blur()')
 perf=page.evaluate('({types:focusPerf,long:focusLong,loaf:focusLoaf,visibility:document.visibilityState,dpr:devicePixelRatio})')
 page.evaluate('dpFocused.resetInstrumentation()');s.send('HeapProfiler.collectGarbage');end=metrics(s)
 assert perf['visibility']=='visible' and perf['dpr']==2 and not errors,errors
 print(json.dumps({'init':init,'groups':results,'events':perf,'gcBefore':{k:start.get(k) for k in keys},'gcAfter':{k:end.get(k) for k in keys},'routes':[n for n,b in requests],'errors':errors,'profiled':bool(profile_path),'keyboardVisual':[original,zoomed,restored]},allow_nan=False),flush=True)
 page.close();browser.close()
