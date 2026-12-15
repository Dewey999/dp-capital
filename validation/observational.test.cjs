'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const C=require('../assets/js/exchange-calendar.js');
const V=require('./observational.cjs');
const now=Date.parse('2026-12-14T14:20:00Z');
function fixture(){
 const dates=C.expectedCompleted(now,120);
 return dates.map((date,i)=>{const close=100+i*.04+3*Math.sin(i*.24);return {date,open:close-.2,high:close+1,low:close-1,close,volume:1e6};});
}
function input(){
 const bars=fixture();
 return {ticker:'TEST',bars,historySource:'Alpaca SIP daily',provenance:{symbol:'TEST',feed:'SIP',adjustmentBasis:'split',verified:true,basisId:'fixture',lastSession:bars.at(-1).date,lastClose:bars.at(-1).close}};
}
test('capture deterministic, immutable and restricted to premarket',()=>{
 const x=input(),before=JSON.stringify(x),a=V.capture(x,now);
 assert.equal(JSON.stringify(x),before);assert.deepEqual(a,V.capture(x,now));assert.equal(V.verify(a).engineCommit,V.ENGINE);
 assert.equal(a.record.zones.length,8);assert.deepEqual(a.record.strikes.map(s=>s.dte),[1,4,7,14,30]);
 assert.equal(a.record.priceBasis,'Completed daily close');
 assert.ok(a.record.referencePrice>0);assert.ok(Object.isFrozen(a.record));
 assert.equal(a.record.strikes.find(s=>s.dte===1).horizon.expirationDate,'2026-12-15');
 assert.equal(a.record.strikes.find(s=>s.dte===4).horizon.expirationDate,'2026-12-18');
 assert.throws(()=>V.capture(x,now+20*60000),/Capture only during final 30 minutes before a valid exchange session/);
 assert.throws(()=>V.capture(x,now-21*60000),/Capture only during final 30 minutes before a valid exchange session/);
 assert.throws(()=>V.capture({...x,bars:[...x.bars,{...x.bars.at(-1),date:'2026-12-14'}]},now));
 assert.throws(()=>V.verify({...a,record:{...a.record,referencePrice:999}}),/integrity/);
});
function sample(){
 const r={schema:1,engineCommit:V.ENGINE,issueSession:'2026-12-14',issuedAt:new Date(now).toISOString(),ticker:'TEST',basisId:'fixture',atr:2,
 zones:[{side:'support',tier:'Immediate',horizonSessions:1,zone:{low:98,high:99}},{side:'resistance',tier:'Intermediate',horizonSessions:5,zone:null}],
 strikes:[{dte:1,horizon:{expirationDate:'2026-12-15'},put:[{price:99},{price:100},null],call:[{price:101},{price:100},null]}]};
 return {key:'v1/'+V.ENGINE+'/2026-12-14/TEST.json',record:r,sha256:crypto.createHash('sha256').update(JSON.stringify(r)).digest('hex')};
}
test('evaluation keeps unavailable, pending, ATM and OTM separate',()=>{
 const a=sample(),bars=[{date:'2026-12-14',open:100,high:102,low:98.5,close:100.5},{date:'2026-12-15',open:101,high:102,low:99,close:100}];
 const data={bars,basisId:'fixture',verified:true};
 assert.equal(V.evaluation(a,{...data,verified:false}).status,'basis-unverified');
 const early=V.evaluation(a,{...data,bars:bars.slice(0,1)},Date.parse('2026-12-14T22:00:00Z'));
 assert.equal(early.zones[0].outcome.held,true);assert.equal(early.zones[1].status,'unavailable');
 assert.equal(early.strikes[0].status,'pending');
 const b=V.evaluation(a,data,Date.parse('2026-12-15T22:00:00Z'));
 assert.deepEqual(b.strikes.map(x=>x.otm),[true,false,null,true,false,null]);
 assert.equal(b.strikes[1].atTheMoney,true);
 assert.throws(()=>V.evaluation(a,data,now),/Invalid outcome bars/);
});
