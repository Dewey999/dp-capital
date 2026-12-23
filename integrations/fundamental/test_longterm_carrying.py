import copy,unittest
from period_debt_fixture import load
from longterm_carrying_evidence import extract_longterm_carrying,BLOCK
class CarryTest(unittest.TestCase):
 @classmethod
 def setUpClass(cls):cls.fixtures={t:(raw,root,ns,kw) for t,raw,root,ns,kw in load() if t in ("META","RIVN","AMZN")}
 def run_case(self,t,mutate=None,mutate_kw=None):
  raw,root,ns,kw=self.fixtures[t]
  if mutate:root=copy.deepcopy(root);mutate(root)
  if mutate_kw:kw=copy.deepcopy(kw);mutate_kw(kw)
  return extract_longterm_carrying(raw,root,ns,**kw)
 def test_actual(self):
  for t,total,current in [("META",83669000000,True),("RIVN",4446000000,False),("AMZN",179952000000,True)]:
   x=self.run_case(t);self.assertEqual(x["longTermCarrying"],total);self.assertEqual(x["includesReportedCurrentMaturities"],current);self.assertTrue(x["notTotalDebt"]);self.assertNotIn("debtEquity",x)
  self.assertIn("note row",self.run_case("AMZN")["discountSource"])
 def test_identity(self):
  self.assertIsNone(self.run_case("META",mutate_kw=lambda k:k.update(cik=1)))
  self.assertIsNone(self.run_case("RIVN",mutate_kw=lambda k:k["latest"].update(reportDate="2026-03-31")))
 def test_notes(self):
  def edit(root,old,new):
   for e in root:
    if e.tag.endswith("}"+BLOCK) and e.text and old in e.text:e.text=e.text.replace(old,new)
  for t,old,new in [("META","84,000","84,001"),("META","(331)","(330)"),("META","(2,747)","(2,748)"),("META","Long-term debt, non-current","Total contractual obligations"),("AMZN","180,887","180,888"),("AMZN","(935)","(936)"),("AMZN","(6,827)","(6,828)"),("RIVN","4,446","4,445"),("RIVN","Condensed Consolidated Balance Sheets","unconsolidated balance sheets")]:
   self.assertIsNone(self.run_case(t,mutate=lambda r:edit(r,old,new)),(t,old))
 def test_conflict(self):
  def add(root):
   e=next(e for e in root if e.tag.endswith("}LongTermDebtNoncurrent") and e.text=="80922000000");d=copy.deepcopy(e);d.text="80922000001";root.append(d)
  self.assertIsNone(self.run_case("META",mutate=add))
if __name__=="__main__":unittest.main()
