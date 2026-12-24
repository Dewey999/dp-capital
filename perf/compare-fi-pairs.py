"""Direct P3 vs P2 paired page-level primary endpoints; all complete matched pages, no timing exclusions."""
import json,sys,random,statistics as st,math,collections
from pathlib import Path
D=Path(sys.argv[1]);R=[json.loads(l) for l in (D/'trials.jsonl').read_text().splitlines()]; b=collections.defaultdict(dict)
for r in R:
 if r['valid']:b[r['block']][r['arm']]=r['page']
K=['domMs','handlerMs','firstReadyRafMs','secondReadyRafMs'];rng=random.Random(19931024);r={}
for a,c in [('main','p1'),('main','p2'),('main','p3'),('p2','p3'),('p1','p3')]:
 if not any(a in v and c in v for v in b.values()):continue
 pairs=[(v[a],v[c]) for v in b.values() if a in v and c in v];M={}
 for k in K:
  delta=[st.median(y[k] for y in p[1]['cycles'])-st.median(y[k] for y in p[0]['cycles']) for p in pairs]
  out=sorted(st.median(rng.choices(delta,k=len(delta))) for _ in range(12000));M[k]={'nPairs':len(delta),'medianPageDelta':st.median(delta),'paired95':[out[math.ceil(.025*len(out))-1],out[math.ceil(.975*len(out))-1]],'allPageDeltas':delta}
 r[a+'→'+c]=M
print(json.dumps(r,indent=2))
