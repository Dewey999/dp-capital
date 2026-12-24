#!/usr/bin/env python3
"""Repeat exactly the startup and cold-selection prefix of Phase 4 concurrent mode.
Usage: DP_DISCONNECTED_FIXTURE=1 DPR=2 CHROMIUM=/path/to/chrome-headless-shell
 unshare --user --map-root-user --net python perf/phase5-startup-prefix.py CHECKOUT
The previous concurrent protocol did not emit traffic until three cold clicks
were complete. Keep its original SDK, fetch, observer and forced-GC setup, then
stop before the first repeat/traffic step. No physical display or provider claim.
"""
from pathlib import Path
import os,sys,time

assert os.environ.get('DP_DISCONNECTED_FIXTURE')=='1' and os.environ.get('DPR')=='2'
assert all(line.split(':')[0].strip()=='lo' for line in Path('/proc/net/dev').read_text().splitlines()[2:])
assert all(line.split()[0] in ('Iface','lo') for line in Path('/proc/net/route').read_text().splitlines() if line.strip())
assert all(line.split()[-1]=='lo' for line in Path('/proc/net/ipv6_route').read_text().splitlines() if line.strip())
# Reuse unchanged setup/instrumentation directly from the measured replay.
source=Path(__file__).with_name('phase3-market-replay.py').read_text()
anchor='with sync_playwright() as pw:';assert source.count(anchor)==1
exec(source.split(anchor,1)[0])
# Source prefix is mechanically truncated at the first post-cold operation.
scenario=(lab/'phase3-concurrent-scenario.js').read_text()
original="for(const t of ['TEST','ABCD','WXYZ',...Array(loops*2).fill(['TEST','ABCD','WXYZ']).flat()]){"
assert scenario.count(original)==1
scenario=scenario.replace(original,"for(const t of ['TEST','ABCD','WXYZ']){")
stop=' await sleep(400);\n const canvas=';assert scenario.count(stop)==1
scenario=scenario.split(stop,1)[0]+"\n out.streamBatches=sequence;out.streamRecords=sequence*tickers.length;out.workers=workerCount;out.jobs=jobs;out.tasks=tasks;return out;\n}"
with sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path=os.environ['CHROMIUM'],args=['--no-sandbox','--disable-background-networking','--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND'])
 page,s,errors,requests=measure(browser,root)
 startup=page.evaluate('({...times, fixtureCompletionObserved:performance.now()})')
 before=metrics(s)
 # Same explicit GC before the original concurrent scenario. This does not
 # describe native production startup or ordinary cold selection behavior.
 begin=time.perf_counter();s.send('HeapProfiler.collectGarbage');gc_wall=(time.perf_counter()-begin)*1000
 gc_before=metrics(s)
 result=page.evaluate(scenario,1)
 after=metrics(s)
 result['cdp']={k:after[k]-before[k] for k in ['LayoutCount','RecalcStyleCount','TaskDuration','ScriptDuration','LayoutDuration','JSHeapUsedSize','Nodes']}
 result['startupCDP']=before;result['postForcedGcCDP']=gc_before;result['forcedGcWallMs']=gc_wall
 result['requests']=[n for n,_ in requests]
 result['startup']=startup;result['heap']=after['JSHeapUsedSize']
 result.update(page.evaluate('({supportedPerf:perfSupported,loaf:loaf,visibility:document.visibilityState,devicePixelRatio:devicePixelRatio})'))
 assert not errors,errors
 assert result['visibility']=='visible' and result['devicePixelRatio']==2 and len(result['cold'])==3 and result['repeat']==[] and result['streamBatches']==0
 assert result['marketCalls']==result['quoteCalls']==3,(result['marketCalls'],result['quoteCalls'])
 assert all(j['ok'] for j in result['jobs'])
 print(json.dumps(result),flush=True)
 page.close();browser.close()
