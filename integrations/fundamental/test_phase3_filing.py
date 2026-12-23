import unittest
from filing_extract import reconcile_segment_table,extract_form4,extract_segments
from beneficial_extract import extract_beneficial
from test_filing_extract import context,fact,sample
from time import perf_counter

class Phase3Filing(unittest.TestCase):
    def test_google_official_table(self):
        r=reconcile_segment_table([('Google Services',96302000000),('Google Cloud',30709000000),('Other Bets',372000000)],
             [('Hedging gains',194000000)],127577000000,basis='reported revenue',reported_subtotal=127383000000)
        self.assertEqual(r['segmentPeriod']['reportedSegmentTotal'],127383000000)
        self.assertEqual(r['segmentPeriod']['chartType'],'donut')
        self.assertEqual(r['segmentReconciliation'][0]['value'],194000000)
    def test_sofi_official_net_revenue_table(self):
        r=reconcile_segment_table([('Lending',821345000),('Technology Platform',87368000),('Financial Services',525095000)],
             [('Corporate/Other',-48709000)],1385099000,basis='reported segment net revenue',reported_subtotal=1433808000)
        self.assertEqual(r['segmentPeriod']['chartType'],'donut')
        self.assertEqual(r['segmentPeriod']['percentageBasis'],'reportable segment subtotal')
        self.assertEqual(r['segmentReconciliation'][0]['value'],-48709000)
    def test_negative_actual_segment_table(self):
        r=reconcile_segment_table([('A',100),('B',-20)],[],80,basis='verified net revenue')
        self.assertEqual(r['segmentPeriod']['chartType'],'table')
        self.assertIsNone(r['segmentPeriod']['percentageBasis'])
    def test_reject_unexplained_or_duplicate(self):
        self.assertIsNone(reconcile_segment_table([('A',60),('B',40)],[],110,basis='reported revenue'))
        self.assertIsNone(reconcile_segment_table([('A',60),('A',40)],[],100,basis='reported revenue'))
    def test_xml_reconciliation_explicit_only(self):
        raw=sample(60).replace('</xbrl>',context('d','co:Hedge')+fact('d',-20)+'</xbrl>').replace(fact('a',100),fact('a',80))
        common=dict(start='2026-07-01',end='2026-09-30',reported_labels={'co:One':'A','co:Two':'B'},issuer_cik=123)
        self.assertIsNone(extract_segments(raw,**common))
        r=extract_segments(raw,**common,reconciliation_members={('us-gaap:StatementBusinessSegmentsAxis','co:Hedge'):'Hedging'})
        self.assertEqual(r['segmentReconciliation'],[{'name':'Hedging','value':-20}])
    def test_real_nvda_form4_indexed_excerpt_fields(self):
        # Manually reconstructed minimal fixture from official indexed XML fields;
        # not claim of full original-byte download. Three transaction rows verified.
        rows=''
        for qty,price in [(4629,127.2796),(16700,128.5293),(9134,129.1612)]:
            rows+=f'<nonDerivativeTransaction><securityTitle><value>Common Stock</value></securityTitle><transactionDate><value>2026-12-14</value></transactionDate><transactionCoding><transactionCode>S</transactionCode><equitySwapInvolved>0</equitySwapInvolved></transactionCoding><transactionAmounts><transactionShares><value>{qty}</value></transactionShares><transactionPricePerShare><value>{price}</value></transactionPricePerShare><transactionAcquiredDisposedCode><value>D</value></transactionAcquiredDisposedCode></transactionAmounts><ownershipNature><directOrIndirectOwnership><value>I</value></directOrIndirectOwnership></ownershipNature></nonDerivativeTransaction>'
        xml='<ownershipDocument><documentType>4</documentType><issuer><issuerCik>0001045810</issuerCik></issuer><reportingOwner><reportingOwnerId><rptOwnerName>Teter Timothy S.</rptOwnerName></reportingOwnerId></reportingOwner><aff10b5One>1</aff10b5One><nonDerivativeTable>'+rows+'</nonDerivativeTable></ownershipDocument>'
        actual=extract_form4(xml,issuer_cik=1045810,filing_date='2026-12-16',official_url='https://www.sec.gov/Archives/edgar/data/1045810/000169684126000022/wk-form4_1797458686.xml')
        self.assertEqual(len(actual),3); self.assertTrue(all(r['filingPlan10b5'] for r in actual))
        self.assertEqual([r['shares'] for r in actual],[4629,16700,9134])
        self.assertEqual(actual[0]['pricePerShare'],127.2796)
        self.assertIn('or private',actual[0]['description'])
    def test_spcx_13g_indexed_fields(self):
        raw='<edgarSubmission xmlns="http://www.sec.gov/edgar/schedule13g"><headerData><submissionType>SCHEDULE 13G</submissionType></headerData><formData><coverPageHeader><securitiesClassTitle>Class A Common Stock, $0.001 par value per share</securitiesClassTitle><eventDateRequiresFilingThisStatement>06/30/2026</eventDateRequiresFilingThisStatement><issuerInfo><issuerCik>0001181412</issuerCik><issuerCusips><issuerCusipNumber>84615Q103</issuerCusipNumber></issuerCusips></issuerInfo></coverPageHeader><coverPageHeaderReportingPersonDetails><reportingPersonName>Elon R. Musk</reportingPersonName><reportingPersonBeneficiallyOwnedAggregateNumberOfShares>6418547515.00</reportingPersonBeneficiallyOwnedAggregateNumberOfShares><classPercent>48.4</classPercent><typeOfReportingPerson>IN</typeOfReportingPerson></coverPageHeaderReportingPersonDetails></formData></edgarSubmission>'
        kwargs=dict(filing_date='2026-08-13',official_url='https://www.sec.gov/Archives/edgar/data/1181412/000110465926095936/primary_doc.xml')
        got=extract_beneficial(raw,issuer_cik=1181412,**kwargs)
        self.assertEqual(len(got),1); self.assertEqual(got[0]['percentOfClass'],48.4)
        self.assertEqual(got[0]['shares'],6418547515); self.assertEqual(got[0]['date'],'2026-06-30')
        self.assertEqual(extract_beneficial(raw,issuer_cik=1045810,**kwargs),[])
        self.assertEqual(extract_beneficial(raw.replace('48.4','148.4'),issuer_cik=1181412,**kwargs),[])
