'use strict';
// V3 shadow adapter. Never modify the frozen browser or evaluator exports.
const engine=require('../../v9-engine-refactor');
const calendar=require('./session-quality-candidate.cjs');
const policies=require('./policies.js');
const positive=x=>Number.isFinite(x)&&x>0;
function checkPath(bars,previous,proof){
 for(const b of bars){
  if(!b||![b.open,b.low,b.high,b.close].every(positive)||b.low>Math.min(b.open,b.close)||b.high<Math.max(b.open,b.close))return false;
  if(previous && [b.open,b.close].some(x=>Math.abs(Math.log(x/previous))>=Math.log(1.2))){
   // Require an independent same-basis comparison across both sides.
   const ref=proof?.[b.date];
   if(!ref||ref.previousClose!==previous||ref.open!==b.open||ref.close!==b.close)return false;
  }
  previous=b.close;
 }
 return true;
}
function integrity({bars,ticker,historySource,provenance:p},now){
 const feed=/^Alpaca (SIP|IEX)\b/.exec(historySource)?.[1];
 if(!feed||typeof ticker!=='string'||!/^[A-Z][A-Z0-9.-]{0,14}$/.test(ticker)||p?.symbol!==ticker||p.feed!==feed||p.adjustmentBasis!=='split'||typeof p.basisId!=='string'||!p.basisId.trim()||p.verified!==true)return 'Unverified adjustment basis';
 if(!Array.isArray(bars)||bars.length<200)return 'Need 200 sessions including structural initialization';
 const coverage=calendar.inspectRecent(bars,now,bars.length);
 if(!coverage.ok)return coverage.reason;
 if(p.lastSession!==coverage.expectedLast||p.lastClose!==bars.at(-1).close||!engine.quality(bars,now).ok||
    bars.some(b=>b.basisId!==p.basisId)||!checkPath(bars,null,p.corroboration))return 'Unresolved history or price basis';
 return null;
}
function technicalSnapshot(args={},now=Date.now(),policy){
 const problem=integrity(args,now),{market,day}=calendar.state(now);
 if(problem){
  const rejected=engine.technicalSnapshot({ticker:args.ticker,inputs:args.inputs},now,policy);
  rejected.reason=problem;
  rejected.quality.technical.reasons.unshift(problem);
  return {...rejected,market};
 }
 const {ticker,bars,quote,provenance}=args;
 const at=Date.parse(quote?.asOf);
 const regular=market==='regular'&&quote?.symbol===ticker&&at>=calendar.hours(day).open&&at<=now&&now-at<=120000;
 const ind=engine.indicators(bars,now);
 // The legacy four-day gate assumes no holidays. Exact coverage already
 // established zero missed sessions. Keep elapsed age separately for audit.
 const elapsedDays=ind.quality.ageDays;
 const validated={...ind,quality:{...ind.quality,ageDays:0}};
 const s=engine.technicalSnapshot({...args,ind:validated,quote:regular?quote:null},now,policy);
 s.quality.technical.reasons[1]='Exact completed exchange sessions verified: '+bars.length;
 if(s.technical.backtest)s.technical.backtest={...s.technical.backtest,exploratory:true};
 return {...s,market,elapsedDays,issueTimestamp:now,feed:provenance.feed,basisId:provenance.basisId,
  adjustmentBasis:provenance.adjustmentBasis,policyVersion:JSON.stringify(policies.normalize(policy??{schema:1,id:engine.levelPolicy,params:engine.levelParameters})),historyLength:bars.length};
}
module.exports={...engine,technicalSnapshot,integrity,checkPath};
