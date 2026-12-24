"""Generate guarded Phase4 replay from frozen Phase3 exact-value probe. Trace mode separate."""
from pathlib import Path
import hashlib,sys
root=Path(sys.argv[1]).resolve();dst=Path(sys.argv[2]);s=(root/'perf/fi-reopen-comprehensive.py').read_text()
base=(root/'assets/js/market-intelligence.js').read_bytes();sig=hashlib.sha256(base).hexdigest();
old="setup=s[:s.index(' # Explicit opening starts the SEC request.')]";assert s.count(old)==1
prep=r'''
# Only the one preregistered candidate, served as final JS source on the normal local entrypoint.
# Parent/probe/overlay file signatures are saved by the runner. All other files remain the frozen tree.
if os.environ.get('DP_FI_EXPERIMENT_JS'):
 candidate=Path(os.environ['DP_FI_EXPERIMENT_JS']).resolve()
 needle='code=f.read_text()'
 assert s.count(needle)==1
 old='  if(hasWarmCore)void fiFetch();\n  earnRender(true);'
 new="  // Complete cached SEC data is rendered synchronously by earnRender below.\n  if(hasWarmCore)void fiFetch(true);\n  earnRender(true);\n  // Preserve expired-cache recovery if a cache TTL crosses during that render.\n  const completedKey=fiCurrent();\n  if(hasWarmCore&&!fiFlight&&fiDataKey===completedKey&&fiLastAttempt?.key===completedKey&&fiParts.core==='cached'&&fiParts.filings==='cached')\n   fiLastAttempt=fiAttemptReceipt(completedKey,true,fiCache.get(completedKey));"
 inject=f"code=f.read_text(); import hashlib; assert hashlib.sha256(code.encode()).hexdigest()=={BASE_HASH}; assert code.count({old!r})==1; overlay=Path({str(candidate)!r}).read_text(); assert overlay==code.replace({old!r},{new!r});code=overlay"
 s=s.replace(needle,inject)
'''.replace('{BASE_HASH}',repr(sig))
s=s.replace(old,prep+'\n'+old)
# Explicit exact retry count; older Phase3 assertion admitted >= one which could mask extra retries.
needle="assert earningsAfter['history']>=earningsBefore['history']+CYCLES and cacheOK is False,(earningsBefore,earningsAfter,cacheOK)"
assert s.count(needle)==1;s=s.replace(needle,"assert earningsAfter['history']==earningsBefore['history']+CYCLES and earningsAfter['upcoming']==earningsBefore['upcoming'] and cacheOK is False,(earningsBefore,earningsAfter,cacheOK)")
# Trace diagnostic uses exact same fixture, runtime bytes and stricter content proof but intentionally adds instruments.
fields=['earnOpen','earnRender','earnIdentity','earnDockAnchor','earnDefaultPosition','earnPosition','fiClear','fiQuarterRows','fiBalanceView','fiWarmCore','fiFetch','fiRender','fiDraw','fiPaintOverview','fiProfit','fiSameRender','fiStatementRows','fiLatestStatement','fiForeignRender','fiForeignQuarterRender','fiLatestHealth','fiSectorHealth','fiBreakdown','fiList','earnSourcesRender','earnDraw','fiReactionUI','earnFetch']
hook=";window.__p4Calls=[];window.__p4Collect=false;window.__p4Depth=0;function __p4Wrap(name,fn){return function(...args){if(!window.__p4Collect)return fn.apply(this,args);const t=performance.now(),depth=window.__p4Depth++;let out;try{return out=fn.apply(this,args)}finally{window.__p4Depth--;window.__p4Calls.push({name,start:t,end:performance.now(),depth,cacheHit:name==='fiSameRender'?out:undefined})}}};"
for k in fields:hook+=f'{k}=__p4Wrap({k!r},{k});'
# Note the prior replacement inserts hook_extra into this Python source string at runtime, so append to hook_extra only in trace mode.
needle="s=s.replace(needle,\"r.fulfill(content_type='text/javascript',body=code.replace(anchor,hook+\"+repr(hook_extra)+\"+anchor))\")"
assert s.count(needle)==1
s=s.replace(needle,"if os.environ.get('DP_FI_TRACE_OUTPUT'):hook_extra+="+repr(hook)+'\n'+needle)
# Inject trace mode instructions by modifying the build of code after the raw code string; no measurement in primary.
needle="exec(compile(setup+code,'fi-reopen.py','exec'),"
assert s.count(needle)==1
traceprep=r'''
if os.environ.get('DP_FI_TRACE_OUTPUT'):
 code=code.replace('const t0=performance.now();row=',"const t0=performance.now();performance.mark('fi-p4-click');window.__p4Calls=[];window.__p4Collect=true;window.__p4Depth=0;row=")
 code=code.replace('r.domMs=performance.now()-t0;return true',"r.domMs=performance.now()-t0;performance.mark('fi-p4-dom');return true")
 code=code.replace('if(ok()&&row.domMs===undefined)row.domMs=performance.now()-row.start;',"if(ok()&&row.domMs===undefined){row.domMs=performance.now()-row.start;performance.mark('fi-p4-dom');}")
 code=code.replace('obs.disconnect();window.fiCycleRows.push(r);',"obs.disconnect();performance.mark('fi-p4-second-raf');window.__p4Collect=false;r.calls=window.__p4Calls;window.fiCycleRows.push(r);")
 code=code.replace(' for i in range(CYCLES):',""" cdp=page.context.new_cdp_session(page);stream=[]
 cdp.on('Tracing.tracingComplete',lambda receipt:stream.append(receipt))
 cdp.send('Tracing.start',{'categories':'devtools.timeline,v8,disabled-by-default-v8.gc,blink.user_timing,toplevel','transferMode':'ReturnAsStream','options':'record-as-much-as-possible'})
 for i in range(CYCLES):""")
 code=code.replace(" rows=page.evaluate('fiCycleRows');",""" cdp.send('Tracing.end')
 for j in range(100):
    if stream:break
    page.wait_for_timeout(50)
 assert stream,'missing Chrome trace receipt'
 import gzip,base64
 with gzip.open(os.environ['DP_FI_TRACE_OUTPUT'],'wb') as trace:
    while True:
        d=cdp.send('IO.read',{'handle':stream[0]['stream']});trace.write(base64.b64decode(d['data']) if d.get('base64Encoded') else d['data'].encode())
        if d.get('eof'):break
 cdp.send('IO.close',{'handle':stream[0]['stream']})
 rows=page.evaluate('fiCycleRows');""")
'''
s=s.replace(needle,traceprep+'\n'+needle)
dst.write_text(s)
