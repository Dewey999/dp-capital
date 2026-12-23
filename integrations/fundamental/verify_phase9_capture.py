"""Review-only explicit public SEC capture manifest verification; no network."""
import hashlib,json,zipfile,pathlib
from urllib.parse import urlsplit
DOCS=[('TSM', '1046179', '000104617926000726', 'tsm-20261015x6k.htm'), ('TSM', '1046179', '000104617926000726', '0001046179-26-000726-index.html'), ('TSM', '1046179', '000104617926000801', 'tsm-fsx20261113x6k.htm'), ('TSM', '1046179', '000104617926000801', '0001046179-26-000801-index.htm'), ('META', '1326801', '000162828026066700', 'meta-20261019.htm'), ('META', '1326801', '000162828026066700', 'meta-09302026xexhibit991.htm'), ('META', '1326801', '000162828026003942', 'meta-20251231_htm.xml'), ('CAT', '18230', '000001823026000003', 'cat-20260129.htm'), ('CAT', '18230', '000001823026000003', 'cat_exx991x4qx2025xearning.htm'), ('CAT', '18230', '000001823025000004', 'cat-20250130.htm'), ('CAT', '18230', '000001823025000004', 'cat_exx991x4qx2024xearning.htm'), ('JNJ', '200406', '000020040626000197', 'jnj-20260927.htm'), ('JNJ', '200406', '000020040626000197', 'jnj-20260927_pre.xml'), ('PFE', '78003', '000007800326000026', 'pfe-20251231_htm.xml'), ('SHOP', '1594805', '000159480523000011', 'shop-20221231_d2.htm')]
def verified_phase9_capture(path):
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
    data=verified_phase9_capture(pathlib.Path(sys.argv[1]))
    print(json.dumps({"verified":len(data),"requested":len(DOCS)}))
