"""Frozen downside stress comparison. New securities, previously examined market years.
Evaluate both preselected widths against GARCH and production, never fit to test rows.
Event clusters and leave-one-event-out diagnostics complement weekly date-block intervals.
"""
import json, sys, math, random, importlib.util
from pathlib import Path
from collections import defaultdict
from bisect import bisect_right
from statistics import mean
def load(n,p):
    s=importlib.util.spec_from_file_location(n,Path(__file__).with_name(p))
    m=importlib.util.module_from_spec(s);s.loader.exec_module(m);return m
S=load("shock","shock-downside-research.py")
C=load("confirmation","score-confirmation.py")
F=load("fetch","fetch-stress-panel.py")
MODELS=("baseline","garch","wide_05","wide_10")
def stat(rows):
    return {m:{"n":len(rows),"ll":mean(x[m][0] for x in rows),
        "gain_pct":100*(1-mean(x[m][0] for x in rows)/mean(x["baseline"][0] for x in rows)),
        "brier_delta":mean(x["baseline"][1]-x[m][1] for x in rows)} for m in MODELS} if rows else {}
def event_summary(events):
    # Equal-weight individual ticker-event means; first event assignment avoids duplication.
    if not events:return {}
    means={k:{m:mean(v[m][0] for v in a) for m in MODELS} for k,a in events.items()}
    byday=defaultdict(list)
    for k,v in means.items():byday[k[1]].append(v)
    daily={d:{m:mean(x[m] for x in a) for m in MODELS} for d,a in byday.items()}
    result={"assigned_events":len(means),"event_dates":len(daily),"models":{}}
    for m in MODELS:
        a=list(means.values());base=mean(x["baseline"] for x in a)
        gain=100*(1-mean(x[m] for x in a)/base)
        loo=[]
        if len(a)>1:
            for i in range(len(a)):
                b=[x for j,x in enumerate(a) if i!=j]
                loo.append(100*(1-mean(x[m] for x in b)/mean(x["baseline"] for x in b)))
        result["models"][m]={"equal_event_gain_pct":gain,"leave_one_event_out_min_pct":min(loo) if loo else None,
            "leave_one_event_out_max_pct":max(loo) if loo else None,
            "events_better_than_garch":sum(x[m]<x["garch"] for x in a)}
    return result
def evaluate(metrics,panel,replay):
    events=S.event_index(panel)
    expected=set(F.SYMBOLS.split(","))
    assert set(events)==expected
    stats=json.load(open(replay))["stats"]
    groups=defaultdict(list);cells=defaultdict(list);clusters=defaultdict(lambda:defaultdict(list))
    seen=set();symbols=set();n=0;shock_origins=set();all_events=set()
    for r in S.read(metrics):
        t,d,h=r["ticker"],r["date"],r["dte"]
        assert t in expected and "2024-01-01"<=d<=r["end"]<="2026-12-10" and r["side"]=="put"
        key=(t,d,h,r["tier"]);assert key not in seen;seen.add(key);symbols.add(t);n+=1
        assert r["k"]<=r["spot"] and h in S.DTE
        ps={m:r["p"][m] if m in ("baseline","garch") else 1-S.lower(r,m) for m in MODELS}
        assert all(math.isfinite(p) and 0<=p<=1 for p in ps.values())
        v={m:S.loss(p,r["y"]) for m,p in ps.items()}
        groups["dte/"+str(h)].append(v)
        if h not in (4,7):continue
        dates,ev=events[t];a=ev[bisect_right(dates,d):bisect_right(dates,r["end"])]
        assert bool(a)==bool(r["shocked"])
        year=d[:4]
        for period in ("all",year):
            cells[period,d,t].append(v)
            groups[period+"/weekly"].append(v)
            groups[period+("/shock" if a else "/ordinary")].append(v)
            if a:
                direction="down" if all(e[1]=="down" for e in a) else "up" if all(e[1]=="up" for e in a) else "mixed"
                groups[period+"/shock_"+direction].append(v)
                clusters[period][(t,a[0][0])].append(v)
                if direction=="down":clusters[period+"/down"][(t,a[0][0])].append(v)
        if a:
            shock_origins.add((t,d,h))
            all_events.update((t,e[0]) for e in a)
    assert n==stats["rows"]
    daily=defaultdict(lambda:defaultdict(list))
    for (period,d,t),a in cells.items():
        daily[period][d].append({m:mean(x[m][0] for x in a) for m in MODELS})
    weekly={}
    for period,dates in daily.items():
        ds=sorted(dates);v={m:[mean(x[m] for x in dates[d]) for d in ds] for m in MODELS}
        weekly[period]={"dates":len(ds),"models":{}}
        for m in MODELS:
            delta=[a-b for a,b in zip(v["baseline"],v[m])]
            dg=[a-b for a,b in zip(v["garch"],v[m])]
            weekly[period]["models"][m]={"gain_pct":100*mean(delta)/mean(v["baseline"]),
                "vs_baseline_ci10":C.ci(delta,10),"vs_garch_ci10":C.ci(dg,10)}
    return {"warning":"Cross-sectional stress-enriched sample, overlapping historical years. Same-provider corporate-action screen is incomplete; no actual adjusted options, no live deployment. Event ranges descriptive, not independent confidence intervals.",
        "rows":n,"securities":len(symbols),"missing_symbols":sorted(expected-symbols),
        "coverage":stats["accepted"]/stats["scheduled"],"fallback":stats["fallback"],
        "action_warmup_exclusions":stats["actionWarmupExcluded"],"action_crossing_outcomes":stats["actionCrossingOutcomes"],
        "unknown_outcomes":stats["unknownOutcomes"],"unique_weekly_shock_origins":len(shock_origins),"unique_weekly_events":len(all_events),
        "weekly":weekly,"strata":{k:stat(a) for k,a in groups.items()},
        "event_diagnostics":{k:event_summary(v) for k,v in clusters.items()}}
if __name__=="__main__":
    if sys.argv[1:]==["--self-test"]:
        S.self_test();assert len(set(F.SYMBOLS.split(",")))==36
        v={m:(1.,.1) for m in MODELS};v["wide_10"]=(.9,.09)
        e=event_summary({("A","2024-01-01"):[v],("B","2024-01-02"):[v]})
        assert abs(e["models"]["wide_10"]["equal_event_gain_pct"]-10)<1e-9
        print("Frozen stress scoring and event aggregation checks passed")
    else:print(json.dumps(evaluate(*sys.argv[1:]),indent=2,allow_nan=False))
