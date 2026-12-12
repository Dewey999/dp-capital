"""Offline candidate only. Not a release gate and never used by frozen v1.
Pooled row-weighted mean; cluster scores centered at the same estimand.
Sum symbol and time variance terms (without subtracting overlap) as a
conservative candidate. Lag adjustment only on chronologically adjacent
time blocks. Finite-sample coverage must be established independently.
"""
from collections import defaultdict
from math import fsum, isfinite, sqrt
from scipy.stats import t


def lower_bound(rows, attempt_no=1):
    """Rows contain symbol, integer chronological block, and paired utility delta."""
    if not isinstance(attempt_no, int) or attempt_no < 1:
        raise ValueError("Invalid attempt number")
    keys = [(r["symbol"], r["block"]) for r in rows]
    if len(set(keys)) != len(keys):
        raise ValueError("Duplicate symbol/block")
    if any(not isinstance(r["block"], int) or not isfinite(r["delta"]) for r in rows):
        raise ValueError("Invalid block or delta")
    rows = sorted(rows, key=lambda r: (r["symbol"], r["block"]))
    n = len(rows)
    if not n:
        return None
    mu = fsum(r["delta"] for r in rows) / n
    stocks, blocks = defaultdict(list), defaultdict(list)
    for r in rows:
        residual = r["delta"] - mu
        stocks[r["symbol"]].append(residual)
        blocks[r["block"]].append(residual)
    if len(stocks) < 2 or len(blocks) < 2:
        return None
    s = [fsum(stocks[k]) for k in sorted(stocks)]
    w = {k: fsum(blocks[k]) for k in sorted(blocks)}
    v_stock = len(s) / (len(s) - 1) * fsum(x*x for x in s) / n**2
    # Bartlett lag-one term, floored at zero so negative serial estimates
    # cannot make the time variance smaller. Gaps are not adjacent blocks.
    lag = max(0., fsum(w[k]*w[k+1] for k in w if k+1 in w))
    v_time = len(w) / (len(w)-1) * (fsum(x*x for x in w.values()) + lag) / n**2
    se = sqrt(v_stock + v_time)
    alpha = .025 / (attempt_no * (attempt_no + 1))
    critical = float(t.isf(alpha, min(len(s), len(w))-1))
    return {"mean": mu, "se": se, "lower": mu - critical * se,
            "alpha": alpha, "symbols": len(s), "blocks": len(w)}
