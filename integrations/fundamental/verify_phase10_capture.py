"""Review-only explicit public SEC capture manifest verification; no network."""
import hashlib,json,zipfile,pathlib
from urllib.parse import urlsplit
DOCS=[('META', '1326801', '000162828026003832', 'meta-12312025xexhibit991.htm'), ('SHOP', '1594805', '000159480526000006', 'exhibit991pressreleaseq420.htm'), ('MSFT', '789019', '000119312526323632', 'msft-ex99_1.htm'), ('BRK-B', '1067983', '000119312526085801', 'd117283dex991.htm'), ('PFE', '78003', '000007800326000005', 'pfe-12312025xex99.htm')]
def verified_phase10_capture(path):
    expected={f"{sym}/{acc}/{name}":(sym,int(cik),f"https://www.sec.gov/Archives/edgar/data/{cik}/{acc}/{name}") for sym,cik,acc,name in DOCS}
    with zipfile.ZipFile(path) as z:
        entries=z.infolist();names=[e.filename for e in entries]
        if len(names)!=len(set(names)) or len(names)>len(expected)+1 or any(e.file_size>15_000_000 or e.is_dir() or e.flag_bits&1 for e in entries):raise ValueError("capture bounds")
        manifest=json.loads(z.read("manifest.json"));rows=manifest["requests"]
        if len(rows)!=len(expected) or {r["file"] for r in rows}!=set(expected):raise ValueError("capture membership")
        valid={}
        for r in rows:
            sym,cik,url=expected[r["file"]]
            if (r["symbol"],r["cik"],r["url"])!=(sym,cik,url):raise ValueError("source mismatch")
            if r["status"]=="ok":
                raw=z.read(r["file"])
                if len(raw)!=r["bytes"] or hashlib.sha256(raw).hexdigest()!=r["sha256"]:raise ValueError("hash mismatch")
                valid[urlsplit(url).path]=(r,raw)
            elif r["file"] in names:raise ValueError("unexpected failed member")
        if set(names)!={"manifest.json"}|{r["file"] for r,b in valid.values()}:raise ValueError("inventory mismatch")
        return valid
if __name__=="__main__":
    import sys
    data=verified_phase10_capture(pathlib.Path(sys.argv[1]))
    print(json.dumps({"verified":len(data),"requested":len(DOCS)}))
