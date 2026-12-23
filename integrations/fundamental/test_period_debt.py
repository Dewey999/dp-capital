import copy,unittest
from period_debt_fixture import load
from period_debt_evidence import extract_period_debt_evidence
from filing_extract import parse_xbrl
from datetime import date
class DebtTest(unittest.TestCase):
 @classmethod
 def setUpClass(cls):cls.fixtures={t:(raw,root,ns,kw) for t,raw,root,ns,kw in load() if t in ("NEE","PLD")}
 def apply(self,t,fn=None,kwmut=None):
  raw,root,ns,kw=self.fixtures[t]
  if fn:
   root=copy.deepcopy(root);fn(root)
  if kwmut:
   kw=copy.deepcopy(kw);kwmut(kw)
  return extract_period_debt_evidence(raw,root,ns,**kw)
 def test_actual(self):
  for t,d,n in [("NEE",113932000000,-108353000000),("PLD",36832482000,-34558985000)]:
   out=self.apply(t);self.assertEqual(out["debt"],d);self.assertEqual(out["netCash"],n)
 def test_dates(self):
  for t in self.fixtures:
   self.assertIsNone(self.apply(t,kwmut=lambda k:k["latest"].update(reportDate="2026-03-31")))
   self.assertIsNone(self.apply(t,kwmut=lambda k:k.update(cik=1)))
   self.assertIsNone(self.apply(t,kwmut=lambda k:k.update(asof=date(2026,10,1))))
 def test_scope(self):
  def alter(root,tag,old,new):
   found=0
   for e in root:
    if e.tag.endswith("}"+tag) and e.text and old in e.text:e.text=e.text.replace(old,new);found+=1
   self.assertGreater(found,0)
  for t,tag,old,new in [
   ("PLD","ScheduleOfDebtTableTextBlock","36,832,482","36,832,483"),
   ("PLD","FairValueByBalanceSheetGroupingTextBlock","Carrying Value","Estimated Fair Value"),
   ("PLD","ScheduleOfMaturitiesOfLongTermDebtTableTextBlock","36,832,482","36,832,483"),
   ("PLD","ScheduleOfMaturitiesOfLongTermDebtTableTextBlock","37,350,491","37,350,492"),
   ("PLD","ScheduleOfMaturitiesOfLongTermDebtTableTextBlock","379,347","379,348"),
   ("PLD","ScheduleOfMaturitiesOfLongTermDebtTableTextBlock","138,662","138,663"),
   ("PLD","ScheduleOfMaturitiesOfLongTermDebtTableTextBlock","Subtotal","Unrelated subtotal"),
   ("PLD","ScheduleOfMaturitiesOfLongTermDebtTableTextBlock","Unamortized premiums (discounts), net","Unrelated discount"),
   ("NEE","FairValueByBalanceSheetGroupingTextBlock","105,958","105,959"),
   ("NEE","FairValueByBalanceSheetGroupingTextBlock","NEE:","FPL:"),
   ("PLD","ScheduleOfDebtTableTextBlock","consolidated subsidiaries","unconsolidated subsidiaries"),
   ("NEE","FairValueByBalanceSheetGroupingTextBlock","financial instruments","discontinued operations financial instruments")]:
   self.assertIsNone(self.apply(t,fn=lambda r:alter(r,tag,old,new)),(t,tag,old))
 def test_conflicting_facts(self):
  def corrupt(root,tag,value,new):
   e=next(e for e in root if e.tag.endswith("}"+tag) and e.text==str(value));d=copy.deepcopy(e);d.text=str(new);root.append(d)
  self.assertIsNone(self.apply("NEE",fn=lambda r:corrupt(r,"CommercialPaper",3716000000,3717000000)))
  self.assertIsNone(self.apply("PLD",fn=lambda r:corrupt(r,"LongTermDebt",36832482000,36832483000)))
 def test_competing(self):
  def alter(root):
   e=next(e for e in root if e.tag.endswith("}CommercialPaper") and e.text=="3716000000");d=copy.deepcopy(e);d.tag=d.tag.replace("CommercialPaper","ShortTermBorrowings");root.append(d)
  self.assertIsNone(self.apply("NEE",fn=alter))
if __name__=="__main__":unittest.main()
