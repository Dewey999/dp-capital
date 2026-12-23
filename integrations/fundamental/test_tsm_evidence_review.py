import unittest,zipfile
from tsm_evidence_review import *
from pathlib import Path
ZIP=Path(__import__("os").environ.get("DP_OWNER_EXPANDED_ARCHIVE","DP-Capital-Phase5-Public-SEC.zip"))
# Synthetic HTML layout, financial amounts transcribed from the two official exhibits.
Q=b"""<html><p>Taiwan Semiconductor Manufacturing Company Limited and Subsidiaries</p>
<p>In Thousands of New Taiwan Dollars, Except Earnings Per Share</p>
<p>Taiwan-IFRS Accounting Standards</p><table>
<tr><td>For the Three Months Ended September 30</td><td>For the Nine Months Ended September 30</td></tr>
<tr><td>2026</td><td>2025</td><td>2026</td><td>2025</td></tr>
<tr><td>Amount</td><td>%</td><td>Amount</td><td>%</td><td>Amount</td><td>%</td><td>Amount</td><td>%</td></tr>
<tr><td>NET REVENUE (Notes 20, 31 and 37)</td><td>$1,494,243,284</td><td>100</td><td>$989,918,318</td><td>100</td></tr>
<tr><td>NET INCOME ATTRIBUTABLE TO:</td></tr>
<tr><td>Shareholders of the parent</td><td>$763,064,422</td><td>51</td><td>$452,301,407</td><td>46</td></tr>
<tr><td>EARNINGS PER SHARE (NT$, Note 25)</td></tr>
<tr><td>Basic earnings per share</td><td>$29.43</td><td>$17.44</td><td>$78.75</td><td>$46.75</td></tr>
<tr><td>Diluted earnings per share</td><td>$29.43</td><td>$17.44</td></tr>
</table><p>As of September 30, 2026, TSMC's total issued and outstanding ADSs were 1,062,645 thousand units, representing 5,313,225 thousand common shares.</p></html>"""
R=b"""<html>October 15, 2026 -- TSMC (TWSE: 2330, NYSE: TSM) today announced consolidated revenue of NT$1,494.24 billion, net income of NT$763.06 billion, and diluted earnings per share of NT$29.43 (US$4.60 per ADR unit) for the third quarter ended September 30, 2026.</html>"""
class Test(unittest.TestCase):
    def test_annual_actual(self):
        with zipfile.ZipFile(ZIP) as z: raw=z.read("TSM/filings/0001628280-26-025362/tsm-20251231_htm.xml")
        x=annual(raw,url=AURL)
        self.assertEqual(x['fields']['revenue'],3809054300000)
        self.assertEqual(x['fields']['ordinaryDilutedEps'],65.47)
        self.assertEqual(x['fields']['netIncomeAttributableToParent'],1697604000000)
        self.assertIsNone(annual(raw,url=QURL))
        self.assertIsNone(annual(b"<!DOCTYPE x>"+raw,url=AURL))
    def test_quarter_fixture_only(self):
        x=quarter(Q,R,qurl=QURL,rurl=RURL)
        self.assertEqual(x['revenue'],1494243284000)
        self.assertEqual(x['netIncomeAttributableToParent'],763064422000)
        self.assertEqual(x['ordinaryDilutedEps'],29.43)
        self.assertEqual(x['adrDilutedEps']['value'],4.60)
        self.assertEqual(x['priorSameQuarter']['ordinaryDilutedEps'],17.44)
    def test_negative(self):
        for q,r in [(Q.replace(b"5,313,225",b"1,062,645"),R),(Q.replace(b"Taiwan-IFRS",b"US GAAP"),R),(Q.replace(b"2026</td><td>2025",b"2025</td><td>2026",1),R),(Q,R.replace(b"NT$29.43",b"NT$29.44")),(Q,R.replace(b"per ADR unit",b"per ordinary share")),(Q,R.replace(b"September 30, 2026",b"December 31, 2026")),(Q,Q),(Q+Q,R),(Q,R+R)]:
            self.assertIsNone(quarter(q,r,qurl=QURL,rurl=RURL))
        self.assertIsNone(quarter(Q,R,qurl=AURL,rurl=RURL))
if __name__=='__main__':unittest.main()

class CaptureTests(unittest.TestCase):
    def test_actual_supplement(self):
        path=Path(__import__("os").environ.get("DP_OWNER_TSM_ARCHIVE","DP-Capital-Phase6-TSM-SEC.zip"))
        with zipfile.ZipFile(path) as z:
            import json
            manifest=json.loads(z.read('manifest.json'))
            self.assertEqual(len(manifest['requests']),7)
            for rec in manifest['requests']:
                data=z.read(rec['file'])
                self.assertEqual(sha(data),rec['sha256'])
                self.assertEqual(len(data),rec['bytes'])
            x=quarter(z.read('quarterly-statement.htm'),z.read('Q3-2026.htm'),qurl=QURL,rurl=RURL)
            self.assertEqual(x['netIncomeAttributableToParent'],763064422000)
            self.assertEqual(x['adrDilutedEps']['value'],4.6)
            ratio=z.read('ADR-ratio.htm')
            vals=[]
            for name,entry in RELEASES.items():
                e=release_evidence(z.read(name),name=name,url=entry[4],ratio_raw=ratio,ratio_url=RATIOURL)
                vals.append(e['reportedAdrEpsUSD'])
                self.assertIsNone(release_evidence(z.read(name),name=name,url=entry[4],ratio_raw=ratio.replace(b"five (5)",b"one (1)"),ratio_url="https://invalid.test"))
            self.assertEqual(vals,[3.14,3.49,4.31,4.6])
            self.assertIsNone(release_evidence(z.read('Q1-2026.htm'),name='Q2-2026.htm',url=RELEASES['Q2-2026.htm'][4],ratio_raw=ratio,ratio_url=RATIOURL))
