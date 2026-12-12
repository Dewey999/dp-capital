"""Exploratory call-tail comparison. All inputs from already examined universes.
Fit calibration on matured original-universe forecasts through 2025-06-30;
evaluate 2026 confirmation-universe rows as development, never a fresh holdout.
"""
import json, math, sys
from collections import defaultdict
from statistics import mean
from pathlib import Path
import importlib.util

DTE=(1,4,7,14,30,60,90)
BETA=("har","splice_har")
UPPER=("splice_base","splice_har","splice_shrink","splice_fhs")
def load_helper():
    spec=importlib.util.spec_from_file_location("screen",Path(__file__).with_name("score-model-screen.py"))
    m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m);return m
def read(path):
    with open(path) as f:
        for line in f:yield json.loads(line)
def cdf(r,m):return r["p"][m] if r["side"]=="call" else 1-r["p"][m]
def upper(q,a,e):
    if not 0<=q<=1 or not 0<=a<1:return q
    return 1-(1-a)*max(0,min(1,(1-q)/(1-a)))**e
def loss(p,y):
    p=max(1e-6,min(1-1e-6,p))
    return -math.log(p if y else 1-p),(p-y)**2
def fit(train,helper):
    beta={};powers={}
    for d in DTE:
        rows=[r for r in train if r["dte"]==d]
        for m in BETA:
            # Actual CDF event uses <=; continuous probability scores use strict OTM.
            a=[{**r,"side":"call","p":{m:cdf(r,m)},"y":int(r["terminal"]<=r["k"])} for r in rows]
            beta[m,d]=helper.fit(a,m)
        for m in UPPER:
            a=[r for r in rows if r["k"]>r["spot"]]
            def risk(e):
                if not a:return 0
                return mean(loss(upper(cdf(r,m),r["anchor"][m],e),int(r["terminal"]<=r["k"]))[0] for r in a)+.02*(e-1)**2
            powers[m,d]=min((1.,.8,.9,1.1,1.2),key=risk)
    return beta,powers
def evaluate(rows,beta,powers,helper):
    sums=defaultdict(lambda:[0,0.,0.]);daily=defaultdict(lambda:[0,0.,0.]);stress=defaultdict(lambda:[0,0.,0.])
    ties=0;n=0
    def add(a,ll,bs):
        a[0]+=1;a[1]+=ll;a[2]+=bs
    for r in rows:
        n+=1;ties+=r["k"]==r["terminal"]
        s,d,y=r["side"],r["dte"],r["y"]
        ps=dict(r["p"])
        for m in BETA:
            q=helper.mapped(cdf(r,m),beta[m,d]);ps[m+"_beta"]=q if s=="call" else 1-q
        for m in UPPER:
            q=cdf(r,m)
            if r["k"]>r["spot"]:q=upper(q,r["anchor"][m],powers[m,d])
            ps[m+"_uppercal"]=q if s=="call" else 1-q
        for m,p in ps.items():
            assert math.isfinite(p) and 0<=p<=1
            ll,bs=loss(p,y);add(sums[s,d,m],ll,bs)
            if d in (4,7):
                add(daily[s,m,r["date"],r["ticker"]],ll,bs)
                if r["shocked"]:add(stress[s,m],ll,bs)
    dates=defaultdict(list)
    for (s,m,d,t),(n0,l,b) in daily.items():dates[s,m,d].append((l/n0,b/n0))
    models=defaultdict(list)
    for (s,m,d),a in dates.items():models[s,m].append(tuple(map(mean,zip(*a))))
    def ranked(a):
        base=a["baseline"][0]
        return [{"model":m,"logloss":round(l,7),"brier":round(b,7),"gain_pct":round(100*(base-l)/base,3)} for m,(l,b) in sorted(a.items(),key=lambda x:x[1][0])]
    weekly={s:ranked({m:tuple(map(mean,zip(*a))) for (side,m),a in models.items() if s==side}) for s in ("call","put")}
    strata={f"{s}/{d}":ranked({m:(l/n0,b/n0) for (side,h,m),(n0,l,b) in sums.items() if s==side and d==h}) for s in ("call","put") for d in DTE if (s,d,"baseline") in sums}
    shock={s:ranked({m:(l/n0,b/n0) for (side,m),(n0,l,b) in stress.items() if s==side}) for s in ("call","put") if (s,"baseline") in stress}
    return {"rows":n,"exact_strike_ties":ties,"weekly":weekly,"by_dte":strata,"shock_weekly":shock}
def run(train_path,eval_path):
    helper=load_helper()
    train=[r for r in read(train_path) if r["end"]<="2025-06-30"]
    if not train:raise ValueError("Missing training")
    beta,powers=fit(train,helper)
    out=evaluate((r for r in read(eval_path) if r["date"]>="2026-01-01"),beta,powers,helper)
    return {"warning":"Development only; all securities and dates previously examined. No fresh validation or production promotion.",
      "train_rows":len(train),"beta":{f"{m}/{d}":w for (m,d),w in beta.items()},
      "upper_powers":{f"{m}/{d}":w for (m,d),w in powers.items()},**out}
if __name__=="__main__":
    if sys.argv[1:]==["--self-test"]:
        for e in (.8,1.,1.2):
            assert abs(upper(.6,.6,e)-.6)<1e-12
            assert upper(.9,.6,e)>upper(.7,.6,e)
            assert upper(1.,.6,e)==1.
        print("Anchored upper-tail calibration checks passed")
    else:print(json.dumps(run(*sys.argv[1:]),indent=2,allow_nan=False))
