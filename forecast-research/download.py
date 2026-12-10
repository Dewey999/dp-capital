"""Read-only historical data acquisition; never prints credentials or writes cloud data."""
import argparse
import json
import os
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo
import requests
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry

def main():
    p=argparse.ArgumentParser()
    p.add_argument("--start",required=True)
    p.add_argument("--end",required=True)
    p.add_argument("--feed",choices=["iex","sip"],default="iex")
    p.add_argument("--symbols",default="SPY,QQQ,TSLA,NVDA,AAPL,MSFT,AMD,AMZN,GOOGL,PLTR")
    p.add_argument("--output",required=True)
    a=p.parse_args()
    start,end=date.fromisoformat(a.start),date.fromisoformat(a.end)
    if start>=end or end>=datetime.now(ZoneInfo("America/New_York")).date():
        raise SystemExit("Only prior completed dates allowed")
    symbols=sorted(set(a.symbols.upper().split(","))|{"SPY","QQQ"})
    if len(symbols)>30: raise SystemExit("At most 30 research symbols")
    with requests.Session() as s:
        s.headers.update({"APCA-API-KEY-ID":os.environ["ALPACA_KEY_ID"],"APCA-API-SECRET-KEY":os.environ["ALPACA_SECRET_KEY"]})
        s.mount("https://",HTTPAdapter(max_retries=Retry(total=3,backoff_factor=1,status_forcelist=(429,500,502,503,504))))
        def get(url,params):
            r=s.get(url,params=params,timeout=60)
            r.raise_for_status()
            return r.json()
        cal=get("https://paper-api.alpaca.markets/v2/calendar",{"start":a.start,"end":a.end})
        sessions=sorted({c["date"] for c in cal})
        valid=set(sessions)
        bars={}
        for ticker in symbols:
            q={"symbols":ticker,"timeframe":"1Day","feed":a.feed,"adjustment":"split","start":a.start,"end":a.end+"T23:59:59Z","limit":10000,"asof":"-"}
            rows={}
            while True:
                page=get("https://data.alpaca.markets/v2/stocks/bars",q)
                for b in page["bars"].get(ticker,[]):
                    day=datetime.fromisoformat(b["t"].replace("Z","+00:00")).astimezone(ZoneInfo("America/New_York")).date().isoformat()
                    if day not in valid: continue
                    rows[day]={"date":day,**{k:b[v] for k,v in zip(("open","high","low","close","volume"),("o","h","l","c","v"))}}
                if not page.get("next_page_token"): break
                q["page_token"]=page["next_page_token"]
            bars[ticker]=[rows[d] for d in sorted(rows)]
            print(ticker,len(rows),flush=True)
    with open(a.output,"x") as f: json.dump({"feed":a.feed,"adjustment":"split","sessions":sessions,"bars":bars},f,allow_nan=False)

if __name__=="__main__": main()
