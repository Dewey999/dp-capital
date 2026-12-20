"""Offline V2 regression. Argument: exact research.py deployed by the first strike patch."""
import datetime, importlib.util, json, pathlib, shutil, sys, tempfile, unittest
ROOT=pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'integrations'))
from claude_strike_response_fix import apply

def load(path,name):
    spec=importlib.util.spec_from_file_location(name,path)
    module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)
    return module

SOURCE=pathlib.Path(sys.argv.pop(1))
tmp=tempfile.TemporaryDirectory()
dest=pathlib.Path(tmp.name)/'research.py';shutil.copyfile(SOURCE,dest);apply(dest)
old=load(SOURCE,'v1');new=load(dest,'v2')
DAY=datetime.date(2026,12,20);URL='https://example.test/quote'
CONTEXT={'ticker':'TEST','dte':4,'targetDate':'2026-12-24'}
STRIKES={'put':{'conservative':90,'balanced':95,'aggressive':98},'call':{'conservative':110,'balanced':105,'aggressive':102}}
def response(strikes=None,quote=True):
    r={'headline':'Mock','outlook':'Neutral','newsStatus':'Unavailable','levels':[]}
    if quote:r['quote']={'price':100,'asOf':'2026-12-18','url':URL}
    if strikes is not None:r['strikeLevels']=strikes
    return {'stop_reason':'end_turn','content':[{'type':'web_search_tool_result','content':[{'type':'web_search_result','url':URL,'title':'Mock source'}]},{'type':'text','text':json.dumps(r)}]}
def result(module,r,context=CONTEXT):
    return module.finalize_report(module.parse_response(r),context,DAY)
class Tests(unittest.TestCase):
    def test_missing_echo_no_longer_discards_prices(self):
        self.assertNotIn('strikeLevels',result(old,response(STRIKES)))
        r=result(new,response(STRIKES));s=r.pop('strikeLevels')
        self.assertEqual(r,result(old,response()))
        self.assertEqual(s['expiration'],CONTEXT['targetDate'])
        self.assertEqual(s['dte'],4)
        self.assertEqual(s['status'],'available')
        self.assertEqual(s['put'],STRIKES['put']);self.assertEqual(s['call'],STRIKES['call'])
    def test_missing_quote_or_different_reference(self):
        s=result(new,response(STRIKES,False))['strikeLevels']
        self.assertEqual(s['status'],'available');self.assertNotIn('referencePrice',s)
        s=result(new,response({**STRIKES,'referencePrice':101}))['strikeLevels']
        self.assertEqual(s['status'],'available');self.assertEqual(s['referenceSource'],'claude-estimate')
    def test_missing_and_mismatched_report(self):
        self.assertEqual(result(new,response())['strikeLevels']['status'],'not-returned')
        self.assertEqual(result(new,response({**STRIKES,'expiration':'2026-12-25'}))['strikeLevels']['status'],'horizon-mismatch')
        self.assertNotIn('strikeLevels',result(new,response(STRIKES),{'dte':None}))
        r=response(STRIKES);r['stop_reason']='max_tokens';self.assertEqual(result(new,r)['strikeLevels']['status'],'partial-report')
    def test_normalizes_safe_variants_and_rejects_bad_geometry(self):
        s=result(new,response({'put':{'conservative':'$90.00','balanced':{'price':95},'aggressive':True},'call':{'conservative':110,'balanced':110,'aggressive':102}}))['strikeLevels']
        self.assertEqual(s['put'],{'conservative':90,'balanced':95});self.assertEqual(s['call'],{'aggressive':102})
        s=result(new,response({'put':{'conservative':120},'call':{'conservative':110}},False))['strikeLevels']
        self.assertEqual(s['status'],'invalid-geometry')
    def test_one_request_preserves_caps_and_privacy(self):
        class Fake:
            def __enter__(self):return self
            def __exit__(self,*a):pass
            def read(self,*a):return json.dumps(response(STRIKES)).encode()
        class Opener:
            def __init__(self):self.calls=[]
            def open(self,req,**kwargs):self.calls.append(json.loads(req.data));return Fake()
        new.ny_day=lambda:DAY;new.OPENER=Opener()
        context={'ticker':'TEST','dte':4,'expiration':'2026-12-24','private_sample':'not transmitted'}
        r=new.run({'claudeKey':'synthetic_test_key','explicitResearch':True,'context':context},'synthetic')
        self.assertEqual(r['report']['strikeLevels']['status'],'available')
        self.assertEqual(len(new.OPENER.calls),1)
        body=new.OPENER.calls[0]
        self.assertEqual(body['max_tokens'],old.MAX_OUTPUT_TOKENS);self.assertEqual(body['tools'][0]['max_uses'],old.MAX_SEARCHES)
        self.assertNotIn('private_sample',json.dumps(body['messages']))
        self.assertIn('Always include the strikeLevels',body['system'])
        context['expiration']='2026-12-25'
        r=new.run({'claudeKey':'synthetic_test_key','explicitResearch':True,'context':context},'synthetic-mismatch')
        self.assertEqual(r['report']['strikeLevels']['status'],'horizon-mismatch')
    def test_wrong_source_refused(self):
        other=pathlib.Path(tmp.name)/'other.py';other.write_text('# unrelated')
        with self.assertRaises(ValueError):apply(other)
if __name__=='__main__':unittest.main()
