import datetime as dt,json,pathlib,time,unittest,zipfile,os
from urllib.parse import urlsplit
from foreign_discovery import (annual_target,annual_instance_path,discover_annual,discover_selected_sixk,sixk_target,sixk_exhibit,cached_foreign_annual)
from sec_reliability import SingleFlight

ASOF=dt.date(2026,12,23)
def profile():
    return {'cik':'123','tickers':['ABC'],'name':'EXAMPLE CORPORATION',
            'filings':{'recent':{'form':['20-F','6-K'],'accessionNumber':['0000000123-26-000001','0000000123-26-000002'],'filingDate':['2026-04-10','2026-10-10'],'reportDate':['2025-12-31','2026-09-30'],'primaryDocument':['a.htm','q.htm']}}}
def idx(base,names):
    return json.dumps({'directory':{'name':base.rstrip('/'),'item':[{'name':x} for x in names]}}).encode()

class Discovery(unittest.TestCase):
    def test_annual_directory_proof(self):
        t=annual_target(profile(),123,'ABC',ASOF)
        self.assertEqual(annual_instance_path(idx(t['base'],['a.htm','a_htm.xml']),t),t['base']+'a_htm.xml')
        for names in (['a.htm'],['a.htm','a_htm.xml','a_htm.xml'],['a.htm','../a_htm.xml'],['a_htm.xml']):
            self.assertIsNone(annual_instance_path(idx(t['base'],names),t))
        self.assertIsNone(annual_instance_path(idx('/Archives/edgar/data/999/000000012326000001/',['a.htm','a_htm.xml']),t))
    def test_annual_missing_and_transport_no_retry(self):
        calls=[]
        def absent(p):calls.append(p);return idx(p.rsplit('/',1)[0],['a.htm'])
        r=discover_annual(profile(),123,'ABC',absent,ASOF)
        self.assertEqual(len(calls),1);self.assertFalse(r['partial']);self.assertIsNone(r['annual'])
        calls=[]
        def deny(p):calls.append(p);raise RuntimeError('gate deny')
        r=discover_annual(profile(),123,'ABC',deny,ASOF)
        self.assertEqual(len(calls),1);self.assertTrue(r['partial'])
    def test_identity_and_domestic_no_requests(self):
        p=profile();t=annual_target(p,123,'WRONG',ASOF);self.assertIsNone(t)
        r=p['filings']['recent']
        for k,v in zip(r,['10-Q','0000000123-26-000003','2026-11-10','2026-09-30','d.htm']):r[k].append(v)
        self.assertIsNone(annual_target(p,123,'ABC',ASOF))
    def test_explicit_sixk_only_and_ambiguous_exhibit(self):
        p=profile();a='0000000123-26-000002'
        t=sixk_target(p,123,'ABC',ASOF,accession=a,report_end='2026-09-30')
        self.assertIsNotNone(t);self.assertIsNone(sixk_target(p,123,'ABC',ASOF,accession=a,report_end='2026-06-30'))
        def html(desc,link='earnings.htm',second=''):
            return f'<html><body>6-K 1 q.htm 6-K Document FORM 6-K EXAMPLE CORPORATION (Translation of Registrant’s Name Into English)<table><tr><td>99.1</td><td><a href="{link}">{desc}</a></td></tr>{second}</table></body></html>'.encode()
        self.assertEqual(sixk_exhibit(html('Earnings release'),t,p,123)['kind'],'release')
        self.assertIsNone(sixk_exhibit(html('Exhibit 99.1'),t,p,123))
        self.assertIsNone(sixk_exhibit(html('Earnings release','https://example.com/earnings.htm'),t,p,123))
        self.assertIsNone(sixk_exhibit(html('Earnings release',second='<tr><td>99.1</td><td><a href="other.htm">Consolidated financial statements</a></td></tr>'),t,p,123))
        calls=[]
        def fetch(path):calls.append(path);return html('Exhibit 99.1') if path.endswith('q.htm') else b'raw'
        out=discover_selected_sixk(p,123,'ABC',fetch,ASOF,accession=a,report_end='2026-09-30')
        self.assertEqual(len(calls),1);self.assertIsNone(out['raw'])

class CacheGate(unittest.TestCase):
    def test_peek_never_loads_and_isolation(self):
        c=SingleFlight();k=('x',)
        self.assertIsNone(c.peek(k))
        c.get(k,100,lambda:{'a':[1]})
        v=c.peek(k);v['a'].append(2);self.assertEqual(c.peek(k),{'a':[1]})
        c.invalidate(k);self.assertIsNone(c.peek(k))
        c.get(k,0,lambda:{'a':1});self.assertIsNone(c.peek(k))
    def test_cold_partial_domestic_gate(self):
        c=SingleFlight();calls=[]
        def fetch(p):calls.append(p);raise AssertionError('Unexpected request')
        def invoke():return cached_foreign_annual('ABC',fetch,peek=c.peek,cached=c.get,asof=ASOF)
        self.assertEqual(invoke()['foreignAnnualEvidence']['status'],'unavailable')
        c.get(('sec-directory',),100,lambda:{'ABC':123})
        self.assertEqual(invoke()['foreignAnnualEvidence']['status'],'unavailable')
        for framework,partial in [('US-GAAP',False),('IFRS',True)]:
            k=('sec-fundamentals-v5',123,'ABC');c.invalidate(k)
            c.get(k,100,lambda:{'ticker':'ABC','identityVerified':True,'partial':partial,'profile':{'accountingStandard':framework}})
            self.assertEqual(invoke()['foreignAnnualEvidence']['status'],'unavailable')
        self.assertEqual(calls,[])

ROOT=pathlib.Path(__file__).resolve().parent.parent
B=pathlib.Path(os.environ.get('DP_OWNER_EXPANDED_ARCHIVE',str(ROOT/'DP-Capital-Phase5-Public-SEC.zip')))
Q=pathlib.Path(os.environ.get('DP_OWNER_TSM_ARCHIVE',str(ROOT/'DP-Capital-Phase6-TSM-SEC.zip')))
@unittest.skipUnless(B.exists() and Q.exists(),'actual public captures not included')
class ActualDiscovery(unittest.TestCase):
    def test_actual_annual_two_calls_and_warm_zero(self):
        with zipfile.ZipFile(B) as z:
            m=json.loads(z.read('manifest.json'));p=json.loads(z.read('TSM/submissions.json'))
            items={urlsplit(r['url']).path:z.read(r['file']) for r in m['requests'] if r['file'].startswith('TSM/')}
        c=SingleFlight();c.get(('sec-directory',),100,lambda:{'TSM':1046179})
        # Use the actual normalized core and its exact current filing, not a
        # synthetic eligibility envelope.
        from sec_fundamentals import normalize
        with zipfile.ZipFile(B) as z:core=normalize(json.loads(z.read('TSM/companyfacts.json')),p,'TSM',1046179,asof=ASOF)
        c.get(('sec-fundamentals-v5',1046179,'TSM'),100,lambda:core)
        c.get(('sec-fundamental-submissions-v1',1046179),100,lambda:p)
        calls=[]
        def fetch(path):calls.append(path);return items[path]
        r=cached_foreign_annual('TSM',fetch,peek=c.peek,cached=c.get,asof=ASOF)
        self.assertEqual(r['foreignAnnualEvidence']['status'],'verified-review-only')
        self.assertEqual(len(calls),2)
        r2=cached_foreign_annual('TSM',fetch,peek=c.peek,cached=c.get,asof=ASOF)
        self.assertEqual(r,r2);self.assertEqual(len(calls),2)
        self.assertEqual(r2['foreignAnnualEvidence']['annual']['currency'],'TWD')
    def test_actual_non_earnings_sixk_rejected(self):
        with zipfile.ZipFile(B) as z:p=json.loads(z.read('TSM/submissions.json'))
        with zipfile.ZipFile(Q) as q:raw=q.read('IFRS-reconciliation.htm')
        calls=[]
        def fetch(path):calls.append(path);return raw
        x=discover_selected_sixk(p,1046179,'TSM',fetch,ASOF,accession='0001046179-26-000201',report_end='2025-12-31')
        self.assertEqual(len(calls),1);self.assertIsNone(x['raw']);self.assertFalse(x['partial'])
