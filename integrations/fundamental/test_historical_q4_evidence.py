import copy,datetime as dt,hashlib,json,os,pathlib,unittest,zipfile
from urllib.parse import urlsplit
from historical_q4_evidence import prove_q4,prove_loaded_q4,compact_annual_pair
from reported_q4_eps import recover_q4_eps
from sec_fundamentals import normalize
from sec_reliability import SingleFlight
ROOT=pathlib.Path(__file__).resolve().parent.parent
B=pathlib.Path(os.environ.get('DP_OWNER_EXPANDED_ARCHIVE',ROOT/'library-read-4bygk5j3/DP-Capital-Phase5-Public-SEC.zip'))
ASOF=dt.date(2026,12,23)
DATA={
 'BAC':(70858,'0000070858-26-000020','bac-20260114.htm','bac12312025ex991.htm'),
 'RIVN':(1874178,'0001874178-26-000007','rivn-20260212.htm','ex-991pressrelease4q25earn.htm'),
}

@unittest.skipUnless(B.exists(),'actual public captures unavailable')
class Actual(unittest.TestCase):
    def args(self,s):
        c,a,p,e=DATA[s];base=s+'/filings/'+a+'/'
        with zipfile.ZipFile(B) as z:
            m=json.loads(z.read('manifest.json'))['requests']
            paths={}
            for r in m:
                if not r['file'].startswith(s+'/'):continue
                raw=z.read(r['file']);self.assertEqual(len(raw),r['bytes']);self.assertEqual(hashlib.sha256(raw).hexdigest(),r['sha256'])
                paths[urlsplit(r['url']).path]=raw
            return dict(primary=z.read(base+p),exhibit=z.read(base+e),submissions=json.loads(z.read(s+'/submissions.json')),companyfacts=json.loads(z.read(s+'/companyfacts.json')),cik=c,ticker=s,end=dt.date(2025,12,31),prior=dt.date(2024,12,31),asof=ASOF,accession=a,primary_name=p,exhibit_url=f'https://www.sec.gov/Archives/edgar/data/{c}/{a.replace("-","")}/{e}'), paths
    def test_actual_two_issuer_review(self):
        for s,cur,prior in [('BAC',.98,.83),('RIVN',-.66,-.70)]:
            a,_=self.args(s);r=prove_q4(**a);self.assertEqual(r['current']['eps'],cur);self.assertEqual(r['prior']['eps'],prior)
    def test_compact_overlay_only_existing_missing_slots(self):
        for s in DATA:
            a,paths=self.args(s)
            core=normalize(a['companyfacts'],a['submissions'],s,a['cik'],asof=ASOF)
            c=compact_annual_pair(core,a['submissions'],cik=a['cik'],ticker=s,end=a['end'],asof=ASOF)
            if s=='BAC':self.assertIsNone(c);continue
            self.assertIsNotNone(c);calls=[];cache=SingleFlight()
            def fetch(p):calls.append(p);return paths[p]
            r=recover_q4_eps(a['submissions'],s,a['cik'],a['end'].isoformat(),fetch,ASOF,cache_get=cache.get,core_evidence=core)
            self.assertEqual(len(calls),2);self.assertEqual(r['reportedQuarterlyEps'][0]['value'],-.66)
            self.assertEqual(r['reportedQuarterlyEps'][0]['priorComparable']['value'],-.70)
            warm=recover_q4_eps(a['submissions'],s,a['cik'],a['end'].isoformat(),fetch,ASOF,cache_get=cache.get,core_evidence=core)
            self.assertEqual(r,warm);self.assertEqual(len(calls),2)
            bad=copy.deepcopy(core)
            next(x for x in bad['quarterly'] if x['end']=='2025-12-31')['dilutedEps']=-.65
            self.assertIsNone(compact_annual_pair(bad,a['submissions'],cik=a['cik'],ticker=s,end=a['end'],asof=ASOF))
    def test_wrong_basis_and_later_annual_change(self):
        a,_=self.args('RIVN')
        for update in [dict(ticker='OTHER'),dict(exhibit_url='https://example.org/'),dict(prior=dt.date(2023,12,31)),dict(exhibit=a['exhibit'].replace(b'Net loss per share attributable to common stockholders, basic and diluted',b'Adjusted per share'))]:
            self.assertIsNone(prove_q4(**{**a,**update}))
        bad=copy.deepcopy(a);r=bad['companyfacts']['facts']['us-gaap']['EarningsPerShareDiluted']['units']['USD/shares'];x=next(x for x in r if x.get('accn')=='0001874178-26-000008' and x['end']=='2025-12-31')
        r.append({**x,'val':-1.535,'filed':'2026-08-01','accn':'0001874178-26-000099','form':'10-K/A'})
        self.assertIsNone(prove_q4(**bad))
