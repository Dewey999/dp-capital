'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const E=require('../v9-engine-refactor.js');
const {snapshot,label,WINDOW,POLICY}=require('./features.cjs');
const {build}=require('./dataset.cjs');
function bars(n){
 const a=[];for(let d=Date.UTC(2022,0,3),i=0;a.length<n;d+=86400000){
 const date=new Date(d);if([0,6].includes(date.getUTCDay()))continue;
 const p=100+i*.045+3*Math.sin(i/7)+1.5*Math.sin(i/2.3);
 a.push({date:date.toISOString().slice(0,10),open:p-.2,high:p+1,low:p-1,close:p,volume:1000+i%31*20});i++;
 }return a;
}
test('features repeat exactly, do not mutate input or active policy',()=>{
 const a=bars(WINDOW),before=JSON.stringify(a),policy=E.levelPolicy;
 const s=snapshot(a,a,a);assert.ok(s&&s.price>0);assert.ok(s.features.rsi>=0&&s.features.rsi<=1);
 assert.ok(Math.abs(s.features.corrSpy-1)<1e-10);
 assert.deepEqual(snapshot(a,a,a),s);assert.equal(JSON.stringify(a),before);assert.equal(E.levelPolicy,policy);
 assert.throws(()=>snapshot(a.slice(1),a,a));
});
test('conditional events distinguish untested, hold and break',()=>{
 const s={price:100,atr:4,levels:{support:{low:95,high:97},resistance:{low:103,high:105}}};
 assert.equal(label(s,[{low:98,high:102,close:101}],1).supportBreak,null);
 assert.equal(label(s,[{low:96,high:102,close:100}],1).supportBreak,0);
 assert.equal(label(s,[{low:94,high:99,close:94}],1).supportBreak,1);
 assert.equal(label(s,[{low:98,high:106,close:106}],1).resistanceBreak,1);
 assert.equal(label(s,[{low:98,high:102,close:100}],1).direction,1);
});
test('dataset uses exchange dates and fixed policy, no future information in features',()=>{
 const a=bars(WINDOW+22),input={feed:'iex',sessions:a.map(b=>b.date),bars:{SPY:a,QQQ:a}};
 const out=[];assert.ok(build(input,r=>out.push(r))>0);
 const origin=out[0].asof;const s=out.find(r=>r.asof===origin&&r.horizon===20);
 assert.equal(s.end,a[WINDOW-1+20].date);assert.equal(s.policy,POLICY);
 assert.deepEqual(s.features,out[0].features);
 const changed=a.map((b,i)=>i>=WINDOW?{...b,open:b.open*1.1,close:b.close*1.1,high:b.high*1.1,low:b.low*1.1}:b);
 const after=[];build({...input,bars:{SPY:changed,QQQ:changed}},r=>after.push(r));
 assert.deepEqual(out[0].features,after[0].features);assert.notEqual(out[0].return,after[0].return);
});
