#!/usr/bin/env python3
"""Small independent, deterministic checks. Invoke with python3 -B test_archive.py from this directory."""
import copy, unittest
import audit_archive as a

class Reviewer(unittest.TestCase):
    def test_duplicate_missing_failed_and_unrecognized_fail_closed(self):
        A={"block":2,"kind":"AB","arm":"a","exit":0,"valid":True,"page":{}}
        B={**A,"arm":"b"}
        self.assertEqual(a.paired([A,B],"AB",("a","b")), [({}, {})])
        for records in ([A,A,B],[A],[A,{**B,"valid":False}],[A,{**B,"exit":1}],[A,{**B,"arm":"x"}]):
            with self.subTest(records=records),self.assertRaises(ValueError): a.paired(records,"AB",("a","b"))
    def test_nearest_rank_small_sample_gate(self):
        self.assertEqual(a.desc([x for x in range(1,21)])["p95Ms"],19)
        self.assertIsNone(a.desc([1]*19)["p95Ms"])
        self.assertIsNone(a.desc([1]*99)["p99Ms"])
        self.assertEqual(a.desc(list(range(1,101)))["p99Ms"],99)
    def test_control_fails_on_changed_financial_string_even_if_self_consistent(self):
        cycle=dict(trusted=True,fromClosed=True,visibility="visible",domMs=3,handlerMs=4,firstReadyRafMs=8,secondReadyRafMs=16)
        p=dict(cycles=[cycle]*10,requests=[1,1],pageErrors=[],retained={"expected":a.EXPECTED,"expectedChart":"Revenue · quarterly · USD"})
        bad=copy.deepcopy(p);bad["retained"]["expected"]=bad["retained"]["expected"].replace("$62B","$61B")
        self.assertEqual(a.fi([(p,p),(p,p)])["empiricalP95DeltaMs"],0)
        with self.assertRaises(ValueError): a.fi([(p,bad),(p,p)])
    def test_percentile_delta_resamples_complete_page_pairs(self):
        pairs=[([1]*10,[2]*10),([1]*10,[200]*10)]
        self.assertEqual(a.quantile_delta(pairs,.95),199)
        self.assertEqual(a.quantile_delta(pairs[:1],.95),1)
if __name__=="__main__": unittest.main(verbosity=2)

