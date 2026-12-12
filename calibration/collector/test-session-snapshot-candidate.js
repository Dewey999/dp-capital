'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const original=require('../../v9-engine-refactor');
const candidate=require('./session-snapshot-candidate.cjs');
const {expectedCompleted}=require('./session-quality-candidate.cjs');
const now=Date.parse('2027-09-07T14:00:00Z');
const fixture=(at=now)=>expectedCompleted(at,210).map((date,i)=>{
 const c=100+Math.sin(i/5)*5+Math.sin(i*1.7)*1.2+i*.02;
 return {date,basisId:"sample",open:c,high:c+1,low:c-1,close:c,volume:1e6+(i%9)*1e5};
});
function input(engine,bars,at=now,overrides={}){
 const ind=engine.indicators(bars,at);
 return {provenance:{...require('./fixture-v3.cjs').fixture(at).provenance,lastClose:ind.price},ticker:'TEST',bars,ind,historySource:'Alpaca SIP daily',inputs:{dte:7},
   quote:{symbol:'TEST',source:'Finnhub stock quote',price:ind.price,previousClose:ind.price,asOf:new Date(at).toISOString()},...overrides};
}
const snapshot=(engine,bars,at=now,overrides={})=>engine.technicalSnapshot(input(engine,bars,at,overrides),at,'distance-v1');
test('actual engine: post-holiday quote restored without changing structural ranking',()=>{
 const bars=fixture();
 const before=snapshot(original,bars),after=snapshot(candidate,bars);
 assert.equal(before.canEvaluate,false);
 assert.equal(after.canEvaluate,true);assert.equal(after.quote.price,bars.at(-1).close);
 assert.ok(after.technical.rankedLevels.support.length);
 const baseDay=Date.parse('2027-09-08T14:00Z'),normal=fixture(baseDay);
 const a=snapshot(original,normal,baseDay),b=snapshot(candidate,normal,baseDay);
 assert.deepEqual(JSON.parse(JSON.stringify(a.technical.rankedLevels)),JSON.parse(JSON.stringify(b.technical.rankedLevels)));
 assert.deepEqual(JSON.parse(JSON.stringify(a.quantitative)),JSON.parse(JSON.stringify(b.quantitative)));
});
test('missing recent session withholds live estimates and quarantines historical structure',()=>{
 const bars=fixture().filter((_,i)=>i!==110);
 const s=snapshot(candidate,bars);
 assert.equal(s.canEvaluate,false);assert.equal(s.quote,null);
 assert.match(s.reason,/Recent exchange sessions missing/);
 assert.equal(s.spot,null);
});
test('provisional bar, stale quote, provider mismatch and large price gap fail closed',()=>{
 const bars=fixture(),quote=input(candidate,bars).quote,atr=candidate.indicators(bars,now).atr;
 const incomplete=[...bars,{...bars.at(-1),date:'2027-09-07'}];
 for(const s of [
  snapshot(candidate,incomplete),
  snapshot(candidate,bars,now,{quote:{...quote,asOf:new Date(now-121000).toISOString()}}),
  snapshot(candidate,bars,now,{quote:{...quote,source:'Unknown'}}),
  snapshot(candidate,bars,now,{quote:{...quote,previousClose:quote.price*1.03}}),
  snapshot(candidate,bars,now,{quote:{...quote,price:quote.price+4*atr}}),
 ]){
  assert.equal(s.canEvaluate,false);assert.equal(s.quantitative,null);assert.equal(s.quote,null);
 }
});
test('blank DTE remains independent of structural calculations',()=>{
 const bars=fixture(),a=snapshot(candidate,bars),b=snapshot(candidate,bars,now,{inputs:{dte:null}});
 assert.equal(b.quantitative,null);
 assert.deepEqual(JSON.parse(JSON.stringify(a.technical.rankedLevels)),JSON.parse(JSON.stringify(b.technical.rankedLevels)));
});
