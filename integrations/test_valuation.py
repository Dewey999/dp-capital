import re
import unittest
from valuation import fetch_valuation


class ValuationTest(unittest.TestCase):
    def fetch(self, metrics, symbol='TEST'):
        def finn(path, params):
            self.assertEqual(path, '/stock/metric')
            self.assertEqual(params, {'symbol': 'TEST', 'metric': 'all'})
            return {'symbol': symbol, 'metric': metrics}

        return fetch_valuation({'target': 'TEST'}, 'mock', finn,
                               lambda key, ttl, load: load(), ('mock',), re.compile('[A-Z]+'))

    def test_units_and_ratios(self):
        self.assertEqual(self.fetch({'marketCapitalization': 12340, 'peTTM': 24.5, 'forwardPE': 19.3}),
                         dict(ticker='TEST', marketCapUSD=12340000000, peTTM=24.5, forwardPE=19.3))

    def test_missing_estimate(self):
        self.assertEqual(self.fetch({'marketCapitalization': float('nan'), 'peTTM': -2}),
                         dict(ticker='TEST', marketCapUSD=None, peTTM=-2, forwardPE=None))

    def test_wrong_symbol(self):
        with self.assertRaises(ValueError):
            self.fetch({}, 'OTHER')


if __name__ == '__main__':
    unittest.main()
