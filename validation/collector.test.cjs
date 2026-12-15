'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const C=require('../assets/js/exchange-calendar.js');
const A=require('./collector.cjs');
const universe=require('./universe.json');
const now=Date.parse('2026-12-14T14:20:00Z');
const expected=C.expectedCompleted(now,750);
const credentials={id:'fixture-id',secret:'fixture-secret'};
const rows=expected.map((date,i)=>{const c=100+.04*i+3*Math.sin(i*.24);return {t:date+'T05:00:00Z',o:c-.2,h:c+1,l:c-1,c,v:1e6};});
test('manifest and exact completed history, explicit short suffix, missing/invalid bars rejected',()=>{
 assert.equal(universe.length,127);assert.equal(new Set(universe).size,127);
 assert.equal(A.normalize(rows,expected,'TEST').length,750);
 assert.equal(A.normalize(rows.slice(-120),expected,'TEST').length,120);
 assert.throws(()=>A.normalize(rows.slice(0,-1),expected,'TEST'),/missing-or-stale/);
 assert.throws(()=>A.normalize(rows.filter((_,i)=>i!==700),expected,'TEST'),/missing-or-stale/);
 assert.throws(()=>A.normalize(rows.slice(-59),expected,'TEST'),/insufficient/);
 assert.throws(()=>A.normalize([...rows].reverse(),expected,'TEST'),/unordered/);
 assert.throws(()=>A.normalize([...rows.slice(0,-1),{...rows.at(-1),h:0}],expected,'TEST'),/invalid/);
});
test('SIP request uses split adjustment, follows pagination, rejects wrong symbol',async()=>{
 let calls=0;
 const fetcher=async(url,opts)=>{
  const u=new URL(url);assert.equal(u.searchParams.get('feed'),'sip');assert.equal(u.searchParams.get('adjustment'),'split');
  assert.equal(opts.headers['APCA-API-KEY-ID'],credentials.id);
  assert.equal(opts.headers['APCA-API-SECRET-KEY'],credentials.secret);
  calls++;return {ok:true,json:async()=>calls===1?{symbol:'TEST',bars:rows.slice(0,400),next_page_token:'next'}:{symbol:'TEST',bars:rows.slice(400)}};
 };
 assert.equal((await A.load('TEST',expected,credentials,fetcher)).length,750);
 assert.equal(calls,2);
 await assert.rejects(A.load('TEST',expected,credentials,async()=>({ok:true,json:async()=>({symbol:'OTHER',bars:rows})})),/invalid-provider-response/);
});
test('dry run reports failures without emitting prospective observations or credentials',async()=>{
 const r=await A.dryRun({symbols:['TEST','BAD'],credentials,clock:()=>now,loader:async(symbol,dates)=>{
  if(symbol==='BAD')throw Object.assign(Error('test'),{code:'HTTP-401'});
  return A.normalize(rows,dates,symbol);
 }});
 assert.equal(r.mode,'dry-run-only');assert.equal(r.counts.ready,1);assert.equal(r.counts.failed,1);
 assert.equal(r.results[1].reason,'HTTP-401');assert.equal(r.fullHistory,1);
 assert.ok(!JSON.stringify(r).includes(credentials.secret));assert.ok(!r.observations);
});
