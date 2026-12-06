import unittest
from performance_learning import focus_from_index, advisory


def entry(ticker, day, statuses, policy='base', reason=None):
    return {'ticker':ticker,'day':day,'policy':policy,'scores':{'5':{'levels':[{'status':s} for s in statuses],'reason':reason}}}


class LearningTests(unittest.TestCase):
    def test_focus_filters_and_deduplicates(self):
        entries = {}
        for s in ('GOOD','RESERVED','OTHER','INVALID'):
            for i in range(1,4):
                entries[f'{s}{i}'] = entry(s,f'2026-11-0{i}',['broken','held'], 'other' if s=='OTHER' else 'base', 'missing' if s=='INVALID' else None)
        entries['duplicate'] = entry('GOOD','2026-11-01',['broken'])
        entries['pending'] = entry('GOOD','2026-11-04',['pending'])
        entries['future'] = entry('GOOD','2026-12-06',['broken'])
        index = {'entries':entries}
        expected = [{'ticker':'GOOD','resolvedDays':3,'brokenDays':3}]
        self.assertEqual(focus_from_index(index,'base','2026-12-06',lambda s:s=='RESERVED'),expected)
        self.assertEqual(focus_from_index({**index,'cursor':'next'},'base','2026-12-06',lambda s:False),[])
        self.assertEqual(focus_from_index(index,'base','2026-12-06',lambda s:False,set()),[])

    def test_cap_and_fixed_horizon(self):
        entries = {f'{s}-{i}':entry(f'S{s}',f'2026-11-0{i}',['broken']) for s in range(10) for i in range(1,4)}
        entries['wrong_horizon'] = {'ticker':'X','day':'2026-11-01','policy':'base','scores':{'1':{'levels':[{'status':'broken'}]}}}
        result = focus_from_index({'entries':entries},'base','2026-12-06',lambda s:False)
        self.assertEqual(len(result),6)
        self.assertEqual([r['ticker'] for r in result],[f'S{s}' for s in range(6)])

    def test_advisory_early_selection_and_late_confirmation(self):
        focus = [{'ticker':f'S{i}'} for i in range(3)]
        neighbors = [{'id':'a'},{'id':'b'}]
        rows = [{'symbol':f'S{i}','block':j,'models':{'base':0,'a':.10 if j<4 else -.01,'b':.02}} for j in range(6) for i in range(20)]
        paired = lambda r,base,candidate:r['models'][candidate]-r['models'][base]
        self.assertIsNone(advisory(rows,'base',neighbors,focus,paired)['candidate'])
        for r in rows:r['models']['a']=.10
        self.assertEqual(advisory(rows,'base',neighbors,focus,paired)['candidate'],neighbors[0])
        self.assertIsNone(advisory(rows+[rows[0]],'base',neighbors,focus,paired)['candidate'])
        self.assertIsNone(advisory(rows,'base',neighbors,focus[:1],paired)['candidate'])
        self.assertIsNone(advisory(rows,'base',neighbors,[],paired)['candidate'])

if __name__=='__main__': unittest.main()
