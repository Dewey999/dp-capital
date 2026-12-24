'use strict';
// Actual installed timeframe click handler only, mocked button attrs; not
// browser performance. Preserve reset/load actions, including same period.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
function test(file){
 const source=fs.readFileSync(file,'utf8');
 const a=source.indexOf("host.querySelectorAll('[data-pc-period]').forEach(b=>b.onclick=");
 const b=source.indexOf('function setType(value)',a);
 assert.ok(a>=0&&b>a);
 const values=['1D','1W','1M','3M','6M','1Y','YTD','MAX'];
 let writes=0,changed=0,reset=0,load=0,trace=[];
 const buttons=values.map(pcPeriod=>({dataset:{pcPeriod},pressed:String(pcPeriod==='1D'),
  getAttribute(k){assert.equal(k,'aria-pressed');return this.pressed;},
  setAttribute(k,v){assert.equal(k,'aria-pressed');writes++;if(v!==this.pressed)changed++;this.pressed=v},
 }));
 const env=vm.createContext({host:{querySelectorAll:()=>buttons},period:'1D',resetView:()=>{reset++},load:()=>{load++}});
 vm.runInContext(source.slice(a,b),env);
 const click=value=>{buttons.find(b=>b.dataset.pcPeriod===value).onclick();const p=buttons.filter(b=>b.pressed==='true').map(b=>b.dataset.pcPeriod);
  assert.deepEqual(p,[value]);assert.equal(env.period,value);trace.push([p,env.period,reset,load]);};
 for(let i=0;i<90;i++)click(['1M','3M','1Y'][i%3]);
 const switches={writes,changed,reset,load};
 for(let i=0;i<10;i++)click('1Y');
 return {switches,same:{writes:writes-switches.writes,changed:changed-switches.changed,reset:reset-switches.reset,load:load-switches.load},trace};
}
module.exports={test};
if(require.main===module){
const [a,b]=process.argv.slice(2).map(test);
assert.deepEqual(a.trace,b.trace);
for(const r of [a,b])delete r.trace;
console.log(JSON.stringify({baseline:a,guarded:b,semantics:'100/100 exact active-button, view period, reset and load invocation trace'},null,2));
}
