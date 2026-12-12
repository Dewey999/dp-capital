'use strict';
const {expectedCompleted,closeTime}=require('./session-quality-candidate.cjs');
function fixture(now=Date.parse('2026-12-10T15:00Z'),dte=7){
 const bars=expectedCompleted(now,210).map((date,i)=>{
  const c=100+.03*i+5*Math.sin(i/5)+1.5*Math.sin(i*1.7);
  return {date,open:c,high:c+1,low:c-1,close:c,volume:1e6,basisId:'sample'};
 });
 const price=bars.at(-1).close;
 return {ticker:'TEST',bars,historySource:'Alpaca SIP daily',inputs:{dte},
  provenance:{symbol:'TEST',feed:'SIP',adjustmentBasis:'split',basisId:'sample',verified:true,lastSession:bars.at(-1).date,lastClose:price},
  quote:{source:'Finnhub stock quote',symbol:'TEST',price,previousClose:price,asOf:new Date(now).toISOString()}};
}
function settle(r){
 const {id,symbol,feed,adjustmentBasis,basisId,expirationDate,spot}=r;
 return {id,symbol,feed,adjustmentBasis,basisId,expirationDate,verified:true,asOf:closeTime(r.expectedSessions.at(-1)),
  bars:r.expectedSessions.map(date=>({date,symbol,feed,basisId,open:spot,low:spot*.98,high:spot*1.04,close:spot*1.01}))};
}
module.exports={fixture,settle};
