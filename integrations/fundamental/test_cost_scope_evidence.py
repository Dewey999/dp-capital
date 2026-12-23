import unittest,copy
from decimal import Decimal
from cost_scope_evidence import cost_scope_evidence
class ScopedCostTests(unittest.TestCase):
 def setUp(self):
  self.t={'start':'2025-10-01','end':'2026-09-30','revenue':100,'grossProfit':None,'grossMargin':None,'provenance':{}}
  a=[('y','2025-01-01','2025-12-31',80,30),('q','2026-01-01','2026-09-30',90,40),('q','2025-01-01','2025-09-30',70,20)]
  self.sources={}; p=[]
  for acc,start,end,rev,cost in a:
   s=self.sources.setdefault(acc,{'url':'https://www.sec.gov/'+acc,'sha256':acc*64,'facts':{}})
   for tag,v in [('RevenueFromContractWithCustomerExcludingAssessedTax',rev),('CostOfRevenue',cost)]:s['facts'][tag,start,end]={(Decimal(v),'INF')}
   p.append({'tag':'RevenueFromContractWithCustomerExcludingAssessedTax','start':start,'end':end,'accession':acc,'value':rev,'unit':'USD','decimals':'INF','precisionSource':{'sha256':s['sha256']}})
  self.t['provenance']['revenue']={'method':'source_verified_cumulative_ttm','facts':p}
 def test_exact(self):
  r=cost_scope_evidence(self.t,self.sources)
  self.assertEqual((r['revenue'],r['cost'],r['value'],r['margin']),(100,50,50,50))
  self.assertIsNone(self.t['grossProfit'])
 def test_no_override(self):
  self.t['grossMargin']=20;self.assertIsNone(cost_scope_evidence(self.t,self.sources))
 def test_wrong_source(self):
  self.t['provenance']['revenue']['facts'][0]['precisionSource']['sha256']='bad';self.assertIsNone(cost_scope_evidence(self.t,self.sources))
 def test_wrong_totals(self):
  self.t['revenue']=90;self.assertIsNone(cost_scope_evidence(self.t,self.sources))
 def test_duplicate_cost(self):
  self.sources['y']['facts']['CostOfGoodsAndServicesSold','2025-01-01','2025-12-31']={(Decimal(30),'INF')};self.assertIsNone(cost_scope_evidence(self.t,self.sources))
 def test_scope_diff(self):
  v=self.sources['y']['facts'].pop(('CostOfRevenue','2025-01-01','2025-12-31'));self.sources['y']['facts']['CostOfGoodsAndServicesSold','2025-01-01','2025-12-31']=v;self.assertIsNone(cost_scope_evidence(self.t,self.sources))
 def test_missing_proof(self):
  self.sources.pop('q');self.assertIsNone(cost_scope_evidence(self.t,self.sources))
 def test_no_unproven_cumulative(self):
  self.t['provenance']['revenue']['method']='four_contiguous_quarters';self.assertIsNone(cost_scope_evidence(self.t,self.sources))
