import datetime as dt
import importlib.util
import pathlib
import sys
import types
import unittest
from unittest.mock import patch

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'integrations'))
fake = types.ModuleType('finnhub')
fake.provider = None
fake.cached = None
import re
fake.TICKER = re.compile(r'[A-Z0-9.\-]{1,16}')
with patch.dict(sys.modules,{'finnhub':fake}):
    spec = importlib.util.spec_from_file_location('valuation', ROOT/'integrations/valuation.py')
    valuation = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(valuation)

class TestValuation(unittest.TestCase):
    def setUp(self):
        self.calls=[]
        self.cache={}
        self.profile={'ticker':'TEST','marketCapitalization':3470000,'currency':'USD','country':'US'}
        self.metrics={'symbol':'TEST','metric':{'peTTM':30}}
        self.estimates={'symbol':'TEST','freq':'quarterly','data':[]}
        def provider(data,uid):
            def api(path, params):
                self.calls.append((path,params))
                v={'/stock/profile2':self.profile,'/stock/metric':self.metrics,'/stock/eps-estimate':self.estimates}[path]
                if isinstance(v,Exception):raise v
                return v
            return (uid,data.get('finnhubKey')),api
        def cached(key,ttl,load):
            self.assertEqual(ttl,1800)
            if key not in self.cache:self.cache[key]=load()
            return self.cache[key]
        valuation.provider=provider
        valuation.cached=cached

    def test_quote_inputs(self):
        self.profile["shareOutstanding"]=1250
        self.metrics["metric"]["epsTTM"]=4
        r=valuation.fundamentals({"target":"TEST"},"one")
        self.assertEqual(r["sharesOutstanding"],1250000000)
        self.assertEqual(r["epsTtm"],4)
        self.profile["currency"]="EUR"
        r=valuation.fundamentals({"target":"TEST"},"two")
        self.assertNotIn("sharesOutstanding",r)
        self.assertNotIn("epsTtm",r)

    def test_scope_and_partial(self):
        d={'target':'TEST','finnhubKey':'fake'}
        r=valuation.fundamentals(d,'one')
        self.assertEqual(r['marketCapUsd'],3.47e12)
        self.assertEqual(r['peTtm'],30)
        self.assertIsNone(r['forwardEps'])
        self.assertEqual(len(self.calls),3)
        valuation.fundamentals(d,'one')
        self.assertEqual(len(self.calls),3)
        valuation.fundamentals(d,'two')
        self.assertEqual(len(self.calls),6)
        self.assertNotIn('fake',str(r))

    def test_profile_and_metric_failure_independent(self):
        self.profile=RuntimeError('provider unavailable')
        self.metrics={'symbol':'TEST','metric':{'peExclExtraTTM':25}}
        r=valuation.fundamentals({'target':'TEST'},'one')
        self.assertIsNone(r['marketCapUsd'])
        self.assertEqual(r['peBasis'],'peExclExtraTTM')
        self.assertEqual(r['peTtm'],25)
        self.assertEqual(len(self.calls),2)

    def test_metric_outage_recovers(self):
        good=self.metrics
        self.metrics=RuntimeError("temporary")
        request={"target":"TEST"}
        self.assertTrue(valuation.fundamentals(request,"one")["retryable"])
        self.metrics=good
        self.assertEqual(valuation.fundamentals(request,"one")["peTtm"],30)

    def test_invalid_values(self):
        self.profile['currency']='CAD'
        self.metrics['metric']={'peTTM':-1,'peExclExtraTTM':25}
        r=valuation.fundamentals({'target':'TEST'},'one')
        self.assertIsNone(r['marketCapUsd'])
        self.assertIsNone(r['peTtm'])
        self.assertIsNone(r['forwardEps'])
        with self.assertRaises(ValueError):valuation.fundamentals({'target':'../x'},'one')

    def test_forward_consensus_four_consecutive_quarters_only(self):
        today=dt.date(2026,12,20)
        raw={'symbol':'TEST','freq':'quarterly','data':[
            dict(period=d,epsAvg=1.5,numberAnalysts=5)
            for d in ['2026-12-31','2027-03-31','2027-06-30','2027-09-30']]}
        self.assertEqual(valuation.forward_eps(raw,'TEST',today),6)
        self.assertIsNone(valuation.forward_eps(raw,'OTHER',today))
        raw['data'][1]['numberAnalysts']=0
        self.assertIsNone(valuation.forward_eps(raw,'TEST',today))
        raw['data'][1]['numberAnalysts']=5
        raw['data'][1]['period']='2027-04-30'
        self.assertIsNone(valuation.forward_eps(raw,'TEST',today))

if __name__=='__main__':unittest.main()
