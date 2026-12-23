import datetime as dt,hashlib,importlib.util,json,pathlib,unittest,zipfile
from urllib.parse import urlsplit
from sec_filing_details import filing_records,_earnings_event
from foreign_issuer_evidence import text
ROOT=pathlib.Path(__file__).resolve().parent.parent.parent.parent
ASOF=dt.date(2026,12,23)
CAPTURES=[('library-read-tn1c9clk','DP-Capital-Public-SEC-Validation.zip'),('library-read-2ldes9uk','DP-Capital-SEC-Industry-Validation.zip'),('library-read-zz75vt_n','DP-Capital-SEC-XOM-Successor.zip'),('library-read-4bygk5j3','DP-Capital-Phase5-Public-SEC.zip'),('library-read-05cd00ab','DP-Capital-Phase9-Public-SEC.zip'),('library-read-cnyaa3q7','DP-Capital-Phase10-Public-SEC.zip')]
def sources():
    profiles={};files={};count=0
    for folder,name in CAPTURES:
        with zipfile.ZipFile(ROOT/folder/name) as z:
            for r in json.loads(z.read('manifest.json'))['requests']:
                if r['status']!='ok':continue
                raw=z.read(r['file']);assert len(raw)==r['bytes'] and hashlib.sha256(raw).hexdigest()==r['sha256']
                files[urlsplit(r['url']).path]=raw;count+=1
                if r['file'].endswith('/submissions.json'):
                    s=r['file'].split('/')[0];p=json.loads(raw);profiles[(s,int(p['cik']))]=p
    return profiles,files,count
def replay():
    profiles,files,count=sources()
    spec=importlib.util.spec_from_file_location('p10_filing',ROOT/'fundamental-phase10-review/integrations/fundamental/sec_filing_details.py')
    old=importlib.util.module_from_spec(spec);spec.loader.exec_module(old)
    result={'verifiedFiles':count,'priorAccepted':0,'newAccepted':0,'additions':[],'capturedRows':0,'missingRows':0}
    for (s,c),p in profiles.items():
        if s not in p.get('tickers',[]):continue
        rows=[r for r in filing_records(p,c,ASOF) if r['form']=='8-K' and '2.02' in [x.strip() for x in r['items'].split(',')]][:2]
        for r in rows:
            raw=files.get(r['base']+r['doc'])
            if raw is None:result['missingRows']+=1;continue
            result['capturedRows']+=1
            before=old._earnings_event(raw,r,s,ASOF);after=_earnings_event(raw,r,s,ASOF)
            if before:
                result['priorAccepted']+=1;assert before==after,(s,r['accession'])
            if after:
                result['newAccepted']+=1
                if not before:result['additions'].append({'ticker':s,**after})
    return result
@unittest.skipUnless(all((ROOT/f/n).exists() for f,n in CAPTURES),'actual captured public sources unavailable')
class ActualDateScope(unittest.TestCase):
    def test_exact_prior_events_unchanged(self):
        r=replay()
        self.assertEqual({x['ticker'] for x in r['additions']},{'META','RIVN'})
        self.assertEqual(r['newAccepted']-r['priorAccepted'],2)
        self.assertTrue(all(x['timingVerified'] is False for x in r['additions']))
    def test_primary_and_exhibit_corroboration(self):
        profiles,files,_=sources();p=profiles['META',1326801];r=next(x for x in filing_records(p,1326801,ASOF) if x['form']=='8-K' and '2.02' in x['items'])
        raw=files[r['base']+r['doc']];e=_earnings_event(raw,r,'META',ASOF);self.assertEqual(e['date'],'2026-10-21');self.assertEqual(e['reportedEventDate'],'2026-10-19')
        self.assertEqual(e['fiscalPeriodEnd'],'2026-09-30');self.assertIs(e['timingVerified'],False)
        exhibit=files[urlsplit(e['exhibitUrl']).path];visible=text(exhibit)
        self.assertIn('October 21, 2026',visible);self.assertIn('today reported financial results for the quarter ended September 30, 2026',visible)
        for bad in [dict(r,date='2026-10-22'),dict(r,base='/Archives/edgar/data/1/000162828026066700/'),dict(r,form='8-K/A')]:
            self.assertIsNone(_earnings_event(raw,bad,'META',ASOF))
        mutated=raw.replace(b'meta-09302026xexhibit991.htm',b'https://example.com/x.htm')
        self.assertNotEqual(raw,mutated);self.assertIsNone(_earnings_event(mutated,r,'META',ASOF))
if __name__=='__main__':print(json.dumps(replay(),indent=2))
