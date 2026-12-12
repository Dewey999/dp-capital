"""Check accelerated quantile fits, probability orientation, sample and scoring identities."""
import numpy as np,pandas as pd,json
import paired as P
Q=P.Q
# Real sample of matured observations. Test equivalence with archived scalar code.
bars=Q.D.history('panel.json');spy=Q.D.history('market.json')['SPY']
train=[]
for line in open('runs/AAPL.jsonl'):
    r=json.loads(line)
    if r['side']!='call' or r['tier']!=0 or r['terminal']<=r['spot'] or r['end']>='2025':continue
    j=r['i'];z=Q.D.context(bars['AAPL'][:j+1],spy[:j+1])
    train.append((r,z,np.log(np.log(r['terminal']/r['spot'])/Q.scale(r))))
    if len(train)==210:break
assert len(train)==210
a=Q.fit(train,'quantile_context')
b=P.fitq(np.array([Q.features(r,z,'quantile_context') for r,z,y in train]),np.array([y for r,z,y in train]))
np.testing.assert_allclose(np.array(a).T,b,atol=1e-10)
for side in ['call','put']:
    f=pd.read_pickle(side+'.pkl')
    assert not f.duplicated(['date','ticker','dte','tier']).any()
    m=json.load(open(side+'.models'))
    assert np.isfinite(f[m]).all().all()
    assert (f.y==((f.ret<f.k) if side=='call' else (f.ret>f.k))).all()
    g=f.sort_values('k',ascending=side=='call').groupby(['ticker','date','dte'])[m].diff()
    assert (g.min()>-1e-9).all(),g.min()
    scores=pd.read_csv(side+'-results.csv')
    for name in ['weekly','all','up','down','shock']:
        subset=scores[scores.group==name]
        assert subset.n.nunique()==subset.distance_pct.nunique()==1
        np.testing.assert_allclose(100*(1-subset.loss/subset.loss.iloc[0]),subset.gain,atol=2e-6)
    print(side,len(f),'validated')
