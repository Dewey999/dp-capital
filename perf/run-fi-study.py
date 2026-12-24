"""Phase 3: matched Latin-square reopening comparison, no network/account access.
Use physically disconnected namespace as in Phase2. Same probe for every arm; no exclusion by latency."""
from pathlib import Path
import sys,os,json,hashlib,subprocess,datetime,random,statistics as st
D=Path(__file__).parent;O=Path(sys.argv[1]);C=int(sys.argv[2]);B=int(sys.argv[3]);P=Path(sys.argv[4]).resolve();fixture=Path(os.environ.get('DP_FI_FIXTURE_ROOT',str(P.parent.parent))).resolve();arms={k:Path(v).resolve() for k,v in (a.split('=',1) for a in sys.argv[5:])};print({k:str(v) for k,v in arms.items()},flush=True)
assert os.environ.get('DP_DISCONNECTED_FIXTURE')=='1'
assert not any(len(l.split())>1 and l.split()[1]=='00000000' for l in Path('/proc/net/route').read_text().splitlines())
if Path('/proc/net/dev_snmp6').is_dir():assert set(os.listdir('/proc/net/dev_snmp6'))<={'lo'}
O.mkdir(parents=True,exist_ok=False)
now=lambda:datetime.datetime.now(datetime.timezone.utc).isoformat()
files=['index.html','assets/js/market-intelligence.js','assets/js/price-chart.js','assets/js/journal.js','assets/js/exchange-calendar.js','release.json','v9-engine-refactor.js','analysis-worker-refactor.js']
def sig(p):return {'commit':subprocess.check_output(['git','-C',str(p),'rev-parse','HEAD'],text=True).strip(),'fileSha256':{f:hashlib.sha256((p/f).read_bytes()).hexdigest() for f in files}}
sigs={k:sig(v) for k,v in arms.items()};seed=19931023;rng=random.Random(seed)
keys=list(arms);N=len(keys);assert N==4
# 4 x balanced Williams sequence controls ordering; seeded arm-label permutations on repeated rounds.
plan=[]
for i in range(0,B,4):
 kk=keys[:];rng.shuffle(kk);orders=[[0,1,3,2],[1,2,0,3],[2,3,1,0],[3,0,2,1]];rng.shuffle(orders)
 plan.extend([[kk[x] for x in row] for row in orders[:min(4,B-i)]])
info={'protocol':'Phase3 four-arm FI full expanded cache reopen','startUTC':now(),'sameFixtureCommit':subprocess.check_output(['git','-C',str(fixture),'rev-parse','HEAD'],text=True).strip(),'probeHash':hashlib.sha256(P.read_bytes()).hexdigest(),'earningsMode':os.environ.get('DP_FI_EARNINGS_MODE','original'),'cyclesPerFreshPage':C,'armSignatures':sigs,'order':plan,'seed':seed,'browser':subprocess.check_output([os.environ['CHROMIUM'],'--version'],text=True).strip(),'measurement':'Trusted open from hidden to same eight card values, same chart label, all three expanded sections, cached status; click capture, end bubbling, DOM, first and second RAF. No driver polling in measurement interval. Correctness and exactly one core and one filings per page required. Strengthened independent expected card/label/bar proof documented separately; if complete/degraded controlled earnings mode used, record its actual request counts and cache state. All page attempts retained. Page-block contrasts, not independent clicks.'}
(O/'protocol.json').write_text(json.dumps(info,indent=2)+'\n')
for n,order in enumerate(plan,1):
 for arm in order:
  path=arms[arm];assert sig(path)==sigs[arm];r={'block':n,'arm':arm,'startedUTC':now()}
  try:
   p=subprocess.run([sys.executable,str(P),str(fixture),str(path),str(C)],text=True,capture_output=True,timeout=90);r['returncode']=p.returncode
   if p.returncode:raise RuntimeError(p.stderr[-1800:])
   d=json.loads(p.stdout);assert len(d['cycles'])==C and d['requests']==[1,1] and not d['pageErrors'];r['page']=d;r['valid']=True
  except Exception as e:r['valid']=False;r['error']=str(e)
  r['finishedUTC']=now()
  with (O/'trials.jsonl').open('a') as fp:fp.write(json.dumps(r)+'\n')
  print(n,arm,r['valid'],round(st.median([x['domMs'] for x in r['page']['cycles']]),2) if r['valid'] else r['error'][-120:],flush=True)
 if n==1 and not any(json.loads(l)['valid'] for l in (O/'trials.jsonl').read_text().splitlines()):raise SystemExit('No initial valid pages; investigate before retrying')
