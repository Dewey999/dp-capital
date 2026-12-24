"""Balanced isolated chart focus experiment. Production/user accounts unavailable.
Run only in an otherwise idle disconnected lab namespace."""
import argparse, datetime,hashlib,itertools,json,os,random,subprocess,sys,time
from pathlib import Path
p=argparse.ArgumentParser()
p.add_argument('p2',type=Path);p.add_argument('p3',type=Path);p.add_argument('out',type=Path)
p.add_argument('--frames',type=int,default=60);p.add_argument('--blocks',type=int,choices=[3,4,6],default=6)
p.add_argument('--guard',type=Path);p.add_argument('--profile',action='store_true');a=p.parse_args()
assert os.environ['DP_DISCONNECTED_FIXTURE']=='1';assert a.frames>0 and not a.frames%3
a.out.mkdir(parents=True,exist_ok=False);lab=Path(__file__).resolve().parent
roots={'p2':a.p2.resolve(),'p3a':a.p3.resolve(),'p3b':a.p3.resolve()}
if a.guard:roots['guard']=a.p3.resolve();assert a.blocks==4
else:assert a.blocks in (3,6)
files=['index.html','assets/js/journal.js','assets/js/market-intelligence.js','assets/js/price-chart.js','assets/js/exchange-calendar.js','v9-engine-refactor.js','analysis-worker-refactor.js','release.json']
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def sig(root):return {f:sha(root/f) for f in files}
def armed_sig(arm):
 result=sig(roots[arm])
 if arm=='guard':result['assets/js/price-chart.js']=sha(a.guard)
 return result
signatures={arm:armed_sig(arm) for arm in roots}
assert signatures['p3a']==signatures['p3b']
seed=20261224;rng=random.Random(seed)
if a.guard:
 names=list(roots);rng.shuffle(names);labels=[(0,1,3,2),(1,2,0,3),(2,3,1,0),(3,0,2,1)];orders=[tuple(names[i] for i in row) for row in labels];rng.shuffle(orders)
elif a.blocks==6:
 orders=list(itertools.permutations(roots));rng.shuffle(orders)
else:
 order=list(roots);rng.shuffle(order);orders=[tuple(order[i:]+order[:i]) for i in range(3)];rng.shuffle(orders)
assert len(orders)==a.blocks
protocol={'seed':seed,'orders':orders,'framesPerMode':a.frames,'modeAlternation':'traffic-first on even blocks, quiet-first on odd; same for all arms within block','sourceSHA256':signatures,
 'fixtureSHA256':sha(lab.parent/'tests/benchmark_selection.py'),'scenarioSHA256':sha(lab/'phase4-chart-focus.js'),'runnerSHA256':sha(lab/'phase4-chart-replay.py'),
 'browser':subprocess.check_output([os.environ['CHROMIUM'],'--version'],text=True).strip(),'playwright':subprocess.check_output([sys.executable,'-m','playwright','--version'],text=True).strip(),
 'environment':{'uname':os.uname().sysname+' '+os.uname().release,'cpu_count':os.cpu_count(),'DPR':2,'network':'no IPv4 default route or external IPv6; offline mock SDK, market and identity; no live requests'},'profiled':a.profile}
(a.out/'protocol.json').write_text(json.dumps(protocol,indent=2)+'\n')
def now():return datetime.datetime.now(datetime.timezone.utc).isoformat()
for block,order in enumerate(orders,1):
 for pos,arm in enumerate(order,1):
  assert armed_sig(arm)==signatures[arm],'runtime drift'
  env={**os.environ,'FOCUS_FRAMES':str(a.frames),'FOCUS_TRAFFIC_FIRST':'1' if block%2==0 else '0'}
  env.pop('FOCUS_CHART_OVERRIDE',None)
  if arm=='guard':env['FOCUS_CHART_OVERRIDE']=str(a.guard.resolve())
  if a.profile:env['FOCUS_PROFILE']=str((a.out/f'{block:02}-{pos}-{arm}.cpuprofile.json.gz').resolve())
  start=now();t=time.monotonic()
  try:r=subprocess.run([sys.executable,str(lab/'phase4-chart-replay.py'),str(roots[arm])],env=env,capture_output=True,text=True,timeout=140);exit=r.returncode;out=r.stdout;err=r.stderr
  except subprocess.TimeoutExpired as exc:exit=124;out=str(exc.stdout or '');err='timeout '+str(exc.stderr or '')
  row={'block':block,'position':pos,'arm':arm,'startedUTC':start,'endedUTC':now(),'wallS':time.monotonic()-t,'exit':exit}
  try:page=json.loads(out);assert exit==0 and page['init']['selected']=='TEST' and len(page['groups'])==2 and all(g['streamsValid'] and len(g['frames'])==a.frames for g in page['groups']);row.update(valid=True,page=page,stderr=err[-8000:])
  except Exception:row.update(valid=False,stdout=out[-16000:],stderr=err[-16000:])
  with (a.out/'trials.jsonl').open('a') as f:f.write(json.dumps(row,allow_nan=False)+'\n')
  print(block,arm,exit,row['valid'],flush=True)
