'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {routePerformance,validate,ENGINE,REFACTORED_ENGINE,ROOT}=require('./performance-service');
const {normalize}=require('./policies');
const {route}=require('./service');
class Bucket{
 constructor(){this.rows=new Map();}
 file(name,{generation}={}){const self=this;function get(){const r=self.rows.get(name);if(!r)throw Object.assign(Error('missing'),{code:404});return r;}
  return {getMetadata:async()=>[{generation:get().g}],download:async()=>[Buffer.from(get().data)],save:async(data,{preconditionOpts:{ifGenerationMatch:g}})=>{const old=self.rows.get(name)?.g||0;if(old!==g)throw Object.assign(Error('duplicate'),{code:412});self.rows.set(name,{g:old+1,data});}};}
}
const stamp=Date.parse('2026-12-07T15:00:00Z');
const sample={engine:ENGINE,ticker:'TEST',feed:'iex',basis:'close',spot:105,atr:2,capturedAt:stamp,quality:'Limited',calculation:normalize('distance-v1'),levels:[{side:'support',tier:'Immediate',low:100,high:101,strength:4}],private:'should not persist'};
const ctx=(bucket,body=sample)=>({bucket,owner:false,method:'POST',path:'/performance/record',body});
test('owner authorization and method separation',async()=>{const bucket=new Bucket();assert.equal((await route({bucket,owner:false,method:'GET',path:'/performance'})).code,403);assert.equal((await routePerformance({bucket,owner:true,method:'POST',path:'/performance'})).code,404);assert.equal(bucket.rows.size,0);});
test('capture validation rejects stale, malformed, unexpected policy and wrong engine',()=>{assert.ok(validate(sample,stamp));for(const v of [{capturedAt:stamp-300001},{ticker:'../x'},{engine:'bad'},{calculation:{schema:1,id:'bad',params:{}}},{levels:[]},{spot:99},{levels:[...sample.levels,...sample.levels]}])assert.equal(validate({...sample,...v},stamp),null);});
test('dedup across users and feeds; private fields stripped, only performance prefix written',async()=>{const b=new Bucket();assert.equal((await routePerformance(ctx(b),stamp)).data.recorded,true);assert.equal((await routePerformance(ctx(b,{...sample,feed:'sip'}),stamp)).data.duplicate,true);assert.equal(b.rows.size,1);const [path,r]=[...b.rows][0];assert.ok(path.startsWith(ROOT+'observations/'));const v=JSON.parse(r.data);assert.equal(v.revision,'legacy-distance-v1');assert.equal(v.receivedAt,stamp);assert.equal(v.private,undefined);assert.equal(v.feed,'iex');});
test('wrong active policy cannot be recorded',async()=>{const b=new Bucket();assert.equal((await routePerformance(ctx(b,{...sample,calculation:normalize('confirmed-retest-v1')}),stamp)).code,409);assert.equal(b.rows.size,0);});
test('owner empty state contains no fabricated statistics',async()=>{const b=new Bucket();const {data}=await route({bucket:b,owner:true,method:'GET',path:'/performance'});assert.equal(data.summary,null);assert.equal(data.comparison,null);assert.equal(data.allRecorded,0);});

test('equivalent builds retain actual provenance and one daily observation across upgrade and rollback',async()=>{
 for(const ids of [[ENGINE,REFACTORED_ENGINE],[REFACTORED_ENGINE,ENGINE]]){
  const b=new Bucket();
  assert.equal((await routePerformance(ctx(b,{...sample,engine:ids[0]}),stamp)).data.recorded,true);
  assert.equal((await routePerformance(ctx(b,{...sample,engine:ids[1]}),stamp)).data.duplicate,true);
  assert.equal(b.rows.size,1);assert.equal(JSON.parse([...b.rows.values()][0].data).engine,ids[0]);
 }
 assert.equal(validate({...sample,engine:'unknown'},stamp),null);
});

test('independent evidence is owner-only, current revision, descriptive and never writable through API',async()=>{
 const bucket=new Bucket(),key='reports/evidence-v2/latest.json';
 const value={protocol:'engine-evidence-v2',releaseEligible:false,revision:'legacy-distance-v1',policy:'distance-v1',contract:'a'.repeat(64),scoreReceipts:2};
 const save=v=>bucket.rows.set(key,{g:1,data:JSON.stringify(v)});
 save(value);
 assert.equal((await route({bucket,owner:false,method:'GET',path:'/performance'})).code,403);
 assert.equal((await route({bucket,owner:true,method:'POST',path:'/performance'})).code,404);
 assert.deepEqual((await route({bucket,owner:true,method:'GET',path:'/performance'})).data.evidence,value);
 for(const bad of [{revision:'stale'},{policy:'confirmed-retest-v1'},{releaseEligible:true},{contract:'bad'}]){
  save({...value,...bad});
  assert.equal((await route({bucket,owner:true,method:'GET',path:'/performance'})).data.evidence,null);
 }
});
