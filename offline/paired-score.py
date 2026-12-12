"""Summaries for locally generated paired.py outputs only."""
import pandas as pd,numpy as np,json
from pathlib import Path

def interval(daily,length,idx=0):
    # Paired circular date blocks; common random draws for every forecast.
    n=len(daily)
    rng=np.random.default_rng(731)
    out=[]
    for _ in range(20):
        first=rng.integers(n,size=(100,(n+length-1)//length,1))
        ids=((first+np.arange(length))%n).reshape(100,-1)[:,:n]
        out.append(daily[ids].mean(axis=1))
    a=np.vstack(out)
    return np.quantile(100*(1-a/a[:,[idx]]),[.025,.975],axis=0)
def score(side):
    f=pd.read_pickle(side+'.pkl')
    models=json.loads(Path(side+'.models').read_text())
    p=f[models].values.clip(1e-6,1-1e-6);y=f.y.values[:,None]
    ll=pd.DataFrame(-np.log(np.where(y,p,1-p)),columns=models)
    week=f.dte.isin([4,7]); shock=week&(f.shock!='ordinary')
    print(side,len(f),week.sum(),shock.sum(),f.loc[shock].groupby('shock').event.nunique())
    groups={'all':f.dte>0,'weekly':week,'shock':shock,'up':week&(f.shock=='up'),'down':week&(f.shock=='down'),
            'ordinary':week&(f.shock=='ordinary'),'Friday_weekly':week&(pd.to_datetime(f.end).dt.weekday==4)}
    for year in ('2025','2026'):
        groups['weekly'+year]=week&f.date.str.startswith(year)
        groups['shock'+year]=shock&f.date.str.startswith(year)
    for d in sorted(f.dte.unique()):groups['dte'+str(d)]=f.dte==d
    for name,mask in [('high',f.x8>=np.log(1.25)),('low',f.x8<np.log(.8)),('mid',f.x8.between(np.log(.8),np.log(1.25),inclusive='left'))]:
        groups[name]=week&mask
    for tier in range(3):groups['tier'+str(tier)]=week&(f.tier==tier)
    for t in sorted(f.ticker.unique()):groups[t]=week&(f.ticker==t)
    results=[];paired=[]
    for name,mask in groups.items():
        if not mask.any():continue
        a=ll[mask];v=p[mask];z=y[mask]
        avg=a.mean().values
        ci=np.full((2,len(models)),np.nan)
        if name in ['weekly','all']:
            daily=a.groupby([f.date,f.ticker]).mean().groupby(level=0).mean().values
            avg=daily.mean(axis=0)
            length=10 if name=='weekly' else 65
            ci=interval(daily,length)
            for m in ('QCB' if side=='call' else 'Wide5','Context'):
                idx=models.index(m)
                low,high=interval(daily,length,idx)
                for j,model in enumerate(models):
                    paired.append(dict(group=name,reference=m,model=model,gain=100*(1-avg[j]/avg[idx]),lo=low[j],hi=high[j]))
        ece=[]
        for col in v.T:
            bins=np.floor(col*10).astype(int)
            ece.append(abs(np.bincount(bins,weights=col-z[:,0])).sum()/len(col))
        for j,m in enumerate(models):
            results.append(dict(group=name,model=m,n=len(a),loss=avg[j],gain=100*(1-avg[j]/avg[0]),
                lo=ci[0,j],hi=ci[1,j],brier=np.mean((v[:,j]-z[:,0])**2),ece_pp=100*ece[j],
                bias_pp=100*(v[:,j].mean()-z.mean()),observed_pct=z.mean()*100,
                distance_pct=100*np.abs(np.expm1(f.k[mask])).mean()))
    pd.DataFrame(paired).to_csv(side+"-paired.csv",index=False,float_format="%.8f")
    events=ll[shock].groupby(f.event).mean()
    events.to_csv(side+'-events.csv')
    days=events.groupby(events.index.str.split('/').str[1]).mean()
    omit=days.apply(lambda col:(col.sum()-col)/(len(days)-1))
    gains=100*(1-omit.div(omit.Production,axis=0))
    robust=pd.DataFrame(dict(eventGain=100*(1-events.mean()/events.Production.mean()),dayGain=100*(1-days.mean()/days.Production.mean()),minLOO=gains.min(),maxLOO=gains.max()))
    robust.to_csv(side+'-robust.csv')
    scores=pd.DataFrame(results)
    scores.to_csv(side+'-results.csv',index=False,float_format='%.9f')
    print(scores.pivot(index='model',columns='group',values='gain')[['all','weekly','weekly2025','weekly2026','shock','up','down','high','low']].round(3).to_string())
    print(scores[scores.group=='weekly'].set_index('model')[['loss','lo','hi','brier','ece_pp','bias_pp','distance_pct']].round(4).to_string())
    print(robust.round(2))
for side in ['call','put']:score(side)
