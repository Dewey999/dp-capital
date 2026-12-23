import unittest
from filing_extract import extract_segments,extract_form4,form4_identity,associate_form4_amendment,_valid_cusip
from beneficial_extract import extract_beneficial
from test_filing_extract import sample,context,fact,parse_segments,form,txn,parse_form
from sec_filing_details import parse_labels

class Phase5Integrity(unittest.TestCase):
    def test_duplicate_context_id_rejected(self):
        raw=sample(extra=context('b','co:Two'))
        self.assertIsNone(parse_segments(raw))
    def test_wrong_issuer_identifier_scheme(self):
        self.assertIsNone(parse_segments(sample().replace('http://www.sec.gov/CIK','urn:not-sec')))
    def test_spoofed_axis_namespace(self):
        raw=sample().replace('xmlns:us-gaap="http://fasb.org/us-gaap/2026"','xmlns:us-gaap="urn:not-gaap"')
        self.assertIsNone(parse_segments(raw))
    def test_spoofed_currency_namespace(self):
        raw=sample().replace('http://www.xbrl.org/2003/iso4217','urn:not-iso')
        self.assertIsNone(parse_segments(raw))
    def test_standard_alias_resolves(self):
        raw=sample().replace('xmlns:us-gaap=','xmlns:alt=').replace('us-gaap:StatementBusinessSegmentsAxis','alt:StatementBusinessSegmentsAxis')
        self.assertEqual(parse_segments(raw)['segments'],[{'name':'First','value':40},{'name':'Second','value':60}])
    def test_duplicate_label_locator_rejected(self):
        raw='<linkbase xmlns:xlink="http://www.w3.org/1999/xlink" xmlns="http://www.xbrl.org/2003/linkbase"><labelLink><loc xlink:label="l" xlink:href="a.xsd#co_OneMember"/><loc xlink:label="l" xlink:href="a.xsd#co_TwoMember"/><label xlink:label="n" xlink:role="http://www.xbrl.org/2003/role/label" xml:lang="en-US">A</label><labelArc xlink:from="l" xlink:to="n"/></labelLink></linkbase>'
        self.assertEqual(parse_labels(raw),{})
    def test_official_url_shape(self):
        self.assertEqual(parse_form(form(txn()),url='https://www.sec.gov/Archives/edgar/data/123/../a.xml'),[])
        self.assertEqual(parse_form(form(txn()),url='https://www.sec.gov/Archives/edgar/data/123/000000012326000001/a.xml?other=x'),[])
    def test_cusip_check(self):
        self.assertTrue(_valid_cusip('02079K305'));self.assertFalse(_valid_cusip('02079K306'))
    def test_exact_amendment_association_no_merge(self):
        a=form(txn()).replace('<documentType>4</documentType>','<documentType>4</documentType><periodOfReport>2026-10-01</periodOfReport>').replace('<rptOwnerName>','<rptOwnerCik>0000000124</rptOwnerCik><rptOwnerName>')
        b=a.replace('<documentType>4</documentType>','<documentType>4/A</documentType><dateOfOriginalSubmission>2026-10-03</dateOfOriginalSubmission>')
        args={'issuer_cik':123,'official_url':'https://www.sec.gov/Archives/edgar/data/123/000000012326000001/a.xml'}
        orig=form4_identity(a,filing_date='2026-10-03',**args)
        amended=form4_identity(b,filing_date='2026-10-04',**args)
        association=associate_form4_amendment(orig,amended)
        self.assertFalse(association['mergeAuthorized'])
        other=form4_identity(b.replace('0000000124','0000000125'),filing_date='2026-10-04',**args)
        self.assertIsNone(associate_form4_amendment(orig,other))
        wrong=form4_identity(b.replace('2026-10-03','2026-10-02'),filing_date='2026-10-04',**args)
        self.assertIsNone(associate_form4_amendment(orig,wrong))
