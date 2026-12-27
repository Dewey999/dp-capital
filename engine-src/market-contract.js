/* Calendar, input integrity and risk clock shared by worker, UI and offline replay. */
(function(E){
 'use strict';
 const calendar=globalThis.dpExchange||(typeof require==='function'&&require('./assets/js/exchange-calendar.js'));
 const positive=x=>Number.isFinite(x)&&x>0;
 const cache=new WeakMap();

 function historyProblem(bars,now,ticker,feed,proof){
  return checkHistory(bars,now,ticker,feed,proof,false);
 }
 // 15 closes supply 14 true ranges. This gate is for display only.
 E.shortDisplayHistoryOK=(bars,now,ticker,feed,proof)=>
  Array.isArray(bars)&&bars.length<60&&!checkHistory(bars,now,ticker,feed,proof,true);
 function checkHistory(bars,now,ticker,feed,proof,short){
  if(!calendar||!Array.isArray(bars)||bars.length<(short?15:60)||bars.length>750||!feed||!ticker)
   return 'Insufficient matching Alpaca history.';
  const last=calendar.expectedCompleted(now,1)?.[0];
  if(!last||last!==bars.at(-1)?.date)return 'Latest completed exchange session unavailable.';
  // Only reuse checks on immutable datasets. A day change invalidates them.
  const memo=cache.get(bars);
  if(memo?.last===last&&memo.ticker===ticker&&memo.feed===feed&&memo.proof===proof)return memo.problem;
  const check=calendar.inspectRecent(bars,now,bars.length);
  if(!check.ok)return check.reason;
  const quality=E.quality(bars,now);
  if(!quality.ok&&!(short&&quality.ageDays<=7&&quality.maxGapDays<=7))return quality.reason;
  if(proof&&(proof.symbol!==ticker||proof.feed!==feed||proof.adjustmentBasis!=='split'||
     proof.verified!==true||!proof.basisId||proof.lastSession!==last||proof.lastClose!==bars.at(-1).close))
   return 'Unverified price basis or mismatched history.';
  const basis=bars[0].basisId??proof?.basisId;
  for(let i=0;i<bars.length;i++){
   const b=bars[i],prev=bars[i-1]?.close;
   if((b.symbol!=null&&b.symbol!==ticker)||(b.feed!=null&&b.feed!==feed)||
      (b.basisId??proof?.basisId)!==basis||(proof&&basis!==proof.basisId))
    return 'Inconsistent symbol, feed or price basis.';
   if(i&&[b.open,b.close].some(x=>Math.abs(Math.log(x/prev))>=Math.log(1.2)-1e-12)){
    const ref=proof?.corroboration?.[b.date];
    if(!ref||ref.previousClose!==prev||ref.open!==b.open||ref.close!==b.close)
     return 'Large price discontinuity requires independent adjustment verification.';
   }
  }
  if(!proof&&Object.isFrozen(bars)&&bars.every(Object.isFrozen))cache.set(bars,{last,ticker,feed,proof,problem:null});
  return null;
 }
 // A listing suspension or missing older session must never be bridged.
 // Only the uninterrupted tail may supply display references.
 E.displayHistoryTail=function(bars,now,ticker,feed,proof){
  const dates=calendar.expectedCompleted(now,bars.length);
  if(!dates)return null;
  let start=bars.length;
  while(start&&bars[start-1].date===dates[start-1])start--;
  if(!start||bars.length-start<60)return null;
  const basis=bars.at(-1).basisId??proof?.basisId;
  if(bars.some(b=>(b.symbol!=null&&b.symbol!==ticker)||(b.feed!=null&&b.feed!==feed)||
    (b.basisId??proof?.basisId)!==basis))return null;
  const tail=bars.slice(start);
  return historyProblem(tail,now,ticker,feed,proof)?null:tail;
 };
 function regularQuote(quote,ticker,now){
  if(!quote||!ticker||quote.symbol!==ticker||!positive(quote.price)||
     !/^Finnhub stock (quote|trade)$/.test(quote.source))return null;
  const at=Date.parse(quote.asOf),session=calendar.state(now);
  return session.market==='regular'&&at>=calendar.hours(session.day).open&&at<=now&&now-at<=120000?quote:null;
 }
 function integratedVariance(profile,d){
  if(!Number.isInteger(d)||d<1||d>90||!profile)return null;
  let total=0;
  for(const [n,sigma] of [[Math.min(d,10),profile.short],
    [Math.max(0,Math.min(d-10,20)),profile.baseline],[Math.max(0,d-30),profile.long]]){
   if(!n)continue;
   if(!positive(sigma))return null;
   total+=n*sigma*sigma/365;
  }
  return positive(total)?total:null;
 }
 function distribution(spot,profile,d){
  const variance=integratedVariance(profile,d);
  if(!variance||!positive(spot))return null;
  // Identical historical band; no separate quantitative runtime.
  const sigma=Math.sqrt(variance),lower=spot*Math.exp(-variance/2-sigma),upper=spot*Math.exp(-variance/2+sigma);
  const band=positive(lower)&&positive(upper)?{lower,upper}:null,expectedMove=spot*sigma;
  if(!band||!positive(expectedMove)||!positive(spot+expectedMove))return null;
  return {variance,expectedMove,volatility:Math.sqrt(variance*365/d),
   lower:Math.max(0,spot-expectedMove),upper:spot+expectedMove,terminalBand:band,
   volatilityMethod:'Integrated historical variance, calendar-day approximation'};
 }
 function bracket(levels,spot,tier){
  const a=levels.support?.find(z=>z.tier===tier),b=levels.resistance?.find(z=>z.tier===tier);
  if(!(a?.high<spot&&spot<b?.low))return null;
  return {low:a.high,high:b.low,position:100*(spot-a.high)/(b.low-a.high),
   provisional:[a,b].some(z=>z.kind!=='confirmed')};
 }
 function outcome(zone,side,bars,atr){
  if(!['support','resistance'].includes(side)||!positive(atr)||!bars.length||
     !positive(zone.low)||!(zone.high>=zone.low))return null;
  const support=side==='support',outside=b=>support?b.close<zone.low:b.close>zone.high;
  const t=bars.findIndex(b=>support?b.low<=zone.high:b.high>=zone.low);
  if(t<0)return {event:'untested',reaction:null,held:null};
  const after=bars.slice(t),first=after[0],gap=first.high<zone.low||first.low>zone.high;
  const br=after.findIndex(outside);
  let reaction=null;
  if(!gap)for(let i=0;i<Math.min(3,after.length);i++){
   const b=after[i];
   if(outside(b)){reaction=false;break;}
   if(support?b.close>=zone.high+.5*atr:b.close<=zone.low-.5*atr){reaction=true;break;}
   if(i===2)reaction=false;
  }
  return {event:gap?'gap-through':'contact',offset:t,reaction,held:br<0,
   reclaimed:br>=0&&after.slice(br+1,br+4).some(b=>!outside(b)),
   penetrationATR:Math.max(0,...after.map(b=>support?zone.low-b.low:b.high-zone.high))/atr};
 }
 Object.assign(E,{historyProblem,regularQuote,integratedVariance,distribution,bracket,outcome});
 // Completed-close references outside regular trading; no fabricated live quote.
 E.completedStrikeHorizon=(now,dte,origin)=>{
  if(!calendar||!Number.isInteger(dte)||dte<1||dte>90)return null;
  const {day,market}=calendar.state(now);
  if(!['premarket','afterhours','closed'].includes(market)||!day||origin!==calendar.expectedCompleted(now,1)?.[0])return null;
  const modelDays=(Date.parse(day)-Date.parse(origin))/86400000+dte;
  if(!Number.isInteger(modelDays)||modelDays<1||modelDays>90)return null;
  const close=calendar.closeTime(origin);
  if(!Number.isFinite(close))return null;
  const dates=calendar.horizon(close-1,modelDays);
  const expiry=new Date(Date.parse(day)+dte*86400000).toISOString().slice(0,10);
  return dates?.expirationDate===expiry?{...dates,modelDays}:null;
 };
 E.expiryHorizon=(now,dte)=>{
  const dates=calendar.horizon(now,dte);
  return dates&&dates.expectedSessions.at(-1)===dates.expirationDate?dates:null;
 };
})(globalThis.DPV9);
