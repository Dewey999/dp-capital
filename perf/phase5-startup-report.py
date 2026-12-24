#!/usr/bin/env python3
"""Report all frozen prefix attempts; block-paired CIs, no outlier exclusion."""
from pathlib import Path
import argparse,collections,gzip,json,math,random,statistics as st
p=argparse.ArgumentParser();p.add_argument('trials',type=Path);a=p.parse_args()
rows=[json.loads(l) for l in (gzip.open(a.trials,'rt') if a.trials.suffix=='.gz' else a.trials.open())];arms=('main','p3','p4','p4copy');blocks={}
for r in rows:
    if r['valid']:blocks.setdefault(r['block'],{})[r['arm']]=r
complete={k:v for k,v in blocks.items() if set(v)==set(arms)};n=len(complete);assert n>0
P={k:[v[k]['page'] for v in complete.values()] for k in arms}
print('# Exact adverse concurrent-prefix qualification: complete numerical table')
print(f'\n{sum(r["valid"] for r in rows)}/{len(rows)} attempts valid; {n} complete matched page blocks. All attempts retained, no latency-based exclusions. Failed attempts: '+str([(r['block'],r['arm'],r.get('error')) for r in rows if not r['valid']]))
print('\nMedians/tails use complete blocks; block is the inference unit. Pooled cold event p95 is nearest rank, p99 withheld (24 events per arm). Startup per-arm n=8, no p95/p99 claim. Paired bootstrap resamples complete blocks, 12,000 draws, seed 2026122451; intervals exploratory, not multiplicity-adjusted or formal noninferiority tests. `p4copy` is byte-identical P4, not separate code. Same-runtime variation is observed directly, not subtracted as noise.')
f=lambda x:f'{x:,.2f}'
q=lambda x,p:sorted(x)[max(0,math.ceil(p*len(x))-1)]
rng=random.Random(2026122451);samples=collections.Counter(tuple(sorted(rng.choices(range(n),k=n))) for _ in range(12000))
def interval(metric,ref,cand,pooled_tail=False):
    va,vb=P[ref],P[cand]
    if not pooled_tail:
        d=[metric(b)-metric(a) for a,b in zip(va,vb)];middle=st.median(d);fn=lambda idx:st.median(d[j] for j in idx)
    else:
        aa=[metric(x) for x in va];bb=[metric(x) for x in vb];fn=lambda idx:q([z for j in idx for z in bb[j]],.95)-q([z for j in idx for z in aa[j]],.95);middle=fn(tuple(range(n)))
    bs=sorted((fn(idx),w) for idx,w in samples.items());at=0;lo=hi=None
    for v,w in bs:
        at+=w
        if lo is None and at>299:lo=v
        if at>11699:hi=v;break
    return f'{f(middle)} [{f(lo)}, {f(hi)}]'
metrics=[('Dashboard-ready',lambda p:p['startup']['dashboardReady']),('Alpaca-ready',lambda p:p['startup']['alpaca']),('Cold page median of 3',lambda p:st.median(p['cold'])),('Cold 1 TEST',lambda p:p['cold'][0]),('Cold 2 ABCD',lambda p:p['cold'][1]),('Cold 3 WXYZ',lambda p:p['cold'][2])]
print('\n## Headline timing (ms)\n|Endpoint|Main|P3|P4|P4-copy|P4−P3 paired median [95% CI]|P4−main paired|Copy−P4 same-byte paired|\n|---|---:|---:|---:|---:|---:|---:|---:|')
for k,g in metrics:print('|'+k+'|'+'|'.join(f(st.median(g(p) for p in P[a])) for a in arms)+'|'+interval(g,'p3','p4')+'|'+interval(g,'main','p4')+'|'+interval(g,'p4','p4copy')+'|')
print('\n|Pooled cold (3 per page, n='+str(3*n)+')|Main|P3|P4|P4-copy|\n|---|---:|---:|---:|---:|')
for k,g in [('median',st.median),('p95',lambda x:q(x,.95)),('min',min),('max',max)]:print('|'+k+'|'+'|'.join(f(g([z for p in P[a] for z in p['cold']])) for a in arms)+'|')
print('\nPooled cold p95 difference, block-resampled P4−P3: '+interval(lambda p:p['cold'],'p3','p4',True)+'; P4−main: '+interval(lambda p:p['cold'],'main','p4',True)+'; same-byte copy−P4: '+interval(lambda p:p['cold'],'p4','p4copy',True)+'.')
print('\n|Per-page endpoint min–max (ms)|Main|P3|P4|P4-copy|\n|---|---:|---:|---:|---:|')
for k,g in metrics[:3]:print('|'+k+'|'+'|'.join(f(min(g(p) for p in P[a]))+'–'+f(max(g(p) for p in P[a])) for a in arms)+'|')
print('\n## Independent balanced campaigns (descriptive median ms)\n|Campaign/endpoint|Main|P3|P4|Copy|P4−P3 paired|Copy−P4 paired|\n|---|---:|---:|---:|---:|---:|---:|')
for c in (1,2):
    v=[b for b in complete.values() if b['main']['campaign']==c]
    for k,g in metrics[:3]:
        if not v:continue
        d=lambda ref,cand:st.median(g(x[cand]['page'])-g(x[ref]['page']) for x in v)
        print(f'|{c}, {k}|'+'|'.join(f(st.median(g(x[arm]['page']) for x in v)) for arm in arms)+'|'+f(d('p3','p4'))+'|'+f(d('p4','p4copy'))+'|')
print('\n## Startup/cold stage diagnostics (median elapsed ms, or count as labeled)\nStage elapsed includes browser/fixture callback scheduling, not actual provider RTT or pure CPU. `market-start` is the SPY verification fetch, not cold selected history. `times.*` readiness observes mutations, so event loop delivery matters. The retained forced-GC wall measurement includes CDP command overhead, not a production GC pause. CDP time counters are seconds converted to ms.\n\n|Stage|Main|P3|P4|P4-copy|\n|---|---:|---:|---:|---:|')
stages=[('Navigation → Vault fetch start',lambda p:p['startup']['vault-status']),('Vault fetch start → Alpaca market fetch start',lambda p:p['startup']['market']-p['startup']['vault-status']),('Alpaca market fetch start → ready observation',lambda p:p['startup']['alpaca']-p['startup']['market']),('Alpaca market start − first Finnhub fetch start',lambda p:p['startup']['market']-p['startup']['finn-quotes']),('Claude check start − Alpaca market start',lambda p:p['startup']['claude-connect']-p['startup']['market']),('Startup CDP task elapsed',lambda p:1000*p['startupCDP']['TaskDuration']),('Startup CDP script elapsed',lambda p:1000*p['startupCDP']['ScriptDuration']),('Startup CDP layout elapsed',lambda p:1000*p['startupCDP']['LayoutDuration']),('Startup CDP style recalc elapsed',lambda p:1000*p['startupCDP']['RecalcStyleDuration']),('Forced GC command wall elapsed',lambda p:p['forcedGcWallMs']),('Cold-prefix CDP task elapsed incl. explicit pre-selection GC',lambda p:1000*p['cdp']['TaskDuration']),('Cold-prefix CDP script elapsed incl. explicit pre-selection GC',lambda p:1000*p['cdp']['ScriptDuration']),('Cold-prefix CDP layout elapsed incl. explicit pre-selection GC',lambda p:1000*p['cdp']['LayoutDuration']),('Combined startup + cold longtask count',lambda p:len(p['tasks'])),('Combined largest longtask elapsed',lambda p:max([0]+p['tasks'])),('Combined startup + cold LoAF count',lambda p:len(p['loaf'])),('Combined largest LoAF elapsed',lambda p:max([0]+[x['duration'] for x in p['loaf']]))]
for k,g in stages:print('|'+k+'|'+'|'.join(f(st.median(g(p) for p in P[a])) for a in arms)+'|')
print('\n## Functional/request and host evidence\nEvery page passed the original prefix witness, exact three selected history and quote calls, zero emitted stream batches, no uncaught page errors and no paid research route. The original fixture gives all three selected symbols identical synthetic bar/quote values, so this timing assertion does not alone prove distinct issuer provenance. The separate earlier distinct-symbol history/quote checks remain authoritative for isolation.')
for arm in arms:
    counts=[collections.Counter(p['requests']) for p in P[arm]];k=set.union(*(set(x) for x in counts));print(f'- {arm}: '+str({z:[min(x[z] for x in counts),max(x[z] for x in counts)] for z in sorted(k)}))
print('\nHost pressure fields available: '+str({k:sum(r.get('hostBefore',{}).get(k) is not None and r.get('hostAfter',{}).get(k) is not None for r in rows) for k in ['cpu','mem','cpuPressure','memoryPressure']})+' / '+str(len(rows))+' attempts. Namespace-restricted cgroup counters may be unavailable; do not imply OS scheduling/GC attribution from missing evidence. CDP counters and observed A/A variation remain descriptive.')
