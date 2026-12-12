"""Final exploratory conditional quantile challenger. No live changes or API calls.
Fit only matured positive terminal returns, once per ticker/origin/horizon.
Model conditional positive log-return magnitude in log space with pinball loss.
Join to frozen GARCH at zero log return, with monotone quantile rearrangement.
"""
import json, math, sys
from collections import defaultdict
from statistics import mean
from pathlib import Path
import importlib.util

def load():
    spec=importlib.util.spec_from_file_location("directional",Path(__file__).with_name("directional-tail-research.py"))
    m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m);return m
D=load();U=D.U
TAUS=(.05,.15,.30,.50,.70,.85,.95,.98)
DTE=D.DTE
KINDS=("quantile_clock","quantile_context")
def bound(x,a=-3.,b=3.):return max(a,min(b,x))
def scale(r):
    # Recover HAR variance from the saved Gaussian spot CDF; no future data.
    return math.sqrt(U.hvar(r["anchor"]["har"]))
def features(r,z,kind):
    h=bound(math.log(r["dte"]/7))
    ratio=bound(math.log(scale(r)/math.sqrt(U.hvar(r["anchor"]["garch"]))))
    if kind=="quantile_clock":return (1.,h)
    return (1.,h,ratio,z[0],z[1],z[2],z[3],z[4],z[5],z[6])
def quantile(a,t):
    i=(len(a)-1)*t;j=int(i)
    return a[j]+(i-j)*(a[min(j+1,len(a)-1)]-a[j])
def unique_training(rows):
    seen=set()
    for r,z in rows:
        key=(r["ticker"],r["date"],r["dte"])
        if key in seen:continue
        seen.add(key)
        if r["terminal"]<=r["spot"]:continue
        x=math.log(r["terminal"]/r["spot"])/scale(r)
        if x>0 and math.isfinite(x):yield r,z,math.log(x)
def fit(train,kind):
    data=[(features(r,z,kind),y) for r,z,y in train]
    assert len(data)>=200
    n=len(data);ys=sorted(y for _,y in data);out=[]
    for t in TAUS:
        w=[quantile(ys,t)]+[0.]*(len(data[0][0])-1)
        # Exact pinball subgradient; ridge only on non-intercept coefficients.
        for i in range(160):
            grad=[0.]+[.03*x for x in w[1:]]
            for x,y in data:
                pred=sum(a*b for a,b in zip(x,w))
                e=(1-t) if pred>y else -t if pred<y else 0.
                for j,v in enumerate(x):grad[j]+=e*v/n
            step=.22/(1+i/40)
            w=[a-step*b for a,b in zip(w,grad)]
        assert all(math.isfinite(a) for a in w)
        out.append(w)
    return out
def knots(r,z,kind,params):
    x=features(r,z,kind)
    raw=[sum(a*b for a,b in zip(x,w)) for w in params]
    # Rearrangement prevents quantile crossing; tiny spacing handles exact ties.
    a=sorted(raw)
    for i in range(1,len(a)):a[i]=max(a[i],a[i-1]+1e-6)
    return a
def conditional_cdf(x,a):
    # Interpolate in log positive-return magnitude. Extrapolate with continuous,
    # exponential conditional tails in log space; no finite-sample hard cutoffs.
    if x<=a[0]:
        slope=bound(math.log(TAUS[1]/TAUS[0])/(a[1]-a[0]),.25,8.)
        return TAUS[0]*math.exp(max(-745,slope*(x-a[0])))
    if x>=a[-1]:
        slope=bound(math.log((1-TAUS[-2])/(1-TAUS[-1]))/(a[-1]-a[-2]),.25,8.)
        return 1-(1-TAUS[-1])*math.exp(max(-745,-slope*(x-a[-1])))
    for i in range(1,len(a)):
        if x<=a[i]:
            return TAUS[i-1]+(TAUS[i]-TAUS[i-1])*(x-a[i-1])/(a[i]-a[i-1])
    raise AssertionError("Unreachable quantile interval")
def predict(r,z,kind,params):
    if r["k"]<=r["spot"]:return r["p"]["garch"]
    x=math.log(math.log1p((r["k"]-r["spot"])/r["spot"])/scale(r))
    q=U.anchor(r)+(1-U.anchor(r))*conditional_cdf(x,knots(r,z,kind,params))
    return q if r["side"]=="call" else 1-q
def evaluate(rows,params):
    groups=defaultdict(lambda:[0,0.,0.]);cells=defaultdict(lambda:[0,0.,0.]);shocks=defaultdict(lambda:[0,0.,0.])
    bands=defaultdict(lambda:[0,0.,0.]);n=0;diff=0.
    def add(a,p,y):
        l,b=U.loss(p,y);a[0]+=1;a[1]+=l;a[2]+=b
    for r,z in rows:
        n+=1;s,d,y=r["side"],r["dte"],r["y"]
        ps={m:r["p"][m] for m in ("baseline","garch","splice_base","splice_shrink","splice_fhs")}
        ps["simple_switch"]=r["p"]["splice_shrink" if d<=7 else "splice_base"]
        for m,w in params.items():
            ps[m]=predict(r,z,m,w)
            if r["k"]<=r["spot"]:diff=max(diff,abs(ps[m]-r["p"]["garch"]))
        # Fixed 50/50 CDF blend, preserves lower tail as both ingredients do.
        for m in KINDS:
            ps[m+"_blend"]=.5*(ps[m]+ps["simple_switch"])
        for m,p in ps.items():
            assert math.isfinite(p) and 0<=p<=1
            add(groups[s,d,m],p,y)
            if d in (4,7):
                add(cells[s,m,r["date"],r["ticker"]],p,y)
                if r["shocked"]:add(shocks[s,m],p,y)
            if s=="call" and .7<=r["p"]["baseline"]<.95:
                # Same baseline-defined strike subset for every model.
                a=bands[d,m];a[0]+=1;a[1]+=p;a[2]+=y
    dates=defaultdict(list)
    for (s,m,d,t),(nn,l,b) in cells.items():dates[s,m,d].append((l/nn,b/nn))
    models=defaultdict(list)
    for (s,m,d),a in dates.items():models[s,m].append(tuple(map(mean,zip(*a))))
    def rank(a):
        if not a:return []
        base=a["baseline"][0]
        return [{"model":m,"ll":round(l,8),"brier":round(b,8),"gain_pct":round(100*(base-l)/base,3)} for m,(l,b) in sorted(a.items(),key=lambda x:x[1][0])]
    return {"rows":n,"max_lower_tail_difference":diff,
        "weekly":{s:rank({m:tuple(map(mean,zip(*a))) for (side,m),a in models.items() if side==s}) for s in ("call","put")},
        "calls_by_dte":{str(d):rank({m:(l/nn,b/nn) for (s,h,m),(nn,l,b) in groups.items() if s=="call" and h==d}) for d in DTE},
        "shock_weekly":{s:rank({m:(l/nn,b/nn) for (side,m),(nn,l,b) in shocks.items() if side==s}) for s in ("call","put")},
        "shock_call_rows":shocks["call","baseline"][0],
        "call_fixed_band_calibration":{f"{d}/{m}":{"n":nn,"predicted":p/nn,"observed":y/nn} for (d,m),(nn,p,y) in bands.items()}}
def run(a,b,h1,h2):
    train=list(unique_training((r,z) for r,z in D.enriched(a,h1,h1) if r["end"]<="2025-06-30"))
    params={m:fit(train,m) for m in KINDS}
    out={"warning":"Development only. Positive terminal returns modelled conditionally, GARCH fixes mass above spot. Past data already examined. No promotion.","unique_positive_training_origins":len(train),"quantiles":TAUS,"parameters":params}
    out["late_2025"]=evaluate(((r,z) for r,z in D.enriched(a,h1,h1) if r["date"]>"2025-06-30" and r["end"]<="2025-12-31"),params)
    out["2026"]=evaluate(((r,z) for r,z in D.enriched(b,h2,h1) if r["date"]>="2026-01-01"),params)
    return out
def self_test():
    r={"side":"call","spot":100.,"k":110.,"dte":7,"p":{"garch":.8},"anchor":{"garch":.53,"har":.54}}
    z=(0.,)*7
    for m in KINDS:
        w=[[float(i)-4]+[0.]*(len(features(r,z,m))-1) for i in range(len(TAUS))]
        q=predict(r,z,m,w)
        assert .53<=q<=1
        assert predict({**r,"k":120.},z,m,w)>=q
        assert predict({**r,"k":90.},z,m,w)==.8
        put={**r,"side":"put","p":{"garch":.2}}
        assert abs(predict(put,z,m,w)+q-1)<1e-12
        assert abs(predict({**r,"k":100.00000001},z,m,w)-.53)<1e-4
    a=list(range(8));prev=0
    for i in range(-1000,1000):
        p=conditional_cdf(i/50,a);assert prev<=p<=1;prev=p
    for t,x in zip(TAUS,a):assert abs(conditional_cdf(x,a)-t)<1e-12
    print("Quantile monotonicity, knots, complementarity and lower-tail preservation checks passed")
if __name__=="__main__":
    if sys.argv[1:]==["--self-test"]:self_test()
    else:print(json.dumps(run(*sys.argv[1:]),indent=2,allow_nan=False))
