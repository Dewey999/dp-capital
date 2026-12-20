"""Offline contract regression against the reviewed archived Claude source.
Run: python tests/test_claude_strike_patch.py /path/to/original/research.py
No network/provider requests, credentials, or private report data.
"""
import datetime, importlib.util, json, pathlib, shutil, sys, tempfile, unittest
ROOT=pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'integrations'))
from claude_strike_patch import apply

def load(path,name):
    spec=importlib.util.spec_from_file_location(name,path)
    module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)
    return module

SOURCE=pathlib.Path(sys.argv.pop(1))
tmp=tempfile.TemporaryDirectory()
dest=pathlib.Path(tmp.name)/'research.py';shutil.copyfile(SOURCE,dest);apply(dest)
old=load(SOURCE,'old_research');new=load(dest,'new_research')
DAY=datetime.date(2026,12,20)
URL='https://example.test/quote'
CONTEXT={'ticker':'TEST','dte':4,'targetDate':'2026-12-24'}
STRIKES={'expiration':'2026-12-24','dte':4,'referencePrice':100,'put':{'conservative':90,'balanced':95,'aggressive':98},'call':{'conservative':110,'balanced':105,'aggressive':102}}
def response(strikes=None):
    r={'headline':'Mock','outlook':'Neutral','newsStatus':'Unavailable','quote':{'price':100,'asOf':'2026-12-18','url':URL},'levels':[]}
    if strikes is not None:r['strikeLevels']=strikes
    return {'stop_reason':'end_turn','content':[{'type':'web_search_tool_result','content':[{'type':'web_search_result','url':URL,'title':'Mock source'}]},{'type':'text','text':json.dumps(r)}]}
def result(module,r,context=CONTEXT):
    return module.finalize_report(module.parse_response(r),context,DAY)
class Tests(unittest.TestCase):
    def test_exact_parity_and_six_prices(self):
        self.assertEqual(result(old,response()),result(new,response()))
        r=result(new,response(STRIKES));s=r.pop('strikeLevels')
        self.assertEqual(r,result(old,response()))
        self.assertEqual(s,{k:v for k,v in STRIKES.items() if k!='referencePrice'})
    def test_invalid_and_missing(self):
        for strikes in ({**STRIKES,'dte':7},{**STRIKES,'expiration':'2026-12-31'},{**STRIKES,'referencePrice':101}):
            self.assertNotIn('strikeLevels',result(new,response(strikes)))
        self.assertNotIn('strikeLevels',result(new,response(STRIKES),{'dte':None}))
        r=result(new,response({**STRIKES,'put':{'conservative':95,'balanced':95,'aggressive':True},'call':{'conservative':111.123,'balanced':100,'aggressive':102}}))
        self.assertEqual(r['strikeLevels']['put'],{})
        self.assertEqual(r['strikeLevels']['call'],{'aggressive':102})
        r=response(STRIKES);r['stop_reason']='max_tokens'
        self.assertNotIn('strikeLevels',result(new,r))
        r=response(STRIKES);r['content']=r['content'][1:]
        self.assertNotIn('strikeLevels',result(new,r))
    def test_single_request_existing_limits(self):
        class Fake:
            def __enter__(self):return self
            def __exit__(self,*args):pass
            def read(self,*args):return json.dumps(response(STRIKES)).encode()
        class Opener:
            def __init__(self):self.calls=[]
            def open(self,req,**kwargs):
                self.calls.append(json.loads(req.data));return Fake()
        new.ny_day=lambda:DAY
        new.OPENER=Opener()
        r=new.run({'claudeKey':'synthetic_test_key','explicitResearch':True,'context':{'ticker':'TEST','dte':4,'expiration':'2026-12-24','irrelevant':'should not be transmitted'}},'synthetic')
        self.assertIn('strikeLevels',r['report'])
        self.assertEqual(len(new.OPENER.calls),1)
        body=new.OPENER.calls[0]
        self.assertEqual(body['max_tokens'],old.MAX_OUTPUT_TOKENS)
        self.assertEqual(body['tools'][0]['max_uses'],old.MAX_SEARCHES)
        self.assertNotIn('irrelevant',json.dumps(body['messages']))
        self.assertIn('STRIKE LEVELS',body['system'])
        r=new.run({'claudeKey':'synthetic_test_key','explicitResearch':True,'context':{'ticker':'TEST','dte':4,'expiration':'2026-12-25'}},'synthetic-mismatch')
        self.assertNotIn('strikeLevels',r['report'])
    def test_patch_rejects_unreviewed_source(self):
        other=pathlib.Path(tmp.name)/'different.py';other.write_text('# unrelated')
        with self.assertRaises(ValueError):apply(other)
        self.assertEqual(other.read_text(),'# unrelated')
if __name__=='__main__':unittest.main()
