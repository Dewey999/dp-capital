'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const E=require('../../v9-engine-refactor'),cal=require('../../assets/js/exchange-calendar');
test('major zones are distinct, confirmed and beyond all nearer structural tiers',()=>{
 const now=Date.parse('2026-12-14T15:40:00Z');
 for(const n of [60,120,250,500,750])for(const kind of [0,1,2,3]){
  let seed=1234+n+kind,p=100;const rand=()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296};
  const bars=cal.expectedCompleted(now,n).map(date=>{const open=p*Math.exp((rand()-.5)*.018),close=open*Math.exp((rand()-.5)*(kind===1?.085:.035)+(kind===2?.0015:kind===3?-.0015:0));const high=Math.max(open,close)*(1+.018*rand()),low=Math.min(open,close)*(1-.018*rand());p=close;return {date,open,high,low,close,volume:1e6*(.5+rand())};});
  const {levels,pool}=E.structuralMap(E.indicators(bars,now),bars,p,now);
  for(const side of ['support','resistance']){
   const zones=levels[side]||[],major=zones.find(z=>z.tier==='Major structural'),near=zones.filter(z=>z.tier!=='Major structural');
   assert(near.every(z=>!z.major));
   const eligible=(pool[side]||[]).filter(z=>z.kind==='confirmed'&&near.length&&near.every(x=>side==='support'?z.high<x.low:z.low>x.high)).sort((a,b)=>b.strength-a.strength||a.distance-b.distance);
   if(!eligible.length){assert(!major);continue;}
   assert(major&&major.major&&major.kind==='confirmed');assert.equal(major.low,eligible[0].low);assert.equal(major.high,eligible[0].high);
  }
 }
});
