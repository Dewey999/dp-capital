import numpy as np,pandas as pd,duckdb,json,sys,subprocess,hashlib
from pathlib import Path
root=Path(__file__).parent
tickers=(root/'plan.md').read_text().split('\n\n')[2].split()
us,etf=map(Path,sys.argv[1:])
for path,sha in [(us,'b5277d1291c90e7d03ea983f25575cbec73f837a'),(etf,'c563df608c18e015bf5c5fa62d667244c426739b')]:
    assert subprocess.check_output(['git','-C',path,'rev-parse','HEAD'],text=True).strip()==sha
c=duckdb.read_parquet(str(etf/'data/prices/202[3-6]-*.parquet'),union_by_name=True).order('Date').df().set_index('Date')
panel=[];cuts={};events=[]
for t in tickers:
    path,=us.glob('*/'+t+'/'+t+'.csv')
    x=pd.read_csv(path,parse_dates=['Date']).set_index('Date').loc['2023-01-01':'2026-12-04'].iloc[:,:5]
    x.columns=x.columns.str.lower()
    assert x.index.is_unique and x.index.is_monotonic_increasing
    r=np.log(c[t].reindex(x.index)/x.close)
    ok=(r.abs()<=.02)&np.isfinite(x).all(axis=1)&(x.low>0)&(x.volume>=0)&(x.low<=x[['open','close']].min(axis=1))&(x.high>=x[['open','close']].max(axis=1))
    cuts[t]={str(i.date()):'basis' for i,v in r.diff().items() if abs(v)>.005}
    x=x[ok];x.index=x.index.strftime('%Y-%m-%d')
    cuts[t]={k:v for k,v in cuts[t].items() if k in x.index}
    if t=='ILMN':cuts[t]['2024-06-25']='GRAIL separation'
    print(t,len(x),int((~ok).sum()),len(cuts[t]))
    x.index.name='date'
    panel.append(dict(ticker=t,bars=x.reset_index().to_dict('records')))
    for a,b in zip(panel[-1]['bars'],panel[-1]['bars'][1:]):
        if max(abs(np.log(b[k]/a['close'])) for k in ('open','close'))>=np.log(1.2)-1e-12:
            events.append([t,path.parts[-3],a['date'],b['date'],round(a['close'],2),round(b['close'],2)])
Path('events.json').write_text(json.dumps(events))
raw=json.dumps(panel,allow_nan=False).encode()
Path('new.json').write_bytes(raw)
def sha(b):return hashlib.sha256(b).hexdigest()
ref=root/'checks.json'
if ref.exists():
    Path('new-audit.json').write_text(json.dumps(dict(schema=1,source='US-adjusted',primarySHA256=sha(raw),secondarySHA256=sha(ref.read_bytes()),boundaries=cuts)))
