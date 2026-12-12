"""Manual paired forecast diagnostics from offline/replay.cjs. No policy writes."""
import argparse
from collections import defaultdict
from datetime import date
import json
import random
from statistics import mean


def blocks(values, length):
    """Circular bootstrap over whole date panels, never individual option rows."""
    n = len(values)
    if n < 20 * length:
        return None
    rng = random.Random(924261)
    sums = [0.0]
    for x in values * 2:
        sums.append(sums[-1] + x)
    draws = []
    for _ in range(5000):
        total = 0.0
        for i in range(0, n, length):
            j = rng.randrange(n)
            total += sums[j + min(length, n - i)] - sums[j]
        draws.append(total / n)
    draws.sort()
    return [draws[124], draws[4875]]


def compare(records, dte, side, start, end, block):
    if not 1 <= dte <= 90 or end < start or block < 1:
        raise ValueError("Invalid horizon, dates or block size")
    totals = defaultdict(int)
    scores = defaultdict(list)
    rates = defaultdict(list)
    seen = set()
    for row in records:
        origin = date.fromisoformat(row["date"])
        if not start <= origin <= end:
            continue
        if row.get("excluded") or row.get("incompleteFrom", 91) <= dte:
            totals["excluded_or_incomplete_origins"] += 1
            continue
        if row.get("dte") != dte:
            continue
        terminal = date.fromisoformat(row["end"])
        if (terminal - origin).days != dte:
            raise ValueError("Unexpected maturity")
        if terminal > end:
            totals["purged_cross_boundary"] += 1
            continue
        key = (origin, row["ticker"])
        if key in seen:
            raise ValueError("Duplicate symbol-day")
        seen.add(key)
        tiers = [x for x in row["rows"] if x["side"] == side]
        if sorted(x["tier"] for x in tiers) != [0, 1, 2]:
            raise ValueError("Missing or repeated tier")
        losses = []
        for x in tiers:
            for version in ["previous", "unified", "blind"]:
                result = x[version]
                if result is None:
                    totals[version + "_abstained"] += 1
                    continue
                model = "prior" if version == "previous" else "current"
                rates[(version, x["tier"])].append((result["y"], int(result["touch"]),
                    result["models"][model]["prob"], result["penetration"], result["distance"]))
            if x["previous"]:
                v = x["previous"]["models"]
                losses.append((v["prior"]["brier"] - v["current"]["brier"],
                               v["flat"]["brier"] - v["current"]["brier"]))
        if len(losses) == 3:
            scores[origin].append(tuple(map(mean, zip(*losses))))
        else:
            totals["partial_reference"] += 1
    output = {"dte": dte, "side": side, "dates": len(scores), "origins": len(seen),
              "diagnostics": dict(totals), "tier_means": {}, "paired_brier_reduction": {}}
    for key, rows in sorted(rates.items()):
        output["tier_means"]["%s_%d" % key] = dict(n=len(rows), **dict(zip(
            ["otm", "crossed", "predicted_otm", "penetration_atr", "distance_atr"],
            map(mean, zip(*rows)))))
    for i, name in enumerate(["prior", "flat"]):
        panel = [mean(x[i] for x in scores[d]) for d in sorted(scores)]
        if panel:
            output["paired_brier_reduction"][name] = {
                "mean": mean(panel),
                "nominal_95_by_block": {str(n): blocks(panel, n) for n in [block, block*2]}}
    output["warning"] = "Exploratory only. Null intervals indicate insufficient dates. Check panel gaps and multiplicity before inference."
    return output


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("metrics")
    p.add_argument("dte", type=int)
    p.add_argument("side", choices=["put", "call"])
    p.add_argument("start", type=date.fromisoformat)
    p.add_argument("end", type=date.fromisoformat)
    p.add_argument("block", type=int, help="Number of issue dates covering at least the outcome overlap")
    args = p.parse_args()
    with open(args.metrics) as f:
        print(json.dumps(compare(map(json.loads, f), args.dte, args.side, args.start, args.end, args.block),
                         indent=2, allow_nan=False))
