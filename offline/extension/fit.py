"""Read only the prior development panel's matured training rows, never new securities."""
import sys,json,math
from pathlib import Path
import numpy as np
from scipy.stats import genpareto
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import paired as P
Q=P.Q
def fit(folder):
    seen=set();z=[]
    for f in sorted(Path(folder).glob('*.jsonl')):
        for line in f.open():
            r=json.loads(line)
            if r['end']>='2025' or r['side']!='call':continue
            key=r['ticker'],r['date'],r['dte']
            if key in seen:continue
            seen.add(key)
            s=Q.scale(r);ret=math.log(r['terminal']/r['spot'])
            z.append(ret/s+.5*s)
    assert len(z)>10000
    cut=np.quantile(z,.90);excess=np.array(z)[np.array(z)>cut]-cut
    shape,_,scale=genpareto.fit(excess,floc=0)
    return dict(n=len(z),cut=cut,scale=scale,shape=shape)
if __name__=='__main__':
    # Reuse the existing 2025 public call fit by extracting weights only from
    # its exact training population, as they were never serialized.
    import pandas as pd
    a=pd.DataFrame.from_records((r for r in P.features('panel.json','market.json','runs') if r[2]<'2025' and r[4]=='call' and r[8]>0),columns=P.cols).drop_duplicates(['ticker','date','dte'])
    w=P.fitq(a[P.X].values,np.log(a.ret.values/a.scale.values))
    print(json.dumps(dict(tail=fit('runs'),weights=w.T.tolist(),positive=len(a)),indent=2))
