"""Offline expanded SEC capture verification and partial filing/financial review.
Never treats uncaptured requests as an actual provider failure or missing data.
"""
import argparse,datetime as dt,json,pathlib,time,hashlib,collections,types,zipfile
from urllib.parse import urlsplit
from compare_phase5 import ExpandedCapture,NEW,ASOF
from sec_fundamentals import normalize
from sec_filing_details import extract_details,verified_index_label_absent,IndexVerifiedLabelAbsent
from reported_q4_eps import recover_q4_eps
from verify_phase9_capture import verified_phase9_capture
from verify_phase10_capture import verified_phase10_capture
from xbrl_fixture import convert
SUPPLEMENT={
 "AAPL.htm":"https://www.sec.gov/Archives/edgar/data/320193/000032019326000024/a8-kex991q4202609262026.htm",
 "CAT.htm":"https://www.sec.gov/Archives/edgar/data/18230/000001823026000052/ex991toformcat3q2026earnin.htm",
 "NEE.htm":"https://www.sec.gov/Archives/edgar/data/753308/000075330826000077/neeq32026exhibit99.htm",
 "PLD-income.htm":"https://www.sec.gov/Archives/edgar/data/1045609/000119312526422375/pld-ex99_1.htm",
 "PLD-EPS.htm":"https://www.sec.gov/Archives/edgar/data/1045609/000119312526422375/pld-ex99_2.htm"}
def supplement(path):
    with zipfile.ZipFile(path) as z:
        if len(z.infolist())!=6 or set(z.namelist())!=set(SUPPLEMENT)|{"manifest.json"} or any(i.file_size>12_000_000 for i in z.infolist()):raise ValueError("supplement inventory")
        rows=json.loads(z.read("manifest.json"))["requests"]
        if len(rows)!=5 or {r["file"] for r in rows}!=set(SUPPLEMENT):raise ValueError("supplement manifest")
        out={}
        for r in rows:
            name=r["file"];raw=z.read(name)
            if r["status"]!="ok" or r["url"]!=SUPPLEMENT[name] or len(raw)!=r["bytes"] or hashlib.sha256(raw).hexdigest()!=r["sha256"]:raise ValueError("supplement proof")
            out[urlsplit(r["url"]).path]=(r,raw)
        return out
def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument("archive",type=pathlib.Path);p.add_argument("output",type=pathlib.Path);p.add_argument("--supplement",type=pathlib.Path);p.add_argument("--phase9-supplement",type=pathlib.Path);p.add_argument("--phase10-supplement",type=pathlib.Path);a=p.parse_args()
    a.output.mkdir(parents=True,exist_ok=True);cap=ExpandedCapture(a.archive)
    results={};extra_files=supplement(a.supplement) if a.supplement else {}
    if a.phase9_supplement:
        fresh=verified_phase9_capture(a.phase9_supplement)
        if set(fresh)&set(extra_files):raise ValueError("duplicate supplemental path")
        extra_files.update(fresh)
    if a.phase10_supplement:
        fresh=verified_phase10_capture(a.phase10_supplement)
        if set(fresh)&set(extra_files):raise ValueError("duplicate supplemental path")
        extra_files.update(fresh)
    try:
        paths={urlsplit(r["url"]).path:r for r in cap.records.values()}
        for sym,cik in NEW.items():
            r={"ticker":sym,"cik":cik,"identity":False,"status":"not_observed","officialChecks":{},"requests":[]};results[sym]=r
            try:sub,*_=cap.get(sym,"submissions")
            except ValueError:continue
            if not any(str(t).upper().replace(".","-")==sym for t in sub.get("tickers",[])):
                r["status"]="identity_mismatch";continue
            r["identity"]=True
            try:facts,*_=cap.get(sym,"companyfacts")
            except ValueError:r["status"]="companyfacts_unavailable";continue
            start=time.perf_counter();core=normalize(facts,sub,sym,cik,asof=ASOF);r["normalizeMs"]=(time.perf_counter()-start)*1000;r["status"]="computed"
            def fetch(path):
                if path in extra_files:
                    r["requests"].append({"path":path,"status":"ok_supplement"});return extra_files[path][1]
                record=paths.get(path)
                state=record.get("status") if record else "not_captured"
                r["requests"].append({"path":path,"status":state})
                if record and state=="ok":return cap.z.read(record["file"])
                if record and record.get("http_status")==404:raise RuntimeError("SEC HTTP 404.")
                idx=paths.get(path.rsplit("/",1)[0]+"/index.json")
                if idx and idx.get("status")=="ok" and verified_index_label_absent(cap.z.read(idx["file"]),path):
                    r["requests"][-1]["status"]="index_verified_absent"
                    raise IndexVerifiedLabelAbsent("Verified same-accession directory absence, not HTTP response")
                raise RuntimeError("SEC capture not available")
            start=time.perf_counter();detail=extract_details(sub,sym,cik,fetch,asof=ASOF);r["filingMs"]=(time.perf_counter()-start)*1000
            q=core.get("quarterly",[])
            annual=core.get("annual",[])
            if annual and any(x.get("end")==annual[0].get("end") and x.get("dilutedEps") is None for x in q):
                extra=recover_q4_eps(sub,sym,cik,annual[0]["end"],fetch,asof=ASOF,core_evidence=core,class_evidence=detail.get("selectedClassAnnualEps"))
                detail["reportedQuarterlyEps"]=extra["reportedQuarterlyEps"];detail["reportedQuarterlyFinancials"]=extra["reportedQuarterlyFinancials"];
                if extra.get("reportedQuarterlyIssuerFcf"):detail["reportedQuarterlyIssuerFcf"]=extra["reportedQuarterlyIssuerFcf"]
                detail["partial"]=detail["partial"] or extra["partial"];detail["limitations"].extend(extra["limitations"])
            # Separate actual official latest-quarter raw XBRL match; no assumed data for IFRS or missing source.
            if q:
                latest=q[0];acc=latest.get("accession")
                files=[(name,row) for name,row in cap.records.items() if name.startswith(f"{sym}/filings/{acc}/") and name.endswith("_htm.xml") and row["status"]=="ok"]
                if len(files)==1:
                    name,record=files[0];raw=cap.z.read(name)
                    tags=set()
                    def collect(proof):
                        if isinstance(proof,dict):
                            if isinstance(proof.get("tag"),str):tags.add(proof["tag"])
                            for x in proof.values():collect(x)
                        elif isinstance(proof,list):
                            for x in proof:collect(x)
                    collect(latest.get("provenance",{}))
                    try:instance=convert(types.SimpleNamespace(read_bytes=lambda:raw),cik,acc,latest["filed"],"10-Q",tags)["facts"]["us-gaap"]
                    except (ValueError,TypeError,KeyError,AttributeError):instance={}
                    def operand(proof,unit):
                        if proof.get("accession")!=acc:return None
                        tag=proof.get("tag")
                        if tag=="NetInterestPlusNoninterestIncome":
                            z=[operand(v,unit) for v in proof.get("components",[])]
                            return sum(z) if len(z)==2 and None not in z else None
                        vals={x["val"] for x in instance.get(tag,{}).get("units",{}).get(unit,[]) if x.get("start")==proof.get("start") and x.get("end")==proof.get("end")}
                        return next(iter(vals)) if len(vals)==1 else None
                    for field in ("revenue","netIncome","dilutedEps"):
                        proof=latest.get("provenance",{}).get(field,{});source=proof.get("facts",[])
                        value=operand(source[0],"USD/shares" if field=="dilutedEps" else "USD") if len(source)==1 else None
                        r["officialChecks"][field]={"value":latest.get(field),"filingValue":value,"status":"unverified" if value is None else "exact_match" if latest.get(field)==value else "different","periodEnd":latest.get("end"),"url":record["url"],"sha256":record["sha256"]}
            r["segmentCount"]=len(detail.get("segments",[]));r["insiderCount"]=len(detail.get("insiders",[]));r["beneficialCount"]=len(detail.get("ownership",{}).get("beneficialHolders",[]));r["earningsCount"]=len(detail.get("earningsEvents",[]));r["partial"]=detail.get("partial",True);r["limits"]=detail.get("limitations",[])
            merged={**core,**{k:detail[k] for k in ("segments","segmentReconciliation","segmentPeriod","segmentStructure","financialHealthEvidence","insiders","ownership","earningsEvents","filings","reportedQuarterlyEps","reportedQuarterlyFinancials","reportedQuarterlyIssuerFcf","latestStatementEvidence","latestHealthEvidence","recognizedBorrowingEvidence","periodDebtEvidence","cashReconciliationEvidence","longTermCarryingEvidence","selectedClassAnnualEps","issuerSecurity","filingFramework") if k in detail},"limitations":[*core.get("limitations",[]),*detail.get("limitations",[])],"fixtureOnly":True,"company":sub.get("name",sym)}
            (a.output/(sym+"-actual-replay.json")).write_text(json.dumps(merged,indent=2,allow_nan=False)+"\n")
        counts=collections.Counter(x["status"] for x in results.values())
        evidence={"asOf":ASOF.isoformat(),"archiveSha256":hashlib.sha256(a.archive.read_bytes()).hexdigest(),"documentStatusCounts":dict(collections.Counter(x["status"] for x in cap.records.values())),"supplementVerified":len(extra_files),"issuerStatusCounts":dict(counts),"issuers":results}
        (a.output/"expanded-validation.json").write_text(json.dumps(evidence,indent=2,allow_nan=False)+"\n")
        print(json.dumps({"issuerStatusCounts":dict(counts),"documentStatusCounts":evidence["documentStatusCounts"]}))
    finally:cap.close()
if __name__=="__main__":main()
