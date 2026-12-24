"""Disconnected market interaction replay. Same Phase2 scenario, ephemeral network hardening.
Usage: DP_DISCONNECTED_FIXTURE=1 CHROMIUM=/path/to/chrome unshare --user --map-root-user --net python perf/phase3-market-replay.py CHECKOUT
All identity/provider payloads are synthetic; no real login, provider, external network or production action.
"""
from pathlib import Path
import sys, os, json, re
from playwright.sync_api import sync_playwright
from urllib.parse import urlsplit
assert os.environ.get('DP_DISCONNECTED_FIXTURE')=='1'
assert Path('/proc/net/route').is_file()
assert not any(len(l.split())>1 and l.split()[1]=='00000000' for l in Path('/proc/net/route').read_text().splitlines()), 'Default IPv4 route exists'
assert not Path('/proc/net/dev_snmp6').is_dir() or set(os.listdir('/proc/net/dev_snmp6')) <= {'lo'}, 'Non-loopback IPv6 interface exists'
lab=Path(__file__).resolve().parent
root=Path(sys.argv[1]).resolve()
source=(lab.parent/'tests/benchmark_selection.py').read_text()
setup=source[source.index('mock="""'):source.index('    result=page.evaluate')]
def one(old,new):
 global setup
 assert setup.count(old)==1,old
 setup=setup.replace(old,new)
one("if url.hostname=='www.gstatic.com' and 'firebase' in url.path:","if url.hostname=='dewey999.github.io' and url.path.startswith('/dp-capital/__offline_sdk__/'):")
one("if(typeof dpHasKeys!=='function')return;","if(document.body?.classList.contains('dashboard-ready'))times.dashboardReady??=performance.now();if(typeof dpHasKeys!=='function')return;")
one('page=browser.new_page()',"""page=browser.new_page(viewport={'width':1540,'height':950},device_scale_factor=float(os.getenv('DPR','1')),service_workers='block')
    page.context.set_offline(True)
    page.add_init_script('window.workerCount=0;window.jobs=[];window.Worker=class extends Worker{constructor(...args){super(...args);workerCount++;this.addEventListener("message",e=>jobs.push({ok:e.data.ok,ms:performance.now()-this.started}))}postMessage(...args){this.started=performance.now();return super.postMessage(...args)}};')
    session=page.context.new_cdp_session(page)
    session.send('Performance.enable')
    page.add_init_script('window.draws=[];window.changes=0;window.tasks=[];window.loaf=[];const supported=PerformanceObserver.supportedEntryTypes||[];window.perfSupported=supported;if(supported.includes("longtask"))new PerformanceObserver(l=>tasks.push(...l.getEntries().map(x=>x.duration))).observe({type:"longtask"});if(supported.includes("long-animation-frame"))new PerformanceObserver(l=>loaf.push(...l.getEntries().map(x=>({duration:x.duration,blockingDuration:x.blockingDuration})))).observe({type:"long-animation-frame"});')
    """)
one("if ROOT in f.parents and f.is_file():r.fulfill(path=f)",'''if ROOT in f.parents and f.name=='index.html' and f.is_file():
                markup=''.join(line for line in f.read_text().splitlines(keepends=True) if 'rel="preconnect"' not in line and 'rel="dns-prefetch"' not in line)
                markup=markup.replace('https://www.gstatic.com/firebasejs/','/dp-capital/__offline_sdk__/')
                assert 'securetoken.googleapis.com' not in markup
                r.fulfill(content_type='text/html',body=markup)
            elif ROOT in f.parents and f.name=='price-chart.js' and f.is_file():
                source=f.read_text()
                assert source.count('frame=0;draw();')==1, 'draw instrumentation anchor changed'
                code=source.replace('frame=0;draw();','frame=0;const t0=performance.now();draw();draws.push(performance.now()-t0);')
                r.fulfill(content_type='text/javascript',body=code)
            elif ROOT in f.parents and f.is_file():r.fulfill(path=f)''')
exec(setup+'    return page,session,errors,requests')
def metrics(s):return {x['name']:x['value'] for x in s.send('Performance.getMetrics')['metrics']}
with sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path=os.environ['CHROMIUM'],args=['--no-sandbox','--disable-background-networking','--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND'])
 page,s,errors,requests=measure(browser,root)
 # Same Phase2 scenario; use fixed fixture clocks and explicit controlled provider delays.
 startup=page.evaluate('({...times, fixtureCompletionObserved:performance.now()})')
 before=metrics(s)
 if os.getenv('STRESS'):
  s.send('HeapProfiler.collectGarbage');gc_before=metrics(s)
 scenario='phase3-concurrent-scenario.js' if os.getenv('STRESS') else 'scenario.js'
 result=page.evaluate((lab/scenario).read_text(),int(os.getenv('LOOPS','1')))
 after=metrics(s)
 result['cdp']={k:after[k]-before[k] for k in ['LayoutCount','RecalcStyleCount','TaskDuration','ScriptDuration','LayoutDuration','JSHeapUsedSize','Nodes']}
 result['requests']=[n for n,_ in requests]
 result['heap']=after['JSHeapUsedSize'];result['startup']=startup
 result.update(page.evaluate('({supportedPerf:perfSupported,loaf:loaf,visibility:document.visibilityState,devicePixelRatio:devicePixelRatio})'))
 if os.getenv('STRESS'):
  s.send('HeapProfiler.collectGarbage');gc_after=metrics(s)
  result['postGC']={k:[gc_before.get(k),gc_after.get(k)] for k in ['JSHeapUsedSize','Nodes','JSEventListeners','Documents','Frames']}
 assert not errors,errors
 assert result['visibility']=='visible' and all(j['ok'] for j in result['jobs'])
 print(json.dumps(result),flush=True)
 page.close();browser.close()
