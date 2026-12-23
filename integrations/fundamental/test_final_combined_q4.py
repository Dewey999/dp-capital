"""Integration of same-request anchor reuse, proof-aware cache and issuer FCF."""
import copy,unittest
from datetime import date
from test_phase10_q4_capture import sources,ASOF
from sec_fundamentals import normalize
from sec_reliability import SingleFlight
from reported_q4_eps import recover_q4_eps
from issuer_fcf_reconciliation import cached_q4_fcf_valid
class Combined(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
  cls.paths,profiles,facts,_=sources();cls.sub=profiles['META'];cls.cik=1326801
  cls.core=normalize(facts['META'],cls.sub,'META',cls.cik,asof=ASOF)
 def test_meta_scoped_note_values_and_no_extra_source_requests(self):
  cache=SingleFlight();calls=[]
  def fetch(p):calls.append(p);return self.paths[p]
  def load(core):return recover_q4_eps(self.sub,'META',self.cik,'2025-12-31',fetch,ASOF,cache_get=cache.get,core_evidence=core)
  a=load(self.core)
  self.assertEqual(len(calls),2);self.assertEqual(a['reportedQuarterlyEps'][0]['value'],8.88)
  self.assertNotIn('issuerFcfNote',a['reportedQuarterlyEps'][0])
  n=a['reportedQuarterlyIssuerFcf'][0]
  self.assertTrue(n['reviewOnlyNoValuation'])
  self.assertEqual(n['current']['quarter']['issuerFcf'],14077000000)
  self.assertEqual(n['current']['quarter']['standardFromReportedOperands'],14831000000)
  self.assertEqual(n['prior']['quarter']['issuerFcf'],13152000000)
  self.assertEqual(n['prior']['quarter']['standardFromReportedOperands'],13563000000)
  self.assertEqual(n['current']['annual']['issuerFcf'],43585000000)
  self.assertEqual(n['current']['annual']['standardFromReportedOperands'],46109000000)
  self.assertEqual(n['prior']['annual']['issuerFcf'],52103000000)
  self.assertEqual(n['prior']['annual']['standardFromReportedOperands'],54072000000)
  self.assertTrue(cached_q4_fcf_valid(n,self.core,self.sub,cik=self.cik,ticker='META',end=date(2025,12,31),asof=ASOF))
  self.assertEqual(load(self.core),a);self.assertEqual(len(calls),2)
  # Changed source or OCF invalidates positive receipt; must not retain stale supplemental value.
  changed=copy.deepcopy(self.core);row=next(r for r in changed['annual'] if r['end']=='2025-12-31')
  row['ocf']+=1;row['fcf']+=1
  self.assertFalse(cached_q4_fcf_valid(n,changed,self.sub,cik=self.cik,ticker='META',end=date(2025,12,31),asof=ASOF))
  b=load(changed);self.assertFalse(b.get('reportedQuarterlyIssuerFcf'));self.assertEqual(len(calls),4)
  self.assertEqual(load(changed),b);self.assertEqual(len(calls),4)
  # Previous verified context still safely deduplicates.
  self.assertEqual(load(self.core),a);self.assertEqual(len(calls),4)
 def test_missing_context_does_not_cache_out_later_issuer_note(self):
  calls=[];cache=SingleFlight()
  def fetch(p):calls.append(p);return self.paths[p]
  def load(core):return recover_q4_eps(self.sub,'META',self.cik,'2025-12-31',fetch,ASOF,cache_get=cache.get,core_evidence=core)
  first=load(None);self.assertEqual(len(calls),2);self.assertFalse(first.get('reportedQuarterlyIssuerFcf'))
  second=load(self.core);self.assertEqual(len(calls),4);self.assertTrue(second.get('reportedQuarterlyIssuerFcf'))
  self.assertEqual(load(self.core),second);self.assertEqual(len(calls),4)

class RouteAttach(unittest.TestCase):
 def test_explicit_q4_attach_only_existing_two_paths(self):
  import sys,types
  from unittest.mock import patch
  import sec_filing_details as filing
  from sec_reliability import SingleFlight
  Combined.setUpClass();x=Combined();cache=SingleFlight();calls=[]
  def fetch(p):calls.append(p);return x.paths[p]
  market=types.ModuleType("market");import re
  market.TICKER=re.compile(r"^[A-Z0-9.\-]{1,16}$")
  edgar=types.ModuleType("edgar");edgar._directory=lambda:{"META":x.cik}
  edgar._fundamental_submissions=lambda cik:x.sub;edgar._fundamental_bytes=fetch
  rel=types.ModuleType("sec_reliability");rel.cached=cache.get;rel.peek=cache.peek
  rel.invalidate=cache.invalidate
  cache.get(("sec-directory",),1800,lambda:{"META":x.cik})
  cache.get(("sec-fundamentals-v5",x.cik,"META"),1800,lambda:x.core)
  # Frozen successful compact base receipt fixture isolates Q4 processing;
  # not claiming complete actual base network capture.
  base={"ticker":"META","identityVerified":True,"partial":False,"filings":[{"form":"10-K"}],"limitations":[]}
  with patch.dict(sys.modules,{"market":market,"edgar":edgar,"sec_reliability":rel}),patch.object(filing,"extract_details",return_value=base):
   normal=filing.enrich({"target":"META"},"mock")
   self.assertNotIn("reportedQuarterlyIssuerFcf",normal);self.assertEqual(calls,[])
   q4=filing.enrich({"target":"META","q4End":"2025-12-31"},"mock")
   self.assertEqual(len(calls),2);self.assertEqual(q4["reportedQuarterlyIssuerFcf"][0]["current"]["quarter"]["issuerFcf"],14077000000)
   self.assertEqual(filing.enrich({"target":"META","q4End":"2025-12-31"},"mock"),q4);self.assertEqual(len(calls),2)

if __name__=="__main__":unittest.main()
