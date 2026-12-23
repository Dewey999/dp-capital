"""Actual Phase10 supplemental exhibit capture regression, no network."""
import datetime as dt,hashlib,json,os,pathlib,unittest,zipfile
from urllib.parse import urlsplit
from sec_fundamentals import normalize
from reported_q4_eps import recover_q4_eps
from sec_reliability import SingleFlight
from exhibit99_review import official_exhibit99_url
from historical_q4_evidence import prove_q4
ROOT=pathlib.Path(__file__).resolve().parent.parent.parent
B=pathlib.Path(os.environ.get('DP_OWNER_EXPANDED_ARCHIVE',ROOT/'library-read-4bygk5j3/DP-Capital-Phase5-Public-SEC.zip'))
I=pathlib.Path(os.environ.get('DP_OWNER_INDUSTRY_ARCHIVE',ROOT/'library-read-2ldes9uk/DP-Capital-SEC-Industry-Validation.zip'))
P=pathlib.Path(os.environ.get('DP_OWNER_PHASE10_ARCHIVE',ROOT/'library-read-cnyaa3q7/DP-Capital-Phase10-Public-SEC.zip'))
ASOF=dt.date(2026,12,23)
CASES={'META':(1326801,'2025-12-31',8.88,8.02),'MSFT':(789019,'2026-06-30',4.81,3.65),'PFE':(78003,'2025-12-31',-.29,.07),'SHOP':(1594805,'2025-12-31',None,None),'BRK-B':(1067983,'2025-12-31',None,None)}

def sources():
    paths={};profiles={};facts={};count=0
    for p in (B,I,P):
        with zipfile.ZipFile(p) as z:
            for r in json.loads(z.read('manifest.json'))['requests']:
                if r['status']!='ok':continue
                b=z.read(r['file']);assert len(b)==r['bytes'] and hashlib.sha256(b).hexdigest()==r['sha256']
                paths[urlsplit(r['url']).path]=b;count+=1
                if r['file'].endswith('/submissions.json'):profiles[r['file'].split('/')[0]]=json.loads(b)
                if r['file'].endswith('/companyfacts.json'):facts[r['file'].split('/')[0]]=json.loads(b)
    return paths,profiles,facts,count

def replay():
    paths,profiles,facts,count=sources();out={'verifiedFiles':count,'symbols':{}}
    for s,(c,end,current,prior) in CASES.items():
        core=normalize(facts[s],profiles[s],s,c,asof=ASOF);calls=[];cache=SingleFlight()
        def fetch(p):
            calls.append(p)
            if p not in paths:raise RuntimeError('capture scope missing, not provider denial')
            return paths[p]
        r=recover_q4_eps(profiles[s],s,c,end,fetch,ASOF,cache_get=cache.get,core_evidence=core)
        cold=calls[:]
        if current is not None:
            assert r['reportedQuarterlyEps'][0]['value']==current and r['reportedQuarterlyEps'][0]['priorComparable']['value']==prior,(s,r)
            assert len(calls)==2,(s,calls)
            again=recover_q4_eps(profiles[s],s,c,end,fetch,ASOF,cache_get=cache.get,core_evidence=core)
            assert again==r and calls==cold
        else:assert not r['reportedQuarterlyEps'],(s,r)
        out['symbols'][s]={'core':core,'result':r,'sourceCalls':cold}
    return out

@unittest.skipUnless(B.exists() and I.exists() and P.exists(),'actual public captures unavailable')
class ActualPhase10Q4(unittest.TestCase):
    def test_positive_three_negative_two(self):
        x=replay()
        self.assertEqual(x['symbols']['META']['result']['reportedQuarterlyEps'][0]['method'],'reported_earnings_exhibit')
        self.assertEqual(x['symbols']['MSFT']['result']['reportedQuarterlyEps'][0]['method'],'reported_earnings_exhibit')
        self.assertEqual(x['symbols']['PFE']['result']['reportedQuarterlyEps'][0]['method'],'reported_earnings_exhibit_common_basis')
    def test_pfe_exact_99_and_footnote_guards(self):
        paths,profiles,facts,_=sources();s='PFE';c=78003;acc='0000078003-26-000005';name='pfe-20260203.htm';base='/Archives/edgar/data/78003/000007800326000005/'
        primary=paths[base+name];ex=paths[base+'pfe-12312025xex99.htm'];url='https://www.sec.gov'+base+'pfe-12312025xex99.htm'
        self.assertEqual(official_exhibit99_url(primary,c,acc,name),url)
        self.assertIsNone(official_exhibit99_url(primary.replace(b'pfe-12312025xex99.htm',b'https://example.com/pfe.htm'),c,acc,name))
        self.assertIsNone(official_exhibit99_url(primary.replace(b'fourth quarter',b'third quarter'),c,acc,name))
        a=dict(primary=primary,exhibit=ex,submissions=profiles[s],companyfacts=facts[s],cik=c,ticker=s,end=dt.date(2025,12,31),prior=dt.date(2024,12,31),asof=ASOF,accession=acc,primary_name=name,exhibit_url=url)
        self.assertEqual(prove_q4(**a)['current']['eps'],-.29)
        self.assertIsNone(prove_q4(**{**a,'exhibit':ex.replace(b'Reported diluted EPS and reported diluted LPS are defined',b'Adjusted diluted EPS and adjusted diluted LPS are defined')}))
        self.assertIsNone(prove_q4(**{**a,'exhibit':ex.replace(b' Diluted EPS&#47;(LPS)',b' Adjusted EPS&#47;(LPS)')}))
if __name__=='__main__':
    print(json.dumps(replay(),indent=2))
