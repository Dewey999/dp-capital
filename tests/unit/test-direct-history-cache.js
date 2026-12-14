'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),cal=require('../../assets/js/exchange-calendar'),client=require('../../dp-research-shadow/shadow-client');
test('bounded direct history cache can browse more than 12 symbols and recovers after rolling budget',async()=>{
 let now=Date.parse('2026-12-14T15:00:00Z'),current=null,loads=0;
 const reports=[],origin=cal.expectedCompleted(now,1).at(-1),expiry='2026-12-18',bars=cal.expectedCompleted(now,210).map(date=>({date}));
 const engine=client.create({calendar:cal,clock:()=>now,current:()=>current,report:s=>reports.push(s),
  load:async symbol=>{loads++;return {ticker:symbol,mode:'shadow-history-v2',bars,shadowProvenance:{verified:true,feed:'sip'},historyRetrievedAt:new Date(now).toISOString()};},
  makeWorker:()=>({terminate(){},postMessage(m){Promise.resolve().then(()=>this.onmessage({data:{id:m.id,ok:true,result:{symbol:m.input.symbol,origin,expiry,theoretical:true}}}));}})});
 async function pick(symbol){current={scope:'test',symbol,expiry,feed:'sip'};engine.observe(current);for(let i=0;i<12;i++)await Promise.resolve();return reports.at(-1);}
 for(let i=0;i<15;i++)assert.equal((await pick('T'+i)).state,'passed');
 assert.equal(loads,16);
 assert.equal((await pick('T15')).state,'unavailable');assert.equal(loads,16);
 now+=301000;
 assert.equal((await pick('T15')).state,'passed');assert.equal(loads,17);
 assert.equal((await pick('T0')).state,'passed');assert.equal(loads,17);
 engine.reset();
});
