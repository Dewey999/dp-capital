/* Isolated SplitHalf inference. No credentials, network requests or fitting. */
'use strict';
importScripts('../assets/js/exchange-calendar.js','../dp-research-shadow/quant-layer.js',
 '../dp-research-shadow/v9-engine-refactor.js','../dp-research-shadow/research-variance.js',
 '../dp-research-shadow/browser-math.js','calibration.js?v=1');
const C=dpExchange, E=DPV9, V=DPResearchVariance, M=DPResearchMath;
const sum=a=>a.reduce((x,y)=>x+y,0), mean=a=>sum(a)/a.length;
const rms=a=>Math.sqrt(mean(a.map(x=>x*x)));
function std(a){const avg=mean(a);return Math.sqrt(sum(a.map(x=>(x-avg)**2))/(a.length-1));}
const clip=(x,v)=>Math.max(-v,Math.min(v,x)), normal=M.ndtr;
function requireValid(ok){if(!ok)throw Error('Unverified or insufficient inputs');}
function empirical(knots,x){
 let i=0,j=knots.length;
 while(i<j){const m=(i+j)>>1;if(knots[m]<=x)i=m+1;else j=m;}
 // Unit-variance Student t(5), via integral of cos(theta)^4.
 const t=Math.atan(x/Math.sqrt(3));
 return .9*i/knots.length+.1*(.5+(t+2*Math.sin(2*t)/3+Math.sin(4*t)/12)/Math.PI);
}
function positiveTail(k,x){
 const prob=[.95,.85,.70,.50,.30,.15,.05,.02];
 const rate=(a,b)=>Math.max(.25,Math.min(a/b,8));
 if(x<k[0])return 1-.05*Math.exp(rate(Math.log(3),k[1]-k[0])*(x-k[0]));
 for(let j=1;j<8;j++)if(x<=k[j])return prob[j-1]+(prob[j]-prob[j-1])*(x-k[j-1])/(k[j]-k[j-1]);
 return .02*Math.exp(-rate(Math.log(2.5),k[7]-k[6])*(x-k[7]));
}
function compute(stock,spy,h,dte){
 const cfg=self.splitCalibration[h],spot=stock.at(-1).close;
 const returns=a=>a.slice(1).map((b,i)=>Math.log(b.close/a[i].close));
 const ret=returns(stock),market=returns(spy).slice(-60),gaps=stock.slice(1).map((b,i)=>Math.log(b.open/stock[i].close));
 const H=Math.sqrt(V.har(V.range(stock),ret,h)),G=Math.sqrt(V.integrated(V.fit(ret),h));
 const s=Math.hypot(H,G)/Math.SQRT2,r=rms(ret.slice(-60)),c=.5*r*Math.sqrt(h);
 const sh=2*M.ndtri(DPQuant.cdf(H/2));
 const mv=std(market),gap=gaps.slice(-60);
 const cycle=mean([63,126,189,252].map(l=>Math.max(...gaps.slice(-l-3,h+3-l).map(Math.abs))))/r;
 const ew=ret.reduce((v,x)=>.94*v+.06*x*x,ret[0]**2);
 const features=[Math.log(s/(2*c)),Math.log(H/G),std(market.slice(-10))/mv,std(gap)/r,
  Math.max(...gap.map(Math.abs))/r,r/mv,cycle,Math.log(Math.sqrt(ew)/r)];
 requireValid([s,c,H,G,sh].every(x=>Number.isFinite(x)&&x>0)&&features.every(Number.isFinite));
 const correction=cfg.coef[0]+sum(features.map((x,i)=>cfg.coef[i+1]*clip((x-cfg.center[i])/cfg.scale[i],4)));
 const cal=x=>empirical(cfg.knots,x/s),p=cal(0),lo=cal(-c),hi=cal(c),m0=lo+1-hi;
 const move=1/(1+Math.exp(-correction)*(1-m0)/m0);
 const context=[1,Math.log(dte/7),Math.log(sh/G),...M.context(stock,spy)].map(x=>clip(x,3));
 const k=cfg.weights.map(row=>sum(row.map((w,i)=>w*context[i]))).sort((x,y)=>x-y);
 for(let i=1;i<8;i++)k[i]=Math.max(k[i],k[i-1]+1e-6);
 const vol=dte<=7?H:Math.sqrt(E.distribution(spot,E.volatilityProfile(stock),dte).variance);
 const drift=dte<=7?h*.25*clip(252*mean(ret.slice(-252).map(Math.expm1)),.2)/252:0;
 const mu=drift-vol**2/2;
 const D=x=>.5*(normal(x/H+H/2)+.95*normal(x/G+G/2)+.05*normal(G/2)*normal(x/(2*G)+G/4)/normal(G/4));
 const U=x=>.5*(positiveTail(k,Math.log(x/sh))+normal((mu-x)/vol)/normal(mu/vol));
 const dc=D(-c),uc=U(c),down=p*dc/D(0),up=(1-p)*uc;
 const m=(move+down+up)/2, q=1/(1+Math.sqrt((lo/(1-hi))*(down/up)));
 const d=m*(1-q),n=1-m,u=m*q;
 requireValid([d,n,u,dc,uc,hi-lo].every(x=>x>0&&x<1)&&Math.abs(d+n+u-1)<1e-12);
 const F=x=>x< -c?d*D(x)/dc:x>c?1-u*U(x)/uc:d+n*(cal(x)-lo)/(hi-lo);
 function price(t){
  let l=-s,b=s;
  for(let j=0;j<20&&(F(l)>=t||F(b)<t);j++){l*=2;b*=2;}
  requireValid(F(l)<t&&F(b)>=t);
  for(let j=0;j<55;j++){const mid=(l+b)/2;if(F(mid)<t)l=mid;else b=mid;}
  return spot*Math.exp(b);
 }
 const [low,median,high,bear,flat,bull]=[.1,.5,.9,d/2,d+n/2,1-u/2].map(price);
 requireValid([low,median,high,bear,flat,bull].every(x=>Number.isFinite(x)&&x>0)&&low<=median&&median<=high&&
  bear<spot*Math.exp(-c)&&flat>=spot*Math.exp(-c)&&flat<=spot*Math.exp(c)&&bull>spot*Math.exp(c));
 const path=end=>Array.from({length:h+1},(_,i)=>i===h?end:spot*(end/spot)**(i/h));
 return {spot,low,median,high,probabilities:[d,n,u],paths:[bear,flat,bull].map(path)};
}
function evaluate({symbol,origin,expiry,asof,stock,benchmark,dte}){
 const now=Date.parse(asof);
 requireValid(C.expectedCompleted(now,1)?.[0]===origin&&Number.isInteger(dte)&&dte>0&&dte<=90&&
  Date.parse(expiry)-Date.parse(origin)===dte*86400000&&C.session(expiry)===true);
 let h=0;
 for(let j=1;j<=dte;j++){
  const day=new Date(Date.parse(origin)+j*86400000).toISOString().slice(0,10);
  requireValid(C.session(day)!==null);if(C.session(day))h++;
 }
 requireValid(self.splitCalibration[h]&&stock.provenance.feed===benchmark.provenance.feed);
 function checked(series,ticker,size){
  const {bars,provenance:p,fetchedAt,receivedAt}=series;
  requireValid(Date.parse(fetchedAt)>=C.closeTime(origin)&&Date.parse(fetchedAt)<=Date.parse(receivedAt)&&
   Date.parse(receivedAt)<=now&&bars.length>=size&&p.verified===true&&!E.historyProblem(bars,now,ticker,p.feed,p));
  const tail=bars.slice(-size);
  requireValid(tail.every(b=>b.volume>0&&(b.trade_count==null||b.trade_count>0)));
  return tail;
 }
 const b=checked(stock,symbol,505),spy=checked(benchmark,'SPY',61);
 requireValid(spy.every((v,i)=>v.date===b[i+444].date));
 return {model:'SplitHalf-preview',theoretical:true,symbol,origin,expiry,h,...compute(b,spy,h,dte)};
}
self.onmessage=({data})=>{
 try{self.postMessage({id:data.id,ok:true,result:evaluate(data.input)});}
 catch{self.postMessage({id:data.id,ok:false});}
};
