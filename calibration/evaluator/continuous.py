"""Runs once in the existing scheduled job. Only the owner API can move the active pointer."""
import json
import os
import re
import subprocess
from datetime import date, datetime, timedelta
from hashlib import sha256

from scoring import NY
from store import archive, generation, load, once, write
from validation import HORIZON, TRIAL, digest, evaluate, scored, select, paired
from performance_learning import ROOT as LEARNING_ROOT, advisory, focus_from_index
from worker import fetch
from trial_budget import next_trial_slot, PROTOCOL as ALPHA_PROTOCOL

CAL="https://paper-api.alpaca.markets/v2/calendar"
ASSETS="https://paper-api.alpaca.markets/v2/assets"
BARS="https://data.alpaca.markets/v2/stocks/bars"
SYMBOL=re.compile(r"[A-Z][A-Z0-9.-]{0,14}")
REPLAY=os.path.join(os.path.dirname(__file__),"replay.cjs")


def replay(data):
    r=subprocess.run(["node",REPLAY],input=json.dumps(data),text=True,stdout=subprocess.PIPE,check=True,timeout=600)
    return json.loads(r.stdout)


def baseline(bucket):
    state=load(bucket,"engine/state.json")
    if state:return state["revision"],state["policy"]
    if load(bucket,"config/continuous-initialized.json"):raise RuntimeError("Active policy requires recovery")
    legacy=load(bucket,"releases/confirmed-retest-v1.json")
    if legacy and legacy.get("policy")!="confirmed-retest-v1":raise ValueError("Unknown legacy policy")
    name="confirmed-retest-v1" if legacy else "distance-v1"
    return "legacy-"+name,name


def reserve(symbol):
    return int(sha256(symbol.encode()).hexdigest()[:8],16)%5==0


def universe(api,stamp,observed=(),performance=()):
    assets=fetch(api,ASSETS,{"status":"active","asset_class":"us_equity"})
    pool={a["symbol"] for a in assets if a.get("tradable") and SYMBOL.fullmatch(a.get("symbol",""))
          and a.get("exchange") in ("NYSE","NASDAQ","ARCA","AMEX","BATS")}
    ordered=sorted(pool,key=lambda s:digest([stamp,s]))
    requested=set(observed)
    guided=list(dict.fromkeys(s for s in performance if s in pool and not reserve(s)))[:6]
    if len(guided)<3:guided=[]
    supplement=(guided+[s for s in ordered if not reserve(s) and s in requested and s not in guided])[:12]
    dev=(supplement+[s for s in ordered if not reserve(s) and s not in supplement])[:48]
    hold=[s for s in ordered if reserve(s)][:64]
    if len(dev)<30 or len(hold)<30:raise RuntimeError("Insufficient point-in-time asset coverage")
    return {"asof":stamp,"development":dev,"reserved":hold}


def read_performance_focus(bucket, base, day, allowed=None):
    try:
        return focus_from_index(load(bucket,"reports/performance-v1/index.json"),base,day,reserve,allowed)
    except Exception as error:
        print("Performance learning input deferred:",type(error).__name__,flush=True)
        return []


def market(api,symbols,start,end,adjustment):
    """Chunked pagination; provider errors propagate, empty or suspended symbols stay in the denominator."""
    out={s:{} for s in symbols}
    for i in range(0,len(symbols),12):
        params={"symbols":",".join(symbols[i:i+12]),"feed":"iex","adjustment":adjustment,"timeframe":"1Day",
                "start":start,"end":end+"T23:59:59Z","limit":10000,"asof":"-","sort":"asc"}
        tokens=set()
        while True:
            page=fetch(api,BARS,params)
            for s,rows in (page.get("bars") or {}).items():
                if s not in out:raise ValueError("Unexpected symbol")
                for b in rows:
                    day=datetime.fromisoformat(b["t"].replace("Z","+00:00")).astimezone(NY).date().isoformat()
                    if day in out[s]:raise ValueError("Duplicate session")
                    if not (0<b["l"]<=min(b["o"],b["c"])<=max(b["o"],b["c"])<=b["h"] and b["v"]>=0):
                        raise ValueError("Malformed price")
                    out[s][day]={**b,"day":day}
            token=page.get("next_page_token")
            if not token:break
            if token in tokens:raise ValueError("Repeated provider page")
            tokens.add(token);params["page_token"]=token
    return out


def forecast(api, symbols, day, policies, sessions):
    since=(date.fromisoformat(day)-timedelta(days=550)).isoformat()
    data=market(api,symbols,since,day,"split")
    jobs=[]
    for s in symbols:
        bars=[{"date":d,"open":b["o"],"high":b["h"],"low":b["l"],"close":b["c"],"volume":b["v"]}
              for d,b in sorted(data[s].items()) if d<=day]
        jobs.append({"asof":day,"bars":bars})
    predictions=replay({"jobs":jobs,"policies":policies})
    return {s:p for s,p in zip(symbols,predictions,strict=True)}


def outcomes(api,receipt,window):
    symbols=list(receipt["forecasts"])
    raw=market(api,symbols,window[0],window[-1],"raw")
    split=market(api,symbols,window[0],window[-1],"split")
    result=[];missing=0
    for s,p in receipt["forecasts"].items():
        if not p or any(d not in raw[s] or d not in split[s] for d in window):
            missing+=1;continue
        factors=[split[s][d]["c"]/raw[s][d]["c"] for d in window]
        if max(factors)/min(factors)>1.002 or ("spot" in p and abs(p["spot"]/raw[s][window[0]]["c"]-1)>.002):
            missing+=1;continue
        # A later split changes adjusted history. Forecasts were in the original close basis.
        bars=[raw[s][d] for d in window]
        result.append(scored(s,window[0],receipt["block"],p,bars))
    return {"rows":result,"missing":missing,"end":window[-1]}


def pending_status(policy,stamp,**kw):
    return {"active":policy,"status":"Keep Collecting","evaluatedAt":stamp,
        "reason":"Collecting market-only walk-forward development blocks.",**kw}


def run_cycle(bucket,backup,api,now,cutoff,clock=None):
    clock=clock or (lambda:datetime.now(NY))
    contract_path=os.path.join(os.path.dirname(__file__),"contract.json")
    if os.path.isfile(contract_path):
        with open(contract_path) as f:contract=json.load(f)["digest"]
    else:
        # Local replay uses the same fingerprint as the Cloud Shell staging build.
        from pathlib import Path
        root_dir=Path(__file__).resolve().parents[2]
        contract=sha256(b"".join((root_dir/p).read_bytes() for p in ("v9-engine.js","calibration/collector/policies.js","calibration/evaluator/replay.cjs","calibration/evaluator/validation.py"))).hexdigest()
    stamp=now.isoformat();today=now.date()
    rev,policy=baseline(bucket)
    base=policy if isinstance(policy,str) else policy["id"]
    root="cycles/"+rev+"/"
    # One trading calendar for the cycle. Preserve the original reserved-date boundary.
    plan=load(bucket,root+"plan.json")
    start=plan["start"] if plan else (today-timedelta(days=14)).isoformat()
    calendar=fetch(api,CAL,{"start":start,"end":(today+timedelta(days=14)).isoformat()})
    sessions=sorted(c["date"] for c in calendar)
    prior=[d for d in sessions if d<today.isoformat()]
    if not prior:return
    day=prior[-1]
    next_day=next(d for d in sessions if d>day)
    opening=next(c["open"] for c in calendar if c["date"]==next_day)
    deadline=datetime.fromisoformat(next_day+"T"+opening).replace(tzinfo=NY)
    if plan is None:
        # Shadow is the default. Guidance can only be opted in before a NEW plan is frozen.
        # It cannot change a previously issued development or reserved forecast.
        focus=read_performance_focus(bucket,base,day) if os.environ.get("PERFORMANCE_LEARNING_MODE")=="guided" else []
        observed=load(bucket,"config/study-symbols.json",[])
        population=universe(api,day,observed,[r["ticker"] for r in focus]) if focus else universe(api,day,observed)
        frozen=[r for r in focus if r["ticker"] in population["development"] and not reserve(r["ticker"])]
        plan_data={"start":day,"contract":contract,"universe":population,"neighbors":replay({"neighbors":policy})}
        if len(frozen)>=3:
            plan_data["performanceFocus"]=frozen
            plan_data["performanceFocusProtocol"]="five-session-symbol-day-v1"
        plan=archive(bucket,backup,root+"plan.json",plan_data)
    if plan.get("contract")!=contract:raise RuntimeError("Calculation contract changed during a frozen study")
    sessions=[d for d in sessions if d>=plan["start"]]
    if day not in sessions:return
    index=sessions.index(day)
    status_key=root+"status.json"
    old,status_gen=generation(bucket,status_key)
    # A completed eligible trial is sealed until the owner acts.
    if old and old.get("status")=="Ready for Approval":return
    attempt=load(bucket,root+"current.json")
    # Origin is the first issued close of this revision. Never replay a missed prospective issue.
    # Read each completed development score at most once per training attempt in a bounded trailing window.
    first=max(0,index//HORIZON-18)
    dev_rows=[]
    for block in range(first,index//HORIZON+1):
        at=block*HORIZON
        key=root+"development/"+sessions[at]
        settled=load(bucket,key+"-score.json")
        if settled is None and at+HORIZON<=index:
            issued=load(bucket,key+".json")
            if issued:
                settled=archive(bucket,backup,key+"-score.json",outcomes(api,issued,sessions[at:at+HORIZON+1]))
        if settled:dev_rows.extend(settled["rows"])
    status=pending_status(base,stamp,checks={"training":{"pass":False,"label":f"{len(set(r['block'] for r in dev_rows))} completed development blocks · 6 minimum; walk-forward gain required"}})
    if index%HORIZON==0 and clock()<deadline:
        key=root+"development/"+day+".json"
        if load(bucket,key) is None:
            forecasts=forecast(api,plan["universe"]["development"],day,[policy,*plan["neighbors"]],sessions)
            if clock()<deadline:
                archive(bucket,backup,key,{"day":day,"issued":clock().isoformat(),"block":index//HORIZON,"forecasts":forecasts})
    if not attempt and day>=cutoff and index%HORIZON==0 and clock()<deadline:
        candidate=select(dev_rows,base,plan["neighbors"])
        guided=None
        # Only a focus frozen before development began may influence a real candidate.
        # All final release gates remain in the unchanged paired validation protocol.
        if plan.get("performanceFocusProtocol")=="five-session-symbol-day-v1" and os.environ.get("PERFORMANCE_LEARNING_MODE")=="guided":
            try:
                focus=[r for r in plan["performanceFocus"] if r["ticker"] in plan["universe"]["development"] and not reserve(r["ticker"])]
                safe=[r for r in dev_rows if r["symbol"] in plan["universe"]["development"] and not reserve(r["symbol"])]
                guided=advisory(safe,base,plan["neighbors"],focus,paired)
                if guided["candidate"]:candidate=guided["candidate"]
            except Exception as error:
                guided=None
                print("Performance-guided selection deferred:",type(error).__name__,flush=True)
        if candidate:
            # First possible reserved issue is today. Only development outcomes completed by now were seen.
            attempt_id="t-"+day
            trial={"id":attempt_id,"candidate":candidate,"start":day,"startIndex":index,
                   "trainingHash":digest(dev_rows),"protocol":"paired-close-v1","universe":plan["universe"]["reserved"],
                   "number":next_trial_slot(bucket,backup,root+attempt_id+"/frozen.json"),
                   "numberProtocol":ALPHA_PROTOCOL}
            if guided and guided["candidate"]:
                trial["performanceGuidance"]={"protocol":plan["performanceFocusProtocol"],"focus":guided["focus"],"metrics":guided["metrics"]}
            attempt=archive(bucket,backup,root+attempt_id+"/frozen.json",trial)
            gen=generation(bucket,root+"current.json")[1]
            write(bucket,root+"current.json",attempt,gen)
    if attempt:
        folder=root+attempt["id"]+"/"
        offset=index-attempt["startIndex"];candidate=attempt["candidate"]
        status=pending_status(base,stamp,attempt=attempt["id"],candidate=candidate,days=min(offset,TRIAL),
            reason="Reserved market trial in progress. Performance is opened once at the fixed endpoint.",
            checks={"duration":{"pass":offset>=TRIAL,"label":f"{min(offset,TRIAL)} / {TRIAL} scheduled sessions"}})
        if 0<=offset<TRIAL and offset%HORIZON==0 and clock()<deadline:
            key=folder+day+"-issue.json"
            if load(bucket,key) is None:
                forecasts=forecast(api,attempt["universe"],day,[policy,candidate],sessions)
                if clock()<deadline:
                    archive(bucket,backup,key,{"block":offset//HORIZON,"day":day,"issued":clock().isoformat(),"forecasts":forecasts})
        # Seal each completed block separately. No intermediate reserved metrics enter candidate selection.
        score_keys=[]
        for delta in range(0,min(TRIAL,offset),HORIZON):
            at=attempt["startIndex"]+delta
            if at+HORIZON>index:break
            key=folder+sessions[at]
            score_key=key+"-score.json";score_keys.append(score_key)
            if load(bucket,score_key) is not None:continue
            issue=load(bucket,key+"-issue.json")
            value=outcomes(api,issue,sessions[at:at+HORIZON+1]) if issue else {"rows":[],"missing":len(attempt["universe"])}
            archive(bucket,backup,score_key,value)
        if offset<TRIAL:
            touched=set();stocks=set();valid_blocks=0
            for k in score_keys:
                item=load(bucket,k)
                if not item:continue
                valid_blocks+=int(bool(item["rows"]))
                for r in item["rows"]:
                    if any(r["models"][p][side]["immediate"][1] for side in ("support","resistance") for p in (base,candidate["id"])):
                        touched.add((r["symbol"],r["block"]));stocks.add(r["symbol"])
            status.update(encounters=len(touched),stocks=len(stocks),blocks=valid_blocks)
            for k,n,threshold,label in [("encounters",len(touched),200,"independent encounters"),("stocks",len(stocks),30,"stocks"),("blocks",valid_blocks,12,"completed market blocks")]:
                status["checks"][k]={"pass":n>=threshold,"label":f"{n} / {threshold} {label}"}
        if offset>=TRIAL:
            verdict=load(bucket,folder+"verdict.json")
            if not verdict:
                data=[load(bucket,k) for k in score_keys]
                if any(not x or x!=load(backup,k) for k,x in zip(score_keys,data)):raise RuntimeError("Missing recovery evidence")
                rows=[r for block in data for r in block["rows"]]
                verdict=evaluate(rows,base,candidate,TRIAL,sum(x["missing"] for x in data),attempt["number"],True)
                if verdict["status"]=="Ready for Approval":
                    names=[folder+"frozen.json",*score_keys,*[k.replace("-score.json","-issue.json") for k in score_keys]]
                    manifest=[]
                    for name in names:
                        live,copy=bucket.get_blob(name),backup.get_blob(name)
                        if not live or not copy or live.crc32c!=copy.crc32c or live.size!=copy.size:
                            raise RuntimeError("Cannot verify immutable trial manifest")
                        manifest.append({"name":name,"generation":str(live.generation),"crc32c":live.crc32c,"size":str(live.size)})
                    verdict["manifest"]=manifest
                verdict.update({"baseline":rev,"contract":contract,"attempt":attempt["id"],"evidenceHash":digest([attempt,data]),
                    "evaluatedAt":stamp,"reason":{"Ready for Approval":"All release requirements passed. Review this version for publication.",
                    "Keep Collecting":"The closed trial had insufficient evidence. A fresh trial is required.",
                    "Validation Failed":"The closed trial failed validation. A future candidate needs fresh reserved dates."}[verdict["status"]]})
            verdict=archive(bucket,backup,folder+"verdict.json",verdict)
            status=verdict
    elif old and old.get("closed"):
        status={**old,"evaluatedAt":stamp}
    if attempt and offset>=TRIAL and status["status"]!="Ready for Approval":
        status={**status,"closed":True}
    write(bucket,status_key,status,status_gen)
    if status.get("closed") and attempt:
        # Keep the closed decision visible until a new development winner can be frozen.
        cur,gen=generation(bucket,root+"current.json")
        if cur and cur["id"]==attempt["id"]:write(bucket,root+"current.json",None,gen)

    # A separate, advisory-only report. No candidate, status, reserved receipt or active
    # pointer is written by this path. Current grades can be retrospective; this report
    # is diagnostic, not independent validation and never an input to an existing plan.
    try:
        allowed=set(plan["universe"]["development"])
        focus=read_performance_focus(bucket,base,day,allowed)
        safe=[r for r in dev_rows if r["symbol"] in allowed and not reserve(r["symbol"])]
        diagnostic=advisory(safe,base,plan["neighbors"],focus,paired)
        write(bucket,LEARNING_ROOT+rev+"/latest.json",{
            **diagnostic,"asOf":stamp,"policy":base,"revision":rev,"mode":"shadow",
            "releaseEligible":False,"source":"independent-development-replay",
            "focusProtocol":"five-session-symbol-day-v1"})
    except Exception as error:
        print("Performance learning shadow deferred:",type(error).__name__,flush=True)
