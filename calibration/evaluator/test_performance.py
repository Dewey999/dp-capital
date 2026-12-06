import unittest
from datetime import date,datetime
from types import SimpleNamespace
from unittest.mock import patch
import sys
from copy import deepcopy
from performance import classify,horizon_scores,aggregate,HORIZONS,run_performance,ROOT

def bar(o,h,l,c):return {'o':o,'h':h,'l':l,'c':c}
S={'side':'support','low':100,'high':101}
R={'side':'resistance','low':109,'high':110}
class PerformanceTests(unittest.TestCase):
    def test_support_hold(self):self.assertEqual(classify(S,2,[bar(105,106,101,103)])['status'],'held')
    def test_resistance_hold(self):self.assertEqual(classify(R,2,[bar(105,109,104,107)])['status'],'held')
    def test_support_gap_break(self):self.assertEqual(classify(S,2,[bar(97,98,95,96)])['status'],'broken')
    def test_resistance_gap_break(self):self.assertEqual(classify(R,2,[bar(112,115,111,114)])['status'],'broken')
    def test_untested(self):self.assertEqual(classify(S,2,[bar(105,106,104,105)])['status'],'untested')
    def test_unresolved_touch(self):self.assertEqual(classify(S,2,[bar(102,102,101,101)])['status'],'inconclusive')
    def test_ambiguous(self):self.assertEqual(classify(S,2,[bar(103,104,98,103)])['status'],'inconclusive')
    def test_later_break(self):self.assertEqual(classify(S,2,[bar(105,106,101,103),bar(102,102,98,99)])['status'],'broken')
    def test_role_reversal(self):self.assertTrue(classify(S,2,[bar(102,102,98,99),bar(98,100,96,98)])['roleReversal'])
    def test_horizons_and_no_capture_day_scoring(self):
        d=['2026-12-03','2026-12-04','2026-12-07','2026-12-08'];r={'day':d[1],'atr':2,'spot':105,'levels':[S]}
        raw=dict(zip(d,[bar(105,106,104,105),bar(98,99,97,98),bar(105,106,101,103),bar(102,103,98,99)]))
        self.assertEqual(horizon_scores(r,d,raw,raw,1,date(2026,12,9))['levels'][0]['status'],'held')
        self.assertIsNone(horizon_scores(r,d,raw,raw,5,date(2026,12,9)))
        self.assertIsNone(horizon_scores(r,d[:2],raw,raw,1,date(2026,12,7)))
    def test_missing_and_split(self):
        d=['2026-12-04','2026-12-07'];r={'day':d[0],'atr':2,'spot':105,'levels':[S]};raw={x:bar(105,106,104,105) for x in d}
        self.assertIsNone(horizon_scores(r,d,{},raw,1,date(2026,12,8)))
        self.assertEqual(horizon_scores(r,d,{},raw,1,date(2026,12,15))['levels'][0]['status'],'inconclusive')
        split={**raw,d[0]:bar(52.5,53,52,52.5)}
        self.assertEqual(horizon_scores(r,d,raw,split,1,date(2026,12,8))['levels'][0]['status'],'inconclusive')
    def test_rate_excludes_nonresolved_and_requires_sample(self):
        def entry(i,status):return {'day':'2026-12-04','ticker':'T'+str(i),'sides':['support'],'scores':{'1':{'levels':[{'status':status}]}}}
        rows={str(i):entry(i,'held' if i<24 else 'broken' if i<30 else 'untested') for i in range(32)}
        rows['pending']={'day':'2026-12-04','ticker':'OTHER','sides':['support'],'scores':{}}
        a=aggregate(rows,date(2026,12,8),True)['horizons']['1']['support'];self.assertEqual(a['rate'],.8);self.assertEqual(a['tested'],30);self.assertEqual(a['untested'],2);self.assertEqual(a['pending'],1)
        self.assertIsNone(aggregate({'a':entry(0,'held')},date(2026,12,8),True)['horizons']['1']['support']['rate'])
    def test_scheduled_evaluator_uses_separate_paths_and_resumes(self):
        key='2026-12-04/example.json';obs=ROOT+'observations/'+key
        row={'method':'daily-close-v1','day':'2026-12-04','ticker':'TEST','policy':'distance-v1','revision':'r1','feed':'iex','spot':105,'atr':2,'levels':[S,R]}
        data={obs:row,'engine/state.json':{'revision':'r1'}}
        calls=[]
        def generation(bucket,key):return deepcopy(data.get(key)),1 if key in data else 0
        def load(bucket,key):return deepcopy(data.get(key))
        def write(bucket,key,value,gen=None):assert key.startswith(ROOT);data[key]=deepcopy(value)
        def once(bucket,key,value):assert key.startswith(ROOT);return deepcopy(data.setdefault(key,deepcopy(value)))
        def listing(**kw):return SimpleNamespace(pages=iter([[SimpleNamespace(name=obs)]]),next_page_token=None)
        sessions=['2026-12-03','2026-12-04','2026-12-07']
        def fetch(api,url,params):return [{'date':d} for d in sessions]
        def prices(api,ticker,feed,start,end,adjustment):
            calls.append(adjustment);return dict(zip(sessions,[bar(105,106,104,105),bar(105,106,104,105),bar(105,109,101,103)]))
        modules={'store':SimpleNamespace(generation=generation,load=load,write=write,once=once),'worker':SimpleNamespace(fetch=fetch,prices=prices)}
        with patch.dict(sys.modules,modules):
            for _ in range(2):run_performance(SimpleNamespace(list_blobs=listing),None,datetime(2026,12,8))
        summary=data[ROOT+'summary.json']['byPolicy']['distance-v1']
        self.assertEqual(summary['recorded'],1);self.assertEqual(summary['horizons']['1']['support']['held'],1)
        self.assertEqual(summary['horizons']['5']['support']['pending'],1)
        self.assertEqual(data['engine/state.json'],{'revision':'r1'});self.assertEqual(data[obs],row)
        self.assertEqual(calls,['raw','split']);self.assertEqual(len([k for k in data if k.startswith(ROOT+'outcomes/')]),1)
if __name__=='__main__':unittest.main()
