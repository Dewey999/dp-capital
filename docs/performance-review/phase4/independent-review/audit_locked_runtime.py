#!/usr/bin/env python3
"""Verify the locked Phase 4 runtime and public imported Git checkpoint without network/provider/account input.
Usage: python3 -B audit_locked_runtime.py /path/to/terminal-phase4-final
Refuses lazy Git fetch. Read only public tracked runtime/source objects and approved patch text.
"""
from pathlib import Path
import hashlib, json, os, re, subprocess, sys
P3="9e1e30430e9832a326c74c6ed5cbf5dec9fa9325"
PROD="cfd94a894113f879f390e5ab47fd94e3e2fc0492"
PUBLIC="34a8115887ee23f4e61b11b32494658e27359a64"
TREE="bf3386049c42376685a99df43b51e8c98b1093ed"
VERSION="20261224.142531.419"
FINGERPRINT="2cd9c8cc067fe631021b1b3681b69b825c3ae9c9bd4740031bdc4b068a9b7a36"
RUNTIME={"assets/js/journal.js","assets/js/market-intelligence.js","assets/js/price-chart.js","index.html","release.json"}
H=lambda b:hashlib.sha256(b).hexdigest()
def require(x,s):
    if not x:raise ValueError(s)
def git(repo,*args):
    env={**os.environ,"GIT_NO_LAZY_FETCH":"1","GIT_TERMINAL_PROMPT":"0"}
    return subprocess.check_output(['git','-c','protocol.allow=never','-C',str(repo),*args],env=env)
def blob(repo,ref,p):return git(repo,'show',ref+':'+p)
def object_id(repo,ref,p=''):return git(repo,'rev-parse',ref+(':'+p if p else '^{tree}')).decode().strip()
def replace_once(src,a,b):
    require(src.count(a)==1,"Unexpected replacement count")
    return src.replace(a,b)
def apply_one_file(base,patch,target):
    # Compose source-specific reviewed unified hunks by unique exact context,
    # independent of line-number shifts from other disjoint accepted patches.
    lines=patch.decode().splitlines(keepends=True);parts=[]
    current=None;hunk=None
    for line in lines:
        if line.startswith('diff --git '):
            current=line.strip().split(' ')[-1].removeprefix('b/');hunk=None
        elif current==target:
            if line.startswith('@@ '):
                hunk=[];parts.append(hunk)
            elif hunk is not None and line[0] in ' +-':hunk.append(line)
    if not parts:return base
    for h in parts:
        old=''.join(x[1:] for x in h if x[0]!='+').encode()
        new=''.join(x[1:] for x in h if x[0]!='-').encode()
        base=replace_once(base,old,new)
    return base
def audit(repo):
    require(object_id(repo,PUBLIC)==TREE,"Imported public Git tree mismatch")
    require(object_id(repo,'HEAD')==TREE,"Checkout is not the locked runtime tree")
    changes=git(repo,'diff','--name-only',P3,'HEAD').decode().splitlines()
    runtime={p for p in changes if not p.startswith(('docs/performance-review/','perf/','tests/unit/'))}
    require(runtime==RUNTIME,"Unexpected changed runtime paths")
    result={'publicCommit':PUBLIC,'exactTree':TREE,'runtimeChangedPaths':sorted(runtime),'reviewOrOfflineTestPaths':len(changes)-len(runtime)}
    preserved=["engine-src","v9-engine-refactor.js","assets/sec/history","assets/js/software-update.js","assets/js/account-and-watchlist.js","assets/css","client-services.js"]
    sig={}
    for f in preserved:
        ids=[object_id(repo,ref,f) for ref in (PROD,P3,'HEAD')]
        require(len(set(ids))==1,'Protected source drift: '+f);sig[f]=ids[0]
    for f in ('assets/sec','analysis-worker-refactor.js','assets/js/exchange-calendar.js'):
        ids=[object_id(repo,ref,f) for ref in (P3,'HEAD')]
        require(ids[0]==ids[1],'Frozen Phase 3 source drift: '+f);sig[f]=ids[0]
    result['preservedGitObjects']=sig
    sourcepaths={"journal":"assets/js/journal.js","market":"assets/js/market-intelligence.js","chart":"assets/js/price-chart.js"}
    pd="docs/performance-review/phase4/provider-scope/"
    p1=blob(repo,'HEAD',pd+'provider-scope-v3.patch');p2=blob(repo,'HEAD',pd+'alpaca-explicit-429-only.patch')
    require(H(p1)=="e0a81cae884e11e81fef535876474ff9f516c5b5ce70fedcd3b910438cc701d2","Reviewed provider-v3 bytes differ")
    result['reviewedProviderPatchSHA256']={'scopeV3':H(p1),'explicit429':H(p2)}
    for name in ('journal','market'):
        f=sourcepaths[name];old=blob(repo,P3,f);new=blob(repo,'HEAD',f)
        expected=apply_one_file(apply_one_file(old,p1,f),p2,f)
        require(new==expected,'Runtime contains edits beyond independently reviewed provider patches: '+f)
        result[name+'ExactPatchComposition']=True
    market3=blob(repo,P3,sourcepaths['market']);market4=blob(repo,'HEAD',sourcepaths['market']);anchor=b"$('dpAlpacaTest').onclick="
    s3=market3[market3.index(anchor):];s4=market4[market4.index(anchor):]
    require(s3==s4,"FI, research, settings, calendar or downstream runtime changed")
    result['unchangedMarketSuffixSHA256']=H(s3)
    j3=blob(repo,P3,sourcepaths['journal']);j4=blob(repo,'HEAD',sourcepaths['journal'])
    j0=b"let dpTokenFlight=null;";jend=b"function dpKeysChanged()"
    j33=j3[:j3.index(j0)];j44=j4[:j4.index(j0)];j333=j3[j3.index(jend):];j444=j4[j4.index(jend):]
    require(j33==j44 and j333==j444,"Account/Auth/Journal source drift")
    result['unchangedJournalBoundarySHA256']=[H(j33),H(j333)]
    chart=blob(repo,P3,sourcepaths['chart'])
    replacements=[
      (b"if(period!=='1W'||!visible()||!s.canLoad||!s.loadWeek||weekFlight)return;",
       b"if(period!=='1W'||!s.canLoad||!s.loadWeek||weekFlight||!visible())return;"),
      (b"function load(){loadWeek();if(!visible()||!s.canLoad||flight)return;",
       b"function load(){loadWeek();if(!s.canLoad||flight||!visible())return;"),
      (b"host.querySelectorAll('[data-pc-period]').forEach(b=>b.onclick=()=>{period=b.dataset.pcPeriod;host.querySelectorAll('[data-pc-period]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));resetView();load();});",
       b"host.querySelectorAll('[data-pc-period]').forEach(b=>b.onclick=()=>{\n period=b.dataset.pcPeriod;\n host.querySelectorAll('[data-pc-period]').forEach(x=>{const pressed=String(x===b);if(x.getAttribute('aria-pressed')!==pressed)x.setAttribute('aria-pressed',pressed);});\n resetView();load();\n});")]
    for a,b in replacements:chart=replace_once(chart,a,b)
    require(chart==blob(repo,'HEAD',sourcepaths['chart']),"Chart contains edits beyond reviewed exact guards")
    result['chartExactThreeGuardComposition']=True
    html=blob(repo,P3,'index.html')
    for a,b in [(b'20261224.131941.819',VERSION.encode()),(b'google-login-1-fundamental-20-terminal2',b'google-login-1-fundamental-20-terminal4'),
                (b'claude-reference-2-market-calendar-1-fundamental-20-release3-terminal-4',b'claude-reference-2-market-calendar-1-fundamental-20-release3-terminal-5'),
                (b'price-chart.js?v=25',b'price-chart.js?v=26')]:
        require(html.count(a)==2,"Unexpected HTML token count");html=html.replace(a,b)
    require(html==blob(repo,'HEAD','index.html'),"HTML changed beyond release/version tokens")
    result['HTMLExactVersionOnly']=True
    release=json.loads(blob(repo,'HEAD','release.json'))
    require(release['fingerprint']==FINGERPRINT and release['version']==VERSION,"Locked manifest version/fingerprint drift")
    files=sorted(['index.html','client-services.js','analysis-worker-refactor.js','v9-engine-refactor.js']+[p.relative_to(repo).as_posix() for d in ('assets/css','assets/js') for p in (repo/d).iterdir() if p.is_file() and p.suffix in ('.js','.mjs','.css')])
    h=hashlib.sha256()
    for name in files:
        raw=blob(repo,'HEAD',name);require(raw==(repo/name).read_bytes(),"Worktree runtime differs from frozen Git object")
        h.update(name.encode()+b'\0'+raw+b'\0')
    require(h.hexdigest()==FINGERPRINT,"Independent fingerprint recomputation mismatch")
    result['manifest']={'version':VERSION,'fingerprint':FINGERPRINT,'hashedAssets':len(files),'exactWorkingTree':True}
    result['scope']="Read-only static equivalence and reviewed source compositions; no login, provider, paid call, backend change, actual display timing or holdout access. Does not substitute for integrated browser or native/live release gates."
    return result
if __name__=='__main__':print(json.dumps(audit(Path(sys.argv[1]).resolve()),indent=2,allow_nan=False))

