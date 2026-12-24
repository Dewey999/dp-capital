"""No dependencies. Descriptive pooled quantiles; uncertainty resamples complete matched page pairs, not interactions."""
import pathlib,statistics as st,math,sys,json,random,collections
root=pathlib.Path(sys.argv[1]);rows=[json.loads(x) for x in (root/'trials.jsonl').read_text().splitlines()];by=collections.defaultdict(dict)
for t in rows:
 if t['valid']:by[t['block']][t['arm']]=t['page']
pairs=[r for r in by.values() if set(r)=={'baseline','candidate'}]
def met(row):
 d={k:row[k] for k in ['ready','cold','repeat','watch','ingest','hover','zoom','switchFrame','same','menu','marketCalls','quoteCalls','workers','gridWrites']}
 d.update(firstValidation=row['validation'][0],cachedValidation=row['validation'][1:],mockRequests=len(row['requests']),mainHeapMiB=row['heap']/2**20,mainLongTasks=len(row['tasks']),longestMainTaskMs=max(row['tasks'],default=0),mainBlockingIndicatorMs=sum(max(0,t-50) for t in row['tasks']),workerResponseMs=[j['ms'] for j in row['jobs']])
 d.update(row['cdp'])
 for k,v in row['chartWork'].items():d[k+'Draws']=len(v['ms']);d[k+'Mutations']=v['changes'];d[k+'DrawMs']=v['ms']
 return {k:v if isinstance(v,list) else [v] for k,v in d.items()}
def q(a,v):return sorted(a)[max(0,math.ceil(len(a)*v)-1)] if a else None
def dist(a):return {'n':len(a),'median':st.median(a) if a else None,'p95':q(a,.95) if len(a)>=20 else None,'p99':q(a,.99) if len(a)>=100 else None}
data={'attempted':len(rows),'failed':[dict((k,v) for k,v in r.items() if k!='page') for r in rows if not r['valid']],'completePairs':len(pairs),'summaryParity':len({r['page']['summary'] for r in rows if r['valid']})==1,'metrics':{},'notes':'P95 shown with at least 20 observations, p99 with 100. All pooled time samples are correlated within a page. Paired effect = median of within-block differences of page medians (candidate minus baseline); interval is descriptive nonparametric bootstrap, not strong inference for few pairs. Long-task indicator is window-wide sum of max(0,duration-50), not Lighthouse TBT. HTTP interception disables wire cache; fixture is not live provider latency.'}
groups=[{k:met(v) for k,v in pair.items()} for pair in pairs]
if not groups: print(json.dumps(data,indent=2));sys.exit(1)
for m in groups[0]['baseline']:
 pool=lambda arm:[i for g in groups for i in g[arm][m]]
 a,b=pool('baseline'),pool('candidate')
 deltas=[st.median(g['candidate'][m])-st.median(g['baseline'][m]) for g in groups if g['candidate'][m] and g['baseline'][m]]
 rng=random.Random(196339);boot=sorted(st.median(rng.choices(deltas,k=len(deltas))) for _ in range(3000)) if deltas else []
 data['metrics'][m]={'baseline':dist(a),'candidate':dist(b),'pairedMedianDifference':st.median(deltas) if deltas else None,'paired95Bootstrap':[q(boot,.025),q(boot,.975)],'completeMetricPairs':len(deltas),'pagePairedDeltas':deltas}
print(json.dumps(data,indent=2,allow_nan=False))
