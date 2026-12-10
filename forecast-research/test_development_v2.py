import unittest
import numpy as np
from development_v2 import distribution,priors,block_ci,split,CUTOFF
from datetime import date,timedelta

class DevelopmentTests(unittest.TestCase):
    def test_coherent_distribution(self):
        rows=[{"return":r,"threshold":.01,"ticker":"X","direction":d,"horizon":1,
               "garchVariance":.0004,"ewmaVariance":.0003,"features":{"historicalVol":.2}}
              for r,d in ((-.02,0),(0,1),(.02,2),(.04,2))]
        p,q=distribution(rows,rows,"garch")
        np.testing.assert_allclose(p.sum(axis=1),1)
        self.assertTrue(np.all(np.diff(q,axis=1)>=0))
        np.testing.assert_allclose(priors(rows,rows,True).sum(axis=1),1)
    def test_chronology(self):
        days=[(date(2022,1,1)+timedelta(days=i)).isoformat() for i in range(1200)]
        rows=[{"asof":days[i],"end":days[i+20]} for i in range(1180) if days[i+20]<CUTOFF]
        for tr,va in split(rows):
            self.assertLess(max(r["end"] for r in tr),min(r["asof"] for r in va))
            self.assertLess(max(r["end"] for r in va),CUTOFF)
    def test_block(self):
        items=[(str(i).zfill(4),.2) for i in range(100)]
        np.testing.assert_allclose(block_ci(items,20),[.2,.2])
if __name__=="__main__":unittest.main()
