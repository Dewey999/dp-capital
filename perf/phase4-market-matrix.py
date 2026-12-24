#!/usr/bin/env python3
"""Serial, balanced five-version + byte-identical Phase 3 A/A market replay.

Run only inside a disconnected user+network namespace; uses Phase 3 replay's synthetic SDK/providers.
No account, credentials or real provider use. Each arm uses a new browser process/context.
See the companion report script. Use --resume only with the same frozen protocol and environment.
"""
from pathlib import Path
from collections import Counter
import argparse, datetime, hashlib, json, math, os, platform, random, signal, subprocess, sys, time
import fcntl

ARMS=("main","p1","p2","p3","p4","p3copy")
SEED=202612244
# Exact release-fingerprint asset list, including outer calendar/worker references.
HEAD_FILES=("index.html","client-services.js","analysis-worker-refactor.js","v9-engine-refactor.js")
H=lambda data:hashlib.sha256(data).hexdigest()
sha=lambda f:H(f.read_bytes())
now=lambda:datetime.datetime.now(datetime.timezone.utc).isoformat()
def require(ok,msg):
    if not ok:raise ValueError(msg)
def number(x):return isinstance(x,(int,float)) and not isinstance(x,bool) and math.isfinite(x)
def strict_json(raw):
    def bad(x):raise ValueError("Nonfinite JSON: "+x)
    return json.loads(raw,parse_constant=bad)
def iso_no_network():
    require(os.environ.get('DP_DISCONNECTED_FIXTURE')=='1',"Missing explicit disconnected fixture guard")
    require(Path('/proc/net/dev').is_file() and {line.split(':',1)[0].strip() for line in Path('/proc/net/dev').read_text().splitlines()[2:] if ':' in line}=={'lo'},"External or unknown network interface")
    require(Path('/proc/net/route').is_file() and all(x.split()[0]=='lo' for x in Path('/proc/net/route').read_text().splitlines()[1:] if x.strip()),"External or unknown IPv4 route")
    require(not Path('/proc/net/dev_snmp6').is_dir() or set(os.listdir('/proc/net/dev_snmp6')) <= {'lo'},"External IPv6 interface")
def plan(blocks,seed):
    require(blocks in (6,12),"Choose 6 fixed blocks or two prespecified independent six-block campaigns (12)")
    result=[]
    rng=random.Random(seed)
    for _ in range(blocks//6):
        labels=list(ARMS);rng.shuffle(labels)
        # Six-treatment Williams design: same count in each position and every ordered adjacent pair.
        square=[[labels[(i+j)%6] for j in (0,1,5,2,4,3)] for i in range(6)]
        rng.shuffle(square)
        require(all(Counter(row[k] for row in square)==Counter(ARMS) for k in range(6)),"Internal error: position balance")
        require(Counter((a,b) for row in square for a,b in zip(row,row[1:]))==Counter((a,b) for a in ARMS for b in ARMS if a!=b),"Internal error: predecessor balance")
        result.extend(square)
    return result
def asset_signature(root):
    root=Path(root)
    files=sorted([*HEAD_FILES,*[str(p.relative_to(root)) for d in ('assets/js','assets/css') for p in (root/d).iterdir() if p.is_file() and p.suffix in ('.js','.mjs','.css')]])
    h=hashlib.sha256();s={}
    for name in files:
        data=(root/name).read_bytes()
        h.update(name.encode()+b'\0'+data+b'\0');s[name]=H(data)
    release=strict_json((root/'release.json').read_text())
    html=(root/'index.html').read_text()
    require(h.hexdigest()==release['fingerprint'],"Stale release fingerprint")
    version=release['version']
    require('<meta name="dp-build" content="'+version+'">' in html and 'id="dpUpdateCurrent">'+version+'</strong>' in html,"Mismatched release ID")
    s['release.json']=sha(root/'release.json')
    return {'version':version,'releaseFingerprint':release['fingerprint'],'files':s}
def refsigs(roots,repo):
    s={arm:asset_signature(roots[arm]) for arm in ARMS}
    assert s['p3']==s['p3copy']
    original=strict_json((repo/'docs/performance-review/phase3/results/market-four-arm/protocol.json').read_text())['sourceSHA256']
    for arm in ('main','p1','p2','p3'):
        require(all(s[arm]['files'].get(f)==v for f,v in original[arm].items()),"Historical reference differs from frozen Phase 3 measured runtime: "+arm)
    return s
def read_small(p):
    try:return Path(p).read_text().strip()
    except OSError:return None
def host():
    return {"system":platform.system(),"machine":platform.machine(),"kernel":platform.release(),"logicalAffinityCount":len(os.sched_getaffinity(0)),
            "cgroupCPU":read_small('/sys/fs/cgroup/cpu.max'),"cgroupMem":read_small('/sys/fs/cgroup/memory.max'),"python":platform.python_version()}
def pressure():
    return {k:read_small('/sys/fs/cgroup/'+v) for k,v in {'cpu':'cpu.stat','mem':'memory.current','cpuPressure':'cpu.pressure','memoryPressure':'memory.pressure'}.items()}
def append(path,row):
    with path.open('a',encoding='utf8') as f:
        f.write(json.dumps(row,allow_nan=False)+'\n');f.flush();os.fsync(f.fileno())
def records(p):
    return [strict_json(x) for x in p.read_text().splitlines() if x.strip()] if p.exists() else []
def validate_page(page,mode,loops):
    require(isinstance(page,dict) and page.get('visibility')=='visible',"Missing/hidden page")
    require(page.get('devicePixelRatio')==(1 if mode=='sequential' else 2),"Incorrect DPR")
    lengths={'cold':3,'repeat':6*loops,'hover':120*loops,'zoom':30*loops,'switchFrame':30*loops,'same':30*loops,'menu':20,'validation':3}
    batches=120*loops if mode=='sequential' else 234*loops+23
    lengths['ingest']=batches
    for k,n in lengths.items():
        x=page[k];require(isinstance(x,list) and len(x)==n and all(number(v) and v>=0 for v in x),"Wrong count or invalid measurement in "+k)
    require(isinstance(page['watch'],list) and 0<len(page['watch'])<=batches and all(number(v) and v>=0 for v in page['watch']),"Missing/invalid watch assignments")
    if mode=='concurrent':
        require(page['streamBatches']==batches and page['streamRecords']==batches*25 and isinstance(page.get('postGC'),dict),"Incomplete concurrent fixture")
    require(isinstance(page['jobs'],list) and all(j['ok'] is True and number(j['ms']) and j['ms']>=0 for j in page['jobs']),"Worker failed or missing")
    require(isinstance(page['summary'],str) and bool(page['summary']) and 'Calculating' not in page['summary'] and isinstance(page['cdp'],dict),"Missing history result or profiler counters")
    for k in ('marketCalls','quoteCalls','workers','gridWrites'):
        require(isinstance(page[k],int) and page[k]>=0,"Missing/nonfinite work count")
    for k in ('ready','heap'):
        require(number(page[k]) and page[k]>=0,"Invalid startup/heap result")
    require(isinstance(page['requests'],list),"Missing intercepted request count")
def run_child(exe,env,timeout):
    p=subprocess.Popen(exe,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True,encoding='utf8',errors='replace',env=env,start_new_session=True)
    timedout=False
    try:
        out,err=p.communicate(timeout=timeout)
    except subprocess.TimeoutExpired:
        timedout=True
        # Kill only this disposable benchmark process group, never other worker lanes.
        try:os.killpg(p.pid,signal.SIGKILL)
        except ProcessLookupError:pass
        out,err=p.communicate()
    except BaseException:
        try:os.killpg(p.pid,signal.SIGKILL)
        except ProcessLookupError:pass
        p.communicate();raise
    return (124 if timedout else p.returncode),out,err
def main():
    p=argparse.ArgumentParser(description=__doc__)
    for a in ARMS[:-1]:p.add_argument(a,type=Path)
    p.add_argument('out',type=Path);p.add_argument('--mode',choices=('sequential','concurrent'),default='sequential')
    p.add_argument('--loops',type=int,choices=(1,3),default=None,help='Explicit workload length; default 1 sequential, 3 concurrent');p.add_argument('--blocks',type=int,choices=(6,12),default=6);p.add_argument('--seed',type=int,default=SEED);p.add_argument('--resume',action='store_true')
    p.add_argument('--replay',type=Path,default=Path(__file__).with_name('phase3-market-replay.py'))
    a=p.parse_args()
    iso_no_network();roots={arm:getattr(a,arm).resolve() for arm in ARMS[:-1]};roots['p3copy']=roots['p3']
    lab=a.replay.resolve().parent;repo=lab.parent;mode=a.mode;loops=a.loops if a.loops is not None else (1 if mode=='sequential' else 3)
    require(mode!='sequential' or loops==1,'Sequential replay uses one loop')
    fixture_files=[a.replay.resolve(),repo/'tests/benchmark_selection.py',lab/('scenario.js' if mode=='sequential' else 'phase3-concurrent-scenario.js')]
    fixture={str(f.relative_to(repo)):sha(f) for f in fixture_files}
    chrom=Path(os.environ['CHROMIUM']).resolve()
    protocol={'schema':1,'orders':plan(a.blocks,a.seed),'seed':a.seed,'mode':mode,'loops':loops,'DPR':1 if mode=='sequential' else 2,'sourceSHA256':refsigs(roots,repo),
              'fixtureSHA256':fixture,'runnerSHA256':sha(Path(__file__)),'host':host(),'browser':subprocess.check_output([str(chrom),'--version'],text=True).strip(),
              'browserBinarySHA256':sha(chrom),'playwright':subprocess.check_output([sys.executable,'-m','playwright','--version'],text=True).strip(),
              'isolation':'lo-only namespace, no real account/provider; Phase 3 offline mock replay; fresh process/context per arm',
              'sampling':'One balanced six-block campaign or two prespecified six-block campaigns, randomized label+row order. p3copy executes identical Phase 3 files in a separate browser process. No relabeling, retries or exclusion based on latency.'}
    out=a.out.resolve()
    if a.resume:require(out.is_dir(),"Resume requires existing output directory")
    else:out.mkdir(parents=True,exist_ok=False)
    with (out/'running.lock').open('a') as lock:
        fcntl.flock(lock.fileno(),fcntl.LOCK_EX|fcntl.LOCK_NB)
        path=out/'protocol.json'
        if a.resume:require(strict_json(path.read_text())==protocol,"Resume refused: protocol/host/fixture/runtime changed")
        else:path.write_text(json.dumps(protocol,indent=2,allow_nan=False)+'\n')
        planrows=[{'block':i+1,'campaign':i//6+1,'position':j+1,'arm':arm} for i,order in enumerate(protocol['orders']) for j,arm in enumerate(order)]
        journal=out/'attempts.jsonl';results=out/'trials.jsonl'
        old=records(results);starts=records(journal)
        require(len(old)<=len(starts)<=len(planrows) and len(starts)-len(old)<=1,"Interrupted/inconsistent attempt ledger")
        def matches(ledger):
            return all(all(row.get(k)==v for k,v in planned.items()) for row,planned in zip(ledger,planrows))
        require(matches(old) and matches(starts),"Attempt ledger is not a prefix of frozen order")
        if len(starts)>len(old):
            # No completed result: mark the interrupted attempt, never retry it as a replacement.
            append(results,{**starts[-1],'finishedUTC':now(),'exit':None,'valid':False,'error':'previous attempt interrupted before terminal record; retained as failed'})
        for meta in planrows[len(starts):]:
            iso_no_network();arm=meta['arm']
            require(asset_signature(roots[arm])==protocol['sourceSHA256'][arm],"Runtime drift: "+arm)
            require(all(sha(f)==fixture[str(f.relative_to(repo))] for f in fixture_files),"Fixture drift")
            row={**meta,'startedUTC':now(),'hostBefore':pressure()};append(journal,row)
            t=time.monotonic();env={**os.environ,'DPR':str(protocol['DPR']),'LOOPS':str(loops),'STRESS':'1' if mode=='concurrent' else ''}
            rc,stdout,stderr=run_child([sys.executable,str(a.replay.resolve()),str(roots[arm])],env,240 if mode=='concurrent' else 120)
            row.update(finishedUTC=now(),wallS=time.monotonic()-t,exit=rc,hostAfter=pressure())
            if stderr:row['stderr']=stderr
            try:
                require(rc==0,"Nonzero/timeout child")
                page=strict_json(stdout);validate_page(page,mode,loops)
                require(asset_signature(roots[arm])==protocol['sourceSHA256'][arm],"Runtime changed during attempt")
                require(all(sha(f)==fixture[str(f.relative_to(repo))] for f in fixture_files),"Fixture changed during attempt")
                row.update(valid=True,page=page)
            except Exception as exc:row.update(valid=False,stdout=stdout,error=str(exc))
            append(results,row)
            print(meta['block'],arm,rc,row['valid'],flush=True)
if __name__=='__main__':main()

