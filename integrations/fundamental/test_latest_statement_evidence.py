import json,hashlib,unittest
from pathlib import Path
from zipfile import ZipFile
from latest_statement_evidence_prototype import extract
PATH=Path(__import__("os").environ.get("DP_OWNER_EXPANDED_ARCHIVE","DP-Capital-Phase5-Public-SEC.zip"))
class LatestStatement(unittest.TestCase):
    def test_actual_stale_issuers_and_bad_scope(self):
        with ZipFile(PATH) as z:
            m=json.loads(z.read("manifest.json"));requests={r["file"]:r for r in m["requests"]}
            for t,vals in (("NEE",(8090000000,4775000000,2.28)),("PLD",(2387518000,817103000,.86))):
                s=json.loads(z.read(t+"/submissions.json"));p=next(n for n in requests if n.startswith(t+"/") and n.endswith("_htm.xml"));a=p.split("/")[2];r=s["filings"]["recent"];i=r["accessionNumber"].index(a);raw=z.read(p)
                self.assertEqual(hashlib.sha256(raw).hexdigest(),requests[p]["sha256"])
                kw=dict(cik=int(s["cik"]),report_end=r["reportDate"][i],filed=r["filingDate"][i],accession=a,source_url=requests[p]["url"],sic=s["sic"])
                x=extract(raw,**kw)
                self.assertEqual(tuple(x["fields"][k]["value"] for k in ("revenue","netIncome","dilutedEps")),vals)
                self.assertEqual(x["status"],"supplemental_not_merged")
                for changes in ({"cik":1},{"report_end":"2026-06-30"},{"source_url":"https://example.com/raw.xml"}):
                    self.assertIsNone(extract(raw,**{**kw,**changes}))
                if t=="NEE":self.assertIsNone(extract(raw,**{**kw,"sic":"9999"}))
