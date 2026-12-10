"""Offline research only. No model promotion, live inference, writes to existing study or cloud calls."""
import argparse
import json
from collections import Counter
from pathlib import Path
import numpy as np
from sklearn.ensemble import HistGradientBoostingClassifier, HistGradientBoostingRegressor
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import log_loss, accuracy_score, mean_pinball_loss
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

HORIZONS=(1,2,5,10,20)
CLASSES=np.arange(3)
def partitions(rows):
    dates=sorted({r["asof"] for r in rows})
    if len(dates)<300: raise ValueError("At least 300 distinct forecast origins required")
    cuts=[dates[int(len(dates)*p)] for p in (.40,.52,.65,.80)]
    def window(lo,hi):
        # Purge labels crossing the next partition, including on the boundary date.
        return np.array([i for i,r in enumerate(rows) if (lo is None or r["asof"]>=lo)
                         and (hi is None or r["end"]<hi)],dtype=int)
    folds=[(window(None,cuts[0]),window(cuts[0],cuts[1])),
           (window(None,cuts[1]),window(cuts[1],cuts[2]))]
    return folds,window(None,cuts[2]),window(cuts[2],cuts[3]),window(cuts[3],None),cuts

def classifier(name):
    if name=="logistic":
        return make_pipeline(SimpleImputer(strategy="median",add_indicator=True,keep_empty_features=True),
                             StandardScaler(),LogisticRegression(C=.3,max_iter=1500))
    if name=="boosting":
        return HistGradientBoostingClassifier(max_iter=100,max_leaf_nodes=15,min_samples_leaf=30,
                                               l2_regularization=3,random_state=17,early_stopping=False)
    raise ValueError(name)

def calibrated(p,t):
    z=np.log(np.clip(p,1e-9,1))/t
    z-=z.max(axis=1,keepdims=True)
    e=np.exp(z)
    return e/e.sum(axis=1,keepdims=True)

def temperature(p,y,classes):
    return float(min(np.geomspace(.5,4,61),key=lambda t:log_loss(y,calibrated(p,t),labels=classes)))

def metrics(y,p,classes):
    truth=(y[:,None]==classes[None,:]).astype(float)
    return {"n":len(y),"logLoss":float(log_loss(y,p,labels=classes)),
            "brier":float(np.mean(np.sum((p-truth)**2,axis=1))),
            "accuracy":float(accuracy_score(y,classes[p.argmax(axis=1)]))}

def enough(y,idx,classes,n=15):
    return len(idx)>0 and all(np.sum(y[idx]==k)>=n for k in classes)

def priors(y,idx,classes):
    p=np.array([np.sum(y[idx]==k)+1 for k in classes],dtype=float)
    return p/p.sum()

def select_direction(X,y,folds,train,cal,test):
    for tr,va in folds:
        if not enough(y,tr,CLASSES) or not enough(y,va,CLASSES):
            return {"status":"Insufficient Evidence","reason":"Sparse classes in development"}
    if not all(enough(y,z,CLASSES) for z in (train,cal,test)):
        return {"status":"Insufficient Evidence","reason":"Sparse classes in final partitions"}
    scores={}
    for name in ("logistic","boosting"):
        scores[name]=float(np.mean([log_loss(y[va],classifier(name).fit(X[tr],y[tr]).predict_proba(X[va]),labels=CLASSES)
                                    for tr,va in folds]))
    winner=min(scores,key=scores.get)
    m=classifier(winner).fit(X[train],y[train])
    t=temperature(m.predict_proba(X[cal]),y[cal],CLASSES)
    p=calibrated(m.predict_proba(X[test]),t)
    base=priors(y,train,CLASSES)
    benchmark=metrics(y[test],np.tile(base,(len(test),1)),CLASSES)
    # Explicitly a research diagnostic, not release approval.
    out={"status":"Research Only","selected":winner,"developmentLogLoss":scores,
         "temperature":t,"test":metrics(y[test],p,CLASSES),"benchmark":benchmark}
    out["calibrationBins"]=[]
    for k,name in enumerate(("bearish","sideways","bullish")):
        bins=[]
        for a in np.arange(0,1,.2):
            mask=(p[:,k]>=a)&((p[:,k]<a+.2) if a<.8 else (p[:,k]<=1))
            if mask.sum(): bins.append({"n":int(mask.sum()),"predicted":float(p[mask,k].mean()),
                                         "observed":float(np.mean(y[test][mask]==k))})
        out["calibrationBins"].append({"class":name,"bins":bins})
    return out

def quantiles(X,y,train,cal,test):
    qs=(.1,.5,.9)
    if min(map(len,(train,cal,test)))<100:return {"status":"Insufficient Evidence"}
    def fit(q):
        return HistGradientBoostingRegressor(loss="quantile",quantile=q,max_iter=100,max_leaf_nodes=15,
            min_samples_leaf=30,l2_regularization=3,early_stopping=False,random_state=17).fit(X[train],y[train])
    models=[fit(q) for q in qs]
    def pred(idx):
        return np.sort(np.column_stack([m.predict(X[idx]) for m in models]),axis=1)
    c,p=pred(cal),pred(test)
    # Split conformal-style widening diagnostic; temporal dependence prevents iid coverage guarantees.
    err=np.maximum(c[:,0]-y[cal],y[cal]-c[:,2])
    correction=max(0.,float(np.quantile(err,min(1.,np.ceil(.8*(len(cal)+1))/len(cal)),method="higher")))
    p[:,0]-=correction;p[:,2]+=correction
    b=np.quantile(y[train],qs)
    def score(a):
        return {"medianMAE":float(np.mean(np.abs(y[test]-a[:,1]))),
                "coverage":float(np.mean((y[test]>=a[:,0])&(y[test]<=a[:,2]))),
                "width":float(np.mean(a[:,2]-a[:,0])),
                "meanPinball":float(np.mean([mean_pinball_loss(y[test],a[:,i],alpha=q) for i,q in enumerate(qs)]))}
    return {"status":"Research Only","calibrationWidening":correction,"test":score(p),
            "benchmark":score(np.tile(b,(len(test),1)))}

def conditional(rows,X,key,train,cal,test):
    y=np.array([r[key] if r[key] is not None else -1 for r in rows])
    tr,ca,te=[idx[y[idx]>=0] for idx in (train,cal,test)]
    cls=np.arange(2)
    if not all(enough(y,z,cls,20) for z in (tr,ca,te)):
        return {"status":"Insufficient Evidence","testedCounts":[len(tr),len(ca),len(te)]}
    m=classifier("logistic").fit(X[tr],y[tr])
    t=temperature(m.predict_proba(X[ca]),y[ca],cls)
    p=calibrated(m.predict_proba(X[te]),t)
    b=priors(y,tr,cls)
    return {"status":"Research Only","temperature":t,"test":metrics(y[te],p,cls),
            "benchmark":metrics(y[te],np.tile(b,(len(te),1)),cls),"definition":"Breach after test, before horizon end"}

def volatility(rows,test):
    # Evaluate both models and a fixed historical-variance baseline on identical rows.
    items=[rows[i] for i in test if all(rows[i].get(k) is not None and rows[i][k]>0
             for k in ("garchVariance","ewmaVariance")) and (rows[i]["features"].get("historicalVol") or 0)>0]
    if not items:return {"status":"Insufficient Evidence"}
    realized=np.array([r["variance"] for r in items])
    forecasts={"garch":np.array([r["garchVariance"] for r in items]),
               "ewma":np.array([r["ewmaVariance"] for r in items]),
               "historical":np.array([r["features"]["historicalVol"]**2*r["horizon"]/252 for r in items])}
    return {"status":"Research Only","n":len(items),"qlike":{k:float(np.mean(np.log(v)+realized/v)) for k,v in forecasts.items()}}

def evaluate(rows):
    rows=sorted(rows,key=lambda r:(r["asof"],r["ticker"]))
    folds,tr,ca,te,cuts=partitions(rows)
    names=sorted(rows[0]["features"])
    if any(sorted(r["features"])!=names for r in rows):raise ValueError("Feature schema mismatch")
    X=np.array([[r["features"][k] if r["features"][k] is not None else np.nan for k in names] for r in rows],dtype=float)
    if np.isinf(X).any():raise ValueError("Infinite features")
    y=np.array([r["direction"] for r in rows],dtype=int)
    returns=np.array([r["return"] for r in rows],dtype=float)
    return {"cuts":cuts,"partitionRows":[len(tr),len(ca),len(te)],
            "partitionDates":[len({rows[i]["asof"] for i in z}) for z in (tr,ca,te)],
            "direction":select_direction(X,y,folds,tr,ca,te),
            "price":quantiles(X,returns,tr,ca,te),
            "volatility":volatility(rows,te),
            "support":conditional(rows,X,"supportBreak",tr,ca,te),
            "resistance":conditional(rows,X,"resistanceBreak",tr,ca,te)}

def main():
    p=argparse.ArgumentParser()
    p.add_argument("dataset")
    p.add_argument("report")
    a=p.parse_args()
    rows=[json.loads(l) for l in Path(a.dataset).read_text().splitlines() if l.strip()]
    if not rows:raise SystemExit("No rows")
    if len({(r["schema"],r["policy"],r["feed"]) for r in rows})!=1 or rows[0]["schema"]!=1:raise ValueError("Mixed contracts")
    keys=[(r["ticker"],r["asof"],r["horizon"]) for r in rows]
    if len(set(keys))!=len(keys) or any(r["end"]<=r["asof"] or r["horizon"] not in HORIZONS for r in rows):raise ValueError("Invalid row chronology")
    report={"status":"RESEARCH_ONLY_NOT_APPROVED","schema":1,"feed":rows[0]["feed"],"policy":rows[0]["policy"],
            "symbols":sorted({r["ticker"] for r in rows}),"rows":len(rows),"horizons":{},
            "limitations":["Retrospective adjusted/corrected bars, not point-in-time archive",
                "Fixed current symbol universe, selection bias possible",
                "Overlapping returns and correlated symbols; confidence intervals not yet implemented",
                "No production release, independent live holdout and consistency checks required"]}
    for h in HORIZONS:
        subset=[r for r in rows if r["horizon"]==h]
        if len({r["asof"] for r in subset})<300:
            report["horizons"][str(h)]={"status":"Insufficient Evidence"}
            continue
        result=evaluate(subset);report["horizons"][str(h)]=result
        print(h,"D",json.dumps(result["direction"],allow_nan=False)[:600],flush=True)
    with open(a.report,"x") as f:json.dump(report,f,indent=2,allow_nan=False)
    print("RESEARCH REPORT COMPLETE — NOT A RELEASE APPROVAL",flush=True)
if __name__=="__main__":main()
