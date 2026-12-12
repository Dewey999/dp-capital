import random
import unittest
from test_validation_candidate_v2 import panel
from validation_sensitivity_v2 import sensitivity


class SensitivityTests(unittest.TestCase):
    def test_order_and_fail_closed(self):
        rows=panel(39179,.08,True,.1,.1,.5)
        original=sensitivity(rows)
        random.Random(887).shuffle(rows)
        self.assertEqual(sensitivity(rows),original)
        self.assertFalse(original["releaseEligible"])
        self.assertEqual(original["scenarios"][0]["effectiveBlocks"],6)
        self.assertEqual(original["scenarios"][1]["effectiveBlocks"],2)
        self.assertIsNone(original["scenarios"][1]["lower"])

    def test_precision_stress(self):
        rows=[{"symbol":str(i),"block":j,"delta":.08}
              for i in range(30) for j in range(90)]
        result=sensitivity(rows)
        for scenario in result["scenarios"]:
            self.assertAlmostEqual(scenario["lower"],.08)
            self.assertTrue(scenario["adequate"])
        self.assertFalse(result["releaseEligible"])


if __name__=="__main__":
    unittest.main()
