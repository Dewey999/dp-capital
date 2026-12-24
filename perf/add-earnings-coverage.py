"""Produce fixture-controlled FI probe with explicit earnings cache outcome; separate from historical P2 timings."""
from pathlib import Path
import sys
p=Path(sys.argv[1]);s=p.read_text();out=Path(sys.argv[2]);anchor="setup=s[:s.index(' # Explicit opening starts the SEC request.')]"
assert s.count(anchor)==1
prep=r'''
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
s=s.replace(needle,"r.fulfill(content_type='text/javascript',body=code.replace(anchor,hook+"+repr(hook_extra)+"+anchor))")
'''
s=s.replace(anchor,prep+'\n'+anchor)
needle=" page.evaluate(\"\"\"()=>{\n const panel=document.querySelector('#earnPanel')"
assert s.count(needle)==1
s=s.replace(needle,""" if os.environ.get('DP_FI_EARNINGS_MODE','degraded')=='complete':
    page.wait_for_function('p3EarnCacheOK()===true')
 else:assert page.evaluate('p3EarnCacheOK()') is False
 earningsBefore=page.evaluate('({...p3EarnCalls})')
"""+needle)
# Validate visible estimates and the consensus canvas as well as the eight SEC cards in complete mode.
needle2='const ok=()=>!panel.hidden'
assert s.count(needle2)==1
s=s.replace(needle2,"""const earningsOK=()=>window.p3EarnMode==='degraded'||(document.querySelector('#fiEstimateEps').textContent==='$2.00'&&document.querySelector('#fiEstimateRevenue').textContent==='$64B'&&document.querySelector('#earnRelease').textContent==='Dec 29, 2026'&&!document.querySelector('#earnChart').hidden&&document.querySelector('#earnChart').getAttribute('aria-label')?.includes('reported $1.90, estimate $1.85'));
 const ok=()=>earningsOK()&&!panel.hidden""")

needle=" print(json.dumps({'cycles':rows,'requests':reqs,'pageErrors':errors,'retained':page.evaluate('fiTestRetained')}))"
assert s.count(needle)==1
s=s.replace(needle,""" earningsAfter=page.evaluate('({...p3EarnCalls})');cacheOK=page.evaluate('p3EarnCacheOK()')
 if os.environ.get('DP_FI_EARNINGS_MODE','degraded')=='complete':
    assert earningsAfter==earningsBefore and cacheOK is True, (earningsBefore,earningsAfter,cacheOK)
 else:
    assert earningsAfter['history']>=earningsBefore['history']+CYCLES and cacheOK is False,(earningsBefore,earningsAfter,cacheOK)
 print(json.dumps({'cycles':rows,'requests':reqs,'pageErrors':errors,'retained':page.evaluate('fiTestRetained'),'earningsMode':os.environ.get('DP_FI_EARNINGS_MODE','degraded'),'earningsBefore':earningsBefore,'earningsAfter':earningsAfter,'earningsCacheOK':cacheOK}))""")
out.write_text(s)
