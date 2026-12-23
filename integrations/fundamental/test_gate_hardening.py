import io, os, unittest, urllib.error
from types import SimpleNamespace
from unittest.mock import patch
from sec_rtdb_gate import (GATE_MODE,GATE_URL,GATE_PROJECT,GATE_AUTH_UID,
                           make_store,GateUnavailable)
from test_sec_rtdb_gate import FakeRef,FakeDatabase,EPOCH,idle
from sec_reliability import LocalGovernor,SECUnavailable


class LocalHTTPErrorClosure(unittest.TestCase):
    def test_confirmed_error_closes_body_before_next_request(self):
        for code in (404,429):
            with self.subTest(code=code):
                body=io.BytesIO(b"error")
                governor=LocalGovernor(interval=.001,max_wait=.1)
                def denied():
                    raise urllib.error.HTTPError("https://data.sec.gov",code,"error",{},body)
                with self.assertRaises(SECUnavailable):
                    governor.run(denied)
                self.assertTrue(body.closed)
                if code==429:
                    with self.assertRaises(SECUnavailable):
                        governor.run(lambda:self.fail("denial still paused"))
                else:
                    self.assertEqual(governor.run(lambda:"good"),"good")
    def test_uncertain_close_pauses_locally(self):
        class BadClose(io.BytesIO):
            def close(self):raise OSError("unconfirmed")
        body=BadClose()
        governor=LocalGovernor(interval=.001,max_wait=.1)
        def denied():
            raise urllib.error.HTTPError("https://data.sec.gov",404,"error",{},body)
        with self.assertRaisesRegex(SECUnavailable,"close failed"):
            governor.run(denied)
        with self.assertRaises(SECUnavailable):
            governor.run(lambda:self.fail("unconfirmed close"))
        io.BytesIO.close(body)


class GateRestrictedApp(unittest.TestCase):
    def test_unrestricted_wrong_uid_wrong_url_or_missing_options_never_resolve_reference(self):
        class SDK:
            def reference(self,*args,**kw):
                self.fail("must not resolve reference")
        base={"httpTimeout":2,"databaseURL":GATE_URL,
              "databaseAuthVariableOverride":{"uid":GATE_AUTH_UID}}
        for options in ({k:v for k,v in base.items() if k!="databaseAuthVariableOverride"},
                        {**base,"databaseAuthVariableOverride":None},
                        {**base,"databaseAuthVariableOverride":{"uid":"user"}},
                        {**base,"databaseAuthVariableOverride":{"uid":GATE_AUTH_UID,"other":True}},
                        {**base,"databaseURL":"https://example.invalid"},
                        {**base,"httpTimeout":120}, {}):
            with self.subTest(options=options):
                refs=[]
                sdk=SimpleNamespace(reference=lambda *a,**kw:refs.append(a))
                app=SimpleNamespace(project_id=GATE_PROJECT,options=options)
                with self.assertRaises(GateUnavailable):
                    make_store(mode=GATE_MODE,epoch=EPOCH,db_module=sdk,app=app)
                self.assertEqual(refs,[])
    def test_scoped_config_passes_only_exact_gate_path(self):
        refs=[]
        def reference(path,*,app,url):
            refs.append((path,url))
            return FakeRef(FakeDatabase(idle()))
        with patch.dict(os.environ,{},clear=True):
            app=SimpleNamespace(project_id=GATE_PROJECT,options={
                "httpTimeout":2,"databaseURL":GATE_URL,
                "databaseAuthVariableOverride":{"uid":GATE_AUTH_UID}})
            store=make_store(mode=GATE_MODE,epoch=EPOCH,
                             db_module=SimpleNamespace(reference=reference),app=app)
            self.assertEqual(len(refs),1)
            self.assertEqual(store._epoch,EPOCH)

if __name__=="__main__":unittest.main()
