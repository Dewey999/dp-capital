import datetime as dt
import unittest
from beneficial_ownership import extract_single_holder
URL='https://www.sec.gov/Archives/edgar/data/42/000000004226000000/primary_doc.xml'
ASOF=dt.date(2026,12,23)

def document(variant='G',amendment=False,second=False):
    form='SCHEDULE 13'+variant+('/A' if amendment else '')
    ns='http://www.sec.gov/edgar/schedule13'+('g' if variant=='G' else 'D')
    cik_field, date=('issuerCik','eventDateRequiresFilingThisStatement') if variant=='G' else ('issuerCIK','dateOfEvent')
    count, pct, exc=('reportingPersonBeneficiallyOwnedAggregateNumberOfShares','classPercent','aggregateAmountExcludesCertainSharesFlag') if variant=='G' else ('aggregateAmountOwned','percentOfClass','isAggregateExcludeShares')
    person='coverPageHeaderReportingPersonDetails' if variant=='G' else 'reportingPersonInfo'
    row=f'<{person}><reportingPersonName>Example Reporting Party</reportingPersonName><{count}>150.00</{count}><{pct}>6.5</{pct}><{exc}>N</{exc}></{person}>'
    rows=row+(row if second else '')
    if variant=='D':rows='<reportingPersons>'+rows+'</reportingPersons>'
    return f'<edgarSubmission xmlns="{ns}"><headerData><submissionType>{form}</submissionType></headerData><formData><coverPageHeader><securitiesClassTitle>Class A stock</securitiesClassTitle><{date}>10/15/2026</{date}><issuerInfo><{cik_field}>0000000042</{cik_field}></issuerInfo></coverPageHeader>{rows}</formData></edgarSubmission>'.encode()

class TestOwnership(unittest.TestCase):
    def parse(self,raw=None,form='SCHEDULE 13G',**kwargs):
        args=dict(issuer_cik=42,filing_date='2026-10-16',official_url=URL,asof=ASOF,form=form)
        args.update(kwargs)
        return extract_single_holder(raw if raw is not None else document(),**args)
    def test_original(self):
        v=self.parse();self.assertEqual(v['shares'],150);self.assertEqual(v['percentOfClass'],6.5);self.assertFalse(v['amendment'])
        self.assertEqual(v['eventDate'],'2026-10-15');self.assertEqual(v['securityClass'],'Class A stock')
    def test_amendment(self):
        v=self.parse(document('D',True),form='SCHEDULE 13D/A');self.assertTrue(v['amendment'])
        self.assertEqual(v['shares'],150);self.assertNotIn('change',v)
    def test_fail_closed(self):
        for raw in (document(second=True),document().replace(b'6.5',b'110'),document().replace(b'6.5',b'6.5% incl warrants'),document().replace(b'150.00',b'150.1'),b'<!DOCTYPE a>'+document(),b'<bad/>'):
            self.assertIsNone(self.parse(raw),raw)
        self.assertIsNone(self.parse(document(),form='SCHEDULE 13G/A'))
        self.assertIsNone(self.parse(issuer_cik=99))
        self.assertIsNone(self.parse(filing_date='2026-10-14'))
        self.assertIsNone(self.parse(official_url='https://evil.example/primary_doc.xml'))

if __name__=='__main__':unittest.main()
