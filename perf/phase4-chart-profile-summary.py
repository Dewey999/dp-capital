"""Descriptive renderer JS CPU profiler attribution; not browser/compositor/worker CPU.
Never combine these opt-in profiled timings with unprofiled qualification pages."""
import sys,gzip,json,collections,urllib.parse
from pathlib import Path
for name in sys.argv[1:]:
 path=Path(name)
 with gzip.open(path,'rt') as f:p=json.load(f)
 nodes={n['id']:n['callFrame'] for n in p['nodes']};self_us=collections.Counter();by_file=collections.Counter()
 def category(f):
  url=f.get('url','');fn=f.get('functionName') or '(anonymous)'
  if fn.startswith('(') and fn.endswith(')') and not url:return fn
  file=urllib.parse.urlsplit(url).path.rsplit('/',1)[-1] if url else ''
  return file if file else '(unattributed JS)'
 for n,dt in zip(p['samples'],p['timeDeltas']):
  f=nodes[n];cat=category(f);by_file[cat]+=dt;self_us[(cat,f.get('functionName') or '(anonymous)')]+=dt
 total=sum(by_file.values())
 print(json.dumps({'name':path.name,'samples':len(p['samples']),'wallUS':p['endTime']-p['startTime'],'sampleIntervalsUS':total,'selfByFileUS':dict(by_file.most_common()),
  'topSelfFunctionsUS':[{'file':k[0],'fn':k[1],'us':v} for k,v in self_us.most_common(30)],'limitation':'Samples of main renderer CPU profile with GC pseudo-frame and idle; excludes other process threads and physical display. Sampling overhead is not a qualifying timing.'},indent=2))
