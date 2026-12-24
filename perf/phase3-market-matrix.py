"""Four-arm serial matched market replay. Run only in the same disconnected namespace.
Usage: python perf/phase3-market-matrix.py MAIN P1 P2 P3 OUT [--stress]
Retains every attempted page with its exit/status and raw events.
"""
from pathlib import Path
import argparse, datetime, hashlib, json, os, subprocess, sys, time
p=argparse.ArgumentParser();p.add_argument('main',type=Path);p.add_argument('p1',type=Path);p.add_argument('p2',type=Path);p.add_argument('p3',type=Path);p.add_argument('out',type=Path);p.add_argument('--stress',action='store_true');a=p.parse_args();a.out.mkdir(parents=True,exist_ok=False)
assert os.environ.get('DP_DISCONNECTED_FIXTURE')=='1'
lab=Path(__file__).resolve().parent;roots={k:getattr(a,k).resolve() for k in ['main','p1','p2','p3']}
h=lambda f: hashlib.sha256(f.read_bytes()).hexdigest();files=['index.html','assets/js/journal.js','assets/js/market-intelligence.js','assets/js/price-chart.js','assets/js/exchange-calendar.js','release.json','v9-engine-refactor.js','analysis-worker-refactor.js']
sig=lambda r:{f:h(r/f) for f in files}; signatures={k:sig(r) for k,r in roots.items()}
# Balanced Williams square; each arm appears once in each position. Separate stress (DPR2, 3 loops) is unpaired timing characterization.
orders=[['main','p1','p3','p2'],['p1','p2','main','p3'],['p2','p3','p1','main'],['p3','main','p2','p1']] if not a.stress else [['main','p1','p2','p3']]
now=lambda:datetime.datetime.now(datetime.timezone.utc).isoformat()
protocol={'orders':orders,'sourceSHA256':signatures,'fixtureSHA256':h(lab.parent/'tests/benchmark_selection.py'),'scenarioSHA256':h(lab/('phase3-concurrent-scenario.js' if a.stress else 'scenario.js')),'harnessSHA256':h(lab/'phase3-market-replay.py'),'browser':subprocess.check_output([os.environ['CHROMIUM'],'--version'],text=True).strip(),'playwright':subprocess.check_output([sys.executable,'-m','playwright','--version'],text=True).strip(),'stress':a.stress,'DPR':2 if a.stress else 1,'loops':3 if a.stress else 1,'network':'namespace has no route; offline synthetic identity/provider; no live or authenticated traffic'}
(a.out/'protocol.json').write_text(json.dumps(protocol,indent=2)+'\n')
for block,order in enumerate(orders,1):
 for pos,arm in enumerate(order,1):
  assert sig(roots[arm])==signatures[arm],f'Runtime drift {arm}'
  start=now();t=time.monotonic();env={**os.environ,'DPR':str(protocol['DPR']),'LOOPS':str(protocol['loops']),'STRESS':'1' if a.stress else ''}
  try:r=subprocess.run([sys.executable,str(lab/'phase3-market-replay.py'),str(roots[arm])],capture_output=True,text=True,timeout=240 if a.stress else 120,env=env);exit=r.returncode;out=r.stdout;err=r.stderr
  except subprocess.TimeoutExpired as exc:exit=124;out=str(exc.stdout or '');err='timeout '+str(exc.stderr or '')
  row={'block':block,'position':pos,'arm':arm,'startedUTC':start,'endedUTC':now(),'wallS':time.monotonic()-t,'exit':exit}
  try:page=json.loads(out);assert exit==0 and 'cdp' in page and all(j['ok'] for j in page['jobs']);row.update(valid=True,page=page)
  except Exception:row.update(valid=False,stdout=out[-4000:],stderr=err[-6000:])
  with (a.out/'trials.jsonl').open('a') as f:f.write(json.dumps(row,allow_nan=False)+'\n')
  print(block,arm,exit,row['valid'],flush=True)
