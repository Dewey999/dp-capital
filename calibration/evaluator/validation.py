"""Fixed, paired, close-basis study. The reserved trial is opened exactly once."""
from collections import Counter, defaultdict
from hashlib import sha256
from math import log, sqrt
from statistics import mean, stdev


PROTOCOL = "paired-close-v1"
HORIZON = 7
TRIAL = 126
MIN_BLOCKS = 12
SIDES = ("support", "resistance")


def digest(value):
    import json
    return sha256(json.dumps(value, sort_keys=True, separators=(",", ":"), allow_nan=False).encode()).hexdigest()


def result(zone, atr, bars):
    if not zone:
        return [0, 0, 0, 0, 0, 0]
    # Test the actual issued interval. A far-edge break and a near-edge rejection
    # use symmetric ATR buffers. Daily bars with ambiguous ordering earn no success.
    sign=1 if zone["side"]=="support" else -1
    near=max(sign*zone["low"],sign*zone["high"]);far=min(sign*zone["low"],sign*zone["high"])
    def bounds(b):return sorted((sign*b["l"],sign*b["h"]))
    name,day="untested",None
    for i in range(1,6):
        low,high=bounds(bars[i])
        if bounds(bars[i-1])[0]<=near+.1*atr or low>near+.1*atr:continue
        day=bars[i]["day"];name="unresolved"
        if high<far-.1*atr:name="gap_break";break
        for b in bars[i:i+3]:
            lo,hi=bounds(b);close=sign*b["c"]
            if lo<=far-.6*atr and hi>=near+.6*atr:name="ambiguous";break
            if close>=near+.6*atr:name="bounce";break
            if close<=far-.6*atr:name="break";break
        break
    touched = int(day is not None)
    failed = int(name in ("break", "gap_break"))
    severity = false_break = 0
    if touched:
        i = next(i for i,b in enumerate(bars) if b["day"] == day)
        sign = 1 if zone["side"] == "support" else -1
        center = (zone["low"]+zone["high"])/2
        closes = [sign*(b["c"]-center)/atr for b in bars[i:i+3]]
        severity = min(5, max(0, -min(closes)))
        false_break = int(any(v <= -.6 and any(w >= .1 for w in closes[j+1:]) for j,v in enumerate(closes)))
    # Fixed utility per scheduled opportunity. Ambiguous reactions earn no bounce credit.
    bounce = int(name == "bounce")
    return [bounce-failed-.25*severity-.25*false_break, touched, failed, severity, false_break, bounce]


def scored(symbol, stamp, block, projection, bars):
    row = {"symbol":symbol,"day":stamp,"block":block,"regime":projection["regime"],
           "volatility":projection["volatility"],"models":{}}
    first=projection["predictions"][projection["baseline"]] if "baseline" in projection else next(iter(projection["predictions"].values()))
    row["features"]={s:[first[s]["immediate"]["type"],first[s]["immediate"]["kind"]] if first[s]["immediate"] else [] for s in SIDES}
    for policy,sides in projection["predictions"].items():
        row["models"][policy] = {side:{tier:result(zone,projection["atr"],bars)
            for tier,zone in tiers.items()} for side,tiers in sides.items()}
    return row


def model_metrics(rows, policy, tier="immediate"):
    values = [r["models"][policy][s][tier] for r in rows for s in SIDES]
    if not values:
        return {}
    return {k:mean(x[i] for x in values) for i,k in enumerate(
        ("utility","coverage","failures","severity","falseBreak","bounce"))}


def paired(r, base, candidate, tier="immediate"):
    return mean(r["models"][candidate][s][tier][0]-r["models"][base][s][tier][0] for s in SIDES)


def select(rows, base, neighbors):
    # Ordered development blocks. Select on earlier dates, confirm once on later dates.
    blocks=sorted({r["block"] for r in rows})
    if len(blocks)<6 or len({r["symbol"] for r in rows})<20:
        return None
    split=blocks[len(blocks)*2//3]
    early=[r for r in rows if r["block"]<split]
    late=[r for r in rows if r["block"]>=split]
    def delta(group,p):
        return mean(paired(r,base,p["id"]) for r in group)
    best=max(neighbors,key=lambda p:(delta(early,p),p["id"]))
    return best if min(delta(early,best),delta(late,best))>.005 else None


def evaluate(rows,base,candidate,days,missing,attempt_no,backup):
    cid=candidate["id"]
    keys=[(r["symbol"],r["block"]) for r in rows]
    complete=all(base in r["models"] and cid in r["models"] for r in rows)
    integrity=len(set(keys))==len(keys) and complete and missing==0
    checks={}
    def check(key,passed,label):
        checks[key]={"pass":bool(passed),"label":label}
    check("integrity",integrity,"Complete, non-overlapping market windows")
    if not complete:
        rows=[]
    # Count at most one encounter per stock and disjoint seven-session block, across both sides.
    encounters=sum(any(r["models"][p][s]["immediate"][1] for s in SIDES for p in (base,cid)) for r in rows)
    symbols={r["symbol"] for r in rows if any(r["models"][p][s]["immediate"][1] for s in SIDES for p in (base,cid))}
    groups=defaultdict(list)
    for r in rows:
        groups[r["block"]].append(r)
    check("encounters",encounters>=200,f"{encounters} / 200 distinct encounters")
    check("stocks",len(symbols)>=30,f"{len(symbols)} / 30 stocks with encounters")
    check("duration",days>=30,f"{days} / 30 prospective sessions")
    check("blocks",len(groups)>=MIN_BLOCKS,f"{len(groups)} / {MIN_BLOCKS} disjoint market blocks")
    strata=[group for key in ("regime","volatility") for v in sorted({r[key] for r in rows})
            if (group:=[r for r in rows if r[key]==v])]
    check("diversity",all(sum(len([r for r in rows if r[key]==v])>=25 for v in set(r[key] for r in rows))>=2
          for key in ("regime","volatility")), "At least two populated trend and volatility groups")
    baseline=model_metrics(rows,base)
    challenger=model_metrics(rows,cid)
    by_stock=defaultdict(list)
    for r in rows:
        by_stock[r["symbol"]].append(paired(r,base,cid))
    weeks=[mean(paired(r,base,cid) for r in groups[k]) for k in sorted(groups)]
    stocks=[mean(values) for values in by_stock.values()]
    # Two clustering axes. Use the weaker lower bound, with a heavy-tailed critical value,
    # conservative lag-one variance inflation and a summable alpha budget across trials.
    # scipy is used for the actual Student quantile, including at high trial numbers.
    from scipy.stats import t
    alpha=.025/(attempt_no*(attempt_no+1))
    def bound(values):
        if len(values)<2:return None,None
        mu=mean(values); sd=stdev(values)
        if not sd:return mu,0
        rho=sum((a-mu)*(b-mu) for a,b in zip(values,values[1:]))/((len(values)-1)*sd*sd)
        se=sd/sqrt(len(values))*sqrt(1+2*max(0,rho))
        return mu-t.isf(alpha,len(values)-1)*se,se
    bounds=[bound(weeks),bound(stocks)]
    lower=min(v for v,_ in bounds) if all(v is not None for v,_ in bounds) else None
    se=max(v for _,v in bounds) if lower is not None else None
    critical=float(t.isf(alpha,min(len(weeks),len(stocks))-1)) if se is not None else None
    check("power",se is not None and (critical+.85)*se<=.08,"Precision adequate for an 0.08 utility effect")
    check("improvement",lower is not None and lower>.005,"Paired lower confidence bound exceeds 0.005")
    check("coverage",rows and challenger["coverage"]>=baseline["coverage"]-.01,"Encounter coverage within one percentage point")
    def side_delta(side,i):
        return mean(r["models"][cid][side]["immediate"][i]-r["models"][base][side]["immediate"][i] for r in rows)
    check("failures",rows and all(side_delta(s,2)<=.01 for s in SIDES),"Failed support and resistance within one percentage point")
    check("severity",rows and all(side_delta(s,3)<=.02 for s in SIDES),"Adverse close severity within 0.02 ATR")
    check("falseBreak",rows and all(side_delta(s,4)<=.01 for s in SIDES),"False-break rates within one percentage point")
    check("consistency",stocks and sum(x>=-.01 for x in stocks)/len(stocks)>=.70,"At least 70% of stocks stable or improved")
    check("strata",rows and all(mean(paired(r,base,cid) for r in group)>=-.02 for group in strata if len(group)>=10),
          "No material trend or volatility group regression")
    check("structural",rows and all(mean(r["models"][cid][s]["major"][0]-r["models"][base][s]["major"][0] for r in rows)>=-.01 for s in SIDES),
          "Major structural levels preserved on both sides")
    check("accuracy",rows and all(side_delta(s,5)>=-.01 for s in SIDES),"Support and resistance bounce accuracy preserved")
    slices=defaultdict(list)
    for r in rows:
        for s in SIDES:
            for tag in r.get("features",{}).get(s,[]):
                slices[s,tag].append(r["models"][cid][s]["immediate"][0]-r["models"][base][s]["immediate"][0])
    check("protected",rows and all(mean(v)>=-.02 for v in slices.values() if len(v)>=12),
          "No material regression in baseline level types or retest stages")
    check("backup",backup,"Recovery copies verified")
    insufficient={"encounters","stocks","duration","blocks","diversity","power","backup"}
    failed=[k for k,v in checks.items() if not v["pass"]]
    status="Ready for Approval"
    if not integrity or any(k not in insufficient|{"improvement"} for k in failed) or ("improvement" in failed and weeks and mean(weeks)<-.005 and not any(k in insufficient for k in failed)):
        status="Validation Failed"
    elif failed:status="Keep Collecting"
    return {"protocol":PROTOCOL,"status":status,"checks":checks,"encounters":encounters,"stocks":len(symbols),
            "blocks":len(groups),"days":days,"lowerBound":lower,"alpha":alpha,"candidate":candidate,
            "comparison":{"baseline":baseline,"candidate":challenger},"missing":missing}
