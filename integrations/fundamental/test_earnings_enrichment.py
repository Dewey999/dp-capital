import datetime as dt
import unittest
from earnings_enrichment import verified_release, compare_calendar_estimates, corroborate_calendar_timing

ASOF=dt.date(2026,12,23)
URL='https://www.sec.gov/Archives/edgar/data/42/000000004226000099/ex99.htm'

class TestEarningsEnrichment(unittest.TestCase):
    def verify(self,text,date='2026-10-20',url=URL):
        return verified_release('EXAMPLE',date,url,text,asof=ASOF)
    def test_actual_evidence(self):
        hit=self.verify('The Company issued its quarterly earnings release after market close on October 20, 2026.')
        self.assertEqual(hit['hour'],'amc'); self.assertTrue(hit['timingVerified'])
        self.assertEqual(self.verify('The company released its financial results before market open on 2026-10-20.')['hour'],'bmo')
    def test_no_scheduled_or_call_or_filing(self):
        for text in ('The company will release its earnings after market close on October 20, 2026.',
                     'The company planned to publish earnings after market close on October 20, 2026.',
                     'The earnings conference call took place after market close on October 20, 2026.',
                     'The SEC accepted the filing after market close on October 20, 2026.',
                     'The company issued its earnings release on October 20, 2026. The conference call was after market close.',
                     'The company did not issue its earnings release after market close on October 20, 2026.',
                     'The company released its earnings before market open on October 20, 2026. The company released its earnings after market close on October 20, 2026.'):
            self.assertIsNone(self.verify(text),text)
        self.assertIsNone(self.verify('The company released its earnings before market open on October 20, 2026.',date='2026-10-21'))
        self.assertIsNone(self.verify('The company released its earnings before market open on October 20, 2026.',url='https://bad.example/ex99'))
    def test_comparable_same_fiscal(self):
        new=dict(symbol='EXAMPLE',date='2027-02-10',quarter=4,year=2027,revenueEstimate=120,epsEstimate=3)
        old=dict(symbol='EXAMPLE',date='2026-02-11',quarter=4,year=2026,revenueActual=100,epsActual=2)
        self.assertEqual(compare_calendar_estimates('EXAMPLE',new,[old],asof=ASOF),{'revenue':.2,'dilutedEps':.5})
        self.assertEqual(compare_calendar_estimates('EXAMPLE',new,[{**old,'year':2025}],asof=ASOF),{})
        self.assertEqual(compare_calendar_estimates('EXAMPLE',new,[{**old,'epsActual':-1}],asof=ASOF),{'revenue':.2})
        self.assertEqual(compare_calendar_estimates('EXAMPLE',new,[old,{**old,'revenueActual':90}],asof=ASOF),{'dilutedEps':.5})
    def test_reported_not_issuer_verified(self):
        sec=[dict(date='2026-10-20',form='8-K',url=URL)]
        row=dict(symbol='EXAMPLE',date='2026-10-20',hour='amc',epsActual=1)
        r=corroborate_calendar_timing('EXAMPLE',[row],sec,asof=ASOF)
        self.assertEqual(len(r),1);self.assertFalse(r[0]['timingVerified']);self.assertTrue(r[0]['timingReported'])
        self.assertEqual(corroborate_calendar_timing('EXAMPLE',[row,{**row,'hour':'bmo'}],sec,asof=ASOF),[])
        self.assertEqual(corroborate_calendar_timing('EXAMPLE',[{**row,'epsActual':None}],sec,asof=ASOF),[])

if __name__=='__main__':unittest.main()
