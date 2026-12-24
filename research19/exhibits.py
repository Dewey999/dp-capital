import datetime,json,sys,time,urllib.request,hashlib
from pathlib import Path
from fetch import symbols
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'integrations/fundamental'))
import reported_q4_eps as q4

def load(path):
    assert path.startswith('/Archives/edgar/data/')
    p=Path(hashlib.sha256(path.encode()).hexdigest()+'.exhibit')
    if not p.exists():
        time.sleep(1.5)
        try:
            req=urllib.request.Request('https://www.sec.gov'+path,headers={'User-Agent':'DP Capital Research github.com/Dewey999/dp-capital'})
            with urllib.request.urlopen(req,timeout=25) as r:p.write_bytes(r.read())
        except OSError as e:raise RuntimeError(str(e)) from e
    return p.read_bytes()

date=datetime.date(2026,12,23)
if __name__=="__main__":
    for s in symbols:
        p=Path(s+'submissions.json')
        if not p.exists() or s in ('SPY','QQQ'):continue
        b=json.loads(p.read_bytes())
        cik=int(b['cik'])
        fy=q4.latest_annual(b,cik,date)
        if fy:
            result=q4.recover_q4_eps(b,s,cik,fy[0].isoformat(),load,date)
            Path(s+'release.json').write_text(json.dumps(result))
            print(s,len(result['reportedQuarterlyEps']),result['limitations'][:1],flush=True)
        import sec_fundamentals,ttm_source_reconciliation
        raw=json.loads(Path(s+'companyfacts.json').read_bytes())
        core=sec_fundamentals.normalize(raw,b,s,cik,asof=date)
        ttm_source_reconciliation.reconcile_ttm(core,raw,b,cik,load,date)
