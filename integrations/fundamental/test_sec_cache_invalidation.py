import threading
import unittest
from concurrent.futures import ThreadPoolExecutor
from sec_reliability import SingleFlight

class Invalidation(unittest.TestCase):
    def test_exact_key_only_no_network(self):
        c=SingleFlight();k=("sec-directory",);other=("some-other-key",)
        c.get(k,30,lambda:{"XOM":1})
        c.get(other,30,lambda:{"other":True})
        c.invalidate(k)
        self.assertEqual(c.stats()["entries"],1)
        self.assertEqual(c.get(other,30,lambda:self.fail("other key discarded")),{"other":True})
        self.assertEqual(c.get(k,30,lambda:{"XOM":2}),{"XOM":2})
    def test_active_flight_not_canceled_and_not_recached(self):
        c=SingleFlight();key=("sec-directory",);start=threading.Event();finish=threading.Event();calls=[]
        def load():
            calls.append("leader");start.set();self.assertTrue(finish.wait(2));return {"XOM":1}
        with ThreadPoolExecutor(max_workers=2) as pool:
            leader=pool.submit(c.get,key,30,load);self.assertTrue(start.wait(1))
            c.invalidate(key)
            self.assertEqual(c.stats()["inflight"],1)
            entered=threading.Event()
            done=c._flights[key].done
            original_wait=done.wait
            def observed_wait(timeout=None):
                entered.set()
                return original_wait(timeout)
            done.wait=observed_wait
            follower=pool.submit(c.get,key,30,lambda:self.fail("unexpected takeover"))
            self.assertTrue(entered.wait(1))
            finish.set()
            self.assertEqual(leader.result(2),{"XOM":1})
            self.assertEqual(follower.result(2),{"XOM":1})
        self.assertEqual(calls,["leader"])
        self.assertEqual(c.stats()["entries"],0)
        self.assertEqual(c.get(key,30,lambda:{"XOM":2}),{"XOM":2})
if __name__=="__main__":unittest.main()
