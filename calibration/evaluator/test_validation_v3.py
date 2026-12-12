import json
from pathlib import Path
import unittest
from validation_v3 import analyze


class CrossedTests(unittest.TestCase):
    def test_order_pairing_and_block_coverage(self):
        pairs = [dict(symbol=str(i),block=b,production=.2,candidate=.2+.01*i-.03*b)
                 for i in range(5) for b in range(18)]
        r = analyze(pairs)
        self.assertEqual(r, analyze(list(reversed(pairs))))
        self.assertFalse(r['releaseEligible'])
        self.assertEqual(r['alpha'],.0125)
        self.assertEqual(analyze(pairs,2,3000)['alpha'],.025/6)
        for invalid in (pairs+pairs[:1], [x for x in pairs if x['block']!=8]):
            with self.assertRaises(ValueError):
                analyze(invalid)

    def test_independent_study_never_authorizes_release(self):
        file = Path(__file__).resolve().parents[1]/'validation-v3-results.jsonl'
        rows = [json.loads(s) for s in file.read_text().splitlines()]
        self.assertEqual(len(rows),6)
        for r in rows:
            self.assertGreaterEqual(r['n'],10000)
            self.assertFalse(r['releaseEligible'])
            self.assertEqual(r['passed'],r['sizeUpper']<=.0125 and r['powerLower']>=.8)
        self.assertFalse(all(r['passed'] for r in rows))
