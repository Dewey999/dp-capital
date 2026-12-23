import copy,unittest
from period_debt_fixture import load
from cash_reconciliation_evidence import extract_cash_reconciliation,TOTAL,RESTRICTED,CASH
class CashTest(unittest.TestCase):
 @classmethod
 def setUpClass(cls):cls.fixtures={t:(raw,root,ns,kw) for t,raw,root,ns,kw in load() if t in ("BRK-B","BAC")}
 def run_case(self,t="BRK-B",mutate=None,mutate_kw=None):
  raw,root,ns,kw=self.fixtures[t]
  if mutate:root=copy.deepcopy(root);mutate(root)
  if mutate_kw:kw=copy.deepcopy(kw);mutate_kw(kw)
  return extract_cash_reconciliation(raw,root,ns,**kw)
 def test_actual(self):
  x=self.run_case();self.assertEqual(x["cash"],40700000000);self.assertEqual(x["aggregate"]["value"],41658000000);self.assertEqual(x["restricted"]["value"],958000000);self.assertEqual(sorted(v["value"] for v in x["components"]),[4666000000,36034000000]);self.assertIsNone(self.run_case("BAC"))
 def test_identity(self):
  for fn in (lambda k:k.update(cik=1),lambda k:k["latest"].update(reportDate="2026-03-31"),lambda k:k.update(ticker="WRONG")):self.assertIsNone(self.run_case(mutate_kw=fn))
 def test_amount_precision(self):
  def change(root,tag,val,attrs=None):
   e=next(e for e in root if e.tag.endswith("}"+tag) and e.text==str(val))
   if attrs:e.attrib.update(attrs)
   else:e.text=str(val+1000000)
  for tag,value,attrs in ((TOTAL,41658000000,None),(RESTRICTED,958000000,None),(CASH,36034000000,None),(CASH,4666000000,{"decimals":"-3"})):
   self.assertIsNone(self.run_case(mutate=lambda r:change(r,tag,value,attrs)))
 def test_scope(self):
  def change(root):
   for e in root.iter():
    if e.get("dimension")=="srt:ProductOrServiceAxis" and e.text=="brka:InsuranceAndOtherMember":e.attrib["dimension"]="srt:ConsolidatedEntitiesAxis"
  self.assertIsNone(self.run_case(mutate=change))
 def test_dont_override(self):
  def add(root):
   e=next(e for e in root if e.tag.endswith("}"+TOTAL) and e.text=="41658000000");d=copy.deepcopy(e);d.tag=d.tag.replace(TOTAL,CASH);d.text="40700000000";root.append(d)
  self.assertIsNone(self.run_case(mutate=add))
if __name__=="__main__":unittest.main()
