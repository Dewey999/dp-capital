"""Actual expanded owner archive expected facts and index witness controls."""
import json,unittest
from pathlib import Path
from sec_filing_details import verified_index_label_absent,IndexVerifiedLabelAbsent,_confirmed_label_missing

class ExpandedExpected(unittest.TestCase):
    def test_expanded_actual(self):
        p=Path(__import__('os').environ.get('DP_EXPANDED_FILING_EVIDENCE','expanded_refined.json'))
        if not p.exists():self.skipTest('Run validate_expanded.py with owner capture first')
        d=json.loads(p.read_text());self.assertEqual(d['verified_files'],149)
        expected={'AAPL':(5,478834000000,478834000000),'AMZN':(3,201944000000,201944000000),
                  'BAC':(4,30762000000,29958000000),'BRK-B':(7,104899000000,105647000000),
                  'CAT':(4,22559000000,20682000000),'KO':(5,13342000000,13380000000),
                  'META':(2,64601000000,64601000000),'NEE':(2,7937000000,8090000000),
                  'PLD':(2,2387518000,2387518000),'RIVN':(2,2155000000,2155000000),
                  'SBUX':(3,37814900000,37910600000)}
        rows=d['symbols']
        self.assertTrue(all(x['identityVerified'] is True for x in rows.values()))
        for s,(n,subtotal,total) in expected.items():
            r=rows[s];p=r['segmentPeriod'];self.assertEqual(len(r['segments']),n,s)
            self.assertEqual(p['reportedSegmentTotal'],subtotal,s);self.assertEqual(p['consolidatedTotal'],total,s)
            self.assertEqual(sum(x['value'] for x in r['segments']),subtotal,s)
            self.assertEqual(sum(x['value'] for x in r['reconciliation']),total-subtotal,s)
        for s in ('PFE','SHOP','V'):self.assertEqual(rows[s]['segmentStructure']['reportableCount'],1)
        self.assertEqual(rows['TSM']['segments'],[])
        self.assertEqual(rows['AAPL']['segmentPeriod']['periodType'],'annual')
        self.assertEqual(rows['SBUX']['segmentPeriod']['periodType'],'annual')
        for s in ('BRK-B','PLD'):
            self.assertEqual(len(rows[s]['indexVerifiedAbsent']),1)
            self.assertIn('verified index absence',rows[s]['segmentPeriod']['labelSource'])
        self.assertEqual(sum(len(x['insiders']) for x in rows.values()),61)
        self.assertEqual(sum(len(x['beneficialHolders']) for x in rows.values()),13)
        self.assertEqual(sum(len(x['earningsEvents']) for x in rows.values()),12)
        for ticker,date in {"BAC":"2026-10-14","BRK-B":"2026-11-07","KO":"2026-10-27","NEE":"2026-10-21"}.items():
            matches=[x for x in rows[ticker]["earningsEvents"] if x["date"]==date]
            self.assertEqual(len(matches),1)
            self.assertFalse(matches[0]["timingVerified"])
        for ticker in ("META","RIVN"):
            self.assertFalse(rows[ticker]["earningsEvents"])
        self.assertTrue(all(x['partial'] for x in rows.values()))
    def test_index_witness_strict(self):
        path='/Archives/edgar/data/123/000000012326000001/abc_lab.xml'
        raw=json.dumps({'directory':{'name':path.rsplit('/',1)[0],'item':[{'name':'abc.xsd'}]}})
        self.assertTrue(verified_index_label_absent(raw,path))
        self.assertFalse(verified_index_label_absent(raw,path.replace('/123/','/124/')))
        present=json.dumps({'directory':{'name':path.rsplit('/',1)[0],'item':[{'name':'abc.xsd'},{'name':'abc_lab.xml'}]}})
        self.assertFalse(verified_index_label_absent(present,path))
        self.assertTrue(_confirmed_label_missing(IndexVerifiedLabelAbsent('verified directory; no HTTP status')))
        self.assertFalse(_confirmed_label_missing(RuntimeError('not captured')))
