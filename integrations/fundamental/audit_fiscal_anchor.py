"""Matched 52-company source replay of fiscal-anchor change; no network."""
import datetime as dt,glob,hashlib,importlib.util,json,os,pathlib,zipfile
ROOT=pathlib.Path(os.environ.get("DP_PHASE14_WORKSPACE",str(pathlib.Path(__file__).resolve().parents[3])))
ASOF=dt.date(2026,12,23)
def mod(path,name):
    spec=importlib.util.spec_from_file_location(name,path);m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m);return m
def load():
    # Match real ticker and exact issuer ID from existing captured metadata.
    desired={p.name[:-9] for p in (ROOT/'fundamental-phase13-evidence/installed-replays').glob('*-p13.json')}
    result={}
    for p in sorted(ROOT.glob('library-read-*/*.zip')):
        with zipfile.ZipFile(p) as z:
            if 'manifest.json' not in z.namelist():continue
            m=json.loads(z.read('manifest.json'))
            for t in desired:
                n=t+'/submissions.json';f=t+'/companyfacts.json'
                if n not in z.namelist() or f not in z.namelist():continue
                subraw=z.read(n);cfraw=z.read(f);sub=json.loads(subraw);cf=json.loads(cfraw)
                if not any(str(x).upper().replace('.','-')==t for x in sub.get('tickers',[])):continue
                c=int(sub['cik'])
                if c!=int(cf['cik']):continue
                if t=='XOM' and c!=2115436:continue
                for raw,name in ((subraw,n),(cfraw,f)):
                    rr=[r for r in m['requests'] if r['file']==name and r['status']=='ok']
                    assert len(rr)==1 and len(raw)==rr[0]['bytes'] and hashlib.sha256(raw).hexdigest()==rr[0]['sha256'],(t,name)
                if t in result:assert result[t][0]==c
                result[t]=(c,sub,cf)
    assert len(result)==52,(len(result),desired-result.keys())
    return result

def audit():
    before=mod(ROOT/'fundamental-phase13-review/integrations/fundamental/sec_fundamentals.py','before')
    after=mod(pathlib.Path(__file__).resolve().with_name('sec_fundamentals.py'),'after')
    outputs={}
    for t,(c,sub,cf) in load().items():
        b=before.normalize(cf,sub,t,c,asof=ASOF);a=after.normalize(cf,sub,t,c,asof=ASOF)
        diff={k:{'before':b[k],'after':a[k]} for k in b.keys()|a.keys() if b.get(k)!=a.get(k)}
        if diff:
            outputs[t]={'changedKeys':sorted(diff),'changes':diff,'annualBefore':[r['end'] for r in b['annual']],'annualAfter':[r['end'] for r in a['annual']],
                        'quarterlyBefore':[r['end'] for r in b['quarterly']],'quarterlyAfter':[r['end'] for r in a['quarterly']]}
    return {'matched':52,'exact':52-len(outputs),'changed':outputs}
if __name__=='__main__':print(json.dumps(audit(),indent=2,allow_nan=False))
