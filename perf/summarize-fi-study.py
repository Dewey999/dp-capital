"""Page-cluster paired differences. Finite repeated samples, empirical quantiles and bootstrap uncertainty are descriptive."""
from pathlib import Path
import math,json,statistics as st,sys,random,collections
O=Path(sys.argv[1]);R=[json.loads(l) for l in (O/'trials.jsonl').read_text().splitlines()];P=json.loads((O/'protocol.json').read_text());K=['domMs','handlerMs','firstReadyRafMs','secondReadyRafMs'];rng=random.Random(19931024)
def q(values,p,nmin=1):
 if len(values)<nmin:return None
 v=sorted(values);return v[math.ceil(p*len(v))-1]
def stat(values):return {'n':len(values),'median':st.median(values) if values else None,'p95':q(values,.95,20),'p99':q(values,.99,100),'MAD':st.median([abs(x-st.median(values)) for x in values]) if values else None,'tail150':sum(x>=150 for x in values)}
valid=[r for r in R if r['valid']];arm={k:[] for k in P['armSignatures']};blocks=collections.defaultdict(dict)
for r in valid:arm[r['arm']].append(r['page']);blocks[r['block']][r['arm']]=r['page']
s={'validPages':len(valid),'attempted':len(R),'invalid':[r for r in R if not r['valid']],'armResults':{},'pairedAgainstMain':{}}
for a,pp in arm.items():
 s['armResults'][a]={m:stat([y[m] for p in pp for y in p['cycles']]) for m in K}
 if a=='main':continue
 complete=[(b['main'],b[a]) for b in blocks.values() if 'main' in b and a in b];result={}
 for m in K:
  dif=[st.median(c[m] for c in y['cycles'])-st.median(c[m] for c in x['cycles']) for x,y in complete]
  draws=[st.median(rng.choices(dif,k=len(dif))) for _ in range(12000)] if dif else []
  result[m]={'nPairs':len(dif),'differences':dif,'pairedMedianDelta':st.median(dif) if dif else None,'bootstrap95':[q(draws,.025),q(draws,.975)],'medianRatio':st.median(st.median(c[m] for c in y['cycles'])/st.median(c[m] for c in x['cycles']) for x,y in complete) if dif else None}
 s['pairedAgainstMain'][a]=result
print(json.dumps(s,indent=2))
