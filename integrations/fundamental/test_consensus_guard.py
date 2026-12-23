import ast, datetime as dt, math, pathlib, unittest
from consensus_guard_prototype import normalize_forward_consensus, display_forward_pe

ROOT=pathlib.Path(__file__).resolve().parent.parent
PHASE4=ROOT/'valuation.py'
UTC=dt.timezone.utc
DAY=dt.date(2026,12,23)
RECEIPT=dt.datetime(2026,12,23,15,tzinfo=UTC)

def actual_frozen_forward():
    # Execute exact two frozen Phase4 production adapter functions only:
    # no provider import, credentials or network.
    parsed=ast.parse(PHASE4.read_text())
    node=ast.Module(body=[f for f in parsed.body if isinstance(f,ast.FunctionDef) and f.name in ('positive','forward_eps')],type_ignores=[])
    env={'dt':dt,'math':math}
    exec(compile(node,str(PHASE4),'exec'),env)
    return env['forward_eps']

def fixture():
    labels=[(4,2026),(1,2027),(2,2027),(3,2027)]
    return {'symbol':'EXAMPLE','freq':'quarterly','data':[
        dict(period=d,quarter=q,year=y,numberAnalysts=4,epsAvg=1.5)
        for d,(q,y) in zip(['2026-12-31','2027-03-31','2027-06-30','2027-09-30'],labels)]}

def normalize(raw):
    return normalize_forward_consensus(raw,'EXAMPLE',today=DAY,retrieved_at=RECEIPT)

class Test(unittest.TestCase):
    def test_valid_and_unknown_freshness(self):
        x=normalize(fixture())
        self.assertEqual(x['forwardEps'],6)
        self.assertIsNone(x['analystEstimateUpdatedAt'])
        self.assertEqual(x['splitBasis'],'not independently established')
        self.assertEqual(actual_frozen_forward()(fixture(),'EXAMPLE',DAY),6)
    def test_fiscal_label_defect_frozen_vs_candidate(self):
        raw=fixture();raw['data'][1].update(quarter=4,year=2026)
        self.assertEqual(actual_frozen_forward()(raw,'EXAMPLE',DAY),6)
        self.assertIsNone(normalize(raw))
        raw=fixture();raw['data'][1].pop('quarter')
        self.assertEqual(actual_frozen_forward()(raw,'EXAMPLE',DAY),6)
        self.assertIsNone(normalize(raw))
    def test_coverage_and_duplicate(self):
        raw=fixture();raw['data'].pop()
        self.assertIsNone(normalize(raw))
        raw=fixture();raw['data'].append(raw['data'][0])
        self.assertIsNone(normalize(raw))
    def test_cache_quote_and_split(self):
        v=normalize(fixture())
        self.assertEqual(display_forward_pe(v,ticker='EXAMPLE',price=120,quote_at=RECEIPT,now=RECEIPT),20)
        self.assertIsNone(display_forward_pe(v,ticker='OTHER',price=120,quote_at=RECEIPT,now=RECEIPT))
        self.assertIsNone(display_forward_pe(v,ticker='EXAMPLE',price=120,quote_at=RECEIPT-dt.timedelta(days=8),now=RECEIPT))
        self.assertIsNone(display_forward_pe(v,ticker='EXAMPLE',price=120,quote_at=RECEIPT,now=RECEIPT+dt.timedelta(minutes=30)))
        self.assertIsNone(display_forward_pe(v,ticker='EXAMPLE',price=120,quote_at=RECEIPT,now=RECEIPT,known_split_dates=(DAY,)))
    def test_period_end_boundary(self):
        now=dt.datetime(2026,12,31,0,5,tzinfo=UTC);v=normalize(fixture())
        v['retrievedAt']=(now-dt.timedelta(minutes=10)).isoformat()
        self.assertIsNone(display_forward_pe(v,ticker='EXAMPLE',price=120,quote_at=now,now=now))

if __name__=='__main__':unittest.main(verbosity=2)
