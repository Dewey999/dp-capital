from hashlib import sha256
import json
from pathlib import Path
import unittest

import numpy as np
from scipy.stats import norm
from validation_candidate_v2 import lower_bound
from validation_v3 import benchmark_mask
import validation_v4 as v

ROOT = Path(__file__).resolve().parents[1]


class PowerTests(unittest.TestCase):
    def test_preserve_benchmark(self):
        self.assertEqual(sha256((ROOT/'evaluator/validation_v3.py').read_bytes()).hexdigest(),
                         '03848dde17490645edaffed77dc5e43612b2ec1a3bec9b14f4c728b2e783aecd')
        self.assertEqual(sha256((ROOT/'validation-v3-results.jsonl').read_bytes()).hexdigest(),
                         'bcac0ebfda566622c37078971bd75eb094fba164cd1ac3c7752bde2490c7f74e')
        np.testing.assert_array_equal(v.coverage(v.SHORT),benchmark_mask())

    def test_compare_legacy(self):
        x = np.random.default_rng(15).normal(size=(6,*v.SHORT))
        mask = benchmark_mask()
        for a,b in zip(x,v.v2_scores(x,mask)):
            rows = [dict(symbol=str(i),block=int(j),delta=a[i,j]) for i,j in np.argwhere(mask)]
            self.assertAlmostEqual(b,lower_bound(rows)['lower'])

    def test_exact_variance_and_whitening(self):
        mask = v.coverage(v.SHORT)
        w = mask/mask.sum(0)
        lag = np.abs(np.subtract.outer(np.arange(18),np.arange(18)))
        cov = .01*(w.T@w+np.diag(1/mask.sum(0))+.8**lag/.36)
        transform,direction = v.whiten()
        np.testing.assert_allclose(transform@cov@transform.T,np.eye(18),atol=1e-12)
        self.assertAlmostEqual(direction@direction,1)
        mask = v.coverage(v.LONG)
        b = mask.sum(0)/mask.sum()
        s = mask.sum(1)/mask.sum()
        # Independent derivation via coefficients of the innovations.
        for i in reversed(range(len(b)-1)):
            b[i] += .8*b[i+1]
        b[0] /= .6
        self.assertAlmostEqual(v.long_se()**2,.01*(s@s+b@b+1/mask.sum()))

    def test_signal_monotonicity_and_no_release(self):
        x = np.random.default_rng(4).normal(0,.15,(500,18))
        self.assertTrue(np.all(v.statistic(x+.075)>=v.statistic(x)-1e-12))
        for shape in (v.SHORT,v.LONG):
            a = np.where(v.coverage(shape),v.MARGIN,np.nan)
            r = v.analyze(a)
            self.assertAlmostEqual(r['score'],0)
            self.assertFalse(r['releaseEligible'])
            self.assertIsNone(r['calibratedLower'])
            for invalid in (np.nan, np.inf):
                a[0,1] = invalid
                with self.assertRaises(ValueError):
                    v.analyze(a)
            with self.assertRaises(ValueError):
                v.analyze(a[:,:-1])

    def test_reproducible_scores(self):
        r = np.random.default_rng(99)
        shock = v.noise(r,(1,18),True)
        shock[:,0] /= .6
        for j in range(1,18):
            shock[:,j] += .8*shock[:,j-1]
        x = v.noise(r,(30,1),True)+shock+v.noise(r,(30,18),True)
        s = v.short_trials(.8,True,99,1)
        for i,effect in enumerate([v.MARGIN,v.EFFECT]):
            panel = np.where(benchmark_mask(),x+effect,np.nan)
            self.assertAlmostEqual(v.analyze(panel)['score'],s[i,0])

    def test_study_gates(self):
        for name,size in [('short',16),('extended',6)]:
            file = ROOT/f'validation-v4-{name}.jsonl'
            rows = [json.loads(s) for s in file.read_text().splitlines()]
            self.assertEqual(len(rows),size)
            self.assertEqual(len({r['seed'] for r in rows}),size)
            for row in rows:
                r = row.get('v4',row)
                self.assertFalse(r['releaseEligible'])
                self.assertGreaterEqual(r['n'],10000)
                self.assertEqual(r['passed'],r['sizeUpper']<=v.ALPHA and r['powerLower']>=.8)
                if name=='short':
                    self.assertFalse(r['passed'])
                else:
                    se = v.long_se()
                    if row['rho']==.8 and not row['heavy']:
                        expected = norm.sf(norm.isf(.008)-(v.EFFECT-v.MARGIN)/se)
                        self.assertLess(abs(r['powerHits']/r['n']-expected),.02)

    def test_known_covariance_planning_limits(self):
        rows = list(v.planning())
        self.assertAlmostEqual(rows[-1]['knownCovariancePower'],.067714,places=5)
        self.assertGreater(rows[-1]['effectFor80'],.30)
        self.assertTrue(all(r['knownCovariancePower']<.8 for r in rows))

    def test_paired_result_integrity(self):
        rows = [json.loads(s) for s in (ROOT/'validation-v4-short.jsonl').read_text().splitlines()]
        self.assertEqual(len({r['critical'] for r in rows}),1)
        self.assertEqual(len({r['legacyCritical'] for r in rows}),1)
        for r in rows:
            if 'v3' not in r:
                continue
            self.assertEqual(r['v3']['n'],r['v4']['n'])
            self.assertEqual(r['paired']['newOnly']-r['paired']['oldOnly'],
                             r['v4']['powerHits']-r['v3']['powerHits'])
