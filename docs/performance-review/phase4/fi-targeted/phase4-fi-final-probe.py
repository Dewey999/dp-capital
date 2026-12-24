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

mode=os.environ.get('DP_FI_EARNINGS_MODE','degraded')
assert mode in ['complete','degraded']
needle='window.fiTimingMissing=false;'
assert s.count(needle)==1
s=s.replace(needle,needle+'window.p3EarnCalls={upcoming:0,history:0};window.p3EarnMode='+repr(mode)+';')
needle='dpMarket=async function(name){'
assert s.count(needle)==1
handlers="""if(name==='finn-earnings'){p3EarnCalls.upcoming++;"""+("return {ticker:body.target,from:body.from,to:body.to,events:[{ticker:body.target,date:'2026-12-29',hour:'amc',quarter:4,year:2026,estimates:{revenue:64000000000,dilutedEps:2.0},comparisons:{revenue:6.0,dilutedEps:4.0}}]};" if mode=='complete' else "return {};")+"""}
   if(name==='finn-eps-history'){p3EarnCalls.history++;"""+("return {ticker:body.target,periods:[{period:'2026-06-30',actual:1.7,estimate:1.65},{period:'2026-09-30',actual:1.9,estimate:1.85}]};" if mode=='complete' else "return {};")+"""}"""
s=s.replace(needle,'dpMarket=async function(name,body){'+handlers)
needle="r.fulfill(content_type='text/javascript',body=code.replace(anchor,hook+anchor))"
assert s.count(needle)==1
hook_extra="window.p3EarnCacheOK=()=>{const k=earnCurrent(),entry=earnCache.get(k);return entry?.refreshKey===earnRefreshKey(k)&&fiFresh(entry,Date.now(),300000)&&!earnFlight};"
hook_extra+=";window.p4ValReady=()=>{const t=earnStock?.ticker,v=dpValCache.get(t);return dpValScope===JSON.stringify([activeUid,dpCredentialGeneration])&&!!v&&Date.now()-v.at>=0&&Date.now()-v.at<v.ttl&&v.data?.ticker===t&&v.data?.source==='Finnhub'&&v.data?.peBasis==='peTTM'&&v.data?.peTtm===32.5};"
if os.environ.get('DP_FI_TRACE_OUTPUT'):hook_extra+=";window.__p4Calls=[];window.__p4Collect=false;window.__p4Depth=0;function __p4Wrap(name,fn){return function(...args){if(!window.__p4Collect)return fn.apply(this,args);const t=performance.now(),depth=window.__p4Depth++;let out;try{return out=fn.apply(this,args)}finally{window.__p4Depth--;window.__p4Calls.push({name,start:t,end:performance.now(),depth,cacheHit:name==='fiSameRender'?out:undefined})}}};earnOpen=__p4Wrap('earnOpen',earnOpen);earnRender=__p4Wrap('earnRender',earnRender);earnIdentity=__p4Wrap('earnIdentity',earnIdentity);earnDockAnchor=__p4Wrap('earnDockAnchor',earnDockAnchor);earnDefaultPosition=__p4Wrap('earnDefaultPosition',earnDefaultPosition);earnPosition=__p4Wrap('earnPosition',earnPosition);fiClear=__p4Wrap('fiClear',fiClear);fiQuarterRows=__p4Wrap('fiQuarterRows',fiQuarterRows);fiBalanceView=__p4Wrap('fiBalanceView',fiBalanceView);fiWarmCore=__p4Wrap('fiWarmCore',fiWarmCore);fiFetch=__p4Wrap('fiFetch',fiFetch);fiRender=__p4Wrap('fiRender',fiRender);fiDraw=__p4Wrap('fiDraw',fiDraw);fiPaintOverview=__p4Wrap('fiPaintOverview',fiPaintOverview);fiProfit=__p4Wrap('fiProfit',fiProfit);fiSameRender=__p4Wrap('fiSameRender',fiSameRender);fiStatementRows=__p4Wrap('fiStatementRows',fiStatementRows);fiLatestStatement=__p4Wrap('fiLatestStatement',fiLatestStatement);fiForeignRender=__p4Wrap('fiForeignRender',fiForeignRender);fiForeignQuarterRender=__p4Wrap('fiForeignQuarterRender',fiForeignQuarterRender);fiLatestHealth=__p4Wrap('fiLatestHealth',fiLatestHealth);fiSectorHealth=__p4Wrap('fiSectorHealth',fiSectorHealth);fiBreakdown=__p4Wrap('fiBreakdown',fiBreakdown);fiList=__p4Wrap('fiList',fiList);earnSourcesRender=__p4Wrap('earnSourcesRender',earnSourcesRender);earnDraw=__p4Wrap('earnDraw',earnDraw);fiReactionUI=__p4Wrap('fiReactionUI',fiReactionUI);earnFetch=__p4Wrap('earnFetch',earnFetch);"
s=s.replace(needle,"r.fulfill(content_type='text/javascript',body=code.replace(anchor,hook+"+repr(hook_extra)+"+anchor))")


# Only the one preregistered candidate, served as final JS source on the normal local entrypoint.
# Parent/probe/overlay file signatures are saved by the runner. All other files remain the frozen tree.
if os.environ.get('DP_FI_EXPERIMENT_JS'):
 candidate=Path(os.environ['DP_FI_EXPERIMENT_JS']).resolve()
 needle='code=f.read_text()'
 assert s.count(needle)==1
 old='  if(hasWarmCore)void fiFetch();\n  earnRender(true);'
 new="  // Complete cached SEC data is rendered synchronously by earnRender below.\n  if(hasWarmCore)void fiFetch(true);\n  earnRender(true);\n  // Preserve expired-cache recovery if a cache TTL crosses during that render.\n  const completedKey=fiCurrent();\n  if(hasWarmCore&&!fiFlight&&fiDataKey===completedKey&&fiLastAttempt?.key===completedKey&&fiParts.core==='cached'&&fiParts.filings==='cached')\n   fiLastAttempt=fiAttemptReceipt(completedKey,true,fiCache.get(completedKey));"
 inject=f"code=f.read_text(); import hashlib; assert hashlib.sha256(code.encode()).hexdigest()=='d1c3e70e5b93464ca532019e3f5b7f6b34d302e9257a2bd53579ad37d60a5262'; assert code.count({old!r})==1; overlay=Path({str(candidate)!r}).read_text(); assert overlay==code.replace({old!r},{new!r});code=overlay"
 s=s.replace(needle,inject)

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
 if os.environ.get('DP_FI_EARNINGS_MODE','degraded')=='complete':
    page.wait_for_function('p3EarnCacheOK()===true')
 else:assert page.evaluate('p3EarnCacheOK()') is False
 # Finite strict setup prerequisite, separate from measured click windows.
 # Previous targeted P3 setup failed N/A before mock valuation completed; keep that raw attempt.
 t_setup=page.evaluate('performance.now()')
 page.wait_for_function("p4ValReady()===true&&[...document.querySelectorAll('#earnPanel .fi-metric [data-fi-value]')].map(e=>e.textContent).join('|')==='$62B|$19B|$1.90|N/A|32.50×|$40B|$11B|$12.8B'",timeout=8000)
 p4_setup={'knownValuationReady':page.evaluate('p4ValReady()'), 'syntheticValuationAttempts':page.evaluate('window.valuationRequests||0'), 'setupWaitMsNotTimed':page.evaluate('performance.now()')-t_setup}
 earningsBefore=page.evaluate('({...p3EarnCalls})')
 page.evaluate("""()=>{
 const panel=document.querySelector('#earnPanel'),status=document.querySelector('#fiLoadStatus');
 const details=['fiStatementsDisclosure','fiHistoryDisclosure','fiSourcesDisclosure'].map(x=>document.getElementById(x));
 const values=()=>[...panel.querySelectorAll('.fi-metric')].map(c=>c.querySelector('[data-fi-value]').textContent).join('|');
 const currentBars=()=>[...document.querySelectorAll('#fiChart svg .fi-bar-value')].map(b=>b.textContent).join('|');
 const expectedBars='$20B|$26B|$32B|$38B|$44B|$50B|$56B|$62B';
 const expected=values(),chart=()=>document.querySelector('#fiChart svg')?.getAttribute('aria-label'), expectedChart=chart();
 if(!details.every(d=>d.open)||expected!=='$62B|$19B|$1.90|N/A|32.50×|$40B|$11B|$12.8B'||expectedChart!=='Revenue · quarterly · USD'||currentBars()!==expectedBars)throw Error('fixture value/expanded-state mismatch: '+expected+' / '+expectedChart+' / '+currentBars());
 const earningsOK=()=>window.p3EarnMode==='degraded'||(document.querySelector('#fiEstimateEps').textContent==='$2.00'&&document.querySelector('#fiEstimateRevenue').textContent==='$64B'&&document.querySelector('#earnRelease').textContent==='Dec 29, 2026'&&!document.querySelector('#earnChart').hidden&&document.querySelector('#earnChart').getAttribute('aria-label')?.includes('reported $1.90, estimate $1.85'));
 const ok=()=>earningsOK()&&!panel.hidden&&status.textContent.includes('cached')&&details.every(d=>d.open)&&panel.isConnected&&panel===document.getElementById('earnPanel')&&status===document.getElementById('fiLoadStatus')&&details.every(d=>d.isConnected&&d===document.getElementById(d.id))&&values()===expected&&chart()===expectedChart&&currentBars()===expectedBars;
 window.fiCycleRows=[];let row,obs;
 window.addEventListener('click',e=>{
   if(e.target.closest('#earnOpen')==null)return;
   const t0=performance.now();row={trusted:e.isTrusted,start:t0,fromClosed:panel.hidden,visibility:document.visibilityState};
   if(!row.fromClosed||!row.trusted||row.visibility!=='visible')throw Error('uncontrolled click');
   const r=row;
   const check=()=>{if(r.domMs===undefined&&ok()){r.domMs=performance.now()-t0;return true}return r.domMs!==undefined};
   obs=new MutationObserver(check);obs.observe(panel,{subtree:true,childList:true,attributes:true,characterData:true});
   function frame(){if(performance.now()-t0>5000)throw Error('cached content deadline');if(!check()){requestAnimationFrame(frame);return;}
     r.firstReadyRafMs=performance.now()-t0;
     requestAnimationFrame(()=>{r.secondReadyRafMs=performance.now()-t0;obs.disconnect();window.fiCycleRows.push(r);row=null;});}
   requestAnimationFrame(frame);
 },true);
 window.addEventListener('click',e=>{
   if(row&&e.target.closest('#earnOpen')){row.handlerMs=performance.now()-row.start;if(ok()&&row.domMs===undefined)row.domMs=performance.now()-row.start;}
 },false);
 window.fiTestRetained={expected,expectedChart,expectedBars};
 }""")
 for i in range(CYCLES):
    page.locator('#earnClose').click();page.wait_for_function("document.querySelector('#earnPanel').hidden")
    page.locator('#earnOpen').click()
    page.wait_for_function("n=>fiCycleRows.length===n",arg=i+1)
 rows=page.evaluate('fiCycleRows'); reqs=page.evaluate('[fiRequests,fiFilingRequests]')
 assert len(rows)==CYCLES and reqs==[1,1] and not errors,(len(rows),reqs,errors)
 assert all(all(isinstance(r.get(k),(float,int)) for k in ['handlerMs','domMs','firstReadyRafMs','secondReadyRafMs']) for r in rows)
 earningsAfter=page.evaluate('({...p3EarnCalls})');cacheOK=page.evaluate('p3EarnCacheOK()')
 if os.environ.get('DP_FI_EARNINGS_MODE','degraded')=='complete':
    assert earningsAfter==earningsBefore and cacheOK is True, (earningsBefore,earningsAfter,cacheOK)
 else:
    assert earningsAfter['history']==earningsBefore['history']+CYCLES and earningsAfter['upcoming']==earningsBefore['upcoming'] and cacheOK is False,(earningsBefore,earningsAfter,cacheOK)
 print(json.dumps({'cycles':rows,'requests':reqs,'pageErrors':errors,'retained':page.evaluate('fiTestRetained'),'earningsMode':os.environ.get('DP_FI_EARNINGS_MODE','degraded'),'earningsBefore':earningsBefore,'earningsAfter':earningsAfter,'earningsCacheOK':cacheOK,'valuationSetup':p4_setup}))
 browser.close()
'''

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

exec(compile(setup+code,'fi-reopen.py','exec'),{'__name__':'__main__','__file__':str(h/'tests/smoke_fundamental.py'),'CYCLES':cycles})
