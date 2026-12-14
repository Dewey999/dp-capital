'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),cal=require('../../assets/js/exchange-calendar'),client=require('../../dp-research-shadow/shadow-client');
test('bounded direct history cache can browse more than 12 symbols and recovers after rolling budget',async()=>{
 let now=Date.parse('2026-12-14T15:00:00Z'),current=null,loads=0;
 const reports=[],origin=cal.expectedCompleted(now,1).at(-1),expiry='2026-12-18',bars=cal.expectedCompleted(now,210).map(date=>({date}));
 const engine=client.create({calendar:cal,clock:()=>now,current:()=>current,report:s=>reports.push(s),
  load:async symbol=>{loads++;return {ticker:symbol,mode:'shadow-history-v2',bars,shadowProvenance:{verified:true,feed:'sip'},historyRetrievedAt:new Date(now).toISOString()};},
  makeWorker:()=>({terminate(){},postMessage(m){Promise.resolve().then(()=>this.onmessage({data:{id:m.id,ok:true,result:{symbol:m.input.symbol,origin,expiry,theoretical:true}}}));}})});
 async function pick(symbol){current={scope:'test',symbol,expiry,feed:'sip'};engine.observe(current);for(let i=0;i<40;i++)await Promise.resolve();return reports.at(-1);}
 for(let i=0;i<15;i++)assert.equal((await pick('T'+i)).state,'passed');
 assert.equal(loads,16);
 assert.equal((await pick('T15')).state,'unavailable');assert.equal(loads,16);
 now+=301000;
 assert.equal((await pick('T15')).state,'passed');assert.equal(loads,17);
 assert.equal((await pick('T0')).state,'passed');assert.equal(loads,17);
 engine.reset();
});

test('invalid cached history is replaced on retry; horizon insufficiency keeps valid cache',async()=>{
 let now=Date.parse('2026-12-14T15:00:00Z'),current={scope:'test',symbol:'TEST',expiry:'2026-12-18',feed:'sip'},loads=0,mode='bad';
 const reports=[],origin=cal.expectedCompleted(now,1).at(-1),bars=cal.expectedCompleted(now,210).map(date=>({date}));
 const engine=client.create({calendar:cal,clock:()=>now,current:()=>current,report:s=>reports.push(s),
  load:async symbol=>{loads++;return {ticker:symbol,mode:'shadow-history-v2',bars,shadowProvenance:{verified:true,feed:'sip'},historyRetrievedAt:new Date(now).toISOString()};},
  makeWorker:()=>({terminate(){},postMessage(m){Promise.resolve().then(()=>this.onmessage({data:mode==='bad'?{id:m.id,ok:false,reason:'Large price discontinuity requires independent adjustment verification.'}:mode==='short'?{id:m.id,ok:false,reason:'Insufficient history for selected HAR horizon'}:{id:m.id,ok:true,result:{symbol:m.input.symbol,origin,expiry:m.input.expiry,theoretical:true}}}));}})});
 async function pick(){engine.observe(current);for(let i=0;i<40;i++)await Promise.resolve();return reports.at(-1);}
 assert.equal((await pick()).reason,'Historical input failed strict validation.');assert.equal(loads,2);
 now+=61000;mode='short';assert.equal((await pick()).reason,'More historical sessions required for this expiration.');assert.equal(loads,4);
 now+=61000;mode='ok';assert.equal((await pick()).state,'passed');assert.equal(loads,4);
 engine.reset();
});

test('short-history error survives symbol changes during retry backoff',async()=>{
 const now=Date.parse('2026-12-14T15:00:00Z'),origin=cal.expectedCompleted(now,1).at(-1),expiry='2026-12-18';
 let current,loads=0;const reports=[];
 const engine=client.create({calendar:cal,clock:()=>now,current:()=>current,report:s=>reports.push(s),
 load:async symbol=>{loads++;return {ticker:symbol,mode:'shadow-history-v2',bars:cal.expectedCompleted(now,symbol==='SHORT'?100:210).map(date=>({date})),shadowProvenance:{verified:true,feed:'sip'},historyRetrievedAt:new Date(now).toISOString()};},
 makeWorker:()=>({terminate(){},postMessage(m){Promise.resolve().then(()=>this.onmessage({data:{id:m.id,ok:true,result:{symbol:m.input.symbol,origin,expiry,theoretical:true}}}));}})});
 async function pick(symbol){current={scope:'test',symbol,expiry,feed:'sip'};engine.observe(current);for(let i=0;i<40;i++)await Promise.resolve();return reports.at(-1);}
 assert.equal((await pick('SHORT')).reason,'Direct model requires at least 200 completed stock sessions.');
 assert.equal((await pick('LONG')).state,'passed');assert.equal(loads,3);
 assert.equal((await pick('SHORT')).reason,'Direct model requires at least 200 completed stock sessions.');assert.equal(loads,3);
 engine.reset();
});
test('hung history request terminates and can retry',async()=>{
 let now=Date.parse('2026-12-14T15:00:00Z'),current={scope:'test',symbol:'TEST',expiry:'2026-12-18',feed:'sip'},signal,loads=0;
 const reports=[],origin=cal.expectedCompleted(now,1).at(-1),bars=cal.expectedCompleted(now,210).map(date=>({date}));
 const engine=client.create({calendar:cal,clock:()=>now,current:()=>current,historyTimeout:10,report:s=>reports.push(s),
 load:async(symbol,sg)=>{loads++;signal=sg;if(loads===1)return new Promise(()=>{});return {ticker:symbol,mode:'shadow-history-v2',bars,shadowProvenance:{verified:true,feed:'sip'},historyRetrievedAt:new Date(now).toISOString()};},
 makeWorker:()=>({terminate(){},postMessage(m){Promise.resolve().then(()=>this.onmessage({data:{id:m.id,ok:true,result:{symbol:m.input.symbol,origin,expiry:m.input.expiry,theoretical:true}}}));}})});
 engine.observe(current);await new Promise(resolve=>setTimeout(resolve,30));for(let i=0;i<40;i++)await Promise.resolve();
 assert.equal(reports.at(-1).reason,'Historical data request timed out.');assert.equal(signal.aborted,true);
 now+=61000;engine.observe(current);for(let i=0;i<40;i++)await Promise.resolve();
 assert.equal(reports.at(-1).state,'passed');assert.equal(loads,3);engine.reset();
});
