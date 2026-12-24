from pathlib import Path
import json,gzip,math,statistics,hashlib
root=Path(__file__).resolve().parent.parent/'docs/performance-review/phase4/results'
def stats(vals):
 x=sorted(vals);return {'n':len(x),'median':statistics.median(x),'p95':x[math.ceil(.95*len(x))-1],'p99':x[math.ceil(.99*len(x))-1],'min':x[0],'max':x[-1]}
out={}
for mode in ('concurrent','sequential'):
 with gzip.open(root/f'market-final-{mode}'/'trials.jsonl.gz','rt') as f:rows=list(map(json.loads,f))
 arms={}
 for arm in ['main','p1','p2','p3','p4','p3copy']:
  pages=[x['page'] for x in rows if x['arm']==arm and x['valid']]
  a={'pages':len(pages),'frame':stats([z for p in pages for z in p['zoom']]),'draw':stats([z for p in pages for z in p['chartWork']['zoom']['ms']]),'draws':[len(p['chartWork']['zoom']['ms']) for p in pages],'mutations':[p['chartWork']['zoom']['changes'] for p in pages],'pageFrameMedian':[statistics.median(p['zoom']) for p in pages]}
  if all(len(p['zoom'])==len(p['chartWork']['zoom']['ms']) for p in pages):a['ordinalRAFMinusDraw']=stats([f-d for p in pages for f,d in zip(p['zoom'],p['chartWork']['zoom']['ms'])])
  arms[arm]=a
 out[mode]=arms
print(json.dumps({'method':'Saved Phase4 broad matrix, no new timing. Ordinal RAF-minus-draw only descriptive, no timestamps to identify exact same interval or causal scheduling.','results':out},indent=2))
