'use strict';
// Independent structural challenger, not a replacement for production levels.
const assert=require('node:assert/strict');
function kde(bars,spot,atr,side){
 const pts=[],n=bars.length;
 for(let i=Math.max(20,n-252);i<n-2;i++){
  const b=bars[i],w=bars.slice(i-2,i+3),avg=bars.slice(i-20,i).reduce((s,x)=>s+x.volume,0)/20;
  const weight=2**(-(n-1-(i+2))/63)*Math.sqrt(Math.min(4,Math.max(.25,avg>0?b.volume/avg:1)));
  for(const f of ['low','high']){
   if(w.every(x=>f==='low'?b[f]<=x[f]:b[f]>=x[f])&&w.some(x=>b[f]!==x[f]))pts.push({p:b[f],weight});
  }
 }
 if(pts.length<5||!(atr>0))return null;
 const direction=side==='support'?-1:1,bw=.35*atr,step=.1*atr,width=.35*atr;
 const grid=[];
 for(let i=1;i<=60;i++){const p=spot+direction*i*step;grid.push({p,d:pts.reduce((s,x)=>s+x.weight*Math.exp(-.5*((p-x.p)/bw)**2),0)});}
 const maxima=grid.filter((x,i)=>i>0&&i<grid.length-1&&x.p-width/2>0&&x.d>grid[i-1].d&&x.d>=grid[i+1].d&&Math.abs(x.p-spot)>width/2);
 maxima.sort((a,b)=>b.d-a.d);
 const x=maxima[0];return x?{low:x.p-width/2,high:x.p+width/2,tier:'Immediate'}:null;
}
function placebo(z,spot,atr,side,key){
 const width=z.high-z.low,near=side==='support'?spot-z.high:z.low-spot;
 const bin=Math.floor(near/(.25*atr)),dir=side==='support'?-1:1;
 let h=2166136261;for(const c of key)h=Math.imul(h^c.charCodeAt(0),16777619);
 const d=(bin+((h>>>0)+.5)/4294967296)*.25*atr,p=spot+dir*d;
 const low=side==='support'?p-width:p,high=low+width;
 return low>0?{low,high}:null;
}
module.exports={kde,placebo};
if(require.main===module){
 const b=Array.from({length:100},(_,i)=>({low:95+Math.sin(i),high:105+Math.sin(i),volume:1000}));
 const s=kde(b,100,2,'support');assert(s&&s.high<100);
 const p=placebo(s,100,2,'support','test');assert(p&&p.high<100);
 assert(Math.abs((p.high-p.low)-(s.high-s.low))<1e-9);
 console.log('Causal KDE and matched-distance placebo checks passed');
}
