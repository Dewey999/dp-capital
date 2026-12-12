/* Exact fit, integrated, range, HAR functions extracted from frozen candidate-distributions.cjs. */
(function(root){'use strict';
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
root.DPResearchVariance=Object.freeze({fit,integrated,range,har});
})(globalThis);
