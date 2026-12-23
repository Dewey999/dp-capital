import datetime as dt,hashlib,json,unittest,os
from pathlib import Path
from zipfile import ZipFile
from reported_quarter_financials import direct_reported_financials
from reported_q4_eps import recover_reported_q4
from sec_fundamentals import normalize
BASE=Path(__file__).resolve().parent.parent
class Actual(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        p=Path(os.environ.get('DP_OWNER_EXPANDED_ARCHIVE','DP-Capital-Phase5-Public-SEC.zip'))
        if not p.exists():raise unittest.SkipTest('Expanded capture unavailable')
        cls.z=ZipFile(p)
        p=Path(os.environ.get('DP_OWNER_EXPANDED_SUPPLEMENT','DP-Capital-Phase5-SEC-Supplement.zip'))
        if not p.exists():cls.z.close();raise unittest.SkipTest('Expanded supplement unavailable')
        cls.a=ZipFile(p)
        cls.m={r['file']:r for r in json.loads(cls.z.read('manifest.json'))['requests']}
        cls.ma={r['file']:r for r in json.loads(cls.a.read('manifest.json'))['requests']}
    @classmethod
    def tearDownClass(cls):cls.z.close();cls.a.close()
    def test_actual_captured_direct_vs_calculated_and_eps(self):
        for t,date,rev,ni,eps,oldR,oldN in (
            ('AAPL','2026-09-26',114477000000,30711000000,2.10,114477000000,30711000000),
            ('V','2026-09-30',12139000000,6002000000,None,12139000000,6002000000),
            ('SBUX','2026-09-27',9141200000,677200000,.59,9141300000,677100000)):
            s=json.loads(self.z.read(t+'/submissions.json'));f=json.loads(self.z.read(t+'/companyfacts.json'))
            calls=[]
            def fetch(path):
                calls.append(path);parts=path.split('/');a=parts[-2];acc=a[:10]+'-'+a[10:12]+'-'+a[12:]
                n=f'{t}/filings/{acc}/{parts[-1]}'
                if n in self.m:raw=self.z.read(n);entry=self.m[n]
                elif t=='AAPL' and parts[-1]=='a8-kex991q4202609262026.htm':raw=self.a.read('AAPL.htm');entry=self.ma['AAPL.htm']
                else:raise AssertionError(path)
                self.assertEqual(hashlib.sha256(raw).hexdigest(),entry['sha256'])
                return raw
            asof=dt.date(2026,12,23)
            core=normalize(f,s,t,int(s['cik']),asof=asof)
            r=recover_reported_q4(s,int(s['cik']),date,fetch,asof)
            evidence=r['reportedQuarterlyFinancials'][0]
            self.assertEqual([evidence['revenue'],evidence['netIncome']],[rev,ni])
            self.assertEqual(len(calls),2)
            self.assertTrue(evidence['requires_annual_corroboration'])
            self.assertEqual(evidence['annualReported'],{k:core['annual'][0][k] for k in ('revenue','netIncome')})
            self.assertEqual(evidence['annualAccession'],core['annual'][0]['accession'])
            self.assertEqual([core['quarterly'][0][k] for k in ('revenue','netIncome')],[oldR,oldN])
            self.assertEqual(core['quarterly'][0]['provenance']['revenue']['method'],'cumulative_difference')
            self.assertEqual(core['quarterly'][0]['provenance']['netIncome']['method'],'cumulative_difference')
            self.assertEqual(r['reportedQuarterlyEps'][0]['value'] if r['reportedQuarterlyEps'] else None,eps)
    def test_fail_closed_real_issuer_scope_and_date(self):
        raw=self.a.read('AAPL.htm');date=dt.date(2026,9,26)
        for name,day,annual in (('Wrong Corp.',date,None),('Apple Inc.',dt.date(2026,9,27),None),('Apple Inc.',date,{'revenue':1,'netIncome':1})):
            self.assertIsNone(direct_reported_financials(raw,day,name,annual))
class Adversarial(unittest.TestCase):
    def test_statement_unit_scope_and_non_gaap(self):
        raw=b'''<p>Test Corporation Consolidated Statements of Operations (In millions)</p><table><tr><td></td><td>Three months ended September 30, 2026</td><td>Twelve months ended September 30, 2026</td></tr><tr><td>Total net revenues</td><td>$11</td><td>$40</td></tr><tr><td>Operating expenses</td><td>$7</td><td>$20</td></tr><tr><td>Income tax expense</td><td>1</td><td>4</td></tr><tr><td>Net income</td><td>$3</td><td>$16</td></tr></table>'''
        date=dt.date(2026,9,30)
        self.assertEqual(direct_reported_financials(raw,date,'Test Corporation')['revenue'],11000000)
        for before,after in ((b'Consolidated Statements',b'Non-GAAP Statements'),(b'In millions',b'In CAD millions'),
                             (b'Net income',b'Adjusted net income'),(b'Net income',b'Net income attributable to noncontrolling interests'),
                             (b'Three months ended',b'Year ended'),(b'Test Corporation',b'Other Corporation')):
            self.assertIsNone(direct_reported_financials(raw.replace(before,after),date,'Test Corporation'))
