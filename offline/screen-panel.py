"""Sensitivity only. Adjusted-close changes also flag ordinary cash dividends.
Missing comparators cannot pass this stricter screen. No price substitution.
"""
import json,hashlib,sys,duckdb
from pathlib import Path
import pandas as pd,numpy as np
b=Path(sys.argv[1])
panel=json.load(open('panel.json'))
c=duckdb.read_parquet(str(b/'data/prices/202[3-6]-*.parquet'),union_by_name=True).order('Date').df().set_index('Date')
audit=json.load(open('audit.json'))
selected=[]
for x in panel:
    t=x['ticker']
    if t not in c:
        del audit['boundaries'][t]
        print(t,'missing adjusted series')
        continue
    z=pd.DataFrame(x['bars']).set_index('date').close
    z.index=pd.to_datetime(z.index)
    r=np.log(c[t].reindex(z.index)/z)
    assert np.isfinite(r).all()
    cuts={str(i.date()):'adjustment change' for i,v in r.diff().items() if abs(v)>.005}
    audit['boundaries'][t]=cuts
    selected.append(x)
    print(t,len(cuts))
raw=json.dumps(selected,allow_nan=False).encode()
audit['primarySHA256']=hashlib.sha256(raw).hexdigest()
Path('screened.json').write_bytes(raw)
Path('screened-audit.json').write_text(json.dumps(audit,indent=2))
