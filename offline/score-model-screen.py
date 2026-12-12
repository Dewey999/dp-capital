"""Development-only scoring; all old securities/dates are considered examined.
Calibrate a single CDF per horizon on earlier matured outcomes; do not select or promote on this report.
"""
import json, math, sys
from collections import defaultdict
from statistics import mean

def clip(p):return min(1-1e-6,max(1e-6,p))
def sigmoid(x):return 1/(1+math.exp(-max(-35,min(35,x))))
def features(p):
    p=clip(p)
    return (math.log(p),-math.log(1-p),1.)
def mapped(p,w):return sigmoid(sum(x*y for x,y in zip(features(p),w)))
def cdf(r,m):return r["p"][m] if r["side"]=="call" else 1-r["p"][m]
def label(r):return r["y"] if r["side"]=="call" else 1-r["y"]
def fit(rows,m):
    if len(rows)<200:return [1.,1.,0.]
    data=[(features(cdf(r,m)),label(r)) for r in rows]
    w=[1.,1.,0.]
    for _ in range(100):
        g=[.02*(w[0]-1),.02*(w[1]-1),.02*w[2]]
        for x,y in data:
            e=sigmoid(sum(a*b for a,b in zip(x,w)))-y
            for j in range(3):g[j]+=e*x[j]/len(data)
        w=[w[j]-.2*g[j] for j in range(3)]
        w[0]=max(.01,w[0]);w[1]=max(.01,w[1])
    return w
def read(path):
    with open(path) as f:
        for line in f:yield json.loads(line)
def losses(p,y):
    p=clip(p)
    return ((p-y)**2,-math.log(p if y else 1-p))
def scores(rows,params):
    groups=defaultdict(list);weekly=defaultdict(lambda:defaultdict(list));symbols=defaultdict(lambda:defaultdict(list))
    for r in rows:
        ps=dict(r["p"])
        for m in ("baseline","gjr_fhs"):
            q=mapped(cdf(r,m),params[(m,r["dte"])])
            ps[m+"_beta"]=q if r["side"]=="call" else 1-q
        for m,p in ps.items():
            assert math.isfinite(p) and 0<=p<=1
            y=r["y"];bs,ll=losses(p,y)
            groups[(m,r["dte"],r["side"])].append((p,y,bs,ll))
            if r["dte"] in (4,7):
                weekly[(r["date"],r["ticker"])][m].append((bs,ll))
                symbols[r["ticker"]][m].append(ll)
    dates=defaultdict(lambda:defaultdict(list))
    for (d,t),ms in weekly.items():
        for m,v in ms.items():dates[d][m].append(tuple(map(mean,zip(*v))))
    overall=defaultdict(list)
    for d,ms in dates.items():
        for m,v in ms.items():overall[m].append(tuple(map(mean,zip(*v))))
    result={}
    for m,v in overall.items():
        b,l=map(mean,zip(*v))
        result[m]={"weekly_brier":b,"weekly_logloss":l,"weekly_dates":len(v),
          "symbols_better_logloss":sum(mean(a[m])<mean(a["baseline"]) for a in symbols.values() if m in a),
          "symbols":len(symbols)}
    strata={}
    for (m,d,s),v in groups.items():
        bins=defaultdict(list)
        for p,y,_,_ in v:bins[min(9,int(p*10))].append((p,y))
        ece=sum(len(a)*abs(mean(x[0] for x in a)-mean(x[1] for x in a)) for a in bins.values())/len(v)
        strata[f"{m}/{d}/{s}"]={"n":len(v),"brier":mean(x[2] for x in v),"logloss":mean(x[3] for x in v),"ece":ece}
    return dict(sorted(result.items(),key=lambda x:x[1]["weekly_logloss"])),strata

def structural(rows):
    # Restrict direct comparisons to dates with both models and both matched placebos.
    panels=defaultdict(dict)
    for r in rows:panels[(r["ticker"],r["date"],r["side"])][r["model"]]=r
    groups=defaultdict(list)
    for k,p in panels.items():
        if set(p)!={"baseline","kde","baseline_placebo","kde_placebo"}:continue
        for m,r in p.items():groups[(k[-1],m)].append(r)
    result={}
    for (s,m),a in groups.items():
        resolved=[r for r in a if r["reaction"] is not None]
        result[f"{s}/{m}"]={"n":len(a),"contact":sum(r["event"]=="contact" for r in a)/len(a),
          "gap_through":sum(r["event"]=="gap-through" for r in a)/len(a),"resolved":len(resolved),
          "reaction_given_resolved":mean(int(r["reaction"]) for r in resolved) if resolved else None,
          "reaction_per_origin":sum(r["reaction"] is True for r in a)/len(a),
          "mean_distance_atr":mean(r["distance"] for r in a),"mean_width_atr":mean(r["width"] for r in a)}
    return result
def run(path,struct):
    rows=list(read(path))
    if not rows:raise ValueError("No scored forecasts")
    train=[r for r in rows if r["end"]<="2025-06-30"]
    dev=[r for r in rows if r["date"]>"2025-06-30"]
    if not train or not dev:raise ValueError("Missing chronological partition")
    params={(m,d):fit([r for r in train if r["dte"]==d],m) for m in ("baseline","gjr_fhs") for d in (4,7,14,30)}
    overall,strata=scores(dev,params)
    return {"warning":"Exploratory screening, not fresh holdout or production gate. 512 simulations, five-session origins, retrospective data. CDF calibration treats exact terminal ties approximately; no actual option quotes.",
      "train_rows":len(train),"development_rows":len(dev),"beta_parameters":{f"{m}/{d}":v for (m,d),v in params.items()},
      "weekly_ranking":overall,"structural_comparison":structural(read(struct)),"strata":strata}
if __name__=="__main__":
    if sys.argv[1:]==["--self-test"]:
        for p in (.001,.1,.5,.9,.999):assert abs(mapped(p,[1,1,0])-p)<1e-9
        assert mapped(.8,[.5,2,.1])>mapped(.2,[.5,2,.1])
        print("CDF identity and monotonicity checks passed")
    else:print(json.dumps(run(*sys.argv[1:]),indent=2,allow_nan=False))
