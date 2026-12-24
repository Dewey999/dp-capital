#!/usr/bin/env python3
"""Independent verification of frozen Phase 2 archival comparisons; no browser, network or production input."""
import argparse, collections, hashlib, json, math, os, random, statistics, subprocess
from pathlib import Path

PROD="cfd94a894113f879f390e5ab47fd94e3e2fc0492"
P1="ad7d0f20e9dc7f43bd538052fecde1b544ebfb7e"
P2="98d73c400ac5da4ca5106488bef8cc2ece130dfa"
BASE="docs/performance-review/phase2/results/"
EXPECTED="$62B|$19B|$1.90|N/A|32.50×|$40B|$11B|$12.8B"
ALLOWED={"index.html","release.json","assets/js/market-intelligence.js","assets/js/journal.js","assets/js/exchange-calendar.js","assets/js/price-chart.js"}
HARNESS={"replayHash":"perf/replay.py","scenarioHash":"perf/scenario.js","setupHash":"tests/benchmark_selection.py"}
H=lambda b:hashlib.sha256(b).hexdigest()

def require(ok,message):
    if not ok: raise ValueError(message)

def blob(repo,ref,path):
    env={**os.environ,"GIT_NO_LAZY_FETCH":"1","GIT_TERMINAL_PROMPT":"0", "GIT_CONFIG_COUNT":"1","GIT_CONFIG_KEY_0":"protocol.allow","GIT_CONFIG_VALUE_0":"never"}
    return subprocess.check_output(["git","-C",str(repo),"show",ref+":"+path],stderr=subprocess.DEVNULL,env=env)

def je(repo,path):return json.loads(blob(repo,P2,BASE+path))
def lines(repo,path):return [json.loads(line) for line in blob(repo,P2,BASE+path).splitlines() if line]
def check_hashes(repo,ref,expected):
    require(set(expected)<=ALLOWED and bool(expected),"unexpected runtime paths")
    actual={p:H(blob(repo,ref,p)) for p in expected}
    require(actual==expected,"runtime mismatch: "+ref)
    return len(actual)

def paired(records,kind,labels):
    groups=collections.defaultdict(dict)
    for row in records:
        if kind and row.get("kind")!=kind:continue
        require(row.get("valid") is True and row.get("exit")==0, "failed or invalid attempt; retain record")
        a=row["arm"]; k=row["block"]
        require(a in labels and a not in groups[k],"duplicate/unknown arm")
        groups[k][a]=row["page"]
    require(groups and all(set(d)==set(labels) for d in groups.values()),"incomplete block")
    return [tuple(groups[k][a] for a in labels) for k in sorted(groups)]

def rounded(x):return round(x,4)
def q(v,p):return sorted(v)[math.ceil(len(v)*p)-1]
def desc(v):
    return {"events":len(v),"medianMs":rounded(statistics.median(v)),"p95Ms":rounded(q(v,.95)) if len(v)>=20 else None,
        "p99Ms":rounded(q(v,.99)) if len(v)>=100 else None,"minMs":rounded(min(v)),"maxMs":rounded(max(v))}

def quantile_delta(data,p):
    a=[v for left,_ in data for v in left];b=[v for _,right in data for v in right]
    return q(b,p)-q(a,p)

def fi(pages):
    needed=("domMs","handlerMs","firstReadyRafMs","secondReadyRafMs")
    for pair in pages:
        for pg in pair:
            require(pg["requests"]==[1,1] and pg["pageErrors"]==[] and pg["retained"]=={"expected":EXPECTED,"expectedChart":"Revenue · quarterly · USD"},"frozen fixture proof mismatch")
            require(len(pg["cycles"])==10 and all(c["trusted"] is True and c["fromClosed"] is True and c["visibility"]=="visible" and all(math.isfinite(c[n]) and c[n]>=0 for n in needed) for c in pg["cycles"]),"invalid cycle")
    data=[tuple([row["domMs"] for row in pg["cycles"]] for pg in pr) for pr in pages]
    summarize=lambda index:desc([v for d in data for v in d[index]])
    n=len(data)
    # Independent sensitivity to individual experimental units, not individual events.
    lod=[quantile_delta(data[:i]+data[i+1:],.95) for i in range(n)] if n>1 else []
    rng=random.Random(7215); boot=[quantile_delta(rng.choices(data,k=n),.95) for _ in range(2000)]
    tails=[[sum(x>=150 for x in v) for v in pair] for pair in data]
    med_delta=[statistics.median(b)-statistics.median(a) for a,b in data]
    return {"pagePairs":n,"armA":summarize(0),"armB":summarize(1),"pairedMedianOfPageMedianDeltasMs":rounded(statistics.median(med_delta)),
        "empiricalP95DeltaMs":rounded(quantile_delta(data,.95)),"pairedBlockBootstrapP95DeltaMs":[rounded(q(boot,.025)),rounded(q(boot,.975))],
        "p95DeltaDroppingEachWholeBlockMs":[rounded(x) for x in lod],"eventsAtOrAbove150msByPairedPage":tails,
        "reasoning":"These small-block intervals and leave-one-block-out values describe sample sensitivity; no equivalence, cause, physical display or production SLA is established."}

def audit(repo):
    result={"revisions":{"production":PROD,"phase1":P1,"phase2":P2},"identifiedArchiveInputs":{},"browserSeries":{}}
    for tag,sub,rev in [("phase1","browser-original",P1),("phase2","browser-final",P2)]:
        [env]=lines(repo,sub+"/environment.jsonl")
        hashes=env["signatures"]
        require(set(hashes["baseline"])==ALLOWED==set(hashes["candidate"]),"unexpected signing coverage")
        for key,file in HARNESS.items():require(H(blob(repo,P1,file))==env[key],"incorrect browser harness bytes")
        result["identifiedArchiveInputs"][tag]={"baselinePaths":check_hashes(repo,PROD,hashes["baseline"]),"candidatePaths":check_hashes(repo,rev,hashes["candidate"]),"harnessPaths":len(HARNESS)}
        pages=paired(lines(repo,sub+"/trials.jsonl"),None,("baseline","candidate"))
        out={"pagePairs":len(pages)}
        for arm,name in [(0,"production"),(1,tag)]:
            pg=[p[arm] for p in pages]
            out[name]={"offeredWatchBatches":sum(len(p["ingest"]) for p in pg),"observedSPYAssignments":sum(len(p["watch"]) for p in pg),
                "watchMsForObservedOnly":desc([v for p in pg for v in p["watch"]]),
                "historyCallsPerPage":[p["marketCalls"] for p in pg],"quoteCallsPerPage":[p["quoteCalls"] for p in pg],"workerStartsPerPage":[p["workers"] for p in pg]}
        result["browserSeries"][tag]=out
    part="fi-reopen-matrix/"
    protocol=je(repo,part+"protocol.json")
    result["identifiedArchiveInputs"]["fi"]=[check_hashes(repo,ref,sign) for ref,sign in zip((PROD,P2),protocol["signatures"],strict=True)]
    rows=lines(repo,part+"trials.jsonl")
    require([(r["kind"],r["arm"],r["block"]) for r in rows]==[(kind,a,i) for i,(kind,order) in enumerate(protocol["plan"],1) for a in order],"run ordering differs from protocol")
    result["focusedFI"]={k:fi(paired(rows,k,("a","b"))) for k in ("AB","AA")}
    result["scope"]="Archived, synthetic Phase 2 artifacts, no new browser execution. No FI account data, real stock or 2027 holdout was accessed. Hashes verify recorded inputs, not all deployed assets."
    return result

if __name__=="__main__":
    p=argparse.ArgumentParser(description=__doc__);p.add_argument("checkout",type=Path);a=p.parse_args()
    print(json.dumps(audit(a.checkout),indent=2,allow_nan=False))

