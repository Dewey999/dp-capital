"""Captured Visa negative→verified proof context recovery without new auto calls."""
import copy,unittest
import test_selected_class_q4 as visa
from test_selected_class_q4 import ASOF,C,T,END
from sec_reliability import SingleFlight
from reported_q4_eps import recover_q4_eps,_q4_cache_context
class Context(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
  if not getattr(visa.ActualClass,"__unittest_skip__",False):visa.ActualClass.setUpClass()
  else:raise unittest.SkipTest("actual Visa capture unavailable")
 def test_actual_negative_context_does_not_mask_verified_class(self):
  x=visa.ActualClass();proof=x.proof();calls=[];cache=SingleFlight()
  def fetch(p):calls.append(p);return x.files[p]
  no=recover_q4_eps(x.sub,T,C,str(END),fetch,ASOF,cache_get=cache.get,core_evidence=x.core)
  self.assertFalse(no["reportedQuarterlyEps"]);self.assertEqual(len(calls),2)
  self.assertEqual(recover_q4_eps(x.sub,T,C,str(END),fetch,ASOF,cache_get=cache.get,core_evidence=x.core),no)
  self.assertEqual(len(calls),2)
  yes=recover_q4_eps(x.sub,T,C,str(END),fetch,ASOF,cache_get=cache.get,core_evidence=x.core,class_evidence=proof)
  self.assertEqual(yes["reportedQuarterlyEps"][0]["value"],3.19);self.assertEqual(yes["reportedQuarterlyEps"][0]["priorComparable"]["value"],2.62)
  self.assertEqual(len(calls),4)  # different proof on explicit request, bounded 2 calls
  self.assertEqual(recover_q4_eps(x.sub,T,C,str(END),fetch,ASOF,cache_get=cache.get,core_evidence=x.core,class_evidence=proof),yes)
  self.assertEqual(len(calls),4)
 def test_change_only_relevant_proof_changes_key(self):
  x=visa.ActualClass();a=x.proof();ctx=_q4_cache_context(x.core,a,x.sub,T,END)
  unrelated=copy.deepcopy(x.core);unrelated["unrelated"]=456
  self.assertEqual(_q4_cache_context(unrelated,a,x.sub,T,END),ctx)
  changed=copy.deepcopy(a);changed["current"]["eps"]=12.31
  self.assertNotEqual(_q4_cache_context(x.core,changed,x.sub,T,END),ctx)
  self.assertNotEqual(_q4_cache_context(x.core,None,x.sub,T,END),ctx)
  self.assertNotEqual(_q4_cache_context(x.core,a,x.sub,"V28",END),ctx)
  annual_changed=copy.deepcopy(x.core)
  row=next(r for r in annual_changed["annual"] if r["end"]==END.isoformat())
  row["accession"]="0001403161-26-999999"
  self.assertNotEqual(_q4_cache_context(annual_changed,a,x.sub,T,END),ctx)
  ocf_changed=copy.deepcopy(x.core)
  row=next(r for r in ocf_changed["annual"] if r["end"]==END.isoformat())
  row["ocf"]=(row.get("ocf") or 0)+1
  self.assertNotEqual(_q4_cache_context(ocf_changed,a,x.sub,T,END),ctx)
  provenance_changed=copy.deepcopy(x.core)
  row=next(r for r in provenance_changed["annual"] if r["end"]==END.isoformat())
  row.setdefault("provenance",{})["capex"]={"method":"different"}
  self.assertNotEqual(_q4_cache_context(provenance_changed,a,x.sub,T,END),ctx)
  irrelevant=copy.deepcopy(x.core)
  row=next(r for r in irrelevant["annual"] if r["end"]==END.isoformat())
  row["grossProfit"]=123
  self.assertEqual(_q4_cache_context(irrelevant,a,x.sub,T,END),ctx)
if __name__=="__main__":unittest.main()
