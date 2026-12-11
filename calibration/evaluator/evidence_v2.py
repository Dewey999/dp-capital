"""Independent close-basis evidence study. Never writes optimizer plans or policy pointers."""
import json
import os
import subprocess
from datetime import date, datetime, timedelta
from hashlib import sha256
from pathlib import Path
from time import monotonic

from continuous import CAL, market, reserve, baseline
from scoring import NY
from store import archive, load, write
from worker import fetch

ROOT="reports/evidence-v2/"
# Existing recovery IAM and recovery.py already cover scores/. Keep immutable
# research receipts under that prefix; only descriptive summaries use reports/.
RECEIPTS="scores/evidence-v2/"
LEVEL_HORIZONS=(1,5,10,20)
STRIKE_HORIZONS=(4,7,14,30)
# Explicit liquid-option development panel; omit existing reserved symbols.
# This is a selected panel, not a representative or independent holdout.
PANEL=tuple(s for s in (
    "SPY","QQQ","IWM","AAPL","MSFT","NVDA","AMD","TSLA","META","AMZN","GOOGL",
    "AVGO","PLTR","COIN","HOOD","NFLX","ORCL","CRM","INTC","MU","JPM","BAC",
    "XOM","CVX","WMT","COST","UNH","DIS","UBER","BA","SHOP","SMCI","SOFI","SPCX"
) if not reserve(s))
MAX_ISSUES=52
REPLAY=Path(__file__).resolve().parents[1]/"collector"/"evidence-replay.cjs"
if not REPLAY.exists():
    REPLAY=Path(__file__).resolve().parent/"research"/"calibration"/"collector"/"evidence-replay.cjs"


def invoke(mode,**data):
    result=subprocess.run(["node",str(REPLAY)],input=json.dumps({"mode":mode,**data},allow_nan=False),
                          text=True,stdout=subprocess.PIPE,check=True,timeout=240)
    return json.loads(result.stdout)


def stamp(day,value):
    return datetime.fromisoformat(day+"T"+value).replace(tzinfo=NY)


def calendar_rows(api,start,end):
    values=fetch(api,CAL,{"start":start,"end":end})
    rows=sorted(values,key=lambda r:r["date"])
    if len({r["date"] for r in rows})!=len(rows):
        raise ValueError("Duplicate exchange sessions")
    for r in rows:
        if stamp(r["date"],r["open"])>=stamp(r["date"],r["close"]):
            raise ValueError("Invalid exchange session")
    return rows


def bar(day,b):
    return {"date":day,"open":b["o"],"high":b["h"],"low":b["l"],"close":b["c"],"volume":b["v"]}


def same_basis(raw,split,days,spot=None):
    if not days or any(d not in raw or d not in split for d in days):
        return False
    ratios=[split[d]["c"]/raw[d]["c"] for d in days]
    return max(ratios)/min(ratios)<=1.002 and (spot is None or abs(spot/raw[days[0]]["c"]-1)<=.002)


def maturity(sessions,asof,index,now_day):
    """Predetermined disjoint windows within each horizon; no backdated issues."""
    i=sessions.index(asof)
    completed={d for d in sessions if d<=now_day}
    level_windows={};strike_windows={}
    for h in LEVEL_HORIZONS:
        stride=7*((h+6)//7)
        if index%stride==0:
            window=sessions[i+1:i+h+1]
            if len(window)==h and all(d in completed for d in window):
                level_windows[str(h)]=window
    for h in STRIKE_HORIZONS:
        # Conservative spacing in market sessions; enough for calendar DTE.
        stride={4:7,7:7,14:14,30:28}[h]
        if index%stride:continue
        expiry=(date.fromisoformat(asof)+timedelta(days=h)).isoformat()
        if expiry>now_day:continue
        window=[d for d in sessions[i+1:] if d<=expiry]
        if window and all(d in completed for d in window):
            strike_windows[str(h)]=window
    return level_windows,strike_windows


def issue_forecasts(api,day,close,rows,panel,policy):
    since=(date.fromisoformat(day)-timedelta(days=1120)).isoformat()
    adjusted=market(api,panel,since,day,"split")
    raw=market(api,panel,day,day,"raw")
    calendar=[{"date":r["date"],"closeMs":int(stamp(r["date"],r["close"]).timestamp()*1000)}
              for r in rows if r["date"]<=day]
    jobs=[]
    for s in panel:
        history=[bar(d,b) for d,b in sorted(adjusted[s].items()) if d<=day][-750:]
        verified=day in raw[s] and day in adjusted[s] and abs(adjusted[s][day]["c"]/raw[s][day]["c"]-1)<=.002
        jobs.append({"ticker":s,"bars":history,"calendar":calendar,"asof":day,
                     "asofMs":int(close.timestamp()*1000),"adjustmentVerified":verified})
    return invoke("forecast",jobs=jobs,policy=policy)


def settle(api,receipt,windows_l,windows_s):
    if not windows_l and not windows_s:return None
    day=receipt["day"];forecasts=receipt["forecasts"]
    symbols=[f["ticker"] for f in forecasts if not f.get("excluded")]
    end=max(d for w in (*windows_l.values(),*windows_s.values()) for d in w)
    if not symbols:return {"levels":[],"strikes":[],"excluded":len(forecasts),"missingWindows":{"level":{h:0 for h in windows_l},"strike":{h:0 for h in windows_s}}}
    raw=market(api,symbols,day,end,"raw")
    split=market(api,symbols,day,end,"split")
    payload=[];missing={"level":{h:0 for h in windows_l},"strike":{h:0 for h in windows_s}}
    for f in forecasts:
        if f.get("excluded"):continue
        s=f["ticker"]
        def rows(windows,kind):
            out={}
            for h,dates in windows.items():
                if same_basis(raw[s],split[s],[day,*dates],f["spot"]):
                    out[h]=[bar(d,raw[s][d]) for d in dates]
                else:
                    missing[kind][h]+=1
                    out[h]=[]
            return out
        payload.append({"forecast":f,"levelRows":rows(windows_l,"level"),"strikeRows":rows(windows_s,"strike")})
    result=invoke("scoreBatch",jobs=payload)
    return {**result,"excluded":len(forecasts)-len(symbols),"missingWindows":missing}


def run_evidence(bucket,backup,api,now,budget=360):
    started=monotonic()
    revision,policy=baseline(bucket)
    replay_contract=invoke("contract")["contract"]
    # Version the Python collection/maturity protocol as well as the exact JS replay.
    contract=sha256(replay_contract.encode()+Path(__file__).read_bytes()).hexdigest()
    root=RECEIPTS+contract+"/"+revision+"/"
    report_root=ROOT+contract+"/"+revision+"/"
    today=now.date().isoformat()
    plan=load(bucket,root+"plan.json")
    start=(date.fromisoformat(plan["start"] if plan else today)-timedelta(days=1125)).isoformat()
    rows=calendar_rows(api,start,(now.date()+timedelta(days=35)).isoformat())
    completed=[r for r in rows if stamp(r["date"],r["close"])<=now]
    if not completed:return
    last=completed[-1];day=last["date"]
    future=[r for r in rows if r["date"]>day]
    if not future:return
    deadline=stamp(future[0]["date"],future[0]["open"])
    if plan is None:
        if now>=deadline:return
        plan=archive(bucket,backup,root+"plan.json",{
            "start":day,"contract":contract,"revision":revision,"policy":policy,"panel":list(PANEL),
            "levelHorizons":list(LEVEL_HORIZONS),"strikeHorizons":list(STRIKE_HORIZONS),
            "releaseEligible":False,"protocol":"prospective-close-proxy-v2"})
    if plan["contract"]!=contract or plan["policy"]!=policy:return
    sessions=[r["date"] for r in rows if r["date"]>=plan["start"]]
    index=sessions.index(day)
    # Issue only on a scheduled day, after its exchange close and before next open.
    # A late/missed issue is never reconstructed retrospectively.
    if index%7==0 and now<deadline and index//7<MAX_ISSUES:
        key=root+"issues/"+day+".json"
        if load(bucket,key) is None:
            f=issue_forecasts(api,day,stamp(day,last["close"]),rows,plan["panel"],policy)
            issued=datetime.now(NY)
            if issued<deadline and f["contract"]==replay_contract:
                archive(bucket,backup,key,{"day":day,"index":index,"issued":issued.isoformat(),
                    "forecasts":f["forecasts"],"contract":contract})
    # Each immutable score covers only the newly matured horizons of a sealed issue.
    # No partial or retrospective forecasts are inserted into existing studies.
    issues=sorted((b.name for b in bucket.list_blobs(prefix=root+"issues/")))
    settled_count=0
    for name in issues:
        if monotonic()-started>budget or settled_count>=2:break
        receipt=load(bucket,name)
        if not receipt or receipt["contract"]!=contract:continue
        l,s=maturity(sessions,receipt["day"],receipt["index"],day)
        for kind,windows in (("level",l),("strike",s)):
            for h in list(windows):
                score_key=root+"scores/"+receipt["day"]+"/"+kind+"-"+h+".json"
                if load(bucket,score_key) is not None:del windows[h]
        if not l and not s:continue
        # Wait until one further completed session before sealing outcomes; allow
        # vendor correction. A missing basis is counted, never imputed.
        if any(max(w)>=day for w in (*l.values(),*s.values())):continue
        scored=settle(api,receipt,l,s)
        for kind,windows,field in (("level",l,"levels"),("strike",s,"strikes")):
            for h in windows:
                score_key=root+"scores/"+receipt["day"]+"/"+kind+"-"+h+".json"
                archive(bucket,backup,score_key,{"day":receipt["day"],"horizon":int(h),"kind":kind,
                    "rows":[r for r in scored[field] if r["horizon"]==int(h)],
                    "excludedAtIssue":scored["excluded"],"missingWindows":scored["missingWindows"][kind][h],
                    "planned":len(receipt["forecasts"])})
        settled_count+=1
    # Bounded version-specific report. It cannot affect promotion or the old UI.
    scored={"levels":[],"strikes":[]};receipts=0;coverage={}
    for blob in bucket.list_blobs(prefix=root+"scores/"):
        if monotonic()-started>budget:return
        record=load(bucket,blob.name)
        if record:
            scored["levels" if record["kind"]=="level" else "strikes"].extend(record["rows"])
            receipts+=1
            key=record["kind"]+"/"+str(record["horizon"])
            cell=coverage.setdefault(key,{"planned":0,"excludedAtIssue":0,"missingWindows":0})
            for k in cell:cell[k]+=record[k]
    report=invoke("summarize",scored=scored)
    write(bucket,report_root+"latest.json",{**report,"contract":contract,"replayContract":replay_contract,"asOf":now.isoformat(),"revision":revision,"panel":plan["panel"],
        "issued":len(issues),"scoreReceipts":receipts,"state":"Collecting" if not receipts else "Descriptive",
        "maxIssues":MAX_ISSUES,"coverage":coverage})
    # Owner-only API reads a current-revision pointer, never raw issue receipts.
    if baseline(bucket)==(revision,policy):
        latest=load(bucket,report_root+"latest.json")
        write(bucket,ROOT+"latest.json",{**latest,"policy":policy})
