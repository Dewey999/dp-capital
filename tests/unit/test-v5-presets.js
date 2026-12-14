'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const E=require('../../v9-engine-refactor'),cal=require('../../assets/js/exchange-calendar');
test('V5 presets and custom dates use the shared structural selector in all session states',()=>{
 for(const [stamp,n] of [['2026-12-14T15:40Z',60],['2026-12-14T13:00Z',120],['2026-12-14T22:00Z',250],['2026-12-12T15:00Z',750]]){
  const now=Date.parse(stamp),market=cal.state(now),bars=Object.freeze(cal.expectedCompleted(now,n).map((date,i)=>{const p=100+.03*i+5*Math.sin(i/5)+1.5*Math.sin(i*1.7);return Object.freeze({date,open:p,high:p+1,low:p-1,close:p,volume:1e6});}));
  const price=bars.at(-1).close,quote=market.market==='regular'?{symbol:'TEST',price,previousClose:price,source:'Finnhub stock quote',asOf:new Date(now).toISOString()}:null;
  for(const dte of [1,4,7,14,30,8,45,90]){
   const expiration=new Date(Date.parse(market.day)+dte*864e5).toISOString().slice(0,10);
   const s=E.technicalSnapshot({ticker:'TEST',bars,historySource:'Alpaca SIP daily',quote,inputs:{dte,expiration},includeBacktest:false},now);
   const eligible=cal.session(expiration)===true&&(market.market==='regular'||(Date.parse(expiration)-Date.parse(bars.at(-1).date))/864e5<=90);
   assert.equal(s.canEvaluate,eligible);assert.equal(s.technical.backtest,null);
   if(!eligible){assert(s.strikes.put.concat(s.strikes.call).every(z=>!z));continue;}
   assert.equal(s.horizon.expirationDate,expiration);assert.equal(s.strikeBasis,quote?'live':'completed-close');
   for(const side of ['put','call']){let prev=Infinity;for(const z of s.strikes[side]){assert(z);const dist=(side==='put'?-1:1)*(z.price-price);assert(dist>0&&dist<prev);prev=dist;}}
  }
 }
});
