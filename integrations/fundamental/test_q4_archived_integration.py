"""Actual installed archived services, actual public RIVN capture, mock transport."""
from pathlib import Path
import os,shutil,subprocess,sys,tempfile,unittest
HERE=Path(__file__).resolve().parent;ROOT=HERE.parent
BASE=Path(os.environ.get('DP_OWNER_EXPANDED_ARCHIVE',ROOT/'library-read-4bygk5j3/DP-Capital-Phase5-Public-SEC.zip')).resolve()
PHASE9=Path(os.environ.get('DP_OWNER_PHASE9_ARCHIVE',ROOT/'library-read-05cd00ab/DP-Capital-Phase9-Public-SEC.zip')).resolve()
ARCH=Path(os.environ.get('DP_ARCHIVED_BACKEND_ROOT',ROOT/'fundamental-phase8-delivery/archived-backends')).resolve()
SCRIPT=r"""
import json,hashlib,sys,zipfile
from urllib.parse import urlsplit
from unittest.mock import patch
import edgar,sec_fundamentals as core,sec_filing_details as filings,sec_reliability as rel
z=zipfile.ZipFile(sys.argv[1]);m=json.loads(z.read('manifest.json'))
sources={}
for r in m['requests']:
    if r['file'].startswith('RIVN/'):
        raw=z.read(r['file']);assert r['status']=='ok' and len(raw)==r['bytes'] and hashlib.sha256(raw).hexdigest()==r['sha256']
        sources[urlsplit(r['url']).path]=raw
calls=[]
def json_fetch(host,path):
    calls.append(path)
    if path=='/files/company_tickers.json':return {'0':{'ticker':'RIVN','cik_str':1874178}}
    return json.loads(sources[path])
def byte_fetch(path):
    calls.append(path)
    if path not in sources:raise RuntimeError('Capture scope missing; not SEC provider denial')
    return sources[path]
def forbid(*args,**kw):raise AssertionError('unexpected actual network')
with patch.object(edgar,'_request',side_effect=json_fetch),patch.object(edgar,'request_bytes',side_effect=byte_fetch),patch.object(rel._OPENER,'open',side_effect=forbid):
    c=core.fundamentals({'target':'RIVN'},'fixture')
    assert c['identityVerified'] is True and c['partial'] is False,c
    assert next(x for x in c['quarterly'] if x['end']=='2025-12-31')['dilutedEps'] is None
    assert next(x for x in c['quarterly'] if x['end']=='2024-12-31')['dilutedEps'] is None
    base_calls=list(calls)
    d=filings.enrich({'target':'RIVN','q4End':'2025-12-31'},'fixture')
    rows=d['reportedQuarterlyEps'];assert len(rows)==1,d
    p=rows[0];assert p['value']==-.66 and p['priorComparable']['value']==-.70 and p['method']=='reported_earnings_exhibit_common_basis' and p['reviewOnlyNoValuation'] is True,p
    # Capture omits one normal insider/report sample; base is partial and may
    # intentionally reload. Count the Q4 source candidate independently.
    q4=['/Archives/edgar/data/1874178/000187417826000007/rivn-20260212.htm','/Archives/edgar/data/1874178/000187417826000007/ex-991pressrelease4q25earn.htm']
    assert all(calls.count(p)==1 for p in q4),calls
    before=list(calls)
    again=filings.enrich({'target':'RIVN','q4End':'2025-12-31'},'fixture')
    assert again['reportedQuarterlyEps']==rows and all(calls.count(p)==before.count(p) for p in q4),calls
    assert core.fundamentals({'target':'RIVN'},'fixture')==c
    print(json.dumps({'corePartial':c['partial'],'issuerIdentity':c['identityVerified'],'sourceQ4Paths':q4,'q4WarmAdded':0,'baseFilingPartial':d['partial'],'coreBeforeAfterEqual':True,'reviewOnlyValue':p['value'],'reviewOnlyPrior':p['priorComparable']['value']}))
"""
class ArchivedQ4(unittest.TestCase):
    def test_both_archived_adapters(self):
        if not BASE.exists() or not ARCH.exists():self.skipTest('actual public captures or archived backend absent')
        for service in ('dpCapitalV1Api','dpCapitalVaultPilot'):
            with self.subTest(service=service),tempfile.TemporaryDirectory() as td:
                dst=Path(td)
                for f in ('main.py','edgar.py','market.py'):shutil.copy(ARCH/service/f,dst/f)
                (dst/'history-calendar.json').write_text('{}');market=(dst/'market.py').read_bytes()
                for n in ('install_sec_fundamentals.py','install_sec_filing_details.py','install_sec_reliability.py'):
                    r=subprocess.run([sys.executable,'-B',str(HERE/n),td],cwd=td,capture_output=True,text=True)
                    self.assertEqual(r.returncode,0,r.stderr)
                self.assertEqual(market,(dst/'market.py').read_bytes())
                r=subprocess.run([sys.executable,'-B','-c',SCRIPT,str(BASE)],cwd=td,capture_output=True,text=True)
                self.assertEqual(r.returncode,0,r.stderr)
                print(service,r.stdout.strip())


class ArchivedCAT(unittest.TestCase):
    def test_both_archived_adapters(self):
        if not BASE.exists() or not PHASE9.exists() or not ARCH.exists():self.skipTest('actual public captures or archived backend absent')
        script=SCRIPT.replace('RIVN','CAT').replace('1874178','18230').replace('000187417826000007','000001823026000003').replace('rivn-20260212.htm','cat-20260129.htm').replace('ex-991pressrelease4q25earn.htm','cat_exx991x4qx2025xearning.htm').replace('-.66','5.12').replace('-.70','5.78')
        # Exact paths and current CIK string replacements for actual archive.
        script=script.replace('/api/xbrl/companyfacts/CIK00018230.json','/api/xbrl/companyfacts/CIK0000018230.json')
        insert="""
q=zipfile.ZipFile(sys.argv[2]);qm=json.loads(q.read('manifest.json'))
for r in qm['requests']:
    raw=q.read(r['file']);assert r['status']=='ok' and len(raw)==r['bytes'] and hashlib.sha256(raw).hexdigest()==r['sha256']
    if r['symbol']=='CAT':sources[urlsplit(r['url']).path]=raw
"""
        # Phase9 captures override same-URL primary bytes only after manifest verification.
        script=script.replace('calls=[]\ndef json_fetch',insert+'\ncalls=[]\ndef json_fetch')
        # CIK replacement above can change accession substring; normalize the
        # two exact expected source paths to official current accession.
        script=script.replace('0001823026000007','000001823026000003')
        for service in ('dpCapitalV1Api','dpCapitalVaultPilot'):
            with self.subTest(service=service),tempfile.TemporaryDirectory() as td:
                dst=Path(td)
                for f in ('main.py','edgar.py','market.py'):shutil.copy(ARCH/service/f,dst/f)
                (dst/'history-calendar.json').write_text('{}');market=(dst/'market.py').read_bytes()
                for n in ('install_sec_fundamentals.py','install_sec_filing_details.py','install_sec_reliability.py'):
                    r=subprocess.run([sys.executable,'-B',str(HERE/n),td],cwd=td,capture_output=True,text=True)
                    self.assertEqual(r.returncode,0,r.stderr)
                self.assertEqual(market,(dst/'market.py').read_bytes())
                r=subprocess.run([sys.executable,'-B','-c',script,str(BASE),str(PHASE9)],cwd=td,capture_output=True,text=True)
                self.assertEqual(r.returncode,0,r.stderr)
                print(service,'CAT',r.stdout.strip())
