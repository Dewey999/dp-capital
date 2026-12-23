import json,datetime as dt,unittest,copy,os
from pathlib import Path
from zipfile import ZipFile
from sec_fundamentals import normalize
BASE=Path(__file__).resolve().parent.parent
ASOF=dt.date(2026,12,23)
class AccountingPhase7(unittest.TestCase):
    @classmethod
    def setUpClass(cls):cls.z=ZipFile(Path(os.environ.get('DP_OWNER_EXPANDED_ARCHIVE',str(BASE/'library-read-4bygk5j3/DP-Capital-Phase5-Public-SEC.zip'))))
    @classmethod
    def tearDownClass(cls):cls.z.close()
    def fixtures(self,t):
        return json.loads(self.z.read(t+'/companyfacts.json')),json.loads(self.z.read(t+'/submissions.json'))
    def test_actual_utility_basis_and_freshness(self):
        f,s=self.fixtures('NEE');x=normalize(f,s,'NEE',int(s['cik']),asof=ASOF)
        self.assertEqual(x['quarterly'][0]['revenue'],6701000000)
        self.assertEqual(x['annual'][0]['revenue'],27412000000)
        self.assertEqual(x['quarterly'][0]['provenance']['revenue']['facts'][0]['tag'],'RegulatedAndUnregulatedOperatingRevenue')
        self.assertEqual(sum(r['revenue'] is not None for r in x['quarterly']),8)
        self.assertEqual(sum(r['revenue'] is not None for r in x['annual']),5)
        self.assertIsNone(x['ttm']['revenue'])
        self.assertEqual(x['ttm']['provenance']['revenue']['quarterSumValue'],27867000000)
        self.assertEqual(x['ttm']['provenance']['revenue']['alternateValue'],27866000000)
        self.assertEqual(x['statementFreshness']['sections']['quarterly']['daysBehindFilingPeriod'],183)
        s2={**s,'sic':'5810'}
        self.assertIsNone(normalize(f,s2,'NEE',int(s['cik']),asof=ASOF)['quarterly'][0]['revenue'])
        s2={**s,'tickers':['OTHER']}
        self.assertFalse(normalize(f,s2,'NEE',int(s['cik']),asof=ASOF)['quarterly'])
    def test_actual_partial_borrowings_no_ratio(self):
        f,s=self.fixtures('AAPL');x=normalize(f,s,'AAPL',int(s['cik']),asof=ASOF)['health']
        e=x['reportedBorrowingComponents']
        self.assertEqual(e['value'],80111000000);self.assertEqual(e['termDebtCorroboration']['value'],78114000000)
        self.assertEqual([r['value'] for r in e['components']],[1997000000,9906000000,68208000000])
        self.assertIsNone(x['debt']);self.assertIsNone(x['netCash']);self.assertIsNone(x['debtEquity'])
        rows=f['facts']['us-gaap']['LongTermDebt']['units']['USD']
        for r in rows:
            if r['end']=='2026-09-26' and r['accn']==e['accession']:r['val']+=1000000
        self.assertIsNone(normalize(f,s,'AAPL',int(s['cik']),asof=ASOF)['health']['reportedBorrowingComponents'])
    def test_no_inferred_utilities_or_borrowing_from_missing(self):
        for t in ('COST','MSFT','AMZN','SHOP','RIVN','BRK-B','BAC','SBUX'):
            f,s=self.fixtures(t) if t in ('AMZN','SHOP','RIVN','BRK-B','BAC','SBUX') else (None,None)
            if not f:continue
            h=normalize(f,s,t,int(s['cik']),asof=ASOF)['health']
            self.assertIsNone(h.get('reportedBorrowingComponents'))
    def test_actual_tesla_and_amazon_maturity_scope(self):
        with ZipFile(Path(os.environ.get('DP_OWNER_SEC_ARCHIVE',str(BASE/'library-read-tn1c9clk/DP-Capital-Public-SEC-Validation.zip')))) as z:
            f=json.loads(z.read('TSLA/companyfacts.json'));s=json.loads(z.read('TSLA/submissions.json'))
        h=normalize(f,s,'TSLA',int(s['cik']),asof=ASOF)['health']
        self.assertEqual(h['reportedLongTermDebt'],7956000000)
        self.assertIn('maturity scope not independently verified',h['reportedLongTermDebtBasis'])
        self.assertIsNone(h['debt'])
        f,s=self.fixtures('AMZN')
        h=normalize(f,s,'AMZN',int(s['cik']),asof=ASOF)['health']
        self.assertIsNone(h['reportedLongTermDebt'])
        self.assertIsNone(h['debt'])
        self.assertIsNone(h['reportedBorrowingComponents'])
    def test_route_actual_owner_capture_no_extra_requests(self):
        from unittest.mock import patch
        import types,re
        from sec_fundamentals import fundamentals
        f,s=self.fixtures('NEE');calls=[]
        market=types.SimpleNamespace(TICKER=re.compile(r'^[A-Z]+$'),cached=lambda key,ttl,load,**kw:load())
        def facts(cik):calls.append(('facts',cik));return f
        def submissions(cik):calls.append(('submissions',cik));return s
        edgar=types.SimpleNamespace(_directory=lambda:{'NEE':int(s['cik'])},_fundamental_facts=facts,_fundamental_submissions=submissions)
        with patch.dict('sys.modules',{'market':market,'edgar':edgar}):
            x=fundamentals({'target':'NEE'},'fixture-only')
        self.assertEqual(x['quarterly'][0]['revenue'],6701000000)
        self.assertEqual(calls,[('facts',int(s['cik'])),('submissions',int(s['cik']))])
    def test_utility_does_not_override_newer_or_conflicting_generic(self):
        f,s=self.fixtures('NEE')
        fc=f['facts']['us-gaap']
        fresh=copy.deepcopy(fc['RegulatedAndUnregulatedOperatingRevenue']['units']['USD'][-1])
        # Exact recent generic total should remain authoritative even when
        # utility is available. Conflicting same-period utility not preferred.
        fresh.update(start='2026-01-01',end='2026-03-31',filed='2026-04-23',accn='0000753308-26-000031',form='10-Q',val=7000000000)
        fc['Revenues']['units']['USD'].append(fresh)
        x=normalize(f,s,'NEE',int(s['cik']),asof=ASOF)
        self.assertEqual(x['quarterly'][0]['revenue'],7000000000)
        self.assertEqual(x['quarterly'][0]['provenance']['revenue']['facts'][0]['tag'],'Revenues')
        f,s=self.fixtures('NEE');fc=f['facts']['us-gaap']
        # One conflicting historical same-filing witness invalidates bridge.
        u=fc['RegulatedAndUnregulatedOperatingRevenue']['units']['USD'];g=fc['Revenues']['units']['USD']
        keys={(r.get('start'),r.get('end'),r.get('accn')) for r in u}
        next(r for r in g if (r.get('start'),r.get('end'),r.get('accn')) in keys)['val']+=1
        x=normalize(f,s,'NEE',int(s['cik']),asof=ASOF)
        self.assertIsNone(x['quarterly'][0]['revenue'])
    def test_partial_borrowings_requires_exact_filed_date(self):
        f,s=self.fixtures('AAPL')
        for r in f['facts']['us-gaap']['CommercialPaper']['units']['USD']:
            if r['end']=='2026-09-26' and r['accn']=='0000320193-26-000026':
                r['filed']=(dt.date.fromisoformat(r['filed'])+dt.timedelta(days=1)).isoformat()
        h=normalize(f,s,'AAPL',int(s['cik']),asof=ASOF)['health']
        self.assertIsNone(h['reportedBorrowingComponents'])
