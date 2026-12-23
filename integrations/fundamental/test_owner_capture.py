import datetime as dt
import unittest
import os
from pathlib import Path
from compare_sec_versions import OwnerCapture,RELEASES,release_evidence,UNIVERSE
from q4_exhibit_validation import direct_table_eps
from sec_fundamentals import normalize

ZIP=Path(os.environ.get("DP_OWNER_SEC_ARCHIVE","DP-Capital-Public-SEC-Validation.zip"))
class ActualCapture(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        if not ZIP.exists():raise unittest.SkipTest("owner evidence archive not present")
        cls.capture=OwnerCapture(ZIP)
    @classmethod
    def tearDownClass(cls):cls.capture.close()
    def test_current_official_latest_and_q4(self):
        expected={"NVDA":(115844000000,65287000000,2.7),"SPCX":(14575000000,4404000000,.35),
                  "TSLA":(28046000000,787000000,.22),"GOOGL":(127577000000,26468000000,2.12),"SOFI":(1385099000,240989000,.18)}
        for sym,cik in UNIVERSE.items():
            f,*_=self.capture.get(sym,"companyfacts");s,*_=self.capture.get(sym,"submissions")
            x=normalize(f,s,sym,cik,asof=dt.date(2026,12,23));q=x["quarterly"][0]
            self.assertEqual(tuple(q[k] for k in ("revenue","netIncome","dilutedEps")),expected[sym])
            if sym in RELEASES:self.assertEqual(release_evidence(self.capture,sym)["strictParsedValue"],RELEASES[sym][3])
    def test_recovered_debt_and_margin(self):
        expected={"NVDA":32371000000,"SPCX":38844000000,"TSLA":None,"GOOGL":126118000000,"SOFI":3862925000}
        for sym,cik in UNIVERSE.items():
            f,*_=self.capture.get(sym,"companyfacts");s,*_=self.capture.get(sym,"submissions")
            x=normalize(f,s,sym,cik,asof=dt.date(2026,12,23))
            self.assertEqual(x["health"].get("debt"),expected[sym])
            if sym=="GOOGL":self.assertAlmostEqual(x["ttm"]["grossMargin"],60.857401220128295)
    def test_actual_ten_8k_primary_links(self):
        from exhibit_discovery import official_exhibit_url,candidates
        found=0
        for sym,cik in UNIVERSE.items():
            s,*_=self.capture.get(sym,"submissions")
            year_end=dt.date(2026,1,25) if sym=="NVDA" else dt.date(2025,12,31)
            if sym in RELEASES:
                self.assertIn(RELEASES[sym][0],[r["accession"].replace("-","") for r in candidates(s,cik,year_end,dt.date(2026,12,23))])
            for file,record in self.capture.records.items():
                if file.startswith(f"{sym}/filings/") and file.endswith(".htm") and record["status"]=="ok":
                    _,_,acc,primary=file.split("/")
                    url=official_exhibit_url(self.capture.z.read(file),cik,acc,primary)
                    self.assertIsNotNone(url)
                    self.assertTrue(url.startswith(f"https://www.sec.gov/Archives/edgar/data/{cik}/{acc.replace('-','')}/"))
                    found+=1
        self.assertEqual(found,10)
    def test_exhibit_discovery_rejects_ambiguity_and_external_links(self):
        from exhibit_discovery import official_exhibit_url
        acc="0000000042-26-000001"
        case=b'<table><tr><td>99.1</td><td><a href="a.htm">Press release</a></td></tr></table>'
        self.assertEqual(official_exhibit_url(case,42,acc,"main.htm"),"https://www.sec.gov/Archives/edgar/data/42/000000004226000001/a.htm")
        ambiguous=b'<table><tr><td>99.1</td><td><a href="a.htm">Press release</a><a href="b.htm">Other</a></td></tr></table>'
        self.assertIsNone(official_exhibit_url(ambiguous,42,acc,"main.htm"))
        external=b'<table><tr><td>99.1</td><td><a href="https://example.com/a.htm">Press release</a></td></tr></table>'
        self.assertIsNone(official_exhibit_url(external,42,acc,"main.htm"))
    def test_ambiguous_release_rejected(self):
        raw=b'''<table><tr><td>Metric</td><td>Quarter ended</td><td>Fiscal year ended</td></tr>
        <tr><td></td><td>December 31, 2025</td><td>December 31, 2025</td></tr>
        <tr><td>Diluted net income per share</td><td>2.82</td><td>10.81</td></tr>
        <tr><td>Diluted net income per share</td><td>2.92</td><td>10.81</td></tr></table>'''
        self.assertIsNone(direct_table_eps(raw,dt.date(2025,12,31)))
    def test_non_gaap_only_rejected(self):
        raw=b'''<table><tr><td>Metric</td><td>Quarter ended</td></tr>
        <tr><td></td><td>December 31, 2025</td></tr>
        <tr><td>Adjusted diluted EPS (non-GAAP)</td><td>2.92</td></tr></table>'''
        self.assertIsNone(direct_table_eps(raw,dt.date(2025,12,31)))
if __name__=="__main__":unittest.main()
