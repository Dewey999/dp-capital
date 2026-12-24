#!/usr/bin/env python3
"""Small deterministic statistical/ledger and historical replay shape checks, no browser or network."""
from pathlib import Path
import runpy, unittest, sys, json, gzip, copy
here=Path(__file__).resolve().parent
M=runpy.run_path(str(here/'phase4-market-matrix.py'));R=runpy.run_path(str(here/'phase4-market-report.py'))
ARMS=M['ARMS']
class Audit(unittest.TestCase):
    def test_design_balance_and_reproducibility(self):
        a=M['plan'](12,202612244)
        self.assertEqual(len(a),12);self.assertEqual(a,M['plan'](12,202612244))
        self.assertNotEqual(a,M['plan'](12,202612245))
        self.assertNotEqual(a[:6],a[6:])
    def test_complete_ledger_and_failure_retention(self):
        orders=M['plan'](6,54);p={'schema':1,'orders':orders,'sourceSHA256':{arm:{'identity':'p3' if arm=='p3copy' else arm} for arm in ARMS}}
        plan=[{'block':i+1,'campaign':1,'position':j+1,'arm':a} for i,order in enumerate(orders) for j,a in enumerate(order)]
        data=[{**r,'exit':0,'valid':True,'page':{'summary':'exact'}} for r in plan];data[4].update(exit=1,valid=False)
        b,result=R['get_blocks'](p,data,plan)
        self.assertEqual(len(b),5);self.assertEqual(len(result['failedPages']),1);self.assertEqual(len(result['unmatchedValidPages']),1)
        self.assertTrue(result['historySummaryParityAllValid'])
        with self.assertRaises(ValueError):R['get_blocks'](p,data[:8]+[data[7]],plan)
        with self.assertRaises(ValueError):R['get_blocks']({**p,'sourceSHA256':{**p['sourceSHA256'],'p3copy':{'identity':'wrong'}}},data,plan)
        b,result=R['get_blocks'](p,data[:-1],plan)
        self.assertEqual(result['unterminatedAttempts'],1);self.assertEqual(len(b),4)
    def test_bootstrap_matched_noninferiority_not_assumed(self):
        data={i+1:{a:{'repeat':[10+i]*10} for a in ARMS} for i in range(6)}
        for i in range(1,7):
            data[i]['p4']['repeat']=[19+i]*10
        x=R['analyze_metric']('repeat',data)
        self.assertEqual(x['contrasts']['p3→p4']['pairedPageMedianBootstrap95'],[10,10])
        self.assertEqual(x['contrasts']['p3→p4']['pooledP95DifferenceBootstrap95'],[10,10])
        self.assertEqual(x['contrasts']['p3→p3copy']['pooledP95DifferenceBootstrap95'],[0,0])
        self.assertIsNone(x['arms']['p4']['p99'])
        self.assertEqual(len(x['contrasts']['p3→p4']['leaveOneBlockP95']),6)
        data[1]['p2']['repeat']=[]
        self.assertEqual(len(R['analyze_metric']('repeat',data)['matchedBlocks']),5)
    def test_unknown_metrics_not_reported_as_zero(self):
        row={'watch':[1,2],'ingest':[1,2,3,4],'supportedPerf':['navigation']}
        d=R['metrics'](row)
        self.assertEqual(d['watchDisplayedSPY'],[2]);self.assertEqual(d['watchDisplayPercent'],[50])
        self.assertNotIn('longTasks',d)
        d=R['metrics']({**row,'supportedPerf':['longtask'],'tasks':[]})
        self.assertEqual(d['longTasks'],[0])
    def test_truncated_and_nonfinite_failures(self):
        with self.assertRaises(ValueError):M['strict_json']('{"x":NaN}')
        with self.assertRaises(ValueError):M['validate_page']({'visibility':'hidden'},'sequential',1)
    def test_historical_page_shape_when_repository_given(self):
        if not REPO:return self.skipTest('Provide public Phase 3 checkout for frozen fixture proof')
        for folder,mode,loops,n in [('market-four-arm','sequential',1,16),('market-stress','concurrent',3,4)]:
            f=Path(REPO)/'docs/performance-review/phase3/results'/folder/'trials.jsonl.gz'
            with gzip.open(f,'rt') as fp:rows=[json.loads(x) for x in fp]
            self.assertEqual(len(rows),n)
            for r in rows:
                self.assertTrue(r['valid'])
                M['validate_page'](r['page'],mode,loops)
if __name__=='__main__':
    REPO=sys.argv.pop(1) if len(sys.argv)>1 else None
    unittest.main(verbosity=2)

