"""Review original saved timing evidence; not a new benchmark."""
import gzip,json,statistics,math
from pathlib import Path
root=Path(__file__).resolve().parent.parent/'docs/performance-review/phase3/results'
def metric(a):
 a=sorted(a);return {'n':len(a),'median':statistics.median(a),'p95':a[math.ceil(len(a)*.95)-1],'max':max(a),'sum':sum(a)}
report={}
for name in ['market-stress','market-four-arm']:
 with gzip.open(root/name/'trials.jsonl.gz','rt') as f:raw=list(map(json.loads,f))
 out=report[name]={}
 for arm in ['main','p1','p2','p3']:
  rows=[r['page'] for r in raw if r['arm']==arm and r['valid']]
  t=out[arm]={'pages':len(rows),'switchRAF':metric([a for p in rows for a in p['switchFrame']]),'chartDraw':metric([a for p in rows for a in p['chartWork']['switchFrame']['ms']]),'perPageMedianRAF':[statistics.median(p['switchFrame']) for p in rows],'perPageMutations':[p['chartWork']['switchFrame']['changes'] for p in rows]}
  if all(len(p['switchFrame'])==len(p['chartWork']['switchFrame']['ms']) for p in rows):
   # Archived samples do not contain draw start timestamps; matching by index
   # only permits a descriptive residual, not attribution.
   t['ordinalRAFMinusDraw']=metric([f-d for p in rows for f,d in zip(p['switchFrame'],p['chartWork']['switchFrame']['ms'])])
print(json.dumps({'method':'Saved re-analysis. Draw duration and frame interval may overlap different pipeline work; ordinal residual has no causal interpretation. Single stress page each is not independent 90-page evidence.','results':report},indent=2))
