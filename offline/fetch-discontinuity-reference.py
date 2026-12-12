"""Fetch a second market feed only for securities with flagged discontinuities.
SIP and IEX are distinct market feeds from the same provider, not independent vendors.
Existing Alpaca credentials, read-only; no subscription upgrades or recurring requests.
"""
import hashlib
import importlib.util
import json
import math
import os
import sys
import urllib.parse
import urllib.request
import urllib.error
from pathlib import Path

def load_helper():
    spec=importlib.util.spec_from_file_location("fetch_panel",Path(__file__).with_name("fetch-predictive-panel.py"))
    m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
    return m

def flagged(a,b):
    return any(abs(math.log(b[k]/a["close"]))>=math.log(1.2)-1e-12 for k in ("open","close"))

def run(source,destination):
    raw=Path(source).read_bytes()
    panel=json.loads(raw)
    needs={p["ticker"] for p in panel if any(flagged(a,b) for a,b in zip(p["bars"],p["bars"][1:]))}
    rows={s:[] for s in sorted(needs)}
    status="available"
    if needs:
        helper=load_helper()
        key,secret=helper.credentials()
        dates=[b["date"] for p in panel for b in p["bars"]]
        query={"symbols":",".join(sorted(needs)),"start":min(dates)+"T00:00:00Z","end":max(dates)+"T23:59:59Z",
               "timeframe":"1Day","feed":"sip","adjustment":"split","limit":10000}
        tokens=set()
        try:
            for _ in range(20):
                req=urllib.request.Request("https://data.alpaca.markets/v2/stocks/bars?"+urllib.parse.urlencode(query),
                    headers={"APCA-API-KEY-ID":key,"APCA-API-SECRET-KEY":secret})
                with urllib.request.urlopen(req,timeout=45) as res: page=json.load(res)
                for s,items in (page.get("bars") or {}).items():
                    if s not in rows:raise ValueError("Unexpected symbol")
                    rows[s].extend({"date":b["t"][:10],"open":b["o"],"high":b["h"],"low":b["l"],"close":b["c"]} for b in items)
                token=page.get("next_page_token")
                if not token:break
                if token in tokens:raise ValueError("Repeated page")
                tokens.add(token);query["page_token"]=token
            else:raise ValueError("Page cap exceeded")
        except urllib.error.HTTPError as e:
            if e.code not in (401,403):raise
            status="feed_access_denied"
            rows={s:[] for s in rows}
    for s,v in rows.items():
        v.sort(key=lambda b:b["date"])
        if len({b["date"] for b in v})!=len(v):raise ValueError("Duplicate reference bars")
    payload={"schema":1,"source":"Alpaca","feed":"sip","adjustment":"split","status":status,
             "primarySHA256":hashlib.sha256(raw).hexdigest(),"reference":rows}
    fd=os.open(destination,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600)
    with os.fdopen(fd,"w") as f:json.dump(payload,f)
    print("Reference status:",status,"symbols:",len(rows),"bars:",sum(map(len,rows.values())))

if __name__=="__main__":
    if len(sys.argv)!=3:raise SystemExit("Usage: source.json new-reference.json")
    try:run(*sys.argv[1:])
    except Exception as e:
        print("Reference fetch failed:",type(e).__name__,getattr(e,"code",""),file=sys.stderr)
        sys.exit(1)
