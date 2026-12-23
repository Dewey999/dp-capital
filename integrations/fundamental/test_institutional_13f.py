import unittest
from institutional_13f import extract_manager_positions,_cusip_valid

def header(count=1,value=6241753,kind='13F-HR',period='09-30-2026'):
    return f'''<edgarSubmission xmlns="http://www.sec.gov/edgar/thirteenffiler"><headerData><submissionType>{kind}</submissionType><filerInfo><filer><credentials><cik>0001701714</cik></credentials></filer><periodOfReport>{period}</periodOfReport></filerInfo></headerData><formData><coverPage><reportCalendarOrQuarter>{period}</reportCalendarOrQuarter><filingManager><name>McIlrath &amp; Eck, LLC</name></filingManager><reportType>13F HOLDINGS REPORT</reportType></coverPage><summaryPage><tableEntryTotal>{count}</tableEntryTotal><tableValueTotal>{value}</tableValueTotal><otherIncludedManagersCount>0</otherIncludedManagersCount></summaryPage></formData></edgarSubmission>'''
def row(option='',typ='SH',amount=27331,value=6241753):
    return f'''<infoTable><nameOfIssuer>NVIDIA CORPORATION</nameOfIssuer><titleOfClass>COM</titleOfClass><cusip>67066G104</cusip><value>{value}</value><shrsOrPrnAmt><sshPrnamt>{amount}</sshPrnamt><sshPrnamtType>{typ}</sshPrnamtType></shrsOrPrnAmt>{option}<investmentDiscretion>SOLE</investmentDiscretion><votingAuthority><Sole>0</Sole><Shared>0</Shared><None>{amount}</None></votingAuthority></infoTable>'''
def table(rows): return '<informationTable xmlns="http://www.sec.gov/edgar/document/thirteenf/informationtable">'+rows+'</informationTable>'
def extract(h,t,**kw):
    args={'manager_cik':1701714,'filing_date':'2026-11-17','report_date':'2026-09-30','cusip':'67066G104','security_class':'COM',
          'header_url':'https://www.sec.gov/Archives/edgar/data/1701714/000170171426000005/primary_doc.xml',
          'table_url':'https://www.sec.gov/Archives/edgar/data/1701714/000170171426000005/table.2026-09.xml'}
    args.update(kw);return extract_manager_positions(h,t,**args)
class Institutional13F(unittest.TestCase):
    def test_source_indexed_row(self):
        # Minimal reconstructed fixture; actual reported line verified in indexed
        # SEC XML. Cover count/value synthetic for fixture, not full original.
        o=extract(header(),table(row()))
        self.assertEqual(o[0]['shares'],27331);self.assertEqual(o[0]['reportedMarketValueUsd'],6241753)
        self.assertEqual(o[0]['manager'],'McIlrath & Eck, LLC')
    def test_cusip(self):
        self.assertTrue(_cusip_valid('67066G104'));self.assertTrue(_cusip_valid('84615Q103'))
        self.assertFalse(_cusip_valid('67066G105'))
    def test_not_options_principal_or_wrong_class(self):
        self.assertEqual(extract(header(),table(row('<putCall>Call</putCall>'))),[])
        self.assertEqual(extract(header(),table(row(typ='PRN'))),[])
        self.assertEqual(extract(header(),table(row()),security_class='CL A'),[])
    def test_bad_source_and_period(self):
        self.assertEqual(extract(header(),table(row()),manager_cik=123),[])
        self.assertEqual(extract(header(),table(row()),report_date='2026-06-30'),[])
        self.assertEqual(extract(header(),table(row()),table_url='https://www.sec.gov/Archives/edgar/data/1701714/000170171426000004/table.2026-09.xml'),[])
    def test_no_partial_table_or_amendment(self):
        self.assertEqual(extract(header(count=2),table(row())),[])
        self.assertEqual(extract(header(value=1),table(row())),[])
        self.assertEqual(extract(header(kind='13F-HR/A'),table(row())),[])
    def test_separate_rows_no_aggregation(self):
        o=extract(header(count=2,value=12483507),table(row()+row(amount=27332,value=6241754)))
        self.assertEqual(len(o),2);self.assertNotEqual(o[0]['row'],o[1]['row'])
        self.assertEqual(extract(header(count=2,value=12483506),table(row()+row())),[])
