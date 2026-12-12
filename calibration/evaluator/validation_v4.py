"""Offline paired-utility experiments. No ledger, ranking or release path."""
from functools import lru_cache
import numpy as np
from scipy.stats import beta, binom, binomtest, norm, t

MARGIN, EFFECT = .005, .08
ALPHA = .025 / 2
GRID = (0., .2, .4, .5, .6, .7, .75, .8)
SCENARIOS = [(r,h) for h in (False,True) for r in GRID]
SHORT, LONG = (30,18), (60,900)


def coverage(shape):
    i,j = np.indices(shape)
    return ((i+j)%5 != 0) & ((i%3 != 0) | (j<shape[1]//2))


@lru_cache(None)
def models():
    """Fixed Gaussian working models for the short design's block means."""
    mask = coverage(SHORT)
    w = mask/mask.sum(axis=0)
    shared = w.T @ w + np.diag(1/mask.sum(axis=0))
    lag = np.abs(np.subtract.outer(np.arange(SHORT[1]),np.arange(SHORT[1])))
    for_rho = []
    for r in GRID:
        # Symbol intercepts, idiosyncratic noise, and a common AR(1) shock.
        cov = .01*(shared + r**lag/(1-r*r))
        inv = np.linalg.inv(cov)
        precision = inv.sum()
        weights = inv.sum(axis=0)/precision
        if np.min(weights)<0:
            raise ValueError("Unexpected negative time weights")
        residual = inv - precision*np.outer(weights,weights)
        logdet = np.linalg.slogdet(cov)[1]+np.log(precision)
        for_rho.append((weights,precision**-.5,residual,logdet))
    return for_rho


def pilot(means):
    """One fixed score for every scenario. No true rho or tail label input."""
    # Restricted log likelihood compares centered paths, invariant to effect.
    # Relax a nuisance model only in proportion to evidence against its fit.
    # Calibrate this whole statistic, including adaptation, on null panels.
    centered = means-means.mean(axis=1,keepdims=True)
    fits, z = [], []
    for w,se,q,logdet in models():
        fits.append(-.5*(logdet+((centered@q)*centered).sum(axis=1)))
        z.append((means@w)/se)
    return np.min(np.asarray(z)+(np.max(fits,axis=0)-fits)/norm.isf(ALPHA),axis=0)


@lru_cache(None)
def whiten():
    # Cholesky whitening under the largest serial shock in the design.
    # Score the intercept after bounding individual innovation influence.
    w,se,q,_ = models()[-1]
    precision = q+np.outer(w,w)/se**2
    transform = np.linalg.inv(np.linalg.cholesky(np.linalg.inv(precision)))
    intercept = transform.sum(axis=1)
    return transform,intercept/np.linalg.norm(intercept)


def statistic(means):
    transform, direction = whiten()
    robust = np.clip(means@transform.T,-2.5,2.5)@direction
    # A fixed one-unit handicap reserves most sensitivity for persistence.
    # Calibrate the maximum as ONE test, never take two independent looks.
    return np.maximum(robust,pilot(means)-1.0)


def long_se():
    mask = coverage(LONG)
    sw,bw = mask.sum(axis=1)/mask.sum(),mask.sum(axis=0)/mask.sum()
    # Exact stationary variance ceiling for this grid and innovation scale.
    r = max(GRID)
    time = np.correlate(bw,bw,'full')[len(bw)-1:]
    market = (time[0]+2*time[1:]@r**np.arange(1,len(bw)))/(1-r*r)
    return .1*np.sqrt(sw@sw+market+1/mask.sum())


def planning():
    """Optimistic Gaussian benchmark, never a threshold for an observed panel."""
    for rho,(_,se,_,_) in zip(GRID,models()):
        z = norm.isf(ALPHA)
        yield dict(rho=rho, knownCovariancePower=float(norm.sf(z-(EFFECT-MARGIN)/se)),
                   effectFor80=float(MARGIN+se*(z+norm.ppf(.8))),
                   releaseEligible=False)


def analyze(panel):
    """Research score only. Caller supplies a preordered complete paired panel.
    Rows are prespecified symbols, columns consecutive non-overlapping blocks.
    NaN denotes a prespecified absent cell, never an arbitrary missing outcome.
    """
    a = np.asarray(panel,dtype=float)
    if a.shape not in (SHORT,LONG) or np.isinf(a).any() or not np.array_equal(
            np.isfinite(a),coverage(a.shape)):
        raise ValueError("Unsupported design or incomplete pairs")
    x = a-MARGIN
    score = (statistic(np.nanmean(x,axis=0)[None,:])[0] if x.shape==SHORT
             else np.nanmean(x)/long_se())
    return dict(score=float(score), releaseEligible=False, calibratedLower=None)


def noise(rng,shape,heavy):
    return (rng.standard_t(5,shape)*np.sqrt(.006) if heavy
            else rng.normal(0,.1,shape))


def long_trial(rho,heavy,seed,n=10000):
    # Only the grand mean is needed. Collapse independent Gaussian terms
    # exactly, but retain individual t innovations for heavy-tail panels.
    rng = np.random.default_rng(seed)
    mask = coverage(LONG)
    sw,bw = mask.sum(axis=1)/mask.sum(),mask.sum(axis=0)/mask.sum()
    for i in range(len(bw)-2,-1,-1):
        bw[i] += rho*bw[i+1]
    bw[0] /= np.sqrt(1-rho*rho)
    if not heavy:
        x = rng.normal(0,.1*np.sqrt(sw@sw+bw@bw+1/mask.sum()),2*n)
    else:
        x = noise(rng,(2*n,len(sw)),True)@sw
        for i in range(0,2*n,100):
            k = min(100,2*n-i)
            x[i:i+k] += noise(rng,(k,len(bw)),True)@bw
            x[i:i+k] += noise(rng,(k,mask.sum()),True).mean(axis=1)
    c = norm.isf(.008)*long_se()
    return counts(x[:n],x[n:]+EFFECT-MARGIN,c,12)


def counts(null,alt,critical,checks):
    n = len(null)
    f,p = int((null>critical).sum()),int((alt>critical).sum())
    tail = .05/checks
    upper = 1 if f==n else beta.ppf(1-tail,f+1,n-f)
    lower = 0 if not p else beta.ppf(tail,p,n-p+1)
    return dict(n=n, falsePositives=f, powerHits=p, sizeUpper=float(upper),
                powerLower=float(lower), passed=bool(upper<=ALPHA and lower>=.8),
                releaseEligible=False)


def v2_scores(x,mask):
    """Vectorized legacy lag-one estimator at attempt one, relative to margin."""
    mean = x[:,mask].mean(axis=1)
    a = (x-mean[:,None,None])*mask
    s,b = a.sum(axis=2),a.sum(axis=1)
    var = (30/29*(s*s).sum(1)+18/17*((b*b).sum(1)+
           np.maximum(0,(b[:,1:]*b[:,:-1]).sum(1))))/mask.sum()**2
    return mean-t.isf(ALPHA,17)*np.sqrt(var)


def short_trials(rho,heavy,seed,n,compare=False):
    from validation_v3 import lower
    from pathlib import Path
    import json
    rng = np.random.default_rng(seed)
    mask = coverage(SHORT)
    if compare:
        file = Path(__file__).resolve().parents[1]/'validation-v3-results.jsonl'
        corrections = {json.loads(line)['correction'] for line in file.read_text().splitlines()}
        if len(corrections)!=1:
            raise ValueError('Unknown benchmark correction')
        correction = corrections.pop()
    out = []
    for i in range(0,n,500):
        k = min(500,n-i)
        shocks = noise(rng,(k,18),heavy)
        shocks[:,0] /= np.sqrt(1-rho*rho)
        for j in range(1,18):
            shocks[:,j] += rho*shocks[:,j-1]
        x = noise(rng,(k,30,1),heavy)+shocks[:,None,:]+noise(rng,(k,30,18),heavy)
        means = (x*mask).sum(axis=1)/mask.sum(axis=0)
        rows = [statistic(means),statistic(means+EFFECT-MARGIN),v2_scores(x,mask)]
        if compare:
            rows.append(lower(x[:,mask],mask)-correction)
        out.append(np.asarray(rows))
    return np.concatenate(out,axis=1)


def calibrate():
    # Prespecified tolerance ranks, independent calibration samples. Keep a
    # buffer below 1.25% for finite validation precision and simultaneous CIs.

    thresholds = []
    for i,(r,h) in enumerate(SCENARIOS):
        size = 120000 if r==.8 else 30000
        rank = int(binom.ppf(1-.01/(2*len(SCENARIOS)),size,1-.0105))
        a = short_trials(r,h,472000+i,size)[[0,2]]
        thresholds.append(np.partition(a,rank,axis=1)[:,rank])
    return np.max(thresholds,axis=0)


def study():
    cv,legacy = map(float,calibrate())
    for i,(r,h) in enumerate(SCENARIOS):
        compare = r in (0,.5,.8)
        n = 50000 if r==.8 else 10000
        a = short_trials(r,h,475000+i,2*n,compare)
        row = dict(rho=r,heavy=h,seed=475000+i,critical=cv,legacyCritical=legacy,
                   v4=counts(a[0,:n],a[1,n:],cv,2*len(SCENARIOS)))
        if compare:
            row['v3'] = counts(a[3,:n],a[3,n:]+EFFECT-MARGIN,0,12)
            previous = a[3,n:]+EFFECT-MARGIN>0
            current = a[1,n:]>cv
            wins = int((current & ~previous).sum())
            losses = int((previous & ~current).sum())
            p = binomtest(wins,wins+losses).pvalue if wins+losses else 1.
            row['paired'] = dict(newOnly=wins,oldOnly=losses,
                                 adjustedP=min(1.,6*p))
            for name,scores,threshold in [('v2',a[2],0),('v2Matched',a[2],legacy)]:
                row[name] = counts(scores[:n],scores[n:]+EFFECT-MARGIN,threshold,12)
        yield row


def extended():
    for i,(r,h) in enumerate((r,h) for h in (False,True) for r in (0,.5,.8)):
        yield dict(rho=r,heavy=h,seed=468000+i,**long_trial(r,h,468000+i))


if __name__ == '__main__':
    import json
    import argparse
    parser = argparse.ArgumentParser(description=__doc__)
    options = parser.add_mutually_exclusive_group()
    options.add_argument('--extended',action='store_true')
    options.add_argument('--planning',action='store_true')
    args = parser.parse_args()
    run = extended if args.extended else planning if args.planning else study
    for row in run():
        print(json.dumps(row),flush=True)
