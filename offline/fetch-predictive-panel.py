"""Read-only, bounded IEX development history fetch for offline quantitative replay.
Uses existing evaluator credentials in memory only. Never prints credentials.
No cloud deployment, database or secret mutations.
"""
import datetime as dt
import json
import os
import subprocess
import sys
import urllib.parse
import urllib.request

PROJECT="tracker-807d7"
REGION="us-central1"
SYMBOLS="NVDA,TSLA,PLTR,SPY,QQQ,AAPL,MSFT,AMD,AMZN,GOOGL,META,AVGO,ORCL,CRM,ADBE,INTC,QCOM,TXN,AMAT,MU,JPM,BAC,WFC,GS,MS,V,MA,UNH,JNJ,LLY,MRK,PFE,XOM,CVX,COP,COST,WMT,HD,LOW,TGT,DIS,NFLX,KO,PEP,MCD,CAT,DE,GE,UPS,BA"
def gcloud(*args):
    return subprocess.check_output(["gcloud", *args, "--project="+PROJECT], text=True, stderr=subprocess.DEVNULL).strip()

def credentials():
    names=("ALPACA_KEY_ID","ALPACA_SECRET_KEY")
    if all(os.environ.get(n) for n in names):
        return tuple(os.environ[n] for n in names)
    job=json.loads(gcloud("run","jobs","describe","dp-level-evaluator","--region="+REGION,"--format=json"))
    env=job["spec"]["template"]["spec"]["template"]["spec"]["containers"][0]["env"]
    entries={x["name"]:x for x in env}
    def resolve(name):
        if os.environ.get(name):return os.environ[name]
        e=entries[name]
        if e.get("value"):return e["value"]
        ref=e["valueFrom"]["secretKeyRef"]
        secret=ref["name"]
        if "/" in secret:raise ValueError("Nonlocal secret reference")
        return gcloud("secrets","versions","access",str(ref["key"]),"--secret="+secret)
    return tuple(resolve(n) for n in names)

def run():
    if len(sys.argv)!=2:raise ValueError("Output file required")
    key,secret=credentials()
    if not key or not secret:raise ValueError("Missing evaluator credentials")
    end=dt.date(2026,12,10)
    start=dt.date(2023,1,3)
    query={"symbols":SYMBOLS,"start":start.isoformat()+"T00:00:00Z","end":end.isoformat()+"T23:59:59Z","timeframe":"1Day","feed":"iex","adjustment":"split","limit":10000}
    rows={s:[] for s in SYMBOLS.split(",")}
    tokens=set()
    for _ in range(30):
        req=urllib.request.Request("https://data.alpaca.markets/v2/stocks/bars?"+urllib.parse.urlencode(query),headers={"APCA-API-KEY-ID":key,"APCA-API-SECRET-KEY":secret})
        with urllib.request.urlopen(req,timeout=45) as res:page=json.load(res)
        for s,items in (page.get("bars") or {}).items():
            if s not in rows:raise ValueError("Unexpected symbol")
            rows[s].extend({"date":b["t"][:10],"open":b["o"],"high":b["h"],"low":b["l"],"close":b["c"],"volume":b["v"]} for b in items)
        token=page.get("next_page_token")
        if not token:break
        if token in tokens:raise ValueError("Repeated page")
        tokens.add(token);query["page_token"]=token
    else:raise ValueError("Page cap exceeded")
    for s,v in rows.items():
        v.sort(key=lambda b:b["date"])
        if len(v)<300 or len({b["date"] for b in v})!=len(v):raise ValueError("Insufficient or duplicate bars: "+s)
    fd=os.open(sys.argv[1],os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600)
    with os.fdopen(fd,"w") as f:json.dump([{"ticker":s,"bars":v} for s,v in rows.items()],f)
    print("IEX split-adjusted bars:",", ".join(f"{s} {len(v)}" for s,v in rows.items()))

if __name__=="__main__":
    try:run()
    except Exception as e:
        print("Read-only fetch failed:",type(e).__name__,getattr(e,"code",""),file=sys.stderr)
        sys.exit(1)
