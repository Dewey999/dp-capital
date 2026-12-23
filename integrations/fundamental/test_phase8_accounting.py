import datetime as dt,hashlib,json,os,unittest
from pathlib import Path
from zipfile import ZipFile
from sec_fundamentals import normalize
ROOT=Path(__file__).resolve().parent.parent
ASOF=dt.date(2026,12,23)
def archive(env,path):return Path(os.environ.get(env,str(ROOT/path)))
class AccountingPhase8(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.z=ZipFile(archive("DP_OWNER_EXPANDED_ARCHIVE","library-read-4bygk5j3/DP-Capital-Phase5-Public-SEC.zip"))
        cls.x=ZipFile(archive("DP_OWNER_XOM_ARCHIVE","library-read-zz75vt_n/DP-Capital-SEC-XOM-Successor.zip"))
    @classmethod
    def tearDownClass(cls):cls.z.close();cls.x.close()
    def fixture(self,t):
        z=self.x if t=="XOM" else self.z
        return json.loads(z.read(t+"/companyfacts.json")),json.loads(z.read(t+"/submissions.json"))
    def n(self,t,f,s):return normalize(f,s,t,int(s["cik"]),asof=ASOF)
    def test_xom_exact_current_noncurrent_and_same_source_ratios(self):
        f,s=self.fixture("XOM");h=self.n("XOM",f,s)["health"]
        self.assertEqual(h["debt"],34250000000);self.assertEqual(h["cash"],12153000000)
        self.assertEqual(h["netCash"],-22097000000)
        self.assertAlmostEqual(h["debtEquity"],34250000000/265789000000)
        self.assertEqual([p["value"] for p in h["debtComponents"]],[4523000000,29727000000])
        self.assertIn("capital lease obligations",h["debtBasis"])
        # False maturity source date withheld, not joined merely by accession.
        for r in f["facts"]["us-gaap"]["LongTermDebtAndCapitalLeaseObligations"]["units"]["USD"]:
            if r["end"]=="2026-09-30":r["filed"]="2026-11-03"
        self.assertIsNone(self.n("XOM",f,s)["health"]["debt"])
    def test_xom_missing_cash_or_equity_no_ratio(self):
        f,s=self.fixture("XOM")
        for r in f["facts"]["us-gaap"]["StockholdersEquity"]["units"]["USD"]:
            if r["end"]=="2026-09-30":r["filed"]="2026-11-03"
        h=self.n("XOM",f,s)["health"];self.assertEqual(h["debt"],34250000000);self.assertIsNone(h["debtEquity"])
        f,s=self.fixture("XOM");s={**s,"sic":"6021"}
        self.assertIsNone(self.n("XOM",f,s)["health"]["debt"])
    def test_cat_reserved_reference_and_signed_nci(self):
        f,s=self.fixture("CAT");x=self.n("CAT",f,s)
        path=archive("DP_CAT_REFERENCE","fundamental-phase8-evidence/CAT-reserved-official.json")
        raw=path.read_bytes();self.assertEqual(hashlib.sha256(raw).hexdigest(),"9a69547cd0f5e620de1c3d82672db99806049743016fb1cfbc429cc39410449e")
        refs=json.loads(raw)["references"];exact=0
        for r in refs:
            actual=next((v.get(r["field"]) for v in x[r["group"]] if v["end"]==r["periodEnd"]),None)
            if r["field"]=="netIncome":
                self.assertEqual(actual,r["expected"]);exact+=1
        self.assertEqual(exact,13)
        p=x["quarterly"][0]["provenance"]["netIncome"]
        self.assertEqual(p["method"],"calculated_parent_income_with_common_witness")
        self.assertEqual([r["value"] for r in p["facts"][0]["components"]],[3286000000,-1000000,3287000000])
        self.assertEqual(x["ttm"]["netIncome"],11831000000)
    def test_cat_wrong_sign_or_common_witness_withholds(self):
        for tag in ("NetIncomeLossAttributableToNoncontrollingInterest","NetIncomeLossAvailableToCommonStockholdersBasic"):
            f,s=self.fixture("CAT")
            for r in f["facts"]["us-gaap"][tag]["units"]["USD"]:
                if r.get("start")=="2026-07-01" and r["end"]=="2026-09-30":r["val"]+=1000000
                # Withdraw cumulative backup for this test so that no other
                # valid independently proved path can legitimately fill cell.
                if r.get("start")=="2026-01-01" and r["end"]=="2026-09-30":r["val"]+=1000000
            self.assertIsNone(self.n("CAT",f,s)["quarterly"][0]["netIncome"])
    def test_cat_direct_fact_takes_priority(self):
        f,s=self.fixture("CAT");g=f["facts"]["us-gaap"]
        row=next(r for r in g["NetIncomeLossAvailableToCommonStockholdersBasic"]["units"]["USD"] if r.get("start")=="2026-07-01" and r["end"]=="2026-09-30")
        g["NetIncomeLoss"]["units"]["USD"].append({**row,"val":123456789})
        x=self.n("CAT",f,s)
        self.assertEqual(x["quarterly"][0]["netIncome"],123456789)
        self.assertEqual(x["quarterly"][0]["provenance"]["netIncome"]["method"],"reported")
    def test_route_cat_recovery_no_new_calls(self):
        import types,re
        from unittest.mock import patch
        from sec_fundamentals import fundamentals
        f,s=self.fixture("CAT");cik=int(s["cik"]);calls=[]
        def facts(c):calls.append(("facts",c));return f
        def submissions(c):calls.append(("submissions",c));return s
        edgar=types.SimpleNamespace(_directory=lambda:{"CAT":cik},_fundamental_facts=facts,_fundamental_submissions=submissions)
        market=types.SimpleNamespace(TICKER=re.compile(r'^[A-Z]+$'),cached=lambda key,ttl,load,**kw:load())
        with patch.dict("sys.modules",{"edgar":edgar,"market":market}):
            result=fundamentals({"target":"CAT"},"fixture-only")
        self.assertEqual(result["quarterly"][0]["netIncome"],3287000000)
        self.assertEqual(calls,[("facts",cik),("submissions",cik)])
