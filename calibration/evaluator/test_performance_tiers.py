import unittest
from copy import deepcopy
from datetime import date, datetime
from types import SimpleNamespace
from unittest.mock import patch
import sys
from performance import aggregate, run_performance, ROOT, HORIZONS


def entry(i, tiers, outcomes, sides=None, reason=None):
    scores={'levels':[{'status':k,'roleReversal':False} for k in outcomes]}
    if reason:scores['reason']=reason
    return {'day':'2026-12-04','ticker':'T'+str(i),'sides':sides or ['support']*len(tiers),
            'tiers':tiers,'scores':{'5':scores}}

class TierTests(unittest.TestCase):
    def test_tiers_merge_intermediate_and_keep_independent_samples(self):
        rows={str(i):entry(i,['Immediate','Intermediate','Intermediate','Major Structural'],
            ['held' if i<24 else 'broken','held','broken','untested']) for i in range(30)}
        a=aggregate(rows,date(2026,12,8),True)['horizons']['5']
        self.assertEqual(a['support']['tested'],90)
        t=a['tiers'];self.assertEqual(t['Immediate']['support']['rate'],.8)
        self.assertEqual(t['Intermediate']['support']['rate'],.5)
        self.assertEqual(t['Intermediate']['support']['tested'],60)
        self.assertEqual(t['Intermediate']['support']['symbolDays'],30)
        self.assertEqual(t['Major Structural']['support']['untested'],30)
        self.assertIsNone(t['Major Structural']['support']['rate'])
        self.assertEqual(t['Major Structural']['support']['coverage'],0)
        self.assertEqual(t['Intermediate']['weeks'][0]['support']['rate'],.5)
        self.assertIsNone(t['Immediate']['resistance']['rate'])
        self.assertEqual(sum(v['evaluated'] for v in t.values()),a['evaluated'])
    def test_coverage_excludes_pending_and_bad_market_data(self):
        rows={k:entry(i,['Immediate'],[k]) for i,k in enumerate(['held','broken','untested','inconclusive'])}
        rows['invalid']=entry(5,['Immediate'],['inconclusive'],reason='Missing completed bars')
        rows['pending']={**entry(6,['Immediate'],['held']),'scores':{}}
        a=aggregate(rows,date(2026,12,8),True)['horizons']['5']['tiers']['Immediate']['support']
        self.assertEqual((a['eligible'],a['encountered'],a['coverage']),(4,3,.75))
        self.assertEqual((a['tested'],a['inconclusive'],a['pending']),(2,2,1))
        self.assertIsNone(a['rate'])
    def test_unknown_tier_not_guessed(self):
        row=entry(1,['Immediate'],['held']);del row['tiers']
        a=aggregate({'x':row},date(2026,12,8),False)
        self.assertEqual(a['tierMetadataPending'],1)
        self.assertEqual(a['horizons']['5']['support']['held'],1)
        self.assertEqual(a['horizons']['5']['tiers']['Immediate']['support']['held'],0)
    def test_migrate_already_scored_original_labels_without_rescoring(self):
        key='2026-12-04/ex.json';obs=ROOT+'observations/'+key
        levels=[{'side':'support','tier':'Immediate'},{'side':'support','tier':'Intermediate 2'}, {'side':'resistance','tier':'Major structural'}]
        original={'method':'daily-close-v1','day':'2026-12-04','ticker':'TEST','policy':'distance-v1','revision':'r1','levels':levels}
        old={'day':'2026-12-04','ticker':'TEST','policy':'distance-v1','revision':'r1','sides':['support','support','resistance'],
             'scores':{str(h):{'levels':[{'status':s} for s in ['held','broken','untested']]} for h in HORIZONS}}
        data={obs:deepcopy(original),ROOT+'index.json':{'entries':{key:deepcopy(old)},'cursor':None,'start':'2026-12-04'},'engine/state.json':{'revision':'r1'}}
        for h in HORIZONS:data[ROOT+'outcomes/'+str(h)+'/'+key]=deepcopy(old['scores'][str(h)])
        def generation(bucket,k):return deepcopy(data.get(k)),1
        def load(bucket,k):return deepcopy(data.get(k))
        def write(bucket,k,value,gen=None):
            self.assertIn(k,[ROOT+'index.json',ROOT+'summary.json']);data[k]=deepcopy(value)
        def forbidden(*args,**kwargs):self.fail('No market calls or outcome writes during migration')
        def listing(**kw):return SimpleNamespace(pages=iter([[SimpleNamespace(name=obs)]]),next_page_token=None)
        modules={'store':SimpleNamespace(generation=generation,load=load,write=write,once=forbidden),'worker':SimpleNamespace(fetch=forbidden,prices=forbidden)}
        with patch.dict(sys.modules,modules):
            for _ in range(2):run_performance(SimpleNamespace(list_blobs=listing),None,datetime(2026,12,8))
        e=data[ROOT+'index.json']['entries'][key];self.assertEqual(e['tiers'],['Immediate','Intermediate','Major Structural']);self.assertEqual(e['scores'],old['scores'])
        self.assertEqual(data[obs],original);self.assertEqual(data['engine/state.json'],{'revision':'r1'})
        for h in HORIZONS:self.assertEqual(data[ROOT+'outcomes/'+str(h)+'/'+key],old['scores'][str(h)])
        a=data[ROOT+'summary.json']['byPolicy']['distance-v1'];self.assertEqual(a['tierMetadataPending'],0)
        self.assertEqual(a['horizons']['5']['tiers']['Intermediate']['support']['broken'],1)
        self.assertEqual(a['horizons']['5']['tiers']['Major Structural']['resistance']['untested'],1)

if __name__=='__main__':unittest.main()
