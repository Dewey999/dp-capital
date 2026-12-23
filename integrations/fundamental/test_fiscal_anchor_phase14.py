"""Actual 52-sample fiscal period and adversarial synthetic source guards."""
import datetime as dt,unittest
from sec_fundamentals import fiscal_annual_anchors
from audit_fiscal_anchor import audit,ASOF,ROOT

def row(s,e,fd,acc,form='10-K',parts=()):
    return (dt.date.fromisoformat(s),dt.date.fromisoformat(e),dt.date.fromisoformat(fd),acc,0,'Revenues',100,parts,None,form,None)
A='0000000042-26-000001';B='0000000042-25-000001';C='0000000042-24-000001'
def meta(*entries):
    return {'filings':{'recent':{k:[x[i] for x in entries] for i,k in enumerate(('form','accessionNumber','reportDate','filingDate'))}}}

class FiscalScope(unittest.TestCase):
    def setUp(self):
        self.a=row('2025-01-01','2025-12-31','2026-02-01',A)
        self.b=row('2024-01-01','2024-12-31','2026-02-01',A)
        self.c=row('2023-01-01','2023-12-31','2025-02-01',B)
        self.rolling=row('2025-04-01','2026-03-31','2026-05-01','0000000042-26-000002','10-Q')
        self.m=meta(('10-K',A,'2025-12-31','2026-02-01'))
    def test_rolling_10q_never_anchor_and_truncated_comparative_chain(self):
        self.assertEqual(fiscal_annual_anchors([self.a,self.b,self.c,self.rolling],self.m,ASOF),[self.a,self.b,self.c])
        # Even a rolling interval ending at the fiscal annual report date
        # cannot become an annual anchor based solely on duration.
        rolling=row('2025-01-01','2025-12-31','2026-02-01','0000000042-26-000004','10-Q')
        self.assertEqual(fiscal_annual_anchors([rolling],self.m,ASOF),[])
    def test_mismatch_ambiguous_or_disconnected_comparative_withheld(self):
        wrong=row('2025-01-01','2025-12-31','2026-03-01',A)
        self.assertEqual(fiscal_annual_anchors([wrong],self.m,ASOF),[])
        self.assertEqual(fiscal_annual_anchors([self.a,self.c],self.m,ASOF),[self.a])
        alternate=row('2024-01-02','2024-12-31','2026-02-01',A)
        self.assertEqual(fiscal_annual_anchors([self.a,self.b,alternate,self.c],self.m,ASOF),[self.a])
    def test_original_metadata_absent_or_conflicting(self):
        self.assertEqual(fiscal_annual_anchors([self.a],meta(),ASOF),[])
        self.assertEqual(fiscal_annual_anchors([self.a],meta(('10-K',A,'2025-12-31','2026-02-01'),('10-K',A,'2024-12-31','2026-02-01')),ASOF),[])
    def test_derived_same_annual_form_and_registration(self):
        d=(*self.a[:4],0,'NetInterestPlusNoninterestIncome',100,(self.a,self.a))
        self.assertEqual(fiscal_annual_anchors([d],self.m,ASOF),[d])
        mixed=(*self.a[:4],0,'NetInterestPlusNoninterestIncome',100,(self.a,self.rolling))
        self.assertEqual(fiscal_annual_anchors([mixed],self.m,ASOF),[])
        reg=row('2025-01-01','2025-12-31','2026-06-01',C,'S-1/A')
        self.assertEqual(fiscal_annual_anchors([reg],meta(),ASOF),[reg])

@unittest.skipUnless((ROOT/"fundamental-phase13-evidence/installed-replays").is_dir(),"Exact captured 52-issuer baseline unavailable")
class Actual52(unittest.TestCase):
    def test_only_amzn_fiscal_rows_replaced(self):
        x=audit();self.assertEqual(x['matched'],52);self.assertEqual(x['exact'],51)
        self.assertEqual(set(x['changed']),{'AMZN'})
        a=x['changed']['AMZN'];self.assertEqual(a['changedKeys'],['annual','statementFreshness'])
        self.assertEqual(a['annualAfter'],['2025-12-31','2024-12-31','2023-12-31','2022-12-31','2021-12-31'])
        self.assertEqual(a['quarterlyBefore'],a['quarterlyAfter'])
if __name__=='__main__':unittest.main()
