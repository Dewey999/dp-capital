/* DP Capital V9 deterministic analytics. Browser services live in client-services.js. */
(function(root){'use strict';
const mean=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:NaN;
const sma=(a,n)=>a.length>=n?mean(a.slice(-n)):NaN;
const smaSeed=(a,n)=>a.length<n?NaN:mean(a.slice(0,n));
const sd=a=>{const m=mean(a);return Math.sqrt(mean(a.map(x=>(x-m)**2)));};
function quality(a,now=Date.now()){
 if(!Array.isArray(a)||!a.length)return {ok:false,reason:'No completed bars'};
 let prior=0,maxGap=0;
 for(const b of a){const t=Date.parse(b.date);if(!/^\d{4}-\d{2}-\d{2}$/.test(b.date)||!Number.isFinite(t)||new Date(t).toISOString().slice(0,10)!==b.date||t<=prior||t>=now||![b.open,b.high,b.low,b.close,b.volume].every(Number.isFinite)||Math.min(b.open,b.high,b.low,b.close)<=0||b.high<Math.max(b.open,b.close,b.low)||b.low>Math.min(b.open,b.close,b.high)||b.volume<0)return{ok:false,reason:'Invalid, duplicate, unordered or future bar'};if(prior)maxGap=Math.max(maxGap,(t-prior)/864e5);prior=t;}
 const age=(now-prior)/864e5;
 return{ok:a.length>=60&&age<=7&&maxGap<=7,reason:a.length<60?'Fewer than 60 completed bars':age>7?'History stale (over 7 calendar days)':maxGap>7?'History gap exceeds 7 calendar days':'Basic history checks passed',ageDays:age,maxGapDays:maxGap};
}
// Bounded calendar-only memo shared by daily and weekly structural calculations.
const weekCache=new Map();
function weekKey(date){let key=weekCache.get(date);if(key!==undefined)return key;const d=new Date(date+'T00:00:00Z');d.setUTCDate(d.getUTCDate()-((d.getUTCDay()+6)%7));key=d.toISOString().slice(0,10);if(weekCache.size>=2048)weekCache.delete(weekCache.keys().next().value);weekCache.set(date,key);return key;}
function indicators(a,now=Date.now()){
 const q=quality(a,now),empty={quality:q,price:NaN,atr:NaN,rsi:NaN,vol:NaN,sma20:NaN,sma50:NaN,ema20:NaN,macd:NaN,support:[],resistance:[]};
 if(!a.length||q.ageDays==null)return empty;
 const c=[],ret=[];
 let atr=0,up=0,dn=0;
 for(let i=0;i<a.length;i++){
  const b=a[i];
  c.push(b.close);
  if(!i)continue;
  const prev=c[i-1],change=b.close-prev;
  const tr=Math.max(b.high-b.low,Math.abs(b.high-prev),Math.abs(b.low-prev));
  // Seed each Wilder average with 14 changes, preserving operation order.
  if(i<=14){
   atr+=tr;up+=Math.max(0,change);dn+=Math.max(0,-change);
   if(i===14){atr/=14;up/=14;dn/=14;}
  }else{
   atr=(atr*13+tr)/14;
   up=(up*13+Math.max(0,change))/14;
   dn=(dn*13+Math.max(0,-change))/14;
  }
  if(i>=a.length-30)ret.push(Math.log(b.close/prev));
 }
 if(a.length<=14)atr=NaN;
 const price=c.at(-1),rsi=a.length<=14?NaN:dn===0?(up===0?50:100):100-100/(1+up/dn);
 const m=mean(ret),vol=ret.length===30?Math.sqrt(ret.reduce((s,r)=>s+(r-m)**2,0)/29)*Math.sqrt(252):NaN;
 // MACD needs only the most recent signal, not the intermediate EMA series.
 let fast=smaSeed(c,12),slow=smaSeed(c,26),macd=NaN,signal=NaN,seed=0;
 for(let i=12;i<c.length;i++){
  fast+=(c[i]-fast)*2/13;
  if(i<25)continue;
  if(i>25)slow+=(c[i]-slow)*2/27;
  macd=fast-slow;
  if(i<34){seed+=macd;if(i===33)signal=seed/9;}
  else signal+=(macd-signal)*2/10;
 }
 const mid=sma(c,20),fifty=sma(c,50),dev=c.length>=20?sd(c.slice(-20)):NaN;
 let ema20=smaSeed(c,20);
 for(let i=20;i<c.length;i++)ema20+=(c[i]-ema20)*2/21;
 const levels=[];
 if(q.ok&&Number.isFinite(atr)&&atr>0){
  const pivots=[];
  for(let i=2;i<a.length-2;i++){
   const {high,low}=a[i];
   let top=true,bottom=true,higher=false,lower=false;
   // Tied extremes qualify only if at least one neighbor differs.
   for(let j=i-2;j<=i+2&&(top||bottom);j++){
    const b=a[j];
    if(high<b.high)top=false;
    if(low>b.low)bottom=false;
    if(high>b.high)higher=true;
    if(low<b.low)lower=true;
   }
   if(top&&higher)pivots.push({p:high,i});
   if(bottom&&lower)pivots.push({p:low,i});
  }
  const tol=Math.max(atr*.5,price*.002),groups=[];for(const p of pivots.sort((a,b)=>a.p-b.p)){let g=groups.at(-1);if(g&&p.p-g[0].p<=tol)g.push(p);else groups.push([p]);}for(const g of groups){const distinct=new Set(g.map(x=>x.i));if(distinct.size<2)continue;const ps=g.map(x=>x.p),value=mean(ps);levels.push({value,count:distinct.size,low:Math.min(...ps),high:Math.max(...ps),score:Math.min(100,distinct.size*12+30*Math.max(...g.map(x=>x.i))/(a.length-1))});}}
 const support=levels.filter(g=>g.high<price).sort((a,b)=>b.value-a.value).slice(0,3),resistance=levels.filter(g=>g.low>price).sort((a,b)=>a.value-b.value).slice(0,3);
 const weekly=new Map(),currentWeek=weekKey(new Date(now).toISOString().slice(0,10));for(const b of a){const wk=weekKey(b.date);if(wk<currentWeek)weekly.set(wk,b.close);}const wc=[...weekly.values()],weeklyTrend=q.ok&&wc.length>=20?(sma(wc,10)>sma(wc,20)?'up':sma(wc,10)<sma(wc,20)?'down':'flat'):'unknown';
 const recent=a.slice(-60),lo=Math.min(...recent.map(x=>x.low)),hi=Math.max(...recent.map(x=>x.high));
 return{price,atr,rsi,vol,sma20:mid,sma50:fifty,sma200:sma(c,200),ema20,macd,signal,macdHist:macd-signal,bbLower:mid-2*dev,bbUpper:mid+2*dev,fib:q.ok?[.236,.382,.5,.618,.786].map(r=>hi-(hi-lo)*r):[],support,resistance,levels,quality:q,weeklyTrend,weeklyBars:wc.length,trend:q.ok&&Number.isFinite(fifty)?(mid>fifty?'up':mid<fifty?'down':'flat'):'unknown'};
}
root.DPV9={quality,indicators,weekKey};if(typeof module!=='undefined')module.exports=root.DPV9;
})(globalThis);

