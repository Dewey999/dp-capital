import json,sys,math,statistics as s
from pathlib import Path
D=Path(sys.argv[1]); res={}
for arm in ['baseline','final']:
 path=D/(arm+'.jsonl')
 rows=[json.loads(x) for x in path.read_text().splitlines() if x.strip()] if path.exists() else []
 res[arm]={'validPages':len(rows),'metrics':{},'sourceRequests':[{'before':v['before'],'after':v['after']} for v in rows],'cards':[v['cards'] for v in rows]}
 keys=sorted(set().union(*(v['timings'] for v in rows))) if rows else []
 for k in keys:
  vals=sorted(x for row in rows for x in row['timings'][k]);res[arm]['metrics'][k]={'samples':len(vals),'pooledMedianMs':s.median(vals),'p95Ms':vals[math.ceil(len(vals)*.95)-1] if len(vals)>=20 else None,'p99Ms':vals[math.ceil(len(vals)*.99)-1] if len(vals)>=100 else None,'pageMediansMs':[s.median(r['timings'][k]) for r in rows]}
res['attempts']=D.joinpath('status.txt').read_text().splitlines();res['limitations']='Two pages per arm only; within-page events correlated. No live RTT. Baseline and final smoke use equal fixture values and blocked external fetches; label core+filings cold, complete card and data-quality assertions separately.'
print(json.dumps(res,indent=2))
