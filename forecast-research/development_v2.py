"""Development-only alternatives. The previously inspected final test period is never scored here."""
import argparse,json
from pathlib import Path
import numpy as np
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.metrics import mean_pinball_loss

CUTOFF="2025-10-20"  # Earliest original final-test start among all horizons.
HORIZONS=(1,2,5,10,20)
FEATURES=("atr","rsi","macdHist","sma20","sma50","ret1","ret5","ret20",
          "relativeVolume","relativeSpy20","relativeQqq20","spy5","qqq5",
          "support_distance","resistance_distance","support_strength","resistance_strength",
          "highSwing","lowSwing")
QS=(.1,.5,.9)

def split(rows):
    days=sorted({r["asof"] for r in rows})
    if len(days)<300:raise ValueError("Insufficient development dates")
    cuts=[days[int(len(days)*f)] for f in (.40,.55,.70,.85)]+[CUTOFF]
    for lo,hi in zip(cuts,cuts[1:]):
        train=[r for r in rows if r["end"]<lo]
        val=[r for r in rows if lo<=r["asof"] and r["end"]<hi]
        if len(train)<100 or len(val)<100:raise ValueError("Insufficient fold")
        yield train,val

def matrix(rows):
    return np.array([[r["features"].get(k) if r["features"].get(k) is not None else np.nan
                      for k in FEATURES] for r in rows],dtype=float)

def returns(rows):return np.array([r["return"] for r in rows],dtype=float)
def scale(rows,method):
    if method=="garch":v=[r.get("garchVariance") for r in rows]
    elif method=="ewma":v=[r.get("ewmaVariance") for r in rows]
    else:v=[(r["features"].get("historicalVol") or 0)**2*r["horizon"]/252 for r in rows]
    a=np.array(v,dtype=float)
    if not np.all(np.isfinite(a)&(a>0)):raise ValueError("Nonpositive or missing scale")
    return np.sqrt(a)

def distribution(train,val,method):
    """One return distribution gives both direction and interval; no conflicting independent targets."""
    y=returns(train)
    if method=="unconditional":
        z=y;vs=np.ones(len(val))
    else:
        z=y/scale(train,method);vs=scale(val,method)
    z=np.sort(z)
    threshold=np.array([r["threshold"] for r in val])/vs
    n=len(z)
    # Strict bearish/bullish definitions and Laplace smoothing.
    low=np.searchsorted(z,-threshold,side="left")
    high=n-np.searchsorted(z,threshold,side="right")
    p=np.column_stack((low,n-low-high,high))+1
    p=p/(n+3)
    q=vs[:,None]*np.quantile(z,QS)[None,:]
    return p,q

def priors(train,val,local=False,key="direction",classes=3):
    y=np.array([r[key] for r in train],int)
    counts=np.bincount(y,minlength=classes)+1
    pooled=counts/counts.sum()
    if not local:return np.tile(pooled,(len(val),1))
    by={}
    for r in train:by.setdefault(r["ticker"],[]).append(r[key])
    return np.array([(np.bincount(by.get(r["ticker"],[]),minlength=classes)+100*pooled)/
                     (len(by.get(r["ticker"],[]))+100) for r in val])

def logistic(train,val,key="direction",classes=3):
    y=np.array([r[key] for r in train],int)
    if len(set(y))!=classes:return priors(train,val,key=key,classes=classes)
    model=make_pipeline(SimpleImputer(strategy="median",keep_empty_features=True),
                        StandardScaler(),LogisticRegression(C=.01,max_iter=1500))
    model.fit(matrix(train),y)
    # Predeclared shrinkage toward training-only priors; not fitted on validation.
    return .5*model.predict_proba(matrix(val))+.5*priors(train,val,key=key,classes=classes)

def log_losses(y,p):return -np.log(np.clip(p[np.arange(len(y)),y],1e-12,1))
def pin_losses(y,q):
    e=y[:,None]-q
    a=np.array(QS)
    return np.mean(np.maximum(a*e,(a-1)*e),axis=1)

def block_ci(records,block):
    # Cluster all symbols on a date; do not count correlated rows as independent.
    by={}
    for day,delta in records:by.setdefault(day,[]).append(delta)
    a=np.array([np.mean(by[d]) for d in sorted(by)])
    if len(a)<2*block:return None
    rng=np.random.default_rng(20261210)
    starts=rng.integers(0,len(a)-block+1,size=(1500,int(np.ceil(len(a)/block))))
    idx=(starts[:,:,None]+np.arange(block)).reshape(1500,-1)[:,:len(a)]
    sims=a[idx].mean(axis=1)
    return [float(x) for x in np.quantile(sims,[.025,.975])]

def summarize(records,h):
    out={}
    for name,items in records.items():
        days={d for d,_ in items}
        out[name]={"n":len(items),"dates":len(days),"meanGain":float(np.mean([v for _,v in items])),
                   "blockCI95":block_ci(items,max(20,2*h))}
    return out

def evaluate(rows,h):
    stores={k:{} for k in ("direction","price","volatility","support","resistance")}
    coverage={}
    def add(kind,name,val,gain):
        stores[kind].setdefault(name,[]).extend(zip([r["asof"] for r in val],map(float,gain)))
    folds=[]
    for tr,va in split(rows):
        folds.append({"trainEnd":max(r["end"] for r in tr),"validationStart":min(r["asof"] for r in va),
                      "validationEnd":max(r["end"] for r in va),"n":len(va)})
        y=np.array([r["direction"] for r in va])
        r=returns(va)
        base=log_losses(y,priors(tr,va))
        _,bq=distribution(tr,va,"unconditional")
        bp=pin_losses(r,bq)
        for name,p in (("tickerPrior",priors(tr,va,True)),("smallLogistic",logistic(tr,va))):
            add("direction",name,va,base-log_losses(y,p))
        for method in ("unconditional","historical","garch","ewma"):
            p,q=distribution(tr,va,method)
            add("direction",method,va,base-log_losses(y,p))
            add("price",method,va,bp-pin_losses(r,q))
            coverage.setdefault(method,[]).extend(zip((r>=q[:,0])&(r<=q[:,2]),q[:,2]-q[:,0],np.abs(r-q[:,1])))
        rv=np.array([r["variance"] for r in va])
        bv=scale(va,"historical")**2
        bl=np.log(bv)+rv/bv
        for method in ("garch","ewma"):
            v=scale(va,method)**2
            add("volatility",method,va,bl-(np.log(v)+rv/v))
        for kind,key in (("support","supportBreak"),("resistance","resistanceBreak")):
            a=[r for r in tr if r[key] is not None];b=[r for r in va if r[key] is not None]
            if not a or not b:continue
            y=np.array([r[key] for r in b]);base=log_losses(y,priors(a,b,key=key,classes=2))
            for name,p in (("tickerPrior",priors(a,b,True,key,2)),("smallLogistic",logistic(a,b,key,2))):
                add(kind,name,b,base-log_losses(y,p))
    return {"folds":folds,**{k:summarize(v,h) for k,v in stores.items()},
            "priceDiagnostics":{k:dict(zip(("coverage","width","medianMAE"),map(float,np.mean(v,axis=0)))) for k,v in coverage.items()}}

def main():
    p=argparse.ArgumentParser();p.add_argument("dataset");p.add_argument("report");a=p.parse_args()
    rows=[json.loads(l) for l in Path(a.dataset).read_text().splitlines() if l.strip()]
    if len({(r["schema"],r["policy"],r["feed"]) for r in rows})!=1:raise ValueError("Mixed contracts")
    out={"status":"DEVELOPMENT_ONLY_NOT_APPROVED","excludedFrom":CUTOFF,"horizons":{}}
    for h in HORIZONS:
        subset=[r for r in rows if r["horizon"]==h and r["end"]<CUTOFF and
                all(r.get(k) is not None and r[k]>0 for k in ("garchVariance","ewmaVariance")) and
                (r["features"].get("historicalVol") or 0)>0]
        out["horizons"][str(h)]=evaluate(subset,h)
        print(h,"D",json.dumps({k:out["horizons"][str(h)][k] for k in ("direction","price","volatility")}),flush=True)
    with open(a.report,"x") as f:json.dump(out,f,indent=2,allow_nan=False)
if __name__=="__main__":main()
