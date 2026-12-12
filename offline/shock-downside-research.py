"""Offline downside shock diagnosis and fixed tail robustness challengers.
Previously examined data only. No future-dependent model switches, fitting or production writes.
Upper CDF and spot anchor are held fixed. Broad Gaussian is a stress component, not a fitted jump law.
"""
import json, math, sys
from collections import defaultdict
from statistics import NormalDist, mean
from bisect import bisect_right
N=NormalDist()
DTE=(1,4,7,14,30,60,90)
MODELS=("baseline","garch","wide_025","wide_05","wide_10","wide3_05","baseline_mix_25")
PARAMS={"wide_025":(.025,2.),"wide_05":(.05,2.),"wide_10":(.10,2.),"wide3_05":(.05,3.)}
LIMIT=math.log(1.2)-1e-12
def read(path):
    with open(path) as f:
        for line in f:yield json.loads(line)
def clip(p):return max(1e-6,min(1-1e-6,p))
def loss(p,y):
    p=clip(p);return -math.log(p if y else 1-p),(p-y)**2
def lower(r,m):
    # The saved GARCH distribution uses F(0)=Phi(sqrt(V)/2).
    a=r["anchor"]["garch"];g=1-r["p"]["garch"] if r["side"]=="put" else r["p"]["garch"]
    if r["k"]>=r["spot"]:return g
    if m=="baseline_mix_25":
        b=r["anchor"]["baseline"]
        f=1-r["p"]["baseline"] if r["side"]=="put" else r["p"]["baseline"]
        return .75*g+.25*a*min(1.,max(0.,f/b))
    w,s=PARAMS[m]
    v=4*N.inv_cdf(min(.999999,max(.500001,a)))**2
    x=math.log(r["k"]/r["spot"])
    sd=math.sqrt(v)*s
    broad=N.cdf((x+v/2)/sd)/N.cdf(v/(2*sd))
    return (1-w)*g+w*a*broad
def predict(r,m,upper=None):
    if m in ("baseline","garch"):return r["p"][m]
    # Upper supplied by frozen call CDF when integrating; use saved primary
    # splice as stand-in for this downside-only test. Never modify it above spot.
    if r["k"]>=r["spot"]:return r["p"]["splice_shrink" if r["dte"]<=7 else "splice_base"] if upper is None else upper
    q=lower(r,m)
    return 1-q if r["side"]=="put" else q
def event_index(path):
    out={}
    with open(path) as f:panel=json.load(f)
    for p in panel:
        a=[]
        for x,y in zip(p["bars"],p["bars"][1:]):
            o,c=(math.log(y[k]/x["close"]) for k in ("open","close"))
            if max(abs(o),abs(c))>=LIMIT:
                direction="mixed" if min(o,c)<=-LIMIT and max(o,c)>=LIMIT else "down" if min(o,c)<=-LIMIT else "up"
                a.append((y["date"],direction,100*math.expm1(o),100*math.expm1(c)))
        out[p["ticker"]]=([x[0] for x in a],a)
    return out
def evaluate(metrics,panel,start,end):
    events=event_index(panel);groups=defaultdict(list);cells=defaultdict(list)
    event_rows=defaultdict(list);shock_origins=set();shock_events=set();upperdiff=0.;n=0;shock_n=0
    for r in read(metrics):
        if not(start<=r["date"] and r["end"]<=end):continue
        if r["side"]=="call" and r["k"]>=r["spot"]:
            base=r["p"]["splice_shrink" if r["dte"]<=7 else "splice_base"]
            # Use arbitrary existing upper-tail CDF value as frozen input.
            for m in MODELS[2:]:upperdiff=max(upperdiff,abs(predict(r,m,base)-base))
        if r["side"]!="put":continue
        assert r["k"]<=r["spot"],"Non-OTM put: report separately before interpreting preservation"
        t,d,h=r["ticker"],r["date"],r["dte"];y=r["y"];n+=1
        dates,ev=events[t]
        a=ev[bisect_right(dates,d):bisect_right(dates,r["end"])]
        assert bool(a)==bool(r["shocked"]),"Shock flags differ from original replay"
        tags=["all","shock" if a else "ordinary"]
        if a:
            dirs={e[1] for e in a};direction="mixed" if len(dirs)>1 or "mixed" in dirs else next(iter(dirs))
            tags.append("shock_"+direction)
        ps={m:predict(r,m) for m in MODELS}
        vals={m:loss(p,y) for m,p in ps.items()}
        for m,(l,b) in vals.items():
            groups[h,"all",m].append((l,b))
            if h in (4,7):
                cells[d,t,m].append(l)
                for tag in tags:groups[0,tag,m].append((l,b))
        if a and h in (4,7):
            shock_n+=1;shock_origins.add((t,d,h))
            for e in a:shock_events.add((t,e[0]))
            # Assign loss difference to first flagged event only; avoid double count.
            key=(t,*a[0]);event_rows[key].append((vals["garch"][0]-vals["baseline"][0],ps["garch"],ps["baseline"],y,100*(r["terminal"]/r["spot"]-1),d,h))
    assert n
    bydate=defaultdict(list)
    for (d,t,m),v in cells.items():bydate[d,m].append(mean(v))
    weekly=defaultdict(list)
    for (d,m),v in bydate.items():weekly[m].append(mean(v))
    def gain(v,b):return 100*(b-v)/b
    def stat(h,tag):
        a=groups[h,tag,"baseline"]
        if not a:return {}
        b=mean(x[0] for x in a);bb=mean(x[1] for x in a)
        return {m:{"n":len(a),"ll":mean(x[0] for x in groups[h,tag,m]),
            "gain_pct":gain(mean(x[0] for x in groups[h,tag,m]),b),
            "brier_delta":bb-mean(x[1] for x in groups[h,tag,m])} for m in MODELS}
    detail=[]
    for (t,d,direction,o,c),v in event_rows.items():
        detail.append({"ticker":t,"event":d,"direction":direction,"gap_pct":o,"close_pct":c,"rows":len(v),
            "excess_logloss_total":sum(x[0] for x in v),"mean_garch_otm":mean(x[1] for x in v),
            "mean_baseline_otm":mean(x[2] for x in v),"observed_otm":mean(x[3] for x in v),
            "mean_terminal_return_pct":mean(x[4] for x in v)})
    detail.sort(key=lambda x:x["excess_logloss_total"],reverse=True)
    return {"put_rows":n,"weekly_shock_rows":shock_n,"unique_shock_origins":len(shock_origins),"unique_events":len(shock_events),
        "upper_tail_difference":upperdiff,
        "weekly_date_weighted":{m:{"ll":mean(v),"gain_pct":gain(mean(v),mean(weekly["baseline"]))} for m,v in weekly.items()},
        "weekly_regimes":{tag:stat(0,tag) for tag in ("all","ordinary","shock","shock_down","shock_up","shock_mixed")},
        "by_dte":{str(h):stat(h,"all") for h in DTE},"events":detail}
def run(args):
    if len(args)!=6:raise ValueError("Expected three metrics/panel pairs")
    periods=(("late_2025","2025-07-01","2025-12-31"),("2026_confirmation","2026-01-01","2026-12-10"),("2026_final","2026-01-01","2026-12-10"))
    return {"warning":"Diagnostic only: all panels already examined. Shock flags are ex-post scoring labels, never forecast inputs. Same-provider feed agreement does not prove corporate action integrity. Upper difference measures preservation of supplied upper-tail input, not full integration.",
        "periods":{name:evaluate(args[i*2],args[i*2+1],start,end) for i,(name,start,end) in enumerate(periods)}}
def self_test():
    a=N.cdf(.1)
    def row(k,side):
        g=N.cdf((math.log(k/100)+.02)/.2);b=N.cdf((math.log(k/100)+.045)/.3)
        return {"k":k,"spot":100.,"side":side,"dte":7,"anchor":{"garch":a,"baseline":N.cdf(.15)},
            "p":{"garch":g if side=="call" else 1-g,"baseline":b if side=="call" else 1-b,"splice_shrink":.8}}
    for m in MODELS[2:]:
        prev=0.
        for k in range(1,101):
            q=lower(row(k,"call"),m);assert prev<=q+1e-12 and q<=a+1e-12;prev=q
            assert abs(q+predict(row(k,"put"),m,1-a)-1)<1e-12
        assert abs(lower(row(100,"call"),m)-a)<1e-12
        assert predict(row(110,"call"),m,.873)==.873
    print("Downside monotonicity, spot-anchor, complementarity and frozen upper-tail checks passed")
if __name__=="__main__":
    if sys.argv[1:]==["--self-test"]:self_test()
    else:print(json.dumps(run(sys.argv[1:]),indent=2,allow_nan=False))
