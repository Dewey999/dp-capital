"""Actual-capture regression tests; no network or production data changes."""
import copy,datetime as dt,json,unittest,os
from pathlib import Path
from unittest.mock import Mock
from compare_sec_versions import OwnerCapture,UNIVERSE
from validate_q4_supplement import verify
from sec_fundamentals import normalize
from ttm_source_reconciliation import reconcile_ttm
ROOT=Path(__file__).resolve().parent.parent
CAPTURE=Path(os.environ.get("DP_OWNER_SEC_ARCHIVE","DP-Capital-Public-SEC-Validation.zip"))
SUPPLEMENT=Path(os.environ.get("DP_OWNER_Q4_ARCHIVE","DP-Capital-SEC-Q4-Evidence.zip"))
ASOF=dt.date(2026,12,23)

class TTMSourceActual(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        if not CAPTURE.exists() or not SUPPLEMENT.exists():raise unittest.SkipTest("owner public archives not present")
        cls.z=OwnerCapture(CAPTURE)
        supplement,_,_=verify()
        cls.files={
            "/Archives/edgar/data/1045810/000104581026000021/nvda-20260125_htm.xml":supplement["NVDA/prior-fy-xbrl.xml"][0],
            "/Archives/edgar/data/1045810/000104581026000101/nvda-20261025_htm.xml":cls.z.z.read("NVDA/filings/0001045810-26-000101/nvda-20261025_htm.xml")
        }
        cls.f,*_=cls.z.get("NVDA","companyfacts");cls.s,*_=cls.z.get("NVDA","submissions")
        cls.core=normalize(cls.f,cls.s,"NVDA",1045810,asof=ASOF)
    @classmethod
    def tearDownClass(cls):cls.z.close()
    def test_actual_two_sources_recover_without_mutation(self):
        fetch=Mock(side_effect=self.files.__getitem__)
        preserved=copy.deepcopy(self.core)
        out=reconcile_ttm(self.core,self.f,self.s,1045810,fetch,ASOF)
        for k,v in {"revenue":361808000000,"netIncome":226257000000,"grossProfit":271069000000,"operatingIncome":239090000000}.items():
            self.assertIsNone(self.core["ttm"][k]);self.assertEqual(out["ttm"][k],v)
            p=out["ttm"]["provenance"][k]
            self.assertEqual(p["declaredCumulativeRoundingBound"],1500000)
            self.assertEqual(p["roundingDifference"],1000000)
            self.assertEqual(len(p["facts"]),3)
            self.assertEqual({r["decimals"] for r in p["facts"]},{"-6"})
        self.assertEqual(fetch.call_count,2)
        self.assertEqual(self.core,preserved);self.assertEqual(out["ttm"]["fcf"],self.core["ttm"]["fcf"])
        self.assertFalse(out["partial"])
    def test_core_endpoint_conditional_integration_and_cache(self):
        from unittest.mock import patch
        import sys,types,re
        from sec_fundamentals import fundamentals
        market=types.ModuleType("market");market.TICKER=re.compile("^[A-Z.]+$")
        cache={}
        def cached(key,ttl,load,*,cache_if=None):
            if key in cache:return cache[key]
            result=load()
            if not cache_if or cache_if(result):cache[key]=result
            return result
        market.cached=cached
        edgar=types.ModuleType("edgar")
        edgar._directory=lambda:{"NVDA":1045810}
        edgar._fundamental_facts=Mock(return_value=self.f)
        edgar._fundamental_submissions=Mock(return_value=self.s)
        edgar._fundamental_bytes=Mock(side_effect=self.files.__getitem__)
        with patch.dict(sys.modules,{"market":market,"edgar":edgar}):
            first=fundamentals({"target":"NVDA"},"fixture")
            self.assertEqual(first["ttm"]["revenue"],361808000000)
            self.assertEqual(edgar._fundamental_bytes.call_count,2)
            self.assertEqual(edgar._fundamental_facts.call_count,1)
            self.assertEqual(edgar._fundamental_submissions.call_count,1)
            second=fundamentals({"target":"NVDA"},"fixture")
            self.assertEqual(first,second);self.assertEqual(edgar._fundamental_bytes.call_count,2)
            self.assertEqual(edgar._fundamental_facts.call_count,1)
    def test_other_four_no_conflict_no_extra_reads(self):
        for sym,cik in UNIVERSE.items():
            if sym=="NVDA":continue
            f,*_=self.z.get(sym,"companyfacts");s,*_=self.z.get(sym,"submissions")
            core=normalize(f,s,sym,cik,asof=ASOF);fetch=Mock()
            self.assertEqual(reconcile_ttm(core,f,s,cik,fetch,ASOF),core)
            fetch.assert_not_called()
    def test_discrepancy_outside_source_bound_preserved_null(self):
        core=copy.deepcopy(self.core)
        p=core["ttm"]["provenance"]["revenue"]
        p["quarterSumValue"]=p["alternateValue"]-2000000
        fetch=Mock(side_effect=self.files.__getitem__)
        out=reconcile_ttm(core,self.f,self.s,1045810,fetch,ASOF)
        self.assertIsNone(out["ttm"]["revenue"]);self.assertEqual(out["ttm"]["netIncome"],226257000000)
        self.assertEqual(fetch.call_count,2)
    def test_transport_failure_partial_and_no_retry(self):
        fetch=Mock(side_effect=RuntimeError("source temporarily unavailable"))
        out=reconcile_ttm(self.core,self.f,self.s,1045810,fetch,ASOF)
        self.assertTrue(out["partial"]);self.assertEqual(fetch.call_count,1)
        self.assertIsNone(out["ttm"]["revenue"])
    def test_source_precision_missing_or_wrong_value_withheld(self):
        def no_precision(path):return self.files[path].replace(b'decimals="-6"',b'decimals="unknown"')
        out=reconcile_ttm(self.core,self.f,self.s,1045810,no_precision,ASOF)
        self.assertFalse(out["partial"]);self.assertIsNone(out["ttm"]["revenue"])
        def wrong_value(path):return self.files[path].replace(b'>215938000000<',b'>215939000000<')
        out=reconcile_ttm(self.core,self.f,self.s,1045810,wrong_value,ASOF)
        self.assertIsNone(out["ttm"]["revenue"])
    def test_issuer_and_unsafe_xml_withheld(self):
        def wrong_issuer(path):return self.files[path].replace(b'0001045810',b'0001818874')
        out=reconcile_ttm(self.core,self.f,self.s,1045810,wrong_issuer,ASOF)
        self.assertFalse(out["partial"]);self.assertIsNone(out["ttm"]["revenue"])
        out=reconcile_ttm(self.core,self.f,self.s,1045810,lambda p:b'<!DOCTYPE x [<!ENTITY a "x">]><x>&a;</x>',ASOF)
        self.assertFalse(out["partial"]);self.assertIsNone(out["ttm"]["revenue"])
    def test_wrong_submission_or_source_and_covered_value_not_overwritten(self):
        s=copy.deepcopy(self.s);s["cik"]=123;fetch=Mock()
        self.assertEqual(reconcile_ttm(self.core,self.f,s,1045810,fetch,ASOF),self.core);fetch.assert_not_called()
        core=copy.deepcopy(self.core);core["ttm"]["revenue"]=123
        out=reconcile_ttm(core,self.f,self.s,1045810,self.files.__getitem__,ASOF)
        self.assertEqual(out["ttm"]["revenue"],123)
if __name__=="__main__":unittest.main()
