"""Serial matched, alternating order. Use the frozen Codex harness with identical fake endpoints in all arms.
Writes every exit, error, UTC start/stop and raw page to append-only records. No hidden retries."""
from pathlib import Path
import datetime, time, subprocess, json, argparse, os, hashlib, sys
now=lambda:datetime.datetime.now(datetime.timezone.utc).isoformat()
p=argparse.ArgumentParser();p.add_argument('harness',type=Path);p.add_argument('baseline',type=Path);p.add_argument('candidate',type=Path);p.add_argument('out',type=Path);p.add_argument('--pairs',type=int,default=4)
a=p.parse_args();a.out.mkdir(parents=True,exist_ok=False)
def h(path):return hashlib.sha256(path.read_bytes()).hexdigest()
def sig(f):
 return {s:h(f/s) for s in ('index.html','assets/js/price-chart.js','assets/js/journal.js','assets/js/market-intelligence.js','assets/js/exchange-calendar.js','release.json')}
sigs={k:sig(f) for k,f in [('baseline',a.baseline),('candidate',a.candidate)]}
record=lambda path,obj:open(a.out/path,'a').write(json.dumps(obj,allow_nan=False)+'\n')
record('environment.jsonl',{'python':sys.version,'browserVersion':subprocess.check_output([os.environ['CHROMIUM'],'--version'],text=True).strip(),'playwrightVersion':subprocess.check_output([sys.executable,'-m','playwright','--version'],text=True).strip(),'signatures':sigs,'replayHash':h(a.harness/'perf/replay.py'),'scenarioHash':h(a.harness/'perf/scenario.js'),'setupHash':h(a.harness/'tests/benchmark_selection.py'),'order':'AB, BA alternating, no automatic retries','pairs':a.pairs,'workload':'one fresh process and context per arm; DPR=1; all requests intercepted, no provider credentials or account login'})
for i in range(a.pairs):
 for j,k in enumerate((['baseline','candidate'] if i%2==0 else ['candidate','baseline'])):
  target=a.baseline if k=='baseline' else a.candidate
  if sig(target)!=sigs[k]: raise SystemExit('source changed: '+k)
  start=now();t=time.monotonic();exe=[sys.executable,str(a.harness/'perf/replay.py'),str(target),'1']
  try:
   r=subprocess.run(exe,capture_output=True,text=True,timeout=100,env={**os.environ,'DPR':'1','LOOPS':'1','RELOAD':'','SCREEN':''});rc=r.returncode;std=r.stdout;err=r.stderr
  except subprocess.TimeoutExpired as e:
   rc=124;std=e.stdout or '';err='timeout 100s '+str(e.stderr or '')
  meta={'block':i+1,'arm':k,'orderWithinBlock':j+1,'startedUTC':start,'finishedUTC':now(),'wallS':time.monotonic()-t,'exit':rc}
  try: row=json.loads(std);valid=rc==0 and 'cdp' in row and all(x['ok'] for x in row['jobs']);assert valid
  except Exception:
   record('trials.jsonl',{**meta,'valid':False,'stdout':str(std)[:1200],'stderr':err[-4000:]})
  else:
   record('trials.jsonl',{**meta,'valid':True,'page':row})
  print(i+1,k,rc,flush=True)
