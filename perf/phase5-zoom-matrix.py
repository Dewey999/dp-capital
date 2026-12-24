"""Bounded matched qualification of unresolved zoom tail. No live providers.
Six randomized balanced blocks P3A identically sourced P3B and frozen P4."""
from pathlib import Path
import argparse,datetime,hashlib,importlib.util,itertools,json,os,random,subprocess,sys,time
lab=Path(__file__).resolve().parent
spec=importlib.util.spec_from_file_location('phase4_market_shared',lab/'phase4-market-matrix.py')
shared=importlib.util.module_from_spec(spec);spec.loader.exec_module(shared)
p=argparse.ArgumentParser();p.add_argument('p3',type=Path);p.add_argument('p4',type=Path);p.add_argument('out',type=Path)
p.add_argument('--frames',type=int,default=60);p.add_argument('--blocks',type=int,choices=[6],default=6);a=p.parse_args()
shared.iso_no_network();assert a.frames>=20 and a.frames%2==0
roots={'p3a':a.p3.resolve(),'p3b':a.p3.resolve(),'p4':a.p4.resolve()}
signatures={k:shared.asset_signature(r) for k,r in roots.items()};assert signatures['p3a']==signatures['p3b']
prev=shared.strict_json((lab.parent/'docs/performance-review/phase4/results/market-final-concurrent/protocol.json').read_text())['sourceSHA256']
assert signatures['p3a']==prev['p3'] and signatures['p4']==prev['p4'],'not exact previous qualified assets'
seed=202612255;rng=random.Random(seed);orders=list(itertools.permutations(roots));rng.shuffle(orders)
files=[lab/'phase5-zoom-focus.js',lab/'phase5-zoom-replay.py',lab.parent/'tests/benchmark_selection.py',Path(__file__).resolve(),lab/'phase4-market-matrix.py']
fixture={str(f.relative_to(lab.parent)):shared.sha(f) for f in files}
a.out.mkdir(parents=True,exist_ok=False)
chrom=Path(os.environ['CHROMIUM']).resolve()
protocol={'seed':seed,'orders':orders,'framesPerMode':a.frames,'modeAlternation':'traffic-first on even blocks','sourceSHA256':signatures,
 'fixtureSHA256':fixture,'browserBinarySHA256':shared.sha(chrom),'browser':subprocess.check_output([str(chrom),'--version'],text=True).strip(),
 'playwright':subprocess.check_output([sys.executable,'-m','playwright','--version'],text=True).strip(),'host':shared.host(),'DPR':2,
 'network':'lo-only disconnected namespace, no actual login, SDK and providers mocked. Fresh context/process per page.',
 'sampling':'All six permutations of three labels; exact P3 duplicate label same source. Every attempt retained. No duration-based exclusions.'}
(a.out/'protocol.json').write_text(json.dumps(protocol,indent=2)+'\n')
for block,order in enumerate(orders,1):
 for pos,arm in enumerate(order,1):
  assert shared.asset_signature(roots[arm])==signatures[arm] and all(shared.sha(f)==fixture[str(f.relative_to(lab.parent))] for f in files)
  env={**os.environ,'FOCUS_FRAMES':str(a.frames),'FOCUS_TRAFFIC_FIRST':'1' if block%2==0 else '0'}
  env.pop('FOCUS_PROFILE',None)
  row={'block':block,'position':pos,'arm':arm,'startedUTC':shared.now(),'hostBefore':shared.pressure()}
  shared.append(a.out/'attempts.jsonl',row);t=time.monotonic()
  code,stdout,stderr=shared.run_child([sys.executable,str(lab/'phase5-zoom-replay.py'),str(roots[arm])],env,150)
  row.update(endedUTC=shared.now(),hostAfter=shared.pressure(),wallS=time.monotonic()-t,exit=code)
  if stderr:row['stderr']=stderr
  try:
   assert code==0
   page=shared.strict_json(stdout);assert page['init']['selected']=='TEST' and page['init']['rowCount']==210 and len(page['init']['admittedBars'])==210
   assert len(page['groups'])==2 and {g['mode'] for g in page['groups']}=={'quiet','traffic'}
   for g in page['groups']:
    assert g['streamsValid'] and g['selected']=='TEST' and len(g['frames'])==len(g['draws'])==a.frames
    assert all(shared.number(x['elapsed']) and x['elapsed']>=0 for x in g['frames'])
    assert all(shared.number(d['start']) and shared.number(d['end']) and d['end']>=d['start'] for d in g['draws'])
    assert len(g['quoteValues'])==25 and (len(g['batchTimes'])==a.frames if g['mode']=='traffic' else not g['batchTimes'])
   row.update(valid=True,page=page)
  except Exception as e:row.update(valid=False,stdout=stdout,error=str(e))
  shared.append(a.out/'trials.jsonl',row);print(block,arm,code,row['valid'],flush=True)
