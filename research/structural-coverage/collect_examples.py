"""Read-only DP Capital structural coverage Phase 5 data collector.
No deploys, writes to cloud, order requests, personal/account records or credential export.
Uses existing Alpaca evaluator credentials in memory only; outputs market OHLCV.
"""
import argparse
import datetime as dt
import gzip
import json
import math
import os
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

PROJECT = "tracker-807d7"
REGION = "us-central1"
EXAMPLES = "COIN SOFI HOOD LULU BMNR".split()
BROAD = ("A AA AAPL ABBV ABT ADBE AEP AMD AMGN AMT AMZN APD AVGO BKNG BLK AXP BAC C CAT CL CMCSA COP COST CRM CSCO CVX DE DHR DIS DLR DOW DTE DUK EA EBAY ECL ED EOG EQIX ETN EXC F FCX FDX GE GILD GIS GM GOOGL GS HD HON IBM INTC JNJ JPM KMB KO LIN LLY LMT LOW MCD MDLZ META MPC MRK MS MSFT NEE NEM NFLX NKE NUE NVDA O ORCL OXY PEG PEP PFE PG PLD PSA PSX QCOM RTX SBUX SCHW SHW SLB SO SPG SPY T TMO TSLA TTWO TXN UNH UNP UPS USB VLO VTR VZ WELL WFC WMT XEL XOM QQQ IWM PLTR SHOP UBER RBLX RIVN ARM SMCI MSTR CRWD APP").split() + EXAMPLES
BROAD = sorted(set(BROAD))
END = "2026-12-14"  # completed session preceding the five screenshots
END_TIME = END + "T23:59:59Z"

def gcloud(*args):
    return subprocess.check_output(["gcloud", *args, "--project="+PROJECT], text=True, stderr=subprocess.DEVNULL, timeout=60).strip()

def credentials():
    names = ("ALPACA_KEY_ID", "ALPACA_SECRET_KEY")
    if all(os.environ.get(n) for n in names):
        return tuple(os.environ[n] for n in names)
    job = json.loads(gcloud("run", "jobs", "describe", "dp-level-evaluator", "--region="+REGION, "--format=json"))
    entries = {x["name"]: x for x in job["spec"]["template"]["spec"]["template"]["spec"]["containers"][0]["env"]}
    def resolve(name):
        if os.environ.get(name):
            return os.environ[name]
        e = entries[name]
        if e.get("value"):
            return e["value"]
        ref = e["valueFrom"]["secretKeyRef"]
        if "/" in ref["name"]:
            raise ValueError("Nonlocal secret reference")
        return gcloud("secrets", "versions", "access", str(ref["key"]), "--secret="+ref["name"])
    return tuple(resolve(n) for n in names)

def fetch_page(query, headers):
    req = urllib.request.Request("https://data.alpaca.markets/v2/stocks/bars?" + urllib.parse.urlencode(query), headers=headers)
    for attempt in range(3):
        try:
            with urllib.request.urlopen(req, timeout=45) as response:
                return json.load(response)
        except urllib.error.HTTPError as exc:
            if exc.code not in (429, 500, 502, 503, 504) or attempt == 2:
                raise
        except (TimeoutError, urllib.error.URLError):
            if attempt == 2:
                raise
        time.sleep(2 ** (attempt + 1))

def normalize(item, start):
    date = dt.date.fromisoformat(item["t"][:10]).isoformat()
    row = {"date":date, **{name:item[key] for name,key in (("open","o"),("high","h"),("low","l"),("close","c"),("volume","v"))}}
    o,h,l,c,v = (row[name] for name in ("open","high","low","close","volume"))
    if not start <= date <= END or not all(isinstance(x,(int,float)) and not isinstance(x,bool) and math.isfinite(x) for x in (o,h,l,c,v)) or min(o,h,l,c) <= 0 or h < max(o,c,l) or l > min(o,c,h) or v < 0:
        raise ValueError("Invalid OHLCV or out-of-range date")
    return row

def collect(symbols, start, feed, adjustment, headers, loader=fetch_page):
    query = {"symbols":",".join(symbols),"start":start+"T00:00:00Z","end":END_TIME,"timeframe":"1Day","feed":feed,"adjustment":adjustment,"limit":10000}
    rows = {s:[] for s in symbols}
    seen = set()
    for _ in range(50):
        page = loader(query, headers)
        for symbol, items in (page.get("bars") or {}).items():
            if symbol not in rows:
                raise ValueError("Unexpected ticker")
            rows[symbol].extend(normalize(item,start) for item in items)
        token = page.get("next_page_token")
        if not token:
            break
        if token in seen:
            raise ValueError("Repeated pagination token")
        seen.add(token)
        query["page_token"] = token
    else:
        raise ValueError("Pagination limit exceeded")
    for symbol, records in rows.items():
        records.sort(key=lambda row:row["date"])
        if len({r["date"] for r in records}) != len(records):
            raise ValueError("Duplicate dates")
    return rows

def test():
    bar = {"t":"2026-12-14T05:00:00Z","o":10,"h":12,"l":9,"c":11,"v":30}
    pages = iter([{"bars":{"COIN":[bar]},"next_page_token":"next"},{"bars":{"SOFI":[bar]}}])
    rows = collect(["COIN","SOFI"],"2023-01-01","iex","split",{},lambda q,h: next(pages))
    assert len(rows["COIN"]) == len(rows["SOFI"]) == 1
    assert rows["COIN"][0] == dict(date="2026-12-14",open=10,high=12,low=9,close=11,volume=30)
    for bad in (dict(bar,h=8),dict(bar,t="2026-12-15T05:00:00Z")):
        try:
            normalize(bad,"2023-01-01")
        except ValueError:
            pass
        else:
            raise AssertionError("Invalid row accepted")
    try:
        collect(["COIN"],"2023-01-01","iex","split",{},lambda q,h:{"bars":{"COIN":[bar]},"next_page_token":"next"})
    except ValueError:
        pass
    else:
        raise AssertionError("Repeated pagination accepted")
    print("Collector mock tests passed")

def run(output):
    key, secret = credentials()
    if not key or not secret:
        raise ValueError("Missing Alpaca service credentials")
    headers = {"APCA-API-KEY-ID":key,"APCA-API-SECRET-KEY":secret}
    records = {}
    errors = {}
    for feed in ("iex","sip"):
        for scope, symbols, start, adjustment in (
            ("broad",BROAD,"2023-01-01","split"),
            ("deep",EXAMPLES,"2016-01-01","split"),
            ("bmnr_raw",["BMNR"],"2023-01-01","raw"),
        ):
            name = feed+"_"+scope
            print(f"Collecting {name}: {len(symbols)} symbols...",flush=True)
            try:
                data = collect(symbols,start,feed,adjustment,headers)
            except (urllib.error.HTTPError,urllib.error.URLError,TimeoutError,ValueError) as error:
                errors[name] = {"type":type(error).__name__,"http_status":getattr(error,"code",None)}
                print(f"  {name} unavailable ({errors[name]})",flush=True)
                continue
            records[name] = {"feed":feed,"adjustment":adjustment,"start":start,"end":END,"bars":data}
            print(f"  {sum(bool(v) for v in data.values())}/{len(symbols)} tickers, {sum(len(v) for v in data.values()):,} bars",flush=True)
            if scope == "deep":
                print("  "+", ".join(f"{s}: {len(v)}" for s,v in data.items()),flush=True)
    if not records:
        raise ValueError("No market data retrieved; output withheld")
    payload = {"format":"dp-coverage-phase5-1","captured_utc":dt.datetime.now(dt.timezone.utc).isoformat(),"as_of_session":END,"records":records,"errors":errors}
    output = Path(output).expanduser()
    fd = os.open(output, os.O_WRONLY|os.O_CREAT|os.O_EXCL, 0o600)
    try:
        with os.fdopen(fd,"wb") as raw, gzip.GzipFile(fileobj=raw,mode="wb",mtime=0) as z:
            z.write(json.dumps(payload,separators=(",",":"),allow_nan=False).encode())
    except BaseException:
        output.unlink(missing_ok=True)
        raise
    print(f"Saved market-only data: {output} ({output.stat().st_size:,} bytes)")

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output",nargs="?")
    parser.add_argument("--test",action="store_true")
    args = parser.parse_args()
    try:
        if args.test:
            test()
        elif args.output:
            run(args.output)
        else:
            parser.error("Provide an output path or --test")
    except Exception as error:
        # Never print exception text, requests, credentials or cloud configuration.
        print("Collector failed:",type(error).__name__,getattr(error,"code",""),file=sys.stderr)
        sys.exit(1)
