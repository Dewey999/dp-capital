'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),E=require('../../v9-engine-refactor');
global.dpExchange=require('../../assets/js/exchange-calendar');
const now=Date.parse('2026-12-14T15:40:00Z');
function fixture(n,seed){let s=seed>>>0,p=100;const rand=()=>{s=(Math.imul(1664525,s)+1013904223)>>>0;return s/4294967296};return global.dpExchange.expectedCompleted(now,n).map(date=>{const open=p*Math.exp((rand()-.5)*.018),close=open*Math.exp((rand()-.5)*.035+(seed%3-1)*.0015),high=Math.max(open,close)*(1+.018*rand()),low=Math.min(open,close)*(1-.018*rand());p=close;return {date,open,high,low,close,volume:1e6*(.5+rand())}});}
test('historical recovery preserves analytical map and all existing tiers; additions are strictly separated and labeled',()=>{
 let added=0;
 for(const n of [120,250,500,750])for(let seed=1;seed<=20;seed++){
  const bars=fixture(n,seed),ind=E.indicators(bars,now),spot=ind.price,a=E.structuralMap(ind,bars,spot,now),before=JSON.stringify(a),out=E.displayStructuralRecovery(ind,bars,spot,a.levels);
  assert.equal(JSON.stringify(a),before);
  for(const side of ['support','resistance']){
   const existing=a.levels[side],rows=out[side],d=side==='support'?-1:1;
   assert.ok(rows.length<=4);assert.equal(new Set(rows.map(z=>z.tier)).size,rows.length);
   for(const z of existing)assert.equal(rows.find(x=>x.tier===z.tier),z);
   for(const [i,z] of rows.entries())if(z.recovered){added++;assert.ok(n>180);assert.ok(['confirmed','tentative'].includes(z.kind));assert.ok(z.evidencePoints.length);assert.ok(z.evidencePoints.every(p=>p.index>=Math.max(2,n-500)&&bars[p.index][p.field]===p.price));assert.ok(d*(d<0?z.high-spot:z.low-spot)>0);if(i)assert.ok(d*(d<0?z.high-rows[i-1].low:z.low-rows[i-1].high)>0);if(i+1<rows.length)assert.ok(d*(d<0?rows[i+1].high-z.low:rows[i+1].low-z.high)>0);if(z.tier==='Major structural')assert.equal(z.kind,'confirmed');}
  }
 }assert.ok(added>0);
});
test('snapshot analytical levels and all dated strike candidates remain unchanged by display references',()=>{
 const bars=fixture(500,3),price=bars.at(-1).close;
 for(const dte of [null,1,4,7,14,30]){
  const s=E.technicalSnapshot({ticker:'TEST',bars,historySource:'Alpaca SIP daily',inputs:{dte},quote:{symbol:'TEST',price,previousClose:price,source:'Finnhub stock quote',asOf:new Date(now).toISOString()}},now);
  const base=E.structuralMap(E.indicators(bars,now),bars,s.spot,now);
  assert.deepEqual(s.technical.rankedLevels,base.levels);
  assert.deepEqual(s.strikes,E.strikeCandidates(s,dte?base.pool:null));
  assert.ok(Object.values(s.technical.rankedLevels).flat().every(z=>!z.recovered));
 }
});
