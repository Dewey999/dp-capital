#!/usr/bin/env python3
"""Fixed paired prefix replay: production, P3, P4 and same-byte P4copy.
Eight blocks = two independent four-treatment Williams designs. Preserve every
attempt, no retry/exclusion by latency; resumable only at unchanged protocol.
"""
from pathlib import Path
from collections import Counter
import argparse,fcntl,json,os,random,runpy,subprocess,sys,time
M=runpy.run_path(str(Path(__file__).with_name('phase4-market-matrix.py')),run_name='phase4_helpers')
require=M['require']; iso_no_network=M['iso_no_network']; sha=M['sha']; asset_signature=M['asset_signature']; strict_json=M['strict_json']; now=M['now']; pressure=M['pressure']; host=M['host']; run_child=M['run_child']; number=M['number']; append=M['append']; records=M['records']
ARMS=('main','p3','p4','p4copy');SEED=2026122451

def plan(blocks,seed):
    require(blocks in (4,8),"Use one pilot-sized four-block campaign or the prespecified 8-block primary")
    result=[];rng=random.Random(seed)
    for _ in range(blocks//4):
        labels=list(ARMS);rng.shuffle(labels)
        square=[[labels[(i+j)%4] for j in (0,1,3,2)] for i in range(4)];rng.shuffle(square)
        require(all(Counter(row[k] for row in square)==Counter(ARMS) for k in range(4)),"Position imbalance")
        require(Counter((a,b) for row in square for a,b in zip(row,row[1:]))==Counter((a,b) for a in ARMS for b in ARMS if a!=b),"Predecessor imbalance")
        result.extend(square)
    return result

def validate(page):
    require(page.get('visibility')=='visible' and page.get('devicePixelRatio')==2,"Incorrect visibility or DPR")
    require(len(page['cold'])==3 and all(number(x) and x>=0 for x in page['cold']),"Missing or invalid cold timing")
    require(page['repeat']==[] and page['streamBatches']==page['streamRecords']==0,"Traffic was not excluded")
    require(page['marketCalls']==page['quoteCalls']==3,"Selected call-count drift")
    require(all(number(page['startup'].get(k)) for k in ('dashboardReady','alpaca','finn','claude','vault-status','market','fixtureCompletionObserved')),"Startup milestone missing")
    require(all(j['ok'] and number(j['ms']) and j['ms']>=0 for j in page['jobs']),"Worker failure")
    require(Counter(page['requests'])['vault-status']==1 and Counter(page['requests'])['market']==1 and Counter(page['requests'])['claude-connect']==1,"Unexpected prerequisite requests")
    require('advanced-research' not in page['requests'],"Unexpected paid route")
    require(isinstance(page['cdp'],dict) and isinstance(page['startupCDP'],dict),"Missing CDP diagnostics")

def main():
    p=argparse.ArgumentParser(description=__doc__)
    for arm in ARMS[:-1]:p.add_argument(arm,type=Path)
    p.add_argument('out',type=Path);p.add_argument('--blocks',type=int,choices=(4,8),default=8);p.add_argument('--seed',type=int,default=SEED);p.add_argument('--resume',action='store_true');a=p.parse_args()
    iso_no_network();roots={k:getattr(a,k).resolve() for k in ARMS[:-1]};roots['p4copy']=roots['p4']
    repo=Path(__file__).resolve().parents[1];replay=repo/'perf/phase5-startup-prefix.py'
    prior=strict_json((repo/'docs/performance-review/phase4/results/market-final-concurrent/protocol.json').read_text())
    sigs={k:asset_signature(root) for k,root in roots.items()};require(sigs['p4']==sigs['p4copy'],"A/A bytes differ")
    for k in ARMS[:-1]:require(sigs[k]==prior['sourceSHA256'][k],"Revision differs from exact Phase 4 concurrent comparator: "+k)
    fixture={f:sha(repo/f) for f in ['perf/phase3-market-replay.py','perf/phase3-concurrent-scenario.js','tests/benchmark_selection.py','perf/phase5-startup-prefix.py','perf/phase4-market-matrix.py']}
    require(all(fixture[k]==v for k,v in prior['fixtureSHA256'].items()),"Original measured fixture source changed")
    chrome=Path(os.environ['CHROMIUM']).resolve();ref={k:subprocess.check_output(['git','-C',str(v),'rev-parse','HEAD'],text=True).strip() for k,v in roots.items()}
    # Require the original runtime checkpoint, not later documentation-only refs.
    expected={'main':'cfd94a894113f879f390e5ab47fd94e3e2fc0492','p3':'9e1e30430e9832a326c74c6ed5cbf5dec9fa9325','p4':'41f810a92c0994fb820035e1497206e066b90542','p4copy':'41f810a92c0994fb820035e1497206e066b90542'}
    require(ref==expected,"Control refs differ: "+str(ref))
    protocol={'schema':1,'orders':plan(a.blocks,a.seed),'seed':a.seed,'mode':'phase4-concurrent-prefix','loops':1,'DPR':2,'refs':ref,'sourceSHA256':sigs,'fixtureSHA256':fixture,'runnerSHA256':sha(Path(__file__)),'host':host(),'browser':subprocess.check_output([str(chrome),'--version'],text=True).strip(),'browserBinarySHA256':sha(chrome),'playwright':subprocess.check_output([sys.executable,'-m','playwright','--version'],text=True).strip(),'isolation':'loopback-only user+network namespace; original mock SDK/providers; fresh process/context per arm','sampling':'Eight fixed blocks (two independent balanced four-treatment campaigns), P4copy identical source in fresh browser; no replacement attempts.'}
    out=a.out.resolve()
    if a.resume:require(out.is_dir(),"Resume requires output directory")
    else:out.mkdir(parents=True,exist_ok=False)
    with (out/'running.lock').open('a') as lock:
        fcntl.flock(lock.fileno(),fcntl.LOCK_EX|fcntl.LOCK_NB);path=out/'protocol.json'
        if a.resume:require(strict_json(path.read_text())==protocol,"Resume refused: frozen protocol changed")
        else:path.write_text(json.dumps(protocol,indent=2,allow_nan=False)+'\n')
        planrows=[{'block':i+1,'campaign':i//4+1,'position':j+1,'arm':arm} for i,order in enumerate(protocol['orders']) for j,arm in enumerate(order)]
        journal=out/'attempts.jsonl';results=out/'trials.jsonl';old=records(results);starts=records(journal)
        require(len(old)<=len(starts)<=len(planrows) and len(starts)-len(old)<=1,"Inconsistent attempt ledger")
        def matches(ledger):return all(all(row.get(k)==v for k,v in planned.items()) for row,planned in zip(ledger,planrows))
        require(matches(old) and matches(starts),"Ledger does not match frozen order")
        if len(starts)>len(old):append(results,{**starts[-1],'finishedUTC':now(),'exit':None,'valid':False,'error':'interrupted prior attempt preserved as failed'})
        for meta in planrows[len(starts):]:
            iso_no_network();arm=meta['arm'];require(asset_signature(roots[arm])==protocol['sourceSHA256'][arm],"Runtime drift")
            require(all(sha(repo/f)==v for f,v in fixture.items()),"Fixture drift")
            row={**meta,'startedUTC':now(),'hostBefore':pressure()};append(journal,row)
            t=time.monotonic();env={**os.environ,'DPR':'2','LOOPS':'1','STRESS':'1'}
            rc,stdout,stderr=run_child([sys.executable,str(replay),str(roots[arm])],env,90)
            row.update(finishedUTC=now(),wallS=time.monotonic()-t,exit=rc,hostAfter=pressure())
            if stderr:row['stderr']=stderr
            try:
                require(rc==0,"Nonzero/timeout child");page=strict_json(stdout);validate(page)
                require(asset_signature(roots[arm])==protocol['sourceSHA256'][arm],"Runtime changed during attempt")
                require(all(sha(repo/f)==v for f,v in fixture.items()),"Fixture changed during attempt")
                row.update(valid=True,page=page)
            except Exception as exc:row.update(valid=False,stdout=stdout,error=str(exc))
            append(results,row);print(meta['block'],meta['position'],arm,rc,row['valid'],flush=True)
if __name__=='__main__':main()
