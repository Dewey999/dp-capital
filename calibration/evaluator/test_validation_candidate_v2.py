import random
import unittest
import numpy as np
from validation_candidate_v2 import lower_bound


def panel(seed, effect=0., unequal=False, symbol_scale=0., block_scale=0., rho=0.):
    rng=np.random.default_rng(seed)
    n,m=30,18
    symbols=rng.normal(0,symbol_scale,n)
    shocks=rng.normal(0,block_scale,m)
    if rho:
        shocks[0]/=np.sqrt(1-rho*rho)
        for j in range(1,m):
            shocks[j]+=rho*shocks[j-1]
    errors=rng.normal(0,.1,(n,m))
    return [{"symbol":f"S{i:02d}","block":j,"delta":float(effect+symbols[i]+shocks[j]+errors[i,j])}
            for i in range(n) for j in range(m)
            if not unequal or (i+j)%5!=0 and (i%3!=0 or j<9)]


class CandidateTests(unittest.TestCase):
    def test_permutation_invariance(self):
        rows=panel(9,.05,True,.1,.1,.5)
        expected=lower_bound(rows)
        for seed in range(20):
            shuffled=list(rows)
            random.Random(seed).shuffle(shuffled)
            self.assertEqual(lower_bound(shuffled),expected)

    def test_estimator_and_errors(self):
        rows=[{"symbol":str(i),"block":j,"delta":.08} for i in range(3) for j in range(3)]
        self.assertAlmostEqual(lower_bound(rows)["lower"],.08)
        self.assertEqual(lower_bound(rows,2)["alpha"],.025/6)
        self.assertIsNone(lower_bound(rows[:3]))
        with self.assertRaises(ValueError):
            lower_bound(rows+rows[:1])

    def test_null_simulations_diagnostic(self):
        # Development diagnostic, not independent release proof. Same fixed
        # designs/seed on every run; generous stop threshold detects severe
        # anti-conservatism rather than claiming exact nominal coverage.
        for name,params in [
            ("independent",{}),
            ("symbol",{"symbol_scale":.1}),
            ("common shocks",{"block_scale":.1}),
            ("crossed unequal",{"symbol_scale":.1,"block_scale":.1,"unequal":True}),
            ("serial shocks",{"symbol_scale":.1,"block_scale":.1,"rho":.5,"unequal":True}),
        ]:
            with self.subTest(name=name):
                runs=500
                rejected=sum(lower_bound(panel(seed,**params))["lower"]>0 for seed in range(runs))
                print(f"candidate null: {name}: {rejected}/{runs}")
                self.assertLessEqual(rejected,25)


if __name__=="__main__":
    unittest.main()
