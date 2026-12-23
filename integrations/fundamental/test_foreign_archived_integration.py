"""Actual archived backend + actual SEC captures; offline transport mocks only."""
from pathlib import Path
import os,shutil,subprocess,sys,tempfile,unittest

HERE=Path(__file__).resolve().parent
ROOT=HERE.parent
BASE=Path(os.environ.get('DP_OWNER_EXPANDED_ARCHIVE',ROOT/'library-read-4bygk5j3/DP-Capital-Phase5-Public-SEC.zip')).resolve()
SUPP=Path(os.environ.get('DP_OWNER_TSM_ARCHIVE',ROOT/'library-read-t4twqtwq/DP-Capital-Phase6-TSM-SEC.zip')).resolve()
ARCH=Path(os.environ.get('DP_ARCHIVED_BACKEND_ROOT',ROOT/'fundamental-phase7-delivery/archived-backends')).resolve()
SCRIPT=r"""
import json,hashlib,sys,zipfile
from urllib.parse import urlsplit
from unittest.mock import patch
import edgar,sec_fundamentals as core,sec_filing_details as filings,sec_reliability as rel
z=zipfile.ZipFile(sys.argv[1]);m=json.loads(z.read('manifest.json'))
sources={}
for r in m['requests']:
    if r['file'].startswith('TSM/'):
        raw=z.read(r['file']);assert r['status']=='ok' and len(raw)==r['bytes'] and hashlib.sha256(raw).hexdigest()==r['sha256']
        sources[urlsplit(r['url']).path]=raw
q=zipfile.ZipFile(sys.argv[2]);sm=json.loads(q.read('manifest.json'))
for r in sm['requests']:
    raw=q.read(r['file']);assert r['status']=='ok' and len(raw)==r['bytes'] and hashlib.sha256(raw).hexdigest()==r['sha256']
calls=[]
def json_fetch(host,path):
    calls.append(path)
    if path=='/files/company_tickers.json':return {'0':{'ticker':'TSM','cik_str':1046179}}
    return json.loads(sources[path])
def byte_fetch(path):
    calls.append(path);return sources[path]
def forbid(*args,**kw):raise AssertionError('unexpected actual network')
with patch.object(edgar,'_request',side_effect=json_fetch),patch.object(edgar,'request_bytes',side_effect=byte_fetch),patch.object(rel._OPENER,'open',side_effect=forbid):
    cold=filings.enrich({'target':'TSM','foreignAnnual':True},'fixture')
    assert cold['foreignAnnualEvidence']['status']=='unavailable' and calls==[],(cold,calls)
    c=core.fundamentals({'target':'TSM'},'fixture')
    assert c['identityVerified'] is True and c['partial'] is False and c['profile']['accountingStandard']=='IFRS',c
    assert len(calls)==3,calls
    base=list(calls)
    r=filings.enrich({'target':'TSM','foreignAnnual':True},'fixture')
    assert r['foreignAnnualEvidence']['status']=='verified-review-only',r
    assert len(calls)==len(base)+2,calls
    assert r['foreignAnnualEvidence']['annual']['currency']=='TWD'
    assert r['foreignAnnualEvidence']['annual']['annual'][0]['fields']['revenue']['value']==3809054300000
    again=filings.enrich({'target':'TSM','foreignAnnual':True},'fixture')
    assert again==r and len(calls)==len(base)+2,calls
    assert core.fundamentals({'target':'TSM'},'fixture')==c and len(calls)==len(base)+2
    # Invalid combination, wrong type or cache invalidation never burns an archive request.
    for data in ({'target':'TSM','foreignAnnual':True,'q4End':'2025-12-31'},{'target':'TSM','foreignAnnual':'true'}):
        try:filings.enrich(data,'fixture');raise AssertionError('invalid accepted')
        except ValueError:pass
    rel.invalidate(('sec-fundamentals-v5',1046179,'TSM'))
    missing=filings.enrich({'target':'TSM','foreignAnnual':True},'fixture')
    assert missing['foreignAnnualEvidence']['status']=='unavailable' and len(calls)==len(base)+2
    print(json.dumps({'core':{'identityVerified':c['identityVerified'],'partial':c['partial'],'accountingStandard':c['profile']['accountingStandard']},'coreRequests':base,'addedArchiveRequests':calls[len(base):],'coldAddedRequests':0,'warmRepeatAddedRequests':0}))
"""

class ActualArchivedForeign(unittest.TestCase):
    def test_both_archived_services(self):
        if not BASE.exists() or not SUPP.exists() or not ARCH.exists():self.skipTest('Actual public captures or archived backend absent')
        for service in ('dpCapitalV1Api','dpCapitalVaultPilot'):
            with self.subTest(service=service),tempfile.TemporaryDirectory() as td:
                dst=Path(td)
                for f in ('main.py','edgar.py','market.py'):shutil.copy(ARCH/service/f,dst/f)
                (dst/'history-calendar.json').write_text('{}')
                market=(dst/'market.py').read_bytes()
                for name in ('install_sec_fundamentals.py','install_sec_filing_details.py','install_sec_reliability.py'):
                    r=subprocess.run([sys.executable,'-B',str(HERE/name),td],cwd=td,capture_output=True,text=True)
                    self.assertEqual(r.returncode,0,r.stderr)
                self.assertEqual(market,(dst/'market.py').read_bytes())
                result=subprocess.run([sys.executable,'-B','-c',SCRIPT,str(BASE),str(SUPP)],cwd=td,capture_output=True,text=True)
                self.assertEqual(result.returncode,0,result.stderr)
                print(service,result.stdout.strip())
