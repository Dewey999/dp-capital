import copy
import datetime
import json
import multiprocessing
import os
import sqlite3
import tempfile
import threading
import time
import unittest
import urllib.error
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

from sec_rtdb_gate import (ClosedTransportError, DurableGate, GateUnavailable,
    RtdbLeaseStore, SECNotFound, GATE_MODE, GATE_PATH, GATE_PROJECT, GATE_URL, GATE_AUTH_UID, _record,
    _retry_after, _shape, make_store)


EPOCH='a'*32
EPOCH2='b'*32
def idle(epoch=EPOCH):return _record(epoch,"idle")


class FakeDatabase:
    """Linearizable shared state, callback re-execution on version conflict.

    Test fake, explicitly not the Firebase SDK or a cloud connectivity test.
    """
    def __init__(self,current):
        self.state=copy.deepcopy(current);self.version=0
        self.lock=threading.Lock();self.commits=0;self.callbacks=0
    def set(self,record):
        with self.lock:self.state=copy.deepcopy(record);self.version+=1


class FakeRef:
    def __init__(self,db,*,conflicts=0,ambiguous_after_commit=False,
                 ambiguous_before_commit=False,wrong_return=False,skip_callback=False):
        self.db=db;self.conflicts=conflicts;self.ambiguous_after_commit=ambiguous_after_commit
        self.ambiguous_before_commit=ambiguous_before_commit;self.wrong_return=wrong_return
        self.skip_callback=skip_callback;self.txns=0

    def transaction(self,callback):
        self.txns+=1
        if self.ambiguous_before_commit:raise TimeoutError
        if self.skip_callback:return idle()
        while True:
            with self.db.lock:
                current=copy.deepcopy(self.db.state);version=self.db.version
                self.db.callbacks+=1
            proposed=callback(current)
            with self.db.lock:
                if self.conflicts:
                    self.conflicts-=1;self.db.version+=1
                if self.db.version!=version:continue
                self.db.state=copy.deepcopy(proposed);self.db.version+=1
                self.db.commits+=1
                if self.ambiguous_after_commit:raise TimeoutError
                if self.wrong_return:return idle()
                return copy.deepcopy(proposed)


class VirtualClock:
    def __init__(self):self.t=0
    def now(self):return self.t
    def sleep(self,n):self.t+=n


def gate(ref,epoch=EPOCH,clock=None,max_attempts=3):
    clock=clock or VirtualClock()
    return DurableGate(RtdbLeaseStore(ref,epoch,max_callback_attempts=max_attempts),
                       clock=clock.now,sleep=clock.sleep)


class StateTests(unittest.TestCase):
    def test_pure_callback_retries_exactly_one_http(self):
        db=FakeDatabase(idle());ref=FakeRef(db,conflicts=2);clock=VirtualClock();calls=[]
        value=gate(ref,clock=clock).run(lambda:(calls.append("http"),db.state["state"])[1])
        self.assertEqual(value,"held");self.assertEqual(calls,["http"])
        self.assertEqual(db.callbacks,4) # acquire 3 tries + release 1
        self.assertEqual(db.commits,2);self.assertEqual(db.state,idle())
        self.assertGreaterEqual(clock.t,.5)

    def test_conflict_retry_limit_no_http_no_bootstrap(self):
        db=FakeDatabase(idle());ref=FakeRef(db,conflicts=50)
        with self.assertRaises(GateUnavailable):gate(ref).run(lambda:self.fail("unconfirmed grant"))
        self.assertEqual(db.commits,0);self.assertEqual(db.callbacks,4);self.assertEqual(db.state,idle())

    def test_missing_halted_corrupt_foreign_epoch_never_grant(self):
        for record in (None,False,{},{"schema":1},_record(EPOCH,"halted"),
                       idle(EPOCH2),_record(EPOCH,"held",token="x"),
                       _record(EPOCH,"idle",user_data="not allowed"),{"schema":True,"state":"idle","epoch":EPOCH}):
            with self.subTest(record=record):
                db=FakeDatabase(record)
                with self.assertRaises(GateUnavailable):gate(FakeRef(db)).run(lambda:self.fail("invalid state"))
                self.assertEqual(db.state,record);self.assertEqual(db.commits,0)

    def test_uncertain_acquire_before_or_after_commit_no_send(self):
        for before in (True,False):
            db=FakeDatabase(idle())
            ref=FakeRef(db,ambiguous_before_commit=before,ambiguous_after_commit=not before)
            with self.assertRaises(GateUnavailable):gate(ref).run(lambda:self.fail("uncertain commit"))
            self.assertEqual(ref.txns,1)
            if before:self.assertEqual(db.state,idle())
            else:
                self.assertEqual(db.state["state"],"held")
                with self.assertRaises(GateUnavailable):gate(FakeRef(db)).run(lambda:self.fail("held by ambiguous op"))

    def test_wrong_return_no_send(self):
        db=FakeDatabase(idle())
        with self.assertRaises(GateUnavailable):gate(FakeRef(db,wrong_return=True)).run(lambda:self.fail("malformed commit confirmation"))
        self.assertEqual(db.state["state"],"held")
        db=FakeDatabase(idle())
        with self.assertRaises(GateUnavailable):gate(FakeRef(db,skip_callback=True)).run(lambda:self.fail("no transaction callback"))
        self.assertEqual(db.commits,0)

    def test_stale_token_and_epoch_cannot_release_or_pause(self):
        db=FakeDatabase(idle());store=RtdbLeaseStore(FakeRef(db),EPOCH)
        token=store.acquire()
        for action in (store.release,lambda x:store.pause(x,429,{})):
            with self.assertRaises(GateUnavailable):action("c"*32)
        self.assertEqual(db.state["token"],token)
        # Synthetic operator recovery after separate verified drain/quiet
        # (actual production recovery intentionally absent).
        db.set(idle(EPOCH2))
        with self.assertRaises(GateUnavailable):store.release(token)
        with self.assertRaises(GateUnavailable):store.pause(token,429,{})
        with self.assertRaises(GateUnavailable):store.acquire()
        self.assertEqual(db.state,idle(EPOCH2))

    def test_ambiguous_release_safe_after_quiet(self):
        for commit in (True,False):
            db=FakeDatabase(idle());ref=FakeRef(db);clock=VirtualClock()
            def http():
                ref.ambiguous_after_commit=commit;ref.ambiguous_before_commit=not commit
                return b"response"
            with self.assertRaises(GateUnavailable):gate(ref,clock=clock).run(http)
            self.assertGreaterEqual(clock.t,.5)
            self.assertEqual(db.state["state"],"idle" if commit else "held")
            if not commit:
                with self.assertRaises(GateUnavailable):gate(FakeRef(db)).run(lambda:self.fail("held"))
            else:self.assertEqual(gate(FakeRef(db)).run(lambda:b"next"),b"next")

    def test_global_denial_pause_no_auto_resume(self):
        for status in (403,429):
            db=FakeDatabase(idle());ref=FakeRef(db);clock=VirtualClock()
            def deny():raise urllib.error.HTTPError("https://data.sec.gov/",status,"denied",{"Retry-After":"1200"},None)
            with self.assertRaises(GateUnavailable):gate(ref,clock=clock).run(deny)
            self.assertEqual(db.state["state"],"paused");self.assertEqual(db.state["status"],status)
            self.assertEqual(db.state["minQuietSeconds"],1200)
            self.assertFalse(db.state["timingReviewRequired"])
            clock.t=1e8
            with self.assertRaises(GateUnavailable):gate(FakeRef(db),clock=clock).run(lambda:self.fail("auto unlock"))

    def test_ambiguous_pause_closed_before_or_after_commit(self):
        for commit in (True,False):
            db=FakeDatabase(idle());ref=FakeRef(db)
            def deny():
                ref.ambiguous_after_commit=commit;ref.ambiguous_before_commit=not commit
                raise urllib.error.HTTPError("https://data.sec.gov/",429,"denied",{},None)
            with self.assertRaises(GateUnavailable):gate(ref).run(deny)
            self.assertEqual(db.state["state"],"paused" if commit else "held")
            with self.assertRaises(GateUnavailable):gate(FakeRef(db)).run(lambda:self.fail("paused/held"))

    def test_retry_after_bound_and_uncertain_clock(self):
        self.assertEqual(_retry_after({}), (600,False))
        self.assertEqual(_retry_after({"Retry-After":"5"}),(600,False))
        self.assertEqual(_retry_after({"Retry-After":"1200"}),(1200,False))
        self.assertEqual(_retry_after({"Retry-After":"Sat, 01 Jan 2028 12:20:00 GMT","Date":"Sat, 01 Jan 2028 12:00:00 GMT"}),(1200,False))
        self.assertTrue(_retry_after({"Retry-After":"Sat, 01 Jan 2028 12:20:00 GMT"})[1])
        self.assertTrue(_retry_after({"Retry-After":"invalid"})[1])
        self.assertTrue(_retry_after({"Retry-After":"9"*100})[1])

    def test_timeout_and_interrupt_leave_held(self):
        for error in (TimeoutError,KeyboardInterrupt):
            db=FakeDatabase(idle())
            def fail():raise error
            with self.assertRaises(GateUnavailable if error is TimeoutError else KeyboardInterrupt):gate(FakeRef(db)).run(fail)
            self.assertEqual(db.state["state"],"held")
            with self.assertRaises(GateUnavailable):gate(FakeRef(db)).run(lambda:self.fail("uncertain previous request"))

    def test_interrupted_quiet_leaves_held(self):
        db=FakeDatabase(idle())
        def fail(n):raise KeyboardInterrupt
        g=DurableGate(RtdbLeaseStore(FakeRef(db),EPOCH),clock=lambda:0,sleep=fail)
        with self.assertRaises(KeyboardInterrupt):g.run(lambda:b"closed response")
        self.assertEqual(db.state["state"],"held")

    def test_explicit_closed_failure_releases_after_quiet(self):
        for closed in (ClosedTransportError("closed before oversize"),urllib.error.HTTPError("https://data.sec.gov/",404,"not found",{},None)):
            db=FakeDatabase(idle());clock=VirtualClock()
            def fail():raise closed
            with self.assertRaises(GateUnavailable):gate(FakeRef(db),clock=clock).run(fail)
            self.assertEqual(db.state,idle());self.assertGreaterEqual(clock.t,.5)

    def test_quieter_interval_option_global_four_starts_bound(self):
        db=FakeDatabase(idle());clock=VirtualClock()
        g=DurableGate(RtdbLeaseStore(FakeRef(db),EPOCH),quiet_seconds=.25,clock=clock.now,sleep=clock.sleep)
        starts=[]
        for _ in range(16):g.run(lambda:starts.append(clock.now()))
        self.assertEqual(starts,[i*.25 for i in range(16)])
        self.assertTrue(all(sum(t<=v<t+1 for v in starts)<=4 for t in starts))
        with self.assertRaises(GateUnavailable):DurableGate(RtdbLeaseStore(FakeRef(db),EPOCH),quiet_seconds=.24)
    def test_only_confirmed_closed_404_has_fallback_status(self):
        for status in (404,500,429):
            db=FakeDatabase(idle())
            def fail():raise urllib.error.HTTPError("https://www.sec.gov/",status,"mock",{},None)
            with self.assertRaises(GateUnavailable) as raised:gate(FakeRef(db)).run(fail)
            self.assertEqual(getattr(raised.exception,"http_status",None),404 if status==404 else None)
            self.assertEqual(isinstance(raised.exception,SECNotFound),status==404)
        db=FakeDatabase(idle());ref=FakeRef(db)
        def unknown_release():
            ref.ambiguous_before_commit=True
            raise urllib.error.HTTPError("https://www.sec.gov/",404,"mock",{},None)
        with self.assertRaises(GateUnavailable) as raised:gate(ref).run(unknown_release)
        self.assertIsNone(getattr(raised.exception,"http_status",None))
    def test_two_independent_clients_hold_through_quiet(self):
        db=FakeDatabase(idle());start=threading.Event();complete=threading.Event()
        quiet_started=threading.Event();quiet_end=threading.Event();clock=VirtualClock()
        def sleep(n):
            quiet_started.set();self.assertTrue(quiet_end.wait(2));clock.sleep(n)
        a=DurableGate(RtdbLeaseStore(FakeRef(db),EPOCH),clock=clock.now,sleep=sleep)
        b=gate(FakeRef(db));http_calls=[]
        def one():
            http_calls.append("A");start.set();self.assertTrue(complete.wait(2));return b"A"
        with ThreadPoolExecutor(max_workers=1) as pool:
            pending=pool.submit(a.run,one);self.assertTrue(start.wait(1))
            with self.assertRaises(GateUnavailable):b.run(lambda:self.fail("overlap during response"))
            complete.set();self.assertTrue(quiet_started.wait(1))
            with self.assertRaises(GateUnavailable):b.run(lambda:self.fail("overlap during quiet"))
            quiet_end.set();self.assertEqual(pending.result(2),b"A")
        self.assertEqual(b.run(lambda:b"B"),b"B")
        self.assertEqual(http_calls,["A"]);self.assertEqual(db.state,idle())

    def test_opt_in_strict_project_path(self):
        refs=[]
        class SDK:
            def reference(self,*args,**kwargs):
                refs.append((args,kwargs));return FakeRef(FakeDatabase(idle()))
        app=SimpleNamespace(project_id=GATE_PROJECT,options={"httpTimeout":2,"databaseURL":GATE_URL,"databaseAuthVariableOverride":{"uid":GATE_AUTH_UID}})
        for mode,epoch,target in (("off",EPOCH,app),(GATE_MODE,"invalid",app),(GATE_MODE,EPOCH,None),(GATE_MODE,EPOCH,SimpleNamespace(project_id="wrong")),
                                   (GATE_MODE,EPOCH,SimpleNamespace(project_id=GATE_PROJECT)),
                                   (GATE_MODE,EPOCH,SimpleNamespace(project_id=GATE_PROJECT,options={"httpTimeout":120}))):
            with self.assertRaises(GateUnavailable):make_store(mode=mode,epoch=epoch,db_module=SDK(),app=target)
        with patch.dict(os.environ,{"FIREBASE_DATABASE_EMULATOR_HOST":"localhost:9000"}):
            with self.assertRaises(GateUnavailable):make_store(mode=GATE_MODE,epoch=EPOCH,db_module=SDK(),app=app)
        self.assertEqual(refs,[])
        store=make_store(mode=GATE_MODE,epoch=EPOCH,db_module=SDK(),app=app)
        self.assertEqual(refs,[((GATE_PATH,),{"app":app,"url":GATE_URL})])
        self.assertTrue(isinstance(store,RtdbLeaseStore))

    def test_old_gated_epoch_blocks_but_direct_producer_limitation(self):
        db=FakeDatabase(idle(EPOCH2))
        old=gate(FakeRef(db),epoch=EPOCH)
        with self.assertRaises(GateUnavailable):old.run(lambda:self.fail("old gated revision bypass"))
        new=RtdbLeaseStore(FakeRef(db),EPOCH2);token=new.acquire()
        # A nonparticipating old producer is outside the proof. This fake
        # direct function intentionally does not call a network or SDK.
        outside_calls=[]
        outside_calls.append("ungated mock producer")
        self.assertEqual(db.state["state"],"held")
        self.assertEqual(outside_calls,["ungated mock producer"])
        new.release(token)


class SqliteRef:
    """Offline durable fake, SQLite transaction for actual process concurrency.

    Never recommended as deployment store, no new cloud service. It provides
    a local atomic-state stand-in for Firebase; not proof of RTDB availability.
    """
    def __init__(self,path):self.path=str(path)
    def transaction(self,callback):
        with sqlite3.connect(self.path,timeout=5) as conn:
            conn.execute("BEGIN IMMEDIATE")
            row=conn.execute("SELECT payload FROM gate WHERE id=1").fetchone()
            proposed=callback(json.loads(row[0]) if row else None)
            conn.execute("UPDATE gate SET payload=? WHERE id=1",(json.dumps(proposed),))
            conn.commit()
            return copy.deepcopy(proposed)


def _crash_worker(path,started,exit_now):
    g=DurableGate(RtdbLeaseStore(SqliteRef(path),EPOCH))
    def operation():
        started.set();exit_now.wait(5);os._exit(17)
    g.run(operation)


def _completed_worker(path,finished,signal,allow_quiet):
    def sleep(n):
        signal.set();allow_quiet.wait(5);time.sleep(n)
    g=DurableGate(RtdbLeaseStore(SqliteRef(path),EPOCH),sleep=sleep)
    def operation():finished.value=time.monotonic();return 1
    assert g.run(operation)==1


class RealProcess(unittest.TestCase):
    def test_nonexpiring_lease_survives_process_death(self):
        with tempfile.TemporaryDirectory() as td:
            path=Path(td)/"offline-test.sqlite"
            with sqlite3.connect(path) as conn:
                conn.execute("CREATE TABLE gate (id INTEGER PRIMARY KEY, payload TEXT)")
                conn.execute("INSERT INTO gate VALUES (1,?)",(json.dumps(idle()),))
            ctx=multiprocessing.get_context("spawn")
            started=ctx.Event();exit_now=ctx.Event()
            p=ctx.Process(target=_crash_worker,args=(str(path),started,exit_now))
            p.start()
            try:
                self.assertTrue(started.wait(5))
                with self.assertRaises(GateUnavailable):gate(SqliteRef(path)).run(lambda:self.fail("other process overlap"))
                exit_now.set();p.join(5)
                self.assertEqual(p.exitcode,17)
                with sqlite3.connect(path) as conn:record=json.loads(conn.execute("SELECT payload FROM gate WHERE id=1").fetchone()[0])
                self.assertEqual(record["state"],"held")
                # Abrupt process death must not free the lease.
                with self.assertRaises(GateUnavailable):gate(SqliteRef(path)).run(lambda:self.fail("auto crash unlock"))
            finally:
                exit_now.set()
                if p.is_alive():p.terminate();p.join(3)
    def test_post_response_spacing_across_processes(self):
        with tempfile.TemporaryDirectory() as td:
            path=Path(td)/"offline-test.sqlite"
            with sqlite3.connect(path) as conn:
                conn.execute("CREATE TABLE gate (id INTEGER PRIMARY KEY, payload TEXT)")
                conn.execute("INSERT INTO gate VALUES (1,?)",(json.dumps(idle()),))
            ctx=multiprocessing.get_context("spawn");finished=ctx.Value("d",0);signal=ctx.Event();allow_quiet=ctx.Event()
            p=ctx.Process(target=_completed_worker,args=(str(path),finished,signal,allow_quiet));p.start()
            try:
                self.assertTrue(signal.wait(5))
                with self.assertRaises(GateUnavailable):gate(SqliteRef(path)).run(lambda:self.fail("overlap during process quiet"))
                allow_quiet.set();p.join(5);self.assertEqual(p.exitcode,0)
                DurableGate(RtdbLeaseStore(SqliteRef(path),EPOCH)).run(
                    lambda:self.assertGreaterEqual(time.monotonic()-finished.value,.499))
            finally:
                allow_quiet.set()
                if p.is_alive():p.terminate();p.join(3)

if __name__=="__main__":unittest.main()
