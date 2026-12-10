import unittest
import numpy as np
from datetime import date,timedelta
from evaluate import partitions,calibrated,temperature,metrics,evaluate

class Tests(unittest.TestCase):
    def test_purge(self):
        days=[(date(2020,1,1)+timedelta(days=i)).isoformat() for i in range(500)]
        rows=[{"asof":days[i],"end":days[i+20]} for i in range(480)]
        folds,tr,ca,te,cuts=partitions(rows)
        for a,b in [*folds,(tr,ca),(ca,te)]:
            self.assertLess(max(rows[i]["end"] for i in a),min(rows[i]["asof"] for i in b))
    def test_calibration(self):
        p=np.array([[.7,.2,.1],[.1,.7,.2],[.1,.2,.7]])
        y=np.arange(3)
        t=temperature(p,y,np.arange(3))
        q=calibrated(p,t)
        np.testing.assert_allclose(q.sum(axis=1),1)
        self.assertLessEqual(metrics(y,q,np.arange(3))["logLoss"],metrics(y,p,np.arange(3))["logLoss"]+1e-8)
    def test_end_to_end_synthetic(self):
        rng=np.random.default_rng(14)
        days=[(date(2020,1,1)+timedelta(days=i)).isoformat() for i in range(601)]
        rows=[]
        for i in range(600):
            for j in range(3):
                x=float(rng.normal());r=.01*x+float(rng.normal(scale=.008))
                y=2 if r>.004 else 0 if r<-.004 else 1
                rows.append({"asof":days[i],"end":days[i+1],"ticker":str(j),"features":{"x":x,"historicalVol":.2},
                    "direction":y,"return":r,"variance":r*r,"horizon":1,"garchVariance":.0002,
                    "ewmaVariance":.00018,"supportBreak":int(x<0),"resistanceBreak":int(x>0)})
        result=evaluate(rows)
        self.assertEqual(result["direction"]["status"],"Research Only")
        self.assertGreater(result["direction"]["test"]["n"],100)
        self.assertEqual(result["price"]["status"],"Research Only")
        self.assertGreater(result["price"]["test"]["width"],0)
        self.assertEqual(result["support"]["status"],"Research Only")
        self.assertEqual(result["volatility"]["status"],"Research Only")
if __name__=="__main__":unittest.main()
