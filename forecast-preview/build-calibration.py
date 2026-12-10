"""Build public aggregate quantiles and exchange calendar from the already downloaded research data.
No account data or keys in output; no cloud writes. Only development rows with matured labels before cutoff.
"""
import argparse,json,os,subprocess,sys
from pathlib import Path
import numpy as np
import requests
CUTOFF="2025-10-20"
H=(1,2,5,10,20)
def creds():
    env=os.environ
    names=("ALPACA_KEY_ID","ALPACA_SECRET_KEY")
    if all(env.get(n) for n in names):return [env[n] for n in names]
    job=json.loads(subprocess.check_output(["gcloud","run","jobs","describe","dp-level-evaluator","--project=tracker-807d7","--region=us-central1","--format=json"]))
    def walk(o):
        if isinstance(o,dict):
            yield o
            for v in o.values():yield from walk(v)
        elif isinstance(o,list):
            for v in o:yield from walk(v)
    out=[]
    for n in names:
        found=[x for x in walk(job) if x.get("name")==n and "valueFrom" in x]
        if len(found)!=1:raise ValueError("Missing credential reference: "+n)
        ref=found[0]["valueFrom"]["secretKeyRef"];secret=ref["name"];project="tracker-807d7"
        if secret.startswith("projects/"):
            parts=secret.split("/");project,secret=parts[1],parts[3]
        out.append(subprocess.check_output(["gcloud","secrets","versions","access",str(ref.get("key","latest")),"--secret="+secret,"--project="+project],text=True).strip())
    return out
def main():
    p=argparse.ArgumentParser();p.add_argument("dataset");p.add_argument("output");a=p.parse_args()
    rows=[json.loads(l) for l in Path(a.dataset).read_text().splitlines() if l.strip()]
    rows=[r for r in rows if r["end"]<CUTOFF and r["feed"]=="iex" and r["policy"]=="distance-v1" and r["schema"]==1 and r.get("garchVariance") and r["garchVariance"]>0]
    if not rows:raise ValueError("No eligible rows")
    h={}
    for n in H:
        z=[r for r in rows if r["horizon"]==n]
        y=np.array([r["return"] for r in z]);s=np.sqrt([r["garchVariance"] for r in z])
        if len(y)<1000 or not np.isfinite(y/s).all():raise ValueError("Insufficient calibration")
        h[str(n)]={"q":[float(x) for x in np.quantile(y/s,[.1,.5,.9])],"b":[float(x) for x in np.quantile(y,[.1,.5,.9])],"n":len(z)}
    start,end="2025-01-01","2027-12-31"
    key,secret=creds()
    r=requests.get("https://paper-api.alpaca.markets/v2/calendar",params={"start":start,"end":end},headers={"APCA-API-KEY-ID":key,"APCA-API-SECRET-KEY":secret},timeout=60)
    r.raise_for_status()
    sessions=[{"date":x["date"],"open":x["open"],"close":x["close"]} for x in r.json()]
    if len(sessions)<700 or len({x["date"] for x in sessions})!=len(sessions):raise ValueError("Incomplete calendar")
    # Compact output: explicit non-session weekdays and nonstandard exchange times, no inferred holidays.
    from datetime import date,timedelta
    active={x["date"]:x for x in sessions};d=date.fromisoformat(start);off=[];special=[]
    while d<=date.fromisoformat(end):
        k=d.isoformat()
        if d.weekday()<5 and k not in active:off.append(k)
        if k in active and (active[k]["open"]!="09:30" or active[k]["close"]!="16:00" or d.weekday()>=5):special.append(active[k])
        d+=timedelta(days=1)
    compact={"version":"garch-empirical-preview-v1","feed":"iex","adjustment":"split","cutoff":CUTOFF,"symbols":sorted({r["ticker"] for r in rows}),"calendarStart":start,"calendarEnd":end,"off":off,"special":special,"horizons":h}
    with open(a.output,"x") as f:json.dump(compact,f,separators=(",",":"),allow_nan=False)
    print(json.dumps(compact,separators=(",",":"),allow_nan=False))
if __name__=="__main__":main()
