#!/usr/bin/env python3
"""Read-only re-lock composition audit; use a fully populated immutable Git checkout.
Usage: python3 -B audit_corrected_runtime.py /path/to/terminal-phase4-final2 /path/to/reviewed/portfolio-identity-correction.patch
No lazy fetching, credential access, provider call, browser, or holdout content read.
"""
from pathlib import Path
import json,hashlib,sys,subprocess
from audit_locked_runtime import git,blob,object_id,apply_one_file,H,require
PRE='34a8115887ee23f4e61b11b32494658e27359a64'
LOCAL='c67ec2482f5706aff3fa8b27672b555b71e9fc62'
PUBLIC='41f810a92c0994fb820035e1497206e066b90542'
TREE='d860647a484810578775a331517e483fa15da0da'
PROD='cfd94a894113f879f390e5ab47fd94e3e2fc0492'
PHASE3='9e1e30430e9832a326c74c6ed5cbf5dec9fa9325'
VERSION='20261224.143550.415'
FP='421c91c7a0910d8a9e479fd2b9e401b88c843f46e9782dcad1cc222da9852f21'
PATCH='a6daa37d4f943f2d0d9f4d756fa3cd33a63d3a0350498d69d5c6e69d19d644e9'
RUNTIME={'assets/js/journal.js','assets/js/market-intelligence.js','index.html','release.json'}

def audit(repo,patchpath):
    require(object_id(repo,'HEAD')==object_id(repo,LOCAL)==TREE,'Immutable corrected tree mismatch')
    try: remote=object_id(repo,PUBLIC)
    except subprocess.CalledProcessError: remote=None
    require(remote is None or remote==TREE,'Imported public tree mismatch')
    if remote is not None:
        require(not git(repo,'diff','--name-only',PUBLIC,LOCAL),'Local/public full trees differ')
    changes=git(repo,'diff','--name-only',PRE,LOCAL).decode().splitlines()
    runtime={f for f in changes if not f.startswith(('docs/performance-review/','perf/','tests/unit/'))}
    require(runtime==RUNTIME,'Unexpected runtime delta beyond correction')
    res={'preliminaryPublic':PRE,'correctedLocal':LOCAL,'correctedPublic':PUBLIC,'exactTree':TREE,
         'publicObjectVerifiedLocally':remote==TREE,'changedRuntimePaths':sorted(runtime),'reviewOfflineTestPaths':len(changes)-len(runtime)}
    patch=patchpath.read_bytes();require(H(patch)==PATCH,'Reviewed correction patch bytes differ')
    res['reviewedPortfolioPatchSHA256']=PATCH
    for f in sorted(RUNTIME - {'index.html','release.json'}):
        require(apply_one_file(blob(repo,PRE,f),patch,f)==blob(repo,LOCAL,f),'Additional edits beyond reviewed patch '+f)
    res['exactReviewedPortfolioComposition']=True
    html=blob(repo,PRE,'index.html')
    for a,b in [(b'20261224.142531.419',VERSION.encode()),
                (b'google-login-1-fundamental-20-terminal4',b'google-login-1-fundamental-20-terminal5'),
                (b'claude-reference-2-market-calendar-1-fundamental-20-release3-terminal-5',b'claude-reference-2-market-calendar-1-fundamental-20-release3-terminal-6')]:
        require(html.count(a)==2,'Preload/load or version count mismatch');html=html.replace(a,b)
    require(html==blob(repo,LOCAL,'index.html'),'HTML changed beyond version/URL keys')
    res['HTMLExactVersionAndTwoUpdatedCacheKeys']=True
    previous=json.loads(blob(repo,PRE,'release.json'));release=json.loads(blob(repo,LOCAL,'release.json'))
    expected={**previous,'version':VERSION,'fingerprint':FP,'notes':previous['notes']+['Synchronize portfolio identity before new market history is loaded.']}
    require(release==expected,'Unexpected manifest metadata change')
    assets=sorted(['index.html','client-services.js','analysis-worker-refactor.js','v9-engine-refactor.js']+[p.relative_to(repo).as_posix() for d in ('assets/css','assets/js') for p in (repo/d).iterdir() if p.is_file() and p.suffix in ('.js','.mjs','.css')])
    h=hashlib.sha256()
    for f in assets:
        raw=blob(repo,LOCAL,f);require(raw==(repo/f).read_bytes(),'Runtime working tree differs '+f);h.update(f.encode()+b'\0'+raw+b'\0')
    require(h.hexdigest()==FP,'Independent release fingerprint mismatch')
    res['release']={'version':VERSION,'fingerprint':FP,'assetCount':len(assets),'allAssetsMatchGit':True}
    preserved={}
    for f in ('engine-src','v9-engine-refactor.js','assets/sec/history','assets/js/account-and-watchlist.js','assets/js/software-update.js','assets/css','client-services.js'):
        ids=[object_id(repo,ref,f) for ref in (PROD,PHASE3,PRE,LOCAL)]
        require(len(set(ids))==1,'Production-protected source changed: '+f);preserved[f]=ids[0]
    for f in ('assets/sec','analysis-worker-refactor.js','assets/js/exchange-calendar.js','assets/js/price-chart.js'):
        ids=[object_id(repo,ref,f) for ref in (PRE,LOCAL)]
        require(ids[0]==ids[1],'Previously qualified runtime changed: '+f);preserved[f]=ids[0]
    res['preservedGitObjects']=preserved
    j1=blob(repo,PRE,'assets/js/journal.js');j2=blob(repo,LOCAL,'assets/js/journal.js')
    a=b'function switchAccount() {';b=b'async function addAccount() {'
    require(j1[:j1.index(a)]==j2[:j2.index(a)] and j1[j1.index(b):]==j2[j2.index(b):], 'Journal changes outside reviewed selector')
    m1=blob(repo,PRE,'assets/js/market-intelligence.js');m2=blob(repo,LOCAL,'assets/js/market-intelligence.js');a=b"$('dpAlpacaTest').onclick="
    require(m1[m1.index(a):]==m2[m2.index(a):], 'Downstream FI/SEC/AR/Calendar/Settings source drift')
    res['unchangedMarketSuffixSHA256']=H(m2[m2.index(a):])
    res['journalExactOutsideSelector']=True
    t='tests/unit/test-selected-history-latency.js';before=blob(repo,PRE,t);after=blob(repo,LOCAL,t)
    require(before.count(b'let marketBusy=false,researchUid=')==1 and before.replace(b'let marketBusy=false,researchUid=',b'let authorized=true,marketBusy=false,researchUid=')==after,'Selected-history test changed beyond fixture auth declaration')
    res['selectedHistoryTestOnlyAddsMissingSyntheticAuthFlag']=True
    res['scope']='Exact static equivalence and approved portfolio patch composition; no actual runtime timing or live provider certification. Earlier independently reviewed provider and UI patch compositions transfer unchanged.'
    return res
if __name__=='__main__':
    print(json.dumps(audit(Path(sys.argv[1]).resolve(),Path(sys.argv[2]).resolve()),indent=2))
