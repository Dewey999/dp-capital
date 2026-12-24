#!/usr/bin/env python3
"""Run python3 -B test_asset_keys.py; synthetic fixtures only. Do not serve or deploy."""
import unittest
from asset_keys import analyze
def source(chart='a',page='1',preload=None,worker='1',cal='1',change_worker=False,change_cal=False):
    chart_path='assets/js/price-chart.js'
    market_path='assets/js/market-intelligence.js'
    urls=[('<script src="{}?v={}"></script>'.format(chart_path,page)),('<link rel="preload" as="script" href="{}?v={}">'.format(chart_path,preload or page)),
        '<script src="'+market_path+'?v='+worker+'"></script>']
    values={'index.html':''.join(urls),chart_path:chart,market_path:"new Worker('analysis-worker-refactor.js?v="+worker+"')",
        'analysis-worker-refactor.js':"importScripts('assets/js/exchange-calendar.js?v="+cal+"','v9-engine-refactor.js?v=1');"+('/*changed*/' if change_worker else ''),
        'assets/js/exchange-calendar.js':'old' if not change_cal else 'new','v9-engine-refactor.js':'unchanged'}
    return lambda p:values[p].encode()
class AssetGate(unittest.TestCase):
    def test_stale_script_key(self):
        self.assertEqual(analyze(source(),source(chart='b'))['issues'][0]['reason'],'changed bytes reuse cache URL')
    def test_inconsistent_preload(self):
        self.assertEqual(analyze(source(),source(page='2',preload='1'))['issues'][0]['reason'],'preload and consumer URL(s) differ')
    def test_stale_transitive_worker_import(self):
        a=analyze(source(),source(worker='2',change_worker=True,change_cal=True))
        self.assertEqual([x['path'] for x in a['issues']],['assets/js/exchange-calendar.js'])
    def test_matching_keys_do_not_require_unrelated_bumps(self):
        self.assertEqual(analyze(source(),source(chart='b',page='2',worker='2',cal='2',change_worker=True,change_cal=True))['issues'],[])
if __name__=='__main__':unittest.main(verbosity=2)

