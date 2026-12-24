"""Non-timed integration guard replay for the one-caller FI experimental change (local synthetic data only).
Invokes P3 fixture preparation, no real login/network; mutate only fixture cache age/provider outcomes, not app rules.
Usage: same arguments/env as phase4-fi-probe.py, DP_FI_EARNINGS_MODE=degraded."""
from pathlib import Path
import os,sys
assert os.environ.get('DP_FI_EARNINGS_MODE','degraded')=='degraded'
source=Path(__file__).with_name('phase4-fi-probe.py');s=source.read_text().split("\ncode=r'''",1)[0]
needle="if os.environ.get('DP_FI_TRACE_OUTPUT'):hook_extra+=";i=s.index(needle)
extra=r'''
;window.p4Stats={};window.p4EarningsRecovered=false;window.p4HoldFiling=false;window.p4Held=[];window.p4ClockAdvance=false;
function p4Count(name,fn){return function(...args){p4Stats[name]=(p4Stats[name]||0)+1;if(name==='fiRender'&&p4ClockAdvance){p4ClockAdvance=false;const at=Date.now()+2;Date.now=()=>at;}return fn.apply(this,args)}}
fiRender=p4Count('fiRender',fiRender);earnRender=p4Count('earnRender',earnRender);earnDraw=p4Count('earnDraw',earnDraw);fiFetch=p4Count('fiFetch',fiFetch);
window.p4Fixture={
 clearCounts(){p4Stats={}},counts(){return {...p4Stats}},
 age(part,age){const entry=fiCache.get(fiCurrent())?.[part];if(!entry)throw Error('missing fixture cache part '+part);entry.at=Date.now()-age;},
 degrade(){p4EarningsRecovered=false;earnCache.delete(earnCurrent());const x=dpUpcomingCache?.get(dpUpcomingKey(earnStock.ticker));if(x&&typeof x.at==='number')x.at=Date.now()-1800001;},
 restoreEarnings(){p4EarningsRecovered=true;earnCache.delete(earnCurrent());const x=dpUpcomingCache?.get(dpUpcomingKey(earnStock.ticker));if(x&&typeof x.at==='number')x.at=Date.now()-1800001;},
 nextGeneration(){dpCredentialGeneration++},advanceClockOnNextRender(){p4ClockAdvance=true},rollClockBack(ms){const at=Date.now()-ms;Date.now=()=>at},due(delta){return fiRefreshDue(fiLastAttempt,fiCurrent(),Date.now()+delta)},hold(on){p4HoldFiling=on},held(){return p4Held.length},release(){const pending=p4Held.splice(0);for(const resolve of pending)resolve()},
 state(){const key=fiCurrent(),cache=fiCache.get(key),v=dpValCache.get(earnStock.ticker),valuationFresh=dpValScope===JSON.stringify([activeUid,dpCredentialGeneration])&&v&&Date.now()-v.at>=0&&Date.now()-v.at<v.ttl&&v.data?.ticker===earnStock.ticker&&v.data?.source==='Finnhub'&&v.data?.peBasis==='peTTM'&&v.data?.peTtm===32.5;return {valuationFresh:!!valuationFresh,valuations:window.valuationRequests||0,matched:fiDataKey===key,history:!!fiData&&fiHasHistory(fiData),receipt:{ok:fiLastAttempt?.ok,at:fiLastAttempt?.at},parts:{...fiParts},fiFlight:!!fiFlight,earnFlight:!!earnFlight,coreWarm:fiWarmCore(),filingsWarm:fiFilingFresh(cache?.filings,cache?.core?.data),earningsWarm:window.p3EarnCacheOK(),oldGenerationCachePresent:fiCache.size>0,shown:!earnPanel.hidden,focused:document.activeElement?.id,aria:$('earnOpen').getAttribute('aria-expanded')};}
};
'''
s=s[:i]+"hook_extra+="+repr(extra)+'\n'+s[i:]
ns={'__file__':str(source),'__name__':'__main__'};exec(compile(s,str(source),'exec'),ns)
setup=ns['setup'];h=ns['h']
needle="if(name==='finn-earnings'){p3EarnCalls.upcoming++;return {};}";assert setup.count(needle)==1
setup=setup.replace(needle,"if(name==='finn-earnings'){p3EarnCalls.upcoming++;return p4EarningsRecovered?{ticker:body.target,from:body.from,to:body.to,events:[{ticker:body.target,date:'2026-12-29',hour:'amc',quarter:4,year:2026,estimates:{revenue:64000000000,dilutedEps:2.0},comparisons:{revenue:6.0,dilutedEps:4.0}}]}:{};}")
needle="if(name==='finn-eps-history'){p3EarnCalls.history++;return {};}";assert setup.count(needle)==1
setup=setup.replace(needle,"if(name==='finn-eps-history'){p3EarnCalls.history++;return p4EarningsRecovered?{ticker:body.target,periods:[{period:'2026-06-30',actual:1.7,estimate:1.65},{period:'2026-09-30',actual:1.9,estimate:1.85}]}:{};}")
# Capture delayed fixture's original filing mode at invocation, so late stale responses are distinguishable.
needle="fiFilingRequests++;\n    if(fiFilingDelay)";assert setup.count(needle)==1;setup=setup.replace(needle,"fiFilingRequests++;const requestedFilingMode=fiFilingMode;\n    if(fiFilingDelay)")
# Use explicit held promises to test pending/late states without relying on short timer windows.
setup=setup.replace('if(fiFilingDelay)await new Promise(resolve=>setTimeout(resolve,fiFilingDelay));','if(p4HoldFiling)await new Promise(resolve=>p4Held.push(resolve));if(fiFilingDelay)await new Promise(resolve=>setTimeout(resolve,fiFilingDelay));')
setup=setup.replace("asOf:'SYNTHETIC FIXTURE — NOT MARKET DATA'", "asOf:'2026-12-13'")
setup=setup.replace("const special=fiFilingMode==='normal'?{}:fiFilingMode==='negative'?", "const special=requestedFilingMode==='normal'?{}:requestedFilingMode==='negative'?").replace("consolidatedTotal:fiFilingMode==='bad'?", "consolidatedTotal:requestedFilingMode==='bad'?")
code=r'''
 rows=[]
 expected='$62B|$19B|$1.90|N/A|32.50×|$40B|$11B|$12.8B'
 bars='$20B|$26B|$32B|$38B|$44B|$50B|$56B|$62B'
 state=lambda:page.evaluate('p4Fixture.state()')
 requests=lambda:page.evaluate('({core:fiRequests,filing:fiFilingRequests,...p3EarnCalls})')
 def current():
    return page.evaluate("""()=>({values:[...document.querySelectorAll('#earnPanel .fi-metric [data-fi-value]')].map(e=>e.textContent).join('|'),bars:[...document.querySelectorAll('#fiChart svg .fi-bar-value')].map(e=>e.textContent).join('|'),label:document.querySelector('#fiChart svg')?.getAttribute('aria-label'),status:document.getElementById('fiLoadStatus').textContent,earnStatus:document.getElementById('earnLoadStatus').textContent,segments:document.getElementById('fiSegments').textContent,expanded:['fiStatementsDisclosure','fiHistoryDisclosure','fiSourcesDisclosure'].map(k=>document.getElementById(k).open)})""")
 def settled():page.wait_for_function('!p4Fixture.state().fiFlight&&!p4Fixture.state().earnFlight')
 def reopen():
    if page.locator('#earnPanel').is_visible():page.locator('#earnClose').click()
    assert page.locator('#earnOpen').get_attribute('aria-expanded')=='false'
    page.locator('#earnOpen').click()
    assert page.locator('#earnOpen').get_attribute('aria-expanded')=='true'
 def record(name,before=None,exact=True):
    r={'case':name,'state':state(),'visible':current(),'requests':requests(),'calls':page.evaluate('p4Fixture.counts()')}
    if before is not None:r['delta']={k:r['requests'][k]-before[k] for k in before}
    if exact:assert r['visible']['values']==(expected if r['state']['valuationFresh'] else expected.replace('32.50×','N/A')) and r['visible']['bars']==bars and r['visible']['label']=='Revenue · quarterly · USD',(name,r)
    rows.append(r);return r
 assert requests()['core']==0 and requests()['filing']==0
 if page.locator('#earnPanel').is_visible():page.locator('#fiLoad').click()
 else:page.locator('#earnOpen').click()
 page.wait_for_function("document.querySelector('#fiLoadStatus').textContent.includes('Filing details: loaded')")
 settled()
 for k in ['fiStatementsDisclosure','fiHistoryDisclosure','fiSourcesDisclosure']:
    if not page.locator('#'+k).evaluate('(e)=>e.open'):page.locator('#'+k+' > summary').click()
 page.wait_for_function("document.querySelector('#fiStatementsDisclosure').dataset.fiPending==='false'")
 baseline=record('prime');assert baseline['state']['coreWarm'] and baseline['state']['filingsWarm']
 # Warm SEC, failed earnings. Preserve normal history request and source data; no redundant SEC fetch.
 b=requests();page.evaluate('p4Fixture.clearCounts()');reopen();settled();row=record('degraded-warm',b)
 assert row['delta']=={'core':0,'filing':0,'upcoming':0,'history':1} and not row['state']['earningsWarm'] and row['state']['coreWarm'] and row['state']['filingsWarm']
 assert 'cached' in row['visible']['status'] and all(row['visible']['expanded']) and row['state']['focused']=='earnClose'
 # Legitimate earnings recovery then complete hit. No cache-insertion shortcut; real fixture responses satisfy validators.
 page.evaluate('p4Fixture.restoreEarnings()');b=requests();reopen();settled();row=record('earnings-recovery-success',b);assert row['state']['earningsWarm'] and row['delta']=={'core':0,'filing':0,'upcoming':1,'history':1}
 b=requests();page.evaluate('p4Fixture.clearCounts()');reopen();settled();row=record('complete-warm',b);assert all(v==0 for v in row['delta'].values()) and row['state']['earningsWarm'];assert page.locator('#fiEstimateEps').inner_text()=='$2.00'
 # Expired filing while core remains warm. The shortcut MUST NOT hide the progressive loading state or skip fetch.
 page.evaluate("p4Fixture.degrade();p4Fixture.age('filings',900001);p4Fixture.hold(true);fiFilingDelay=0;fiFilingFail=true")
 b=requests();page.evaluate('p4Fixture.clearCounts()');reopen();page.wait_for_function("p4Fixture.state().parts.filings==='loading'&&p4Fixture.held()===1")
 row=record('expired-filing-inflight',b);assert row['state']['fiFlight'] and row['delta']['filing']==1 and row['delta']['core']==0
 page.evaluate('p4Fixture.hold(false);p4Fixture.release()');settled();row=record('expired-filing-failed',b);assert row['state']['parts']['filings']=='failed' and not row['state']['filingsWarm'] and 'No immediate retry' in row['visible']['status'] and row['delta']['filing']==1
 page.evaluate('fiFilingFail=false;fiFilingDelay=0');b=requests();reopen();settled();row=record('filing-recovery',b);assert row['delta']['core']==0 and row['delta']['filing']==1 and row['state']['filingsWarm']
 # Stale core is outside 15min warm TTL, inside 24h explicitly marked display fallback. Preserve fail/revalidation path.
 page.evaluate("p4Fixture.age('core',900001);fiFail=true;fiFilingDelay=0")
 b=requests();reopen();settled();row=record('expired-core-failure',b);assert row['delta']['core']==1 and 'Saved SEC statements' in row['visible']['status'] and not row['state']['coreWarm']
 page.evaluate('fiFail=false');b=requests();reopen();settled();row=record('expired-core-recovery',b);assert row['delta']['core']==1 and row['state']['coreWarm'] and row['state']['filingsWarm']
 # Delayed stale filing response for old generation is captured as negative reconciliation then cancelled by close.
 # New generation must not use old cached entry; new correctly scoped normal data wins.
 page.evaluate("p4Fixture.age('filings',900001);p4Fixture.hold(true);fiFilingDelay=0;fiFilingMode='negative'")
 b=requests();reopen();page.wait_for_function("p4Fixture.state().parts.filings==='loading'&&p4Fixture.held()===1");assert requests()['filing']==b['filing']+1
 page.locator('#earnClose').click();page.evaluate("p4Fixture.nextGeneration();p4Fixture.hold(false);fiFilingDelay=0;fiFilingMode='normal'")
 assert not state()['coreWarm'] and not state()['valuationFresh'];reopen();settled();page.evaluate('p4Fixture.release()');page.evaluate('()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))');row=record('late-old-generation-rejected',b);assert row['state']['matched'] and row['state']['coreWarm'] and row['state']['filingsWarm'] and page.locator('#fiSegments svg circle').count()==2 and '-$8B' not in row['visible']['segments'] and row['delta']['core']==1 and row['delta']['filing']==2
 # Responsive geometry and accessible focus/aria behavior, unchanged popup markup.
 for width,height in [(1440,900),(390,844),(1024,768)]:
    page.set_viewport_size({'width':width,'height':height})
    for theme in ['light','dark']:
       page.evaluate(f"applyMode('{theme}')");reopen();settled();box=page.locator('#earnPanel').bounding_box();assert box and box['x']>=0 and box['x']+box['width']<=width+.1,(theme,box,width)
       assert page.locator('#earnBody').evaluate('(e)=>e.scrollWidth<=e.clientWidth+2') and page.locator('#earnBody').evaluate('(e)=>e.scrollHeight>e.clientHeight')
       assert state()['aria']=='true' and state()['focused']=='earnClose';row=record(f'geometry-{width}x{height}-{theme}');row['box']=box
       # Escape only when popup owns focus; restore focus to launch button.
       page.keyboard.press('Escape');assert not page.locator('#earnPanel').is_visible() and state()['aria']=='false' and state()['focused']=='earnOpen'
 # Exactly expired entries and backward clock jumps must bypass the complete-cache shortcut and revalidate.
 page.set_viewport_size({'width':1440,'height':900});reopen();settled();page.evaluate("p4Fixture.degrade();p4Fixture.age('core',900000);p4Fixture.age('filings',900000)")
 assert not state()['coreWarm'];b=requests();reopen();settled();row=record('exact-expiry-before-render',b);assert row['delta']['core']==1 and row['delta']['filing']==1 and row['state']['coreWarm'] and row['state']['filingsWarm']
 page.evaluate('p4Fixture.rollClockBack(1000);p4Fixture.degrade()');assert not state()['coreWarm'];b=requests();reopen();settled();row=record('backward-clock-revalidation',b);assert row['delta']['core']==1 and row['delta']['filing']==1 and row['state']['coreWarm'] and row['state']['filingsWarm']
 # Cache expires during the actual retained render. Force the fixture clock over the exact TTL boundary; old and new must keep recovery cadence, not success.
 page.set_viewport_size({'width':1440,'height':900});reopen();settled();page.evaluate("p4Fixture.degrade();p4Fixture.age('core',899999);p4Fixture.age('filings',899999);p4Fixture.advanceClockOnNextRender()")
 b=requests();reopen();settled();row=record('ttl-crossing-during-render',b);assert row['delta']['core']==0 and row['delta']['filing']==0 and row['state']['receipt']['ok'] is False and not row['state']['coreWarm'] and not row['state']['filingsWarm'];assert page.evaluate('!p4Fixture.due(299999)&&p4Fixture.due(300000)')
 assert not errors,errors
 print(json.dumps({'rows':rows,'pageErrors':errors,'requestTotals':requests()}))
 browser.close()
'''
exec(compile(setup+code,'phase4-fi-guards.py','exec'),{'__name__':'__main__','__file__':str(h/'tests/smoke_fundamental.py')})
