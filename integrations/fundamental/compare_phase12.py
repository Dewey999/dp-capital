"""Extend the frozen twelve-version matched evidence by rerunning Phase 12 only.
All prior sources and raw-capture identity/metadata must match. Prior timing
is descriptive from earlier sessions, not a paired performance comparison.
"""
import argparse,csv,hashlib,json,pathlib
import compare_phase9 as matched
BASE=pathlib.Path(__file__).resolve().parent
VERSION="phase12"
def sha(path): return hashlib.sha256(path.read_bytes()).hexdigest()
def main():
    p=argparse.ArgumentParser(description=__doc__)
    for name in ("owner","industry","xom","expanded","legacy","phase1","phase2","phase3","phase4","phase5","phase6","phase7","phase8","phase9","phase10","phase11","previous","output"):
        p.add_argument("--"+name,type=pathlib.Path,required=True)
    a=p.parse_args()
    previous=json.loads(a.previous.read_text())
    frozen={"archived":sha(a.legacy),**{f"phase{i}":sha(getattr(a,f"phase{i}")) for i in range(1,12)}}
    if previous["sourceHashes"]!=frozen or previous["asOf"]!=matched.ASOF.isoformat():
        raise ValueError("frozen twelve-version sources or cutoff mismatch")
    current=BASE/"sec_fundamentals.py"
    module=matched.earlier.module("phase12-frozen",current)
    old={};new={}
    matched.VERSIONS=(VERSION,)
    for path,cohort in ((a.owner,matched.OLD),(a.industry,matched.BROAD),(a.xom,{"XOM":2115436})):
        matched.cohort(path,cohort,{VERSION:module},old)
    matched.cohort(a.expanded,matched.NEW,{VERSION:module},new,True)
    matched.VERSIONS=(*frozen,VERSION)
    count=0
    for key,rows in (("matched13",old),("expanded15",new)):
        prior=previous[key]["issuerResults"]
        if set(prior)!=set(rows):raise ValueError("cohort mismatch")
        for symbol,row in rows.items():
            before=prior[symbol]
            if any(row.get(k)!=before.get(k) for k in ("status","cik","sourceHashes","sourceBytes","captureMs")):
                raise ValueError("capture mismatch "+symbol)
            if set(before["versions"])!=set(frozen):raise ValueError("missing prior comparison "+symbol)
            row["versions"]={**before["versions"],**row["versions"]}
            if row["status"]=="measured_current":count+=len(before["versions"])
    result={"asOf":matched.ASOF.isoformat(),"sourceHashes":{**frozen,VERSION:sha(current)},
            "matched13":{"summary":matched.summarize(old),"issuerResults":old},
            "expanded15":{"summary":matched.summarize(new),"issuerResults":new,"status":"measured"},
            "combined28":{"summary":matched.summarize({**old,**new})},
            "priorMeasurement":{"sha256":sha(a.previous),"priorCurrentRecordsPreserved":count,
                                "note":"Prior frozen measurements retained; Phase 12 rematched identical source files. Cross-session timings are not causal comparisons."}}
    a.output.write_text(json.dumps(result,indent=2,allow_nan=False)+"\n")
    with a.output.with_suffix(".csv").open("w",newline="") as f:
        w=csv.writer(f);w.writerow(["cohort","ticker","group","field",*matched.VERSIONS])
        for name,rows in (("matched13",old),("expanded15",new),("combined28",{**old,**new})):
            for symbol,row in rows.items():
                if row["status"]!="measured_current" or not all(row["versions"][v]["status"]=="computed" for v in matched.VERSIONS):continue
                for group,fields in row["versions"]["archived"]["counts"].items():
                    for k in fields:w.writerow([name,symbol,group,k,*[row["versions"][v]["counts"][group][k] for v in matched.VERSIONS]])
    print(json.dumps({k:result[k]["summary"] for k in ("matched13","expanded15","combined28")},indent=2))
if __name__=="__main__":main()
