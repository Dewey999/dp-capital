import json
import os
import shutil
import subprocess
import sys
import tempfile
import threading
import time
import unittest
import urllib.error
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from unittest.mock import patch

import sec_reliability as s
from install_sec_reliability import install

class Cache(unittest.TestCase):
    def run_burst(self,load,*,cache_if=None,cache=True):
        c=s.SingleFlight(max_flights=3)
        calls=[]
        gate=threading.Barrier(12)
        def request(i):
            gate.wait(2)
            def leader():
                calls.append(i)
                time.sleep(.12)
                return load()
            try:return c.get("key",30,leader,cache_if=cache_if,cache=cache)
            except RuntimeError as e:return str(e)
        with ThreadPoolExecutor(max_workers=12) as pool: results=list(pool.map(request,range(12)))
        return c,calls,results
    def test_success_single_flight_and_mutation_isolation(self):
        c,calls,rows=self.run_burst(lambda:{"values":[1,2]})
        self.assertEqual(len(calls),1)
        self.assertEqual(rows,[{"values":[1,2]}]*12)
        rows[0]["values"].append(3)
        self.assertEqual(rows[1]["values"],[1,2])
        self.assertEqual(c.get("key",30,lambda:self.fail("cache missed")),{"values":[1,2]})
    def test_partial_followers_no_retries(self):
        c,calls,rows=self.run_burst(lambda:{"partial":True},cache_if=lambda v:not v["partial"])
        self.assertEqual(len(calls),1)
        self.assertEqual(rows,[{"partial":True}]*12)
        self.assertEqual(c.stats()["entries"],0)
        self.assertEqual(c.get("key",30,lambda:{"partial":False}),{"partial":False})
    def test_failure_followers_no_retries(self):
        def fail():raise s.SECUnavailable("temporary upstream failure")
        c,calls,rows=self.run_burst(fail)
        self.assertEqual(len(calls),1)
        self.assertEqual(len(rows),12)
        self.assertTrue(all(isinstance(r,str) for r in rows))
        self.assertEqual(c.stats()["inflight"],0)
        self.assertEqual(c.stats()["entries"],0)
    def test_raw_coalesces_and_does_not_persist(self):
        c,calls,rows=self.run_burst(lambda:{"facts":{"big":[1,2]}},cache=False)
        self.assertEqual(len(calls),1)
        self.assertEqual(c.stats()["bytes"],0)
        self.assertEqual(c.stats()["entries"],0)
        self.assertEqual(c.get("key",0,lambda:{"facts":{}},cache=False),{"facts":{}})
    def test_byte_entry_expiry_lru_bounds(self):
        c=s.SingleFlight(max_entries=2,max_bytes=50,max_item=40)
        for k in range(10):c.get(k,10,lambda:{"data":"a"*8})
        self.assertEqual(c.stats()["entries"],2)
        self.assertLessEqual(c.stats()["bytes"],50)
        c.get('too-big',10,lambda:{'data':'x'*100})
        self.assertEqual(c.stats()["entries"],2)
        c.get('expires',.01,lambda:{'x':1})
        time.sleep(.02)
        self.assertEqual(c.get('expires',1,lambda:{'x':2}),{'x':2})
    def test_bounded_wait_no_takeover(self):
        c=s.SingleFlight(wait=.04,max_flights=1)
        started=threading.Event();release=threading.Event()
        def load():started.set();release.wait(2);return {"ok":True}
        with ThreadPoolExecutor(max_workers=1) as pool:
            owner=pool.submit(c.get,"A",30,load)
            self.assertTrue(started.wait(1))
            with self.assertRaises(s.SECBusy):c.get("B",30,lambda:self.fail("unexpected B"))
            with self.assertRaises(s.SECBusy):c.get("A",30,lambda:self.fail("follower retried"))
            release.set();self.assertEqual(owner.result(timeout=2),{"ok":True})

class Governor(unittest.TestCase):
    def test_serial_completion_spacing(self):
        g=s.LocalGovernor(interval=.02,max_wait=2)
        clocks=[];active=0
        def operation():
            nonlocal active
            start=time.monotonic();active+=1
            self.assertEqual(active,1)
            time.sleep(.01)
            active-=1;clocks.append((start,time.monotonic()))
        with ThreadPoolExecutor(max_workers=6) as pool:list(pool.map(lambda _:g.run(operation),range(6)))
        self.assertEqual(len(clocks),6)
        self.assertTrue(all(n[0]-o[1]>=.018 for o,n in zip(clocks,clocks[1:])))
    def test_403_429_pause_both_sources(self):
        for code in (403,429):
            g=s.LocalGovernor(interval=.001,max_wait=.1)
            def deny():raise urllib.error.HTTPError("https://data.sec.gov/",code,"denied",{"Retry-After":"1200"},None)
            with self.assertRaises(s.SECUnavailable):g.run(deny)
            self.assertGreater(g._pause-time.monotonic(),1199)
            with self.assertRaises(s.SECUnavailable):g.run(lambda:self.fail("attempt after denial"))
        self.assertEqual(s._retry_after("wrong"),600)
        self.assertEqual(s._retry_after("1"),600)
    def test_busy_no_fallthrough(self):
        g=s.LocalGovernor(interval=.01,max_wait=.04);started=threading.Event();release=threading.Event()
        def op():started.set();release.wait(2)
        with ThreadPoolExecutor(max_workers=1) as pool:
            f=pool.submit(g.run,op);self.assertTrue(started.wait(1))
            with self.assertRaises(s.SECBusy):g.run(lambda:self.fail("sent while busy"))
            release.set();f.result(timeout=2)
    def test_no_redirect_invalid_hosts_and_contact(self):
        for host,path in (("https://bad.invalid","/files/company_tickers.json"),
          ("https://www.sec.gov","/Archives/edgar/data/1/123456789012345678/.."),
          ("https://data.sec.gov","/submissions/CIK0000000001.json?x=1")):
            with self.assertRaises(ValueError):s._url(host,path)
        with patch.dict(os.environ,{"DP_CAPITAL_SEC_CONTACT":""}):
            with patch.object(s._OPENER,"open",side_effect=AssertionError("must not connect")):
                with self.assertRaises(s.SECUnavailable):s.request_json("https://www.sec.gov","/files/company_tickers.json")
        handler=s._NoRedirect()
        self.assertIsNone(handler.redirect_request(None,None,302,"redirect",{},'https://other.invalid/'))

class Installation(unittest.TestCase):
    def test_both_archived_market_signatures_actual_import(self):
        base=Path(__file__).resolve().parent.parent
        archives=Path(os.environ.get("DP_ARCHIVED_BACKEND_ROOT",base/"grok-backend"/"authoritative"))
        if not archives.exists():self.skipTest("Owner-reviewed archived backend unavailable")
        candidate=Path(os.environ.get("DP_FUNDAMENTAL_REVIEW",base/"fundamental-review"/"integrations"/"fundamental")).resolve()
        filing_candidate=Path(os.environ.get("DP_FILING_REVIEW",candidate)).resolve()
        for name in ("dpCapitalV1Api","dpCapitalVaultPilot"):
            with self.subTest(name=name),tempfile.TemporaryDirectory() as td:
                p=Path(td)
                for file in ("main.py","edgar.py","market.py"):
                    shutil.copy(archives/name/file,p/file)
                # Empty synthetic market calendar permits harmless module import;
                # no real calendar or sealed holdout is read, copied or invoked.
                (p/"history-calendar.json").write_text("{}")
                # Only SEC candidate files; do not copy research or holdout artifacts.
                subprocess.run([sys.executable,"-B",str(candidate/"install_sec_fundamentals.py"),td],cwd=td,check=True)
                subprocess.run([sys.executable,"-B",str(filing_candidate/"install_sec_filing_details.py"),td],cwd=td,check=True)
                market_before=(p/"market.py").read_bytes()
                install(p)
                self.assertEqual(market_before,(p/"market.py").read_bytes())
                script="""import datetime as dt, edgar, sec_fundamentals as core, sec_filing_details as filings
calls={}
def fake(host,path):
    calls[path]=calls.get(path,0)+1
    if path.endswith('/company_tickers.json'):return {'0':{'ticker':'NVDA','cik_str':1045810}}
    if 'companyfacts' in path:return {'cik':1045810,'entityName':'Mock NVIDIA','facts':{'us-gaap':{}}}
    if 'submissions' in path:return {'cik':'0001045810','sicDescription':'Semiconductor','filings':{'recent':{}}}
    raise AssertionError(path)
edgar._request=fake
old1=edgar.financials({'target':'NVDA'},'u')
old2=edgar.financials({'target':'NVDA'},'u')
assert old1==old2,old1
new1=core.fundamentals({'target':'NVDA'},'u')
new2=core.fundamentals({'target':'NVDA'},'u')
assert new1==new2 and not new1.get('partial'),new1
details=filings.enrich({'target':'NVDA'},'u')
assert details['ticker']=='NVDA',details
assert calls['/submissions/CIK0001045810.json']==1,calls
assert calls['/files/company_tickers.json']==1,calls
assert calls['/api/xbrl/companyfacts/CIK0001045810.json']==2,calls
print('archive-adapter transport mock counts:',calls)
"""
                result=subprocess.run([sys.executable,"-B","-c",script],cwd=td,capture_output=True,text=True)
                self.assertEqual(result.returncode,0,result.stderr)
                print(name,result.stdout.strip())

if __name__=="__main__":unittest.main()
