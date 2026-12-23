"""OFFLINE five-company comparison. Execute identical captured SEC payloads
through exact archived parser and frozen Phase1/2/3 adapters. No network."""
import argparse
import datetime as dt
import hashlib
import importlib.util
import json
import math
from pathlib import Path
import re
import statistics
import sys
import time
import types
import zipfile
from pathlib import PurePosixPath
from unittest.mock import patch

BASE=Path(__file__).resolve().parent
UNIVERSE={"NVDA":1045810,"SPCX":1181412,"TSLA":1318605,"GOOGL":1652044,"SOFI":1818874}
RELEASES={
 "NVDA":("000104581026000019","q4fy26pr.htm",dt.date(2026,1,25),1.76),
 "TSLA":("000162828026003837","exhibit991.htm",dt.date(2025,12,31),0.24),
 "GOOGL":("000165204426000012","googexhibit991q42025.htm",dt.date(2025,12,31),2.82),
 "SOFI":("000181887426000008","a2025q4earningsrelease.htm",dt.date(2025,12,31),0.13)
}
FIELDS=("revenue","netIncome","dilutedEps","fcf")
TTM=("revenue","netIncome","fcf","grossMargin","operatingMargin","netMargin","fcfMargin")
HEALTH=("cash","debt","netCash","currentRatio","debtEquity")
ASOF=dt.date(2026,12,23)

def module(name,path):
    spec=importlib.util.spec_from_file_location(name,path)
    target=importlib.util.module_from_spec(spec);spec.loader.exec_module(target)
    return target

def read_payload(path,cik):
    raw=path.read_bytes()
    if len(raw)>40_000_000: raise ValueError("oversize payload")
    data=json.loads(raw)
    if not isinstance(data,dict) or str(data.get("cik","")).lstrip("0")!=str(cik): raise ValueError("issuer mismatch")
    return data,hashlib.sha256(raw).hexdigest(),len(raw)

class OwnerCapture:
    """Bounded verified ZIP reader. No extraction and no arbitrary path access."""
    def __init__(self,path):
        self.z=zipfile.ZipFile(path)
        try:
            infos=self.z.infolist()
            if len(infos)>100 or sum(x.file_size for x in infos)>300_000_000:
                raise ValueError("capture archive size limit exceeded")
            names=[x.filename for x in infos]
            if len(set(names))!=len(names): raise ValueError("duplicate archive entry")
            for info in infos:
                parts=PurePosixPath(info.filename).parts
                if (not parts or any(x in (".","..") for x in parts) or info.filename.startswith("/") or
                    "\\" in info.filename or info.is_dir() or info.file_size>25_000_000 or (info.flag_bits&1)):
                    raise ValueError("unsafe archive filename/size")
            self.manifest=json.loads(self.z.read("manifest.json"))
            if self.manifest.get("symbols")!=UNIVERSE: raise ValueError("unexpected universe")
            self.records={}
            for r in self.manifest.get("requests",[]):
                file=r.get("file"); symbol=r.get("symbol")
                if symbol not in UNIVERSE or not isinstance(file,str) or not file.startswith(symbol+"/"):
                    raise ValueError("manifest scope mismatch")
                if file in self.records: raise ValueError("duplicate manifest entry")
                self.records[file]=r
            expected={"manifest.json"}|{name for name,r in self.records.items() if r.get("status")=="ok"}
            if set(names)!=expected: raise ValueError("archive entries differ from manifest successes")
            # Independently verify all successful payloads, including filing details
            # not used by this financial statement comparison.
            for name,r in self.records.items():
                symbol=r["symbol"];cik=UNIVERSE[symbol];parts=name.split("/")
                if len(parts)==2 and parts[1] in ("companyfacts.json","submissions.json"):
                    section="api/xbrl/companyfacts" if parts[1]=="companyfacts.json" else "submissions"
                    expected_url=f"https://data.sec.gov/{section}/CIK{cik:010d}.json"
                elif len(parts)==4 and parts[1]=="filings" and re.fullmatch(r"\d{10}-\d{2}-\d{6}",parts[2]) and re.fullmatch(r"[A-Za-z0-9_.-]+",parts[3]):
                    expected_url=f"https://www.sec.gov/Archives/edgar/data/{cik}/{parts[2].replace('-','')}/{parts[3]}"
                elif len(parts)==3 and parts[1]=="official-release" and symbol in RELEASES and parts[2]==RELEASES[symbol][1]:
                    expected_url=f"https://www.sec.gov/Archives/edgar/data/{cik}/{RELEASES[symbol][0]}/{parts[2]}"
                else: raise ValueError("unexpected owner capture path")
                if r.get("url")!=expected_url: raise ValueError("manifest SEC source URL mismatch")
                timing=r.get("elapsed_ms")
                if type(timing) not in (float,int) or not math.isfinite(timing) or timing<0:raise ValueError("invalid capture timing")
                if r.get("status")=="ok":
                    raw=self.z.read(name)
                    if len(raw)!=r.get("bytes") or hashlib.sha256(raw).hexdigest()!=r.get("sha256"):
                        raise ValueError("capture checksum/length mismatch")
        except Exception:
            self.z.close();raise
    def close(self): self.z.close()
    def get(self,symbol,kind):
        name=f"{symbol}/{kind}.json"; record=self.records.get(name)
        if not record or record.get("status")!="ok":
            raise ValueError(f"{kind} capture unavailable; status {record.get('status') if record else 'not attempted'}")
        cik=UNIVERSE[symbol]; prefix="api/xbrl/companyfacts" if kind=="companyfacts" else "submissions"
        expected=f"https://data.sec.gov/{prefix}/CIK{cik:010d}.json"
        if record.get("url")!=expected: raise ValueError("unexpected SEC source URL")
        raw=self.z.read(name)
        digest=hashlib.sha256(raw).hexdigest()
        if len(raw)!=record.get("bytes") or digest!=record.get("sha256"): raise ValueError("checksum or byte count mismatch")
        obj=json.loads(raw)
        if not isinstance(obj,dict) or str(obj.get("cik","")).lstrip("0")!=str(cik): raise ValueError("issuer ID mismatch")
        timing=record.get("elapsed_ms")
        if type(timing) not in (float,int) or not math.isfinite(timing) or timing<0: raise ValueError("invalid capture timing")
        return obj,digest,len(raw),timing

def release_evidence(capture,symbol):
    if symbol not in RELEASES:
        return {"status":"unverified","reason":"No verified standalone pre-IPO Q4 earnings release"}
    from q4_exhibit_validation import direct_table_eps
    acc,file,end,known=RELEASES[symbol]
    name=f"{symbol}/official-release/{file}"
    record=capture.records.get(name)
    if not record or record.get("status")!="ok":
        return {"status":"unmeasured","reason":"Owner capture lacks official release","sourceObservation":{"quarterEnd":end.isoformat(),"reportedGaapDilutedEps":known}}
    raw=capture.z.read(name)
    derived=direct_table_eps(raw,end)
    return {"status":"verified_automated" if derived==known else "manual_source_verified_parser_unresolved",
            "quarterEnd":end.isoformat(),"officialSource":record["url"],"reportedGaapDilutedEps":known,
            "strictParsedValue":derived,"sha256":record["sha256"],"notProductionFallback":True}

def paths(directory,symbol,cik,kind):
    names=(f"{symbol}-{kind}.json", f"{symbol.lower()}-{kind}.json", f"{symbol}_{kind}.json",
        f"{symbol.lower()}_{kind}.json",f"{cik}-{kind}.json",f"CIK{cik:010d}-{kind}.json",f"{kind}-{symbol}.json",
        f"{kind}_{symbol}.json",f"{kind}_{symbol.lower()}.json")
    matches=[p for p in directory.rglob("*.json") if p.name in names or
             (p.name in (f"{kind}.json",f"CIK{cik:010d}.json") and
              (symbol.lower() in str(p.parent).lower() or kind.lower() in str(p.parent).lower()))]
    if len(matches)!=1: raise ValueError(f"{kind} payload count {len(matches)} (expected exactly one)")
    return matches[0]

def restrict(facts,submission):
    """All builds see only public records filed by frozen as-of day.
    Exclude future publication; never load or read 2027 holdout artifacts."""
    for tax in facts.get("facts",{}).values():
        for metric in tax.values():
            for unit,rows in metric.get("units",{}).items():
                metric["units"][unit]=[r for r in rows if isinstance(r.get("filed"),str) and r["filed"]<=ASOF.isoformat()]
    recent=submission.get("filings",{}).get("recent",{})
    dates=recent.get("filingDate",[])
    allowed=[i for i,d in enumerate(dates) if isinstance(d,str) and d<=ASOF.isoformat()]
    for key,values in recent.items():
        if isinstance(values,list) and len(values)==len(dates): recent[key]=[values[i] for i in allowed]

def legacy_adapter(f,s,cik):
    mock=types.ModuleType("market")
    mock.TICKER=re.compile(r"^[A-Z.]{1,10}$")
    mock.cached=lambda key,ttl,load:load()
    mock.get_json=lambda *a,**k: (_ for _ in ()).throw(RuntimeError("network disabled"))
    mock.number=lambda x:type(x) in (int,float) and math.isfinite(x)
    with patch.dict(sys.modules,{"market":mock}):
        old=module("archived_edgar",LEGACY_PATH)
    old._request=lambda host,path:f if "companyfacts" in path else s
    return old._summary(cik)

def standard_counts(result,legacy=False):
    if legacy:
        return {
            "quarterly":{k:len(result.get("quarterly",{}).get(k,[])) for k in FIELDS},
            "annual":{k:0 for k in FIELDS},"ttm":{k:0 for k in TTM},
            "health":{k:int(result.get("metrics",{}).get(k) is not None) if k=="cash" else 0 for k in HEALTH}
        }
    return {
        "quarterly":{k:sum(r.get(k) is not None for r in result["quarterly"]) for k in FIELDS},
        "annual":{k:sum(r.get(k) is not None for r in result["annual"]) for k in FIELDS},
        "ttm":{k:int(result.get("ttm",{}).get(k) is not None) for k in TTM},
        "health":{k:int(result.get("health",{}).get(k) is not None) for k in HEALTH}
    }

def compare(f,s,symbol,cik):
    versions={
       "archived":lambda:legacy_adapter(f,s,cik),
       "phase1":lambda:phase1.normalize(f,s,symbol,cik,asof=ASOF),
       "phase2":lambda:phase2.normalize(f,s,symbol,cik,asof=ASOF),
       "phase3":lambda:phase3.normalize(f,s,symbol,cik,asof=ASOF)
    }
    output={}
    for name,routine in versions.items():
        t=time.perf_counter(); result=routine(); elapsed=(time.perf_counter()-t)*1000
        # repeat on in-memory payload only; not network and not full app.
        times=[]
        for _ in range(10):
            t=time.perf_counter(); routine();times.append((time.perf_counter()-t)*1000)
        latest=result.get("quarterly",[])
        if name=="archived":
            latest={k:(latest.get(k,[])[0] if latest.get(k) else None) for k in FIELDS}
            comparison={"q4":[],"latest":latest}
        else:
            yearends={row["end"] for row in result["annual"]}
            comparison={"q4":[{k:r.get(k) for k in ("start","end",*FIELDS,"provenance","yoy")} for r in latest if r["end"] in yearends],
                        "latest":latest[0] if latest else None,
                        "ttm":result.get("ttm",{}),"health":result.get("health",{}),
                        "warnings":result.get("limitations",[])}
        output[name]={"counts":standard_counts(result,name=="archived"),"values":comparison,
                      "normalization_only_ms":{"initial":elapsed,"n":len(times),"median":statistics.median(times),"max":max(times)}}
    return output

LEGACY_PATH=BASE/"frozen-legacy-edgar.py"
PHASE1_PATH=BASE/"frozen-phase1-normalizer.py"
PHASE2_PATH=BASE/"frozen-phase2-normalizer.py"
PHASE3_PATH=BASE/"sec_fundamentals.py"

def main():
    global LEGACY_PATH,phase1,phase2,phase3
    p=argparse.ArgumentParser()
    p.add_argument("--data",type=Path,help="owner-captured SEC public payload directory (unverified manifest)")
    p.add_argument("--owner-zip",type=Path,help="official owner capture ZIP; manifest verification, no extraction")
    p.add_argument("--nvda-fixture",action="store_true",help="offline partial raw+manually mapped NVDA source fixture only")
    p.add_argument("--output",type=Path,required=True)
    p.add_argument("--legacy",type=Path,default=LEGACY_PATH)
    p.add_argument("--phase1",type=Path,default=PHASE1_PATH)
    p.add_argument("--phase2",type=Path,default=PHASE2_PATH)
    p.add_argument("--phase3",type=Path,default=PHASE3_PATH)
    a=p.parse_args()
    LEGACY_PATH=a.legacy
    phase1=module("phase1",a.phase1);phase2=module("phase2",a.phase2);phase3=module("phase3",a.phase3)
    code_hashes={k:hashlib.sha256(v.read_bytes()).hexdigest() for k,v in
                 {"legacy":a.legacy,"phase1":a.phase1,"phase2":a.phase2,"phase3":a.phase3}.items()}
    if sum(bool(x) for x in (a.data,a.owner_zip,a.nvda_fixture))!=1: p.error("choose exactly one source")
    capture=OwnerCapture(a.owner_zip) if a.owner_zip else None
    results={}
    for symbol,cik in UNIVERSE.items():
        try:
            if a.nvda_fixture:
                if symbol!="NVDA": raise ValueError("no actual fixture admitted for issuer")
                from official_nvda_example import fixture
                f,s=fixture()
                metadata={"source":"partial NVDA source-derived fixture: latest raw XBRL + manually mapped historical official filing values"}
            elif capture:
                f,fh,fb,ft=capture.get(symbol,"companyfacts")
                s,sh,sb,st=capture.get(symbol,"submissions")
                if not isinstance(f.get("facts"),dict) or not isinstance(s.get("filings"),dict): raise ValueError("malformed SEC payload")
                metadata={"source":"manifest-verified owner capture public CompanyFacts/submissions",
                          "factsSHA256":fh,"submissionsSHA256":sh,"factsBytes":fb,"submissionsBytes":sb,
                          "captureNetworkElapsedMs":{"facts":ft,"submissions":st}}
            else:
                f,fh,fb=read_payload(paths(a.data,symbol,cik,"companyfacts"),cik)
                s,sh,sb=read_payload(paths(a.data,symbol,cik,"submissions"),cik)
                if not isinstance(f.get("facts"),dict) or not isinstance(s.get("filings"),dict): raise ValueError("malformed SEC payload")
                metadata={"source":"captured public SEC CompanyFacts/submissions","factsSHA256":fh,"submissionsSHA256":sh,
                          "factsBytes":fb,"submissionsBytes":sb}
            restrict(f,s)
            results[symbol]={"status":"measured","metadata":metadata,"versions":compare(f,s,symbol,cik)}
            if capture: results[symbol]["earningsReleaseQ4"]=release_evidence(capture,symbol)
        except (OSError,ValueError,KeyError,TypeError) as err:
            results[symbol]={"status":"unmeasured","reason":str(err)}
    if capture: capture.close()
    a.output.write_text(json.dumps({"asOf":ASOF.isoformat(),"codeSHA256":code_hashes,"results":results},indent=2,allow_nan=False)+"\n")
    print("Measured ticker payloads:",sum(v["status"]=="measured" for v in results.values()),"of",len(results))
    for k,v in results.items():
        if v["status"]!="measured": print(k,v["status"],v["reason"])
        else: print(k,v["metadata"]["source"])
if __name__=="__main__":main()
