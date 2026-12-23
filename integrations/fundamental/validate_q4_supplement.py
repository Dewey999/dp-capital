"""Verify supplemental owner evidence archive without extraction."""
from pathlib import Path
import hashlib,json,zipfile,re,datetime as dt,os
from compare_sec_versions import OwnerCapture,UNIVERSE,RELEASES
from exhibit_discovery import candidates,official_exhibit_url
from q4_exhibit_validation import direct_table_eps
BASE=Path(__file__).resolve().parent
PRIMARY=Path(os.environ.get("DP_OWNER_SEC_ARCHIVE","DP-Capital-Public-SEC-Validation.zip"))
SUPPLEMENT=Path(os.environ.get("DP_OWNER_Q4_ARCHIVE","DP-Capital-SEC-Q4-Evidence.zip"))

def verify():
    z=OwnerCapture(PRIMARY); data={}
    expected={}
    for symbol,(acc,name,end,value) in RELEASES.items():
        submissions,*_=z.get(symbol,"submissions");cik=UNIVERSE[symbol]
        rows=candidates(submissions,cik,end,dt.date(2026,12,23))
        matched=[r for r in rows if r["accession"].replace("-","")==acc]
        if len(matched)!=1:raise ValueError("Official Q4 primary not found in bounded SEC candidates")
        primary=matched[0]["primary"]
        expected[f"{symbol}/primary-q4.htm"]=f"https://www.sec.gov/Archives/edgar/data/{cik}/{acc}/{primary}"
        data[symbol]=(matched[0],submissions)
    expected["NVDA/prior-fy-xbrl.xml"]="https://www.sec.gov/Archives/edgar/data/1045810/000104581026000021/nvda-20260125_htm.xml"
    expected["NVDA/prior-q3-xbrl.xml"]="https://www.sec.gov/Archives/edgar/data/1045810/000104581025000230/nvda-20251026_htm.xml"
    sources={}
    with zipfile.ZipFile(SUPPLEMENT) as supplement:
        infos=supplement.infolist()
        if len(infos)!=len(expected)+1 or set(x.filename for x in infos)!=set(expected)|{"manifest.json"}:
            raise ValueError("Supplement scope mismatch")
        if sum(i.file_size for i in infos)>12_000_000 or any(i.file_size>5_000_000 or i.flag_bits&1 for i in infos):raise ValueError("Supplement size bound")
        manifest=json.loads(supplement.read("manifest.json"));rows=manifest.get("requests",[])
        if len(rows)!=len(expected) or {r["file"] for r in rows}!=set(expected):raise ValueError("Manifest scope mismatch")
        for r in rows:
            file=r["file"]
            if r["status"]!="ok" or r["url"]!=expected[file]:raise ValueError("Manifest source mismatch")
            raw=supplement.read(file); digest=hashlib.sha256(raw).hexdigest()
            if len(raw)!=r["bytes"] or digest!=r["sha256"]:raise ValueError("Manifest hash mismatch")
            sources[file]=(raw,r)
    verified={}
    for symbol,(acc,name,end,value) in RELEASES.items():
        row,_=data[symbol];cik=UNIVERSE[symbol]
        raw,m=sources[f"{symbol}/primary-q4.htm"]
        discovered=official_exhibit_url(raw,cik,row["accession"],row["primary"])
        expected_url=f"https://www.sec.gov/Archives/edgar/data/{cik}/{acc}/{name}"
        if discovered!=expected_url:raise ValueError("Generic discovery mismatch "+symbol)
        exhibit=z.z.read(f"{symbol}/official-release/{name}")
        parsed=direct_table_eps(exhibit,end)
        if parsed!=value:raise ValueError("Generic EPS parser mismatch "+symbol)
        verified[symbol]={"primarySource":m["url"],"primarySHA256":m["sha256"],"discoveredExhibit":discovered,
                          "quarterEnd":end.isoformat(),"reportedGaapDilutedEps":parsed}
    z.close()
    return sources,data,verified
if __name__=="__main__":
    sources,data,verified=verify()
    result={"archiveSHA256":hashlib.sha256(SUPPLEMENT.read_bytes()).hexdigest(),
            "verifiedPrimaryExhibits":verified}
    (BASE/"q4-supplement-validation.json").write_text(json.dumps(result,indent=2)+"\n")
    print(json.dumps(result,indent=2))
