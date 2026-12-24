"""Use the project's offline mock auth, providers, routes and WebSocket."""
from pathlib import Path
import sys, os, json, re
from playwright.sync_api import sync_playwright
from urllib.parse import urlsplit
lab=Path(__file__).resolve().parent
root=Path(sys.argv[1]).resolve()
source=(lab.parent/'tests/benchmark_selection.py').read_text()
setup=source[source.index('mock="""'):source.index('    result=page.evaluate')]
setup=setup.replace('page=browser.new_page()',"""page=browser.new_page(viewport={'width':1540,'height':950},device_scale_factor=float(os.getenv('DPR','1')))
    page.add_init_script('window.workerCount=0;window.jobs=[];window.Worker=class extends Worker{constructor(...args){super(...args);workerCount++;this.addEventListener("message",e=>jobs.push({ok:e.data.ok,ms:performance.now()-this.started}))}postMessage(...args){this.started=performance.now();return super.postMessage(...args)}};')
    session=page.context.new_cdp_session(page)
    session.send('Performance.enable')
    page.add_init_script('window.draws=[];window.changes=0;window.tasks=[];new PerformanceObserver(l=>tasks.push(...l.getEntries().map(x=>x.duration))).observe({type:"longtask"});')
    """).replace("if ROOT in f.parents and f.is_file():r.fulfill(path=f)",'''if f.name=='price-chart.js':
                code=f.read_text().replace('frame=0;draw();','frame=0;const t0=performance.now();draw();draws.push(performance.now()-t0);')
                r.fulfill(content_type='text/javascript',body=code)
            elif ROOT in f.parents and f.is_file():r.fulfill(path=f)''')
exec(setup+'    return page,session,errors,requests')
def metrics(s):
    return {x['name']:x['value'] for x in s.send('Performance.getMetrics')['metrics']}
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
    for i in range(int(sys.argv[2])):
        page,s,errors,requests=measure(browser,root)
        if os.getenv('RELOAD'):
            first=page.evaluate('times.alpaca')
            page.reload()
            page.wait_for_function('times.alpaca && times.finn && times.claude && finnRelayReady && document.body.classList.contains("dashboard-ready")',timeout=8000)
            print(json.dumps({'context':first,'reload':page.evaluate('times.alpaca')}),flush=True)
            page.close()
            continue
        before=metrics(s)
        result=page.evaluate((lab/'scenario.js').read_text(),int(os.getenv('LOOPS','1')))
        after=metrics(s)
        result['cdp']={k:after[k]-before[k] for k in ['LayoutCount','RecalcStyleCount','TaskDuration','ScriptDuration','LayoutDuration','JSHeapUsedSize','Nodes']}
        result['requests']=[n for n,_ in requests]
        result['heap']=after['JSHeapUsedSize']
        if os.getenv('SCREEN'):page.screenshot(path=os.getenv('SCREEN'))
        assert not errors, errors
        print(json.dumps(result),flush=True)
        page.close()
    browser.close()
