'use strict';
// Offline candidates only; variance units are daily log-return squared.
const assert=require('node:assert/strict');
const Q=require('../quant-layer');
const mean=a=>a.reduce((s,x)=>s+x,0)/a.length;
const positive=x=>Number.isFinite(x)&&x>0;
const floor=x=>Math.max(1e-10,x);
function fit(r,asymmetric=false){
 if(r.length<120||r.some(x=>!Number.isFinite(x)))return null;
 const scale=mean(r.map(x=>x*x));if(!positive(scale)||scale<1e-10)return null;
 let best=null;
 for(const a of [.03,.06,.1,.15,.2])for(const b of [.65,.75,.85,.9,.94])for(const g of asymmetric?[0,.05,.1,.15]:[0]){
  const phi=a+b+.5*g;if(phi>=.99)continue;
  const omega=scale*(1-phi);let v=scale,loss=0;
  for(const x of r){loss+=Math.log(v)+x*x/v;v=omega+b*v+(a+(x<0?g:0))*x*x;}
  if(Number.isFinite(loss)&&positive(v)&&(!best||loss<best.loss))best={a,b,g,omega,scale,next:v,loss};
 }
 if(!best)return null;
 let v=scale;const z=[];
 for(const x of r){z.push(x/Math.sqrt(v));v=best.omega+best.b*v+(best.a+(x<0?best.g:0))*x*x;}
 const tail=z.slice(-504),m=mean(tail),sd=Math.sqrt(mean(tail.map(x=>(x-m)**2)));
 if(!positive(sd))return null;
 best.residuals=tail.map(x=>(x-m)/sd);
 return best;
}
function integrated(m,h,k=.5){
 if(!m||!Number.isInteger(h)||h<1||h>90)return null;
 const phi=m.a+m.b+m.g*k;
 if(!(phi>=0&&phi<1))return null;
 let v=m.next,total=0;
 for(let i=0;i<h;i++){total+=v;v=m.omega+phi*v;}
 return positive(total)?total:null;
}
function range(bars){
 return bars.slice(1).map((b,i)=>{
  const o=Math.log(b.open/bars[i].close),u=Math.log(b.high/b.open),d=Math.log(b.low/b.open),c=Math.log(b.close/b.open);
  return floor(o*o+u*(u-c)+d*(d-c));
 });
}
function solve(a,b){
 a=a.map((r,i)=>[...r,b[i]]);
 for(let i=0;i<b.length;i++){
  let p=i;for(let j=i+1;j<b.length;j++)if(Math.abs(a[j][i])>Math.abs(a[p][i]))p=j;
  [a[i],a[p]]=[a[p],a[i]];const d=a[i][i];if(Math.abs(d)<1e-12)return null;
  for(let k=i;k<=b.length;k++)a[i][k]/=d;
  for(let j=0;j<b.length;j++)if(j!==i){const f=a[j][i];for(let k=i;k<=b.length;k++)a[j][k]-=f*a[i][k];}
 }
 return a.map(r=>r.at(-1));
}
// Direct horizon HAR on log integrated overnight+Rogers-Satchell proxy.
// Only matured training labels; ridge and smearing correction fixed in advance.
function har(v,r,h){
 if(v.length<150+h||v.length!==r.length)return null;
 const sums=[0];for(const x of v)sums.push(sums.at(-1)+x);
 const feat=i=>[1,Math.log(v[i]),Math.log(floor((sums[i+1]-sums[i-4])/5)),Math.log(floor((sums[i+1]-sums[i-21])/22))];
 const xx=Array.from({length:4},()=>Array(4).fill(0)),xy=Array(4).fill(0),data=[];
 for(let i=21;i+h<v.length;i++){
  const x=feat(i),y=Math.log(floor(sums[i+h+1]-sums[i+1]));data.push([x,y]);
  for(let j=0;j<4;j++){xy[j]+=x[j]*y;for(let k=0;k<4;k++)xx[j][k]+=x[j]*x[k];}
 }
 for(let i=1;i<4;i++)xx[i][i]+=1;
 const beta=solve(xx,xy);if(!beta)return null;
 const dot=x=>x.reduce((s,z,i)=>s+z*beta[i],0);
 const smear=mean(data.map(([x,y])=>Math.exp(y-dot(x))));
 // scale to close-return second moment on the same completed prefix.
 const ratio=mean(r.map(x=>x*x))/mean(v);
 const result=Math.exp(dot(feat(v.length-1)))*smear*ratio;
 return positive(result)?result:null;
}
function rng(seed){let x=seed>>>0||1;return()=>{x^=x<<13;x^=x>>>17;x^=x<<5;return ((x>>>0)+.5)/4294967296;};}
function seed(s){let x=2166136261;for(const c of s)x=Math.imul(x^c.charCodeAt(0),16777619);return x>>>0;}
function normal(r){return Math.sqrt(-2*Math.log(r()))*Math.cos(2*Math.PI*r());}
function student(r){ // standardized t(6); finite variance, no fitted shape
 let s=0;for(let i=0;i<6;i++)s+=normal(r)**2;return normal(r)*Math.sqrt(4/s);
}
// Same simulated terminal distribution for every strike and side at a horizon.
// FHS resamples centered unit-variance residuals; t(6) is a parametric challenger.
// Zero log drift in simulation; optional mean-price normalization uses the sample exp mean.
function paths(m,horizons,n,seedValue,mode='fhs'){
 if(!m)return null;
 const hs=[...new Set(horizons)].sort((a,b)=>a-b),out=Object.fromEntries(hs.map(h=>[h,[]]));
 if(!hs.length||hs[0]<1||hs.at(-1)>90)return null;
 const random=rng(seedValue),set=new Set(hs),pool=m.residuals;
 for(let i=0;i<n;i++){
  let v=m.next,x=0;
  for(let h=1;h<=hs.at(-1);h++){
   const z=mode==='t6'?student(random):pool[Math.floor(random()*pool.length)],e=Math.sqrt(v)*z;
   x+=e;if(set.has(h))out[h].push(x);
   v=m.omega+m.b*v+(m.a+(e<0?m.g:0))*e*e;
  }
 }
 for(const h of hs){
  const a=out[h];if(!a.every(Number.isFinite))return null;
  // Preserve finite-sample mean price (zero expected simple return convention).
  // For t tails this is a sample normalization, not a population moment guarantee.
  const max=Math.max(...a),shift=max+Math.log(mean(a.map(x=>Math.exp(x-max))));
  out[h]=a.map(x=>x-shift).sort((x,y)=>x-y);
 }
 return out;
}
function empirical(a,spot,k,side){
 if(!a?.length||!positive(spot)||!positive(k))return null;
 const x=Math.log(k/spot);let lo=0,hi=a.length;
 while(lo<hi){const mid=(lo+hi)>>1;if(side==='put'?a[mid]<=x:a[mid]<x)lo=mid+1;else hi=mid;}
 const count=side==='put'?a.length-lo:lo;
 return (count+.5)/(a.length+1);
}
function prepare(bars,horizons,n,key){
 const r=bars.slice(1).map((b,i)=>Math.log(b.close/bars[i].close)),v=range(bars),g=fit(r),j=fit(r,true);
 const sym=paths(g,horizons,n,seed(key),'fhs'),asym=paths(j,horizons,n,seed(key),'fhs');
 // Student-t innovations in a recursive path (fixed t6, not t-likelihood fit).
 const t=paths(j,horizons,n,seed(key),'t6');
 let ew=mean(r.slice(0,20).map(x=>x*x));for(const x of r.slice(20))ew=.94*ew+.06*x*x;
 return {g,j,sym,asym,t,ew,har:Object.fromEntries(horizons.map(h=>[h,har(v,r,h)]))};
}
function predictions(c,h,spot,k,side,baseline){
 const g=integrated(c.g,h),j=integrated(c.j,h),har=c.har[h];
 const prob=v=>Q.terminalOTM(spot,k,v,side);
 const raw={garch:prob(g),gjr:prob(j),ewma:prob(c.ew*h),har:prob(har),
 blend:prob(j&&har?(j+har)/2:null),
 garch_fhs:empirical(c.sym?.[h],spot,k,side),
 gjr_fhs:empirical(c.asym?.[h],spot,k,side),
 gjr_t6:empirical(c.t?.[h],spot,k,side)};
 return {p:Object.fromEntries(Object.entries(raw).map(([m,p])=>[m,Number.isFinite(p)?p:baseline])),fallback:Object.keys(raw).filter(m=>!Number.isFinite(raw[m]))};
}
module.exports={fit,integrated,range,har,paths,empirical,prepare,predictions};
if(require.main===module){
 const r=Array.from({length:400},(_,i)=>.012*Math.sin(i*1.7)+(i%23===0?-.05:0));
 const g=fit(r),j=fit(r,true);assert(g&&j);assert(integrated(j,7)>integrated(j,1));
 const a=paths(j,[1,5,20],512,123),b=paths(j,[1,5,20],512,123);
 assert.deepEqual(a,b);assert(a[5].every(Number.isFinite));
 assert(empirical(a[5],100,90,'put')>empirical(a[5],100,110,'put'));
 assert(Math.abs(empirical(a[5],100,100,'put')+empirical(a[5],100,100,'call')-1)<1e-12);
 assert(Math.abs(har(Array(400).fill(.0004),Array(400).fill(.02),5)-.002)<1e-8);
 console.log('GARCH/GJR, range-HAR, deterministic simulation and strike monotonicity checks passed');
}
