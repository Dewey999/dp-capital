import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest

from install_optional_sec_gate import install

class Installed(unittest.TestCase):
    def test_actual_archives_optional_gate_post_base(self):
        here=Path(__file__).resolve().parent;base=here.parent
        archives=Path(os.environ.get("DP_ARCHIVED_BACKEND_ROOT",base/"grok-backend"/"authoritative")).resolve()
        candidate=Path(os.environ.get("DP_FUNDAMENTAL_REVIEW",base/"fundamental-phase3-review"/"integrations"/"fundamental")).resolve()
        filing=Path(os.environ.get("DP_FILING_REVIEW",candidate)).resolve()
        reliability=Path(os.environ.get("DP_SEC_RELIABILITY_INSTALLER",candidate/"install_sec_reliability.py")).resolve()
        if not archives.exists() or not candidate.exists():self.skipTest("Owner-reviewed source archives unavailable.")
        for service in ("dpCapitalV1Api","dpCapitalVaultPilot"):
            with self.subTest(service=service),tempfile.TemporaryDirectory() as td:
                p=Path(td)
                for filename in ("main.py","edgar.py","market.py"):
                    shutil.copy(archives/service/filename,p/filename)
                # Empty synthetic calendar for import only; no holdout read.
                (p/"history-calendar.json").write_text("{}")
                for script in (candidate/"install_sec_fundamentals.py",filing/"install_sec_filing_details.py",reliability):
                    result=subprocess.run([sys.executable,"-B",str(script),td],cwd=td,capture_output=True,text=True)
                    self.assertEqual(result.returncode,0,result.stderr)
                # Phase4 same base local limiter + exact invalidation helper.
                shutil.copy(here/"sec_reliability.py",p/"sec_reliability.py")
                untouched={x:(p/x).read_bytes() for x in ("main.py","market.py","edgar.py","sec_fundamentals.py","sec_filing_details.py")}
                install(p)
                self.assertTrue(all((p/x).read_bytes()==data for x,data in untouched.items()))
                with self.assertRaises(ValueError):install(p)
                script=r"""import sys,os,types,json,urllib.error
from types import SimpleNamespace
from unittest.mock import patch
import sec_reliability,sec_gate_runtime,sec_rtdb_transport,edgar
from sec_rtdb_gate import GateUnavailable,GATE_PROJECT,GATE_URL,GATE_PATH,GATE_MODE,GATE_AUTH_UID
from test_sec_rtdb_gate import FakeDatabase,FakeRef,EPOCH,idle
import sec_fundamentals as core,sec_filing_details as filings

# Actual installed archived modules, no real Firebase/network.
db=FakeDatabase(idle());reference_calls=[];apps={};app_calls=[];http_calls=[];deny=[False]
def initialize_app(options=None,name=None):
    assert name=='dp-capital-sec-shared-gate-v1'
    assert options=={'projectId':GATE_PROJECT,'databaseURL':GATE_URL,'httpTimeout':2,'databaseAuthVariableOverride':{'uid':GATE_AUTH_UID}},options
    app_calls.append(name);app=SimpleNamespace(project_id=GATE_PROJECT,options=options)
    apps[name]=app;return app
def get_app(name):
    if name not in apps:raise ValueError('missing app')
    return apps[name]
def reference(path,app=None,url=None):
    assert path==GATE_PATH and url==GATE_URL and app.project_id==GATE_PROJECT
    reference_calls.append(path);return FakeRef(db)
firebase=types.ModuleType('firebase_admin')
firebase.initialize_app=initialize_app;firebase.get_app=get_app
fdb=types.ModuleType('firebase_admin.db');fdb.reference=reference
firebase.db=fdb
sys.modules['firebase_admin']=firebase;sys.modules['firebase_admin.db']=fdb
class Response:
    def __init__(self,body):self.body=body
    def __enter__(self):return self
    def __exit__(self,*args):pass
    def read(self,n):return self.body[:n]
class Opener:
    def open(self,request,timeout):
        assert db.state['state']=='held'
        url=request.full_url;http_calls.append(url)
        if deny[0]:raise urllib.error.HTTPError(url,429,'limited',{},None)
        if url.endswith('/company_tickers.json'):value={'0':{'ticker':'NVDA','cik_str':1045810}}
        elif '/companyfacts/' in url:value={'cik':1045810,'entityName':'Mock NVIDIA','facts':{'us-gaap':{}}}
        elif '/submissions/' in url:value={'cik':'0001045810','tickers':['NVDA'],'sicDescription':'Semiconductor','filings':{'recent':{}}}
        elif url.endswith('/fixture.xml'):return Response(b'<form4/>')
        else:raise AssertionError(url)
        return Response(json.dumps(value).encode())
def forbid(*a,**kw):raise AssertionError('Phase3 local-only bypass')
sec_reliability._GOVERNOR.run=forbid
sec_reliability._OPENER.open=forbid
with patch.dict(os.environ,{'DP_CAPITAL_PROJECT':GATE_PROJECT,'DP_CAPITAL_SEC_CONTACT':'review@example.invalid'},clear=True):
    with patch.object(sec_rtdb_transport.urllib.request,'build_opener',return_value=Opener()):
        try:sec_reliability.request_json('https://www.sec.gov','/files/company_tickers.json');raise AssertionError('disabled gate sent')
        except GateUnavailable:pass
        assert not app_calls and not http_calls and db.commits==0
        os.environ['DP_CAPITAL_SEC_GATE_MODE']=GATE_MODE;os.environ['DP_CAPITAL_SEC_GATE_EPOCH']=EPOCH
        # Missing reserved marker must not bootstrap or send.
        db.set(None)
        try:sec_reliability.request_json('https://www.sec.gov','/files/company_tickers.json');raise AssertionError('absent gate sent')
        except GateUnavailable:pass
        assert not http_calls and db.commits==0
        db.set(idle())
        old1=edgar.financials({'target':'NVDA'},'fixture')
        old2=edgar.financials({'target':'NVDA'},'fixture')
        assert old1==old2
        new1=core.fundamentals({'target':'NVDA'},'fixture')
        new2=core.fundamentals({'target':'NVDA'},'fixture')
        assert new1==new2 and not new1.get('partial'),new1
        details=filings.enrich({'target':'NVDA'},'fixture')
        assert details['ticker']=='NVDA',details
        assert edgar._fundamental_bytes('/Archives/edgar/data/1045810/000104581026000001/fixture.xml')==b'<form4/>'
        assert len(app_calls)==len(reference_calls)==1,(app_calls,reference_calls)
        assert len(http_calls)==5,http_calls
        assert db.commits==10 and db.state==idle()
        os.environ['DP_CAPITAL_SEC_GATE_MODE']='off'
        try:edgar._fundamental_bytes('/Archives/edgar/data/1045810/000104581026000001/fixture.xml');raise AssertionError('disabled cached runtime bypass')
        except GateUnavailable:pass
        assert len(http_calls)==5
        os.environ['DP_CAPITAL_SEC_GATE_MODE']=GATE_MODE
        os.environ['DP_CAPITAL_SEC_GATE_EPOCH']='b'*32
        try:edgar._fundamental_bytes('/Archives/edgar/data/1045810/000104581026000001/fixture.xml');raise AssertionError('changed epoch cached runtime bypass')
        except GateUnavailable:pass
        assert len(http_calls)==5
        os.environ['DP_CAPITAL_SEC_GATE_EPOCH']=EPOCH
        deny[0]=True
        try:sec_reliability.request_json('https://www.sec.gov','/files/company_tickers.json');raise AssertionError('429 not blocked')
        except GateUnavailable:pass
        assert db.state['state']=='paused'
        try:edgar._fundamental_bytes('/Archives/edgar/data/1045810/000104581026000001/fixture.xml');raise AssertionError('pause bypass')
        except GateUnavailable:pass
        assert len(http_calls)==6
print('optional gate actual archived routes: mocked 5 successes, 1 deny; no local fallback; paused; one separate app')
"""
                result=subprocess.run([sys.executable,"-B","-c",script],cwd=td,capture_output=True,text=True,
                                      env={**os.environ,"PYTHONPATH":str(here)},timeout=30)
                self.assertEqual(result.returncode,0,result.stderr)
                print(service,result.stdout.strip())

if __name__=="__main__":unittest.main()
