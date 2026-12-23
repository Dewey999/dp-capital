"""Actual public SEC capture regression; explicit expected figures here are TEST ONLY."""
import json,unittest,os
from pathlib import Path

class ActualCaptureExpected(unittest.TestCase):
    def test_five_issuer_totals(self):
        p=Path(os.environ.get('DP_FILING_EVIDENCE','actual_phase3_filings.json'))
        if not p.exists(): self.skipTest('Run validate_capture.py with owner public archive first')
        r=json.loads(p.read_text());self.assertEqual(r['verified_files'],54)
        expected={'NVDA':(115844000000,115844000000,2,5,0,2),
                  'SPCX':(14575000000,14575000000,3,17,1,2),
                  'TSLA':(28046000000,28046000000,2,8,1,1),
                  'GOOGL':(127383000000,127577000000,3,12,1,2),
                  'SOFI':(1433808000,1385099000,3,14,1,2)}
        for s,(subtotal,total,nsegments,ninsiders,nholders,nevents) in expected.items():
            o=r['symbols'][s];sp=o['segmentPeriod']
            self.assertEqual(sp['reportedSegmentTotal'],subtotal,s);self.assertEqual(sp['consolidatedTotal'],total,s)
            self.assertEqual(sum(x['value'] for x in o['segments']),subtotal,s)
            self.assertEqual(sum(x['value'] for x in o['segmentReconciliation']),total-subtotal,s)
            self.assertEqual(len(o['segments']),nsegments,s);self.assertEqual(o['insider_count'],ninsiders,s)
            self.assertEqual(len(o['beneficialHolders']),nholders,s);self.assertEqual(len(o['earningsEvents']),nevents,s)
            self.assertTrue(all(x['timingVerified'] is False for x in o['earningsEvents']),s)
            self.assertFalse(o['partial'],s)
        self.assertEqual(r['symbols']['SOFI']['segmentReconciliation'],[{'name':'Corporate / Other','value':-48709000}])
        self.assertEqual(r['symbols']['GOOGL']['segmentReconciliation'],[{'name':'Hedging gains (losses)','value':194000000}])
