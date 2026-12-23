import datetime as dt, unittest, sys, types, re, copy, os, importlib.util, tempfile, shutil, json
from pathlib import Path
from unittest.mock import patch
from test_sec_fundamentals import fixture, fact, CIK, ASOF
from sec_fundamentals import normalize
from install_sec_fundamentals import install
from install_sec_filing_details import install as install_filings

class Phase2(unittest.TestCase):
    def test_revenue_total_precedes_contract_subtotal(self):
        f,s=fixture(); facts=f["facts"]["us-gaap"]
        records=facts["RevenueFromContractWithCustomerExcludingAssessedTax"]["units"]["USD"]
        facts["Revenues"]={"units":{"USD":[{**row,"val":120} for row in records]}}
        result=normalize(f,s,"EXAMPLE",CIK,asof=ASOF)
        self.assertEqual(result["quarterly"][0]["revenue"],120)
        self.assertEqual(result["ttm"]["revenue"],480)
    def test_lender_not_contract_revenue(self):
        f,s=fixture(); facts=f["facts"]["us-gaap"]; s["sic"]="6199"
        template=facts["RevenueFromContractWithCustomerExcludingAssessedTax"]["units"]["USD"]
        facts["InterestIncomeExpenseNet"]={"units":{"USD":[{**row,"val":929452000} for row in template]}}
        facts["NoninterestIncome"]={"units":{"USD":[{**row,"val":455647000} for row in template]}}
        x=normalize(f,s,"SOFI-EXAMPLE",CIK,asof=ASOF)
        self.assertEqual(x["quarterly"][0]["revenue"],1385099000)
        self.assertIsNone(x["quarterly"][0]["fcf"])
        self.assertEqual(len(x["quarterly"][0]["provenance"]["revenue"]["facts"][0]["components"]),2)
        del facts["NoninterestIncome"]
        x=normalize(f,s,"SOFI-EXAMPLE",CIK,asof=ASOF)
        self.assertIsNone(x["quarterly"][0]["revenue"])
        self.assertFalse(x["partial"])
    def test_transport_partial_not_inherent_missing(self):
        f,s=fixture()
        self.assertFalse(normalize(f,s,"EXAMPLE",CIK,asof=ASOF)["partial"])
        x=normalize(None,s,"EXAMPLE",CIK,asof=ASOF)
        self.assertTrue(x["partial"]); self.assertEqual(len(x["filings"]),2)
        x=normalize(f,None,"EXAMPLE",CIK,asof=ASOF)
        self.assertTrue(x["partial"]); self.assertEqual(len(x["quarterly"]),4)
    def test_entrypoint_mocked(self):
        # Execute actual patched archived dispatcher with only transport/Firebase
        # boundary stubs; no third party installs, real network or authentication.
        root=Path(os.environ.get("DP_ARCHIVED_BACKEND_ROOT","./nonexistent-archives"))/"dpCapitalV1Api"
        if not root.exists():self.skipTest("Archived backend source not supplied.")
        f,s=fixture(); counts={"facts":0,"profile":0}
        cache={}
        def cached(key,ttl,load,*,cache_if=None):
            if key not in cache:
                raw=load()
                if cache_if is None or cache_if(raw): cache[key]=copy.deepcopy(raw)
                return raw
            return copy.deepcopy(cache[key])
        market=types.ModuleType("market")
        market.TICKER=re.compile(r"^[A-Z.]+$")
        market.cached=cached
        for name in ("fetch_market","fetch_overview","get_quotes","search_assets","option_ranges","fetch_intraday","contract_metadata","fetch_overview_v101","fetch_overview_v103","fetch_intraday_v103","earnings_reaction"):
            setattr(market,name,lambda *a: {})
        edgar=types.ModuleType("edgar")
        edgar._directory=lambda:{"FIX":CIK}
        def facts(cik): counts["facts"]+=1; return f
        def profile(cik):
            def load(): counts["profile"]+=1; return s
            return cached(("shared-submissions",cik),1800,load)
        edgar._fundamental_facts=facts; edgar._fundamental_submissions=profile
        policy=types.ModuleType("policy"); policy.PROJECT="fixture-only"; policy.permitted=lambda c:True
        fa=types.ModuleType("firebase_admin"); fa.initialize_app=lambda **k:None
        fa.auth=types.SimpleNamespace(verify_id_token=lambda *a,**k:{"uid":"fixture"})
        flask=types.ModuleType("flask")
        flask.Response=lambda body,**kwargs:types.SimpleNamespace(body=body,**kwargs)
        finnhub=types.ModuleType("finnhub")
        mods={"market":market,"edgar":edgar,"policy":policy,"firebase_admin":fa,"flask":flask,"finnhub":finnhub}
        with tempfile.TemporaryDirectory() as td,patch.dict(sys.modules,mods),patch.dict(os.environ,{"DP_CAPITAL_PROJECT":"fixture-only","DP_CAPITAL_ALLOWED_ORIGIN":"https://dewey999.github.io"},clear=True):
            path=Path(td)
            for name in ("main.py","edgar.py"): shutil.copy(root/name,path/name)
            install(path); install_filings(path)
            spec=importlib.util.spec_from_file_location("dispatcher",path/"main.py"); m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
            req=types.SimpleNamespace(headers={"Origin":"https://dewey999.github.io","Authorization":"Bearer fixture"},method="POST",
                 path="/sec-fundamentals",content_length=17,get_json=lambda **k:{"target":"FIX"})
            # Response fixture data is from 2026, environment's date is aligned to task.
            result=m.dpProApi(req); self.assertEqual(result.status,200)
            self.assertEqual(json.loads(result.body)["ticker"],"FIX")
            m.dpProApi(req); self.assertEqual(counts,{"facts":1,"profile":1})
            req.path="/sec-fundamental-filings"; result=m.dpProApi(req); self.assertEqual(result.status,200)
            self.assertEqual(json.loads(result.body)["ticker"],"FIX")
            self.assertEqual(counts,{"facts":1,"profile":1})
            req.headers.pop("Authorization");self.assertEqual(m.dpProApi(req).status,401)
            self.assertEqual(counts,{"facts":1,"profile":1})
            req.headers["Authorization"]="Bearer fixture";req.headers["Origin"]="https://invalid.example"
            self.assertEqual(m.dpProApi(req).status,403)

if __name__=="__main__": unittest.main()
