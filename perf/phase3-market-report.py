"""Compare matched four-arm replay pages. Quantiles descriptive; page-block deltas/bootstrap.
Usage: python perf/phase3-market-report.py RESULT_DIRECTORY > report.md
"""
import json, math, random, statistics as S, sys
from pathlib import Path
P=Path(sys.argv[1]);rows=[json.loads(x) for x in (P/'trials.jsonl').read_text().splitlines()];arms=['main','p1','p2','p3']
valid=[r for r in rows if r['valid']];by={}
for r in valid:by.setdefault(r['block'],{})[r['arm']]=r['page']
pairs=[v for v in by.values() if set(v)==set(arms)]
def metric(row):
 out={}
 keys=['ready','cold','repeat','watch','ingest','hover','zoom','switchFrame','same','menu','marketCalls','quoteCalls','workers','gridWrites','streamBatches','streamRecords']
 for k in keys:
  if k in row:out[k]=row[k] if isinstance(row[k],list) else [row[k]]
 if row.get('validation'):out['firstValidation']=row['validation'][:1];out['cachedValidation']=row['validation'][1:]
 if row.get('jobs'):out['workerResponse']=[j['ms'] for j in row['jobs']]
 for k,v in row.get('chartWork',{}).items():
  out[k+'Draws']=[len(v['ms'])];out[k+'Mutations']=[v['changes']];out[k+'DrawMs']=v['ms']
 for k,v in row.get('cdp',{}).items():out[k]=[v]
 for k in ('dashboardReady','finn','alpaca','claude','fixtureCompletionObserved','vault-status'):
  if isinstance(row.get('startup',{}).get(k),(float,int)):out['startup_'+k]=[row['startup'][k]]
 out['heapMiB']=[row['heap']/2**20];out['mockRequests']=[len(row['requests'])]
 if 'longtask' in row.get('supportedPerf',[]):out['longTasks']=[len(row['tasks'])];out['longTaskOccupiedOver50Ms']=[sum(max(0,t-50) for t in row['tasks'])]
 if 'long-animation-frame' in row.get('supportedPerf',[]):out['longAnimationFrames']=[len(row.get('loaf',[]))];out['longAnimationFrameBlockingMs']=[sum(x['blockingDuration'] for x in row['loaf'] if isinstance(x.get('blockingDuration'),(float,int)))]
 for k,v in row.get('postGC',{}).items():
  if all(isinstance(n,(float,int)) for n in v):out['postGC_'+k+'_delta']=[v[-1]-v[0]]
 return out
m=[{arm:metric(v[arm]) for arm in arms} for v in pairs]
def q(xs,p):return sorted(xs)[max(0,math.ceil(len(xs)*p)-1)]
def N(x):return f'{x:,.2f}'
def cell(xs): return '—' if not xs else f'{N(S.median(xs))} / '+(N(q(xs,.95)) if len(xs)>=20 else '—')+' / '+(N(q(xs,.99)) if len(xs)>=100 else '—')+f' (n={len(xs)})'
def delta(k,ref):
 ds=[S.median(b['p3'][k])-S.median(b[ref][k]) for b in m if b['p3'].get(k) and b[ref].get(k)]
 if not ds:return '—'
 rng=random.Random(6121203);boot=[S.median(rng.choices(ds,k=len(ds))) for _ in range(5000)] if len(ds)>=4 else [];ci='—' if not boot else '['+N(q(boot,.025))+', '+N(q(boot,.975))+']'
 return f'{N(S.median(ds))} {ci}'
print(f'# Matched four-arm market replay\n\n{len(rows)} attempted pages, {len(valid)} valid pages, {len(pairs)} complete matched blocks. Unmatched valid pages retained in raw evidence, not in matched table.')
for r in rows:
 if not r['valid']:print(f"- Invalid {r['arm']} block {r['block']} exit {r['exit']}; retained in trials.jsonl.")
summaries={str(r['page'].get('summary')) for r in valid};print('\nHistory summary parity: '+str(len(summaries)==1))
print('Per-event pooled median / p95 / p99 (count). Latency ms except CDP Task/Script/LayoutDuration seconds, counts/heap explicitly named. Paired effect is difference of per-page medians with exploratory 95% bootstrap on page blocks. Interactions within a page correlated. One stress block is descriptive, not a confidence interval. No native/browser live claim.\n')
print('| Metric | Production | Phase 1 | Phase 2 | Phase 3 | Phase3−Production | Phase3−Phase1 | Phase3−Phase2 | P3 vs main / P1 / P2 pooled median |\n|---|---:|---:|---:|---:|---:|---:|---:|---:|')
for k in sorted(set().union(*(z.keys() for b in m for z in b.values()))):
 pool={arm:[x for b in m for x in b[arm].get(k,[])] for arm in arms};b=pool['p3'];rels=[]
 for ref in ['main','p1','p2']:
  a=pool[ref];rels.append('—' if not a or not b or S.median(a)==0 else f'{(S.median(b)/S.median(a)-1)*100:+.1f}%')
 print('| '+k+' | '+' | '.join(cell(pool[arm]) for arm in arms)+f' | {delta(k,"main")} | {delta(k,"p1")} | {delta(k,"p2")} | '+ ' / '.join(rels)+' |')
