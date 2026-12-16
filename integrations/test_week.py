"""Run with PYTHONPATH pointing to a patched backend source tree."""
import datetime as dt
from unittest.mock import patch
import unittest
import market


class WeekTest(unittest.TestCase):
    def setUp(self):
        market._CACHE.clear()

    def test_routing_and_cache(self):
        now = dt.datetime.now(dt.timezone.utc)
        stamp = (now - dt.timedelta(days=1)).replace(minute=0, second=0, microsecond=0)
        bar = dict(t=stamp.isoformat(), o=10, h=12, l=8, c=9, v=100)
        data = dict(target='TEST', chartVersion='week-v1', alpacaKey='mock', alpacaSecret='mock')
        with patch.object(market, 'get_json', return_value={'symbol':'TEST','bars':[bar]}) as api:
            for user in ('a', 'a', 'b'):
                result = market.fetch_intraday(data, user)
                self.assertEqual(result['intervalMinutes'], 30)
                self.assertEqual(len(result['bars']), 1)
                self.assertNotIn('mock', str(result))
            self.assertEqual(api.call_count, 2)
            self.assertEqual(api.call_args.args[2]['timeframe'], '30Min')
            self.assertEqual(api.call_args.args[2]['adjustment'], 'split')
            for bad in ({'symbol':'OTHER'}, {'symbol':'TEST','next_page_token':'more'}):
                api.return_value = bad
                with self.assertRaises(RuntimeError):
                    market.fetch_intraday(data, 'c')
            api.return_value = {'symbol':'TEST','bars':[]}
            self.assertNotIn('chartVersion', market.fetch_intraday({**data,'chartVersion':None}, 'd'))


if __name__ == '__main__':
    unittest.main()
