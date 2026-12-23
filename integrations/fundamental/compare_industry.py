"""Matched SEC financial accounting comparison across five frozen versions.
Review-only, verified owner public captures; no live network or raw extraction."""
import sys, json, hashlib, datetime as dt, time, statistics, argparse
from pathlib import Path
BASE=Path(__file__).resolve().parent
import compare_sec_versions as earlier

OLD={"NVDA":1045810,"SPCX":1181412,"TSLA":1318605,"GOOGL":1652044,"SOFI":1818874}
BROAD={"JPM":19617,"XOM":34088,"WMT":104169,"COST":909832,"MSFT":789019,"UNH":731766,"JNJ":200406,"RDDT":1713445}
CURRENT={**BROAD,"XOM":2115436}
ASOF=dt.date(2026,12,23)
FIELDS=("revenue","netIncome","dilutedEps","fcf")

def call(name,modules,f,s,symbol,cik):
    return earlier.legacy_adapter(f,s,cik) if name=="archived" else modules[name].normalize(f,s,symbol,cik,asof=ASOF)

def compact(result,legacy=False):
    if legacy:
        q=result.get("quarterly",{})
        return {"latest":{k:(q.get(k,[None])[0] if q.get(k) else None) for k in FIELDS}}
    q=result["quarterly"];a=result["annual"]
    keys=("start","end",*FIELDS)
    qends={r["end"] for r in a}
    return {"latest":{k:q[0].get(k) for k in keys} if q else None,
            "quarters":[{k:r.get(k) for k in keys} for r in q],
            "annual":[{k:r.get(k) for k in keys} for r in a],
            "q4":[{k:r.get(k) for k in keys} for r in q if r["end"] in qends],
            "ttm":{k:v for k,v in result.get("ttm",{}).items() if k!="provenance"},
            "health":{k:v for k,v in result.get("health",{}).items() if k!="provenance"},
            "latestYoY":q[0].get("yoyComparisons",q[0].get("yoy")) if q else None,
            "latestProvenance":q[0].get("provenance",{}) if q else None,
            "profile":result.get("profile"),"limitations":result.get("limitations",[])}

def run_capture(path,mapping,modules,results):
    earlier.UNIVERSE=mapping
    capture=earlier.OwnerCapture(path)
    try:
        for symbol,cik in mapping.items():
            f,fh,fb,ft=capture.get(symbol,"companyfacts")
            s,sh,sb,st=capture.get(symbol,"submissions")
            current_cik=OLD.get(symbol,CURRENT.get(symbol))
            current_symbol=any(symbol.replace(".","-")==v.upper().replace(".","-") for v in s.get("tickers",[]) if isinstance(v,str))
            verified_current=cik==current_cik and current_symbol
            key=symbol if verified_current else symbol+"_predecessor_or_unverified"
            earlier.restrict(f,s)
            result={"status":"measured_current" if verified_current else "measured_rejected_predecessor_or_unverified",
                    "metadata":{"cik":cik,"currentCik":current_cik,"issuer":s.get("name"),"tickers":s.get("tickers"),"sic":s.get("sic"),
                                "factsSHA256":fh,"submissionsSHA256":sh,"factsBytes":fb,"submissionsBytes":sb,
                                "captureNetworkElapsedMs":{"facts":ft,"submissions":st}},"versions":{}}
            for ver in ("archived","phase1","phase2","phase3","phase4"):
                times=[]
                out=call(ver,modules,f,s,symbol,cik)
                for _ in range(5):
                    started=time.perf_counter();call(ver,modules,f,s,symbol,cik);times.append((time.perf_counter()-started)*1000)
                result["versions"][ver]={"counts":earlier.standard_counts(out,ver=="archived"),"values":compact(out,ver=="archived"),
                                         "normalization_median_ms":statistics.median(times),"n":len(times)}
            results[key]=result
    finally:capture.close()

def main():
    p=argparse.ArgumentParser(description=__doc__)
    for item in ('owner','industry','xom','legacy','phase1','phase2','phase3','output'):
        p.add_argument('--'+item,type=Path,required=True)
    args=p.parse_args()
    earlier.LEGACY_PATH=args.legacy.resolve()
    SOURCES={k:getattr(args,k).resolve() for k in ('phase1','phase2','phase3')}
    SOURCES['phase4']=BASE/'sec_fundamentals.py'
    modules={name:earlier.module(name+"-frozen",path) for name,path in SOURCES.items()}
    result={}
    old,broad,successor=args.owner,args.industry,args.xom
    run_capture(old,OLD,modules,result);run_capture(broad,BROAD,modules,result)
    run_capture(successor,{"XOM":2115436},modules,result)
    included=[r for r in result.values() if r["status"]=="measured_current"]
    aggregates={}
    for ver in ("archived","phase1","phase2","phase3","phase4"):
        counts=included[0]["versions"][ver]["counts"]
        aggregates[ver]={group:{metric:sum(r["versions"][ver]["counts"][group][metric] for r in included) for metric in keys} for group,keys in counts.items()}
    out={"asOf":ASOF.isoformat(),"sourceSHA256":{"archived":hashlib.sha256(earlier.LEGACY_PATH.read_bytes()).hexdigest(),**{k:hashlib.sha256(p.read_bytes()).hexdigest() for k,p in SOURCES.items()}},
         "captureSHA256":{"prior5":hashlib.sha256(old.read_bytes()).hexdigest(),"broader":hashlib.sha256(broad.read_bytes()).hexdigest(),
                          "xomSuccessor":hashlib.sha256(successor.read_bytes()).hexdigest()},
         "currentIssuerCount":len(included),"rejectedIssuerCount":len(result)-len(included),"aggregates":aggregates,"issuers":result}
    args.output.write_text(json.dumps(out,indent=2,allow_nan=False)+"\n")
    print("Current valid",len(included),"rejected",len(result)-len(included))
    print(json.dumps(aggregates,indent=2))
if __name__=="__main__":main()
