"""Page-clustered chart focus analysis. No rejection of slow valid trials."""
from pathlib import Path
import json,statistics,math,random,sys,gzip
p=Path(sys.argv[1]);op=gzip.open if p.suffix=='.gz' else open
with op(p,'rt') as f:trials=list(map(json.loads,f))
def pct(a,p):
 a=sorted(a)
 return a[max(0,math.ceil(p*len(a))-1)]
def metric(a):
 if not a:return None
 return {'n':len(a),'median':statistics.median(a),'p95':pct(a,.95) if len(a)>=20 else None,'p99':pct(a,.99) if len(a)>=100 else None,'min':min(a),'max':max(a)}
rows={}
for trial in trials:
 if not trial['valid']:continue
 for g in trial['page']['groups']:
  arm,mode=trial['arm'],g['mode']
  vals={'frame':[f['elapsed'] for f in g['frames']],'handler':[f['handler'] for f in g['frames']],'draw':[d['end']-d['start'] for d in g['draws']],'watchWork':[w['end']-w['start'] for w in g['watchDraws']],'ingest':[b['end']-b['start'] for b in g['batchTimes']]}
  # Assign only complete draw or watch work within a frame interval. A frame
  # may span async tasks beyond these; residual measures are NOT attribution.
  vals['frameMinusDraw']=[];vals['frameMinusWatchDraw']=[]
  counts={'frames':len(g['frames']),'draws':len(g['draws']),'watchDraws':len(g['watchDraws']),'mutations':g['mutations']}
  for f in g['frames']:
   d=sum(x['end']-x['start'] for x in g['draws'] if f['before']<=x['start']<=x['end']<=f['end'])
   w=sum(x['end']-x['start'] for x in g['watchDraws'] if f['before']<=x['start']<=x['end']<=f['end'])
   vals['frameMinusDraw'].append(f['elapsed']-d)
   vals['frameMinusWatchDraw'].append(f['elapsed']-d-w)
  loafs=[e for e in trial['page']['events']['loaf'] if g['start']<=e['start']<=g['finish']]
  tasks=[e for e in trial['page']['events']['long'] if g['start']<=e['start']<=g['finish']]
  loafstats={'longAnimationFramesStarted':len(loafs),'longAnimationFrameMs':sum(x['duration'] for x in loafs),'longTasksStarted':len(tasks),'longTaskMs':sum(x['duration'] for x in tasks),'forcedStyleOrLayoutMs':sum(sc.get('layout',0) for x in loafs for sc in x.get('scripts',[]))}
  rows.setdefault((arm,mode),{})[trial['block']]={'metrics':vals,'counts':counts,'cdp':g['metrics'],'summary':g['summary'],'loaf':loafstats}
report={'attempts':len(trials),'valid':sum(t['valid'] for t in trials),'failed':[{'arm':t['arm'],'block':t['block'],'exit':t['exit'],'stderr':t.get('stderr','')[-4000:]} for t in trials if not t['valid']],'arms':{},'paired':{}}
for (arm,mode),pages in rows.items():
 out=report['arms'].setdefault(arm,{})[mode]={'pages':len(pages),'pooled':{},'counts':{},'cdp':{},'loaf':{},'pageSummaries':{},'terminalSignatures':len({x['summary'] for x in pages.values()})}
 for name in next(iter(pages.values()))['metrics']:
  out['pooled'][name]=metric([n for d in pages.values() for n in d['metrics'][name]])
  out['pageSummaries'][name]={str(b):metric(d['metrics'][name]) for b,d in pages.items()}
 for k in next(iter(pages.values()))['counts']:out['counts'][k]=metric([d['counts'][k] for d in pages.values()])
 for k in next(iter(pages.values()))['cdp']:out['cdp'][k]=metric([d['cdp'][k] for d in pages.values()])
 for k in next(iter(pages.values()))['loaf']:out['loaf'][k]=metric([d['loaf'][k] for d in pages.values()])
for before,after in [('p3a','p3b'),('p3a','p4'),('p3b','p4')]:
 comparison={}
 for mode in ['quiet','traffic']:
  aa,bb=rows.get((before,mode),{}),rows.get((after,mode),{})
  blocks=sorted(set(aa)&set(bb));summary={}
  for name in ('frame','draw','watchWork','handler','frameMinusDraw'):
   for q in ('median','p95'):
    delta=[]
    for b in blocks:
     x,y=metric(aa[b]['metrics'][name]),metric(bb[b]['metrics'][name])
     if x and y and x[q] is not None and y[q] is not None:delta.append(y[q]-x[q])
    if delta:
     rng=random.Random(22612)
     boot=[statistics.median(rng.choices(delta,k=len(delta))) for _ in range(5000)]
     summary[name+':'+q]={'nMatchedPages':len(delta),'delta':statistics.median(delta),'bootstrap95':[pct(boot,.025),pct(boot,.975)],'pageDeltas':delta}
  comparison[mode]=summary
 report['paired'][before+'->'+after]=comparison
report['gc']={arm:[{'block':t['block'],'delta':{k:t['page']['gcAfter'][k]-v for k,v in t['page']['gcBefore'].items() if isinstance(v,(int,float)) and k in ('JSHeapUsedSize','Nodes','JSEventListeners','Documents','Frames')}} for t in trials if t['valid'] and t['arm']==arm] for arm in {t['arm'] for t in trials}}
# Exact data/geometry and final visual comparisons separate from timing.
import hashlib
def h(x):return hashlib.sha256(json.dumps(x,sort_keys=True,separators=(',',':')).encode()).hexdigest()
semantic={};perBlock={}
for t in trials:
 if not t['valid']:continue
 page=t['page'];block=t['block'];arm=t['arm']
 data={'admittedBars':h(page['init']['admittedBars']),'selected':page['init']['selected'],'initCalls':page['init']['calls'],'keyboardVisual':h(page['keyboardVisual'])}
 groups={}
 for g in page['groups']:
  geom=[d['view'] for d in g['draws']]
  groups[g['mode']]={'views':h(geom),'counts':sorted(set(d['count'] for d in geom)),'reset':h([f['resetDisabled'] for f in g['frames']]),'quoteValues':h(g['quoteValues']),'selected':g['selected'],'stamp':g['quoteStamp'],'readout':g['summary']}
 perBlock.setdefault(block,{})[arm]={'data':data,'groups':groups}
 semantic.setdefault(arm,[]).append({'block':block,'data':data,'groups':groups})
def visual_and_data(x):
 return {'data':{k:v for k,v in x['data'].items() if k!='initCalls'},'groups':x['groups']}
report['semantics']={'completeBlocks':len([v for v in perBlock.values() if len(v)==3]),'exactBlocksIncludingSetupCalls':len([v for v in perBlock.values() if len(v)==3 and len({h(x) for x in v.values()})==1]),'exactDataGeometryVisualBlocks':len([v for v in perBlock.values() if len(v)==3 and len({h(visual_and_data(x)) for x in v.values()})==1]),'byArm':semantic,
 'setupMockCalls':{arm:[t['page']['init']['calls'] for t in trials if t['valid'] and t['arm']==arm] for arm in {t['arm'] for t in trials}}}
report['keyboardVisualSignatures']={arm:[t['page']['keyboardVisual'] for t in trials if t['valid'] and t['arm']==arm] for arm in {t['arm'] for t in trials}}
print(json.dumps(report,indent=2))
