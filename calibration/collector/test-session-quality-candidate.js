'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {session,closeTime,expectedCompleted,inspectRecent}=require('./session-quality-candidate.cjs');
const at=s=>Date.parse(s);
const fixture=now=>expectedCompleted(now).map(date=>({date}));
test('holiday weekend, preopen, intraday and completed close',()=>{
 for(const [time,last] of [['2026-09-08T13:00Z','2026-09-04'],['2026-09-08T14:00Z','2026-09-04'],['2026-09-08T20:00Z','2026-09-08'],['2026-09-07T22:00Z','2026-09-04']]){
  const now=at(time);assert.equal(expectedCompleted(now).at(-1),last);assert.ok(inspectRecent(fixture(now),now).ok);
 }
});
test('early close and DST',()=>{
 assert.equal(closeTime('2026-11-27'),at('2026-11-27T18:00Z'));
 assert.equal(closeTime('2026-12-24'),at('2026-12-24T18:00Z'));
 assert.equal(closeTime('2027-07-06'),at('2027-07-06T20:00Z'));
 assert.equal(expectedCompleted(at('2026-11-27T17:59:59Z')).at(-1),'2026-11-25');
 assert.equal(expectedCompleted(at('2026-11-27T18:00:00Z')).at(-1),'2026-11-27');
});
test('gap, stale, provisional and duplicate bars fail closed',()=>{
 const now=at('2026-09-08T14:00Z'),bars=fixture(now);
 const missing=bars[12].date;
 assert.deepEqual(inspectRecent(bars.filter(b=>b.date!==missing),now).missing,[missing]);
 assert.equal(inspectRecent(bars.slice(0,-1),now).ok,false);
 assert.equal(inspectRecent([...bars,{date:'2026-09-08'}],now).ok,false);
 assert.equal(inspectRecent([...bars,bars.at(-1)],now).ok,false);
 assert.equal(inspectRecent([...bars,{date:'2026-09-05'}],now).ok,false);
});
test('unsupported calendar and insufficient lookback are not guessed',()=>{
 assert.equal(session('2029-01-01'),null);
 assert.equal(session('2026-02-30'),null);
 assert.equal(expectedCompleted(at('2026-01-05T22:00Z')),null);
 assert.equal(inspectRecent([],at('2029-01-03T22:00Z')).ok,false);
});
