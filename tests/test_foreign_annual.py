"""Offline foreign annual coverage and failure cases."""
from pathlib import Path
import datetime
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]/'integrations/fundamental'))
from sec_fundamentals import normalize


class ForeignAnnual(unittest.TestCase):
    def sample(self, form='20-F', ticker='EXAMPLE', currency='USD', amended=False, conflict=False):
        fact = dict(form=form, start='2024-01-01', end='2024-12-31', filed='2025-02-20',
                    accn='0000000001-25-000001', val=100)
        recent = {k:[fact[v]] for k,v in [('form','form'),('accessionNumber','accn'),
                                          ('reportDate','end'),('filingDate','filed')]}
        if amended:
            recent['form'].append(form+'/A')
            recent['reportDate'].append(fact['end'])
            recent['filingDate'].append('2025-03-01')
            recent['accessionNumber'].append('0000000001-25-000002')
        data = [fact,dict(fact,val=200)] if conflict else [fact]
        facts = {'Revenues':{'units':{currency:data}},
                 'EarningsPerShareDiluted':{'units':{'USD/shares':[fact]}}}
        return normalize(dict(cik=1,facts={'us-gaap':facts}),
                         dict(cik=1,tickers=[ticker],sic='7374',filings=dict(recent=recent)),
                         'EXAMPLE',1,asof=datetime.date(2025,4,1))

    def test_verified_annual_only(self):
        for form in ['20-F','40-F']:
            r = self.sample(form)
            self.assertEqual(r['annual'][0]['revenue'],100)
            self.assertIsNone(r['annual'][0]['dilutedEps'])
            self.assertFalse(r['quarterly'])
            self.assertFalse(r['ttm'].get('revenue'))

    def test_unsupported(self):
        for kwargs in [dict(currency='EUR'),dict(ticker='OTHER'),dict(amended=True),
                       dict(conflict=True),dict(form='6-K')]:
            self.assertFalse(self.sample(**kwargs)['annual'],kwargs)


if __name__ == '__main__':
    unittest.main()
