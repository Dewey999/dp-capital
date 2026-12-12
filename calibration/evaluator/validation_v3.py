"""Research only. Crossed symbol and circular market-block bootstrap.
One equal weight per observed symbol/block pair. Never authorizes publication.
"""
import numpy as np
from scipy.stats import beta

LENGTHS = (2, 4, 6)
MARGIN = .005
EFFECT = .08


def weights(rng, mask, length, draws):
    n, m = mask.shape
    # Same time path for the whole panel. Resample symbol identities once
    # per draw, carrying each selected symbol's entire missingness pattern.
    stocks = rng.multinomial(n, np.full(n, 1/n), draws)
    starts = rng.integers(m, size=(draws, (m+length-1)//length))
    dates = ((starts[..., None]+np.arange(length)) % m).reshape(draws, -1)[:, :m]
    times = np.zeros((draws, m))
    np.add.at(times, (np.arange(draws)[:, None], dates), 1)
    w = (stocks[:, :, None]*times[:, None, :])[:, mask]
    total = w.sum(1, keepdims=True)
    if not total.all():
        raise ValueError("Unsupported sparse design")
    return w/total


def lower(values, mask, attempt=1, draws=1999, seed=83041):
    if type(attempt) is not int or attempt < 1:
        raise ValueError("Invalid attempt")
    alpha = .025/(attempt*(attempt+1))
    if draws*alpha < 10 or min(mask.shape) < 2 or mask.shape[1] < 18:
        raise ValueError("Insufficient blocks or bootstrap resolution")
    rng = np.random.default_rng(seed)
    mean = values.mean(axis=1, keepdims=True)
    bounds = []
    for length in LENGTHS:
        w = weights(rng, mask, length, draws)
        # Center under the null. Use the upper tail of the resampled error.
        error = (values-mean) @ w.T
        bounds.append(mean[:, 0]-np.quantile(error, 1-alpha, axis=1, method='higher'))
    return np.min(bounds, axis=0)


def benchmark_mask():
    i,j = np.indices((30,18))
    return ((i+j)%5 != 0) & ((i%3 != 0) | (j<9))


def analyze(pairs, attempt=1, draws=1999):
    # block is the ordinal of a predeclared non-overlapping market interval.
    symbols = sorted({p['symbol'] for p in pairs})
    blocks = sorted({p['block'] for p in pairs})
    if not blocks or any(type(b) is not int for b in blocks) or blocks != list(range(blocks[0], blocks[-1]+1)):
        raise ValueError('Incomplete market calendar')
    panel = np.full((len(symbols), len(blocks)), np.nan)
    for p in pairs:
        i, j = symbols.index(p['symbol']), p['block']-blocks[0]
        if np.isfinite(panel[i,j]) or not np.isfinite([p['candidate'], p['production']]).all():
            raise ValueError('Duplicate or invalid pair')
        panel[i,j] = p['candidate']-p['production']
    mask = np.isfinite(panel)
    bound = lower(panel[mask][None, :], mask, attempt, draws)[0]
    # The simulation correction is deliberately unavailable to live panels.
    # Identical coverage alone cannot establish identical shock distributions.
    return dict(exploratoryLower=float(bound), alpha=.025/(attempt*(attempt+1)),
                calibratedLower=None, releaseEligible=False)


def distribution(rho, heavy, seed, n):
    # Fixed bootstrap bank for the prespecified coverage design, separate
    # independent panels for size and power. Innovations match v2 scales.
    rng = np.random.default_rng(seed)
    mask = benchmark_mask()
    def noise(shape):
        return rng.standard_t(5, shape)*np.sqrt(.006) if heavy else rng.normal(0,.1,shape)
    samples = []
    for start in range(0,n,500):
        k = min(500,n-start)
        shocks = noise((k,18))
        shocks[:,0] /= np.sqrt(1-rho*rho)
        for t in range(1,18):
            shocks[:,t] += rho*shocks[:,t-1]
        x = noise((k,30,1))+shocks[:,None,:]+noise((k,30,18))
        samples.append(lower(x[:,mask],mask))
    return np.concatenate(samples)


def study():
    # Only the specified 30 x 18 design, attempt 1. No transfer of this
    # correction to other panels, effects, coverage patterns or attempts.
    scenarios = [(r,h) for h in (False,True) for r in (0,.5,.8)]
    # Conservative one-sided tolerance threshold across the whole family.
    # Select rank so P(F(X_(rank)) < 1-alpha) <= .01/6.
    from scipy.stats import binom
    size = 20000
    rank = int(binom.ppf(1-.01/6,size,1-.0125))+1
    correction = max(0.,*(float(np.partition(distribution(r,h,120000+i,size),rank-1)[rank-1])
                          for i,(r,h) in enumerate(scenarios)))
    for i,(rho,heavy) in enumerate(scenarios):
        seed = 140000+i
        n = 10000
        bounds = distribution(rho,heavy,seed,2*n)-correction
        f = int((bounds[:n]>0).sum())
        p = int((bounds[n:]+EFFECT>MARGIN).sum())
        tail = .05/12
        upper = 1 if f==n else beta.ppf(1-tail,f+1,n-f)
        low = 0 if p==0 else beta.ppf(tail,p,n-p+1)
        yield dict(rho=rho, heavy=heavy, seed=seed, n=n, correction=correction,
                   falsePositives=f, powerHits=p, sizeUpper=float(upper),
                   powerLower=float(low), passed=bool(upper<=.0125 and low>=.8),
                   releaseEligible=False)


if __name__ == '__main__':
    import json
    for row in study():
        print(json.dumps(row),flush=True)
