"""Frozen cross-sectional validation. Not a temporal holdout or deployment gate.
Primary: GARCH lower tail + HAR shrinkage at <=7 DTE, existing upper tail otherwise.
Secondary: fixed quantile context blend and predeclared expiration switch.
No fitting to fresh rows, no winner selection, no production changes.
"""
import json, math, sys, hashlib, importlib.util
from pathlib import Path
from collections import defaultdict
from statistics import mean
from datetime import date
def load(name,path):
    spec=importlib.util.spec_from_file_location(name,Path(__file__).with_name(path))
    m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m);return m
Q=load("quantile","quantile-tail-research.py")
D=Q.D;U=D.U
S=load("score","score-confirmation.py")
F=load("fresh","fetch-final-panel.py")
FRESH=set(F.SYMBOLS.split(","))
DTE=Q.DTE
PRIMARY="simple_switch"
MODELS=("baseline","session_clock","garch",PRIMARY,"quantile_blend","expiration_switch")
def read(path):return json.load(open(path))
def digest(path):return hashlib.sha256(Path(path).read_bytes()).hexdigest()
def market_regimes(path):
    bars=D.history(path)["SPY"];out={}
    for i in range(60,len(bars)):
        r=[math.log(b["close"]/a["close"]) for a,b in zip(bars[i-60:i],bars[i-59:i+1])]
        v=math.sqrt(mean(x*x for x in r))
        recent=math.sqrt(mean(x*x for x in r[-10:]))
        out[bars[i]["date"]]=(sum(r[-20:])<0, recent>=1.25*v)
    return out
def prediction(r,z,weights):
    p={m:r["p"][m] for m in ("baseline","session_clock","garch")}
    d=r["dte"]
    p[PRIMARY]=r["p"]["splice_shrink" if d<=7 else "splice_base"]
    q=Q.predict(r,z,"quantile_context",weights)
    p["quantile_blend"]=.5*(q+p[PRIMARY])
    p["expiration_switch"]=r["p"]["splice_fhs" if d<=4 else "splice_shrink" if d==7 else "splice_base"]
    return p
def run(metrics,panel,market,quantiles,replay):
    report=read(quantiles);w=report["parameters"]["quantile_context"]
    assert tuple(report["quantiles"])==Q.TAUS and report["unique_positive_training_origins"]==12101
    assert len(w)==len(Q.TAUS) and all(len(a)==10 and all(math.isfinite(x) for x in a) for a in w)
    coverage=read(replay)["stats"]
    assert set(coverage["coverage"])==FRESH
    mr=market_regimes(market)
    groups=defaultdict(list);cells=defaultdict(list);symbols=defaultdict(list)
    regimes=defaultdict(list);seen=set();tickers=set();maxdiff=0.;n=0
    for r,z in D.enriched(metrics,panel,market):
        t,day,d,side,y=r["ticker"],r["date"],r["dte"],r["side"],r["y"]
        assert t in FRESH and "2026-01-01"<=day<=r["end"]<="2026-12-10"
        assert d in DTE and (date.fromisoformat(r["end"])-date.fromisoformat(day)).days==d
        assert side in ("call","put") and y in (0,1)
        key=(t,day,d,side,r["tier"]);assert key not in seen;seen.add(key);tickers.add(t);n+=1
        ps=prediction(r,z,w)
        if r["k"]<=r["spot"]:
            maxdiff=max(maxdiff,max(abs(ps[m]-ps["garch"]) for m in MODELS[3:]))
        for m,p in ps.items():
            assert math.isfinite(p) and 0<=p<=1
            l,b=S.loss(p,y)
            groups[side,d,m].append((l,b,p,y))
            if d in (4,7):
                cells[side,day,t,m].append(l)
                symbols[side,t,m].append(l)
                tags=["all"]
                if r["shocked"]:tags.append("terminal_shock")
                if z[5]>=math.log(1.25):tags.append("stock_high_vol_at_origin")
                if mr[day][0]:tags.append("market_negative_20d_at_origin")
                if mr[day][1]:tags.append("market_high_vol_at_origin")
                for tag in tags:regimes[side,tag,m].append((l,b,day,t))
    assert n==coverage["rows"]
    dates=defaultdict(list)
    for (side,day,t,m),v in cells.items():dates[side,day,m].append(mean(v))
    weekly={}
    for side in ("put","call"):
        ds=sorted({day for s,day,m in dates if s==side})
        daily={m:[mean(dates[side,day,m]) for day in ds] for m in MODELS}
        weekly[side]={"dates":len(ds),"models":{}}
        for m in MODELS:
            a=daily[m];base=daily["baseline"]
            delta=[x-y for x,y in zip(base,a)]
            clock=[x-y for x,y in zip(daily["session_clock"],a)]
            weekly[side]["models"][m]={"logloss":mean(a),"gain_pct":100*mean(delta)/mean(base),
                "vs_baseline_ci5":S.ci(delta,5),"vs_baseline_ci10":S.ci(delta,10),
                "vs_clock_gain_pct":100*mean(clock)/mean(daily["session_clock"]),"vs_clock_ci10":S.ci(clock,10),
                "better_symbols":sum(mean(symbols[side,t,m])<mean(symbols[side,t,"baseline"]) for t in tickers if symbols[side,t,m])}
    def stat(v):
        bins=defaultdict(list)
        for l,b,p,y in v:bins[min(9,int(p*10))].append((p,y))
        return {"n":len(v),"logloss":mean(x[0] for x in v),"brier":mean(x[1] for x in v),
            "ece":sum(len(a)*abs(mean(x[0] for x in a)-mean(x[1] for x in a)) for a in bins.values())/len(v)}
    strata={}
    for side in ("put","call"):
        for d in DTE:
            if not groups[side,d,"baseline"]:continue
            a=stat(groups[side,d,"baseline"]);strata[f"{side}/{d}"]={}
            for m in MODELS:
                b=stat(groups[side,d,m])
                strata[f"{side}/{d}"][m]={**b,"gain_pct":100*(a["logloss"]-b["logloss"])/a["logloss"],
                    "brier_delta":a["brier"]-b["brier"],"ece_delta":a["ece"]-b["ece"]}
    stress={}
    for (side,tag,m),v in regimes.items():
        a=regimes[side,tag,"baseline"]
        base=mean(x[0] for x in a)
        stress.setdefault(side+"/"+tag,{})[m]={"n":len(v),"dates":len({x[2] for x in v}),
            "symbols":len({x[3] for x in v}),"gain_pct":100*(base-mean(x[0] for x in v))/base,
            "brier_delta":mean(x[1] for x in a)-mean(x[1] for x in v)}
    ratio=coverage["accepted"]/coverage["scheduled"]
    checks={"all_symbols":tickers==FRESH,"coverage_at_least_95pct":ratio>=.95,
        "no_fallback":not coverage["fallback"],"exact_lower_tail":maxdiff==0,
        "all_strata":len(strata)==14}
    for side in ("put","call"):
        a=weekly[side]["models"][PRIMARY]
        checks[side+"_weekly_ci_positive"]=all(a[k] is not None and a[k][0]>0 for k in ("vs_baseline_ci5","vs_baseline_ci10","vs_clock_ci10"))
        checks[side+"_majority_symbols"]=a["better_symbols"]>len(FRESH)/2
        checks[side+"_strata_noninferiority"]=all(v[PRIMARY]["logloss"]<=v["baseline"]["logloss"]+.005 and v[PRIMARY]["brier_delta"]>=-.002 and v[PRIMARY]["ece_delta"]>=-.01 for k,v in strata.items() if k.startswith(side+"/"))
    return {"warning":"New securities, overlapping calendar dates. Stress subsets are descriptive, not independent observations. Not live/intraday, not trading profitability, no automatic promotion. Historical 2020/2022 unavailable in current calendar. Only primary is confirmatory; secondary results exploratory.",
        "hashes":{k:digest(v) for k,v in (("metrics",metrics),("panel",panel),("market",market),("quantile_parameters",quantiles),("replay",replay))},
        "rows":n,"securities":sorted(tickers),"coverage_ratio":ratio,"unknown_outcomes":coverage["unknownOutcomes"],
        "max_lower_tail_difference":maxdiff,"weekly":weekly,"strata":strata,"regimes":stress,
        "primary_checks":checks,"cross_section_screen_pass":all(checks.values())}
if __name__=="__main__":
    if sys.argv[1:]==["--self-test"]:
        assert len(FRESH)==36
        Q.self_test()
        r={"side":"put","dte":4,"spot":100.,"k":90.,"p":{"garch":.8,"baseline":.7,"session_clock":.72,"splice_shrink":.8,"splice_fhs":.8}}
        assert all(prediction(r,(),[])[m]==.8 for m in MODELS[3:])
        print("Frozen candidate and downside tests passed")
    else:print(json.dumps(run(*sys.argv[1:]),indent=2,allow_nan=False))
