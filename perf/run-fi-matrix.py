"""Six balanced A/B and two byte-identical A/A cloud controls; preserve every page/error.
Usage: CHROMIUM=... python run-fi-matrix.py FROZEN_HARNESS MAIN FINAL NEW_OUTPUT [cycles]"""
from pathlib import Path
import hashlib,math,datetime,statistics as st,json,os,random,subprocess,sys
H,A,B,O=map(lambda v:Path(v).resolve(),sys.argv[1:5]);C=int(sys.argv[5]) if len(sys.argv)>5 else 10
O.mkdir(exist_ok=False,parents=True); now=lambda:datetime.datetime.now(datetime.timezone.utc).isoformat()
def persist(obj):
 with (O/'trials.jsonl').open('a') as fp:fp.write(json.dumps(obj)+'\n')
def sign(p):return{q:hashlib.sha256((p/q).read_bytes()).hexdigest() for q in ['index.html','assets/js/market-intelligence.js','assets/js/price-chart.js','assets/js/journal.js','release.json']}
sig=[sign(p) for p in (A,B)]
plan=[('AB','ab'),('AA','ba'),('AB','ba'),('AB','ab'),('AB','ba'),('AA','ab'),('AB','ab'),('AB','ba')]
(O/'protocol.json').write_text(json.dumps({'plan':plan,'cyclesPerFreshPage':C,'signatures':sig,'controls':'In AA blocks both arms use exactly the bytes of production, no sleeps or actual provider calls','metrics':'Capture-phase trusted click to end of bubbling, first observed matching cached DOM (all 8 values, chart and expanded sections match), first ready rAF, second ready rAF. Uses browser performance.now, no CDP round-trip in interval. Descriptive small-cluster uncertainty. No wrong values can count as fast.'},indent=2)+'\n')
for block,(kind,order) in enumerate(plan,1):
 for arm in order:
  n=int(kind=='AB' and arm=='b');p=[A,B][n];assert sign(p)==sig[n]
  rec={'block':block,'arm':arm,'kind':kind,'startUTC':now()}
  try:
   r=subprocess.run([sys.executable,str(Path(__file__).with_name('fi-reopen.py')),str(H),str(p),str(C)],text=True,capture_output=True,timeout=70)
   rec['exit']=r.returncode
   if r.returncode:raise ValueError(r.stderr[-1200:])
   v=json.loads(r.stdout);assert len(v['cycles'])==C;assert v['requests']==[1,1] and not v['pageErrors'];rec['page']=v;rec['valid']=True
  except Exception as e: rec['valid']=False;rec['error']=str(e)
  rec['endUTC']=now();persist(rec);print(block,kind,arm,rec['valid'],rec.get('error','')[-120:],flush=True)
 # Halt on systematic harness failure; report failures, fix instrument only if cause verified.
 if block==1 and all(not json.loads(l)['valid'] for l in (O/'trials.jsonl').read_text().splitlines()):raise SystemExit('No valid initial pair; investigate')
