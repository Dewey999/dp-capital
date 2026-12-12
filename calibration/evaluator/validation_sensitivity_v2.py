"""Serial-dependence sensitivity analysis; NOT a release confidence bound.

Prespecified stationary AR(1) stress caps, not estimates fitted to observed
verdicts. The long-run variance multiplier (1+rho)/(1-rho) is the spectral
upper bound for a normalized stationary AR(1) covariance matrix. Applying it
to empirical cluster scores is a diagnostic, not a distribution-free proof.
The centering correction and effective degrees of freedom are conservative
heuristics; report inadequate precision instead of approving from them.
"""
from math import floor, fsum, sqrt
from collections import defaultdict
from scipy.stats import t
from validation_candidate_v2 import lower_bound

CAPS = (0.5, 0.8)


def sensitivity(rows, attempt_no=1):
    rows = list(rows)
    base = lower_bound(rows, attempt_no)
    if base is None:
        return None
    n, mu = len(rows), base["mean"]
    stocks, blocks = defaultdict(list), defaultdict(list)
    for r in sorted(rows, key=lambda x: (x["symbol"], x["block"])):
        d = r["delta"] - mu
        stocks[r["symbol"]].append(d)
        blocks[r["block"]].append(d)
    s, b = len(stocks), len(blocks)
    v_stock = s / (s-1) * fsum(fsum(x)**2 for x in stocks.values()) / n**2
    v_time = b / (b-1) * fsum(fsum(x)**2 for x in blocks.values()) / n**2
    result = []
    for cap in CAPS:
        factor = (1+cap)/(1-cap)
        effective = floor(b/factor + 1e-12)
        # With fewer than four effective time blocks, even a diagnostic
        # interval is too unstable to report as a usable result.
        if effective < 4 or b <= factor:
            result.append({"rhoCap": cap, "effectiveBlocks": effective,
                           "lower": None, "adequate": False})
            continue
        correction = (b-1)/(b-factor)
        se = sqrt(v_stock+v_time*factor*correction)
        critical = float(t.isf(base["alpha"], min(s-1,effective-1)))
        result.append({"rhoCap": cap, "effectiveBlocks": effective,
                       "lower": mu-critical*se, "se": se,
                       "adequate": (critical+.85)*se <= .08})
    return {"mean": mu, "alpha": base["alpha"], "scenarios": result,
            "releaseEligible": False}
