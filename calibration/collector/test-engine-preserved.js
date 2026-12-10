'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const engine=require('../../v9-engine-refactor');
test('capturing the real engine output cannot change it or invoke the engine again',()=>{
 const now=Date.parse('2026-12-05T12:00:00Z'),bars=[];
 for(let t=now-200*86400000;t<now;t+=86400000){const dt=new Date(t);if([0,6].includes(dt.getUTCDay()))continue;const c=100+Math.sin(bars.length/5)*4;bars.push({date:dt.toISOString().slice(0,10),open:c,high:c+1,low:c-1,close:c,volume:1e6});}
 const input={ticker:'TEST',bars,ind:engine.indicators(bars,now),historySource:'Alpaca IEX daily'};
 const snapshot=engine.technicalSnapshot(input,now),before=JSON.stringify(snapshot),calls=[];
 const user={uid:'test',getIdToken:async()=>{throw Error('Offline');}};
 const env={window:{},document:{addEventListener:()=>{}},firebase:{auth:()=>({currentUser:user})},setTimeout:f=>calls.push(f),clearTimeout:()=>{},Date,Intl,Map};
 vm.createContext(env);vm.runInContext(fs.readFileSync(require.resolve('../../engine-performance-refactor.js'),'utf8'),env);
 assert.ok(snapshot.technical.rankedLevels.support.length);
 env.window.dpPerformance.capture(snapshot,'test',{schema:1,id:engine.levelPolicy,params:engine.levelParameters});
 assert.equal(JSON.stringify(snapshot),before);assert.deepEqual(engine.technicalSnapshot(input,now),snapshot);assert.equal(calls.length,1);
 env.window.dpPerformance.capture(snapshot,'test',{schema:1,id:engine.levelPolicy,params:engine.levelParameters});assert.equal(calls.length,1);
});
