import datetime as dt
import sys
import unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'integrations'))
from claude_reference_quote import validate_reference, prompt_instruction, verified_response
class ReferenceTests(unittest.TestCase):
    def setUp(self):
        self.now=dt.datetime(2026,12,23,15,tzinfo=dt.timezone.utc)
        self.q=dict(symbol='SPCX',price=157.97,asOf='2026-12-23T14:59:59.000Z',source='Finnhub stock trade',session='regular')
    def valid(self,q):
        return validate_reference(q,'SPCX',self.now,'regular',session_open=self.now-dt.timedelta(minutes=30))
    def test_validation(self):
        self.assertEqual(self.valid(self.q),self.q)
        for changes in ({'symbol':'NVDA'},{'price':True},{'price':float('nan')},{'source':'web'},{'asOf':'2026-12-23T14:00:00.000Z'},{'asOf':'2026-12-23T15:00:01.000Z'}):
            with self.assertRaises(ValueError):self.valid({**self.q,**changes})
    def test_prompt_and_response(self):
        q=self.valid(self.q)
        self.assertIn('157.97',prompt_instruction(q))
        self.assertIn(q['asOf'],prompt_instruction(q))
        raw=dict(referencePrice=q['price'],referenceAsOf=q['asOf'])
        report=dict(quote=dict(price=q['price'],asOf=q['asOf']))
        self.assertEqual(verified_response(raw,report,q)['referenceStatus'],'verified')
        for bad in ({**raw,'referencePrice':153.18},{**raw,'referenceAsOf':'wrong'},{**raw,'strikeLevels':{'referencePrice':153.18}}):
            with self.assertRaises(ValueError):verified_response(bad,report,q)
        with self.assertRaises(ValueError):verified_response(raw,{'quote':{'price':153.18}},q)
if __name__=='__main__':unittest.main()
