"""Deterministic adversarial matrix on actual gate against local CAS stand-in.

No Firebase/SEC access. Matrix covers combinations of acquisition, response and
terminal commit failures, not a proof of all asynchronous schedules.
"""
from itertools import product
import urllib.error
import unittest
from sec_rtdb_gate import DurableGate, RtdbLeaseStore, GateUnavailable, SECNotFound, ClosedTransportError
from test_sec_rtdb_gate import FakeDatabase, FakeRef, VirtualClock, EPOCH, idle

FAULTS=("none","before","after","return-idle","conflicts-2","conflicts-3")
REPLIES=("ok","404","429","403","closed-large","timeout","interrupt")

def fault(ref,kind):
    ref.ambiguous_before_commit=kind=="before"
    ref.ambiguous_after_commit=kind=="after"
    ref.wrong_return=kind=="return-idle"
    ref.conflicts=2 if kind=="conflicts-2" else 3 if kind=="conflicts-3" else 0

def confirmed(kind):return kind in ("none","conflicts-2")

class Matrix(unittest.TestCase):
    def test_fault_matrix(self):
        sends=0;success=0;stuck=0;paused=0;final_idle=0;typed404=0
        for acquisition,reply,terminal in product(FAULTS,REPLIES,FAULTS):
            with self.subTest(acquisition=acquisition,reply=reply,terminal=terminal):
                db=FakeDatabase(idle());ref=FakeRef(db);clock=VirtualClock()
                fault(ref,acquisition)
                g=DurableGate(RtdbLeaseStore(ref,EPOCH),clock=clock.now,sleep=clock.sleep,quiet_seconds=.25)
                n=[]
                def op():
                    n.append("send")
                    self.assertEqual(db.state["state"],"held")
                    fault(ref,terminal)
                    if reply=="ok":return b"ok"
                    if reply in ("404","429","403"):
                        raise urllib.error.HTTPError("https://data.sec.gov",int(reply),"synthetic",{"Retry-After":"1200"},None)
                    if reply=="closed-large":raise ClosedTransportError("closed")
                    if reply=="timeout":raise TimeoutError()
                    raise KeyboardInterrupt()
                result=None;err=None
                try:result=g.run(op)
                except (GateUnavailable,KeyboardInterrupt) as exc:err=exc
                # Independent expectation from admitted commit/terminal semantics.
                admitted=confirmed(acquisition)
                self.assertEqual(len(n),int(admitted))
                sends+=len(n)
                if not admitted:
                    expected="held" if acquisition in ("after","return-idle") else "idle"
                elif reply in ("timeout","interrupt"):
                    expected="held"
                else:
                    transition_commits=terminal in ("none","after","return-idle","conflicts-2")
                    expected=("paused" if reply in ("403","429") else "idle") if transition_commits else "held"
                self.assertEqual(db.state["state"],expected)
                release_confirmed=confirmed(terminal) or terminal=="return-idle"
                self.assertEqual(result==b"ok",admitted and reply=="ok" and release_confirmed)
                self.assertEqual(isinstance(err,SECNotFound),admitted and reply=="404" and release_confirmed)
                if admitted and reply in ("404","ok","closed-large"):self.assertGreaterEqual(clock.t,.25)
                if expected=="paused":
                    self.assertEqual(db.state["minQuietSeconds"],1200);paused+=1
                elif expected=="held":stuck+=1
                else:final_idle+=1
                # New independently constructed worker: never send if held or paused;
                # availability resumes only at genuinely idle state.
                next_gate=DurableGate(RtdbLeaseStore(FakeRef(db),EPOCH),clock=clock.now,sleep=clock.sleep,quiet_seconds=.25)
                if expected=="idle":
                    self.assertEqual(next_gate.run(lambda:"next"),"next")
                else:
                    with self.assertRaises(GateUnavailable):next_gate.run(lambda:self.fail("unsafe successor"))
                success+=int(result==b"ok");typed404+=int(isinstance(err,SECNotFound))
        print("fault matrix cases",len(FAULTS)*len(REPLIES)*len(FAULTS),
            "initial sends",sends,"successful initial replies",success,
            "typed404",typed404,"final idle",final_idle,"durable held",stuck,"durable paused",paused)


class ValueETagABA(unittest.TestCase):
    """Deliberately weaker value-equality CAS stand-in, not SDK implementation."""
    def test_stale_idle_snapshot_after_full_cycle_still_respects_quiet(self):
        import copy
        db=FakeDatabase(idle());clock=VirtualClock();sends=[]
        other=DurableGate(RtdbLeaseStore(FakeRef(db),EPOCH),
            clock=clock.now,sleep=clock.sleep,quiet_seconds=.25)
        class StaleRead:
            def __init__(self):self.first=True
            def transaction(self,callback):
                snapshot=copy.deepcopy(db.state);proposed=callback(snapshot)
                if self.first:
                    self.first=False
                    other.run(lambda:sends.append(clock.now()))
                if db.state!=snapshot:raise RuntimeError("ETag mismatch")
                db.set(proposed);return copy.deepcopy(proposed)
        first=DurableGate(RtdbLeaseStore(StaleRead(),EPOCH),clock=clock.now,sleep=clock.sleep,quiet_seconds=.25)
        first.run(lambda:sends.append(clock.now()))
        self.assertEqual(sends,[0,.25]);self.assertEqual(db.state,idle())
    def test_stale_idle_snapshot_after_deny_cannot_commit(self):
        import copy
        db=FakeDatabase(idle());clock=VirtualClock();sends=[]
        other=DurableGate(RtdbLeaseStore(FakeRef(db),EPOCH),
            clock=clock.now,sleep=clock.sleep,quiet_seconds=.25)
        def deny():raise urllib.error.HTTPError("https://data.sec.gov",429,"synthetic",{},None)
        testcase=self
        class StaleRead:
            def transaction(self,callback):
                snapshot=copy.deepcopy(db.state);proposed=callback(snapshot)
                with testcase.assertRaises(GateUnavailable):other.run(deny)
                if db.state!=snapshot:raise RuntimeError("ETag mismatch")
                db.set(proposed);return copy.deepcopy(proposed)
        ref=StaleRead()
        first=DurableGate(RtdbLeaseStore(ref,EPOCH),clock=clock.now,sleep=clock.sleep,quiet_seconds=.25)
        with self.assertRaises(GateUnavailable):first.run(lambda:sends.append(clock.now()))
        self.assertEqual(sends,[]);self.assertEqual(db.state["state"],"paused")
    def test_no_fairness_claim_sequential_winner_can_starve_competitor(self):
        db=FakeDatabase(idle());clock=VirtualClock();busy=0;winner=0
        a=DurableGate(RtdbLeaseStore(FakeRef(db),EPOCH),clock=clock.now,sleep=clock.sleep,quiet_seconds=.25)
        b=DurableGate(RtdbLeaseStore(FakeRef(db),EPOCH),clock=clock.now,sleep=clock.sleep,quiet_seconds=.25)
        for _ in range(16):
            def during():
                nonlocal busy
                with self.assertRaises(GateUnavailable):
                    b.run(lambda:self.fail("overlap"))
                busy+=1
            a.run(during);winner+=1
        self.assertEqual((winner,busy),(16,16))
        self.assertEqual(b.run(lambda:"manual later"),"manual later")

class DuplicateCooldown(unittest.TestCase):
    def test_duplicate_retry_after_or_date_requires_manual_timing_review(self):
        from email.message import Message
        from sec_rtdb_gate import _retry_after, _MAX_SAFE_SECONDS
        for pairs in (
            (("Retry-After","10"),("Retry-After","3600")),
            (("Retry-After","3600"),("Retry-After","10")),
            (("Date","Sat, 01 Jan 2028 12:20:00 GMT"),
             ("Date","Sat, 01 Jan 2028 12:00:00 GMT"),
             ("Retry-After","Sat, 01 Jan 2028 12:30:00 GMT"))):
            headers=Message()
            for k,v in pairs:headers.add_header(k,v)
            self.assertEqual(_retry_after(headers),(_MAX_SAFE_SECONDS,True))
            db=FakeDatabase(idle());clock=VirtualClock()
            g=DurableGate(RtdbLeaseStore(FakeRef(db),EPOCH),clock=clock.now,sleep=clock.sleep)
            def deny():raise urllib.error.HTTPError("https://data.sec.gov",429,"synthetic",headers,None)
            with self.assertRaises(GateUnavailable):g.run(deny)
            self.assertEqual(db.state["minQuietSeconds"],_MAX_SAFE_SECONDS)
            self.assertTrue(db.state["timingReviewRequired"])
    def test_singletons_unchanged(self):
        from email.message import Message
        from sec_rtdb_gate import _retry_after
        headers=Message();headers.add_header("Retry-After","1200")
        self.assertEqual(_retry_after(headers),(1200,False))

if __name__=="__main__":unittest.main()
