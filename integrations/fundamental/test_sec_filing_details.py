import unittest
from pathlib import Path
from sec_filing_details import parse_labels, quarter_start, extract_details, _earnings_event
from filing_extract import extract_segments
from test_filing_extract import form,txn
from datetime import date
LABELS='''<linkbase xmlns:xlink="http://www.w3.org/1999/xlink" xmlns="http://www.xbrl.org/2003/linkbase"><labelLink><loc xlink:label="l" xlink:href="sample.xsd#nvda_ComputeAndNetworkingSegmentMember"/><label xlink:label="n" xlink:role="http://www.xbrl.org/2003/role/label" xml:lang="en-US">Compute &amp; Networking [Member]</label><labelArc xlink:from="l" xlink:to="n"/><loc xlink:label="l2" xlink:href="sample.xsd#nvda_GraphicsSegmentMember"/><label xlink:label="n2" xlink:role="http://www.xbrl.org/2003/role/terseLabel" xml:lang="en-US">Graphics</label><labelArc xlink:from="l2" xlink:to="n2"/></labelLink></linkbase>'''
class FilingDetails(unittest.TestCase):
    def test_label_fixture(self):
        self.assertEqual(parse_labels(LABELS),{'nvda:ComputeAndNetworkingSegmentMember':'Compute & Networking','nvda:GraphicsSegmentMember':'Graphics'})
    def test_real_nvda_instance_manual_verified_labels(self):
        f=Path(__import__('os').environ.get('DP_NVDA_XBRL',str(Path(__file__).parent/'data'/'nvda.xml')))
        if not f.exists(): self.skipTest('Public SEC fixture not present')
        raw=f.read_bytes(); start=quarter_start(raw,'2026-10-25',1045810)
        self.assertEqual(start,'2026-07-27')
        result=extract_segments(raw,start=start,end='2026-10-25',reported_labels=parse_labels(LABELS),issuer_cik=1045810)
        self.assertEqual(result['segments'],[{'name':'Compute & Networking','value':105970000000},{'name':'Graphics','value':9874000000}])
    def test_release_date_requires_completed_results(self):
        row={'reportDate':'2026-10-01','date':'2026-10-02','form':'8-K','base':'/Archives/edgar/data/123/000000012326000001/','primaryDocument':'8k.htm'}
        raw=b'<p>On October 1, 2026, the Company issued a press release announcing financial results.</p>'
        event=_earnings_event(raw,row,'ABC',date(2026,10,4))
        self.assertEqual(event['date'],'2026-10-01')
        self.assertFalse(event['timingVerified'])
        self.assertIsNone(_earnings_event(b'<p>On October 1, 2026, the Company will announce financial results.</p>',row,'ABC',date(2026,10,4)))
    def test_invalid_xml_isolated(self):
        profile={'cik':123,'filings':{'recent':{'form':['4'],'accessionNumber':['0000000123-26-000001'],'filingDate':['2026-10-03'],'reportDate':['2026-10-01'],'primaryDocument':['xslF345X06/form4.xml']}}}
        result=extract_details(profile,'ABC',123,lambda p:b'not xml',asof=date(2026,10,4))
        self.assertEqual(result['insiders'],[])
        self.assertIn('could not be retrieved', ' '.join(result['limitations']))
    def test_public_form4_raw_path_and_no_ownership_guess(self):
        profile={'cik':123,'filings':{'recent':{'form':['4'],'accessionNumber':['0000000123-26-000001'],'filingDate':['2026-10-03'],'reportDate':['2026-10-01'],'primaryDocument':['xslF345X06/form4.xml']}}}
        calls=[]
        def fetch(p):
            calls.append(p); return form(txn())
        result=extract_details(profile,'ABC',123,fetch,asof=date(2026,10,4))
        self.assertEqual(calls,['/Archives/edgar/data/123/000000012326000001/form4.xml'])
        self.assertEqual(len(result['insiders']),1)
        self.assertIsNone(result['ownership']['institutionalPct'])
        self.assertIsNone(result['ownership']['insiderPct'])
if __name__=='__main__':unittest.main()
