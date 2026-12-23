import datetime as dt,hashlib,json,os,pathlib,unittest,zipfile
from urllib.parse import urlsplit
from foreign_discovery import sixk_target,sixk_exhibit,discover_selected_sixk
from foreign_index_discovery import index_exhibit,discover_selected_index
from foreign_issuer_evidence import annual_evidence,ratio_evidence,quarterly_release,quarterly_statement
ROOT=pathlib.Path(__file__).resolve().parent.parent
B=pathlib.Path(os.environ.get('DP_OWNER_EXPANDED_ARCHIVE',ROOT/'library-read-4bygk5j3/DP-Capital-Phase5-Public-SEC.zip'))
S=pathlib.Path(os.environ.get('DP_OWNER_TSM_ARCHIVE',ROOT/'library-read-t4twqtwq/DP-Capital-Phase6-TSM-SEC.zip'))
P=pathlib.Path(os.environ.get('DP_OWNER_PHASE9_ARCHIVE',ROOT/'library-read-05cd00ab/DP-Capital-Phase9-Public-SEC.zip'))
ASOF=dt.date(2026,12,23)

def verified(z):
    m=json.loads(z.read('manifest.json'))['requests'];out={}
    for r in m:
        raw=z.read(r['file']);assert r['status']=='ok' and len(raw)==r['bytes'] and hashlib.sha256(raw).hexdigest()==r['sha256']
        out[urlsplit(r['url']).path]=(r,raw)
    return out

def replay():
    with zipfile.ZipFile(B) as b,zipfile.ZipFile(S) as s,zipfile.ZipFile(P) as p:
        bm,sm,pm=map(verified,(b,s,p))
        profile=json.loads(b.read('TSM/submissions.json'))
        args=dict(submissions=profile,cik=1046179,ticker='TSM',asof=ASOF)
        instance=next(v for k,v in bm.items() if v[0]['file'].startswith('TSM/') and k.endswith('_htm.xml'))
        directory=next(v for k,v in bm.items() if v[0]['file'].startswith('TSM/') and k.endswith('index.json'))
        annual=annual_evidence(instance[1],url=instance[0]['url'],**args);assert annual
        r=next(v for v in sm.values() if v[0]['file']=='ADR-ratio.htm')
        ratio=ratio_evidence(r[1],annual=annual,url=r[0]['url'],index_raw=directory[1],**args);assert ratio
        files={**bm,**sm,**pm};records=[];release=None;interim=None
        for accession,kind in [('0001046179-26-000726','release'),('0001046179-26-000801','interim')]:
            target=sixk_target(profile,1046179,'TSM',ASOF,accession=accession,report_end='2026-09-30');assert target
            index=next(v for v in pm.values() if accession+'-index' in v[0]['file'])
            primary=next(v for v in pm.values() if v[0]['file'].endswith(target['primary']))
            ip=index_exhibit(index[1],index[0]['url'],target);pp=sixk_exhibit(primary[1],target,profile,1046179)
            assert ip and pp and ip['url']==pp['url'] and pp['kind']==kind
            calls=[]
            def fetch(path):calls.append(path);return files[path][1]
            d=discover_selected_index(profile,1046179,'TSM',fetch,ASOF,accession=accession,report_end='2026-09-30',index_url=index[0]['url'])
            assert d['status']=='source-discovered-not-financially-validated' and len(calls)==2;index_calls=calls[:]
            calls.clear()
            d2=discover_selected_sixk(profile,1046179,'TSM',fetch,ASOF,accession=accession,report_end='2026-09-30')
            assert d2['status']=='source-discovered-not-financially-validated' and d['raw']==d2['raw'] and len(calls)==2
            if kind=='release':release=quarterly_release(d['raw'],annual=annual,ratio=ratio,url=ip['url'],**args);assert release
            else:interim=quarterly_statement(d['raw'],release=release,annual=annual,url=ip['url'],**args);assert interim
            records.append({'kind':kind,'sourceIndex':ip,'sourcePrimary':pp,'indexTwoCallPaths':index_calls,'primaryTwoCallPaths':calls[:],
                            'indexSha256':index[0]['sha256'],'primarySha256':primary[0]['sha256']})
        return {'verified_files':len(bm)+len(sm)+len(pm),'quarter':release,'preciseInterim':interim,'ratio':ratio,'discovery':records,
                'status':'research-only positive real source proof; no automatic quarter requests or runtime ratio dependency'}

@unittest.skipUnless(B.exists() and S.exists() and P.exists(),'actual owner public captures unavailable')
class ActualForeignIndex(unittest.TestCase):
    def test_positive_both_selected_sources(self):
        o=replay();self.assertEqual(o['quarter']['reportedAdrDilutedEps']['value'],4.60);self.assertEqual(o['preciseInterim']['current']['revenue'],1494243284000)
        self.assertEqual(o['preciseInterim']['issuedADSOrdinaryShareRatio'],5)
        self.assertEqual(len(o['discovery']),2)
    def test_wrong_scope_ambiguous_and_missing_type(self):
        with zipfile.ZipFile(B) as b,zipfile.ZipFile(P) as p:
            sub=json.loads(b.read('TSM/submissions.json'))
            a='0001046179-26-000726';t=sixk_target(sub,1046179,'TSM',ASOF,accession=a,report_end='2026-09-30')
            idx=next(v for v in verified(p).values() if a+'-index' in v[0]['file']);url=idx[0]['url'];raw=idx[1]
            self.assertIsNone(index_exhibit(raw,url.replace('000726','000801'),t))
            self.assertIsNone(index_exhibit(raw.replace(b'EX-99.2',b'EX-99.1'),url,t))
            self.assertIsNone(index_exhibit(raw.replace(b'a3q26e_withguidancexfinal.htm',b'../other.htm'),url,t))
            self.assertIsNone(index_exhibit(raw.replace(b'EX-99.1',b'EX-99.9'),url,t))
            calls=[]
            def deny(path):calls.append(path);raise RuntimeError('transport deny')
            r=discover_selected_index(sub,1046179,'TSM',deny,ASOF,accession=a,report_end='2026-09-30',index_url=url)
            self.assertTrue(r['partial']);self.assertEqual(len(calls),1)
if __name__=='__main__':
    print(json.dumps(replay(),indent=2))
