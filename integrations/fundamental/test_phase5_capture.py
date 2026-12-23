"""Synthetic transport-manifest safeguards, not market data."""
import hashlib,json,pathlib,tempfile,unittest,zipfile
from compare_phase5 import ExpandedCapture,NEW,ASOF

class ExpandedManifest(unittest.TestCase):
    def fixture(self,where,*,url=None,sha=None,path="AAPL/submissions.json",duplicate=False):
        raw=json.dumps({"cik":320193,"tickers":["AAPL"]}).encode()
        row=dict(symbol="AAPL",file=path,url=url or "https://data.sec.gov/submissions/CIK0000320193.json",status="ok",sha256=sha or hashlib.sha256(raw).hexdigest(),bytes=len(raw),elapsed_ms=1)
        with zipfile.ZipFile(where,"w") as z:
            z.writestr(path,raw)
            z.writestr("manifest.json",json.dumps({"symbols":NEW,"asOf":ASOF.isoformat(),"requests":[row,row] if duplicate else [row]}))
    def test_verified_identity_missing_is_unknown(self):
        with tempfile.TemporaryDirectory() as t:
            p=pathlib.Path(t)/"test.zip";self.fixture(p)
            c=ExpandedCapture(p)
            try:
                self.assertEqual(c.get("AAPL","submissions")[0]["cik"],320193)
                with self.assertRaises(ValueError):c.get("AMZN","companyfacts")
            finally:c.close()
    def test_reject_wrong_url_hash_path_duplicate(self):
        variants=[dict(url="https://example.org/submissions/CIK0000320193.json"),dict(sha="0"*64),dict(path="AAPL/../submissions.json"),dict(duplicate=True)]
        for v in variants:
            with self.subTest(v=v),tempfile.TemporaryDirectory() as t:
                p=pathlib.Path(t)/"test.zip";self.fixture(p,**v)
                with self.assertRaises(ValueError):ExpandedCapture(p)
if __name__=="__main__":unittest.main()
