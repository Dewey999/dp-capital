"""Independent arithmetic checks on existing local results, no new model fitting."""
import json
from pathlib import Path
import numpy as np,pandas as pd
def check(folder):
    for side in ['put','call']:
        def read(k):return pd.read_csv(folder/(side+'-'+k+'.csv'))
        a=read('fixed');c=read('selection');e=read('episodes')
        for name,f in a.groupby('group'):
            assert f.n.nunique()==f.observed.nunique()==f.distance.nunique()==1
            np.testing.assert_allclose(f.gain,100*(1-f.loss/f[f.model=='Production'].loss.item()),atol=1e-8)
        w=a.query("group=='weekly'")
        assert w.n.iloc[0]==47313 and w.fallbacks.sum()==0
        assert a.query("group=='shock'").n.iloc[0]==666
        assert c.paths.nunique()==1 and c.paths.iloc[0]*3==w.n.iloc[0]
        assert e.query("tag=='all'").episodes.unique().tolist()==[19]
        for target,f in c.groupby('target'):
            np.testing.assert_allclose(f.vsProd,100*(1-f.pinball/f[f.model=='Production'].pinball.item()),atol=1e-8)
        # Independent selection implementation. Group by available prices then compare.
        groups={}
        for path in Path('runs').glob('*.jsonl'):
            for line in path.open():
                if '"side":"'+side+'"' not in line:continue
                r=json.loads(line)
                if r['dte'] in (4,7):
                    groups.setdefault((r['ticker'],r['date'],r['dte']),[]).append(r)
        for target in [.7,.8]:
            chosen=[min(rows,key=lambda r:(abs(r['p']['baseline']-target),abs(r['spot']-r['k']),r['tier'])) for rows in groups.values()]
            ref=c[(c.model=='Production')&(c.target==target)].iloc[0]
            assert len(chosen)==ref.paths
            otm=[r['terminal']<r['k'] if side=='call' else r['terminal']>r['k'] for r in chosen]
            assert abs(np.mean(otm)*100-ref.observed)<1e-9
            assert abs(np.mean([abs(r['k']/r['spot']-1) for r in chosen])*100-ref.distance)<1e-9
        print(side,'passed')
if __name__=='__main__':check(Path('results'))
