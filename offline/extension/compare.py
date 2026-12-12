"""Read-only joint replay analysis. Only writes summary CSVs to a new results folder."""
import json,sys,math
from pathlib import Path
from functools import lru_cache
import numpy as np,pandas as pd
from scipy.special import ndtr
from scipy.stats import genpareto,binomtest
here=Path(__file__).resolve().parent
sys.path.insert(0,str(here.parent))
import paired
Q,S=paired.Q,paired.S
dev=json.loads((here/'development.json').read_text())
tail=dev['tail']
key=['ticker','date','dte']
def cases(panel,market,folder,side,archive=None):
    bars=Q.D.history(panel);spy=Q.D.history(market)['SPY']
    idx={b['date']:i for i,b in enumerate(spy)}
    assert len(idx)==len(spy)
    events=S.event_index(panel)
    @lru_cache(maxsize=4)
    def context(t,i,n):
        j=idx[bars[t][i]['date']]
        assert n>=200
        return Q.D.context(bars[t][i-60:i+1],spy[j-60:j+1])
    if archive:
        report=json.load(open(archive))
        assert report['unique_positive_training_origins']==12101 and tuple(report['quantiles'])==Q.TAUS
        weights=report['parameters']['quantile_context']
    else:weights=dev['weights']
    assert np.shape(weights)==(8,10) and np.isfinite(weights).all()
    for t in sorted(bars):
        ev={e[0]:e[1] for e in events[t][1]}
        with open(Path(folder)/(t+'.jsonl')) as f:
            for line in f:
                if '"side":"'+side+'"' not in line:continue
                r=json.loads(line);i=r['i'];j=i+r['h']
                assert r['side']==side and r['ticker']==t
                if archive and side=='call' and r['date']<='2025-06-30':continue
                assert bars[t][i]['date']==r['date'] and bars[t][i]['close']==r['spot']
                assert bars[t][j]['date']==r['end'] and bars[t][j]['close']==r['terminal']
                assert r['y']==int(r['terminal']<r['k'] if side=='call' else r['terminal']>r['k'])
                tags={ev[d] for d in r['events']}
                shock=next(iter(tags)) if len(tags)==1 else 'mixed' if tags else 'ordinary'
                event=r['events'][0] if tags else ''
                k=math.log(r['k']/r['spot']);ret=math.log(r['terminal']/r['spot'])
                p=r['p'];har=p['har']
                if side=='call':
                    q=.5*(Q.predict(r,context(t,i,r['n']),'quantile_context',weights)+p['switch'])
                    s=Q.scale(r);z=k/s+s/2
                    # GPD replaces only the HAR component beyond the cut. Match survival at the join.
                    evt=har
                    if z>tail['cut']:
                        evt=1-ndtr(-tail['cut'])*genpareto.sf(z-tail['cut'],tail['shape'],scale=tail['scale'])
                    predictions=(q,har,.75*q+.25*har,.75*q+.25*p['gjr'],.75*q+.25*evt)
                else:
                    w=1-S.lower(r,'wide_05')
                    predictions=(w,har,.5*(w+har),.25*w+.75*har)
                yield (t,r['date'],r['dte'],r['tier'],r['y'],k,ret,event,shock,r['harFallback'],p['baseline'],*predictions)

def date_means(f,values):
    a=pd.DataFrame(values)
    return a.groupby([f.date.to_numpy(),f.ticker.to_numpy()]).mean().groupby(level=0).mean().values

def bootstrap(v,length,reference):
    rng=np.random.default_rng(91373);n=len(v)
    samples=[]
    for _ in range(50):
        start=rng.integers(0,n,(100,math.ceil(n/length),1))
        ids=((start+np.arange(length))%n).reshape(100,-1)[:,:n]
        samples.append(v[ids].mean(axis=1))
    m=np.vstack(samples)
    gain=100*(1-m/m[:,[reference]])
    return np.quantile(gain,[.025,.975,.025/6,1-.025/6],axis=0)

def episode(f,l,models,side):
    out=[]
    # First event per path, then equal weight per security-event, then date, then episode.
    for tag in ['all','up','down']:
        mask=(f.event!='') if tag=='all' else (f.shock==tag)
        if not mask.any():continue
        g=pd.DataFrame(l[mask],columns=models).groupby([f.event[mask].values,f.ticker[mask].values]).mean()
        g.to_csv('results/'+side+'-'+tag+'-events.csv',index_label=['date','ticker'])
        dates=g.groupby(level=0).mean()
        ids=(pd.to_datetime(dates.index).to_series().diff().dt.days>7).cumsum()
        a=dates.groupby(ids.values).mean().values
        for j,m in enumerate(models):
            delta=a[:,1]-a[:,j];wins=int(sum(delta>0));n=int(sum(delta!=0))
            loo=a.sum(axis=0)-a
            sensitivity=100*(1-loo[:,j]/loo[:,0]) if len(a)>1 else [np.nan]
            out.append(dict(tag=tag,model=m,events=len(g),dates=len(dates),episodes=len(a),
                vsProd=100*(1-a[:,j].mean()/a[:,0].mean()),vsLeader=100*(1-a[:,j].mean()/a[:,1].mean()),
                wins=wins,nonTies=n,sign_p=binomtest(wins,n).pvalue if n else 1,
                minOmit=min(sensitivity),maxOmit=max(sensitivity)))
    pd.DataFrame(out).to_csv('results/'+side+'-episodes.csv',index=False)

def selection(f,models,side):
    a=f.copy();a['distance']=abs(np.expm1(a.k))
    a=a.sort_values(key+['distance','tier']).reset_index(drop=True)
    ids=a.groupby(key,sort=False).ngroup().values
    starts=np.flatnonzero(np.r_[True,np.diff(ids)!=0])
    counts=np.diff(np.r_[starts,len(a)])
    assert counts.max()<=3
    ret=a.ret.values*(1 if side=='call' else -1)
    strike=np.abs(a.k.values)
    out=[]
    for target in [.70,.80]:
        losses=[];rows=[]
        for model in models:
            err=abs(a[model].values-target)
            grid=np.full((len(starts),3),np.inf)
            grid[ids,np.arange(len(a))-starts[ids]]=err
            ix=starts+grid.argmin(axis=1)
            b=a.iloc[ix]
            gap=ret[ix]-strike[ix]
            loss=1e4*gap*(target-(gap<0).astype(float))
            losses.append(loss)
            if model==models[0]:base=strike[ix]
            danger=b.shock==('up' if side=='call' else 'down')
            rows.append(dict(model=model,target=target,paths=len(ix),single=int(sum(counts==1)),
                predicted=100*b[model].mean(),observed=100*b.y.mean(),distance=100*b.distance.mean(),
                changed=100*np.mean(strike[ix]!=base),targetError=100*err[ix].mean(),
                adverseN=int(danger.sum()),adverseOTM=100*b.y[danger].mean(),
                adversePinball=loss[danger].mean()))
        daily=date_means(b,np.array(losses).T);avg=daily.mean(axis=0)
        ci=bootstrap(daily,10,1)
        for j,r in enumerate(rows):
            out.append(dict(**r,pinball=avg[j],vsProd=100*(1-avg[j]/avg[0]),vsLeader=100*(1-avg[j]/avg[1]),lo=ci[0,j],hi=ci[1,j]))
    pd.DataFrame(out).to_csv('results/'+side+'-selection.csv',index=False)

def evaluate(panel,market,folder,side,archive=None):
    models=['Production']+(['QCB','HAR','QCB_HAR','QCB_GJR','QCB_EVT'] if side=='call' else ['Wide5','HAR','Mix50','HAR75'])
    f=pd.DataFrame.from_records(cases(panel,market,folder,side,archive),columns=key+['tier','y','k','ret','event','shock','fallback']+models)
    assert len(f)>0 and not f.duplicated(key+['tier']).any()
    p=f[models].values
    assert np.isfinite(p).all() and p.min()>=0 and p.max()<=1
    assert (f.sort_values('k',ascending=side=='call').groupby(key)[models].diff().min()>-1e-7).all()
    p=p.clip(1e-6,1-1e-6);y=f.y.values[:,None];loss=-np.log(np.where(y,p,1-p))
    w=f.dte.isin([4,7]);e=f.event!=''
    groups={'all':f.dte>0,'weekly':w,'shock':w&e,'ordinary':w&~e,'up':w&(f.shock=='up'),'down':w&(f.shock=='down')}
    for yr in sorted(set(f.date.str[:4])):
        year=f.date.str.startswith(yr)
        groups['weekly'+yr]=w&year;groups['shock'+yr]=w&e&year
    for d in Q.DTE:groups['DTE'+str(d)]=f.dte==d
    results=[];intervals=[]
    for name,mask in groups.items():
        if not mask.any():continue
        a=loss[mask];v=p[mask];z=y[mask]
        avg=a.mean(axis=0)
        if name in ['all','weekly'] or name.startswith('weekly'):
            daily=date_means(f[mask],a);avg=daily.mean(axis=0)
            if name in ['all','weekly']:
                for size in ([10,20] if name=='weekly' else [65,90]):
                    for ref in [0,1]:
                        ci=bootstrap(daily,size,ref)
                        for j,m in enumerate(models):
                            intervals.append(dict(group=name,model=m,ref=models[ref],block=size,gain=100*(1-avg[j]/avg[ref]),
                                low=ci[0,j],high=ci[1,j],familyLow=ci[2,j],familyHigh=ci[3,j]))
        for j,m in enumerate(models):
            ece=np.abs(np.bincount((10*v[:,j]).astype(int),weights=v[:,j]-z[:,0])).sum()/len(v)
            results.append(dict(group=name,model=m,n=len(v),loss=avg[j],gain=100*(1-avg[j]/avg[0]),
                vsLeader=100*(1-avg[j]/avg[1]),ece=100*ece,brier=np.mean((v[:,j]-z[:,0])**2),
                bias=100*(v[:,j].mean()-z.mean()),observed=100*z.mean(),distance=100*np.abs(np.expm1(f.k[mask])).mean(),
                fallbacks=int(f.fallback[mask].sum())))
    pd.DataFrame(intervals).to_csv('results/'+side+'-intervals.csv',index=False)
    r=pd.DataFrame(results)
    r.to_csv('results/'+side+'-fixed.csv',index=False)
    print(r.pivot(index='model',columns='group',values='gain').reindex(columns=['all','weekly','up','down','shock']).round(3),flush=True)
    episode(f[w],loss[w],models,side)
    selection(f[w],models,side)
    if archive and side=='put':
        assert len(f)==388381
        for k,target in [('weekly',1.591),('shock',3.026),('down',5.167)]:
            assert abs(r.loc[(r.group==k)&(r.model=='Wide5'),'gain'].item()-target)<.00051
if __name__=='__main__':
    Path('results').mkdir()
    panel,market,folder,*extra=sys.argv[1:]
    for side in ['put','call']:evaluate(panel,market,folder,side,*extra)
