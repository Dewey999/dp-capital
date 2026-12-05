"""Forward scoring with fixed-width zones and a predeclared challenger."""
from collections import Counter, defaultdict
from datetime import datetime
from hashlib import sha256
from zoneinfo import ZoneInfo

NY = ZoneInfo("America/New_York")
MODELS = ("baseline", "challenger", "research", "researchOnly")
VERSION = "daily-v1"
TOUCH_SESSIONS = 5
WINDOW = 7  # Five entry sessions and up to two more sessions for the reaction.


def market_day(stamp):
    return datetime.fromtimestamp(stamp / 1000, NY).date().isoformat()


def score_level(zone, atr, bars):
    """bars[0] is the reference session; bars[1:] are completed forward sessions."""
    center = (zone["low"] + zone["high"]) / 2
    # Orient prices so support and resistance use exactly the same rules.
    sign = 1 if zone["side"] == "support" else -1
    def distances(bar):
        a, b = sorted((sign * (bar["l"] - center), sign * (bar["h"] - center)))
        return a / atr, b / atr, sign * (bar["c"] - center) / atr

    for i in range(1, TOUCH_SESSIONS + 1):
        prev_low, _, _ = distances(bars[i-1])
        low, high, _ = distances(bars[i])
        if prev_low <= .1 or low > .1:
            continue  # A new encounter requires a full prior bar clear of the zone.
        event = bars[i]["day"]
        if high < -.1:
            return "gap_break", event
        for bar in bars[i:i+3]:
            lo, hi, close = distances(bar)
            if lo <= -.6 and hi >= .6:
                return "ambiguous", event
            # Use closes; daily highs alone cannot establish a post-touch bounce.
            if close >= .6:
                return "bounce", event
            if close <= -.6:
                return "break", event
        return "unresolved", event
    return "untested", None


def score_run(run, bars):
    day = market_day(run["receivedAt"])
    out = []
    for model, field in (("baseline","ranked"), ("challenger","alternative"),
                         ("research","research"), ("nearby","nearby")):
        for z in run[field]:
            result, event = score_level(z, run["atr"], bars)
            match = None
            if model=="research" and run["ranked"]:
                def overlaps(candidate):
                    return (candidate["side"]==z["side"] and
                            candidate["low"]<=z["high"]+.1*run["atr"] and
                            z["low"]<=candidate["high"]+.1*run["atr"])
                if any(overlaps(x) for x in run["ranked"] if x["tier"]=="Immediate"):
                    match = "immediate"
                elif any(overlaps(x) for x in run["ranked"]+run["nearby"]):
                    match = "other captured candidate"
                else:
                    match = "outside captured candidates"
            out.append({"model":"researchOnly" if model=="research" and not run["ranked"] else model, "side":z["side"], "tier":z["tier"],
                        "center":(z["high"]+z["low"])/2, "result":result, "event":event,"localMatch":match})
    return {"policy":run.get("policy","distance-v1"),"ticker":run["ticker"], "feed":run["feed"], "day":day, "end":bars[-1]["day"],
            "atr":run["atr"], "receivedAt":run["receivedAt"], "levels":out}


def summarize(records, cutoff):
    """Reserve 20% of symbols and later dates together. Overlapping windows stay out of training."""
    counts = defaultdict(Counter)
    symbols = defaultdict(set)
    anchors = defaultdict(list)
    shared_tests = set()
    match_results = defaultdict(Counter)
    for r in sorted(records, key=lambda x:x["receivedAt"]):
        if r.get("policy","distance-v1")!="distance-v1":
            continue  # Keep evaluations of the original release comparable after promotion.
        symbol = r["ticker"]
        reserved = int(sha256(symbol.encode()).hexdigest()[:8], 16) % 5 == 0
        cohort = ("holdout" if reserved and r["day"] >= cutoff else
                  "development" if not reserved and r["end"] < cutoff else "excluded")
        if cohort == "excluded":
            continue
        for z in r["levels"]:
            if z["tier"] != "Immediate" or z["model"] not in MODELS:
                continue
            # Same session, ticker, side and nearby price represent one episode.
            # Use the first forecast as the anchor, avoiding transitive chaining.
            day = z["event"] or r["day"]
            k = (cohort, symbol, z["side"], day, bool(z["event"]))
            groups = anchors[k]
            group = next((g for g in groups if abs(z["center"]-g[0]) <= .2*min(r["atr"],g[1])), None)
            if group is None:
                group = [z["center"], r["atr"], set()]
                groups.append(group)
            model = z["model"]
            if model in group[2]:
                continue
            group[2].add(model)
            if z["event"]:
                shared_tests.add((k,group[0]))
            if z.get("localMatch"):
                match_results[cohort,z["localMatch"]][z["result"]] += 1
            counts[cohort,model][z["result"]] += 1
            symbols[cohort,model].add(symbol)
    report = {}
    for cohort in ("development","holdout"):
        report[cohort] = {}
        for model in MODELS:
            n = counts[cohort,model]
            total = sum(n.values())
            touched = total - n["untested"] - n["gap_break"]
            report[cohort][model] = {
                "outcomes":dict(n), "tickers":len(symbols[cohort,model]),
                "touchRate":touched/total if total else None,
                "bouncePerEncounter":n["bounce"]/(total-n["untested"]) if total>n["untested"] else None,
                "bouncePerOpportunity":n["bounce"]/total if total else None}
        report[cohort]["researchMatchOutcomes"] = {match:dict(n) for (group,match),n in match_results.items() if group==cohort}
        report[cohort]["uniqueEncounters"] = sum(k[0]==cohort for k,_ in shared_tests)
    return report
