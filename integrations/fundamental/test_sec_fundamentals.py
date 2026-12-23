import datetime as dt
import pathlib
import os
import shutil
import tempfile
import unittest
from sec_fundamentals import normalize
from install_sec_fundamentals import install
from install_sec_filing_details import install as install_filings

ASOF=dt.date(2026,12,23)
CIK=42
def fact(start,end,amount,acc,form="10-Q",filed=None):
    row=dict(end=end,filed=filed or end,val=amount,accn=acc,form=form)
    if start is not None: row["start"]=start
    return row

def fixture():
    periods=[("2025-10-01","2025-12-31"),("2026-01-01","2026-03-31"),("2026-04-01","2026-06-30"),("2026-07-01","2026-09-30")]
    facts={}
    for tag,val in [("RevenueFromContractWithCustomerExcludingAssessedTax",100),("GrossProfit",60),("OperatingIncomeLoss",-10),
                    ("NetIncomeLoss",-20),("NetCashProvidedByUsedInOperatingActivities",30),("PaymentsToAcquirePropertyPlantAndEquipment",10),
                    ("EarningsPerShareDiluted",-2)]:
        facts[tag]={"units":{"USD/shares" if tag=="EarningsPerShareDiluted" else "USD":[fact(s,e,val,f"0000000042-26-{i:06}") for i,(s,e) in enumerate(periods)]}}
    for tag,val in [("CashAndCashEquivalentsAtCarryingValue",50),("DebtCurrent",10),("LongTermDebtNoncurrent",70),("StockholdersEquity",40),
                    ("AssetsCurrent",200),("LiabilitiesCurrent",100)]:
        facts[tag]={"units":{"USD":[fact(None,"2026-09-30",val,"0000000042-26-000003")]}}
    return {"cik":CIK,"facts":{"us-gaap":facts}},{"cik":"42","sicDescription":"Example industry","filings":{"recent":{
        "form":["4","10-K","8-K"],"filingDate":["2026-10-01","2026-10-01","2027-01-01"],"accessionNumber":["0000000042-26-000009","0000000042-26-000008","0000000042-27-000001"]}}}

class Test(unittest.TestCase):
    def run_normal(self,f,s): return normalize(f,s,"EXAMPLE",CIK,asof=ASOF)
    def test_ttm(self):
        f,s=fixture(); x=self.run_normal(f,s)
        self.assertEqual(x["ttm"]["revenue"],400)
        self.assertEqual(x["ttm"]["netMargin"],-20)
        self.assertEqual(x["ttm"]["fcf"],80)
        self.assertEqual(x["ttm"]["grossMargin"],60)
        self.assertEqual(x["health"]["netCash"],-30)
        self.assertEqual(x["health"]["debtEquity"],2)
        self.assertEqual(x["segments"],[])
        self.assertEqual(len(x["filings"]),2)
    def test_future_conflict(self):
        f,s=fixture(); rows=f["facts"]["us-gaap"]["NetIncomeLoss"]["units"]["USD"]
        rows.append({**rows[-1],"val":555,"filed":"2027-01-01"})
        self.assertEqual(self.run_normal(f,s)["ttm"]["netIncome"],-80)
        rows.append({**rows[-2],"val":33})
        self.assertIsNone(self.run_normal(f,s)["ttm"]["netIncome"])
    def test_wrong_issuer(self):
        f,s=fixture(); s["cik"]=43
        self.assertFalse(self.run_normal(f,s)["quarterly"])
    def test_missing_debt(self):
        f,s=fixture(); del f["facts"]["us-gaap"]["DebtCurrent"]
        self.assertIsNone(self.run_normal(f,s)["health"]["debt"])
    def test_annual_not_quarter(self):
        f,s=fixture(); f["facts"]["us-gaap"]["NetIncomeLoss"]["units"]["USD"].append(fact("2025-01-01","2025-12-31",999,"0000000042-26-000000","10-K"))
        self.assertEqual(self.run_normal(f,s)["ttm"]["netIncome"],-80)
    def test_fiscal_q4_derived_without_eps(self):
        f,s=fixture(); facts=f["facts"]["us-gaap"]
        for tag,node in facts.items():
            if tag not in ("RevenueFromContractWithCustomerExcludingAssessedTax","NetIncomeLoss","EarningsPerShareDiluted"): continue
            rows=next(iter(node["units"].values()))
            base=rows[0]["val"]; rows.pop(0)
            # Comparison periods share exact FY start.
            rows.extend([fact("2025-01-01","2025-09-30",3*base,"0000000042-25-000006",filed="2025-11-01"),
                         fact("2025-01-01","2025-12-31",4*base,"0000000042-26-000006","10-K",filed="2026-02-01")])
        # Anchor the synthetic audited FY to its exact original annual
        # filing metadata (rather than an unrelated reportDate-less 10-K).
        rec=s["filings"]["recent"];rec["reportDate"]=[None]*len(rec["form"])
        for key,value in (("form","10-K"),("accessionNumber","0000000042-26-000006"),("filingDate","2026-02-01"),("reportDate","2025-12-31")):rec[key].append(value)
        x=self.run_normal(f,s); q=x["quarterly"][-1]
        self.assertEqual(q["start"],"2025-10-01")
        self.assertEqual(q["revenue"],100)
        self.assertEqual(q["netIncome"],-20)
        self.assertEqual(x["ttm"]["revenue"],400)
        self.assertEqual(x["ttm"]["netIncome"],-80)
        self.assertIsNone(q["dilutedEps"])
        self.assertEqual(q["provenance"]["revenue"]["method"],"cumulative_difference")
        self.assertEqual(len(q["provenance"]["revenue"]["facts"]),2)
        # A conflicting later restatement makes the separate-filing subtraction unsafe.
        rows=facts["RevenueFromContractWithCustomerExcludingAssessedTax"]["units"]["USD"]
        rows.append(fact("2025-01-01","2025-09-30",301,"0000000042-26-000777",filed="2026-11-01"))
        self.assertNotIn("2025-12-31",[r["end"] for r in self.run_normal(f,s)["quarterly"]])
    def test_yoy_comparable_periods_only(self):
        f,s=fixture()
        for tag,node in f["facts"]["us-gaap"].items():
            rows=next(iter(node["units"].values()))
            if not rows or "start" not in rows[0]: continue
            source=rows[-1]
            rows.append(fact("2025-07-01","2025-09-30",source["val"]/2,"0000000042-25-000099"))
        latest=self.run_normal(f,s)["quarterly"][0]
        self.assertEqual(latest["yearAgo"]["end"],"2025-09-30")
        self.assertEqual(latest["yoy"]["revenue"],100)
        self.assertIsNone(latest["yoy"]["netIncome"]) # negative comparator, not spurious percentage
        f["facts"]["us-gaap"]["RevenueFromContractWithCustomerExcludingAssessedTax"]["units"]["USD"][-1]["start"]="2025-07-15"
        self.assertNotIn("yoy",self.run_normal(f,s)["quarterly"][0])
    def test_install_on_archived_services(self):
        source=pathlib.Path(os.environ.get("DP_ARCHIVED_BACKEND_ROOT","./nonexistent-archives"))
        if not source.exists():self.skipTest("Archived backend source not supplied; no install verification claimed.")
        for name in ("dpCapitalV1Api","dpCapitalVaultPilot"):
            self.assertTrue((source/name).exists(),name)
            with tempfile.TemporaryDirectory() as td:
                dst=pathlib.Path(td)
                for f in ("main.py","edgar.py"): shutil.copy(source/name/f,dst/f)
                install(dst)
                install_filings(dst)
                self.assertIn("'sec-fundamentals'",(dst/"main.py").read_text())
                self.assertIn("'sec-fundamental-filings'",(dst/"main.py").read_text())
                with self.assertRaises(ValueError): install(dst)

if __name__=="__main__": unittest.main()
