"""Performance-guided development only; grades never serve as candidate outcome labels."""
from collections import defaultdict
from datetime import date, timedelta
from statistics import mean
import re

ROOT = "reports/performance-learning-v1/"
MAX_FOCUS = 6
HORIZON = "5"
SYMBOL = re.compile(r"[A-Z][A-Z0-9.-]{0,14}")


def focus_from_index(index, policy, asof, reserved, allowed=None):
    """One vote per symbol/date, fixed horizon; exclude ungraded and reserved symbols."""
    if not isinstance(index, dict) or index.get("cursor") or not isinstance(index.get("entries"), dict):
        return []
    if len(index["entries"]) > 20000:
        return []
    end = date.fromisoformat(asof)
    start = end - timedelta(days=90)
    days = defaultdict(set)
    for entry in index["entries"].values():
        if not isinstance(entry, dict) or entry.get("policy") != policy:
            continue
        ticker = entry.get("ticker")
        if not isinstance(ticker, str) or not SYMBOL.fullmatch(ticker) or reserved(ticker) or (allowed is not None and ticker not in allowed):
            continue
        try:
            day = date.fromisoformat(entry["day"])
        except (KeyError, ValueError, TypeError):
            continue
        if not start <= day < end:
            continue
        scores = entry.get("scores")
        grade = scores.get(HORIZON) if isinstance(scores, dict) else None
        if not isinstance(grade, dict) or grade.get("reason"):
            continue
        levels = grade.get("levels")
        if not isinstance(levels, list) or not 1 <= len(levels) <= 8:
            continue
        statuses = {z.get("status") for z in levels if isinstance(z, dict) and isinstance(z.get("status"), str)}
        days[ticker, day].update(statuses & {"held", "broken"})
    counts = defaultdict(lambda: [0, 0])
    for (ticker, _), statuses in days.items():
        if statuses:
            counts[ticker][0] += 1
            counts[ticker][1] += int("broken" in statuses)
    ranked = [{"ticker": ticker, "resolvedDays": n, "brokenDays": b}
              for ticker, (n, b) in counts.items() if n >= 3 and b >= 2]
    return sorted(ranked, key=lambda x: (-x["brokenDays"]/x["resolvedDays"], -x["resolvedDays"], x["ticker"]))[:MAX_FOCUS]


def advisory(rows, base, neighbors, focus, paired):
    """Rank on early replay rows, confirm once on later rows. No release authority."""
    report = {"candidate": None, "reason": "Insufficient independent development evidence", "focus": focus}
    if not focus or not neighbors:
        return report
    blocks = sorted({r["block"] for r in rows})
    ids = {base, *(p["id"] for p in neighbors)}
    if (len(blocks) < 6 or len({r["symbol"] for r in rows}) < 20
            or len({(r["symbol"], r["block"]) for r in rows}) != len(rows)
            or any(not ids.issubset(r["models"]) for r in rows)):
        return report
    split = blocks[len(blocks)*2//3]
    early = [r for r in rows if r["block"] < split]
    late = [r for r in rows if r["block"] >= split]
    target = {r["ticker"] for r in focus}
    fe, fl = ([r for r in group if r["symbol"] in target] for group in (early, late))
    if any(len({r["symbol"] for r in group}) < 3 or len({r["block"] for r in group}) < 2 for group in (fe, fl)):
        return report
    def delta(group, p):
        return mean(paired(r, base, p["id"]) for r in group)
    # Focus gets a bounded 20% influence. The general panel retains 80%.
    best = max(neighbors, key=lambda p: (.8*delta(early, p)+.2*delta(fe, p), p["id"]))
    metrics = {"early": delta(early, best), "late": delta(late, best),
               "focusEarly": delta(fe, best), "focusLate": delta(fl, best)}
    report.update(metrics=metrics, developmentRows=len(rows), focusRows=len(fe)+len(fl))
    if min(metrics.values()) > .005:
        report.update(candidate=best, reason="Development signal; reserved validation still required")
    else:
        report["reason"] = "Selected candidate failed development confirmation"
    return report
