'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const C=require('../../assets/js/exchange-calendar'),Q=require('../../quant-layer'),E=require('../../v9-engine-refactor'),B=require('../../strike-baseline')(E,Q,C);
const now=Date.parse('2026-12-14T16:00:00Z');
function fixture(n,vol=.06){let seed=491,p=100;const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};return C.expectedCompleted(now,n).map(date=>{const open=p*Math.exp((rand()-.5)*vol*.4),close=open*Math.exp((rand()-.5)*vol),high=Math.max(open,close)*(1+rand()*vol*.3),low=Math.min(open,close)/(1+rand()*vol*.3);p=close;return {date,open,close,high,low,volume:1e6*(1+rand())}})}
const input=(bars,expiry='2026-12-18')=>({ticker:'TEST',bars,feed:'SIP',expiry,now});
test('short and long histories support eligible 1/4/7/14/30-day targets, ordered inverse CDF and completed-close basis',()=>{
 for(const n of [60,100,199,200,750])for(const vol of [.015,.06,.16])for(const d of [1,4,7,14,30]){
  const bars=fixture(n,vol),expiry=new Date(Date.parse('2026-12-14')+d*86400000).toISOString().slice(0,10);if(!C.session(expiry))continue;
  const x=B.calculate(input(bars,expiry));assert.ok(x);assert.equal(x.sessions,n);assert.equal(x.origin,'2026-12-11');assert.equal(x.spot,bars.at(-1).close);assert.equal(x.dte,d+3);
  for(const side of ['put','call']){let last=0;for(const row of x.side[side]){assert.equal(row.status,'ok');const dist=Math.abs(row.strike-x.spot);assert.ok(dist>last);last=dist;assert.ok(Math.abs(Q.terminalOTM(x.spot,row.strike,x.variance,side)-row.target)<=1e-7);}}
 }
});
test('baseline refuses insufficient, invalid, discontinuous or mismatched histories and ineligible targets',()=>{
 for(const mutate of [b=>b.splice(100,1),b=>b[100].low=-1,b=>b[100].symbol='OTHER',b=>b.slice(0,140).forEach(x=>{for(const k of ['open','high','low','close'])x[k]*=2;}),b=>b.pop()]){
  const bars=fixture(200);mutate(bars);assert.equal(B.calculate(input(bars)),null);
 }
 assert.equal(B.calculate(input(fixture(59))),null);
 for(const expiry of ['2026-12-14','2026-12-19','2027-12-18'])assert.equal(B.calculate(input(fixture(200),expiry)),null);
 assert.equal(B.calculate({...input(fixture(200)),feed:'unknown'}),null);
 assert.equal(B.calculate({...input(fixture(200)),provenance:{verified:false}}),null);
});
