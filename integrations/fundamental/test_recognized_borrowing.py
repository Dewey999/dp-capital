import datetime as dt,hashlib,json,os,unittest,copy
from pathlib import Path
from zipfile import ZipFile
from filing_extract import parse_xbrl
from recognized_borrowing_evidence import extract_recognized_borrowing_evidence,carrying_table
from sec_fundamentals import normalize
ROOT=Path(__file__).resolve().parent.parent
ASOF=dt.date(2026,12,23)
def archive(env,path):return Path(os.environ.get(env,str(ROOT/path)))
class RecognizedBorrowing(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.z=ZipFile(archive("DP_OWNER_INDUSTRY_ARCHIVE","library-read-2ldes9uk/DP-Capital-SEC-Industry-Validation.zip"))
        cls.req={r['file']:r for r in json.loads(cls.z.read('manifest.json'))['requests']}
    @classmethod
    def tearDownClass(cls):cls.z.close()
    def fixture(self):
        t='JNJ';s=json.loads(self.z.read(t+'/submissions.json'));p=next(n for n in self.req if n.startswith(t+'/') and n.endswith('_htm.xml'));a=p.split('/')[2];r=s['filings']['recent'];i=r['accessionNumber'].index(a)
        latest={k:r[v][i] for k,v in (('form','form'),('accession','accessionNumber'),('date','filingDate'),('reportDate','reportDate'),('doc','primaryDocument'))}
        raw=self.z.read(p);self.assertEqual(hashlib.sha256(raw).hexdigest(),self.req[p]['sha256'])
        root,ns=parse_xbrl(raw)
        kw=dict(submissions=s,ticker=t,cik=int(s['cik']),latest=latest,source_url=self.req[p]['url'],asof=ASOF)
        return raw,root,ns,kw
    def test_actual_receipt_matches_same_period_core(self):
        raw,root,ns,kw=self.fixture()
        e=extract_recognized_borrowing_evidence(raw,root,ns,**kw);self.assertIsNotNone(e)
        self.assertEqual(e['debt'],44651000000);self.assertEqual(e['netCash'],-27741000000)
        self.assertAlmostEqual(e['debtEquity'],44651000000/81529000000)
        self.assertTrue(e['carryingDisclosure']['carryingNotFairValue'])
        f=json.loads(self.z.read('JNJ/companyfacts.json'));s=kw['submissions']
        h=normalize(f,s,'JNJ',int(s['cik']),asof=ASOF)['health']
        self.assertIsNone(h['debt']);self.assertIsNone(h['netCash']);self.assertIsNone(h['debtEquity'])
        for k,v in zip(('shortTermBorrowings','debtNoncurrent','cash','equity'),[*e['components'],e['cash'],e['equity']]):
            p=h['provenance'][k]
            self.assertEqual(p['value'],v['value']);self.assertEqual(p['tag'],v['tag'])
            self.assertEqual((p['end'],p['filed'],p['accession']),(e['end'],e['filed'],e['accession']))
    def test_adversarial_issuer_period_and_scope(self):
        raw,root,ns,kw=self.fixture()
        for changes in ({'cik':1},{'ticker':'WRONG'},{'source_url':'https://example.org/raw.xml'}):
            self.assertIsNone(extract_recognized_borrowing_evidence(raw,root,ns,**{**kw,**changes}))
        s=copy.deepcopy(kw['submissions']);s['sic']='6021'
        self.assertIsNone(extract_recognized_borrowing_evidence(raw,root,ns,**{**kw,'submissions':s}))
        for n in root:
            if n.tag.endswith('ShortTermBorrowings') and n.text=='8852000000':n.text='8800000000'
        self.assertIsNone(extract_recognized_borrowing_evidence(raw,root,ns,**kw))
    def test_adversarial_carrying_vs_fair_and_definition(self):
        raw,root,ns,kw=self.fixture()
        n=next(n for n in root if n.tag.endswith('FairValueDisclosuresTextBlock'))
        t=n.text
        self.assertEqual(carrying_table(t,dt.date(2026,9,27)),{'current':8852000000,'noncurrent':35799000000})
        self.assertIsNone(carrying_table(t,dt.date(2026,9,28)))
        # Remove explicit current-debt definition or carrying table scope.
        self.assertIsNone(carrying_table(t.replace('current debt balance','unrelated amount'),dt.date(2026,9,27)))
        self.assertIsNone(carrying_table(t.replace('carrying amount on the consolidated balance sheet','estimated fair value'),dt.date(2026,9,27)))
        n.text=t.replace('8,852','8,800')
        self.assertIsNone(extract_recognized_borrowing_evidence(raw,root,ns,**kw))
    def test_adversarial_acquisition_discontinued_and_unrelated_scope(self):
        raw,root,ns,kw=self.fixture()
        n=next(n for n in root if n.tag.endswith('FairValueDisclosuresTextBlock'))
        t=n.text
        for hostile in ('Discontinued operations','Acquired business','Disposal group','Pro forma'):
            bad=t.replace('Financial instruments not measured at fair value',hostile+' Financial instruments not measured at fair value')
            self.assertIsNone(carrying_table(bad,dt.date(2026,9,27)),hostile)
        bad=t.replace('Non-Current Debt','Non-Current Debt - discontinued operations')
        self.assertIsNone(carrying_table(bad,dt.date(2026,9,27)))
        # Current scope text moved away from immediate following paragraph.
        bad=t.replace('The current debt balance','The other amount balance')
        self.assertIsNone(carrying_table(bad,dt.date(2026,9,27)))
