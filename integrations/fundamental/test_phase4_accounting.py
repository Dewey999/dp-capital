import datetime as dt,unittest,re,os
from pathlib import Path
from test_sec_fundamentals import fixture,fact,CIK,ASOF
from sec_fundamentals import normalize
from financial_health_evidence import extract_financial_health_evidence
from compare_sec_versions import OwnerCapture

class Phase4Accounting(unittest.TestCase):
    def test_bank_explicit_net_revenue_over_partial_contract_and_composite(self):
        f,s=fixture();s["sic"]="6021";facts=f["facts"]["us-gaap"]
        template=facts["RevenueFromContractWithCustomerExcludingAssessedTax"]["units"]["USD"]
        facts["InterestIncomeExpenseNet"]={"units":{"USD":[{**r,"val":100} for r in template]}}
        facts["NoninterestIncome"]={"units":{"USD":[{**r,"val":50} for r in template]}}
        facts["RevenuesNetOfInterestExpense"]={"units":{"USD":[{**r,"val":151} for r in template]}}
        result=normalize(f,s,"EXAMPLE",CIK,asof=ASOF)
        self.assertEqual(result["quarterly"][0]["revenue"],151)
        self.assertEqual(result["quarterly"][0]["provenance"]["revenue"]["facts"][0]["tag"],"RevenuesNetOfInterestExpense")
    def test_insurer_explicit_total_only_and_no_gross_subtotal(self):
        f,s=fixture();s["sic"]="6324";facts=f["facts"]["us-gaap"]
        template=facts["RevenueFromContractWithCustomerExcludingAssessedTax"]["units"]["USD"]
        facts["Revenues"]={"units":{"USD":[{**r,"val":1000} for r in template]}}
        facts["CostOfRevenue"]={"units":{"USD":[{**r,"val":50} for r in template]}}
        del facts["GrossProfit"]
        x=normalize(f,s,"INSURANCE",CIK,asof=ASOF);self.assertEqual(x["quarterly"][0]["revenue"],1000)
        self.assertIsNone(x["quarterly"][0]["grossProfit"])
        del facts["Revenues"]
        x=normalize(f,s,"INSURANCE",CIK,asof=ASOF);self.assertIsNone(x["quarterly"][0]["revenue"])
    def test_successor_or_class_symbol_identity(self):
        f,s=fixture();s["tickers"]=[]
        x=normalize(f,s,"XOM",CIK,asof=ASOF)
        self.assertFalse(x["identityVerified"]);self.assertFalse(x["quarterly"])
        s["tickers"]=["BRK-B"]
        x=normalize(f,s,"BRK.B",CIK,asof=ASOF)
        self.assertTrue(x["identityVerified"]);self.assertTrue(x["quarterly"])
        x=normalize(f,s,"BRK.A",CIK,asof=ASOF)
        self.assertFalse(x["identityVerified"]);self.assertFalse(x["quarterly"])
    def test_16_week_observed_fiscal_q4(self):
        f,s=fixture();facts=f["facts"]["us-gaap"]
        # Actual dates describe a 364-day year with three 12-week quarters and
        # 16-week Q4; Q4 end/start must derive from observed FY and YTD.
        periods=[("2025-09-01","2025-11-23",100),("2025-11-24","2026-02-15",110),("2026-02-16","2026-05-10",120)]
        for tag in ("RevenueFromContractWithCustomerExcludingAssessedTax","NetIncomeLoss","EarningsPerShareDiluted"):
            unit="USD/shares" if tag=="EarningsPerShareDiluted" else "USD"
            rs=[fact(a,b,v,f"0000000042-26-{i:06}",filed=b) for i,(a,b,v) in enumerate(periods)]
            rs.extend([fact("2025-09-01","2026-05-10",330,"0000000042-26-000002",filed="2026-06-01"),
                       fact("2025-09-01","2026-08-30",480,"0000000042-26-000003","10-K",filed="2026-10-01")])
            facts[tag]={"units":{unit:rs}}
        rec=s["filings"]["recent"];rec["reportDate"]=[None]*len(rec["form"])
        for key,value in (("form","10-K"),("accessionNumber","0000000042-26-000003"),("filingDate","2026-10-01"),("reportDate","2026-08-30")):rec[key].append(value)
        x=normalize(f,s,"LONGQ4",CIK,asof=ASOF)
        q=next(r for r in x["quarterly"] if r["end"]=="2026-08-30")
        self.assertEqual(q["start"],"2026-05-11");self.assertEqual(q["revenue"],150);self.assertIsNone(q["dilutedEps"])
        self.assertEqual((dt.date.fromisoformat(q["end"])-dt.date.fromisoformat(q["start"])).days+1,112)
    def test_eps_yoy_uses_direct_current_statement_comparative(self):
        f,s=fixture();facts=f["facts"]["us-gaap"]
        for tag,node in facts.items():
            rows=next(iter(node["units"].values()))
            if not rows or "start" not in rows[0]:continue
            latest=rows[-1]
            rows.append(fact("2025-07-01","2025-09-30",3 if tag=="EarningsPerShareDiluted" else latest["val"],"0000000042-26-000099",filed="2026-11-01"))
            if tag=="EarningsPerShareDiluted":
                latest["val"]=2
                rows.append(fact("2025-07-01","2025-09-30",1,latest["accn"],filed=latest["filed"]))
        x=normalize(f,s,"EXAMPLE",CIK,asof=ASOF);latest=x["quarterly"][0]
        self.assertEqual(latest["yoy"]["dilutedEps"],100)
        e=latest["yoyComparisons"]["dilutedEps"]
        self.assertEqual(e["prior"],1);self.assertEqual(e["sourceBasis"],"same_current_filing_reported_comparative")
        self.assertEqual(e["priorProvenance"]["facts"][0]["accession"],latest["accession"])
    def test_negative_prior_absolute_only(self):
        f,s=fixture();facts=f["facts"]["us-gaap"]
        for tag,node in facts.items():
            rows=next(iter(node["units"].values()))
            if not rows or "start" not in rows[0]:continue
            source=rows[-1]
            rows.append(fact("2025-07-01","2025-09-30",-10 if tag=="NetIncomeLoss" else source["val"],"0000000042-25-000099"))
        latest=normalize(f,s,"EXAMPLE",CIK,asof=ASOF)["quarterly"][0]
        self.assertIsNone(latest["yoy"]["netIncome"])
        e=latest["yoyComparisons"]["netIncome"];self.assertEqual(e["changeAbsolute"],-10);self.assertEqual(e["status"],"nonpositive_prior")

class DebtActual(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        p=Path(os.environ.get("DP_OWNER_SEC_ARCHIVE","DP-Capital-Public-SEC-Validation.zip"))
        if not p.exists():raise unittest.SkipTest("owner capture unavailable")
        cls.z=OwnerCapture(p); cls.acc="0001628280-26-066775";base=f"TSLA/filings/{cls.acc}/"
        cls.inst=base+"tsla-20260930_htm.xml";cls.lab=base+"tsla-20260930_lab.xml"
        cls.raw=cls.z.z.read(cls.inst);cls.labels=cls.z.z.read(cls.lab)
        cls.kwargs=dict(cik=1318605,end="2026-09-30",accession=cls.acc,filed="2026-10-22",
           instance_url=cls.z.records[cls.inst]["url"],labels_url=cls.z.records[cls.lab]["url"])
    @classmethod
    def tearDownClass(cls):cls.z.close()
    def test_actual_tesla_consolidated_debt_and_finance_leases(self):
        x=extract_financial_health_evidence(self.raw,self.labels,**self.kwargs)
        self.assertEqual(x["debt"],9523000000);self.assertEqual(x["calculatedNetCash"],8330000000)
        self.assertAlmostEqual(x["calculatedDebtEquity"],.10665367514475467)
    def test_mismatch_or_bad_labels_withheld(self):
        self.assertIsNone(extract_financial_health_evidence(self.raw,re.sub(rb"Current portion of debt and finance leases|Long term debt and finance leases current",b"Current liabilities subtotal",self.labels,flags=re.I),**self.kwargs))
        self.assertIsNone(extract_financial_health_evidence(self.raw,self.labels,**{**self.kwargs,"end":"2026-09-29"}))
        self.assertIsNone(extract_financial_health_evidence(self.raw,self.labels,**{**self.kwargs,"instance_url":"https://example.org/x.xml"}))
if __name__=="__main__":unittest.main()
