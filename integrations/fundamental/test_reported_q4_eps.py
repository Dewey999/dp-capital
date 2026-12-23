import datetime as dt
import unittest
import os
from pathlib import Path
from compare_sec_versions import OwnerCapture,RELEASES,UNIVERSE
from validate_q4_supplement import verify
from reported_q4_eps import recover_q4_eps,match_primary_cik
from q4_exhibit_validation import direct_table_eps
from unittest.mock import Mock
BASE=Path(__file__).resolve().parent
CAPTURE=Path(os.environ.get("DP_OWNER_SEC_ARCHIVE","DP-Capital-Public-SEC-Validation.zip"))
SUPPLEMENT=Path(os.environ.get("DP_OWNER_Q4_ARCHIVE","DP-Capital-SEC-Q4-Evidence.zip"))
ASOF=dt.date(2026,12,23)

class Q4Actual(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        if not CAPTURE.exists() or not SUPPLEMENT.exists():raise unittest.SkipTest("owner evidence archive not present")
        cls.sources,cls.data,cls.verified=verify()
        cls.capture=OwnerCapture(CAPTURE)
    @classmethod
    def tearDownClass(cls):cls.capture.close()
    def test_actual_four_owner_exhibits_and_warm_cache(self):
        for ticker,(acc,name,end,value) in RELEASES.items():
            row,submissions=self.data[ticker];cik=UNIVERSE[ticker]
            primary=f"/Archives/edgar/data/{cik}/{acc}/{row['primary']}"
            exhibit=f"/Archives/edgar/data/{cik}/{acc}/{name}"
            files={primary:self.sources[f"{ticker}/primary-q4.htm"][0],exhibit:self.capture.z.read(f"{ticker}/official-release/{name}")}
            calls=[]; cache={}
            def fetch(path):calls.append(path);return files[path]
            def cached(key,seconds,load):
                if key not in cache:cache[key]=load()
                return cache[key]
            first=recover_q4_eps(submissions,ticker,cik,end.isoformat(),fetch,ASOF,cache_get=cached)
            self.assertEqual(first["reportedQuarterlyEps"][0]["value"],value)
            self.assertFalse(first["partial"]);self.assertEqual(calls,[primary,exhibit])
            again=recover_q4_eps(submissions,ticker,cik,end.isoformat(),fetch,ASOF,cache_get=cached)
            self.assertEqual(first,again);self.assertEqual(calls,[primary,exhibit])
    def test_missing_or_wrong_end_zero_requests(self):
        ticker="NVDA";_,s=self.data[ticker];f=Mock()
        for q4end in (None,"2025-01-26","2026-04-26","invalid"):
            self.assertFalse(recover_q4_eps(s,ticker,UNIVERSE[ticker],q4end,f,ASOF)["reportedQuarterlyEps"])
        f.assert_not_called()
        s,*_=self.capture.get("SPCX","submissions")
        self.assertFalse(recover_q4_eps(s,"SPCX",UNIVERSE["SPCX"],"2025-12-31",f,ASOF)["reportedQuarterlyEps"])
        f.assert_not_called()
    def test_transient_error_stops_without_retry(self):
        _,s=self.data["TSLA"];fetch=Mock(side_effect=RuntimeError("unavailable"))
        result=recover_q4_eps(s,"TSLA",UNIVERSE["TSLA"],"2025-12-31",fetch,ASOF)
        self.assertTrue(result["partial"]);self.assertEqual(fetch.call_count,1)
        self.assertFalse(result["reportedQuarterlyEps"])
    def test_annual_amendment_disclosed_and_earnings_amendment_withheld(self):
        import copy
        ticker="TSLA";row,s=self.data[ticker];cik=UNIVERSE[ticker]; acc,name,end,value=RELEASES[ticker]
        primary=f"/Archives/edgar/data/{cik}/{acc}/{row['primary']}"
        exhibit=f"/Archives/edgar/data/{cik}/{acc}/{name}"
        files={primary:self.sources[f"{ticker}/primary-q4.htm"][0],exhibit:self.capture.z.read(f"{ticker}/official-release/{name}")}
        first=recover_q4_eps(s,ticker,cik,end.isoformat(),lambda p:files[p],ASOF)
        self.assertTrue(any("subsequently amended" in x for x in first["limitations"]))
        modified=copy.deepcopy(s)
        rec=modified["filings"]["recent"]
        ix=rec["accessionNumber"].index(row["accession"])
        for key,values in rec.items():
            if isinstance(values,list) and len(values)>ix: values.append(values[ix])
        rec["form"][-1]="8-K/A";rec["accessionNumber"][-1]="0000000042-26-000999"
        rec["filingDate"][-1]="2026-02-01";rec["items"][-1]="2.02"
        fetch=Mock()
        result=recover_q4_eps(modified,ticker,cik,end.isoformat(),fetch,ASOF)
        self.assertFalse(result["reportedQuarterlyEps"]);fetch.assert_not_called()
        self.assertTrue(any("amendment" in x for x in result["limitations"]))
    def test_primary_identity(self):
        raw=self.sources["NVDA/primary-q4.htm"][0]
        self.assertTrue(match_primary_cik(raw,UNIVERSE["NVDA"]))
        self.assertFalse(match_primary_cik(raw,UNIVERSE["SOFI"]))
    def test_non_gaap_heading_only_rejected(self):
        raw=b'''<table><tr><td colspan="2">Non-GAAP</td></tr><tr><td>Metric</td><td>Quarter ended</td></tr>
        <tr><td></td><td>December 31, 2025</td></tr><tr><td>Diluted net income per share</td><td>2.92</td></tr></table>'''
        self.assertIsNone(direct_table_eps(raw,dt.date(2025,12,31)))
if __name__=="__main__":unittest.main()
