"""Expected values from actual owner captures. Test-only, not runtime hardcodes."""
import os,json,unittest,xml.etree.ElementTree as ET
from pathlib import Path
from sec_filing_details import _confirmed_label_missing,_schema_label_path,extract_details
from datetime import date

class ActualIndustryExpected(unittest.TestCase):
    def test_current_identity_and_actual_segments(self):
        p=Path(os.environ.get('DP_INDUSTRY_EVIDENCE','industry_phase4_full.json'))
        if not p.exists():self.skipTest('Run validate_industry.py with actual owner archives')
        r=json.loads(p.read_text())
        self.assertEqual((r['verified_files'],r['failed_files']),(94,1))
        expected={
            'COST':(3,75767000000,75767000000),
            'JNJ':(2,25399000000,25399000000),
            'JPM':(3,50814000000,50172000000),
            'MSFT':(2,92279000000,92279000000),
            'UNH':(4,154641000000,112694000000),
            'WMT':(3,188821000000,188835000000),
            'XOM:2115436':(4,155069000000,113164000000)}
        for s,(n,subtotal,total) in expected.items():
            x=r['symbols'][s];q=x['segmentPeriod']
            self.assertEqual(len(x['segments']),n,s)
            self.assertEqual(q['reportedSegmentTotal'],subtotal,s)
            self.assertEqual(q['consolidatedTotal'],total,s)
            self.assertEqual(sum(v['value'] for v in x['segments']),subtotal,s)
            self.assertEqual(sum(v['value'] for v in x['segmentReconciliation']),total-subtotal,s)
            self.assertFalse(x['partial'],s)
        self.assertTrue(r['symbols']['JPM']['segmentPeriod']['managedBasis'])
        self.assertEqual(r['symbols']['MSFT']['segmentPeriod']['labelSource'],'same-accession schema embedded label linkbase')
        self.assertEqual(r['symbols']['RDDT']['segmentStructure']['reportableCount'],1)
        self.assertEqual(r['symbols']['RDDT']['segments'],[])
        self.assertEqual(r['symbols']['XOM:34088']['request_count'],0)
        self.assertEqual(sum(x['insider_count'] for x in r['symbols'].values()),35)
        self.assertEqual(sum(len(x['beneficialHolders']) for x in r['symbols'].values()),6)
        self.assertEqual(sum(len(x['earningsEvents']) for x in r['symbols'].values()),14)
    def test_actual_13f_discrepancy_preserved(self):
        p=Path(os.environ.get('DP_13F_EVIDENCE','actual_13f_validation.json'))
        if not p.exists():self.skipTest('Run validate_13f_capture.py with supplemental archive')
        x=json.loads(p.read_text())
        self.assertEqual(x['VY']['differenceUsd'],1)
        self.assertEqual(x['VY']['acceptedRows'],[])
        self.assertEqual(x['McIlrath-Eck']['differenceUsd'],0)
        self.assertEqual(x['McIlrath-Eck']['acceptedRows'][0]['shares'],27331)
    def test_label_fallback_requires_confirmed_404_and_same_schema(self):
        self.assertTrue(_confirmed_label_missing(RuntimeError('SEC HTTP 404.')))
        for msg in ['SEC HTTP 429.','SEC response unavailable.','SEC shared gate paused; recovery required.','timed out']:
            self.assertFalse(_confirmed_label_missing(RuntimeError(msg)))
        r=ET.fromstring('<xbrl xmlns:link="http://www.xbrl.org/2003/linkbase" xmlns:xlink="http://www.w3.org/1999/xlink"><link:schemaRef xlink:href="a.xsd"/></xbrl>')
        self.assertEqual(_schema_label_path(r,'/Archives/example/','a'),'/Archives/example/a.xsd')
        self.assertIsNone(_schema_label_path(r,'/Archives/example/','b'))
    def test_identity_predecessor_and_case(self):
        x=extract_details({'cik':123,'tickers':[]},'ABC',123,lambda _:self.fail('no fetch'),asof=date(2026,12,23))
        self.assertFalse(x['identityVerified'])
        x=extract_details({'cik':123,'tickers':['aBc']},'ABC',123,lambda _:self.fail('no fetch'),asof=date(2026,12,23))
        self.assertTrue(x['identityVerified'])
