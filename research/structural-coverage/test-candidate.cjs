'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const C=global.dpExchange=require('../../assets/js/exchange-calendar'),E=require('../../v9-engine-refactor');
const {extendedSelector,referenceGrid,merged,verify,TIERS}=require('./candidate.cjs');
const {strictRecentStrike}=require('./strike-suffix.cjs'),ext=extendedSelector(E);
const now=Date.parse('2026-12-15T20:18:00Z');
function fixture(n,seed){let x=seed>>>0,p=100;const rand=()=>{x=(Math.imul(1664525,x)+1013904223)>>>0;return x/4294967296};return C.expectedCompleted(now,n).map(date=>{const open=p*Math.exp((rand()-.5)*.018),close=open*Math.exp((rand()-.5)*.03+(seed%3-1)*.002),high=Math.max(open,close)*(1+.015*rand()),low=Math.min(open,close)*(1-.015*rand());p=close;return {date,open,high,low,close,volume:1e6*(.5+rand())};});}
const inputs=(bars,dte=3)=>({ticker:'TEST',bars,historySource:'Alpaca SIP daily',inputs:{dte,expiration:'2026-12-18'},quote:{symbol:'TEST',price:bars.at(-1).close,previousClose:bars.at(-1).close,source:'Finnhub stock quote',asOf:new Date(now).toISOString()},includeBacktest:false});
test('preserve all Phase 4 and analytical zones, exact baseline strike values; estimate only missing tiers',()=>{
 let estimated=0;
 for(const n of [60,120,179,180,250,500,750])for(let seed=1;seed<=30;seed++){
  const b=fixture(n,seed),ind=E.indicators(b,now),s=E.technicalSnapshot(inputs(b),now),base=s.displayLevels??s.technical.rankedLevels;
  assert(s.canEvaluate);
  const before=JSON.stringify(s),h=ext(ind,b,s.spot,base),v=referenceGrid(s.spot,ind.atr,h),d=merged(h,v);
  verify(s.spot,base,h);verify(s.spot,h,d);
  assert.equal(JSON.stringify(s),before);
  const map=E.structuralMap(ind,b,s.spot,now);
  assert.deepEqual(s.strikes,E.strikeCandidates(s,map.pool));
  for(const side of ['support','resistance'])for(const row of v[side]){
   estimated++;assert(!base[side].some(z=>z.tier===row.tier));
  }
 }
 assert(estimated>0);
});
test('price-discovery sides, bounded interval and invalid values stay explicit',()=>{
 const empty={support:[],resistance:[]};
 for(const [spot,atr] of [[100,2],[.1,.03],[1,.5],[100,100],[.00001,.000002]]){
  const v=referenceGrid(spot,atr,empty);verify(spot,empty,v);
  for(const z of Object.values(v).flat())assert(z.value>0&&Number.isFinite(z.value));
 }
 assert.deepEqual(referenceGrid(NaN,2,empty),empty);
 assert.deepEqual(referenceGrid(100,0,empty),empty);
 const h={support:[{tier:TIERS[0],low:99,high:99},{tier:TIERS[3],low:98.99,high:98.99}],resistance:[]};
 const v=referenceGrid(100,2,h);
 assert.equal(v.support.length,0,'no room for distinct cents');
 verify(100,h,merged(h,v));
});
function gap(b,i,m){for(const row of b.slice(i))for(const k of ['open','close','low','high'])row[k]*=m;return b;}
test('old unverified move can recover exact strict-suffix dated strikes; no trust assigned to old bars',()=>{
 const b=gap(fixture(500,1),50,1.4),input=inputs(b),base=E.technicalSnapshot(input,now);
 assert.equal(base.canEvaluate,false);assert(base.historyFallback);
 const recovered=strictRecentStrike(E,input,now,base);
 assert(recovered&&recovered.sessions===449);
 const strict=E.technicalSnapshot({...input,bars:b.slice(51)},now);
 assert(strict.canEvaluate);
 assert.deepEqual(recovered.strikes,strict.strikes);
 assert.deepEqual(base.strikes.put,[null,null,null]);
});
test('fresh discontinuities, bad identity/history, mismatch, stale quote and short suffix remain unavailable',()=>{
 const b=gap(fixture(500,1),450,1.4);
 let input=inputs(b),s=E.technicalSnapshot(input,now);
 assert.equal(strictRecentStrike(E,input,now,s),null);
 const old=gap(fixture(500,1),50,1.4);
 for(const mutate of [x=>x.bars.splice(200,1),x=>x.bars[200].symbol='OTHER',x=>x.inputs.expiration='2026-12-17',x=>x.quote.symbol='WRONG']){
  const i=inputs(old.map(b=>({...b})));mutate(i);
  assert.equal(strictRecentStrike(E,i,now,E.technicalSnapshot(i,now)),null);
 }
 const healthy=inputs(fixture(500,3)),normal=E.technicalSnapshot(healthy,now);
 assert(normal.canEvaluate);
 assert.equal(strictRecentStrike(E,healthy,now,normal),null);
});
