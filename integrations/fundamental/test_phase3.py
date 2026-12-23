import datetime as dt, unittest
from test_sec_fundamentals import fixture,fact,CIK,ASOF
from sec_fundamentals import normalize

class Phase3(unittest.TestCase):
    def test_exact_reported_q4_eps_from_8k(self):
        f,s=fixture(); facts=f["facts"]["us-gaap"]
        eps=facts["EarningsPerShareDiluted"]["units"]["USD/shares"]
        eps.pop(0)
        eps.append(fact("2025-10-01","2025-12-31",1.76,"0000000042-26-000050","8-K",filed="2026-02-01"))
        x=normalize(f,s,"EXAMPLE",CIK,asof=ASOF)
        q=x["quarterly"][-1]
        self.assertEqual(q["dilutedEps"],1.76)
        self.assertEqual(q["provenance"]["dilutedEps"]["method"],"reported_diluted_eps_exact_period")
        self.assertEqual(q["provenance"]["dilutedEps"]["facts"][0]["form"],"8-K")
        eps.append(fact("2025-10-01","2025-12-31",1.62,"0000000042-26-000051","8-K/A",filed="2026-02-02"))
        self.assertIsNone(normalize(f,s,"EXAMPLE",CIK,asof=ASOF)["quarterly"][-1]["dilutedEps"])
    def test_registration_annual_not_quarter_or_proforma(self):
        f,s=fixture(); facts=f["facts"]["us-gaap"]
        revenue=facts["RevenueFromContractWithCustomerExcludingAssessedTax"]["units"]["USD"]
        revenue.append(fact("2025-01-01","2025-12-31",18674000000,"0000000042-26-000060","S-1/A",filed="2026-05-01"))
        revenue.append(fact("2025-07-01","2025-09-30",999999,"0000000042-26-000060","S-1/A",filed="2026-05-01"))
        x=normalize(f,s,"EXAMPLE",CIK,asof=ASOF)
        self.assertEqual(x["annual"][0]["revenue"],18674000000)
        self.assertEqual(x["annual"][0]["provenance"]["revenue"]["facts"][0]["form"],"S-1/A")
        self.assertNotIn("2025-09-30",[row["end"] for row in x["quarterly"]])
        revenue.append(fact("2025-01-01","2025-12-31",123,"0000000042-26-000059","10-K",filed="2026-02-01"))
        rec=s["filings"]["recent"];rec["reportDate"]=[None]*len(rec["form"])
        for key,value in (("form","10-K"),("accessionNumber","0000000042-26-000059"),("filingDate","2026-02-01"),("reportDate","2025-12-31")):rec[key].append(value)
        self.assertEqual(normalize(f,s,"EXAMPLE",CIK,asof=ASOF)["annual"][0]["revenue"],123)
    def test_eps_yoy_requires_same_statement_comparative(self):
        f,s=fixture(); facts=f["facts"]["us-gaap"]
        for tag,node in facts.items():
            rows=next(iter(node["units"].values()))
            if not rows or "start" not in rows[0]: continue
            src=rows[-1]
            rows.append(fact("2025-07-01","2025-09-30",abs(src["val"])/2,"0000000042-25-000099"))
        eps=facts["EarningsPerShareDiluted"]["units"]["USD/shares"]
        eps[-2]["val"]=2
        result=normalize(f,s,"EXAMPLE",CIK,asof=ASOF)["quarterly"][0]
        self.assertIsNone(result["yoy"]["dilutedEps"])
if __name__=="__main__": unittest.main()
