"""Read-only owner-side validation. Requires only the existing SEC contact.
No cloud deployment, account authentication, brokerage or API credentials.
Uses a fresh local directory and reports compact facts, not raw issuer documents.
"""
import argparse
import datetime as dt
import hashlib
import importlib.util
import json
import math
import os
from pathlib import Path
import re
import sys
import time
import types
import urllib.request

from sec_fundamentals import normalize
from sec_filing_details import extract_details

SYMBOLS = {"NVDA":1045810,"SPCX":1181412,"TSLA":1318605,"GOOGL":1652044,"SOFI":1818874}
FIELDS=("revenue","netIncome","dilutedEps","fcf")
TTM=("revenue","netIncome","fcf","grossMargin","operatingMargin","netMargin","fcfMargin")
HEALTH=("cash","debt","netCash","currentRatio","debtEquity")
def num(v): return type(v) in (int,float) and math.isfinite(v)

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs): return None

class SEC:
    def __init__(self,contact):
        if not re.fullmatch(r"[!-~]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}",contact):
            raise SystemExit("Existing DP_CAPITAL_SEC_CONTACT is not configured. No requests made.")
        self._contact=contact
        self._opener=urllib.request.build_opener(NoRedirect())
        self._next=0
        self.records=[]
        self.cache={}
    def get(self,host,path):
        if host=="data.sec.gov":
            assert re.fullmatch(r"/(?:api/xbrl/companyfacts|submissions)/CIK\d{10}\.json",path)
        elif host=="www.sec.gov":
            assert re.fullmatch(r"/Archives/edgar/data/\d+/\d{18}/[A-Za-z0-9_.-]+",path)
        else: raise ValueError("Unexpected source.")
        key=(host,path)
        if key in self.cache: return self.cache[key]
        time.sleep(max(0,self._next-time.monotonic()))
        self._next=time.monotonic()+0.6
        t=time.perf_counter()
        url="https://"+host+path
        req=urllib.request.Request(url,headers={"User-Agent":"DP Capital "+self._contact,"Accept":"*/*"})
        record={"url":url}
        try:
            with self._opener.open(req,timeout=12) as response:
                raw=response.read(25_000_001)
                if len(raw)>25_000_000:raise RuntimeError("Response size limit")
            record.update(bytes=len(raw),sha256=hashlib.sha256(raw).hexdigest(),status="ok")
            self.cache[key]=raw
            return raw
        except (OSError, ValueError, RuntimeError) as exc:
            record["status"]="failed"
            record["error"]=type(exc).__name__
            if getattr(exc,"code",None):record["http_status"]=exc.code
            if getattr(exc,"code",None) in (403,429):
                # No retries, no proxy substitution or workaround after denial.
                raise SystemExit("SEC HTTP "+str(exc.code)+": stop; no additional SEC requests.") from None
            raise RuntimeError("SEC request unavailable") from None
        finally:
            record["elapsed_ms"]=round((time.perf_counter()-t)*1000,2)
            self.records.append(record)

def legacy_module(path):
    # Inspect the approved archived/serving edgar.py separately before invoking
    # this helper. Its existing market dependency is replaced by a stub only.
    market=types.ModuleType("market");market.TICKER=re.compile(r'^[A-Z.]+$')
    market.cached=lambda k,t,f,**kwargs:f()
    market.get_json=lambda *a,**kw:(_ for _ in ()).throw(RuntimeError("Unexpected legacy network"))
    market.number=num
    sys.modules["market"]=market
    spec=importlib.util.spec_from_file_location("legacy_edgar_validation",path)
    mod=importlib.util.module_from_spec(spec);spec.loader.exec_module(mod)
    return mod

def counts(old,new):
    a=old.get("quarterly",{});q=new.get("quarterly",[]);annual=new.get("annual",[])
    return {
      "quarterly":{k:[sum(num(r.get("value")) for r in a.get(k,[])),sum(num(r.get(k)) for r in q)] for k in FIELDS},
      "annual":{k:[0,sum(num(r.get(k)) for r in annual)] for k in FIELDS},
      "ttm":{k:[0,int(num(new.get("ttm",{}).get(k)))] for k in TTM},
      "health":{k:[int(k=="cash" and num(old.get("metrics",{}).get("cash",{}).get("value"))),int(num(new.get("health",{}).get(k)))] for k in HEALTH},
    }

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--legacy-edgar",required=True,type=Path,help="Read-only, owner-reviewed legacy edgar.py source")
    parser.add_argument("--output",required=True,type=Path,help="New report file; will not overwrite")
    args=parser.parse_args()
    if args.output.exists():raise SystemExit("Output already exists.")
    sec=SEC(os.environ.get("DP_CAPITAL_SEC_CONTACT","").strip())
    old=legacy_module(args.legacy_edgar)
    report={"asOf":dt.datetime.now(dt.timezone.utc).date().isoformat(),"symbols":{},"requests":sec.records,
      "limitations":["Public SEC data only: live signed-in dashboard, Finnhub and Alpaca not exercised.","Coverage means nonmissing values, not proof of accuracy. Review official source disclosures separately.","Old baseline fields reflect archived Earnings adapter, not all header data. No quote, P/E, estimates or actual reactions tested."]}
    try:
        for ticker,cik in SYMBOLS.items():
            sec.cache.clear()
            marker=f"CIK{cik:010d}.json"
            row={}
            report["symbols"][ticker]=row
            core_t=time.perf_counter()
            try:
                raw=json.loads(sec.get("data.sec.gov","/api/xbrl/companyfacts/"+marker))
                profile=json.loads(sec.get("data.sec.gov","/submissions/"+marker))
                old._request=lambda host,path:json.loads(sec.get(host.removeprefix("https://"),path))
                t=time.perf_counter();before=old._summary(cik);row["legacy_parse_ms"]=round((time.perf_counter()-t)*1000,2)
                t=time.perf_counter();after=normalize(raw,profile,ticker,cik);row["phase2_parse_ms"]=round((time.perf_counter()-t)*1000,2)
                if after.get("partial"):raise RuntimeError("Core source incomplete")
                row["core_elapsed_ms"]=round((time.perf_counter()-core_t)*1000,2)
                row["field_counts_before_after"]=counts(before,after)
                row["latest_quarter"]=after["quarterly"][0] if after["quarterly"] else None
                row["ttm"]=after["ttm"];row["health"]=after["health"]
                t=time.perf_counter()
                filing=extract_details(profile,ticker,cik,lambda path:sec.get("www.sec.gov",path))
                row["filing_elapsed_ms"]=round((time.perf_counter()-t)*1000,2)
                row["filing"]=filing
            except (ValueError,RuntimeError,KeyError,TypeError) as exc:
                row["error"]=type(exc).__name__
                # A transient unavailable response is not a zero-coverage observation.
                continue
    finally:
        with args.output.open("x",encoding="utf-8") as out:
            json.dump(report,out,indent=2,allow_nan=False)
        print("Public SEC-only validation report saved; no production changes.")
if __name__=="__main__":
    main()
