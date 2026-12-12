"""Construct a separate, pinned public replication sample. No raw prices committed."""
import pandas as pd,sys,json,hashlib,subprocess
from pathlib import Path
a,b=map(Path,sys.argv[1:3])
def rev(root):
    return subprocess.check_output(['git','-C',root,'rev-parse','HEAD'],text=True).strip()
assert rev(a)=='ee56c986b923e3ae6ea3118d286a2552d921d2c5'
def save(name,obj):
    raw=json.dumps(obj,allow_nan=False).encode()
    Path(name).write_bytes(raw)
    return hashlib.sha256(raw).hexdigest()
panel=[]
for t in sorted((a/'data/stocks').iterdir()):
    if not t.is_dir():continue
    data=pd.concat([pd.read_csv(t/str(i)/'ohlcv.csv') for i in range(2023,2027)])
    assert len(data)==990 and data.date.is_unique and data.date.is_monotonic_increasing
    panel.append(dict(ticker=t.name,bars=data.to_dict('records')))
primary=save('panel.json',panel)
import duckdb
assert rev(b)=='c563df608c18e015bf5c5fa62d667244c426739b'
spy=[]
for path in sorted((b/'data/prices').glob('202[3-6]-*.parquet')):
    spy.extend(dict(date=str(d.date()),close=c) for d,c in duckdb.read_parquet(str(path)).project('Date, SPY').filter('SPY IS NOT NULL').order('Date').fetchall())
assert [r['date'] for r in spy]==[r['date'] for r in panel[0]['bars']]
save('market.json',[dict(ticker='SPY',bars=spy)])
reference=Path(__file__).with_name('event-checks.json')
save('audit.json',dict(schema=1,source='Pubmarks',primarySHA256=primary,secondarySHA256=hashlib.sha256(reference.read_bytes()).hexdigest(),boundaries={p['ticker']:{} for p in panel}))
