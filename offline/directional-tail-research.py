"""Research-only directional upper-tail calibration on existing archived forecasts.
Features use only completed bars at/before the origin. No network, no live code.
All dates and securities have been examined; results are development evidence.
"""
import json, math, sys
from collections import defaultdict
from statistics import mean
from pathlib import Path
import importlib.util

def load():
    spec=importlib.util.spec_from_file_location("upper",Path(__file__).with_name("upper-tail-research.py"))
    m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m);return m
U=load()
DTE=(1,4,7,14,30,60,90)
SPECS={"base_clock":("splice_base",False),"base_context":("splice_base",True),
       "har_context":("splice_har",True),"shrink_context":("splice_shrink",True),
       "mix_context":("mix",True)}
def bound(x):return max(-3.,min(3.,x))
def read(path):
    with open(path) as f:
        for line in f:yield json.loads(line)
def history(path):
    return {x["ticker"]:x["bars"] for x in json.load(open(path))}
def context(bars,benchmark):
    assert len(bars)>=61 and len(benchmark)>=61 and bars[-1]["date"]==benchmark[-1]["date"]
    b=bars[-61:];q=benchmark[-61:]
    assert [x["date"] for x in b]==[x["date"] for x in q]
    r=[math.log(y["close"]/x["close"]) for x,y in zip(b,b[1:])]
    market=[math.log(y["close"]/x["close"]) for x,y in zip(q,q[1:])]
    rms=math.sqrt(max(1e-10,mean(x*x for x in r)))
    recent=math.sqrt(max(1e-10,mean(x*x for x in r[-10:])))
    up=sum(max(0.,x)**2 for x in r[-20:]);down=sum(min(0.,x)**2 for x in r[-20:])
    gaps=[math.log(y["open"]/x["close"]) for x,y in zip(b,b[1:])]
    vol_now=mean(x["volume"] for x in b[-5:]);vol_old=mean(x["volume"] for x in b[-60:-5])
    # Fixed dimensionless features; no statistics from future observations.
    return tuple(map(bound,(
        sum(r[-5:])/(rms*math.sqrt(5)),
        sum(r[-20:])/(rms*math.sqrt(20)),
        sum(x-y for x,y in zip(r[-20:],market[-20:]))/(rms*math.sqrt(20)),
        (up-down)/max(1e-10,up+down),
        sum(gaps[-10:])/(rms*math.sqrt(10)),
        math.log(recent/rms),
        math.log(max(1.,vol_now)/max(1.,vol_old)),
    )))
def enriched(metrics,panel,market):
    bars=history(panel);bench=history(market)["SPY"]
    indexes={t:{b["date"]:i for i,b in enumerate(v)} for t,v in bars.items()}
    bi={b["date"]:i for i,b in enumerate(bench)}
    cache={}
    for r in read(metrics):
        t,d=r["ticker"],r["date"];key=t,d
        if key not in cache:
            i=indexes[t][d];j=bi[d]
            assert bars[t][i]["close"]==r["spot"]
            # Previous replay required at least 200 valid consecutive bars.
            # Only the latest 61 are used here, even for trimmed histories.
            cache[key]=context(bars[t][max(0,i-60):i+1],bench[max(0,j-60):j+1])
        yield r,cache[key]
def features(r,z,kind):
    h=bound(math.log(r["dte"]/7))
    if kind:
        # Two predeclared horizon interactions, no strike-dependent features.
        return (1.,h,*z,h*z[1]/3,h*z[5]/3)
    return (1.,h)
def survival(r,base):
    if base=="mix":return .5*(U.survival(r,"splice_base")+U.survival(r,"splice_har"))
    return U.survival(r,base)
def fit(rows,base,kind):
    prior=[0.]*(11 if kind else 2);w=prior.copy()
    data=[]
    for r,z in rows:
        if r["side"]!="call" or r["k"]<=r["spot"]:continue
        s=survival(r,base)
        data.append((U.logit(s),features(r,z,kind),1-U.anchor(r),1-r["y"]))
    if len(data)<200:return w
    n=len(data)
    # Regularize towards the unmodified reference upper tail.
    # Offset slope is fixed at one, so monotonicity is guaranteed.
    for i in range(100):
        grad=[.04*a for a in w]
        for off,x,mass,y in data:
            s=U.sigmoid(off+sum(a*b for a,b in zip(w,x)))
            p=mass*s
            e=(p-y)*(1-s)/max(1e-8,1-p)
            for j,v in enumerate(x):grad[j]+=e*v/n
        step=.35/(1+i/50)
        w=[max(-1.,min(1.,a-step*b)) for a,b in zip(w,grad)]
    return w
def predict(r,z,base,kind,w):
    if r["k"]<=r["spot"]:return r["p"]["garch"]
    s=survival(r,base)
    if 0<s<1:s=U.sigmoid(math.log(s)-math.log1p(-s)+sum(a*b for a,b in zip(w,features(r,z,kind))))
    q=1-(1-U.anchor(r))*s
    return q if r["side"]=="call" else 1-q
def evaluate(rows,params):
    totals=defaultdict(lambda:[0,0.,0.]);weekly=defaultdict(lambda:[0,0.,0.]);stress=defaultdict(lambda:[0,0.,0.])
    bands=defaultdict(lambda:[0,0.,0.]);n=0;diff=0.
    def add(a,p,y):
        l,b=U.loss(p,y);a[0]+=1;a[1]+=l;a[2]+=b
    for r,z in rows:
        n+=1;s,d,y=r["side"],r["dte"],r["y"]
        ps={m:r["p"][m] for m in ("baseline","garch","splice_base","splice_shrink","splice_fhs")}
        ps["simple_switch"]=r["p"]["splice_shrink" if d<=7 else "splice_base"]
        for m,(base,kind,w) in params.items():
            ps[m]=predict(r,z,base,kind,w)
            if r["k"]<=r["spot"]:diff=max(diff,abs(ps[m]-r["p"]["garch"]))
        for m,p in ps.items():
            assert math.isfinite(p) and 0<=p<=1
            add(totals[s,d,m],p,y)
            if d in (4,7):
                add(weekly[s,m,r["date"],r["ticker"]],p,y)
                if r["shocked"]:add(stress[s,m],p,y)
            if s=="call" and .7<=p<.95:
                a=bands[d,m];a[0]+=1;a[1]+=p;a[2]+=y
    dates=defaultdict(list)
    for (s,m,d,t),(nn,l,b) in weekly.items():dates[s,m,d].append((l/nn,b/nn))
    models=defaultdict(list)
    for (s,m,d),a in dates.items():models[s,m].append(tuple(map(mean,zip(*a))))
    def rank(a):
        if not a:return []
        base=a["baseline"][0]
        return [{"model":m,"logloss":round(l,8),"brier":round(b,8),"gain_pct":round(100*(base-l)/base,3)} for m,(l,b) in sorted(a.items(),key=lambda x:x[1][0])]
    return {"rows":n,"max_lower_tail_difference":diff,
      "weekly":{s:rank({m:tuple(map(mean,zip(*a))) for (side,m),a in models.items() if side==s}) for s in ("call","put")},
      "calls_by_dte":{str(d):rank({m:(l/nn,b/nn) for (s,h,m),(nn,l,b) in totals.items() if s=="call" and h==d}) for d in DTE},
      "shock_weekly":{s:rank({m:(l/nn,b/nn) for (side,m),(nn,l,b) in stress.items() if side==s}) for s in ("call","put")},
      "shock_call_counts":{m:a[0] for (s,m),a in stress.items() if s=="call"},
      "call_70_95_calibration":{f"{d}/{m}":{"n":nn,"predicted":p/nn,"observed":y/nn} for (d,m),(nn,p,y) in bands.items()}}
def run(a,b,h1,h2):
    train=[(r,z) for r,z in enriched(a,h1,h1) if r["end"]<="2025-06-30" and r["side"]=="call"]
    assert train
    params={m:(base,kind,fit(train,base,kind)) for m,(base,kind) in SPECS.items()}
    out={"warning":"Exploratory development only. No new API requests or production changes. Market dates overlap; no independent validation.","train_call_rows":len(train),"parameters":params}
    out["late_2025"]=evaluate(((r,z) for r,z in enriched(a,h1,h1) if r["date"]>"2025-06-30" and r["end"]<="2025-12-31"),params)
    out["2026"]=evaluate(((r,z) for r,z in enriched(b,h2,h1) if r["date"]>="2026-01-01"),params)
    return out
def self_test():
    bars=[{"date":str(i),"open":100+i,"close":100+i,"volume":1000+i} for i in range(61)]
    z=context(bars,bars);assert len(z)==7 and z[2]==0 and all(math.isfinite(x) for x in z)
    r={"side":"call","spot":100.,"k":110.,"dte":7,"p":{"garch":.8,"splice_base":.85,"splice_har":.86,"splice_shrink":.84},"anchor":{"garch":.53,"splice_base":.53,"splice_har":.53,"splice_shrink":.53}}
    for base,kind in SPECS.values():
        w=[.1]*(11 if kind else 2)
        q=predict(r,z,base,kind,w);assert .53<=q<=1
        r2={**r,"k":120.,"p":{k:v+.04 for k,v in r["p"].items()}}
        assert predict(r2,z,base,kind,w)>=q
        assert predict({**r,"k":90.},z,base,kind,w)==.8
        put={**r,"side":"put","p":{k:1-v for k,v in r["p"].items()}}
        assert abs(q+predict(put,z,base,kind,w)-1)<1e-12
    print("Causal feature, lower-tail preservation and monotonicity checks passed")
if __name__=="__main__":
    if sys.argv[1:]==["--self-test"]:self_test()
    else:print(json.dumps(run(*sys.argv[1:]),indent=2,allow_nan=False))
