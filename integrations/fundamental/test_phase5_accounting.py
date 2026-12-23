import datetime as dt, unittest
from test_sec_fundamentals import fixture,fact,CIK,ASOF
from sec_fundamentals import normalize,pick,ttm_evidence_period,number,records
class Phase5(unittest.TestCase):
    def test_malformed_relevant_facts_partial_no_crash(self):
        f,s=fixture(); f["facts"]["us-gaap"]["NetIncomeLoss"]={"units":{"USD":[None,42]}}
        x=normalize(f,s,"EXAMPLE",CIK,asof=ASOF)
        self.assertTrue(x["partial"]); self.assertTrue(x["quarterly"])
        self.assertIsNone(x["quarterly"][0]["netIncome"])
        f["facts"]["us-gaap"]=None
        self.assertTrue(normalize(f,s,"EXAMPLE",CIK,asof=ASOF)["partial"])
    def test_oversized_values_and_negative_equity(self):
        self.assertFalse(number(10**10000))
        f,s=fixture(); facts=f["facts"]["us-gaap"]
        for r in facts["StockholdersEquity"]["units"]["USD"]:r["val"]=-10
        x=normalize(f,s,"EXAMPLE",CIK,asof=ASOF)
        self.assertIsNone(x["health"]["debtEquity"])
        self.assertTrue(any("nonpositive" in v for v in x["limitations"]))
    def test_ttm_period_requires_consistent_boundaries(self):
        p=lambda a,b:{"method":"fiscal_year_plus_current_ytd_minus_prior_ytd","facts":[{},{"end":b},{"end":a}]}
        good=p("2025-09-30","2026-09-30")
        other=p("2025-10-02","2026-09-30")
        self.assertEqual(ttm_evidence_period(good),("2025-10-01","2026-09-30"))
        self.assertIsNone(ttm_evidence_period(p("2025-08-01","2026-09-30")))
        self.assertIsNone(ttm_evidence_period({"components":{"a":good,"b":other}}))
    def test_conflicted_same_day_withheld_and_order_stable(self):
        rows=[(None,ASOF,ASOF,"0000000042-26-000002",0,"Cash",100,(),None,"10-Q"),(None,ASOF,ASOF,"0000000042-26-000001",0,"Cash",100,(),None,"10-Q")]
        self.assertEqual(pick(rows,None,ASOF),pick(list(reversed(rows)),None,ASOF))
        self.assertIsNone(pick([rows[0],(*rows[1][:6],101,*rows[1][7:])],None,ASOF))
