'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),{webcrypto,createHash}=require('node:crypto');
const root=path.resolve(__dirname,'../..'),read=f=>fs.readFileSync(path.join(root,f),'utf8');
const calendar=require('../../assets/js/exchange-calendar.js');
const worker=read('assets/js/decision-worker-v1.js');
function fixture(issue,expiry,n=250){
 const now=calendar.closeTime(issue)+60000;let prev=100;
 const rows=calendar.expectedCompleted(now,n).slice(-n).map((date,i)=>{const open=prev+0.16*Math.cos(i*2.7),close=open+0.5*Math.sin(i*2.3)+0.25*Math.cos(i*.45)+.045;prev=close;return {date,open,high:Math.max(open,close)+.56,low:Math.min(open,close)-.49,close,volume:Math.floor(1e6*(1+.3*Math.sin(i*1.1)))}});
 return {ticker:'TEST',issue,expiry,rows,now};
}
async function run(input,actualNow=input.now){
 class CurrentDate extends Date{static now(){return actualNow;}}
 return new Promise((resolve,reject)=>{
 const ctx={Date:CurrentDate,crypto:webcrypto,TextEncoder,postMessage:resolve};
 ctx.importScripts=url=>{assert.equal(url,'exchange-calendar.js');vm.runInContext(read('assets/js/exchange-calendar.js'),ctx)};
 vm.createContext(ctx);vm.runInContext(worker,ctx);ctx.onmessage({data:{id:1,input}}).catch(reject);
 });
}
test('worker matches the approved completed-close DI V1 frozen outputs byte-for-byte',async()=>{
 for(const [issue,expiry,n,want] of [
 ['2026-12-18','2026-12-24',250,'7e3bbad4cb707a55a24e5df928c946e35bdcd2df6f13671628b6b4526129beb2'],
 ['2026-12-18',null,750,'bc4019d4ad3e54835d2b94c0ad603fdc9bc2cca14271735f6ebf61562afb44a8'],
 ['2026-11-20','2026-11-27',250,'a30eeb5d5b7f2fd73a97bd5b6e9e4327ea918f8d71adbd3a406c09e6f3ba5fda']]){
  const m=await run(fixture(issue,expiry,n));assert.equal(m.ok,true,m.reason);assert.equal(createHash('sha256').update(JSON.stringify(m.result.decision)).digest('hex'),want);
 }
});
test('production date adapter accepts generated synthetic future sessions within the shared calendar, not research data',async()=>{
 for(const [issue,expiry] of [['2027-01-04','2027-01-08'],['2028-01-03','2028-01-07']]){
  const m=await run(fixture(issue,expiry));assert.equal(m.ok,true,m.reason);assert.equal(m.result.decision.status,'combined');assert.equal(m.result.decision.issue,issue);assert.equal(m.result.decision.quantitativeReading.probabilities,'not-supplied');
 }
});
test('stale and missing current data fail closed, no future/holdout reads',async()=>{
 const f=fixture('2026-12-18','2026-12-24');
 assert.equal((await run(f,f.now+121000)).ok,false);
 assert.equal((await run({...f,rows:f.rows.slice(0,-1)})).ok,false);
 assert.equal((await run({...f,rows:[...f.rows,{...f.rows.at(-1),date:'2026-12-21'}]})).ok,false);
});
test('separate, lazy and cache-versioned tab; no initial worker or provider initialization',()=>{
 const html=read('index.html'),js=read('assets/js/market-intelligence.js');
 assert(html.indexOf('id="v122TechTab"')<html.indexOf('id="v122DiTab"'));assert(html.indexOf('id="v122DiTab"')<html.indexOf('id="v122ArTab"'));
 assert.match(html,/id="v122Di" role="tabpanel" aria-labelledby="v122DiTab" hidden/);
 assert(!html.includes('decision-worker-v1.js'));assert(!html.includes('decision-intelligence.css'));
 assert.match(js,/if\(mode==="decision"\)dpDISafeRefresh/);assert.match(js,/new Worker\('assets\/js\/decision-worker-v1.js\?v=1'\)/);assert.match(js,/dpDIJob\.worker\?\.terminate/);
});
