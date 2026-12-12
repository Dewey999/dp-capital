"""Frozen offline probability experiment. Never modifies production parameters.
Train through June 2025, select in July-Dec 2025, evaluate on reserved symbols in 2026.
Only one primary candidate is selected, using 4/7-DTE loss on identical strikes.
"""
import argparse
from collections import defaultdict
from datetime import date
import json
import math
import random
from statistics import mean

RESERVED = set("QCOM TXN WFC GS MA JNJ PFE CVX WMT LOW KO DE UPS BA".split())
DTE = (4, 7, 14, 30)
MODELS = ("calibrated", "garch", "flat")
TRAIN_END = "2025-06-30"
DEV_END = "2025-12-31"
TEST_END = "2026-12-10"

def logit(p):
    p = min(1-1e-6, max(1e-6, p))
    return math.log(p/(1-p))

def sigmoid(x):
    return 1/(1+math.exp(-max(-35,min(35,x))))

def fit(rows):
    # Penalize departures from identity; no tier/symbol-specific parameters.
    if len(rows)<200 or len({r["date"] for r in rows})<40:
        return (0.,1.)
    a,b=0.,1.
    xs=[(logit(r["p"]),r["y"]) for r in rows]
    for _ in range(30):
        g0,g1=-20*a,-20*(b-1)
        h00,h01,h11=20.,0.,20.
        for x,y in xs:
            p=sigmoid(a+b*x);w=p*(1-p)
            g0+=y-p;g1+=(y-p)*x
            h00+=w;h01+=w*x;h11+=w*x*x
        det=h00*h11-h01*h01
        da=(h11*g0-h01*g1)/det
        db=(h00*g1-h01*g0)/det
        a+=max(-1,min(1,da));b=max(.1,min(4,b+max(-.5,min(.5,db))))
        if abs(da)+abs(db)<1e-7:break
    return (a,b)

def read(path):
    seen=set()
    with open(path) as f:
        for line in f:
            r=json.loads(line)
            assert r["dte"] in DTE and r["side"] in ("put","call") and r["tier"] in (0,1,2)
            assert (date.fromisoformat(r["end"])-date.fromisoformat(r["date"])).days==r["dte"]
            assert r["y"] in (0,1)
            for k in ("p","flat","g"):
                v=r[k]
                assert (k=="g" and v is None) or (isinstance(v,(int,float)) and math.isfinite(v) and 0<=v<=1)
            key=tuple(r[k] for k in ("ticker","date","dte","side","tier"))
            assert key not in seen,"duplicate forecast"
            seen.add(key)
            yield r

def split(rows):
    train=[];dev=[];test=[]
    for r in rows:
        o,e=r["date"],r["end"]
        if r["ticker"] in RESERVED:
            if DEV_END<o and e<=TEST_END:test.append(r)
        elif e<=TRAIN_END:train.append(r)
        elif TRAIN_END<o and e<=DEV_END:dev.append(r)
    return train,dev,test

def key(r):return (r["dte"],r["side"])

def predictions(r,params):
    a,b=params[key(r)]
    p=r["p"]
    return {"baseline":p,"calibrated":sigmoid(a+b*logit(p)),
            "garch":r["g"] if r["g"] is not None else p,"flat":r["flat"]}

def aggregate(rows,params):
    # Equal weight per ticker/date, then date. Missing candidates fall back to baseline.
    # Only the primary weekly horizons are pooled for selection.
    dates=defaultdict(lambda:defaultdict(list))
    groups=defaultdict(list)
    for r in rows:
        pr=predictions(r,params)
        y=r["y"]
        for m,p in pr.items():
            entry=(p,y,(p-y)**2)
            groups[(r["dte"],r["side"],m)].append(entry)
            if r["dte"] in (4,7):
                dates[r["date"]][(r["ticker"],m)].append(entry[2])
    panels={}
    for d,vals in dates.items():
        panels[d]={m:mean(mean(v) for (_,k),v in vals.items() if k==m) for m in ("baseline",*MODELS)}
    by_group={}
    for (d,s,m),a in groups.items():
        bins=defaultdict(list)
        for p,y,_ in a:bins[min(9,int(10*p))].append((p,y))
        ece=sum(len(v)*abs(mean(x[0] for x in v)-mean(x[1] for x in v)) for v in bins.values())/len(a)
        by_group[f"{d}/{s}/{m}"]={"n":len(a),"brier":mean(x[2] for x in a),
          "logloss":mean(-math.log(max(1e-6,p if y else 1-p)) for p,y,_ in a),"ece":ece,
          "reliability":[{"bin":i,"n":len(v),"predicted":mean(x[0] for x in v),"observed":mean(x[1] for x in v)} for i,v in sorted(bins.items())]}
    return panels,by_group

def interval(values,length):
    # Whole date clusters, circular moving-block bootstrap. Suppress weak inference.
    n=len(values)
    if n<20*length:return None
    rng=random.Random(348772)
    sums=[0.]
    for x in values*2:sums.append(sums[-1]+x)
    draws=[]
    for _ in range(5000):
        total=0.
        for i in range(0,n,length):
            j=rng.randrange(n)
            total+=sums[j+min(length,n-i)]-sums[j]
        draws.append(total/n)
    draws.sort()
    return [draws[124],draws[4875]]

def evaluate(rows):
    train,dev,test=split(rows)
    if not train or not dev or not test:raise ValueError("Missing a chronological or reserved-symbol partition")
    params={(d,s):fit([r for r in train if key(r)==(d,s)]) for d in DTE for s in ("put","call")}
    devp,devg=aggregate(dev,params)
    if not devp:raise ValueError("No weekly development forecasts")
    gains={m:mean(v["baseline"]-v[m] for v in devp.values()) for m in MODELS}
    winner=max(MODELS,key=lambda m:gains[m])
    if gains[winner]<=0:winner="baseline"
    testp,testg=aggregate(test,params)
    if not testp:raise ValueError("No weekly reserved forecasts")
    delta=[testp[d]["baseline"]-testp[d][winner] for d in sorted(testp)]
    cis={str(n):interval(delta,n) for n in (5,10)}
    strata={}
    for d in DTE:
        for s in ("put","call"):
            a=testg.get(f"{d}/{s}/baseline");b=testg.get(f"{d}/{s}/{winner}")
            if a and b:strata[f"{d}/{s}"]={k:a[k]-b[k] for k in ("brier","logloss","ece")}
    # Predeclared guardrail; not a significance claim for individual strata.
    guards=len(strata)==8 and all(v["brier"]>=-.002 for v in strata.values())
    supported=winner!="baseline" and guards and all(v is not None and v[0]>0 for v in cis.values())
    return {"split":{n:{"rows":len(a),"dates":len({r["date"] for r in a}),"tickers":sorted({r["ticker"] for r in a}),
                    "missing_garch":sum(r["g"] is None for r in a)} for n,a in (("train",train),("development",dev),("reserved_test",test))},
            "parameters":{f"{d}/{s}":list(v) for (d,s),v in params.items()},
            "development_weekly_brier_reduction":gains,"selected_before_test":winner,
            "reserved_weekly_brier_reduction":mean(delta),"nominal_95_date_block":cis,
            "reserved_strata_reduction":strata,"guardrail_pass":guards,
            "candidate_supported_for_further_review":supported,"reserved_metrics":testg,
            "warning":"Retrospective selected universe; no live option quotes, no production changes. Positive loss reduction is better. No automatic promotion. Date gaps, survivorship, IEX quality and multiple prior experiments limit inference."}

def self_test():
    assert abs(sigmoid(logit(.8))-.8)<1e-10
    assert interval([.01]*99,5) is None
    assert all(abs(x-.01)<1e-9 for x in interval([.01]*100,5))
    r={"ticker":"NVDA","date":"2025-06-29","end":"2025-07-06"}
    assert split([r])==([],[],[])
    r={"ticker":"BA","date":"2025-05-01","end":"2025-05-08"}
    assert split([r])==([],[],[])
    a,b=fit([{"date":f"{i}","p":.8,"y":int(i%5!=0)} for i in range(250)])
    assert abs(a)<1e-8 and abs(b-1)<1e-8
    print("Calibration, block and chronological isolation checks passed")

if __name__=="__main__":
    p=argparse.ArgumentParser();p.add_argument("metrics",nargs="?");p.add_argument("--self-test",action="store_true");args=p.parse_args()
    if args.self_test:self_test()
    else:print(json.dumps(evaluate(read(args.metrics)),indent=2,allow_nan=False))
