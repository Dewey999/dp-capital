/* Frozen completed-session inference. No outcome evaluation, storage or provider calls. */
'use strict';
importScripts('assets/js/exchange-calendar.js','quant-layer.js','v9-engine-refactor.js','research-variance.js','browser-math.js?v=v41-tpc1');
const C=dpExchange,E=DPV9,Q=DPQuant,V=DPResearchVariance,M=DPResearchMath;
const check=(p,m)=>{if(!p)throw Error(m);};
function stamp(s){check(typeof s==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/.test(s),'UTC timestamp required');const t=Date.parse(s);check(Number.isFinite(t),'Invalid timestamp');return t;}
function validate(series,ticker,origin,now,min){
 const {bars,provenance:p,fetchedAt,receivedAt}=series||{};
 const close=C.closeTime(origin),f=stamp(fetchedAt),r=stamp(receivedAt);
 check(f>=close&&f<=r&&r<=now,'Invalid retrieval time');
 check(Array.isArray(bars)&&bars.length>=min&&bars.length<=750,'Insufficient or excessive history');
 check(bars.at(-1).date===origin,'Mismatched origin');
 check(p&&p.verified===true&&p.adjustmentBasis==='split'&&typeof p.basisId==='string'&&p.basisId.length&&typeof p.feed==='string'&&p.feed.length,'Missing split-basis provenance');
 const problem=E.historyProblem(bars,now,ticker,p.feed,p);check(!problem,problem);
 return bars;
}
function evaluate(s){
 check(s&&typeof s.symbol==='string'&&/^[A-Z0-9.\-]{1,16}$/.test(s.symbol),'Invalid symbol');
 const now=stamp(s.asof),origin=s.origin,close=C.closeTime(origin);
 check(close!==null&&C.expectedCompleted(now,1)?.[0]===origin,'Not latest completed session');
 // Prospective inference is permitted; reserved outcome evaluation remains offline.
 const d=s.dte;check(Number.isInteger(d)&&d>=1&&d<=90,'Invalid DTE');
 const expiry=new Date(Date.parse(origin)+d*86400000).toISOString().slice(0,10);
 check(s.expiry===expiry&&C.session(expiry)===true,'Invalid expiry');
 const b=validate(s.stock,s.symbol,origin,now,200),m=validate(s.benchmark,'SPY',origin,now,61);
 check(s.stock.provenance.feed===s.benchmark.provenance.feed,'Feed mismatch');
 check(b.slice(-61).every((x,i)=>x.date===m.slice(-61)[i].date),'SPY alignment');
 let h=0;for(let i=1;i<=d;i++){const day=new Date(Date.parse(origin)+i*86400000).toISOString().slice(0,10);const session=C.session(day);check(session!==null,'Calendar coverage');h+=Number(session);}
 check(b.length>=151+h,'Insufficient history for selected HAR horizon');
 const spot=b.at(-1).close,dist=E.distribution(spot,E.volatilityProfile(b),d);
 check(dist&&Number.isFinite(dist.variance)&&dist.variance>0,'Invalid production variance');
 const ret=b.slice(1).map((x,i)=>Math.log(x.close/b[i].close)),g=V.integrated(V.fit(ret),h),har=V.har(V.range(b),ret,h);
 // Do not silently fall back to the baseline if either selected variance is unavailable.
 check(Number.isFinite(g)&&g>0&&Number.isFinite(har)&&har>0,'Selected variance unavailable');
 // Exact anchor arithmetic from call-distributions normal(v,-v/2)(0).
 const f={sd:Math.sqrt(dist.variance),h,anchor:{garch:Q.cdf((0+g/2)/Math.sqrt(g)),har:Q.cdf((0+har/2)/Math.sqrt(har))}};
 const features=M.features({dte:d,bars:b,benchmark:m},f);
 const side={call:M.solve(features,'call',spot),put:M.solve(features,'put',spot)};
 return {mode:'production-completed-session',symbol:s.symbol,origin,expiry,dte:d,spot,side,features,anchor:f.anchor,asof:s.asof,theoretical:true,provenance:'caller-supplied; not independently certified',model:d===4||d===7?'public-QCB+Mix50-TPC1.25-v4.1':'public-QCB+Mix50-v3-v4'};
}
self.onmessage=e=>{const msg=e.data;try{check(msg&&Number.isSafeInteger(msg.id)&&msg.type==='evaluate','Invalid request');self.postMessage({id:msg.id,ok:true,result:evaluate(msg.input)});}catch(err){self.postMessage({id:msg?.id,ok:false,reason:String(err.message).slice(0,160)});}};
