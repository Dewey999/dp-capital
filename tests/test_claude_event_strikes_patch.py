"""Offline event-aware prompt-only regression; argument is reviewed V2 research.py."""
import datetime, importlib.util, json, pathlib, shutil, sys, tempfile, unittest
ROOT=pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'integrations'))
from claude_event_strikes_patch import apply,EVENT_INSTRUCTION
SOURCE=pathlib.Path(sys.argv.pop(1));tmp=tempfile.TemporaryDirectory()
dest=pathlib.Path(tmp.name)/'research.py';shutil.copyfile(SOURCE,dest);apply(dest)
def load(p,name):
    spec=importlib.util.spec_from_file_location(name,p)
    m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m);return m
old=load(SOURCE,'v2');new=load(dest,'event_aware')
DAY=datetime.date(2026,12,20)
URL='https://example.test/quote'
STRIKES={'put':{'conservative':90,'balanced':95,'aggressive':98},'call':{'conservative':110,'balanced':105,'aggressive':102}}
def response():
    r={'headline':'Mock','outlook':'Neutral','newsStatus':'Unavailable','levels':[],'quote':{'price':100,'asOf':'2026-12-18','url':URL},'strikeLevels':STRIKES}
    return {'stop_reason':'end_turn','content':[{'type':'web_search_tool_result','content':[{'type':'web_search_result','url':URL,'title':'Mock source'}]},{'type':'text','text':json.dumps(r)}]}
class Tests(unittest.TestCase):
    def test_prompt_only_change(self):
        self.assertEqual(dest.read_text().replace(EVENT_INSTRUCTION,''),SOURCE.read_text())
        for term in ('recent material news','earnings','macroeconomic events','historical volatility','gap risk','through the exact targetDate','both put and covered-call','expiration commentary','do not issue additional requests'):
            self.assertIn(term,new.PROMPT)
    def test_report_parity(self):
        context={'ticker':'TEST','dte':4,'targetDate':'2026-12-24'}
        self.assertEqual(old.finalize_report(old.parse_response(response()),context,DAY),new.finalize_report(new.parse_response(response()),context,DAY))
    def test_one_existing_request_and_caps(self):
        class Fake:
            def __enter__(self):return self
            def __exit__(self,*args):pass
            def read(self,*args):return json.dumps(response()).encode()
        class Opener:
            def __init__(self):self.calls=[]
            def open(self,req,**kwargs):self.calls.append(json.loads(req.data));return Fake()
        new.ny_day=lambda:DAY;new.OPENER=Opener()
        r=new.run({'claudeKey':'synthetic_test_key','explicitResearch':True,'context':{'ticker':'TEST','dte':4,'expiration':'2026-12-24'}},'synthetic')
        self.assertEqual(r['report']['strikeLevels']['status'],'available');self.assertEqual(len(new.OPENER.calls),1)
        b=new.OPENER.calls[0];self.assertEqual(b['max_tokens'],old.MAX_OUTPUT_TOKENS);self.assertEqual(b['tools'][0]['max_uses'],old.MAX_SEARCHES)
        self.assertIn(EVENT_INSTRUCTION,b['system'])
    def test_unknown_source_refused(self):
        p=pathlib.Path(tmp.name)/'other.py';p.write_text('# unrelated')
        with self.assertRaises(ValueError):apply(p)
if __name__=='__main__':unittest.main()
