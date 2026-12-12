"""Upper-tail probability research, using saved call replays only.
All evaluation dates/universes have been examined. This is development, not a promotion gate.
All learned maps join at spot, are monotone in strike, and preserve the GARCH lower CDF (up to numerical CDF precision).
"""
import json, math, sys
from collections import defaultdict
from statistics import NormalDist, mean

DTE=(1,4,7,14,30,60,90)
NORMAL=NormalDist()
MODELS=("base_cal","har_cal","mix_cal","base_conditional","direct_tail")
def clip(p):return min(1-1e-8,max(1e-8,p))
def sigmoid(x):
    if x>=0:return 1/(1+math.exp(-min(x,700)))
    e=math.exp(max(x,-700));return e/(1+e)
def logit(p):
    p=clip(p);return math.log(p/(1-p))
def cdf(r,m):return r["p"][m] if r["side"]=="call" else 1-r["p"][m]
def anchor(r):return r["anchor"]["garch"]
def survival(r,m):
    a=r["anchor"][m]
    return min(1.,max(0.,(1-cdf(r,m))/max(1e-12,1-a)))
def hvar(a):
    # Under the archived normal log-return convention, F(0)=Phi(sqrt(V)/2).
    return max(1e-10,4*NORMAL.inv_cdf(min(.999999,max(.500001,a)))**2)
def features(r,m,training=True):
    a=anchor(r);g=hvar(a);v=hvar(r["anchor"]["har"])
    h=math.log(r["dte"]/7)
    h=max(-2.5,min(2.6,h))
    ratio=max(-2.,min(2.,.5*math.log(v/g)))
    vol=max(-2.,min(2.,.5*math.log(g*252/(max(1.,r["dte"]*252/365)))-math.log(.4)))
    if m=="direct_tail":
        x=-math.log(math.log1p((r["k"]-r["spot"])/r["spot"])/math.sqrt(v))
    else:
        if m in ("base_cal","base_conditional"):s=survival(r,"splice_base")
        elif m=="har_cal":s=survival(r,"splice_har")
        else:s=.5*(survival(r,"splice_base")+survival(r,"splice_har"))
        x=logit(s) if training else (math.inf if s>=1 else -math.inf if s<=0 else math.log(s)-math.log1p(-s))
    # Strike enters ONLY in first feature, with positive coefficient.
    # Other features are common to every strike of an origin/horizon.
    return (x,1.,h,ratio,vol)
def prior(m):return [1.5,-.5,0.,0.,0.] if m=="direct_tail" else [1.,0.,0.,0.,0.]
def fit(rows,m):
    w=prior(m);p0=w.copy();data=[]
    for r in rows:
        if r["k"]<=r["spot"]:continue
        if m=="base_conditional" and r["terminal"]<=r["spot"]:continue
        # Continuous distribution approximation to strict call OTM; ties counted as breaches.
        y=int(r["terminal"]>=r["k"])
        mass=1. if m=="base_conditional" else 1-anchor(r)
        data.append((features(r,m),y,mass))
    if len(data)<200:return w
    # Full-batch gradient descent with identity shrinkage and a positive common slope.
    # Optimizes unconditional breach loss except for explicitly conditional challenger.
    n=len(data)
    for i in range(180):
        grad=[.015*(a-b) for a,b in zip(w,p0)]
        for x,y,mass in data:
            s=sigmoid(sum(a*b for a,b in zip(w,x)))
            p=clip(mass*s)
            e=(p-y)*(1-s)/max(1e-8,1-p)
            for j in range(5):grad[j]+=e*x[j]/n
        step=.30/(1+i/90)
        w=[max(-2.,min(2.,a-step*b)) for a,b in zip(w,grad)]
        w[0]=max(.15,w[0])
    return w
def predict(r,m,w):
    # Preserve exact previously evaluated GARCH probability for every lower strike.
    if r["k"]<=r["spot"]:return r["p"]["garch"]
    a=anchor(r)
    q=1-(1-a)*sigmoid(sum(x*b for x,b in zip(features(r,m,training=False),w)))
    return q if r["side"]=="call" else 1-q
def read(path):
    with open(path) as f:
        for line in f:yield json.loads(line)
def loss(p,y):
    p=clip(p);return -math.log(p if y else 1-p),(p-y)**2
def evaluate(rows,params):
    totals=defaultdict(lambda:[0,0.,0.]);daily=defaultdict(lambda:[0,0.,0.]);stress=defaultdict(lambda:[0,0.,0.])
    bands=defaultdict(lambda:[0,0.,0.]);max_diff=0.;n=0
    def add(a,l,b):a[0]+=1;a[1]+=l;a[2]+=b
    for r in rows:
        n+=1;s,d,y=r["side"],r["dte"],r["y"]
        ps={m:r["p"][m] for m in ("baseline","garch","splice_base","splice_shrink","splice_fhs")}
        ps["simple_switch"]=r["p"]["splice_shrink" if d<=7 else "splice_base"]
        for m,w in params.items():
            ps[m]=predict(r,m,w)
            if r["k"]<=r["spot"]:max_diff=max(max_diff,abs(ps[m]-r["p"]["garch"]))
        for m,p in ps.items():
            assert math.isfinite(p) and 0<=p<=1
            l,b=loss(p,y);add(totals[s,d,m],l,b)
            if d in (4,7):
                add(daily[s,m,r["date"],r["ticker"]],l,b)
                if r["shocked"]:add(stress[s,m],l,b)
            if s=="call" and .7<=p<.95:
                a=bands[d,m];a[0]+=1;a[1]+=p;a[2]+=y
    bydate=defaultdict(list)
    for (s,m,d,t),(nn,l,b) in daily.items():bydate[s,m,d].append((l/nn,b/nn))
    weekly=defaultdict(list)
    for (s,m,d),a in bydate.items():weekly[s,m].append(tuple(map(mean,zip(*a))))
    def rank(a):
        if not a:return []
        base=a["baseline"][0]
        return [{"model":m,"ll":round(l,7),"brier":round(b,7),"gain_pct":round(100*(base-l)/base,3)} for m,(l,b) in sorted(a.items(),key=lambda x:x[1][0])]
    return {"rows":n,"max_lower_tail_difference":max_diff,
        "weekly":{s:rank({m:tuple(map(mean,zip(*a))) for (side,m),a in weekly.items() if s==side}) for s in ("call","put")},
        "calls_by_dte":{str(d):rank({m:(l/nn,b/nn) for (s,h,m),(nn,l,b) in totals.items() if s=="call" and h==d}) for d in DTE},
        "shock_weekly":{s:rank({m:(l/nn,b/nn) for (side,m),(nn,l,b) in stress.items() if side==s}) for s in ("call","put")},
        "call_70_95_calibration":{f"{d}/{m}":{"n":nn,"predicted":p/nn,"observed":y/nn} for (d,m),(nn,p,y) in bands.items()}}
def run(original,second):
    train=[r for r in read(original) if r["end"]<="2025-06-30" and r["side"]=="call"]
    if not train:raise ValueError("No matured training calls")
    params={m:fit(train,m) for m in MODELS}
    a=evaluate((r for r in read(original) if r["date"]>"2025-06-30" and r["end"]<="2025-12-31"),params)
    b=evaluate((r for r in read(second) if r["date"]>="2026-01-01"),params)
    return {"warning":"Development on previously examined data; no model promotion. Calls use strict OTM labels, continuous distributions approximate exact ties. No new API requests.","train_call_rows":len(train),"parameters":params,"late_2025":a,"2026":b}
def self_test():
    r={"spot":100.,"k":110.,"dte":7,"side":"call","terminal":120.,"p":{"garch":.8,"splice_base":.85,"splice_har":.86},"anchor":{"garch":.53,"har":.54,"splice_base":.53,"splice_har":.53}}
    for m in MODELS:
        w=prior(m);q=predict(r,m,w)
        put={**r,"side":"put","p":{k:1-v for k,v in r["p"].items()}}
        assert abs(q+predict(put,m,w)-1)<1e-12
        assert predict({**r,"k":90.},m,w)==r["p"]["garch"]
        assert anchor(r)<=q<=1
        x=features(r,m);assert len(x)==5 and all(math.isfinite(z) for z in x)
        # Moneyness increases, conditional survival falls; same origin features.
        r2={**r,"k":120.,"p":{**r["p"],"splice_base":.90,"splice_har":.92}}
        assert predict(r2,m,w)>=q
    print("Upper-tail feature, complementarity, monotonicity and preservation checks passed")
if __name__=="__main__":
    if sys.argv[1:]==["--self-test"]:self_test()
    else:print(json.dumps(run(*sys.argv[1:]),indent=2,allow_nan=False))
