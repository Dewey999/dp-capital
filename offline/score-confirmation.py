"""Frozen primary comparison on a new security universe; 2026 dates are not new market regimes.
Positive deltas mean the preselected GJR/HAR blend reduces loss. No production promotion.
"""
import json, math, random, sys
from collections import defaultdict
from statistics import mean
from datetime import date
MODELS=("baseline","session_clock","garch","gjr","har","blend")
DTE=(1,4,7,14,30,60,90)
FRESH=set("COIN HOOD SHOP UBER ABNB SNOW CRWD PANW DDOG NET NOW SMCI SOFI RBLX DKNG RIVN LCID TSM ASML IBM DELL HPQ F GM NKE SBUX TMO ABBV RTX LMT SLB CVNA MARA RIOT".split())

def loss(p,y):
    p=min(1-1e-6,max(1e-6,p))
    return -math.log(p if y else 1-p),(p-y)**2

def ci(v,block):
    n=len(v)
    if n<20*block:return None
    rng=random.Random(73412)
    sums=[0.]
    for x in v*2:sums.append(sums[-1]+x)
    draws=[]
    for _ in range(5000):
        s=0.
        for i in range(0,n,block):
            j=rng.randrange(n)
            s+=sums[j+min(block,n-i)]-sums[j]
        draws.append(s/n)
    draws.sort()
    return [draws[124],draws[4875]]

def run(path):
    # Score identical forecasts; average within symbol/date first, then across securities.
    cells=defaultdict(list);groups=defaultdict(list);symbols=defaultdict(list);stress=defaultdict(list)
    seen=set();tickers=set();n=0
    with open(path) as f:
        for line in f:
            r=json.loads(line); t,d,h,s,y=r["ticker"],r["date"],r["dte"],r["side"],r["y"]
            assert t in FRESH and "2026-01-01"<=d<=r["end"]<="2026-12-10"
            assert h in DTE and (date.fromisoformat(r["end"])-date.fromisoformat(d)).days==h
            assert s in ("put","call") and y in (0,1) and set(r["p"])==set(MODELS)
            assert all(math.isfinite(p) and 0<=p<=1 for p in r["p"].values())
            key=(t,d,h,s,r["tier"]);assert key not in seen;seen.add(key);tickers.add(t);n+=1
            vals={m:loss(p,y) for m,p in r["p"].items()}
            for m,(l,b) in vals.items():
                groups[(h,s,m)].append((l,b,r["p"][m],y))
                if h in (4,7):
                    cells[(d,t,m)].append(l)
                    symbols[(t,m)].append(l)
                    if r.get("shocked"):stress[m].append(l)
    dates=defaultdict(list)
    for (d,t,m),v in cells.items():dates[(d,m)].append(mean(v))
    ds=sorted({d for d,m in dates})
    if not ds:raise ValueError("No weekly forecasts")
    daily={m:[mean(dates[d,m]) for d in ds] for m in MODELS}
    gain={}
    for m in ("baseline","session_clock"):
        delta=[a-b for a,b in zip(daily[m],daily["blend"])]
        gain[m]={"mean":mean(delta),"relative_pct":100*mean(delta)/mean(daily[m]),"ci_5":ci(delta,5),"ci_10":ci(delta,10),"ci_20":ci(delta,20)}
    stats={}
    for (h,s,m),v in groups.items():
        bins=defaultdict(list)
        for l,b,p,y in v:bins[min(9,int(p*10))].append((p,y))
        stats[h,s,m]={"n":len(v),"logloss":mean(x[0] for x in v),"brier":mean(x[1] for x in v),
            "ece":sum(len(a)*abs(mean(x[0] for x in a)-mean(x[1] for x in a)) for a in bins.values())/len(v)}
    strata={}
    for h in DTE:
        for s in ("put","call"):
            a=stats.get((h,s,"baseline"));b=stats.get((h,s,"blend"))
            if a and b:strata[f"{h}/{s}"]={"n":a["n"],**{k:a[k]-b[k] for k in ("logloss","brier","ece")}}
    better=sum(mean(symbols[t,"blend"])<mean(symbols[t,"baseline"]) for t in tickers if (t,"baseline") in symbols)
    return {"rows":n,"securities":sorted(tickers),"missing_symbols":sorted(FRESH-tickers),"weekly_dates":len(ds),
      "weekly_logloss":{m:mean(v) for m,v in daily.items()},"blend_reduction_vs":gain,"better_symbols":better,
      "strata_baseline_minus_blend":strata,"shock_weekly_rows":len(stress["baseline"]),
      "shock_weekly_logloss":{m:mean(v) for m,v in stress.items() if v},
      "screen_gate":bool(len(tickers)==len(FRESH) and len(strata)==14 and better>len(tickers)/2 and all(x["logloss"]>=-.005 and x["brier"]>=-.002 and x["ece"]>=-.01 for x in strata.values()) and all(v["ci_5"] and v["ci_10"] and v["ci_5"][0]>0 and v["ci_10"][0]>0 for v in gain.values())),
      "warning":"Cross-sectional confirmation only; dates overlap development. Longer horizons have descriptive metrics, not separate inferential proof. Null intervals indicate insufficient date blocks. Review coverage and unknown outcomes separately. Not a live/intraday or trading-profit test."}

if __name__=="__main__":
    if sys.argv[1:]==["--self-test"]:
        assert loss(.8,1)[0]<loss(.6,1)[0]
        assert ci([1.]*99,5) is None
        assert ci([1.]*100,5)==[1.,1.]
        print("Scoring and date-block checks passed")
    else:print(json.dumps(run(sys.argv[1]),indent=2,allow_nan=False))
