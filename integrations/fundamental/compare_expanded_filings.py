"""Matched expanded-capture filing replay, independent of production or provider network."""
import argparse,collections,importlib,json,pathlib,sys,time,statistics
from urllib.parse import urlsplit
from compare_phase5 import ExpandedCapture,NEW,ASOF

MODULES=("sec_filing_details","filing_extract","beneficial_extract","earnings_enrichment","financial_health_evidence")
def run(path,dirs):
    cap=ExpandedCapture(path);paths={urlsplit(r["url"]).path:r for r in cap.records.values()}
    results={}
    try:
        for version,root in dirs.items():
            root=str(root.resolve());sys.path.insert(0,root)
            saved={k:sys.modules.pop(k,None) for k in MODULES}
            try:
                adapter=importlib.import_module("sec_filing_details")
                output={};results[version]=output
                for ticker,cik in NEW.items():
                    sub,*_=cap.get(ticker,"submissions")
                    calls=[]
                    def fetch(path):
                        record=paths.get(path)
                        state=record.get("status") if record else "not_captured"
                        calls.append([path,state])
                        if record and state=="ok":return cap.z.read(record["file"])
                        if record and record.get("http_status")==404:raise RuntimeError("SEC HTTP 404.")
                        idx=paths.get(path.rsplit("/",1)[0]+"/index.json")
                        if version=="phase5-index-witness" and idx and idx.get("status")=="ok" and hasattr(adapter,"verified_index_label_absent") and adapter.verified_index_label_absent(cap.z.read(idx["file"]),path):
                            calls[-1][1]="index_verified_absent"
                            raise adapter.IndexVerifiedLabelAbsent("Verified index absence; no HTTP response")
                        raise RuntimeError("Capture did not request this path")
                    start=time.perf_counter()
                    try:r=adapter.extract_details(sub,ticker,cik,fetch,asof=ASOF)
                    except (ValueError,TypeError,KeyError,AttributeError,RuntimeError) as exc:
                        output[ticker]={"status":"withheld_or_error","type":type(exc).__name__};continue
                    period=r.get("segmentPeriod") or {}
                    output[ticker]={"status":"computed","segments":r.get("segments",[]),"segmentPeriod":period,"segmentReconciliation":r.get("segmentReconciliation"),"segmentStructure":r.get("segmentStructure"),
                        "insiders":len(r.get("insiders",[])),"beneficial":len(r.get("ownership",{}).get("beneficialHolders",[])),"earningsDates":len(r.get("earningsEvents",[])),"partial":r.get("partial"),"limitations":r.get("limitations",[]),"capturedRequests":sum(x[1]=="ok" for x in calls),"notCaptured":sum(x[1]=="not_captured" for x in calls),"calls":calls,"elapsedMs":(time.perf_counter()-start)*1000}
            finally:
                sys.path.remove(root)
                for k,value in saved.items():
                    if value is None:sys.modules.pop(k,None)
                    else:sys.modules[k]=value
        summaries={}
        for version,rows in results.items():
            allrows=[v for v in rows.values() if v["status"]=="computed"]
            summaries[version]={"issuersComputed":len(allrows),"nonemptyAllocations":sum(bool(r["segments"]) for r in allrows),"structureOnly":sum(bool(r["segmentStructure"]) and not r["segments"] for r in allrows),"insiderRows":sum(r["insiders"] for r in allrows),"beneficialRows":sum(r["beneficial"] for r in allrows),"earningsDates":sum(r["earningsDates"] for r in allrows),"requestedCaptured":sum(r["capturedRequests"] for r in allrows),"requestedNotCaptured":sum(r["notCaptured"] for r in allrows),"partial":sum(bool(r["partial"]) for r in allrows),"medianReplayMs":statistics.median(r["elapsedMs"] for r in allrows) if allrows else None}
        return {"summary":summaries,"issuers":results,"note":"Nonempty allocations are emitted by versions, not all independently validated. All versions use exactly same captured documents; unrequested paths are unmeasured and partial flags reflect bounded capture."}
    finally:cap.close()
if __name__=="__main__":
    p=argparse.ArgumentParser(description=__doc__);p.add_argument("--archive",type=pathlib.Path,required=True);p.add_argument("--output",type=pathlib.Path,required=True)
    for v in ("phase2","phase3","phase4","phase5"):p.add_argument("--"+v,type=pathlib.Path,required=True)
    a=p.parse_args();r=run(a.archive,{**{v:getattr(a,v) for v in ("phase2","phase3","phase4","phase5")},"phase5-index-witness":a.phase5});a.output.write_text(json.dumps(r,indent=2,allow_nan=False)+"\n");print(json.dumps(r["summary"],indent=2))
