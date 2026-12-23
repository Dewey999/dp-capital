import unittest
from filing_extract import extract_segments,extract_form4

def context(id,member=None,axis='us-gaap:StatementBusinessSegmentsAxis',start='2026-07-01'):
    seg=f'<segment><explicitMember xmlns="http://xbrl.org/2006/xbrldi" dimension="{axis}">{member}</explicitMember></segment>' if member else ''
    return f'<context id="{id}"><entity><identifier scheme="http://www.sec.gov/CIK">123</identifier>{seg}</entity><period><startDate>{start}</startDate><endDate>2026-09-30</endDate></period></context>'
def fact(ctx,n):
    return f'<g:Revenues contextRef="{ctx}" unitRef="u">{n}</g:Revenues>'
def sample(n=60,axis='us-gaap:StatementBusinessSegmentsAxis',extra='',start='2026-07-01'):
    return '<xbrl xmlns="http://www.xbrl.org/2003/instance" xmlns:g="http://fasb.org/us-gaap/2026" xmlns:us-gaap="http://fasb.org/us-gaap/2026" xmlns:srt="http://fasb.org/srt/2026" xmlns:co="urn:test" xmlns:iso4217="http://www.xbrl.org/2003/iso4217">'+context('a')+context('b','co:One',axis)+context('c','co:Two',axis,start)+ '<unit id="u"><measure>iso4217:USD</measure></unit>'+fact('a',100)+fact('b',40)+fact('c',n)+extra+'</xbrl>'
def parse_segments(raw,labels=None):
    return extract_segments(raw,start='2026-07-01',end='2026-09-30',reported_labels=labels if labels is not None else {'co:One':'First','co:Two':'Second'},issuer_cik=123)
def txn(code='P',side='A',price='2.50',kind='nonDerivative'):
    return f'<{kind}Transaction><securityTitle><value>Stock</value></securityTitle><transactionDate><value>2026-10-01</value></transactionDate><transactionCoding><transactionCode>{code}</transactionCode></transactionCoding><transactionAmounts><transactionShares><value>10</value></transactionShares><transactionPricePerShare><value>{price}</value></transactionPricePerShare><transactionAcquiredDisposedCode><value>{side}</value></transactionAcquiredDisposedCode></transactionAmounts><ownershipNature><directOrIndirectOwnership><value>D</value></directOrIndirectOwnership></ownershipNature></{kind}Transaction>'
def form(rows,derivative='',doctype='4'):
    return f'<ownershipDocument><documentType>{doctype}</documentType><issuer><issuerCik>0000000123</issuerCik></issuer><reportingOwner><reportingOwnerId><rptOwnerName>Test Person</rptOwnerName></reportingOwnerId></reportingOwner><nonDerivativeTable>{rows}</nonDerivativeTable><derivativeTable>{derivative}</derivativeTable></ownershipDocument>'
def parse_form(raw,cik=123,url='https://www.sec.gov/Archives/edgar/data/123/000000012326000001/a.xml'):
    return extract_form4(raw,issuer_cik=cik,filing_date='2026-10-03',official_url=url)

class Tests(unittest.TestCase):
    def test_exact_segments(self):
        self.assertEqual(parse_segments(sample())['segments'],[{'name':'First','value':40},{'name':'Second','value':60}])
    def test_reconciliation_failure(self): self.assertIsNone(parse_segments(sample(59)))
    def test_geo_axis(self): self.assertIsNone(parse_segments(sample(axis='us-gaap:StatementGeographicalAxis')))
    def test_bad_period(self): self.assertIsNone(parse_segments(sample(start='2026-01-01')))
    def test_label_missing(self): self.assertIsNone(parse_segments(sample(),{'co:One':'First'}))
    def test_conflicting_duplicate(self): self.assertIsNone(parse_segments(sample(extra=fact('b',41))))
    def test_purchase_private_warning(self):
        x=parse_form(form(txn()))[0]
        self.assertEqual(x['value'],25)
        self.assertIn('or private',x['transactionType'])
    def test_other_codes(self):
        rows=parse_form(form(txn('A')+txn('F','D')+txn('M'),txn('P',kind='derivative')))
        self.assertEqual(len(rows),4)
        self.assertTrue(all(x['value'] is None for x in rows))
        self.assertEqual(rows[-1]['securityType'],'derivative')
    def test_amendment_and_wrong_issuer(self):
        self.assertTrue(parse_form(form(txn(),doctype='4/A'))[0]['amendment'])
        self.assertEqual(parse_form(form(txn()),cik=456),[])
        self.assertEqual(parse_form(form(txn()),url='https://evil.example/a.xml'),[])
    def test_blank_price_missing(self):
        self.assertIsNone(parse_form(form(txn(price='')))[0]['value'])
    def test_malicious_xml(self):
        with self.assertRaises(ValueError): parse_form('<!DOCTYPE document SYSTEM "http://example.org/evil"><document/>')

if __name__=='__main__': unittest.main()
