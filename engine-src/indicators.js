/* DP Capital V9 deterministic analytics. Browser services live in client-services.js. */
(function(root){'use strict';
const mean=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:NaN;
const sma=(a,n)=>a.length>=n?mean(a.slice(-n)):NaN;
const emaSeries=(a,n)=>{if(a.length<n)return[];let v=mean(a.slice(0,n)),out=[v];for(const x of a.slice(n)){v+=(x-v)*2/(n+1);out.push(v)}return out};
const wilder=(a,n)=>{if(a.length<n)return NaN;let v=mean(a.slice(0,n));for(const x of a.slice(n))v=(v*(n-1)+x)/n;return v};
const sd=a=>{const m=mean(a);return Math.sqrt(mean(a.map(x=>(x-m)**2)));};
function quality(a,now=Date.now()){
 if(!Array.isArray(a)||!a.length)return {ok:false,reason:'No completed bars'};
 let prior=0,maxGap=0;
 for(const b of a){const t=Date.parse(b.date);if(!/^\d{4}-\d{2}-\d{2}$/.test(b.date)||!Number.isFinite(t)||new Date(t).toISOString().slice(0,10)!==b.date||t<=prior||t>=now||![b.open,b.high,b.low,b.close,b.volume].every(Number.isFinite)||Math.min(b.open,b.high,b.low,b.close)<=0||b.high<Math.max(b.open,b.close,b.low)||b.low>Math.min(b.open,b.close,b.high)||b.volume<0)return{ok:false,reason:'Invalid, duplicate, unordered or future bar'};if(prior)maxGap=Math.max(maxGap,(t-prior)/864e5);prior=t;}
 const age=(now-prior)/864e5;
 return{ok:a.length>=60&&age<=7&&maxGap<=7,reason:a.length<60?'Fewer than 60 completed bars':age>7?'History stale (over 7 calendar days)':maxGap>7?'History gap exceeds 7 calendar days':'Basic history checks passed',ageDays:age,maxGapDays:maxGap};
}
function indicators(a,now=Date.now()){
 const q=quality(a,now),empty={quality:q,price:NaN,atr:NaN,rsi:NaN,vol:NaN,sma20:NaN,sma50:NaN,ema20:NaN,macd:NaN,support:[],resistance:[]};
 if(!a.length||q.ageDays==null)return empty;
 const c=a.map(b=>b.close),price=c.at(-1),tr=a.slice(1).map((b,i)=>Math.max(b.high-b.low,Math.abs(b.high-a[i].close),Math.abs(b.low-a[i].close))),atr=wilder(tr,14),changes=c.slice(1).map((v,i)=>v-c[i]),up=wilder(changes.map(x=>Math.max(0,x)),14),dn=wilder(changes.map(x=>Math.max(0,-x)),14),rsi=changes.length<14?NaN:dn===0?(up===0?50:100):100-100/(1+up/dn),ret=changes.map((_,i)=>Math.log(c[i+1]/c[i])).slice(-30),m=mean(ret),vol=ret.length===30?Math.sqrt(ret.reduce((s,r)=>s+(r-m)**2,0)/29)*Math.sqrt(252):NaN;
 const e12=emaSeries(c,12),e26=emaSeries(c,26),ml=e26.map((x,i)=>e12[i+14]-x),macd=ml.at(-1)??NaN,signal=emaSeries(ml,9).at(-1)??NaN,mid=sma(c,20),dev=c.length>=20?sd(c.slice(-20)):NaN;
 const levels=[];if(q.ok&&Number.isFinite(atr)&&atr>0){const pivots=[];for(let i=2;i<a.length-2;i++){const b=a[i],near=a.slice(i-2,i+3);if(near.every(x=>b.high>=x.high)&&near.some(x=>b.high>x.high))pivots.push({p:b.high,i});if(near.every(x=>b.low<=x.low)&&near.some(x=>b.low<x.low))pivots.push({p:b.low,i});}const tol=Math.max(atr*.5,price*.002),groups=[];for(const p of pivots.sort((a,b)=>a.p-b.p)){let g=groups.at(-1);if(g&&p.p-g[0].p<=tol)g.push(p);else groups.push([p]);}for(const g of groups){const distinct=new Set(g.map(x=>x.i));if(distinct.size<2)continue;const ps=g.map(x=>x.p),value=mean(ps);levels.push({value,count:distinct.size,low:Math.min(...ps),high:Math.max(...ps),score:Math.min(100,distinct.size*12+30*Math.max(...g.map(x=>x.i))/(a.length-1))});}}
 const support=levels.filter(g=>g.high<price).sort((a,b)=>b.value-a.value).slice(0,3),resistance=levels.filter(g=>g.low>price).sort((a,b)=>a.value-b.value).slice(0,3);
 const weekKey=date=>{const d=new Date(date+'T00:00:00Z');d.setUTCDate(d.getUTCDate()-((d.getUTCDay()+6)%7));return d.toISOString().slice(0,10)};
 const weekly=new Map(),currentWeek=weekKey(new Date(now).toISOString().slice(0,10));for(const b of a){const wk=weekKey(b.date);if(wk<currentWeek)weekly.set(wk,b.close);}const wc=[...weekly.values()],weeklyTrend=q.ok&&wc.length>=20?(sma(wc,10)>sma(wc,20)?'up':sma(wc,10)<sma(wc,20)?'down':'flat'):'unknown';
 const recent=a.slice(-60),lo=Math.min(...recent.map(x=>x.low)),hi=Math.max(...recent.map(x=>x.high));
 return{price,atr,rsi,vol,sma20:mid,sma50:sma(c,50),sma200:sma(c,200),ema20:emaSeries(c,20).at(-1)??NaN,macd,signal,macdHist:macd-signal,bbLower:mid-2*dev,bbUpper:mid+2*dev,fib:q.ok?[.236,.382,.5,.618,.786].map(r=>hi-(hi-lo)*r):[],support,resistance,levels,quality:q,weeklyTrend,weeklyBars:wc.length,trend:q.ok&&Number.isFinite(sma(c,50))?(mid>sma(c,50)?'up':mid<sma(c,50)?'down':'flat'):'unknown'};
}
function ranges(ind,quote,dte,now=Date.now()){
 const age=quote?(now-Date.parse(quote.asOf))/60000:NaN;
 if(!ind?.quality?.ok||!Number.isFinite(age)||age< -1||age>20||!Number.isFinite(quote.price)||quote.price<=0||!Number.isFinite(ind.atr)||ind.atr<=0||!Number.isFinite(dte)||dte<1||dte>90)return{reason:'Unsure: matching, recent quote and sufficient validated history (1–90 DTE) required.'};
 const p=quote.price,move=ind.atr*Math.sqrt(Math.max(1,dte*5/7));if(Math.abs(p-ind.price)>3*ind.atr)return{reason:'Unsure: quote deviates materially from completed history.'};
 const s=ind.support.find(z=>z.high<p),r=ind.resistance.find(z=>z.low>p);const put=s?{low:Math.max(.01,s.low-move*.5),high:Math.min(s.low,p-move*.25)}:null,call=r?{low:Math.max(r.high,p+move*.25),high:r.high+move*.5}:null;
 return{put:put&&put.high>=put.low?put:null,call:call&&call.high>=call.low?call:null,dte,reason:'Illustrative technical ranges, not option-chain strikes, probabilities, or recommendations. Verify broker strikes, premium and assignment risk.'};
}
root.DPV9={quality,indicators,ranges};if(typeof module!=='undefined')module.exports=root.DPV9;
})(globalThis);

