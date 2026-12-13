"""From a completed DP-Unified-Research replay, run python path/to/export.py.
Only aggregate coefficients and a compressed empirical calibration are exported.
"""
from pathlib import Path
import sys,json
import numpy as np,pandas as pd
sys.path.insert(0,str(Path.cwd()))
from orig.run import cdf,logistic,logit,expit
out={}
for h in (1,3,5,7,10,20):
 root=Path('custom3') if h==3 else Path('.')
 b=pd.read_pickle(root/f'auditset/a{h}')
 s=np.hypot(b.H,b.G).values/np.sqrt(2);r=b.rms.values*np.sqrt(h)
 y=b.y.values;move=abs(y)>.5*r;cut=.5*r/s
 bank=b.end<'2020';z=np.sort(y[bank]/s[bank])
 # Midpoint quadrature of the empirical inverse, with duplicates preserved.
 knots=np.round(z[np.floor((np.arange(4096)+.5)*len(z)/4096).astype(int)],7)
 lo=cdf(knots,-cut);up=1-cdf(knots,cut)
 off=logit((lo+up).clip(1e-6,1-1e-6));train=off.copy()
 old=b.end<'2019';e=b.date.str.startswith('2019')
 zz=np.sort(y[old]/s[old]);train[e]=logit((cdf(zz,-cut[e])+1-cdf(zz,cut[e])).clip(1e-6,1-1e-6))
 X=np.c_[np.log(s/r),np.log(b.H/b.G),b[['common','ratio','jump','relative','cycle','vol']]]
 raw=np.load(root/f'auditset/law{h}.npy')[:,4]
 m=np.zeros(len(b))
 for yr in range(2020,2026):
  t=(b.end<str(yr))&(b.date>='2019');e=b.date.str.startswith(str(yr))
  mean=X[t].mean(0);sd=X[t].std(0)
  A=np.c_[np.ones(len(b)),((X-mean)/sd).clip(-4,4)]
  beta=logistic(A[t],move[t].astype(float),train[t],np.r_[500,np.repeat(3000,8)]*np.sqrt(h)*110/16)
  m[e]=expit(off[e]+A[e]@beta)
 p=cdf(knots,0);p0=cdf(z,0)
 d=raw[:,0]*p/p0;u=(1-raw[:,1])*(1-p)/(1-p0)
 q=expit(.5*(np.log(up/lo)+np.log(u/d)));m=(m+d+u)/2
 P=np.c_[m*(1-q),1-m,m*q]
 ev=(y>=-.5*r).astype(int)+(y>.5*r)
 for label,idx in [('dev',(b.date>='2020')&(b.end<'2025')),('exploratory',b.date>='2025')]:
  print(h,label,idx.sum(),-np.log(P[np.arange(len(b)),ev][idx]).mean(),-np.log(np.where(y>0,q,1-q)[idx&move]).mean())
 out[h]=dict(center=mean.tolist(),scale=sd.tolist(),coef=beta.tolist(),knots=knots.tolist(),weights=np.loadtxt(root/f'results/weights{h}.csv',delimiter=',').tolist())
 ix=b.index[(b.symbol=='AAPL')&(b.date=='2025-06-03')][0]
 print('parity',h,P[ix],X[ix],s[ix])
Path(__file__).with_name('calibration.js').write_text('self.splitCalibration='+json.dumps(out,separators=(',',':'),allow_nan=False)+';\n')
