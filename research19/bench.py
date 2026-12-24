import csv,datetime,hashlib,json,subprocess,sys,time,types
from pathlib import Path
from fetch import symbols
from verify import proof
from exhibits import q4

root=Path(__file__).resolve().parents[1]
base='1c7163d9950cf7c1c85d01ff549309af73cc34a8'
source='integrations/fundamental/sec_fundamentals.py'
sys.path.insert(0,str(root/'integrations/fundamental'))
import sec_fundamentals as final
from ttm_source_reconciliation import reconcile_ttm
from sec_reliability import SingleFlight

def replay(path):
    p=Path(hashlib.sha256(path.encode()).hexdigest()+'.exhibit')
    if not p.exists():raise RuntimeError('No offline exhibit')
    return p.read_bytes()

def enrichment(core):
    annual=q4.latest_annual(b,cik,date)
    if not annual:return {}
    return q4.recover_q4_eps(b,s,cik,annual[0].isoformat(),replay,date,core_evidence=core,cache_get=SingleFlight().get)


def module(code):
    m=types.ModuleType('replay')
    exec(code,m.__dict__)
    return m

baseline=module(subprocess.check_output(['git','-C',root,'show',base+':'+source]))
code=(root/source).read_text()
target=module(code[:code.index('        # Preserve only reviewed')] + '''
        for key in ("grossProfit","operatingIncome","ocf","capex"):
            rows[key] = []
''' + code[code.index('    elif financial:',code.index('        # Preserve only reviewed')):])
date=datetime.date(2026,12,23)
def load(name):
    p=Path(name+'.json')
    return json.loads(p.read_bytes()) if p.exists() else {}

def fiscal(a,b):
    rec=b['filings']['recent']
    ends=dict(zip(rec['accessionNumber'],rec['reportDate']))
    labels={}
    for node in a['facts'].get('us-gaap',{}).values():
        for v in node['units'].get('USD',[]):
            if v['form'] in ('10-Q','10-K') and v.get('fy') and v['end']==ends.get(v['accn']):
                labels.setdefault(v['end'],set()).add(f"{v['fp']} {v['fy']}")
    return {k:next(iter(v)) for k,v in labels.items() if len(v)==1}

def lookup(obj,label,k):
    vals={v for l,key,v,t in obj.get('values',[]) if l==label and k==key}
    return next(iter(vals)) if len(vals)==1 else None

def save(name,rows):
    with open(name+'.csv','w') as f:
        w=csv.DictWriter(f,fieldnames=rows[0])
        w.writeheader()
        w.writerows(rows)

cells=[];perf=[];issuers=[];receipts={}
for s in symbols:
    a,b=load(s+'companyfacts'),load(s+'submissions')
    issuer=dict(symbol=s,cik=b.get('cik'),name=b.get('name'),sic=b.get('sic'),quarters=0,annual=0)
    issuers.append(issuer)
    if s in ('SPY','QQQ'):
        issuer.update(status='ETF',cik='0001067839' if s=='QQQ' else b['cik'],name='Invesco QQQ Trust Series 1' if s=='QQQ' else b['name'])
        continue
    if not a or not b:
        issuer.update(status='retrieval failure')
        continue
    cik=int(b['cik'])
    assert cik==int(a['cik']) and s in b['tickers']
    ed,ob=load(s+'edgar'),load(s+'openbb')
    release=load(s+'release')
    labels=fiscal(a,b)
    models={}
    for name,m in [('baseline',baseline),('targeted',target),('candidate',final)]:
        start=time.perf_counter()
        res=m.normalize(a,b,s,cik,asof=date)
        res=reconcile_ttm(res,a,b,cik,replay,date)
        payload=json.dumps(res,allow_nan=False)
        elapsed=1000*(time.perf_counter()-start)
        models[name]=json.loads(payload)
        perf.append(dict(symbol=s,model=name,cold_ms=round(elapsed,3)))
    for name,obj in [('edgar',ed),('openbb',ob)]:
        perf.append(dict(symbol=s,model=name,cold_ms=obj.get('ms')))
    for row,obj in zip(perf[-5:],list(models.values())+[ed,ob]):
        cache=SingleFlight()
        cache.get(s,1800,lambda:obj)
        start=time.perf_counter()
        for _ in range(100):cache.get(s,1800,lambda:obj)
        row['cached_ms']=round(10*(time.perf_counter()-start),4)
    before=models['baseline']
    after=models['candidate']
    issuer.update(quarters=len(before['quarterly']),annual=len(before['annual']),status='matched' if before['quarterly'] else 'no normalized quarters')
    extras=[enrichment(r) for r in models.values()]
    receipts[s]=dict(core=after,exhibit=extras[-1])
    overlays=json.loads(subprocess.check_output(['node',str(root/'research19/render.js')],input=json.dumps([{**r,**e} for r,e in zip(models.values(),extras)]).encode()))
    for name,rows in zip(['phase20','targetWithExhibit','hybrid'],overlays):
        models[name]={**models[dict(phase20='baseline',targetWithExhibit='targeted',hybrid='candidate')[name]],'quarterly':rows}
    for freq in ['quarterly','annual','health','ttm']:
        series={n:v[freq] if isinstance(v[freq],list) else [v[freq]] for n,v in models.items()}
        keys=list(final.METRICS)+['fcf']
        if freq=='health':keys=['cash','debt','netCash','currentRatio','debtEquity']
        if freq=='ttm':keys=['revenue','netIncome','fcf','grossProfit','operatingIncome','netMargin','grossMargin','operatingMargin','fcfMargin']
        for idx,r in enumerate(series['baseline']):
            end=r.get('end')
            if not end:continue
            assert all(rows[idx].get('end')==end and rows[idx].get('start')==r.get('start') for rows in series.values())
            label=labels.get(end,'')
            if freq=='quarterly':label=label.replace('FY','Q4')
            for k in keys:
                record=dict(symbol=s,period=freq,start=r.get('start'),end=end,metric=k)
                record.update({n:rows[idx].get(k) for n,rows in series.items()})
                row=series['candidate'][idx]
                pr=row.get('provenance',{}).get(k,{})
                ref=proof(pr) if freq in ('quarterly','annual') else None
                record.update(edgar=lookup(ed,label,k),openbb=lookup(ob,freq+end,k),original=ref,method=pr.get('method'),accession=row.get('accession'))
                if freq not in ('quarterly','annual'):record.update(edgar=None,openbb=None)
                cells.append(record)
save('cells',cells);save('performance',perf);save('issuers',issuers)
Path('receipts.json').write_text(json.dumps(receipts))
Path('manifest.txt').write_text(''.join(hashlib.sha256(p.read_bytes()).hexdigest()+'  '+p.name+'\n' for p in sorted(Path('.').iterdir()) if p.suffix in ('.htm','.exhibit') or p.name.endswith(('companyfacts.json','submissions.json','tickers.json','older.json','funds.json'))))
