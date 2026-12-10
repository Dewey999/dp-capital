'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const engine=require('../../v9-engine'),policies=require('./policies');
const fs=require('node:fs'),vm=require('node:vm');
const now=Date.parse('2026-12-07T17:00:00Z');
function fixture(seed){
 const bars=[];
 for(let t=now-330*86400000;t<now-86400000;t+=86400000){
  const d=new Date(t);if([0,6].includes(d.getUTCDay()))continue;
  const n=bars.length,c=100+Math.sin(n/5+seed)*6+Math.sin(n*1.9)*2+n*.02;
  bars.push({date:d.toISOString().slice(0,10),open:c,high:c+1,low:c-1,close:c,volume:1e6+(n%9)*1e5});
 }
 const ind=engine.indicators(bars,now);
 return {ticker:'TEST',bars,ind,historySource:'Alpaca SIP daily',quote:{source:'Finnhub stock quote',price:ind.price,previousClose:ind.price,asOf:new Date(now).toISOString()},inputs:{dte:14}};
}
const candidates=[policies.normalize('distance-v1'),policies.normalize('confirmed-retest-v1'),...policies.neighbors('distance-v1')];
test('explicit policy results match legacy selection and do not mutate selection',()=>{
 const input=fixture(0);
 try{
  for(const policy of candidates){
   assert.equal(engine.applyLevelPolicy(policy),true);
   const legacy=engine.technicalSnapshot(input,now);
   assert.ok(legacy.technical.rankedLevels.support.length);
   assert.equal(engine.applyLevelPolicy('distance-v1'),true);
   assert.deepEqual(engine.technicalSnapshot(input,now,policy),legacy);
   assert.equal(engine.levelPolicy,'distance-v1');
   assert.deepEqual(engine.rankedTechnicalLevels(input.ind,input.bars,input.ind.price,now,undefined,null,policy),legacy.technical.rankedLevels);
  }
  assert.throws(()=>engine.technicalSnapshot(input,now,{id:'invalid'}),/Unsupported level policy/);
  assert.equal(engine.levelPolicy,'distance-v1');
 }finally{engine.applyLevelPolicy('distance-v1');}
});
test('explicit policies match frozen pre-refactor baseline', {skip:!process.env.DP_ENGINE_BASELINE},()=>{
 const env={TextEncoder,TextDecoder,console};vm.createContext(env);
 vm.runInContext(fs.readFileSync(require.resolve('./policies'),'utf8'),env);
 vm.runInContext(fs.readFileSync(process.env.DP_ENGINE_BASELINE,'utf8'),env);
 const baseline=env.DPV9;
 for(const seed of [0,1,2]){
  const input=fixture(seed);
  for(const policy of candidates){
   assert.equal(baseline.applyLevelPolicy(policy),true);
   for(const dte of [null,4,7,14,30]){
    const current={...input,inputs:{dte}};
    const oldInput={...current,ind:baseline.indicators(current.bars,now)};
    assert.equal(JSON.stringify(engine.technicalSnapshot(current,now,policy)),JSON.stringify(baseline.technicalSnapshot(oldInput,now)),`seed=${seed} policy=${policy.id} dte=${dte}`);
   }
  }
 }
});
