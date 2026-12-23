"""Both actual archived services, exact common Phase10 installers, public captures."""
from pathlib import Path
import os,shutil,subprocess,sys,tempfile,unittest
HERE=Path(__file__).resolve().parent;ROOT=HERE.parent.parent
B=Path(os.environ.get('DP_OWNER_EXPANDED_ARCHIVE',ROOT/'library-read-4bygk5j3/DP-Capital-Phase5-Public-SEC.zip')).resolve()
I=Path(os.environ.get('DP_OWNER_INDUSTRY_ARCHIVE',ROOT/'library-read-2ldes9uk/DP-Capital-SEC-Industry-Validation.zip')).resolve()
P=Path(os.environ.get('DP_OWNER_PHASE10_ARCHIVE',ROOT/'library-read-cnyaa3q7/DP-Capital-Phase10-Public-SEC.zip')).resolve()
P9=Path(os.environ.get('DP_OWNER_PHASE9_ARCHIVE',ROOT/'library-read-05cd00ab/DP-Capital-Phase9-Public-SEC.zip')).resolve()
SUPP=Path(os.environ.get('DP_OWNER_PHASE5_SUPPLEMENT',ROOT/'library-read-8rfkvmoj/DP-Capital-Phase5-SEC-Supplement.zip')).resolve()
ARCH=Path(os.environ.get('DP_ARCHIVED_BACKEND_ROOT',ROOT/'fundamental-phase9-delivery/archived-backends')).resolve()
CAND=Path(os.environ.get('DP_FUNDAMENTAL_REVIEW',ROOT/'fundamental-phase10-review/integrations/fundamental')).resolve()
SCRIPT=r"""
import json,hashlib,sys,zipfile
from urllib.parse import urlsplit
from unittest.mock import patch
import edgar,sec_fundamentals as core,sec_filing_details as filings,sec_reliability as rel,reported_q4_eps as q4
sources={}
for path in sys.argv[1:]:
 with zipfile.ZipFile(path) as z:
  for r in json.loads(z.read('manifest.json'))['requests']:
   if r['status']!='ok':continue
   raw=z.read(r['file']);assert len(raw)==r['bytes'] and hashlib.sha256(raw).hexdigest()==r['sha256']
   sources[urlsplit(r['url']).path]=raw
cases={'META':(1326801,'2025-12-31',8.88,8.02),'MSFT':(789019,'2026-06-30',4.81,3.65),'PFE':(78003,'2025-12-31',-.29,.07),'SHOP':(1594805,'2025-12-31',None,None),'BRK-B':(1067983,'2025-12-31',None,None)}
calls=[];q4calls=[]
def json_fetch(host,path):
 calls.append(path)
 if path=='/files/company_tickers.json':return {str(i):{'ticker':s,'cik_str':v[0]} for i,(s,v) in enumerate(cases.items())}
 return json.loads(sources[path])
def bytes_fetch(path):
 calls.append(path)
 if path not in sources:raise RuntimeError('capture scope gap')
 return sources[path]
def forbid(*args,**kw):raise AssertionError('unexpected actual network')
original=q4.recover_q4_eps
def instrument(*args,**kw):
 start=len(calls)
 r=original(*args,**kw)
 q4calls.append(calls[start:])
 return r
result={}
with patch.object(edgar,'_request',side_effect=json_fetch),patch.object(edgar,'request_bytes',side_effect=bytes_fetch),patch.object(rel._OPENER,'open',side_effect=forbid),patch.object(q4,'recover_q4_eps',side_effect=instrument):
 for s,(c,end,v,p) in cases.items():
  before=core.fundamentals({'target':s},'fixture')
  assert before['identityVerified'] is True,(s,before['partial'],before.get('limitations'),calls)
  if s=='PFE':assert before['partial'] is False,(s,before.get('limitations'),calls)
  got=filings.enrich({'target':s,'q4End':end},'fixture')
  cold=q4calls[-1][:]
  eps=got['reportedQuarterlyEps']
  if v is not None:
   assert len(eps)==1 and eps[0]['value']==v and eps[0]['priorComparable']['value']==p,(s,eps)
   assert len(cold)==2,(s,cold)
   again=filings.enrich({'target':s,'q4End':end},'fixture')
   assert again['reportedQuarterlyEps']==eps and q4calls[-1]==[],(s,q4calls[-1])
  else:assert not eps,(s,eps)
  assert core.fundamentals({'target':s},'fixture')==before,s
  result[s]={'eps':v,'prior':p,'method':eps[0]['method'] if eps else None,'coldQ4SourceCalls':cold,'warmQ4Added':0 if v is not None else None,'coreUnchanged':True,'corePartial':before['partial']}
print(json.dumps(result))
"""
class ActualPhase10Archived(unittest.TestCase):
    def test_both_archived_services(self):
        if not all(x.exists() for x in (B,I,P,P9,SUPP,ARCH,CAND)):self.skipTest('actual public captures or backend source absent')
        for service in ('dpCapitalV1Api','dpCapitalVaultPilot'):
            with self.subTest(service=service),tempfile.TemporaryDirectory() as td:
                dst=Path(td)
                for f in ('main.py','edgar.py','market.py'):shutil.copy(ARCH/service/f,dst/f)
                (dst/'history-calendar.json').write_text('{}');market=(dst/'market.py').read_bytes()
                for n in ('install_sec_fundamentals.py','install_sec_filing_details.py','install_sec_reliability.py'):
                    r=subprocess.run([sys.executable,'-B',str(CAND/n),td],cwd=td,capture_output=True,text=True)
                    self.assertEqual(r.returncode,0,r.stderr)
                self.assertEqual(market,(dst/'market.py').read_bytes())
                r=subprocess.run([sys.executable,'-B','-c',SCRIPT,str(B),str(I),str(SUPP),str(P9),str(P)],cwd=td,capture_output=True,text=True)
                self.assertEqual(r.returncode,0,r.stderr);print(service,r.stdout.strip())
