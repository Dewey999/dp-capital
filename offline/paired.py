"""Run with OPENBLAS_NUM_THREADS=1. No network access or production writes."""
from pathlib import Path
import json,sys,importlib.util
import pandas as pd
import numpy as np
from scipy.special import ndtr,stdtr,logit,expit
from scipy.optimize import minimize
from scipy.stats import genpareto
from functools import lru_cache

def load(name):
    spec=importlib.util.spec_from_file_location(name,Path(__file__).with_name(name+'.py'))
    m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m);return m
Q=load('quantile-tail-research')
S=load('shock-downside-research')

def features(panel,market,folder):
    bars=Q.D.history(panel); spy=Q.D.history(market)['SPY']
    si={b['date']:i for i,b in enumerate(spy)}
    events=S.event_index(panel)
    @lru_cache(maxsize=128)
    def context(t,i,n):
        b=bars[t][i+1-n:i+1]; j=si[b[-1]['date']]
        z=Q.D.context(b,spy[j-60:j+1])
        r=np.diff(np.log([x['close'] for x in b]))
        # Observable two-state Markov chain. Estimate transitions and second
        # moments on the prefix, then integrate state forecasts for 1..90 sessions.
        sums=np.r_[0,np.cumsum(r*r)]
        state=(6*(sums[60:]-sums[50:-10])>=1.25**2*(sums[60:]-sums[:-60])).astype(int)
        counts=np.ones((2,2))
        np.add.at(counts,(state[:-1],state[1:]),1)
        P=counts/counts.sum(axis=1)[:,None]
        var=(np.bincount(state,weights=r[59:]**2,minlength=2)+10*np.mean(r*r))/(np.bincount(state,minlength=2)+10)
        prob=np.eye(2)[state[-1]]; pred=[]
        for _ in range(90):
            prob=prob@P;pred.append(prob@var)
        return z,np.cumsum(pred)
    for t in sorted(bars):
        path=Path(folder)/(t+'.jsonl')
        ev={e[0]:e[1] for e in events[t][1]}
        with path.open() as f:
            for line in f:
                r=json.loads(line);i=r['i'];h=r['h']
                assert r['ticker']==t and bars[t][i]['close']==r['spot'] and bars[t][i+h]['date']==r['end']
                assert bars[t][i+h]['close']==r['terminal'] and r['y']==int(r['terminal']<r['k'] if r['side']=='call' else r['terminal']>r['k'])
                z,reg=context(t,i,r['n'])
                tag=set(ev[d] for d in r['events'])
                shock='ordinary' if not tag else next(iter(tag)) if len(tag)==1 else 'mixed'
                a,b=r['sr'];s=r['spot'];u=r['atr']
                sr=[0 if k is None else np.exp(-abs(k-s)/u) for k in (a,b)]
                p=r['p'];wide=1-S.lower(r,'wide_05') if r['side']=='put' else np.nan
                yield (t,r['date'],r['end'],r['dte'],r['side'],r['tier'],r['y'],np.log(r['k']/s),
                    np.log(r['terminal']/s),shock, t+'/'+r['events'][0] if tag else '',
                    p['baseline'],p['garch'],p['har'],p['fhs'],p['switch'],wide,r['anchor']['garch'],
                    Q.scale(r),r['rv'],reg[h-1],*Q.features(r,z,'quantile_context'),*sr,
                    r['rvFallback'],r['harFallback'])
X=['x'+str(i) for i in range(10)]
SR=['support','resistance']
cols='ticker date end dte side tier y k ret shock event base garch har fhs switch wide mass scale rv regime'.split()+X+SR+['rvFallback','harFallback']
def fitq(x,y):
    # Vectorized implementation of the archived pinball optimizer.
    tau=np.array(Q.TAUS)
    w=np.zeros((x.shape[1],len(tau)));w[0]=np.quantile(y,tau)
    for i in range(160):
        e=x@w-y[:,None]
        grad=x.T@np.where(e>0,1-tau,np.where(e<0,-tau,0.))/len(x)
        grad[1:]+=.03*w[1:]
        w-=.22/(1+i/40)*grad
    return w
def quant(train,test,sign,weights=None):
    f=train.loc[sign*train.ret>0].drop_duplicates(['ticker','date','dte'])
    assert len(f)>=200
    w=fitq(f[X].values,np.log(sign*f.ret.values/f.scale.values)) if weights is None else weights
    knots=np.sort(test[X].values@w,axis=1)
    for j in range(1,knots.shape[1]):knots[:,j]=np.maximum(knots[:,j],knots[:,j-1]+1e-6)
    offset=sign*test.k.values
    v=np.log(np.maximum(1e-100,offset)/test.scale.values)
    a=test.mass.values if sign==1 else 1-test.mass.values
    p=a+(1-a)*np.array([Q.conditional_cdf(x,k) for x,k in zip(v,knots)])
    return np.where(offset>0,p,test.garch.values)
def calibrate(train,test,features):
    # Side-specific ridge logistic offsets. Never re-add distances to strikes.
    x=train[features].values
    off=logit(np.clip(train.har.values,1e-6,1-1e-6))
    y=train.y.values
    def fun(w):
        v=off+x@w
        return np.mean(np.logaddexp(0,v)-y*v)+.005*w@w,x.T@(expit(v)-y)/len(y)+.01*w
    fit=minimize(fun,np.zeros(x.shape[1]),jac=True,method='BFGS')
    assert fit.success
    return expit(logit(np.clip(test.har.values,1e-6,1-1e-6))+test[features].values@fit.x)
def predict(train,test,side,weights=None):
    assert train.end.max()<test.date.min()
    sign=1 if side=='call' else -1
    u=train.drop_duplicates(['ticker','date','dte'])
    z=sign*(u.ret.values/u.scale.values+.5*u.scale.values)
    k=test.k.values;s=test.scale.values
    x=sign*(k/s+.5*s)
    p={'Production':test.base.values,'GARCH':test.garch.values}
    q=quant(train,test,sign,weights)
    if sign==1:p['QCB']=.5*(q+test['switch'].values)
    else:p['Wide5']=test.wide.values
    p['Quantile']=q
    p['HAR_range']=test.har.values
    for m in ['rv','regime']:
        v=test[m].values;p['HAR_RV_proxy' if m=='rv' else 'Markov']=ndtr(sign*(k+v/2)/np.sqrt(v))
    p['FHS']=test.fhs.values
    p['Student6']=stdtr(6,x*np.sqrt(1.5))
    # Separate conditional scales on either side of zero, empirically estimated sign mass.
    mass=np.mean(z<=0)
    lo,hi=[np.sqrt(np.mean(a*a)) for a in (z[z<=0],z[z>0])]
    p['Split_t']=np.where(x<=0,2*mass*stdtr(6,x*np.sqrt(1.5)/lo),
                         mass+(1-mass)*(2*stdtr(6,x*np.sqrt(1.5)/hi)-1))
    # Empirical bulk and peaks over threshold on matured directional residuals.
    a=np.sort(z); cut=np.quantile(z,.90);excess=z[z>cut]-cut
    shape,_,scale=genpareto.fit(excess,floc=0)
    assert scale>0
    bulk=np.interp(x,a,(np.arange(len(a))+.5)/len(a))
    p['Empirical']=bulk
    p['EVT']=np.where(x>cut,.9+.1*genpareto.cdf(x-cut,shape,scale=scale),np.minimum(.9,bulk))
    p['Context']=calibrate(train,test,X)
    p['Context_SR']=calibrate(train,test,X+SR)
    for v in p.values():assert np.isfinite(v).all() and v.min()>=0 and v.max()<=1
    return pd.concat([test.reset_index(drop=True),pd.DataFrame(p)],axis=1),list(p)

def run(panel,market,folder,frozen=None):
    df=pd.DataFrame.from_records(features(panel,market,folder),columns=cols)
    assert not df.duplicated(['ticker','date','dte','side','tier']).any()
    print('rows',len(df),'fallback',df[['rvFallback','harFallback']].sum(),flush=True)
    for side in ['call','put']:
        f=df[df.side==side]
        blocks=[]
        for year in ['2025','2026']:
            train=f[f.end<year];test=f[f.date.str.startswith(year)]
            w=None
            if frozen and side=='call':
                report=json.load(open(frozen))
                assert report['unique_positive_training_origins']==12101 and tuple(report['quantiles'])==Q.TAUS
                if year=='2025':test=test[test.date>'2025-06-30']
                w=np.array(report['parameters']['quantile_context']).T
                assert w.shape==(10,8)
            print(side,year,len(train),len(test),flush=True)
            scored,models=predict(train,test,side,w)
            blocks.append(scored)
        frame=pd.concat(blocks,ignore_index=True)
        frame.to_pickle(side+'.pkl')
        Path(side+'.models').write_text(json.dumps(models))
if __name__=='__main__':run(*sys.argv[1:])
