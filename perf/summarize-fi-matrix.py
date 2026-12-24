from pathlib import Path
import json,statistics as s,math,random,sys
D=Path(sys.argv[1]);rows=list(map(json.loads,(D/'trials.jsonl').read_text().splitlines()));res={}
q=lambda a,p:sorted(a)[math.ceil(len(a)*p)-1]
for kind in ['AB','AA']:
 rr=[r for r in rows if r['kind']==kind];blocks={}
 for r in rr:
  if r['valid']:blocks.setdefault(r['block'],{})[r['arm']]=r['page']
 pairs=[d for d in blocks.values() if set(d)=={'a','b'}]
 out={'attempted':len(rr),'invalid':[r for r in rr if not r['valid']],'matchedPagePairs':len(pairs),'metrics':{}}
 for key in ['handlerMs','domMs','firstReadyRafMs','secondReadyRafMs']:
  per=lambda pg:[r[key] for r in pg['cycles']]
  def desc(vals):return{'n':len(vals),'median':s.median(vals),'p95':q(vals,.95) if len(vals)>=20 else None,'p99':q(vals,.99) if len(vals)>=100 else None}
  a=[v for pp in pairs for v in per(pp['a'])];b=[v for pp in pairs for v in per(pp['b'])];d=[s.median(per(pp['b']))-s.median(per(pp['a'])) for pp in pairs]
  if not d:continue
  rng=random.Random(1224);boot=[s.median(rng.choices(d,k=len(d))) for _ in range(5000)]
  out['metrics'][key]={'a':desc(a),'b':desc(b),'pairedPageDeltas':d,'pairedMedian':s.median(d),'bootstrap95':[q(boot,.025),q(boot,.975)]}
 out['correctAndNoExtraCalls']=all(pg['requests']==[1,1] and not pg['pageErrors'] for d in pairs for pg in d.values()) and bool(pairs)
 res[kind]=out
print(json.dumps(res,indent=2))
