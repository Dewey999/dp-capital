"""Paired block resampling of complete fresh browser pages; clicks within a page not independent."""
import json,sys,math,random,collections,statistics as st,itertools
from pathlib import Path
D=Path(sys.argv[1]);R=[json.loads(l) for l in (D/'trials.jsonl').read_text().splitlines()];P=json.loads((D/'protocol.json').read_text());Ks=['domMs','handlerMs','firstReadyRafMs','secondReadyRafMs'];V=[r for r in R if r['valid']];B=collections.defaultdict(dict);A=collections.defaultdict(list)
for r in V:B[r['block']][r['arm']]=r['page'];A[r['arm']].append(r['page'])
def quant(v,q,minn=1):return sorted(v)[max(0,math.ceil(q*len(v))-1)] if len(v)>=minn else None
def dist(xs):return {'n':len(xs),'median':st.median(xs) if xs else None,'p95':quant(xs,.95,20),'p99':quant(xs,.99,100),'MAD':st.median(abs(x-st.median(xs)) for x in xs) if xs else None,'tail150':sum(x>=150 for x in xs)}
S={'attempted':len(R),'validPages':len(V),'invalid':[x for x in R if not x['valid']],'results':{},'pairwise':{}}
for a in P['armSignatures']:
 pp=A[a];S['results'][a]={'metrics':{k:dist([v[k] for p in pp for v in p['cycles']]) for k in Ks},'nPages':len(pp),'secCalls':[sum(p['requests'][i] for p in pp) for i in range(2)],'earningsRetries':{k:sum(p['earningsAfter'][k]-p['earningsBefore'][k] for p in pp) for k in ['upcoming','history']},'warmEarningsProof':sum(p['earningsCacheOK'] is True for p in pp)}
rng=random.Random(19931024)
# Block bootstrap paired empirical p95 difference uses complete matched blocks only, not a pseudo-independent click sample.
for a,c in itertools.combinations(P['armSignatures'],2):
 pairs=[(v[a],v[c]) for v in B.values() if a in v and c in v];r={};S['pairwise'][a+'→'+c]=r
 for k in Ks:
  pages=[([x[k] for x in p['cycles']],[y[k] for y in q['cycles']]) for p,q in pairs];n=len(pages)
  if not n:continue
  v0=[x for p,q in pages for x in p];v1=[x for p,q in pages for x in q];deltas=[st.median(q)-st.median(p) for p,q in pages]
  med=[];p95=[];p99=[]
  for _ in range(8000):
   idx=rng.choices(range(n),k=n);med.append(st.median(deltas[i] for i in idx))
   x=[v for i in idx for v in pages[i][0]];y=[v for i in idx for v in pages[i][1]]
   if len(x)>=20 and len(y)>=20:p95.append(quant(y,.95)-quant(x,.95))
   if len(x)>=100 and len(y)>=100:p99.append(quant(y,.99)-quant(x,.99))
  d0=dist(v0);d1=dist(v1);entry={'nPagePairs':n,'a':d0,'b':d1,'medianPageDelta':st.median(deltas),'medianPageDeltaCI95':[quant(med,.025),quant(med,.975)],'eachPageDelta':deltas}
  for m,draws in [('p95',p95),('p99',p99)]:
   entry[m+'Delta']=d1[m]-d0[m] if d0[m] is not None and d1[m] is not None else None;entry[m+'DeltaCI95']=[quant(draws,.025),quant(draws,.975)]
  entry['pooledMedianRelativePct']=100*(d1['median']/d0['median']-1) if d0['median'] else None
  r[k]=entry
print(json.dumps(S,indent=2))
