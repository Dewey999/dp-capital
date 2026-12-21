"""Offline model-upgrade tests; pass the reviewed, unmodified event-aware research.py."""
import datetime
import importlib.util
import json
from pathlib import Path
import shutil
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'integrations'))
from claude_56_model_patch import apply, OLD, NEW
SOURCE = Path(sys.argv.pop(1))
tmp = tempfile.TemporaryDirectory()
dest = Path(tmp.name) / 'research.py'
shutil.copyfile(SOURCE, dest)
apply(dest)

def load(path, name):
    spec = importlib.util.spec_from_file_location(name, path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module

old, new = load(SOURCE, 'old'), load(dest, 'new')
DAY = datetime.date(2026, 12, 21)
URL = 'https://example.test/quote'
MODELS = ('claude-sonnet-5-6', 'claude-opus-5-6')

class Fake:
    def __init__(self, data): self.data = data
    def __enter__(self): return self
    def __exit__(self, *args): pass
    def read(self, *args): return json.dumps(self.data).encode()

def response():
    report = {'headline':'Mock','outlook':'Neutral','newsStatus':'Unavailable','levels':[],
              'quote':{'price':100,'asOf':'2026-12-18','url':URL},
              'strikeLevels':{'put':{'conservative':90,'balanced':95,'aggressive':98},
                              'call':{'conservative':110,'balanced':105,'aggressive':102}}}
    return {'stop_reason':'end_turn','content':[{'type':'thinking','thinking':'ignored'},
        {'type':'web_search_tool_result','content':[{'type':'web_search_result','url':URL,'title':'Mock source'}]},
        {'type':'text','text':json.dumps(report)}]}

class Opener:
    def __init__(self, model): self.calls=[]; self.model=model
    def open(self, req, **kwargs):
        self.calls.append(req)
        return Fake({'type':'model','id':self.model} if req.get_method()=='GET' else response())

class Tests(unittest.TestCase):
    def test_allowlist_only_change(self):
        self.assertEqual(dest.read_bytes().replace(NEW.encode(), OLD.encode(), 1), SOURCE.read_bytes())
        self.assertEqual(new.MODELS, old.MODELS.union(MODELS))
        self.assertEqual(new.selected_model({}), old.MODEL)
        self.assertEqual(new.PROMPT, old.PROMPT)
        for model in new.MODELS: self.assertEqual(new.selected_model({'model':model}), model)
        for model in ('unknown', 'claude-opus-5-7', None, ['invalid']):
            with self.assertRaises(ValueError): new.selected_model({'model':model})

    def test_metadata_only_connection_and_single_research_request(self):
        new.ny_day=lambda:DAY
        for model in MODELS:
            opener=Opener(model); new.OPENER=opener
            data={'claudeKey':'synthetic_test_key','model':model}
            self.assertEqual(new.connect(data,'synthetic'), {'connected':True,'model':model})
            self.assertEqual(len(opener.calls),1)
            self.assertEqual(opener.calls[0].get_method(),'GET')
            self.assertTrue(opener.calls[0].full_url.endswith('/models/'+model))
            data.update(explicitResearch=True,context={'ticker':'TEST','dte':4,'expiration':'2026-12-25','private':'not sent'})
            r=new.run(data,model)
            self.assertEqual(r['model'],model)
            self.assertEqual(r['report']['strikeLevels']['status'],'available')
            self.assertEqual(len(opener.calls),2)
            body=json.loads(opener.calls[1].data)
            self.assertEqual(body['model'],model)
            self.assertEqual(body['max_tokens'],old.MAX_OUTPUT_TOKENS)
            self.assertEqual(body['tools'][0]['max_uses'],old.MAX_SEARCHES)
            self.assertEqual(body['output_config'],{'effort':'low'})
            self.assertNotIn('private',json.dumps(body))
            self.assertNotIn('thinking',body)
            self.assertTrue(body['system'].startswith(old.PROMPT))

    def test_unknown_source_rejected(self):
        p=Path(tmp.name)/'unknown.py'
        p.write_text('# another revision')
        with self.assertRaises(ValueError): apply(p)
        self.assertEqual(p.read_text(),'# another revision')

if __name__=='__main__': unittest.main()
