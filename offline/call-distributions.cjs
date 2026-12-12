'use strict';
// Research only. Every candidate defines one monotone CDF on log terminal return.
// Fixed candidate choices, not fitted to confirmation report.
const assert=require('node:assert/strict'),Q=require('../quant-layer'),C=require('./candidate-distributions.cjs');
const mean=a=>a.reduce((s,x)=>s+x,0)/a.length;
const positive=x=>Number.isFinite(x)&&x>0;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const normal=(v,m)=>positive(v)&&Number.isFinite(m)?x=>Q.cdf((x-m)/Math.sqrt(v)):null;
function seed(s){let x=2166136261;for(const c of s)x=Math.imul(x^c.charCodeAt(0),16777619);return x>>>0;}
function splice(lower,upper){
 if(!lower||!upper)return null;
 const a=lower(0),b=upper(0);
 if(!(a>0&&a<1&&b>0&&b<1))return null;
 // Exact lower CDF below spot; conditional upper tail normalized to match at spot.
 return x=>clamp(x<=0?lower(x):1-(1-a)*(1-upper(x))/(1-b),0,1);
}
function empirical(samples,v,m){
 if(!samples?.length||!positive(v)||!Number.isFinite(m))return null;
 const mu=mean(samples),sd=Math.sqrt(mean(samples.map(x=>(x-mu)**2)));
 if(!positive(sd))return null;
 const sorted=samples.map(x=>m+(x-mu)*Math.sqrt(v)/sd).sort((a,b)=>a-b);
 const a=[],q=[];
 for(let i=0;i<sorted.length;){
  let j=i+1;while(j<sorted.length&&sorted[j]===sorted[i])j++;
  a.push(sorted[i]);q.push((i+j)/(2*sorted.length));i=j;
 }
 if(a.length<2)return null;
 q[0]=0;q[q.length-1]=1;
 // Continuous interpolation with a fixed 10% Gaussian tail component.
 // Prevents claiming impossible outcomes solely because a finite sample missed them.
 const smooth=normal(v,m);
 return x=>{
  let p;
  if(x<=a[0])p=0;
  else if(x>=a.at(-1))p=1;
  else{
   let lo=0,hi=a.length-1;
   while(hi-lo>1){const k=(lo+hi)>>1;if(a[k]<=x)lo=k;else hi=k;}
   p=q[lo]+(q[hi]-q[lo])*(x-a[lo])/(a[hi]-a[lo]);
  }
  return .9*p+.1*smooth(x);
 };
}
function prepare(past,hs,key,n=1024){
 const r=past.slice(1).map((b,i)=>Math.log(b.close/past[i].close)),range=C.range(past),g=C.fit(r);
 // Shrink trailing simple-drift proxy toward zero; cap annualized estimate.
 const recent=r.slice(-252),annual=clamp(252*mean(recent.map(x=>Math.expm1(x))),-.20,.20);
 const drift=.25*annual/252;
 const sim=C.paths(g,hs,n,seed(key),'fhs');
 return {r,range,g,drift,sim};
}
function distributions(c,h,base){
 const g=C.integrated(c.g,h),v=C.har(c.range,c.r,h);
 const b=normal(base,-base/2),l=normal(g,-g/2),u=normal(v,-v/2);
 const zero=normal(v,0),shrink=normal(v,-v/2+h*c.drift),fixed=normal(v,-v/2+h*.06/252);
 const fhs=empirical(c.sim?.[h],v,-v/2);
 return {baseline:b,garch:l,har:u,har_zero_log:zero,har_shrink:shrink,har_fixed6:fixed,har_fhs:fhs,
  splice_base:splice(l,b),splice_har:splice(l,u),splice_zero:splice(l,zero),
  splice_shrink:splice(l,shrink),splice_fixed6:splice(l,fixed),splice_fhs:splice(l,fhs)};
}
function predictions(ds,spot,k,side){
 const x=Math.log(k/spot),p={},fallback=[];
 for(const [m,f] of Object.entries(ds)){
  const q=f?.(x),v=Number.isFinite(q)?q:ds.baseline(x);
  if(!Number.isFinite(q))fallback.push(m);
  p[m]=side==='call'?v:1-v;
 }
 return {p,fallback};
}
module.exports={prepare,distributions,predictions,splice,normal,empirical};
if(require.main===module){
 const l=normal(.01,-.005),u=normal(.04,.002),f=splice(l,u);
 assert.equal(f(-.1),l(-.1));assert.equal(f(0),l(0));assert(Math.abs(f(1e-10)-f(0))<1e-8);
 let last=0;for(let i=-100;i<=100;i++){const p=f(i/100);assert(p>=last&&p<=1);last=p;}
 assert(Math.abs(predictions({baseline:l,splice:f},100,120,'put').p.splice+predictions({baseline:l,splice:f},100,120,'call').p.splice-1)<1e-12);
 const e=empirical([-2,-1,0,1,2],.02,.001);assert(e(-.1)<e(.1));
 const bars=Array.from({length:400},(_,i)=>{const c=100*Math.exp(.0003*i+.03*Math.sin(i));return {open:c,high:c*1.01,low:c*.99,close:c};});
 const c=prepare(bars,[3,5,20],'test',256),a=distributions(c,5,.01);
 for(const [m,d] of Object.entries(a)){assert(d,m);let p=0;for(let i=-100;i<=100;i++){const q=d(i/100);assert(q>=p-1e-12&&q<=1,m);p=q;}}
 console.log('CDF continuity, monotonicity, complementarity, preserved downside and drift/FHS tests passed');
}
