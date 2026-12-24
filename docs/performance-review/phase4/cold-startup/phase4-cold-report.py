#!/usr/bin/env python3
"""Summarize raw phase4-cold-startup.py pages; never pool profile runs with timing.
Paired bootstrap resamples full page blocks. Suppress tail percentiles below n=20/100.
"""
from pathlib import Path
import argparse, collections, functools, gzip, json, random, statistics as st
p=argparse.ArgumentParser();p.add_argument('raw',type=Path);p.add_argument('--profiles',type=Path);a=p.parse_args()
def read(p):
    return [json.loads(l) for l in (gzip.open(p,'rt') if p.suffix=='.gz' else p.open())]
rows=read(a.raw);assert rows and not any(x['profile'] for x in rows),'profiling/timing must be separate'
labels=list(dict.fromkeys(r['arm'] for r in rows));preferred=['main','p1','p2','p3','p4','p3a','p3b'];labels=sorted(labels,key=lambda k:preferred.index(k) if k in preferred else 100)
print('# Matched startup and quiet cold/cached ticker comparison')
print(f'\n{sum(r["ok"] for r in rows)}/{len(rows)} browser trials completed. All attempts preserved. Each paired unit is one fresh browser process/page block, not the individual stage records. No profile measurements pooled.\n')
failed=[(r['block'],r['arm'],r.get('error'),r['errors']) for r in rows if not r['ok']];print('Failed attempts:',json.dumps(failed))
by={}
for r in rows:
    if r['ok']:by.setdefault(r['block'],{})[r['arm']]=r
valid={k:v for k,v in by.items() if set(v)==set(labels)}
print(f'\nComplete all-arm blocks: {len(valid)}. Partial successful pages are retained but not reused for paired CIs. All medians below use each arm from complete blocks unless explicitly noted.\n')
if not valid:raise SystemExit('No complete matched blocks; no numerical comparison')
for key in set(labels):
    arm=[r for r in rows if r['ok'] and r['arm']==key]
    assert len(set(json.dumps(r['manifest'],sort_keys=True) for r in arm))<=1,'build changed during trials'
if {'p3','p3a','p3b'}<=set(labels):assert all(v['p3']['manifest']==v['p3a']['manifest']==v['p3b']['manifest'] for v in valid.values()),'identical-runtime controls differ'
print('### Functional witnesses\n')
if all('selections' in r for r in rows if r['ok']):
    matched=total=0
    for block in valid.values():
        base=block[labels[0]]
        for arm in labels[1:]:
            for x,y in zip(base['selections'],block[arm]['selections']):
                total+=1;matched+=x['signature']==y['signature']
    print(f'Exact final selected UI signatures: {matched}/{total} matched comparisons, across complete blocks.')
    print('Each valid page independently asserted disjoint synthetic ticker, rows, volumes, quote, worker live basis, and verified reference label.')
else:print('Startup-only run; no cold selection witnesses.')
for name in labels:
    arm=[v[name] for v in valid.values()];startup_counts=[collections.Counter(k for k,_ in r['startupRequests']) for r in arm]
    events=[collections.Counter(k for k,s in r['requests'] if s.startswith('COLD')) for r in arm]
    print(f'- {name}: startup provider route count ranges '+str({k:[min(x[k] for x in startup_counts),max(x[k] for x in startup_counts)] for k in sorted(set.union(*(set(x) for x in startup_counts)))})+'; selected symbol event counts '+str({k:[min(x[k] for x in events),max(x[k] for x in events)] for k in sorted(set.union(*(set(x) for x in events)))}))

f=lambda x:'—' if x is None else f'{x:.1f}'
@functools.lru_cache(None)
def bootstrap_indices(n):
    rand=random.Random(20261224);return collections.Counter(tuple(sorted(rand.choices(range(n),k=n))) for _ in range(12000))
def paired(g,ref='p2',cand='p3'):
    pairs=[(g(v[ref]),g(v[cand])) for v in valid.values() if ref in v and cand in v];d=[b-a for a,b in pairs if a is not None and b is not None]
    if not d:return '—'
    weights=bootstrap_indices(len(d));bands=sorted((st.median(d[i] for i in idx),w) for idx,w in weights.items());at=0;lo=hi=None
    for v,w in bands:
        at+=w
        if lo is None and at>299:lo=v
        if at>11699:hi=v;break
    return f'{f(st.median(d))} [{f(lo)}, {f(hi)}] (n={len(d)})'
def med(g,name):
    ar=[g(v[name]) for v in valid.values()];ar=[x for x in ar if x is not None];return None if not ar else st.median(ar)
def values(g,name):return [x for v in valid.values() if (x:=g(v[name])) is not None]
def span(g,name):
    a=values(g,name);return '—' if not a else f'{f(min(a))}–{f(max(a))}'
def table(entries):
    print('|Metric|'+ '|'.join(labels)+'|P3−P2 paired median, 95% descriptive block bootstrap|P3 vs P2 p50 change|P3−main paired|P3 vs main p50 change|P3a−P3b identical-byte paired|')
    print('|---|'+ '|'.join('---:' for _ in labels)+'|---:|---:|---:|---:|---:|')
    def rel(g,k):
        if k not in labels or 'p3' not in labels:return '—'
        ref,cand=med(g,k),med(g,'p3');return '—' if not ref or cand is None else f'{100*(cand/ref-1):+.1f}%'
    for label,g in entries:
        cells=[f(med(g,k))+(f' (n={len(values(g,k))})' if len(values(g,k))<len(valid) else '') for k in labels]
        print('|'+label+'|'+'|'.join(cells)+'|'+paired(g)+'|'+rel(g,'p2')+'|'+paired(g,'main','p3')+'|'+rel(g,'main')+'|'+paired(g,'p3b','p3a')+'|')

def first(r,kind,route=None,s=None,lane=None,i=None):
    es=r['startup']['trace'] if i is None else r['selections'][i]['events']
    e=next((x for x in es if x['k']==kind and (route is None or x.get('route')==route) and (s is None or x.get('s')==s) and (lane is None or x.get('lane')==lane)),None)
    return None if e is None else e['at']
def delta(r,k1,k2,route=None,s=None,lane=None,i=None):
    x,y=first(r,k1,route,s,lane,i),first(r,k2,route,s,lane,i);return None if x is None or y is None else y-x
def minus(x,y):return None if x is None or y is None else x-y
def milestone(r,k):return r['startup']['milestones'].get(k)
print('\n### Startup timing (ms, median)\n')
entries=[(k,lambda r,k=k:milestone(r,k)) for k in ['dashboard-ready','alpaca-ready','finn-ready','claude-ready','auth-identity-event','dom-content-loaded','load-event']]
entries += [
 ('Auth callback wait (80ms configured)',lambda r:delta(r,'auth-registered','auth-callback')),
 ('Initial database callback wait (20ms configured)',lambda r:delta(r,'database-listener','database-callback')),
 ('Initial database callback → dashboard-ready',lambda r:minus(milestone(r,'dashboard-ready'),first(r,'database-callback'))),
 ('Vault fetch start',lambda r:first(r,'fetch-start','vault-status')),
 ('Vault configured wait + timer delivery',lambda r:delta(r,'fetch-start','fetch-dispatch','vault-status')),
 ('Vault dispatch → response',lambda r:delta(r,'fetch-dispatch','fetch-response','vault-status')),
 ('Vault response → JSON completed',lambda r:delta(r,'fetch-response','json-finish','vault-status')),
 ('Vault JSON completed → Alpaca verification fetch start',lambda r:minus(first(r,'fetch-start','market','SPY'),first(r,'json-finish','vault-status'))),
 ('Alpaca configured wait + timer delivery',lambda r:delta(r,'fetch-start','fetch-dispatch','market','SPY')),
 ('Alpaca dispatch → response',lambda r:delta(r,'fetch-dispatch','fetch-response','market','SPY')),
 ('Alpaca response → JSON completed',lambda r:delta(r,'fetch-response','json-finish','market','SPY')),
 ('Alpaca JSON completed → ready observed',lambda r:minus(milestone(r,'alpaca-ready'),first(r,'json-finish','market','SPY'))),
 ('Startup main task time (CDP ms)',lambda r:r['startupCDP'].get('TaskDuration',0)*1000),
 ('Startup script duration (CDP ms)',lambda r:r['startupCDP'].get('ScriptDuration',0)*1000),
 ('Startup layout duration (CDP ms)',lambda r:r['startupCDP'].get('LayoutDuration',0)*1000),
 ('Startup style recalc duration (CDP ms)',lambda r:r['startupCDP'].get('RecalcStyleDuration',0)*1000),
 ('Startup longtask count',lambda r:len([e for e in r['startup']['trace'] if e['k']=='longtask'])),
 ('Startup largest observed longtask (ms)',lambda r:max([0]+[e['ms'] for e in r['startup']['trace'] if e['k']=='longtask'])),
 ('Startup long-animation-frame count',lambda r:len([e for e in r['startup']['trace'] if e['k']=='loaf'])),
 ('Startup maximum observed long-animation-frame (ms)',lambda r:max([0]+[e['ms'] for e in r['startup']['trace'] if e['k']=='loaf'])),
 ('Startup LoAF attributed forced style/layout sum (ms)',lambda r:sum(z.get('forced',0) for e in r['startup']['trace'] if e['k']=='loaf' for z in e['scripts'])),
 ]
table(entries)
print('\nStartup endpoint observed ranges, not p95/p99 at n<20:')
for label,g in entries[:4]:print('- '+label+': '+'; '.join(k+' '+span(g,k) for k in labels))
if all('selections' in v[labels[0]] for v in valid.values()):
    print('\n### Quiet selection timing (ms, median)\n')
    for i,selection in enumerate(['Cold 750 rows; fast quote','Uncached 210 rows; slow quote','Return to cached 750 rows']):
        print('\n**'+selection+'**\n')
        t='COLD2' if i==1 else 'COLD1'
        entries=[(k,lambda r,k=k,i=i:r['selections'][i].get(k)) for k in ['returnMs','firstChart','firstQuote','firstBoth','firstLiveWorker','firstDraw','firstLiveDraw','frameMs']]
        entries += [
          ('Market fetch start',lambda r:first(r,'fetch-start','market',t,'cold',i)),
          ('Market planned wait + timer delivery',lambda r:delta(r,'fetch-start','fetch-dispatch','market',t,'cold',i)),
          ('Market dispatch → response',lambda r:delta(r,'fetch-dispatch','fetch-response','market',t,'cold',i)),
          ('Market response → JSON completed',lambda r:delta(r,'fetch-response','json-finish','market',t,'cold',i)),
          ('Market JSON completed → first history chart sync',lambda r:minus(r['selections'][i]['firstChart'],first(r,'json-finish','market',t,'cold',i))),
          ('Selected quote fetch start',lambda r:first(r,'fetch-start','finn-quotes',t,'cold',i)),
          ('Quote planned wait + timer delivery',lambda r:delta(r,'fetch-start','fetch-dispatch','finn-quotes',t,'cold',i)),
          ('Quote dispatch → response',lambda r:delta(r,'fetch-dispatch','fetch-response','finn-quotes',t,'cold',i)),
          ('Quote response → JSON completed',lambda r:delta(r,'fetch-response','json-finish','finn-quotes',t,'cold',i)),
          ('First worker post→response',lambda r:next((e['ms'] for e in r['selections'][i]['events'] if e['k']=='worker-result'),None)),
          ('History-check summed elapsed',lambda r:sum(e['ms'] for e in r['selections'][i]['events'] if e['k']=='history-check')),
          ('Chart sync summed elapsed',lambda r:sum(e['ms'] for e in r['selections'][i]['events'] if e['k']=='chart-sync')),
          ('Chart draw summed elapsed',lambda r:sum(e['ms'] for e in r['selections'][i]['events'] if e['k']=='chart-draw')),
          ('History checks (count)',lambda r:sum(e['k']=='history-check' for e in r['selections'][i]['events'])),
          ('Chart sync callbacks (count)',lambda r:sum(e['k']=='chart-sync' for e in r['selections'][i]['events'])),
          ('Chart draw callbacks (count)',lambda r:sum(e['k']=='chart-draw' for e in r['selections'][i]['events'])),
        ]
        table(entries)
        for key in ('firstBoth','frameMs'):
            g=lambda r:r['selections'][i][key]
            print('- '+key+' observed min–max: '+'; '.join(k+' '+span(g,k) for k in labels))
if 4 in valid and {'p2','p3','p3a','p3b'}<=set(labels):
    print('\n### Whole-block interference sensitivity (not the primary estimate)\nA preliminary summary computation unintentionally overlapped block 4, around 14:08:10–14:08:27 UTC. Primary tables retain all blocks. This predefined incident-based whole-block omission is a separate sensitivity only, not a selection of favorable rows.')
    print('|Endpoint|P3−P2 all-block paired median|P3−P2 excluding block 4|P3a−P3b all|P3a−P3b excluding block 4|\n|---|---:|---:|---:|---:|')
    entries=[('Dashboard ready',lambda r:milestone(r,'dashboard-ready')),('Alpaca ready',lambda r:milestone(r,'alpaca-ready'))]
    if all('selections' in v[labels[0]] for v in valid.values()):entries += [(f'Selection {i+1} verified-ready frame',lambda r,i=i:r['selections'][i]['frameMs']) for i in range(3)]
    for label,g in entries:
        def d(ref,cand,skip):return f(st.median(g(v[cand])-g(v[ref]) for k,v in valid.items() if k!=skip))
        print('|'+label+'|'+'|'.join([d('p2','p3',None),d('p2','p3',4),d('p3b','p3a',None),d('p3b','p3a',4)])+'|')
print('\nNotes: p95/p99 omitted below 20/100 observations. Six fresh page blocks do not establish a latency SLA. Stage medians are not additive and chart/worker network paths overlap. Raw timer delivery, route/body completion, worker message and callback timing include host scheduling; no attribution to external provider or GC without direct evidence. A/A differences are direct same-runtime variability evidence, not a formal upper bound on noise. A confidence interval crossing zero does not establish equivalence.')

if a.profiles:
    prof=read(a.profiles);assert all(r['profile'] for r in prof)
    print('\n### Separate CPU sampling diagnostics (not elapsed gates)')
    for r in prof:
        if not r.get('ok'):print('Failed profile',r['arm'],r.get('error'));continue
        print('\n'+r['arm']+' (block '+str(r['block'])+')')
        for key in ('startupCPU','coldCPU'):
            v=r.get(key)
            if not v:continue
            nodes={z['id']:z for z in v['nodes']};parents={ch:z['id'] for z in v['nodes'] for ch in z.get('children',[])}
            def name(node):
                c=nodes[node]['callFrame'];src=c['url'].split('/')[-1].split('?')[0];return (c['functionName'] or '(anonymous)')+((' / '+src+':'+str(c['lineNumber']+1)) if src else '')
            self_ms=collections.Counter();incl_ms=collections.Counter()
            for j,dt in zip(v['samples'],v['timeDeltas']):
                self_ms[name(j)]+=dt/1000;seen=set()
                while j is not None:
                    s=name(j)
                    if s not in seen:incl_ms[s]+=dt/1000;seen.add(s)
                    j=parents.get(j)
            print(key, 'top sampled self elapsed (ms):',str([(k,round(x,1)) for k,x in self_ms.most_common(12)]))
            roots=[(k,x) for k,x in incl_ms.most_common() if any(n in k for n in ('clearOverview','renderWorkspace','loadFromCloud','dpVaultRender','dpSyncVault','dpAnalysisInput','historyProblem','dpCompletedHistory','dpPaintOptions','paintWatchlist','draw','renderOptions','retrieveMarket','dpSLSyncCalendar'))]
            print(key,'selected inclusive sampled elapsed (overlap allowed):',str([(k,round(x,1)) for k,x in roots[:20]]))
            # Attribute native layout reads / storage / scroll / GC to actual caller chains.
            for target in ('fit','scrollTo','getClientRects','dpWatchCacheWrite','(garbage collector)'):
                stacks=collections.Counter()
                for node,dt in zip(v['samples'],v['timeDeltas']):
                    if nodes[node]['callFrame']['functionName']!=target:continue
                    chain=[]
                    while node is not None:
                        chain.append(name(node));node=parents.get(node)
                    stacks[' ← '.join(chain[:10])]+=dt/1000
                if stacks:print(key,target,'sampled caller chains:',str([(k,round(x,1)) for k,x in stacks.most_common(5)]))
