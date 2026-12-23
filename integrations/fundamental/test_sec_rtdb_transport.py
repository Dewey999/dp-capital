import os
import urllib.error
import unittest
from unittest.mock import patch
from sec_rtdb_gate import DurableGate, GateUnavailable, RtdbLeaseStore
from sec_rtdb_transport import GateTransport
from test_sec_rtdb_gate import EPOCH, FakeDatabase, FakeRef, VirtualClock, idle
from sec_reliability import SECUnavailable

JSON_PATH="/api/xbrl/companyfacts/CIK0001045810.json"
XML_PATH="/Archives/edgar/data/1045810/000104581026000001/test.xml"
class FakeResponse:
    def __init__(self,body,read_error=None):
        self.body=body;self.closed=False;self.read_error=read_error
    def __enter__(self):return self
    def __exit__(self,*args):self.closed=True
    def read(self,n):
        if self.read_error:raise self.read_error
        return self.body[:n]

class FakeOpener:
    def __init__(self,outputs,db):
        self.outputs=list(outputs);self.db=db;self.calls=[]
    def open(self,request,timeout):
        if self.db.state["state"]!="held":raise AssertionError("network without held lease")
        self.calls.append((request.full_url,timeout,request.get_header("User-agent")))
        output=self.outputs.pop(0)
        if isinstance(output,Exception):raise output
        return output

class Transport(unittest.TestCase):
    def setUp(self):
        self.contact=patch.dict(os.environ,{"DP_CAPITAL_SEC_CONTACT":"test@example.invalid"});self.contact.start()
        self.addCleanup(self.contact.stop)
    def build(self,outputs,**kw):
        db=FakeDatabase(idle());clock=VirtualClock();ref=FakeRef(db)
        opener=FakeOpener(outputs,db)
        def sleep(n):
            self.assertEqual(db.state["state"],"held")
            if outputs and isinstance(outputs[0],FakeResponse):
                self.assertTrue(outputs[0].closed)
            clock.sleep(n)
        gate=DurableGate(RtdbLeaseStore(ref,EPOCH),clock=clock.now,sleep=sleep)
        return GateTransport(gate,opener=opener,**kw),db,opener,clock

    def test_json_and_xml_use_one_shared_gate_and_exactly_one_send(self):
        a=FakeResponse(b'{"cik":1045810}');b=FakeResponse(b"<form4/>")
        tr,db,opener,clock=self.build([a,b])
        self.assertEqual(tr.request_json("https://data.sec.gov",JSON_PATH),{"cik":1045810})
        self.assertEqual(tr.request_bytes(XML_PATH),b"<form4/>")
        self.assertEqual(len(opener.calls),2);self.assertEqual(db.state,idle())
        self.assertGreaterEqual(clock.t,1.0);self.assertTrue(a.closed and b.closed)

    def test_json_parser_error_after_unlock_avoids_unnecessary_pause(self):
        a=FakeResponse(b"{bad");b=FakeResponse(b'{"ok":true}')
        tr,db,opener,clock=self.build([a,b])
        with self.assertRaises(GateUnavailable):tr.request_json("https://data.sec.gov",JSON_PATH)
        self.assertEqual(db.state,idle());self.assertTrue(a.closed)
        self.assertEqual(tr.request_json("https://data.sec.gov",JSON_PATH),{"ok":True})
        self.assertEqual(len(opener.calls),2)

    def test_oversized_closed_response_does_not_strand_gate(self):
        a=FakeResponse(b"123456789")
        tr,db,opener,clock=self.build([a],filing_cap=4)
        with self.assertRaises(GateUnavailable):tr.request_bytes(XML_PATH)
        self.assertTrue(a.closed);self.assertEqual(db.state,idle());self.assertGreaterEqual(clock.t,.5)
        self.assertEqual(len(opener.calls),1)

    def test_timeout_keeps_gate_held_and_no_second_send(self):
        a=FakeResponse(b"",read_error=TimeoutError())
        tr,db,opener,clock=self.build([a])
        with self.assertRaises(GateUnavailable):tr.request_bytes(XML_PATH)
        self.assertEqual(db.state["state"],"held")
        with self.assertRaises(GateUnavailable):tr.request_json("https://data.sec.gov",JSON_PATH)
        self.assertEqual(len(opener.calls),1)

    def test_denial_pauses_and_no_other_host_send(self):
        denied=urllib.error.HTTPError("https://data.sec.gov",429,"limited",{"Retry-After":"900"},None)
        tr,db,opener,clock=self.build([denied])
        with self.assertRaises(GateUnavailable):tr.request_json("https://data.sec.gov",JSON_PATH)
        self.assertEqual(db.state["state"],"paused");self.assertEqual(db.state["minQuietSeconds"],900)
        with self.assertRaises(GateUnavailable):tr.request_bytes(XML_PATH)
        self.assertEqual(len(opener.calls),1)

    def test_invalid_config_or_contact_does_not_touch_store(self):
        tr,db,opener,clock=self.build([])
        with self.assertRaises(ValueError):tr.request_json("https://example.invalid",JSON_PATH)
        with patch.dict(os.environ,{"DP_CAPITAL_SEC_CONTACT":""}):
            with self.assertRaises(SECUnavailable):tr.request_json("https://data.sec.gov",JSON_PATH)
        self.assertEqual(db.commits,0);self.assertEqual(db.callbacks,0);self.assertEqual(opener.calls,[])
        with self.assertRaises(GateUnavailable):GateTransport(None)

if __name__=="__main__":unittest.main()
