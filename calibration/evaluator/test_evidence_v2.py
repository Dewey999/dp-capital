"""Pure and mocked evidence study tests; no market or cloud calls."""
import unittest
from datetime import date, timedelta
from test_continuous import Bucket
from store import archive, write, load
from trial_budget import slot, next_trial_slot, legacy_inventory, LEDGER, PROTOCOL, CLAIMS
from evidence_v2 import maturity, same_basis, stamp, PANEL
from continuous import reserve


class EvidenceTests(unittest.TestCase):
    def test_trial_slots_preserve_legacy_spending_and_retry(self):
        a="cycles/a/t-2026-12-11/frozen.json"
        b="cycles/b/t-2027-05-11/frozen.json"
        self.assertEqual(slot({a:{"number":7}},b),1)
        self.assertEqual(slot({a:{"number":7},b:{"number":1}},b),1)
        self.assertEqual(slot({a:{"number":7},b:{"number":1}},"new"),2)
        with self.assertRaises(ValueError):slot({a:{"number":7},b:{"number":7}},"new")
        live,backup=Bucket(),Bucket()
        archive(live,backup,a,{"number":7})
        with self.assertRaises(RuntimeError):next_trial_slot(live,backup,b)
        archive(live,backup,LEDGER,{"protocol":PROTOCOL,"slots":legacy_inventory(live,backup)})
        self.assertEqual(next_trial_slot(live,backup,b),1)
        self.assertEqual(next_trial_slot(live,backup,b),1)
        self.assertEqual(load(live,CLAIMS+"1.json"),{"trial":b,"number":1})
        archive(live,backup,b,{"number":1,"numberProtocol":PROTOCOL})
        self.assertEqual(next_trial_slot(live,backup,"new"),2)
        write(live,"cycles/c/t-2027-06-01/frozen.json",{"number":8})
        with self.assertRaises(RuntimeError):next_trial_slot(live,backup,"later")

    def test_split_basis_consistency(self):
        raw={"a":{"c":100},"b":{"c":101}}
        adjusted={"a":{"c":50},"b":{"c":50.5}}
        self.assertTrue(same_basis(raw,adjusted,["a","b"],100))
        adjusted["b"]["c"]=101
        self.assertFalse(same_basis(raw,adjusted,["a","b"],100))
        self.assertFalse(same_basis(raw,raw,["a","b"],50))
        self.assertFalse(same_basis(raw,raw,["a","c"],100))

    def test_calendar_and_maturity(self):
        start=date(2026,12,7)
        sessions=[(start+timedelta(days=i)).isoformat() for i in range(80) if (start+timedelta(days=i)).weekday()<5]
        early=str(stamp("2026-12-24","13:00"))
        self.assertIn("13:00",early)
        l,s=maturity(sessions,sessions[0],0,sessions[1])
        self.assertEqual(set(l),{"1"})
        self.assertEqual(s,{})
        l,s=maturity(sessions,sessions[0],0,sessions[30])
        self.assertEqual(set(l),{"1","5","10","20"})
        self.assertEqual(set(s),{"4","7","14","30"})
        self.assertTrue(all(d>sessions[0] for dates in s.values() for d in dates))
        l,s=maturity(sessions,sessions[7],7,sessions[40])
        self.assertEqual(set(l),{"1","5"})
        self.assertEqual(set(s),{"4","7"})
        self.assertTrue(PANEL and all(not reserve(x) for x in PANEL))


if __name__=="__main__":unittest.main()
