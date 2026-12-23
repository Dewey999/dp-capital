import datetime as dt, unittest, os
from pathlib import Path
from zipfile import ZipFile
from exhibit_discovery import official_exhibit_url
from q4_exhibit_validation import direct_table_eps
class Phase4Exhibits(unittest.TestCase):
    def test_actual_cost_primary(self):
        zpath=Path(os.environ.get('DP_OWNER_INDUSTRY_ARCHIVE','DP-Capital-SEC-Industry-Validation.zip'))
        if not zpath.exists():self.skipTest('owner source unavailable')
        with ZipFile(zpath) as z:
            raw=z.read('COST/filings/0000909832-26-000084/cost-20260924.htm')
        self.assertEqual(official_exhibit_url(raw,909832,'0000909832-26-000084','cost-20260924.htm'),'https://www.sec.gov/Archives/edgar/data/909832/000090983226000084/costex9918-k92426.htm')
    def test_ambiguous_exhibits_rejected(self):
        for raw in (b'<div>99.1. <a href="a.htm">a</a> <a href="b.htm">b</a></div>',
                    b'<div>99.10. <a href="a.htm">a</a></div>',
                    b'<div>99.2. <a href="a.htm">a</a></div>'):
            self.assertIsNone(official_exhibit_url(raw,909832,'0000909832-26-000084','cost-20260924.htm'))
    def test_fiscal_week_column_only(self):
        for weeks in (12,13,14,16,17):
            raw=f'''<table><tr><td></td><td>{weeks} Weeks Ended</td><td>52 Weeks Ended</td></tr><tr><td></td><td>August 30, 2026</td><td>August 30, 2026</td></tr><tr><td>Net income per common share:</td></tr><tr><td>Diluted</td><td>6.75</td><td>20.76</td></tr></table>'''.encode()
            self.assertEqual(direct_table_eps(raw,dt.date(2026,8,30)),6.75)
        for weeks in (15,52,53):
            raw=f'<table><tr><td></td><td>{weeks} Weeks Ended August 30, 2026</td></tr><tr><td>GAAP diluted EPS</td><td>20.76</td></tr></table>'.encode()
            self.assertIsNone(direct_table_eps(raw,dt.date(2026,8,30)))
    def test_actual_cost_q4_reported_current_and_prior(self):
        import hashlib
        from reported_q4_eps import recover_reported_q4
        p=Path(__file__).resolve().parent.parent
        owner=Path(os.environ.get('DP_OWNER_COST_ARCHIVE','DP-Capital-COST-Q4.zip'))
        industry=Path(os.environ.get('DP_OWNER_INDUSTRY_ARCHIVE','DP-Capital-SEC-Industry-Validation.zip'))
        if not (owner.exists() and industry.exists()):self.skipTest('owner source unavailable')
        self.assertEqual(hashlib.sha256(owner.read_bytes()).hexdigest(),'00cfde94df03267db35e863b927208691b431d0885d340dca38cdfa386934f7c')
        import json
        with ZipFile(owner) as z:raw=z.read('COST-Q4.htm')
        self.assertEqual(hashlib.sha256(raw).hexdigest(),'62b82c35537f7f9ad1b0c80a2410e6c6caecf90b1768467b8c2a3bfbef452027')
        with ZipFile(industry) as z:
            primary=z.read('COST/filings/0000909832-26-000084/cost-20260924.htm')
            subs=json.loads(z.read('COST/submissions.json'))
        calls=[]
        def fetch(path):
            calls.append(path)
            if path.endswith('/cost-20260924.htm'):return primary
            if path.endswith('/costex9918-k92426.htm'):return raw
            raise AssertionError(path)
        result=recover_reported_q4(subs,909832,'2026-08-30',fetch,dt.date(2026,12,23))
        proof=result['reportedQuarterlyEps'][0]
        self.assertEqual(proof['value'],6.75)
        self.assertEqual(proof['priorComparable']['end'],'2025-08-31')
        self.assertEqual(proof['priorComparable']['value'],5.87)
        self.assertEqual(len(calls),2)
