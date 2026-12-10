'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const fs=require('node:fs');
const vm=require('node:vm');
const {observation}=require('./schema');
const engine=require('../../v9-engine-refactor');
const html=fs.readFileSync(require.resolve('../../index.html'),'utf8');
test('all dashboard scripts parse',()=>{
  for(const match of html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi))new vm.Script(match[1]);
});
test('new runs contribute automatically only from the originating account',async()=>{
  const block=html.slice(html.indexOf('function studyZone'),html.indexOf('function arHistoryApply'));
  let account='a',state=null,writes=0;
  const fields={},env={window:{engineProgress:{available:()=>true}},DPV9:engine,activeUid:'a',crypto,txt:()=>{},sameUser:u=>u===account,
    $:id=>fields[id]??={},optionInputs:()=>({}),analysisSnapshot:()=>({matched:true,spot:100,
       technical:{historySource:'Alpaca IEX daily',metrics:{atr:2},rankedLevels:{}}}),
    dataRef:{child:()=>({transaction:async fn=>{const next=fn(state);if(next){state=next;writes++;}}})}};
  vm.createContext(env);vm.runInContext(block,env);
  const capture=()=>env.captureStudy('a',{ticker:'TEST',dte:null});
  const run=capture();assert.ok(run);
  account='b';assert.equal(capture(),null);await env.finishStudy('a',run,{});assert.equal(writes,0);
  account='a';await env.finishStudy('a',run,{levels:[{side:'support',low:90,high:91,tier:'Immediate',
    evidence:'private',url:'private'}],prompt:'private'});assert.equal(writes,1);
  const clean=observation(state.queue[run.id],Date.now());
  assert.equal(clean.research[0].low,90);assert.ok(!JSON.stringify(clean).includes('private'));
  assert.ok(!('epoch' in clean));assert.throws(()=>observation({...run.data,policy:'unknown'},Date.now()));
});
test('capture yields exactly the same market-only levels as ordinary execution',()=>{
  const now=Date.parse('2026-12-05T12:00:00Z'), bars=[];
  for(let t=now-200*86400000;t<now;t+=86400000){
    const dt=new Date(t);if([0,6].includes(dt.getUTCDay()))continue;
    const c=100+Math.sin(bars.length/5)*4;
    bars.push({date:dt.toISOString().slice(0,10),open:c,high:c+1,low:c-1,close:c,volume:1e6});
  }
  const inputs={ticker:'TEST',bars,ind:engine.indicators(bars,now),historySource:'Alpaca IEX daily'};
  const plain=engine.technicalSnapshot(inputs,now),study={};
  assert.ok(plain.technical.rankedLevels.support.length>0);
  assert.deepEqual(engine.technicalSnapshot({...inputs,study},now),plain);
  assert.ok(study.support.nearby.length>0);
  assert.deepEqual(engine.technicalSnapshot(inputs,now),plain);
});
test('research-only runs survive RTDB omission of nulls and empty arrays',()=>{
 const clean=observation({ticker:'NVDA',feed:'iex',policy:'distance-v1',capturedAt:1000,
     research:[{tier:'Immediate',side:'support',low:99,high:100}]},2000);
 assert.equal(clean.atr,null);assert.deepEqual(clean.ranked,[]);assert.equal(clean.research.length,1);
});
