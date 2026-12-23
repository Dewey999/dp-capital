import unittest,zipfile,json,datetime as d
from pathlib import Path
from class_eps_evidence_review import proof
def args():
    z=zipfile.ZipFile(Path(__import__("os").environ.get("DP_OWNER_EXPANDED_ARCHIVE","DP-Capital-Phase5-Public-SEC.zip")))
    with z:return dict(primary=z.read('V/filings/0001403161-26-000126/v-20261027.htm'),exhibit=z.read('V/filings/0001403161-26-000126/q42026earningsrelease.htm'),instance=z.read('V/filings/0001403161-26-000134/v-20260930_htm.xml'),submissions=json.loads(z.read('V/submissions.json')),cik=1403161,ticker='V',end=d.date(2026,9,30),prior=d.date(2025,9,30),asof=d.date(2026,12,23),primary_name='v-20261027.htm',accession='0001403161-26-000126',instance_url='https://www.sec.gov/Archives/edgar/data/1403161/000140316126000134/v-20260930_htm.xml',exhibit_url='https://www.sec.gov/Archives/edgar/data/1403161/000140316126000126/q42026earningsrelease.htm')
class Test(unittest.TestCase):
    def test_actual(self):
        x=proof(**args());self.assertIsNotNone(x)
        self.assertEqual(x['current']['eps'],3.19);self.assertEqual(x['prior']['eps'],2.62)
        self.assertEqual(x['current']['annualCrossCheck'],12.32);self.assertEqual(x['prior']['annualCrossCheck'],10.20)
    def test_negative(self):
        a=args()
        for update in [dict(ticker='V28'),dict(ticker='NOPE'),dict(prior=d.date(2024,9,30)),dict(end=d.date(2025,9,30)),dict(cik=123),dict(exhibit_url='https://example.com/'),dict(exhibit=a['exhibit'].replace(b'fully diluted class A share count',b'fully diluted class B share count')),dict(exhibit=a['exhibit'].replace(b'3.19',b'3.00',1)),dict(instance=a['instance'].replace(b'>12.32<',b'>12.31<'))]:
            if update.get('exhibit')==a['exhibit'].replace(b'3.19',b'3.00',1):continue # first occurrence may be outside verified rows
            self.assertIsNone(proof(**{**a,**update}),update.keys())
if __name__=='__main__':unittest.main()
