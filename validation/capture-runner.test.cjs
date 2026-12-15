'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const C=require('../assets/js/exchange-calendar.js');
const {captureBatch,windowAt}=require('./capture-runner.cjs');
const V=require('./observational.cjs');
const now=Date.parse('2026-12-14T14:20:00Z');
const credentials={id:'fixture-id',secret:'fixture-secret'};
const fixture=(symbol,dates)=>dates.map((date,i)=>{const close=100+i*.04+3*Math.sin(i*.24);return {date,open:close-.2,high:close+1,low:close-1,close,volume:1e6,symbol,feed:'SIP'};});
test('capture stores original history and all slots, with failures explicitly retained and scoring blocked',async()=>{
 const batch=await captureBatch({symbols:['TEST','BAD'],credentials,clock:()=>now,loader:async(symbol,dates)=>{
  if(symbol==='BAD')throw Object.assign(Error('no data'),{code:'missing-or-stale-sessions'});
  return fixture(symbol,dates);
 }});
 assert.equal(batch.record.mode,'prospective-unscored');
 const [a,b]=batch.record.results;assert.equal(a.status,'captured');assert.equal(a.scoringStatus,'basis-unverified');
 assert.equal(a.history.length,750);assert.equal(V.verify(a.snapshot).basisId,null);
 assert.equal(a.snapshot.record.zones.length,8);assert.deepEqual(a.snapshot.record.strikes.map(s=>s.dte),[1,4,7,14,30]);
 assert.equal(b.status,'failed');assert.equal(b.reason,'missing-or-stale-sessions');
 assert.ok(!JSON.stringify(batch).includes(credentials.secret));
});
test('real capture window rejects weekends, early and late starts, and crossing the opening bell',async()=>{
 assert.equal(windowAt(now-21*60000),null);
 assert.equal(windowAt(now+10*60000),null);
 assert.equal(windowAt(Date.parse('2026-12-13T14:20:00Z')),null);
 await assert.rejects(captureBatch({symbols:['TEST'],credentials,clock:()=>now+10*60000}),/outside-capture-window/);
 let t=now;
 await assert.rejects(captureBatch({symbols:['TEST'],credentials,clock:()=>t,loader:async(symbol,dates)=>{t=now+10*60000;return fixture(symbol,dates);}}),/batch-deadline-missed/);
});
test('large price discontinuity is not falsely certified',async()=>{
 const batch=await captureBatch({symbols:['TEST'],credentials,clock:()=>now,loader:async(symbol,dates)=>{
  const b=fixture(symbol,dates);for(const row of b.slice(-10))for(const k of ['open','high','low','close'])row[k]*=1.5;return b;
 }});
 assert.equal(batch.record.results[0].status,'engine-rejected');
 assert.match(batch.record.results[0].reason,/discontinuity/);
 assert.ok(!batch.record.results[0].snapshot);
});
