"""Deterministic concurrency checks; no Firebase or network."""
import importlib.util
import os
from pathlib import Path
import threading
from concurrent.futures import ThreadPoolExecutor
import unittest
import sec_rtdb_gate as new
from test_sec_rtdb_gate import FakeDatabase,FakeRef,EPOCH,idle,VirtualClock

def load_previous():
    path=Path(os.environ.get("DP_PHASE5_GATE_SOURCE",Path(__file__).resolve().parent.parent/"fund-rate-phase5"/"sec_rtdb_gate.py"))
    if not path.exists():return None
    spec=importlib.util.spec_from_file_location("phase5_gate",path)
    module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)
    return module

def same_process_burst(module,n=16):
    db=FakeDatabase(idle());clock=VirtualClock()
    gate=module.DurableGate(module.RtdbLeaseStore(FakeRef(db),EPOCH),
        quiet_seconds=.25,clock=clock.now,sleep=clock.sleep)
    ready=threading.Event();finish=threading.Event();sends=[]
    def leader_op():
        sends.append("leader");ready.set()
        if not finish.wait(10):raise RuntimeError("test timed out")
        return "okay"
    def later():
        try:gate.run(lambda:sends.append("unwanted"));return "admitted"
        except module.GateUnavailable:return "busy"
    with ThreadPoolExecutor(max_workers=n) as pool:
        leader=pool.submit(gate.run,leader_op)
        try:
            if not ready.wait(5):raise RuntimeError("not admitted")
            results=[f.result(timeout=5) for f in [pool.submit(later) for _ in range(n-1)]]
        finally:finish.set()
        first=leader.result(timeout=5)
    return {"calls":n,"sends":len(sends),"busy":results.count("busy"),
        "transaction_callbacks":db.callbacks,"commits":db.commits,
        "idle":db.state==idle(),"leader":first}

class ProcessAdmission(unittest.TestCase):
    def test_local_contention_no_shared_requests_and_release(self):
        result=same_process_burst(new)
        self.assertEqual(result,{"calls":16,"sends":1,"busy":15,
            "transaction_callbacks":2,"commits":2,"idle":True,"leader":"okay"})
    def test_prior_baseline_exact_probe(self):
        old=load_previous()
        if old is None:self.skipTest("Phase5 archive not supplied")
        before=same_process_burst(old);after=same_process_burst(new)
        self.assertEqual(before["transaction_callbacks"],17)
        self.assertEqual(after["transaction_callbacks"],2)
        for key in before.keys()-{"transaction_callbacks"}:self.assertEqual(before[key],after[key])
        print("Same-worker overlapping calls: Phase5",before,"Phase6",after)
    def test_distinct_workers_still_use_shared_CAS(self):
        db=FakeDatabase(idle());clock=VirtualClock()
        a=new.DurableGate(new.RtdbLeaseStore(FakeRef(db),EPOCH),
            clock=clock.now,sleep=clock.sleep)
        b=new.DurableGate(new.RtdbLeaseStore(FakeRef(db),EPOCH),
            clock=clock.now,sleep=clock.sleep)
        def leader():
            with self.assertRaises(new.GateUnavailable):b.run(lambda:self.fail("bypass"))
            self.assertEqual(db.callbacks,2)
            return "a"
        self.assertEqual(a.run(leader),"a")
        self.assertEqual(b.run(lambda:"b"),"b")
        self.assertEqual(db.callbacks,5);self.assertEqual(db.commits,4)
    def test_local_lock_releases_after_failure_without_overriding_durable_hold(self):
        db=FakeDatabase(idle());clock=VirtualClock()
        gate=new.DurableGate(new.RtdbLeaseStore(FakeRef(db),EPOCH),
            clock=clock.now,sleep=clock.sleep)
        def fail():raise KeyboardInterrupt()
        with self.assertRaises(KeyboardInterrupt):gate.run(fail)
        self.assertEqual(db.state["state"],"held")
        before=db.callbacks
        with self.assertRaises(new.GateUnavailable):gate.run(lambda:self.fail("bypass"))
        self.assertEqual(db.callbacks,before+1) # local lock released but store denies
if __name__=="__main__":unittest.main()
