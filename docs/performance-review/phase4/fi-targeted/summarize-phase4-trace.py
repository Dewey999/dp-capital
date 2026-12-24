"""Trace-only diagnostic. CPU tdur for enclosing EventDispatch, matched renderer thread only. Nested events not additive."""
import gzip,json,statistics as st,collections,sys
from pathlib import Path
D=Path(sys.argv[1]);result={}
for name in sys.argv[2:]:
 d=json.loads((D/(name+'-measures.json')).read_text());events=json.load(gzip.open(D/(name+'.json.gz')))['traceEvents'];marks=[e for e in events if e.get('name','').startswith('fi-p4-')];starts=[e for e in marks if e['name']=='fi-p4-click'];ends=[e for e in marks if e['name']=='fi-p4-dom'];assert len(starts)==len(ends)==len(d['cycles'])
 rows=[];overall=collections.defaultdict(list)
 for i,(s,t,c) in enumerate(zip(starts,ends,d['cycles']),1):
  ev=[e for e in events if e['pid']==s['pid'] and e['tid']==s['tid'] and e.get('dur',0)>0 and e['ts']<t['ts'] and e['ts']+e['dur']>s['ts']];wall=collections.Counter()
  dispatch=[e for e in ev if e.get('name')=='EventDispatch' and e['ts']<=s['ts'] and e['ts']+e['dur']>=t['ts']]
  dispatch=min(dispatch,key=lambda e:e['dur']) if dispatch else None
  for e in ev:wall[e['name']]+=min(e['ts']+e['dur'],t['ts'])-max(e['ts'],s['ts'])
  row={'cycle':i,'markSpanMs':(t['ts']-s['ts'])/1000,'clickDispatchWallMs':dispatch['dur']/1000 if dispatch else None,'clickDispatchThreadCpuMs':dispatch['tdur']/1000 if dispatch and 'tdur' in dispatch else None,'dispatchWallMinusThreadCpuMs':(dispatch['dur']-dispatch['tdur'])/1000 if dispatch and 'tdur'in dispatch else None,'layoutMs':wall['Layout']/1000,'styleMs':wall['UpdateLayoutTree']/1000,'minorGcMs':wall['MinorGC']/1000,'majorGcMs':wall['MajorGC']/1000}
  calls=collections.defaultdict(list)
  for f in c['calls']:calls[f['name']].append(f)
  row['calls']={k:{'n':len(v),'inclusiveMs':sum(x['end']-x['start'] for x in v)} for k,v in calls.items()}
  for k,v in calls.items():overall[k].append((len(v),sum(x['end']-x['start'] for x in v)))
  row['renderMemoHits']=sum(x.get('cacheHit') is True for x in calls.get('fiSameRender',[]));row['renderMemoMisses']=sum(x.get('cacheHit') is False for x in calls.get('fiSameRender',[]))
  rows.append(row)
 summary={k:st.median(v for r in rows for v in [r[k]] if isinstance(v,(int,float))) for k in ['markSpanMs','clickDispatchWallMs','clickDispatchThreadCpuMs','dispatchWallMinusThreadCpuMs','layoutMs','styleMs','minorGcMs','majorGcMs','renderMemoHits','renderMemoMisses'] if any(isinstance(r[k],(int,float)) for r in rows)}
 result[name]={'n':len(rows),'rows':rows,'median':summary,'functionInclusive':{k:{'medianCount':st.median(n for n,_ in v),'medianMs':st.median(t for _,t in v)} for k,v in overall.items()},'requests':d['requests'],'earningsBefore':d.get('earningsBefore'),'earningsAfter':d.get('earningsAfter'),'earningsCacheOK':d.get('earningsCacheOK'),'retained':d['retained']}
print(json.dumps(result,indent=2))
