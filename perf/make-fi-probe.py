"""Prepare fixture-strengthened Phase3 timing probe and separate trace-only variant from preserved P2 probe."""
from pathlib import Path
import sys
src=Path(sys.argv[1]);out=Path(sys.argv[2]);s=src.read_text()
old="const panel=document.querySelector('#earnPanel'),status=document.querySelector('#fiLoadStatus'),cards=[...panel.querySelectorAll('.fi-metric')];"
new="const panel=document.querySelector('#earnPanel'),status=document.querySelector('#fiLoadStatus');"
assert s.count(old)==1;s=s.replace(old,new)
old="const values=()=>cards.map(c=>c.querySelector('[data-fi-value]').textContent).join('|');"
new="""const values=()=>[...panel.querySelectorAll('.fi-metric')].map(c=>c.querySelector('[data-fi-value]').textContent).join('|');
 const currentBars=()=>[...document.querySelectorAll('#fiChart svg .fi-bar-value')].map(b=>b.textContent).join('|');
 const expectedBars='$20B|$26B|$32B|$38B|$44B|$50B|$56B|$62B';"""
assert s.count(old)==1;s=s.replace(old,new)
old="if(!details.every(d=>d.open)||!expectedChart)throw Error('missing expanded state');"
new="""if(!details.every(d=>d.open)||expected!=='$62B|$19B|$1.90|N/A|32.50×|$40B|$11B|$12.8B'||expectedChart!=='Revenue · quarterly · USD'||currentBars()!==expectedBars)throw Error('fixture value/expanded-state mismatch: '+expected+' / '+expectedChart+' / '+currentBars());"""
assert s.count(old)==1;s=s.replace(old,new)
old="&&values()===expected&&chart()===expectedChart;"
assert s.count(old)==1;s=s.replace(old,"&&panel.isConnected&&panel===document.getElementById('earnPanel')&&status===document.getElementById('fiLoadStatus')&&details.every(d=>d.isConnected&&d===document.getElementById(d.id))&&values()===expected&&chart()===expectedChart&&currentBars()===expectedBars;")
s=s.replace("window.fiTestRetained={expected,expectedChart};","window.fiTestRetained={expected,expectedChart,expectedBars};")
(out/'fi-reopen-verified.py').write_text(s)
# Additional diagnostic only; synchronous function timings are nested/inclusive.
# Use exact source functions with no replacement calculations, all builds instrumented equally.
anchor='                r.fulfill(content_type=\'text/javascript\',body=code.replace(anchor,hook+anchor))'
# This line belongs to the READ fixture, not present literally in the wrapper: insert one more replacement before compile.
fields=['earnOpen','earnRender','earnIdentity','earnDockAnchor','earnDefaultPosition','earnPosition','fiClear','fiQuarterRows','fiBalanceView','fiWarmCore','fiFetch','fiRender','fiDraw','fiPaintOverview','fiProfit','fiSameRender','fiStatementRows','fiLatestStatement','fiForeignRender','fiForeignQuarterRender','fiLatestHealth','fiSectorHealth','fiBreakdown','fiList','earnSourcesRender','earnDraw','fiReactionUI']
# Build explicit bindings to mutable lexical function declarations (no eval in the browser).
hook=';window.__fiP3Calls=[];window.__fiP3Collect=false;function __fiP3Wrap(name,fn){return function(...args){if(!window.__fiP3Collect)return fn.apply(this,args);const t=performance.now();try{return fn.apply(this,args)}finally{window.__fiP3Calls.push({name,start:t,end:performance.now()})}}};'
for k in fields:hook+=f'{k}=__fiP3Wrap({k!r},{k});'
needle="setup=s[:s.index(' # Explicit opening starts the SEC request.')]"
assert s.count(needle)==1
s=s.replace(needle,"s=s.replace("+repr('r.fulfill(content_type=\'text/javascript\',body=code.replace(anchor,hook+anchor))')+","+repr('r.fulfill(content_type=\'text/javascript\',body=code.replace(anchor,hook+'+repr(hook)+'+anchor))')+")\n"+needle)
s=s.replace('const t0=performance.now();row=', 'const t0=performance.now();performance.mark(\'fi-p3-click\');window.__fiP3Calls=[];window.__fiP3Collect=true;row=')
s=s.replace('r.domMs=performance.now()-t0;return true','r.domMs=performance.now()-t0;performance.mark(\'fi-p3-dom\');return true')
s=s.replace('if(ok()&&row.domMs===undefined)row.domMs=performance.now()-row.start;','if(ok()&&row.domMs===undefined){row.domMs=performance.now()-row.start;performance.mark(\'fi-p3-dom\');}')
s=s.replace('obs.disconnect();window.fiCycleRows.push(r);','obs.disconnect();performance.mark(\'fi-p3-second-raf\');window.__fiP3Collect=false;r.calls=window.__fiP3Calls;window.fiCycleRows.push(r);')
s=s.replace(' for i in range(CYCLES):',''' cdp=page.context.new_cdp_session(page);stream=[]
 cdp.on('Tracing.tracingComplete',lambda p:stream.append(p))
 cdp.send('Tracing.start',{'categories':'devtools.timeline,v8,disabled-by-default-v8.gc,blink.user_timing,toplevel','transferMode':'ReturnAsStream','options':'record-as-much-as-possible'})
 for i in range(CYCLES):''')
s=s.replace(" rows=page.evaluate('fiCycleRows');",''' cdp.send('Tracing.end')
 for j in range(100):
    if stream:break
    page.wait_for_timeout(50)
 assert stream, 'missing Chrome trace receipt'
 import gzip,base64
 with gzip.open(os.environ['DP_TRACE_OUTPUT'],'wb') as trace:
    while True:
        data=cdp.send('IO.read',{'handle':stream[0]['stream']});trace.write(base64.b64decode(data['data']) if data.get('base64Encoded') else data['data'].encode())
        if data.get('eof'):break
 cdp.send('IO.close',{'handle':stream[0]['stream']})
 rows=page.evaluate('fiCycleRows');''')
(out/'fi-reopen-traced.py').write_text(s)
