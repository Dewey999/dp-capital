"""Balanced Phase4 FI matrix, all completed/failed trials retained. Each page starts a fresh horizontally isolated browser.
Usage: ... python run-phase4-fi.py NEW_OUT CYCLES BLOCKS PROBE name=WORKTREE ...
Optional DP_FI_EXPERIMENT_JS and DP_FI_EXPERIMENT_ARM=fx serve exact preregistered one-line source only in that arm.
"""
from pathlib import Path
import sys,os,json,hashlib,subprocess,datetime,random,statistics as st,time,resource
O=Path(sys.argv[1]);C=int(sys.argv[2]);B=int(sys.argv[3]);P=Path(sys.argv[4]).resolve();fixture=Path(os.environ['DP_FI_FIXTURE_ROOT']).resolve();arms={k:Path(v).resolve() for k,v in (a.split('=',1) for a in sys.argv[5:])}
assert os.environ.get('DP_DISCONNECTED_FIXTURE')=='1' and Path('/proc/net/route').is_file()
assert not any(len(l.split())>1 and l.split()[1]=='00000000' for l in Path('/proc/net/route').read_text().splitlines())
if Path('/proc/net/dev_snmp6').is_dir():assert set(os.listdir('/proc/net/dev_snmp6'))<={'lo'}
assert len(arms)%2==0 and len(arms)>1 and B%len(arms)==0 and C>0
X=os.environ.get('DP_FI_EXPERIMENT_JS');X=Path(X).resolve() if X else None;XA=os.environ.get('DP_FI_EXPERIMENT_ARM','fx');assert X is None or XA in arms
files=['index.html','assets/js/market-intelligence.js','assets/js/price-chart.js','assets/js/journal.js','assets/js/exchange-calendar.js','assets/css/desktop-layout.css','release.json','v9-engine-refactor.js','analysis-worker-refactor.js']
h=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
def sig(a):
 p=arms[a];d={'commit':subprocess.check_output(['git','-C',str(p),'rev-parse','HEAD'],text=True).strip(),'fileSha256':{f:h(p/f) for f in files}}
 if X and a==XA:d['isolatedJsOverlay']={'asset':'assets/js/market-intelligence.js','sha256':h(X),'baseSha256':d['fileSha256']['assets/js/market-intelligence.js']}
 return d
sigs={a:sig(a) for a in arms};N=len(arms);seed=19931024;rng=random.Random(seed)
# Williams balanced rows for even arm count. Random row order/label permutation within each set; order saved before execution.
first=[0]
for k in range(1,N//2+1):
 first.append(k)
 if N-k not in first:first.append(N-k)
assert len(first)==N and len(set(first))==N
orders=[[(j+k)%N for k in first] for j in range(N)]
plan=[]
for r in range(B//N):
 labels=list(arms);rng.shuffle(labels);oo=[x[:] for x in orders];rng.shuffle(oo);plan.extend([[labels[k] for k in row] for row in oo])
O.mkdir(parents=True,exist_ok=False);now=lambda:datetime.datetime.now(datetime.timezone.utc).isoformat()
info={'protocol':'Phase4 FI expanded reopening in balanced fresh page blocks','startUTC':now(),'sameFixtureCommit':subprocess.check_output(['git','-C',str(fixture),'rev-parse','HEAD'],text=True).strip(),'fixtureHash':h(fixture/'tests/smoke_fundamental.py'),'probeHash':h(P),'earningsMode':os.environ.get('DP_FI_EARNINGS_MODE','degraded'),'cyclesPerFreshPage':C,'armSignatures':sigs,'order':plan,'seed':seed,'browser':subprocess.check_output([os.environ['CHROMIUM'],'--version'],text=True).strip(),'measurement':'Trusted open hidden-to exact attached current eight values/bar labels, expanded sections, cached status + known earnings where complete; browser-clock handler, DOM and RAF; exact core + filings and earnings retries; complete page-level cluster bootstrap; no slow or unfavorable page exclusions. Trace separate, not timed.'}
(O/'protocol.json').write_text(json.dumps(info,indent=2)+'\n')
def hoststats():
 try:
  u=list(map(int,Path('/proc/stat').read_text().splitlines()[0].split()[1:]));d={'cpuTicksUser':u[0],'cpuTicksSystem':u[2],'cpuTicksIdle':u[3],'cpuTicksSteal':u[7] if len(u)>7 else None}
  d['loadavg']=os.getloadavg();return d
 except:return {'available':False}
for n,order in enumerate(plan,1):
 for arm in order:
  path=arms[arm];assert sig(arm)==sigs[arm];r={'block':n,'arm':arm,'startedUTC':now(),'hostBefore':hoststats()}
  env={**os.environ};env.pop('DP_FI_TRACE_OUTPUT',None);env.pop('DP_FI_EXPERIMENT_JS',None);env.pop('DP_FI_EXPERIMENT_ARM',None)
  if X and arm==XA:env['DP_FI_EXPERIMENT_JS']=str(X)
  started=time.monotonic();before=resource.getrusage(resource.RUSAGE_CHILDREN)
  try:
   p=subprocess.run([sys.executable,str(P),str(fixture),str(path),str(C)],text=True,capture_output=True,timeout=150,env=env);r['returncode']=p.returncode
   if p.returncode:raise RuntimeError(p.stderr[-5000:] or p.stdout[-1000:])
   d=json.loads(p.stdout);assert len(d['cycles'])==C and d['requests']==[1,1] and not d['pageErrors'];r['page']=d;r['valid']=True
  except Exception as e:r['valid']=False;r['error']=str(e)
  finally:
   after=resource.getrusage(resource.RUSAGE_CHILDREN);r['wallS']=time.monotonic()-started;r['childResourceS']={'user':after.ru_utime-before.ru_utime,'sys':after.ru_stime-before.ru_stime};r['hostAfter']=hoststats();r['finishedUTC']=now()
   with (O/'trials.jsonl').open('a') as fp:fp.write(json.dumps(r)+'\n')
  print(n,arm,r['valid'],round(st.median(x['domMs'] for x in r['page']['cycles']),2) if r['valid'] else r['error'][-120:],flush=True)
 if n==1 and not any(json.loads(l)['valid'] for l in (O/'trials.jsonl').read_text().splitlines()):raise SystemExit('Every initial arm failed, retained all attempts; investigate')
