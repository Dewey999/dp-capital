"""Separate instrumented diagnostic, not latency acceptance. Nested durations are inclusive, never add them."""
import sys,json,gzip,collections,statistics as st
from pathlib import Path
D=Path(sys.argv[1]);r={}
for name in ('main','p2'):
 p=D/(name+'-trace-measures.json');d=json.loads(p.read_text());s=collections.defaultdict(list)
 for c in d['cycles']:
  by=collections.defaultdict(list)
  for f in c['calls']:by[f['name']].append(f['end']-f['start'])
  for k,v in by.items():s[k].append((len(v),sum(v)))
 events=json.load(gzip.open(D/(name+'-trace.json.gz')))['traceEvents'];marks=[e for e in events if e.get('name','').startswith('fi-p3-')];starts=[e for e in marks if e['name']=='fi-p3-click'];ends=[e for e in marks if e['name']=='fi-p3-dom'];assert len(starts)==len(ends)==len(d['cycles']);rows=[]
 for i,(start,end) in enumerate(zip(starts,ends),1):
  totals=collections.Counter();ev=[e for e in events if e['pid']==start['pid'] and e['tid']==start['tid'] and e.get('dur',0)>0 and e['ts']<end['ts'] and e['ts']+e['dur']>start['ts']]
  for e in ev:totals[e['name']]+=min(e['ts']+e['dur'],end['ts'])-max(e['ts'],start['ts'])
  rows.append({'cycle':i,'markSpanMs':(end['ts']-start['ts'])/1000,**{k:totals[k]/1000 for k in ['Layout','UpdateLayoutTree','MinorGC','MajorGC']}})
 r[name]={'nCycles':len(d['cycles']),'requestCounts':d['requests'],'retained':d['retained'],'functionInclusive':{k:{'medianCount':st.median(n for n,_ in v),'medianMs':st.median(t for _,t in v)} for k,v in s.items()},'traceRows':rows,'traceMedianMs':{k:st.median(row[k] for row in rows) for k in ['markSpanMs','Layout','UpdateLayoutTree','MinorGC','MajorGC']}}
print(json.dumps(r,indent=2))
