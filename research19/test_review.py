import csv,datetime,json,sys,unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'integrations/fundamental'))
import sec_fundamentals as sec

class Rules(unittest.TestCase):
    def rows(self,tag='Revenues',ticker='HOOD',cik=1783879,sic='6211',conflict=False,end='2026-09-30'):
        row=dict(start='2026-07-01',end=end,filed='2026-10-28',form='10-Q',accn='0001783879-26-000167',val=100)
        pool=[row,dict(row,val=200)] if conflict else [row]
        return sec.reviewed_financial_rows({tag:{'units':{'USD':pool}}},datetime.date(2026,12,23),cik,ticker,sic)[1]
    def test_identity(self):
        self.assertTrue(self.rows())
        self.assertFalse(self.rows(cik=1))
        self.assertFalse(self.rows(sic='6199'))
        self.assertFalse(self.rows(ticker='SOFI'))
    def test_partial_or_conflicting(self):
        self.assertFalse(self.rows(tag='RevenueFromContractWithCustomerExcludingAssessedTax'))
        self.assertFalse(self.rows(conflict=True))
        self.assertFalse(self.rows(end='2026-10-01'))

@unittest.skipUnless(Path('receipts.json').exists(),'requires frozen replay directory')
class Replay(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.data=json.loads(Path('receipts.json').read_bytes())
        cls.cells=list(csv.DictReader(Path('cells.csv').read_text().splitlines()))
    def test_preservation(self):
        for r in self.cells:
            if r['phase20']: self.assertEqual(r['hybrid'],r['phase20'],r)
    def test_originals(self):
        additions=0
        for r in self.cells:
            if r['period'] not in ('quarterly','annual'):continue
            if r['candidate'] and not r['baseline']:
                self.assertEqual(float(r['original']),float(r['candidate']),r)
                additions+=1
        self.assertGreaterEqual(additions,161)
    def test_eight_quarters(self):
        for s in ('HOOD','MSTR','COIN'):
            core=self.data[s]['core']
            self.assertEqual(len(core['quarterly']),8)
            self.assertEqual(len(core['annual']),5)
            for row in core['quarterly']+core['annual']:
                self.assertIsNotNone(row['revenue'])
                self.assertTrue(row['provenance']['revenue']['facts'])
            for k in ('revenue','netIncome','fcf','grossProfit','operatingIncome'):
                if core['ttm'].get(k) is not None:
                    self.assertEqual(sum(r[k] for r in core['quarterly'][:4]),core['ttm'][k])
            self.assertAlmostEqual(core['ttm']['netMargin'],100*core['ttm']['netIncome']/core['ttm']['revenue'])
    def test_accounting_scope(self):
        hood=self.data['HOOD']['core']
        self.assertEqual(hood['ttm']['revenue'],5082000000)
        self.assertEqual(hood['ttm']['fcf'],3013000000)
        self.assertIsNone(hood['health']['debt'])
        self.assertIsNone(self.data['COIN']['core']['ttm']['fcf'])
        self.assertEqual(self.data['SOFI']['core']['quarterly'][0]['revenue'],1385099000)
        self.assertIsNone(self.data['SOFI']['core']['ttm']['fcf'])
        self.assertFalse(self.data['SPCX']['core']['ttm'])
        self.assertFalse(self.data['ANT']['core']['quarterly'])

if __name__=='__main__':unittest.main()
