"""SIP-specific retrospective transfer check; no release or cloud mutation.
The original IEX holdout was already examined: SIP over the same dates is
a cross-feed compatibility test, NOT a fresh independent market holdout.
"""
import argparse,json
from pathlib import Path
import numpy as np
from development_v2 import block_ci
CUTOFF="2025-10-20"
HORIZONS=(1,2,5,10,20)
QS=np.array([.1,.5,.9])

def scales(rows,method):
    if method=="garch":v=[r["garchVariance"] for r in rows]
    elif method=="ewma":v=[r["ewmaVariance"] for r in rows]
    elif method=="historical":v=[r["features"]["historicalVol"]**2*r["horizon"]/252 for r in rows]
    else:raise ValueError("Unknown variance")
    return np.array(v,dtype=float)
def eligible(r):
    if r.get("feed")!="sip" or r.get("schema")!=1 or r.get("policy")!="distance-v1":
        raise ValueError("Mixed or unsupported dataset contract")
    nums=[r.get("garchVariance"),r.get("ewmaVariance"),r["features"].get("historicalVol")]
    return all(isinstance(x,(int,float)) and np.isfinite(x) and x>0 for x in nums) and np.isfinite(r["return"]) and np.isfinite(r["variance"]) and r["variance"]>=0
def pin(y,q):
    e=y[:,None]-q
    return np.maximum(QS*e,(QS-1)*e).mean(axis=1)
def evaluate(rows,h):
    train=[r for r in rows if r["end"]<CUTOFF]
    test=[r for r in rows if r["asof"]>=CUTOFF]
    if len(train)<1000 or len(test)<500 or len({r["asof"] for r in test})<100:
        return {"status":"Insufficient data"}
    symbols=sorted({r["ticker"] for r in train})
    y=np.array([r["return"] for r in test]);z=np.array([r["return"] for r in train])
    rv=np.array([r["variance"] for r in test]);dates=[r["asof"] for r in test]
    b=np.quantile(z,QS);baseline=pin(y,np.tile(b,(len(test),1)))
    losses={};vloss={};fits={};metrics={}
    for method in ("garch","ewma","historical"):
        v=scales(test,method)
        fit=np.quantile(z/np.sqrt(scales(train,method)),QS)
        q=np.sqrt(v)[:,None]*fit[None,:]
        covered=(q[:,0]<=y)&(y<=q[:,2])
        losses[method]=pin(y,q);vloss[method]=np.log(v)+rv/v
        fits[method]=fit
        metrics[method]={"coverage":float(covered.mean()),"width":float(np.mean(q[:,2]-q[:,0])),
            "pinball":float(losses[method].mean()),"qlike":float(vloss[method].mean()),
            "medianMAE":float(np.mean(np.abs(y-q[:,1])))}
        if method=="garch":
            per={}
            for ticker in sorted({r["ticker"] for r in test}):
                m=np.array([r["ticker"]==ticker for r in test])
                per[ticker]={"n":int(m.sum()),"coverage":float(covered[m].mean())}
    gains={}
    for key,delta in {"pinballVsUnconditional":baseline-losses["garch"],"pinballVsEWMA":losses["ewma"]-losses["garch"],"pinballVsHistoricalVol":losses["historical"]-losses["garch"],"qlikeVsEWMA":vloss["ewma"]-vloss["garch"],"qlikeVsHistorical":vloss["historical"]-vloss["garch"]}.items():
        gains[key]={"mean":float(delta.mean()),"blockCI95":block_ci(list(zip(dates,delta)),max(20,2*h))}
    return {"status":"Retrospective only","nTrain":len(train),"nTest":len(test),"testDates":len(set(dates)),"symbols":symbols,"metrics":metrics,"gains":gains,
        "baselineCoverage":float(np.mean((b[0]<=y)&(y<=b[2]))),"baselinePinball":float(baseline.mean()),"byTicker":per,
        "calibration":{"q":fits["garch"].tolist(),"b":b.tolist(),"n":len(train)}}

def main():
    p=argparse.ArgumentParser();p.add_argument("dataset");p.add_argument("output");a=p.parse_args()
    rows=[r for l in Path(a.dataset).read_text().splitlines() if l.strip() for r in [json.loads(l)] if eligible(r)]
    report={"status":"SIP_RETROSPECTIVE_ONLY_NOT_APPROVED","cutoff":CUTOFF,"horizons":{}}
    for h in HORIZONS:
        report["horizons"][str(h)]=evaluate([r for r in rows if r["horizon"]==h],h)
    with open(a.output,"x") as f:json.dump(report,f,allow_nan=False)
    print(json.dumps(report,allow_nan=False,separators=(",",":")))
if __name__=="__main__":main()
