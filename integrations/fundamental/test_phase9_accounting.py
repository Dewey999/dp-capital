import datetime as dt,hashlib,json,os,unittest
from pathlib import Path
from zipfile import ZipFile
from decimal import Decimal
from sec_fundamentals import normalize
from filing_extract import parse_xbrl
from latest_health_evidence import extract_latest_health_evidence,evidence
ROOT=Path(__file__).resolve().parent.parent
ASOF=dt.date(2026,12,23)
class Phase9Accounting(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.z=ZipFile(Path(os.environ.get("DP_OWNER_EXPANDED_ARCHIVE",str(ROOT/'library-read-4bygk5j3/DP-Capital-Phase5-Public-SEC.zip'))))
        cls.req={r['file']:r for r in json.loads(cls.z.read('manifest.json'))['requests']}
    @classmethod
    def tearDownClass(cls):cls.z.close()
    def fixture(self,t):return json.loads(self.z.read(t+'/companyfacts.json')),json.loads(self.z.read(t+'/submissions.json'))
    def n(self,t,f,s):return normalize(f,s,t,int(s['cik']),asof=ASOF)
    def test_shop_audited_40f_complete_and_continuity(self):
        f,s=self.fixture('SHOP');x=self.n('SHOP',f,s);r=x['annual'][-1]
        self.assertEqual(r['end'],'2021-12-31')
        self.assertEqual([r[k] for k in ('revenue','netIncome','dilutedEps','fcf')],[4611856000,2914659000,2.29,484923000])
        self.assertEqual(r['accession'],'0001594805-23-000011')
        self.assertEqual(len(x['profile']['historicalAnnualBasisEvidence']['witnesses']),2)
        self.assertNotEqual(x['quarterly'][-1]['end'],'2021-12-31')
        # Incorrect legacy comparative or amendment blocks the entire fallback.
        for row in f['facts']['us-gaap']['NetIncomeLoss']['units']['USD']:
            if row['accn']=='0001594805-24-000007' and row['end']=='2023-12-31':row['val']+=1
        self.assertEqual(len(self.n('SHOP',f,s)['annual']),4)
        f,s=self.fixture('SHOP')
        for row in f['facts']['us-gaap']['EarningsPerShareDiluted']['units']['USD/shares']:
            if row['accn']=='0001594805-23-000011' and row['end']=='2021-12-31':row['filed']='2023-02-17'
        self.assertEqual(len(self.n('SHOP',f,s)['annual']),4)
    def health(self,t):
        f,s=self.fixture(t);p=next(n for n in self.req if n.startswith(t+'/filings/') and n.endswith('_htm.xml'))
        a=p.split('/')[2];rec=s['filings']['recent'];i=rec['accessionNumber'].index(a)
        latest={k:rec[v][i] for k,v in (('form','form'),('accession','accessionNumber'),('date','filingDate'),('reportDate','reportDate'),('doc','primaryDocument'))}
        raw=self.z.read(p);self.assertEqual(hashlib.sha256(raw).hexdigest(),self.req[p]['sha256'])
        root,ns=parse_xbrl(raw)
        kw=dict(submissions=s,ticker=t,cik=int(s['cik']),latest=latest,source_url=self.req[p]['url'],asof=ASOF)
        return raw,root,ns,kw
    def test_actual_latest_nee_and_pld_separate(self):
        raw,root,ns,kw=self.health('NEE');e=extract_latest_health_evidence(raw,root,ns,**kw)
        self.assertEqual(e['fields']['cash']['value'],5579000000)
        self.assertEqual(e['fields']['currentAssets']['value'],18586000000)
        self.assertEqual(e['fields']['currentLiabilities']['value'],35138000000)
        self.assertEqual(e['fields']['currentRatio']['value'],18586000000/35138000000)
        self.assertEqual(e['status'],'supplemental_not_merged')
        for changes in ({'ticker':'PLD'},{'source_url':'https://example.org/raw.xml'},{'cik':1}):
            self.assertIsNone(extract_latest_health_evidence(raw,root,ns,**{**kw,**changes}))
        raw,root,ns,kw=self.health('PLD');e=extract_latest_health_evidence(raw,root,ns,**kw)
        self.assertEqual(e['fields']['cash']['value'],2273497000)
        self.assertEqual(len(e['fields']['cash']['precisionWitnesses']),2)
        self.assertNotIn('currentRatio',e['fields'])
    def test_precision_compatible_but_strict_same_context(self):
        a=(Decimal(2273497000),'-3','c','f','CashAndCashEquivalentsAtCarryingValue')
        b=(Decimal(2273000000),'-6','c','g','CashAndCashEquivalentsAtCarryingValue')
        self.assertEqual(evidence({a,b})['value'],2273497000)
        self.assertIsNone(evidence({a,(Decimal(2272497000),'-6','c','g',b[-1])}))
        self.assertIsNone(evidence({a,(b[0],b[1],'other',b[3],b[-1])}))
        self.assertIsNone(evidence({a,(b[0],'-3',b[2],b[3],b[-1])}))
    def test_shop_no_original_fallback_if_newer_comparative_metadata_corrupt(self):
        f,s=self.fixture('SHOP');recent=s['filings']['recent']
        idx=recent['accessionNumber'].index('0001594805-23-000011')
        recent['filingDate'][idx]='2023-02-17'
        x=self.n('SHOP',f,s)
        self.assertEqual(len(x['annual']),4)
        self.assertTrue(all(r['end']!='2021-12-31' for r in x['annual']))
        f,s=self.fixture('SHOP')
        # Remove later comparison accession from verified metadata altogether.
        recent=s['filings']['recent'];idx=recent['accessionNumber'].index('0001594805-23-000011')
        for array in recent.values():
            if isinstance(array,list) and len(array)==len(recent['accessionNumber']):pass
        # Preserve all zipped column lengths; make the later report non-40-F.
        recent['form'][idx]='8-K'
        self.assertEqual(len(self.n('SHOP',f,s)['annual']),4)
