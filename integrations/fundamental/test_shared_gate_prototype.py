import threading
import time
import unittest
import urllib.error
from shared_gate_prototype import SharedGate, GateUnavailable

class AtomicMemoryStore:
    """Linearizable fake; not a Firebase or multi-process cloud proof."""
    def __init__(self):
        self.lock=threading.Lock();self.token=None
    def try_acquire(self,token):
        with self.lock:
            if self.token is not None:return False
            self.token=token;return True
    def release(self,token):
        with self.lock:
            if token!=self.token:return False
            self.token=None;return True

class Design(unittest.TestCase):
    def test_two_clients_serialize_with_quiet_interval(self):
        store=AtomicMemoryStore();a=SharedGate(store,interval=.03);b=SharedGate(store,interval=.03)
        started=threading.Event();release=threading.Event();finished=[]
        def op():
            started.set();release.wait(1);finished.append(time.monotonic());return 1
        t=threading.Thread(target=lambda:a.run(op));t.start();self.assertTrue(started.wait(1))
        with self.assertRaises(GateUnavailable):b.run(lambda:self.fail("concurrent network call"))
        release.set();t.join(1);self.assertFalse(t.is_alive())
        b.run(lambda:self.assertGreaterEqual(time.monotonic()-finished[0],.029))
    def test_ambiguous_acquire_no_network(self):
        class Ambiguous(AtomicMemoryStore):
            def try_acquire(self,token):
                super().try_acquire(token);raise TimeoutError
        store=Ambiguous()
        with self.assertRaises(GateUnavailable):SharedGate(store).run(lambda:self.fail("ambiguous grant"))
        self.assertIsNotNone(store.token)
    def test_denial_global_pause(self):
        store=AtomicMemoryStore()
        def deny():raise urllib.error.HTTPError("https://data.sec.gov/",429,"limited",{},None)
        with self.assertRaises(GateUnavailable):SharedGate(store).run(deny)
        with self.assertRaises(GateUnavailable):SharedGate(store).run(lambda:self.fail("global pause bypass"))
    def test_abrupt_exit_holds_lease(self):
        store=AtomicMemoryStore()
        def stop():raise KeyboardInterrupt
        with self.assertRaises(KeyboardInterrupt):SharedGate(store).run(stop)
        with self.assertRaises(GateUnavailable):SharedGate(store).run(lambda:self.fail("held lease bypass"))
if __name__=="__main__":unittest.main()
