"""Predeclared scoped presentation-currency tests. SAP dev only; no reserve."""
import datetime as dt,hashlib,json,os,pathlib,unittest,zipfile
from foreign_issuer_evidence import annual_evidence
from test_foreign_issuer_evidence import SyntheticForeign
BASE=pathlib.Path(__file__).resolve().parent.parent
SAP=pathlib.Path(os.environ.get('DP_OWNER_PHASE12_DEV_A',str(BASE/'DP-Fundamental-P12-development-A.zip')))
ASOF=dt.date(2026,12,23)

def sap_source():
    with zipfile.ZipFile(SAP) as z:
        m=json.loads(z.read('manifest.json'))
        rows={r['kind']:r for r in m['requests'] if r['symbol']=='SAP'}
        for key in ('submissions','instance','companyfacts'):
            r=rows[key];raw=z.read(r['file'])
            assert r['status']=='ok' and len(raw)==r['bytes'] and hashlib.sha256(raw).hexdigest()==r['sha256']
        sub=json.loads(z.read(rows['submissions']['file']));r=rows['instance']
        return z.read(r['file']),dict(submissions=sub,cik=r['cik'],ticker='SAP',url=r['url'],asof=ASOF)

class PortableCurrency(unittest.TestCase):
    def setUp(self):
        base=SyntheticForeign();base.setUp();self.raw=base.raw;self.kw=base.kw
        self.tag=b'DescriptionOfAccountingPolicyForForeignCurrencyTranslationExplanatory'
        self.words=b'The presentation currency of the consolidated financial statements is Euros.'
    def sample(self,new,words,currency=b'EUR'):
        return self.raw.replace(self.tag,new).replace(self.words,words).replace(b'c:EUR',b'c:'+currency)
    def test_portable_basis_disclosures(self):
        t=b'DisclosureOfBasisOfPreparationOfFinancialStatementsExplanatory'
        for word,cur in [(b'Danish kroner',b'DKK'),(b'Pounds sterling',b'GBP'),(b'Canadian dollars',b'CAD')]:
            with self.subTest(cur=cur):
                raw=self.sample(t,b'The Consolidated Financial Statements are presented in '+word+b' ('+cur+b').',cur)
                o=annual_evidence(raw,**self.kw);self.assertEqual(o['currency'],cur.decode());self.assertEqual(o['annual'][0]['fields']['ordinaryDilutedEps']['unit'],cur.decode()+'/share')
    def test_explicit_all_amounts_scope(self):
        t=b'DisclosureOfGeneralInformationAboutFinancialStatementsExplanatory'
        o=annual_evidence(self.sample(t,b'All amounts included in the Consolidated Financial Statements are reported in millions of euros except where otherwise stated.'),**self.kw)
        self.assertEqual(o['currency'],'EUR')
    def test_wrong_currency_conflict_and_functional_only(self):
        t=b'DisclosureOfBasisOfPreparationOfFinancialStatementsExplanatory'
        for words in [b'The functional currency of subsidiaries is Euros.',b'The Consolidated Financial Statements are presented in euros (GBP).',
                      b'The Consolidated Financial Statements are presented in Euros. The Consolidated Financial Statements are presented in Canadian dollars.']:
            self.assertIsNone(annual_evidence(self.sample(t,words),**self.kw))
        self.assertIsNone(annual_evidence(self.sample(t,b'The Consolidated Financial Statements are presented in euros.',b'GBP'),**self.kw))
    def test_current_full_annual_scope_required(self):
        t=b'DisclosureOfBasisOfPreparationOfFinancialStatementsExplanatory'
        raw=self.sample(t,b'The Consolidated Financial Statements are presented in euros.')
        # Old or quarterly disclosure cannot establish current annual currency.
        raw=raw.replace(b'<i:'+t+b' contextRef="p">',b'<i:'+t+b' contextRef="other">').replace(b'<x:unit id="eur">',b'<x:context id="other"><x:entity><x:identifier scheme="http://www.sec.gov/CIK">123</x:identifier></x:entity><x:period><x:startDate>2025-10-01</x:startDate><x:endDate>2025-12-31</x:endDate></x:period></x:context><x:unit id="eur">')
        self.assertIsNone(annual_evidence(raw,**self.kw))

@unittest.skipUnless(SAP.exists(),'SAP development raw unavailable')
class ActualSAP(unittest.TestCase):
    def test_dev_actual_annual_currency_scope(self):
        raw,kw=sap_source();o=annual_evidence(raw,**kw)
        self.assertEqual(o['currency'],'EUR');self.assertEqual(len(o['annual']),3)
        a=o['annual'][0];self.assertEqual(a['fields']['revenue']['value'],36800000000)
        self.assertEqual(a['fields']['netIncomeAttributableToParent']['value'],7161000000)
        self.assertEqual(a['fields']['ordinaryDilutedEps']['value'],6.1)
        self.assertEqual(a['fields']['ocf']['value'],9156000000)
        self.assertIsNone(a['fields']['capex'])
        self.assertTrue(a['reportingScope']['continuingEqualsTotalIncome'])
        self.assertIn('parentNetMargin',o['supplementalAnnual'][0]['calculated'])
        self.assertFalse(o['annual'][2]['reportingScope']['continuingEqualsTotalIncome'])
        self.assertNotIn('parentNetMargin',o['supplementalAnnual'][2]['calculated'])
        self.assertNotIn('consolidatedNetMargin',o['supplementalAnnual'][2]['calculated'])
        self.assertNotIn('freeCashFlow',o['supplementalAnnual'][0]['calculated'])

if __name__=='__main__': unittest.main()
