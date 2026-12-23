import copy,datetime as dt,hashlib,json,os,pathlib,unittest,zipfile
from urllib.parse import urlsplit
from filing_extract import parse_xbrl
from sec_fundamentals import normalize
from sec_filing_details import extract_details
from reported_q4_eps import recover_q4_eps
from class_annual_q4 import extract_class_annual,prove_loaded_class_q4,cached_class_valid
from sec_reliability import SingleFlight
ROOT=pathlib.Path(__file__).resolve().parent.parent.parent
B=pathlib.Path(os.environ.get('DP_OWNER_EXPANDED_ARCHIVE',ROOT/'library-read-4bygk5j3/DP-Capital-Phase5-Public-SEC.zip'))
ASOF=dt.date(2026,12,23);C=1403161;T='V';END=dt.date(2026,9,30)
ANN='0001403161-26-000134';EAR='0001403161-26-000126'
@unittest.skipUnless(B.exists(),'actual archived public capture unavailable')
class ActualClass(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with zipfile.ZipFile(B) as z:
            cls.files={}
            for r in json.loads(z.read('manifest.json'))['requests']:
                if not r['file'].startswith('V/'):continue
                b=z.read(r['file']);assert r['status']=='ok' and len(b)==r['bytes'] and hashlib.sha256(b).hexdigest()==r['sha256']
                cls.files[urlsplit(r['url']).path]=b
            cls.sub=json.loads(z.read('V/submissions.json'));cls.raw=json.loads(z.read('V/companyfacts.json'))
            cls.instance=z.read('V/filings/'+ANN+'/v-20260930_htm.xml')
            cls.primary=z.read('V/filings/'+EAR+'/v-20261027.htm');cls.exhibit=z.read('V/filings/'+EAR+'/q42026earningsrelease.htm')
        cls.core=normalize(cls.raw,cls.sub,T,C,asof=ASOF)
    def proof(self,raw=None,**kw):
        r,ns=parse_xbrl(raw or self.instance)
        args=dict(cik=C,ticker=T,latest={'form':'10-K','reportDate':'2026-09-30','date':'2026-11-05','accession':ANN,'doc':'v-20260930.htm'},source_url='https://www.sec.gov/Archives/edgar/data/1403161/000140316126000134/v-20260930_htm.xml',asof=ASOF)
        args.update(kw);return extract_class_annual(r,ns,self.sub,**args)
    def test_exact_class_annual_and_quarter(self):
        a=self.proof();self.assertEqual(a['current']['eps'],12.32);self.assertEqual(a['prior']['eps'],10.2)
        q=prove_loaded_class_q4(self.primary,self.exhibit,self.sub,self.core,a,cik=C,ticker=T,end=END,asof=ASOF,accession=EAR,primary_name='v-20261027.htm',exhibit_url='https://www.sec.gov/Archives/edgar/data/1403161/000140316126000126/q42026earningsrelease.htm')
        self.assertEqual(q['value'],3.19);self.assertEqual(q['priorComparable']['value'],2.62);self.assertTrue(q['reviewOnlyNoValuation'])
        self.assertTrue(cached_class_valid(q,self.core,a,self.sub,cik=C,ticker=T,end=END,asof=ASOF))
        bad=copy.deepcopy(self.core);next(r for r in bad['quarterly'] if r['end']=='2026-09-30')['dilutedEps']=1
        self.assertFalse(cached_class_valid(q,bad,a,self.sub,cik=C,ticker=T,end=END,asof=ASOF))
        other=copy.deepcopy(a);other['current']['eps']=3
        self.assertFalse(cached_class_valid(q,self.core,other,self.sub,cik=C,ticker=T,end=END,asof=ASOF))
    def test_rejected_wrong_title_period_source_and_tag(self):
        self.assertIsNone(self.proof(ticker='V28'))
        self.assertIsNone(self.proof(source_url='https://example.com/v-20260930_htm.xml'))
        # Wrong source values need not invalidate direct annual extraction, but
        # same-class exhibit reconciliation must fail.
        a=self.proof();a['current']['eps']=12.31
        self.assertIsNone(prove_loaded_class_q4(self.primary,self.exhibit,self.sub,self.core,a,cik=C,ticker=T,end=END,asof=ASOF,accession=EAR,primary_name='v-20261027.htm',exhibit_url='https://www.sec.gov/Archives/edgar/data/1403161/000140316126000126/q42026earningsrelease.htm'))
    def test_base_loaded_and_q4_two_calls_warm_zero(self):
        calls=[]
        def fetch(p):
            calls.append(p)
            if p not in self.files:raise RuntimeError('capture scope missing')
            return self.files[p]
        base=extract_details(self.sub,T,C,fetch,ASOF)
        a=base['selectedClassAnnualEps'];self.assertEqual(a,self.proof())
        calls.clear();cache=SingleFlight()
        q=recover_q4_eps(self.sub,T,C,str(END),fetch,ASOF,cache_get=cache.get,core_evidence=self.core,class_evidence=a)
        self.assertEqual(len(calls),2);self.assertEqual(q['reportedQuarterlyEps'][0]['value'],3.19)
        self.assertEqual(recover_q4_eps(self.sub,T,C,str(END),fetch,ASOF,cache_get=cache.get,core_evidence=self.core,class_evidence=a),q)
        self.assertEqual(len(calls),2)
