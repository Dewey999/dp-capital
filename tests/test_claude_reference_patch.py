"""Full mock Claude request/response tests on the exact reconstructed 5.6 source."""
import datetime as dt
import importlib.util
import json
from pathlib import Path
import shutil
import sys
import tempfile
import unittest

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'integrations'))
from claude_56_model_patch import apply as model_patch
from claude_reference_patch import apply
SOURCE=Path(sys.argv.pop(1))
T=tempfile.TemporaryDirectory()
old_dir=Path(T.name)/'old'; new_dir=Path(T.name)/'new'
old_dir.mkdir();new_dir.mkdir()
old_file=old_dir/'research.py';new_file=new_dir/'research.py'
shutil.copyfile(SOURCE,old_file); model_patch(old_file)
shutil.copyfile(old_file,new_file); apply(new_file,ROOT/'assets/js/exchange-calendar.js')
sys.path.insert(0,str(new_dir))
def load(path,name):
    spec=importlib.util.spec_from_file_location(name,path)
    mod=importlib.util.module_from_spec(spec);spec.loader.exec_module(mod);return mod
old,new=load(old_file,'old'),load(new_file,'new')
from claude_reference_calendar import reference_session
NOW=dt.datetime(2026,12,23,15,tzinfo=dt.timezone.utc)
class Frozen(dt.datetime):
    @classmethod
    def now(cls,tz=None):return NOW if tz else NOW.replace(tzinfo=None)
for mod in (old,new):mod.datetime=Frozen;mod.ny_day=lambda:NOW.date()
URL='https://example.test/evidence'
Q=dict(symbol='SPCX',price=157.97,asOf='2026-12-23T14:59:59.000Z',source='Finnhub stock trade',session='regular')
def raw():
    return {'headline':'Mock','outlook':'Neutral','newsStatus':'Unavailable',
            'referencePrice':Q['price'],'referenceAsOf':Q['asOf'],
            'quote':{'price':153.18,'asOf':'2026-12-23T14:50:00.000Z','url':URL,'description':'Earlier quote'},
            'levels':[{'side':'support','tier':'Immediate','low':155,'high':156,'timeframe':'daily','asOf':'2026-12-22','url':URL,'evidence':'Synthetic'}],
            'strikeLevels':{'referencePrice':Q['price'],'put':{'conservative':150,'balanced':155,'aggressive':157},'call':{'conservative':170,'balanced':165,'aggressive':160}}}
class Fake:
    def __init__(self,data):self.data=data
    def __enter__(self):return self
    def __exit__(self,*args):pass
    def read(self,*args):return json.dumps(self.data).encode()
class Opener:
    def __init__(self,report,model,stop='end_turn'):self.calls=[];self.report=report;self.model=model;self.stop=stop
    def open(self,req,**kw):
        self.calls.append(req)
        if req.get_method()=='GET':return Fake({'type':'model','id':self.model})
        return Fake({'stop_reason':self.stop,'content':[{'type':'web_search_tool_result','content':[{'type':'web_search_result','url':URL,'title':'Mock source'}]},{'type':'text','text':json.dumps(self.report)}],
                     'usage':{'input_tokens':100,'output_tokens':500,'server_tool_use':{'web_search_requests':3}}})
def request(model='claude-sonnet-5-6',reference=Q):
    d={'claudeKey':'synthetic_test_key','model':model,'explicitResearch':True,'context':{'ticker':'SPCX','dte':4,'expiration':'2026-12-27','private':'not sent'}}
    if reference is not None:d['referenceQuote']=reference
    return d
class Tests(unittest.TestCase):
    def setUp(self):
        for mod in (old,new):mod._active.clear();mod._last.clear()
    def test_capability_and_single_call_all_models(self):
        for model in new.MODELS:
            with self.subTest(model=model):
                o=Opener(raw(),model);new.OPENER=o
                self.assertEqual(new.connect(request(model),model),{'connected':True,'model':model,'referenceQuoteVersion':1})
                r=new.run(request(model),model)
                self.assertEqual(len(o.calls),2)
                self.assertEqual(r['referenceStatus'],'verified');self.assertEqual(r['referenceQuote'],Q)
                self.assertEqual(r['report']['quote']['price'],157.97)
                self.assertEqual(r['report']['webQuoteEvidence'][0]['price'],153.18)
                self.assertEqual(r['report']['levels'][0]['high'],156)
                self.assertEqual(r['report']['strikeLevels']['put']['aggressive'],157)
                body=json.loads(o.calls[-1].data)
                self.assertEqual(body['max_tokens'],old.MAX_OUTPUT_TOKENS);self.assertEqual(body['tools'][0]['max_uses'],old.MAX_SEARCHES)
                self.assertEqual(body['output_config'],{'effort':'low'})
                self.assertIn('157.97',body['system']);self.assertIn(Q['asOf'],body['system'])
                self.assertIn('MANDATORY EVENT-RISK ASSESSMENT',body['system'])
                self.assertNotIn('synthetic_test_key',json.dumps(body));self.assertNotIn('not sent',json.dumps(body))
    def test_wrong_model_reference_retains_sources_and_usage(self):
        for i,changes in enumerate(({'referencePrice':153.18},{'referenceAsOf':'wrong'},{'strikeLevels':{'referencePrice':153.18}})):
            o=Opener({**raw(),**changes},'claude-sonnet-5-6');new.OPENER=o
            r=new.run(request(),str(i));self.assertEqual(len(o.calls),1)
            self.assertEqual(r['referenceStatus'],'mismatch');self.assertEqual(r['report']['levels'],[])
            self.assertTrue(r['report']['partial']);self.assertTrue(r['report']['sources']);self.assertEqual(r['usage']['output_tokens'],500)
    def test_invalid_reference_no_paid_call(self):
        o=Opener(raw(),'claude-sonnet-5-6');new.OPENER=o
        for q in ({**Q,'price':0},{**Q,'symbol':'NVDA'},{**Q,'asOf':'2026-12-23T14:57:00.000Z'},{**Q,'session':'last-reported'},{}):
            with self.assertRaises(ValueError):new.run(request(reference=q),'mock')
        self.assertEqual(o.calls,[])
    def test_legacy_output_and_prompt_parity(self):
        report=raw();report.pop('referencePrice');report.pop('referenceAsOf');report['strikeLevels'].pop('referencePrice')
        a,b=Opener(report,'claude-sonnet-5-6'),Opener(report,'claude-sonnet-5-6')
        old.OPENER=a;new.OPENER=b
        self.assertEqual(old.run(request(reference=None),'mock'),new.run(request(reference=None),'mock'))
        self.assertEqual(a.calls[0].data,b.calls[0].data)
    def test_closed_holiday_dst_early_close(self):
        self.assertEqual(reference_session(NOW)[0],'regular')
        early=dt.datetime(2026,12,24,18,tzinfo=dt.timezone.utc)
        self.assertEqual(reference_session(early),('afterhours',early,None))
        holiday=dt.datetime(2026,12,25,18,tzinfo=dt.timezone.utc)
        self.assertEqual(reference_session(holiday),('closed',early,None))
        summer=dt.datetime(2026,7,6,13,30,tzinfo=dt.timezone.utc)
        self.assertEqual(reference_session(summer),('regular',None,summer))
        with self.assertRaises(ValueError):reference_session(dt.datetime(2029,1,2,15,tzinfo=dt.timezone.utc))
    def test_hash_gate(self):
        p=Path(T.name)/'wrong.py';p.write_text('# unknown source')
        with self.assertRaises(ValueError):apply(p,ROOT/'assets/js/exchange-calendar.js')
        self.assertEqual(p.read_text(),'# unknown source')
if __name__=='__main__':unittest.main()
