'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),{webcrypto,createHash}=require('node:crypto');
const root=path.resolve(__dirname,'../..'),read=f=>fs.readFileSync(path.join(root,f),'utf8');
const calendar=require('../../assets/js/exchange-calendar.js');
const worker=read('assets/js/decision-worker-v1.js');
function fixture(issue,expiry,n=250){
 const now=calendar.closeTime(issue)+60000;let prev=100;
 const rows=calendar.expectedCompleted(now,n).slice(-n).map((date,i)=>{const open=prev+0.16*Math.cos(i*2.7),close=open+0.5*Math.sin(i*2.3)+0.25*Math.cos(i*.45)+.045;prev=close;return {date,open,high:Math.max(open,close)+.56,low:Math.min(open,close)-.49,close,volume:Math.floor(1e6*(1+.3*Math.sin(i*1.1)))}});
 return {ticker:'TEST',issue,expiry,rows,now,feed:'sip'};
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
 assert.match(js,/if\(mode==="decision"\)dpDISafeRefresh/);assert.match(js,/new Worker\('assets\/js\/decision-worker-v1.js\?v=2'\)/);assert.match(js,/dpDIJob\.worker\?\.terminate/);
});

test('verified IEX history uses the same formulas without mislabeling its feed or claiming probabilities',async()=>{
 const f=fixture('2026-12-18','2026-12-24'),m=await run({...f,feed:'iex'});
 assert.equal(m.ok,true,m.reason);assert.equal(m.result.decision.status,'combined');
 assert.equal(m.result.meta.feed,'iex');assert.match(m.result.meta.source,/IEX.*single exchange/);
 assert.equal(m.result.decision.quantitativeReading.probabilities,'not-supplied');
 const E=require('../../v9-engine-refactor.js'),dte=(Date.parse(f.expiry)-Date.parse(f.issue))/864e5;
 const native=E.technicalSnapshot({ticker:f.ticker,bars:f.rows,quote:null,historySource:'Alpaca IEX daily',inputs:{dte,expiration:f.expiry},includeBacktest:false},f.now);
 assert.equal(m.result.decision.quantitativeReading.spot,native.spot);
 for(const side of ['put','call'])assert.deepEqual(Array.from(m.result.decision.optionContext[side].references,r=>r?.price??null),Array.from(native.strikes[side],r=>r?.price??null));
 assert.equal((await run({...f,feed:'unknown'})).ok,false);
 assert.equal((await run({...f,feed:'iex',rows:f.rows.map((r,i)=>i===0?{...r,feed:'sip'}:r)})).ok,false);
});

test('price panels keep native and completed-close strikes distinct, preserve empty slots and show level bands', async()=>{
 class Element{
  constructor(name){this.name=name;this.childNodes=[];this.className='';this.value='';}
  set textContent(v){this.value=String(v);}
  get textContent(){return this.value+this.childNodes.map(x=>x.textContent??String(x)).join(' ');}
  append(...nodes){this.childNodes.push(...nodes);}
  replaceChildren(...nodes){this.childNodes=nodes;}
  setAttribute(){}
 }
 const doc={createElement:n=>new Element(n),createTextNode:v=>String(v)};
 const target=new Element('div');target.ownerDocument=doc;
 const mod=await import('data:text/javascript;base64,'+Buffer.from(read('assets/js/decision-panel-v1.js')).toString('base64'));
 const f=fixture('2026-12-18','2026-12-24'),m=await run(f);assert.equal(m.ok,true);
 const q=m.result.decision.quantitativeReading;
 const expiry=f.expiry;
 const native={matched:true,canEvaluate:true,ticker:'TEST',spot:100,priceBasis:'Live Finnhub price',inputs:{dte:6,expiration:expiry},strikes:{put:[{price:95,tier:'Major structural'},null,{price:99,tier:'Immediate'}],call:[null,{price:107,tier:'Intermediate'},null]}};
 mod.showDecisionPanel(target,m.result,{nativeSnapshot:native,expiry});
 function find(node,cls){if(typeof node!=='object')return [];return [...(node.className.split(' ').includes(cls)?[node]:[]),...node.childNodes.flatMap(n=>find(n,cls))];}
 const rails=find(target,'dpdp-strike-rail');assert.equal(rails.length,4);
 assert.deepEqual(rails[0].childNodes.map(x=>x.childNodes[0].textContent),['Conservative','Balanced','Aggressive']);
 assert.match(rails[0].childNodes[0].textContent,/\$95\.00.*−5\.00%/);
 assert.match(rails[0].childNodes[1].textContent,/Unavailable/);
 assert.match(rails[0].childNodes[2].textContent,/\$99\.00/);
 for(const [index,side] of [[2,'put'],[3,'call']]){
  for(const [i,slot] of rails[index].childNodes.entries()){
   const r=m.result.decision.optionContext[side].references[i];
   assert.equal(slot.childNodes[1].textContent,r?'$'+r.price.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2}):'—');
  }
 }
 assert.equal(find(target,'dpdp-level-block').length,2);
 assert.equal(find(target,'dpdp-zone-price').length,Object.values(m.result.decision.structuralAttention).flat().filter(z=>Number.isFinite(z.low)&&Number.isFinite(z.high)).length);
 assert.match(target.textContent,/Completed-close analysis/);
 assert.match(target.textContent,/not evaluated by the completed-close technical context/);
 assert(Number.isFinite(q.spot));
});
