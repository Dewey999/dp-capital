import copy,datetime as dt,json,pathlib,unittest,zipfile,os
from foreign_issuer_evidence import annual_evidence,ratio_evidence,quarterly_release,quarterly_statement
from replay_foreign import run

ROOT=pathlib.Path(__file__).resolve().parent.parent
B=pathlib.Path(os.environ.get('DP_OWNER_EXPANDED_ARCHIVE',str(ROOT/'DP-Capital-Phase5-Public-SEC.zip')))
Q=pathlib.Path(os.environ.get('DP_OWNER_TSM_ARCHIVE',str(ROOT/'DP-Capital-Phase6-TSM-SEC.zip')))

class SyntheticForeign(unittest.TestCase):
    def setUp(self):
        self.sub={'cik':'123','tickers':['ZZZ'],'name':'EXAMPLE CORPORATION','filings':{'recent':{'accessionNumber':['0000000123-26-000001'],'form':['20-F'],'filingDate':['2026-04-01'],'reportDate':['2025-12-31'],'primaryDocument':['x.htm']}}}
        self.url='https://www.sec.gov/Archives/edgar/data/123/000000012326000001/x_htm.xml'
        self.kw=dict(submissions=self.sub,cik=123,ticker='ZZZ',url=self.url,asof=dt.date(2026,12,23))
        self.raw=b'''<x:xbrl xmlns:x="http://www.xbrl.org/2003/instance" xmlns:i="https://xbrl.ifrs.org/taxonomy/2025-03-27/ifrs-full" xmlns:d="https://xbrl.sec.gov/dei/2025" xmlns:c="http://www.xbrl.org/2003/iso4217">
<x:context id="p"><x:entity><x:identifier scheme="http://www.sec.gov/CIK">123</x:identifier></x:entity><x:period><x:startDate>2024-12-29</x:startDate><x:endDate>2025-12-31</x:endDate></x:period></x:context>
<x:unit id="eur"><x:measure>c:EUR</x:measure></x:unit><x:unit id="usd"><x:measure>c:USD</x:measure></x:unit><x:unit id="eps"><x:divide><x:unitNumerator><x:measure>c:EUR</x:measure></x:unitNumerator><x:unitDenominator><x:measure>x:shares</x:measure></x:unitDenominator></x:divide></x:unit>
<d:DocumentType contextRef="p">20-F</d:DocumentType><d:DocumentPeriodEndDate contextRef="p">2025-12-31</d:DocumentPeriodEndDate>
<i:DescriptionOfAccountingPolicyForForeignCurrencyTranslationExplanatory contextRef="p">The presentation currency of the consolidated financial statements is Euros.</i:DescriptionOfAccountingPolicyForForeignCurrencyTranslationExplanatory>
<i:Revenue contextRef="p" unitRef="eur">1000</i:Revenue><i:Revenue contextRef="p" unitRef="usd">2000</i:Revenue>
<i:ProfitLossAttributableToOwnersOfParent contextRef="p" unitRef="eur">100</i:ProfitLossAttributableToOwnersOfParent><i:DilutedEarningsLossPerShare contextRef="p" unitRef="eps">1.25</i:DilutedEarningsLossPerShare>
</x:xbrl>'''
    def test_other_issuer_currency_and_irregular_period(self):
        o=annual_evidence(self.raw,**self.kw)
        self.assertEqual(o['currency'],'EUR')
        self.assertEqual(o['annual'][0]['start'],'2024-12-29')
        self.assertEqual(o['annual'][0]['fields']['revenue']['value'],1000)
        self.assertEqual(o['annual'][0]['fields']['ordinaryDilutedEps']['unit'],'EUR/share')
    def test_wrong_currency_not_guessed(self):
        self.assertIsNone(annual_evidence(self.raw.replace(b'is Euros.',b'is dollars.'),**self.kw))
        self.assertIsNone(annual_evidence(self.raw.replace(b'c:EUR',b'c:USD'),**self.kw))
    def test_malformed_spoof_and_duplicates(self):
        self.assertIsNone(annual_evidence(b'<x',**self.kw))
        self.assertIsNone(annual_evidence(self.raw.replace(b'>123<',b'>124<'),**self.kw))
        self.assertIsNone(annual_evidence(self.raw.replace(b'id="usd"',b'id="eur"'),**self.kw))
        self.assertIsNone(annual_evidence(self.raw.replace(b'https://xbrl.ifrs.org',b'https://evil.example'),**self.kw))
    def test_period_and_amendment(self):
        bad=copy.deepcopy(self.kw);bad['asof']=dt.date(2026,3,31)
        self.assertIsNone(annual_evidence(self.raw,**bad))
        bad=copy.deepcopy(self.kw);r=bad['submissions']['filings']['recent']
        for k,v in zip(r,('0000000123-26-000002','20-F/A','2026-04-03','2025-12-31','y.htm')):r[k].append(v)
        self.assertIsNone(annual_evidence(self.raw,**bad))
    def test_conflicting_values_no_substitution(self):
        raw=self.raw.replace(b'</x:xbrl>',b'<i:Revenue contextRef="p" unitRef="eur">999</i:Revenue></x:xbrl>')
        self.assertIsNone(annual_evidence(raw,**self.kw)['annual'][0]['fields']['revenue'])

@unittest.skipUnless(B.exists() and Q.exists(),'actual owner captures not included in source archive')
class ActualForeign(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.output=run(B,Q);cls.z=zipfile.ZipFile(B);cls.q=zipfile.ZipFile(Q)
        cls.m={r['file']:r for r in json.loads(cls.q.read('manifest.json'))['requests']}
        cls.kw=dict(submissions=json.loads(cls.z.read('TSM/submissions.json')),cik=1046179,ticker='TSM',asof=dt.date(2026,12,23))
    def test_actual_corroboration(self):
        o=self.output
        self.assertEqual(len(o['annual']['annual']),3)
        self.assertEqual(sum(r['exact'] for r in o['companyFactsCrossCheck']),14)
        self.assertEqual([x['reportedAdrDilutedEps']['value'] for x in o['quarters']],[3.14,3.49,4.31,4.60])
        self.assertEqual(o['ratio']['ordinarySharesPerADS'],5)
        self.assertEqual(o['genericInterimStatement']['current']['revenue'],1494243284000)
        annual=o['annual']; supplemental=annual['supplementalAnnual'][0]
        self.assertEqual(supplemental['reported']['totalNetIncome']['value'],1695124900000)
        self.assertEqual(supplemental['reported']['noncontrollingNetIncome']['value'],-2479100000)
        self.assertEqual(supplemental['calculated']['freeCashFlow']['value'],1002565100000)
        self.assertEqual(supplemental['calculated']['freeCashFlow']['unit'],'TWD')
        self.assertAlmostEqual(supplemental['calculated']['grossMargin']['value'],59.8913378549,places=4)
        self.assertEqual(len(annual['comparativeBalance']),2)
        for year in annual['comparativeBalance']:
            vals={k:v['value'] for k,v in year['reported'].items()}
            self.assertEqual(vals['assets'],vals['liabilities']+vals['equity'])
            self.assertEqual(vals['equity'],vals['equityAttributableToParent']+vals['noncontrollingInterests'])

    def test_release_wrong_date_source_and_currency(self):
        name='Q3-2026.htm';kw=dict(annual=self.output['annual'],ratio=self.output['ratio'],url=self.m[name]['url'],**self.kw)
        raw=self.q.read(name)
        self.assertIsNone(quarterly_release(raw.replace(b'September 30, 2026',b'September 29, 2026'),**kw))
        self.assertIsNone(quarterly_release(raw.replace(b'NT$1,494.24',b'US$1,494.24'),**kw))
        kw['url']=self.m['Q2-2026.htm']['url']
        self.assertIsNone(quarterly_release(raw,**kw))
    def test_ratio_symbol_and_index(self):
        name='ADR-ratio.htm';raw=self.q.read(name)
        index=self.z.read(next(n for n in self.z.namelist() if n.startswith('TSM/') and n.endswith('index.json')))
        kw=dict(annual=self.output['annual'],url=self.m[name]['url'],index_raw=index,**self.kw)
        self.assertIsNone(ratio_evidence(raw,index_raw=b'{}',**{k:v for k,v in kw.items() if k!='index_raw'}))
        self.assertIsNone(ratio_evidence(raw.replace(b'five (5)',b'five (4)'),**kw))
    def test_statement_release_mismatch(self):
        name='quarterly-statement.htm';raw=self.q.read(name);release=copy.deepcopy(self.output['quarters'][-1]);release['ordinaryDilutedEps']['value']=30
        self.assertIsNone(quarterly_statement(raw,release=release,annual=self.output['annual'],url=self.m[name]['url'],**self.kw))
