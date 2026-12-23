"""Actual archived services, actual Visa public capture, no network."""
import os,pathlib,shutil,subprocess,sys,tempfile,unittest
HERE=pathlib.Path(__file__).resolve().parent;ROOT=HERE.parent.parent
B=pathlib.Path(os.environ.get('DP_OWNER_EXPANDED_ARCHIVE',ROOT/'library-read-4bygk5j3/DP-Capital-Phase5-Public-SEC.zip')).resolve()
ARCH=pathlib.Path(os.environ.get('DP_ARCHIVED_BACKEND_ROOT',ROOT/'fundamental-phase9-delivery/archived-backends')).resolve()
SCRIPT=r"""
import json,hashlib,sys,zipfile
from urllib.parse import urlsplit
from unittest.mock import patch
import edgar,sec_fundamentals as core,sec_filing_details as filings,sec_reliability as rel,reported_q4_eps as q4
z=zipfile.ZipFile(sys.argv[1]);sources={}
for r in json.loads(z.read('manifest.json'))['requests']:
    if r['file'].startswith('V/'):
        raw=z.read(r['file']);assert r['status']=='ok' and len(raw)==r['bytes'] and hashlib.sha256(raw).hexdigest()==r['sha256']
        sources[urlsplit(r['url']).path]=raw
calls=[];q4calls=[]
def json_fetch(host,path):
    calls.append(path)
    if path=='/files/company_tickers.json':return {'0':{'ticker':'V','cik_str':1403161}}
    return json.loads(sources[path])
def bytes_fetch(path):
    calls.append(path)
    if path not in sources:raise RuntimeError('Capture scope gap')
    return sources[path]
def forbid(*a,**kw):raise AssertionError('unexpected actual network')
original=q4.recover_q4_eps
def instrument(*args,**kw):
    start=len(calls);r=original(*args,**kw);q4calls.append(calls[start:]);return r
with patch.object(edgar,'_request',side_effect=json_fetch),patch.object(edgar,'request_bytes',side_effect=bytes_fetch),patch.object(rel._OPENER,'open',side_effect=forbid),patch.object(q4,'recover_q4_eps',side_effect=instrument):
    c=core.fundamentals({'target':'V'},'fixture')
    assert c['identityVerified'] is True and c['partial'] is False
    d=filings.enrich({'target':'V','q4End':'2026-09-30'},'fixture')
    a=d['selectedClassAnnualEps'];q=d['reportedQuarterlyEps'][0]
    assert a['current']['eps']==12.32 and a['prior']['eps']==10.2 and q['value']==3.19 and q['priorComparable']['value']==2.62 and q['reviewOnlyNoValuation'] is True
    paths=['/Archives/edgar/data/1403161/000140316126000126/v-20261027.htm','/Archives/edgar/data/1403161/000140316126000126/q42026earningsrelease.htm']
    assert q4calls[-1]==paths,(paths,q4calls)
    before=list(calls);again=filings.enrich({'target':'V','q4End':'2026-09-30'},'fixture')
    assert again['reportedQuarterlyEps']==d['reportedQuarterlyEps'] and q4calls[-1]==[],q4calls
    assert core.fundamentals({'target':'V'},'fixture')==c
    print(json.dumps({'issuerIdentity':c['identityVerified'],'corePartial':c['partial'],'annualClassCurrent':a['current']['eps'],'annualClassPrior':a['prior']['eps'],'q4Current':q['value'],'q4Prior':q['priorComparable']['value'],'q4Sources':paths,'q4WarmAdded':0,'coreBeforeAfterEqual':True,'basePartial':d['partial']}))
"""

class ActualClassArchived(unittest.TestCase):
    def test_both_archived_services(self):
        if not B.exists() or not ARCH.exists():self.skipTest('actual captures or archives unavailable')
        for service in ('dpCapitalV1Api','dpCapitalVaultPilot'):
            with self.subTest(service=service),tempfile.TemporaryDirectory() as td:
                p=pathlib.Path(td)
                for f in ('main.py','edgar.py','market.py'):shutil.copy(ARCH/service/f,p/f)
                (p/'history-calendar.json').write_text('{}');market=(p/'market.py').read_bytes()
                for installer in ('install_sec_fundamentals.py','install_sec_filing_details.py','install_sec_reliability.py'):
                    r=subprocess.run([sys.executable,'-B',str(HERE/installer),td],cwd=td,capture_output=True,text=True)
                    self.assertEqual(r.returncode,0,r.stderr)
                self.assertEqual(market,(p/'market.py').read_bytes())
                r=subprocess.run([sys.executable,'-B','-c',SCRIPT,str(B)],cwd=td,capture_output=True,text=True)
                self.assertEqual(r.returncode,0,r.stderr);print(service,r.stdout.strip())
