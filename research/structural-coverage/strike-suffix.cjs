'use strict';
// Research-only. Strict recent history; do NOT mark old unverified history as verified.
function strictRecentSuffix(E,input,now,base,minSessions=180){
 const {ticker,bars,historySource='',provenance=null}=input;
 if(!Array.isArray(bars)||!base.historyFallback||!base.historyReview?.length)return null;
 const feed=String(historySource).match(/Alpaca (IEX|SIP)\b/i)?.[1]?.toUpperCase();
 if(E.historyProblem(bars,now,ticker,feed,provenance)!=='Large price discontinuity requires independent adjustment verification.')return null;
 const unverified=base.historyReview.at(-1).date;
 const index=bars.findIndex(b=>b.date===unverified);
 if(index<1)return null;
 const suffix=bars.slice(index+1);
 if(suffix.length<minSessions||E.historyProblem(suffix,now,ticker,feed,provenance))return null;
 return {suffix,sessions:suffix.length,excluded:index+1,firstSession:suffix[0].date,lastUnverified:unverified};
}
function strictRecentStrike(E,input,now,base,minSessions=180){
 const {inputs={}}=input;
 if(base.canEvaluate||!Number.isInteger(inputs.dte)||inputs.dte<1||inputs.dte>90)return null;
 const area=strictRecentSuffix(E,input,now,base,minSessions);
 if(!area)return null;
 const {suffix,...bounds}=area;
 const s=E.technicalSnapshot({...input,bars:suffix,includeBacktest:false},now);
 if(!s.canEvaluate||s.historyFallback||!s.horizon||s.spot!==base.spot||s.priceBasis!==base.priceBasis)return null;
 return {...bounds,quote:s.quote,spot:s.spot,priceBasis:s.priceBasis,horizon:s.horizon,strikeBasis:s.strikeBasis,strikes:s.strikes};
}
module.exports={strictRecentSuffix,strictRecentStrike};
