"""Ten-version SEC comparison; matched original 13, expanded 15, and combined 28.
Runs offline from verified owner-supplied archives. No live data, credentials or holdout.
"""
import argparse, csv, hashlib, json, math, pathlib, re, statistics, time, zipfile

def p95(xs):
    return sorted(xs)[max(0, math.ceil(.95*len(xs))-1)] if xs else None
from copy import deepcopy
import compare_sec_versions as earlier
from compare_industry import OLD,BROAD,CURRENT,ASOF,compact,call

NEW={"AAPL":320193,"AMZN":1018724,"META":1326801,"BRK-B":1067983,"BAC":70858,
 "PFE":78003,"V":1403161,"KO":21344,"CAT":18230,"NEE":753308,"PLD":1045609,
 "TSM":1046179,"SHOP":1594805,"RIVN":1874178,"SBUX":829224}
VERSIONS=("archived","phase1","phase2","phase3","phase4","phase5","phase6","phase7","phase8","phase9")
BASE=pathlib.Path(__file__).resolve().parent
class ExpandedCapture:
    def __init__(self,path):
        self.z=zipfile.ZipFile(path)
        try:
            infos=self.z.infolist()
            if len(infos)>201 or sum(i.file_size for i in infos)>500_000_000:raise ValueError("capture bound")
            names=[i.filename for i in infos]
            if len(names)!=len(set(names)):raise ValueError("duplicate member")
            for i in infos:
                if i.is_dir() or i.flag_bits&1 or i.file_size>30_000_000 or not re.fullmatch(r"[A-Za-z0-9_.-]+(?:/[A-Za-z0-9_.-]+)*",i.filename) or any(x in (".","..") for x in i.filename.split("/")):raise ValueError("unsafe member")
            m=json.loads(self.z.read("manifest.json"))
            if m["symbols"]!=NEW or m["asOf"]!=ASOF.isoformat():raise ValueError("unexpected cohort or cutoff")
            self.manifest=m;self.records={}
            for r in m["requests"]:
                file=r["file"];sym=r["symbol"];p=file.split("/");cik=NEW[sym]
                if p[0]!=sym or file in self.records:raise ValueError("manifest membership")
                if len(p)==2 and p[1] in ("companyfacts.json","submissions.json"):
                    sect="api/xbrl/companyfacts" if p[1]=="companyfacts.json" else "submissions"
                    url=f"https://data.sec.gov/{sect}/CIK{cik:010d}.json"
                elif len(p)==4 and p[1]=="filings" and re.fullmatch(r"\d{10}-\d{2}-\d{6}",p[2]) and re.fullmatch(r"[A-Za-z0-9_.-]+",p[3]) and p[3] not in (".",".."):
                    url=f"https://www.sec.gov/Archives/edgar/data/{cik}/{p[2].replace('-','')}/{p[3]}"
                else:raise ValueError("unexpected path")
                if r["url"]!=url or not isinstance(r["elapsed_ms"],(int,float)) or not math.isfinite(r["elapsed_ms"]) or r["elapsed_ms"]<0:raise ValueError("source or timing")
                if r["status"]=="ok":
                    raw=self.z.read(file)
                    if len(raw)!=r["bytes"] or hashlib.sha256(raw).hexdigest()!=r["sha256"]:raise ValueError("hash mismatch")
                self.records[file]=r
            if set(names)!={"manifest.json"}|{n for n,r in self.records.items() if r["status"]=="ok"}:raise ValueError("archive inventory mismatch")
        except Exception:self.close();raise
    def close(self):self.z.close()
    def get(self,sym,kind):
        r=self.records.get(f"{sym}/{kind}.json")
        if not r or r["status"]!="ok":raise ValueError("capture unavailable")
        raw=self.z.read(r["file"]);data=json.loads(raw)
        if str(data.get("cik","")).lstrip("0")!=str(NEW[sym]):raise ValueError("identity mismatch")
        return data,r["sha256"],len(raw),r["elapsed_ms"]

def cohort(path,mapping,modules,out,expanded=False):
    earlier.UNIVERSE=mapping
    capture=ExpandedCapture(path) if expanded else earlier.OwnerCapture(path)
    try:
        for sym,cik in mapping.items():
            row={"status":"unavailable","cik":cik,"versions":{}}
            try:f,fh,fb,ft=capture.get(sym,"companyfacts");s,sh,sb,st=capture.get(sym,"submissions")
            except (ValueError,KeyError,TypeError,AttributeError):
                out[sym]=row;continue
            identity=any(str(t).upper().replace(".","-")==sym for t in s.get("tickers",[]))
            current=cik==CURRENT.get(sym,cik) and identity
            key=sym if current else sym+"_predecessor_or_unverified"
            row.update(status="measured_current" if current else "rejected_identity",issuer=s.get("name"),sourceHashes=[fh,sh],sourceBytes=[fb,sb],captureMs=[ft,st])
            earlier.restrict(f,s)
            for v in VERSIONS:
                try:
                    value=call(v,modules,deepcopy(f),deepcopy(s),sym,cik)
                    times=[]
                    # Identical input, raw JSON decoding/deepcopy excluded from timing.
                    for _ in range(3):
                        f2,s2=deepcopy(f),deepcopy(s);start=time.perf_counter();call(v,modules,f2,s2,sym,cik);times.append((time.perf_counter()-start)*1000)
                    row["versions"][v]={"status":"computed","counts":earlier.standard_counts(value,v=="archived"),"values":compact(value,v=="archived"),"medianMs":statistics.median(times),"p95Ms":p95(times),"runtimeSamplesMs":times,"n":len(times)}
                except (ValueError,TypeError,KeyError,AttributeError,OverflowError) as exc:
                    row["versions"][v]={"status":"rejected","errorType":type(exc).__name__}
            out[key]=row
    finally:capture.close()
def summarize(rows):
    allcurrent=[x for x in rows.values() if x["status"]=="measured_current"]
    common=[x for x in allcurrent if all(x["versions"].get(v,{}).get("status")=="computed" for v in VERSIONS)]
    agg={}
    for v in VERSIONS:
        counts=common[0]["versions"][v]["counts"] if common else {}
        agg[v]={"computed":sum(x["versions"].get(v,{}).get("status")=="computed" for x in allcurrent),"matchedCount":len(common),
          "fields":{g:{k:sum(r["versions"][v]["counts"][g][k] for r in common) for k in group} for g,group in counts.items()},
          "medianIssuerRuntimeMs":statistics.median(r["versions"][v]["medianMs"] for r in common) if common else None, "pooledP95Ms":p95([t for r in common for t in r["versions"][v]["runtimeSamplesMs"]])}
    return {"current":len(allcurrent),"commonAllVersions":len(common),"excluded":len(rows)-len(allcurrent),"versions":agg}
def main():
    p=argparse.ArgumentParser(description=__doc__)
    for k in ("owner","industry","xom","legacy","phase1","phase2","phase3","phase4","phase5","phase6","phase7","phase8","output"):p.add_argument("--"+k,type=pathlib.Path,required=True)
    p.add_argument("--expanded",type=pathlib.Path);p.add_argument("--previous",type=pathlib.Path,help="Reuse verified previous-version values/times only after exact source-file and cohort input checks");a=p.parse_args()
    earlier.LEGACY_PATH=a.legacy.resolve()
    paths={v:getattr(a,v).resolve() for v in VERSIONS[1:-1]}
    paths["phase9"]=BASE/"sec_fundamentals.py"
    mods={v:earlier.module(v+"-frozen",f) for v,f in paths.items()}
    full_versions=VERSIONS
    if a.previous:
        previous=json.loads(a.previous.read_text())
        expected={"archived":hashlib.sha256(a.legacy.read_bytes()).hexdigest(),**{v:hashlib.sha256(f.read_bytes()).hexdigest() for v,f in paths.items() if v!="phase9"}}
        if previous["asOf"]!=ASOF.isoformat() or previous["sourceHashes"]!=expected:raise ValueError("frozen nine-version source mismatch")
        globals()["VERSIONS"]=("phase9",)
    old={};cohort(a.owner,OLD,mods,old);cohort(a.industry,BROAD,mods,old);cohort(a.xom,{"XOM":2115436},mods,old)
    new={}
    if a.expanded:cohort(a.expanded,NEW,mods,new,True)
    globals()["VERSIONS"]=full_versions
    if a.previous:
        for key,current in (("matched13",old),("expanded15",new)):
            prior=previous[key]["issuerResults"]
            if set(prior)!=set(current):raise ValueError("frozen cohort mismatch")
            for sym,row in current.items():
                earlier_row=prior[sym]
                if any(row.get(k)!=earlier_row.get(k) for k in ("status","cik","sourceHashes","sourceBytes","captureMs")):raise ValueError("frozen capture mismatch: "+sym)
                row["versions"]={**earlier_row["versions"],**row["versions"]}
    result={"asOf":ASOF.isoformat(),"sourceHashes":{"archived":hashlib.sha256(a.legacy.read_bytes()).hexdigest(),**{v:hashlib.sha256(f.read_bytes()).hexdigest() for v,f in paths.items()}},"matched13":{"summary":summarize(old),"issuerResults":old},"expanded15":{"summary":summarize(new),"issuerResults":new,"status":"measured" if a.expanded else "awaiting owner public evidence"},"combined28":{"summary":summarize({**old,**new})}}
    if a.previous:result["priorMeasurement"]={"sha256":hashlib.sha256(a.previous.read_bytes()).hexdigest(),"note":"Prior frozen measurements retained, Phase9 rematched on identical source files; elapsed times collected in separate sessions, not causal speed comparisons."}
    a.output.write_text(json.dumps(result,indent=2,allow_nan=False)+"\n")
    with a.output.with_suffix(".csv").open("w",newline="") as f:
        w=csv.writer(f);w.writerow(["cohort","ticker","group","field",*VERSIONS])
        for name,rset in [("matched13",old),("expanded15",new),("combined28",{**old,**new})]:
            for sym,row in rset.items():
                if row["status"]!="measured_current" or not all(row["versions"].get(v,{}).get("status")=="computed" for v in VERSIONS):continue
                for group,fields in row["versions"]["archived"]["counts"].items():
                    for k in fields:w.writerow([name,sym,group,k,*[row["versions"][v]["counts"][group][k] for v in VERSIONS]])
    print(json.dumps({"matched13":result["matched13"]["summary"],"expanded15":result["expanded15"]["summary"]},indent=2))
if __name__=="__main__":main()
