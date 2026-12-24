"""Trustworthy browser-only landmarks: no driver polling in timed interval, no live account/provider.
Usage: CHROMIUM=... python fi-reopen.py FROZEN_HARNESS CHECKOUT [CYCLES]"""
from pathlib import Path
import sys
h=Path(sys.argv[1]).resolve();root=Path(sys.argv[2]).resolve();cycles=int(sys.argv[3]) if len(sys.argv)>3 else 10
s=(h/'tests/smoke_fundamental.py').read_text()
for old,new in [("ROOT=Path(__file__).resolve().parents[1]",f"ROOT=Path({str(root)!r})"),("page.wait_for_timeout(700)","page.locator('body.dashboard-ready').wait_for()")]:
 assert s.count(old)==1,old;s=s.replace(old,new)
# Refuse to start without OS-level network isolation. All transport is in-process fixture fulfillment.
import os
assert os.environ.get("DP_DISCONNECTED_FIXTURE")=="1"
assert Path('/proc/net/route').is_file()
assert not any(len(l.split())>1 and l.split()[1]=="00000000" for l in Path('/proc/net/route').read_text().splitlines()),"Default IPv4 route exists"
assert set(os.listdir('/proc/net/dev_snmp6')) <= {"lo"} if Path('/proc/net/dev_snmp6').is_dir() else True
# Drop speculative connection hints and remap vendor tag URLs to private, local fixture routes.
# This is a popup benchmark, not a test of production networking or authentication.
old="if f.name=='market-intelligence.js':"
assert s.count(old)==1
s=s.replace(old,"""if f.name=='index.html':
                import re
                markup=''.join(line for line in f.read_text().splitlines(keepends=True) if 'rel="preconnect"' not in line and 'rel="dns-prefetch"' not in line)
                markup=markup.replace('https://www.gstatic.com/firebasejs/','/dp-capital/__offline_sdk__/')
                assert 'securetoken.googleapis.com' not in markup
                r.fulfill(content_type='text/html',body=markup)
            elif f.name=='market-intelligence.js':""")
s=s.replace("if url.hostname=='www.gstatic.com' and 'firebase' in url.path:","if url.hostname=='dewey999.github.io' and url.path.startswith('/dp-capital/__offline_sdk__/'):")
s=s.replace("page=browser.new_page()","page=browser.new_page(service_workers='block');page.context.set_offline(True)")
s=s.replace("args=['--no-sandbox']","args=['--no-sandbox','--disable-background-networking','--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND']")
s=s.replace("r.fulfill(content_type='text/javascript',body=code.replace(anchor,hook+anchor))",'r.fulfill(content_type=\'text/javascript\',body=code.replace(anchor,hook+";window.__fiP3Calls=[];window.__fiP3Collect=false;function __fiP3Wrap(name,fn){return function(...args){if(!window.__fiP3Collect)return fn.apply(this,args);const t=performance.now();try{return fn.apply(this,args)}finally{window.__fiP3Calls.push({name,start:t,end:performance.now()})}}};earnOpen=__fiP3Wrap(\'earnOpen\',earnOpen);earnRender=__fiP3Wrap(\'earnRender\',earnRender);earnIdentity=__fiP3Wrap(\'earnIdentity\',earnIdentity);earnDockAnchor=__fiP3Wrap(\'earnDockAnchor\',earnDockAnchor);earnDefaultPosition=__fiP3Wrap(\'earnDefaultPosition\',earnDefaultPosition);earnPosition=__fiP3Wrap(\'earnPosition\',earnPosition);fiClear=__fiP3Wrap(\'fiClear\',fiClear);fiQuarterRows=__fiP3Wrap(\'fiQuarterRows\',fiQuarterRows);fiBalanceView=__fiP3Wrap(\'fiBalanceView\',fiBalanceView);fiWarmCore=__fiP3Wrap(\'fiWarmCore\',fiWarmCore);fiFetch=__fiP3Wrap(\'fiFetch\',fiFetch);fiRender=__fiP3Wrap(\'fiRender\',fiRender);fiDraw=__fiP3Wrap(\'fiDraw\',fiDraw);fiPaintOverview=__fiP3Wrap(\'fiPaintOverview\',fiPaintOverview);fiProfit=__fiP3Wrap(\'fiProfit\',fiProfit);fiSameRender=__fiP3Wrap(\'fiSameRender\',fiSameRender);fiStatementRows=__fiP3Wrap(\'fiStatementRows\',fiStatementRows);fiLatestStatement=__fiP3Wrap(\'fiLatestStatement\',fiLatestStatement);fiForeignRender=__fiP3Wrap(\'fiForeignRender\',fiForeignRender);fiForeignQuarterRender=__fiP3Wrap(\'fiForeignQuarterRender\',fiForeignQuarterRender);fiLatestHealth=__fiP3Wrap(\'fiLatestHealth\',fiLatestHealth);fiSectorHealth=__fiP3Wrap(\'fiSectorHealth\',fiSectorHealth);fiBreakdown=__fiP3Wrap(\'fiBreakdown\',fiBreakdown);fiList=__fiP3Wrap(\'fiList\',fiList);earnSourcesRender=__fiP3Wrap(\'earnSourcesRender\',earnSourcesRender);earnDraw=__fiP3Wrap(\'earnDraw\',earnDraw);fiReactionUI=__fiP3Wrap(\'fiReactionUI\',fiReactionUI);"+anchor))')
setup=s[:s.index(' # Explicit opening starts the SEC request.')]
code=r'''
 assert page.evaluate('[fiRequests,fiFilingRequests]')==[0,0]
 if page.locator('#earnPanel').is_visible():page.locator('#fiLoad').click()
 else:page.locator('#earnOpen').click()
 page.wait_for_function("""()=>document.querySelector('#fiLoadStatus').textContent.includes('SEC statements: loaded') && document.querySelector('#fiLoadStatus').textContent.includes('Filing details: loaded')""")
 for d in ['fiStatementsDisclosure','fiHistoryDisclosure','fiSourcesDisclosure']:
    if not page.locator('#'+d).evaluate('(e)=>e.open'):page.locator('#'+d+' > summary').click()
 page.wait_for_function("""()=>document.querySelector('#fiStatementsDisclosure').dataset.fiPending==='false'""")
 assert page.locator('#earnPanel .fi-metric').count()==8
 # Prime first cached reopening identically. Verify all disclosures stay open.
 page.locator('#earnClose').click();page.locator('#earnOpen').click()
 page.wait_for_function("document.querySelector('#fiLoadStatus').textContent.includes('cached')")
 page.evaluate("""()=>{
 const panel=document.querySelector('#earnPanel'),status=document.querySelector('#fiLoadStatus');
 const details=['fiStatementsDisclosure','fiHistoryDisclosure','fiSourcesDisclosure'].map(x=>document.getElementById(x));
 const values=()=>[...panel.querySelectorAll('.fi-metric')].map(c=>c.querySelector('[data-fi-value]').textContent).join('|');
 const currentBars=()=>[...document.querySelectorAll('#fiChart svg .fi-bar-value')].map(b=>b.textContent).join('|');
 const expectedBars='$20B|$26B|$32B|$38B|$44B|$50B|$56B|$62B';
 const expected=values(),chart=()=>document.querySelector('#fiChart svg')?.getAttribute('aria-label'), expectedChart=chart();
 if(!details.every(d=>d.open)||expected!=='$62B|$19B|$1.90|N/A|32.50×|$40B|$11B|$12.8B'||expectedChart!=='Revenue · quarterly · USD'||currentBars()!==expectedBars)throw Error('fixture value/expanded-state mismatch: '+expected+' / '+expectedChart+' / '+currentBars());
 const ok=()=>!panel.hidden&&status.textContent.includes('cached')&&details.every(d=>d.open)&&values()===expected&&chart()===expectedChart&&currentBars()===expectedBars;
 window.fiCycleRows=[];let row,obs;
 window.addEventListener('click',e=>{
   if(e.target.closest('#earnOpen')==null)return;
   const t0=performance.now();performance.mark('fi-p3-click');window.__fiP3Calls=[];window.__fiP3Collect=true;row={trusted:e.isTrusted,start:t0,fromClosed:panel.hidden,visibility:document.visibilityState};
   if(!row.fromClosed||!row.trusted||row.visibility!=='visible')throw Error('uncontrolled click');
   const r=row;
   const check=()=>{if(r.domMs===undefined&&ok()){r.domMs=performance.now()-t0;performance.mark('fi-p3-dom');return true}return r.domMs!==undefined};
   obs=new MutationObserver(check);obs.observe(panel,{subtree:true,childList:true,attributes:true,characterData:true});
   function frame(){if(performance.now()-t0>5000)throw Error('cached content deadline');if(!check()){requestAnimationFrame(frame);return;}
     r.firstReadyRafMs=performance.now()-t0;
     requestAnimationFrame(()=>{r.secondReadyRafMs=performance.now()-t0;obs.disconnect();performance.mark('fi-p3-second-raf');window.__fiP3Collect=false;r.calls=window.__fiP3Calls;window.fiCycleRows.push(r);row=null;});}
   requestAnimationFrame(frame);
 },true);
 window.addEventListener('click',e=>{
   if(row&&e.target.closest('#earnOpen')){row.handlerMs=performance.now()-row.start;if(ok()&&row.domMs===undefined){row.domMs=performance.now()-row.start;performance.mark('fi-p3-dom');}}
 },false);
 window.fiTestRetained={expected,expectedChart,expectedBars};
 }""")
 cdp=page.context.new_cdp_session(page);stream=[]
 cdp.on('Tracing.tracingComplete',lambda p:stream.append(p))
 cdp.send('Tracing.start',{'categories':'devtools.timeline,v8,disabled-by-default-v8.gc,blink.user_timing,toplevel','transferMode':'ReturnAsStream','options':'record-as-much-as-possible'})
 for i in range(CYCLES):
    page.locator('#earnClose').click();page.wait_for_function("document.querySelector('#earnPanel').hidden")
    page.locator('#earnOpen').click()
    page.wait_for_function("n=>fiCycleRows.length===n",arg=i+1)
 cdp.send('Tracing.end')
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
 rows=page.evaluate('fiCycleRows'); reqs=page.evaluate('[fiRequests,fiFilingRequests]')
 assert len(rows)==CYCLES and reqs==[1,1] and not errors,(len(rows),reqs,errors)
 assert all(all(isinstance(r.get(k),(float,int)) for k in ['handlerMs','domMs','firstReadyRafMs','secondReadyRafMs']) for r in rows)
 print(json.dumps({'cycles':rows,'requests':reqs,'pageErrors':errors,'retained':page.evaluate('fiTestRetained')}))
 browser.close()
'''
exec(compile(setup+code,'fi-reopen.py','exec'),{'__name__':'__main__','__file__':str(h/'tests/smoke_fundamental.py'),'CYCLES':cycles})
