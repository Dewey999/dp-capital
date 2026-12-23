import datetime as dt,json,unittest,zipfile,os
from pathlib import Path
from sec_fundamentals import normalize
from reported_q4_eps import recover_reported_q4
BASE=Path(__file__).resolve().parent.parent
class Expanded(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        p=Path(os.environ.get("DP_OWNER_EXPANDED_ARCHIVE","DP-Capital-Phase5-Public-SEC.zip"))
        if not p.exists():raise unittest.SkipTest("Expanded public capture not supplied")
        cls.z=zipfile.ZipFile(p)
    @classmethod
    def tearDownClass(cls):cls.z.close()
    def run_symbol(self,t):
        f=json.loads(self.z.read(t+"/companyfacts.json"));s=json.loads(self.z.read(t+"/submissions.json"))
        return normalize(f,s,t,int(s["cik"]),asof=dt.date(2026,12,23))
    def test_actual_stale_and_ifrs(self):
        for t in ("NEE","PLD"):
            x=self.run_symbol(t);f=x["statementFreshness"]
            for section in ("quarterly","health","ttm"):
                self.assertEqual(f["sections"][section]["daysBehindFilingPeriod"],183)
            self.assertEqual(f["sections"]["annual"]["status"],"period_matches")
        x=self.run_symbol("TSM")
        self.assertEqual(x["profile"]["accountingStandard"],"IFRS")
        self.assertEqual(x["statementFreshness"]["latestAnnualFiling"]["form"],"20-F")
        self.assertFalse(x["quarterly"])
    def test_actual_negative_values(self):
        x=self.run_symbol("SBUX")
        self.assertIsNone(x["health"]["debtEquity"])
        self.assertEqual(self.run_symbol("AMZN")["quarterly"][0]["fcf"],-34837000000)
        self.assertEqual(self.run_symbol("RIVN")["quarterly"][0]["fcf"],-1124000000)
    def test_actual_sbux_q4_and_class_ambiguity(self):
        for t,date,value in (("SBUX","2026-09-27",.59),("V","2026-09-30",None)):
            s=json.loads(self.z.read(t+"/submissions.json"))
            def fetch(path):
                parts=path.split('/');a=parts[-2];acc=a[:10]+'-'+a[10:12]+'-'+a[12:]
                return self.z.read(f'{t}/filings/{acc}/{parts[-1]}')
            r=recover_reported_q4(s,int(s["cik"]),date,fetch,dt.date(2026,12,23))
            if value is None:self.assertFalse(r["reportedQuarterlyEps"])
            else:
                self.assertEqual(r["reportedQuarterlyEps"][0]["value"],value)
                self.assertEqual(r["reportedQuarterlyEps"][0]["priorComparable"]["value"],.12)

    def test_actual_apple_q4_supplement(self):
        from validate_phase5_expanded import supplement
        p=Path(os.environ.get("DP_OWNER_EXPANDED_SUPPLEMENT","DP-Capital-Phase5-SEC-Supplement.zip"))
        if not p.exists():self.skipTest("Expanded supplement unavailable")
        extra=supplement(p);self.assertEqual(len(extra),5)
        sub=json.loads(self.z.read("AAPL/submissions.json"))
        def fetch(path):
            if path in extra:return extra[path][1]
            parts=path.split('/');a=parts[-2];acc=a[:10]+'-'+a[10:12]+'-'+a[12:]
            return self.z.read(f'AAPL/filings/{acc}/{parts[-1]}')
        r=recover_reported_q4(sub,320193,"2026-09-26",fetch,dt.date(2026,12,23))
        self.assertEqual(r["reportedQuarterlyEps"][0]["value"],2.10)
        self.assertEqual(r["reportedQuarterlyEps"][0]["priorComparable"]["value"],1.85)
