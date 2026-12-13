'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const folder=path.resolve(__dirname,'../../prediction');
function boot(){
 const ctx=vm.createContext({});
 ctx.self=ctx;
 ctx.importScripts=(...files)=>files.forEach(file=>vm.runInContext(fs.readFileSync(path.resolve(folder,file.split('?')[0]),'utf8'),ctx));
 ctx.importScripts('worker.js');
 return ctx;
}
const w=boot(),C=w.dpExchange;
function fixture(h){
 const asof='2026-12-11T22:00:00.000Z',dates=C.expectedCompleted(Date.parse(asof),505),origin=dates.at(-1);
 let dte=0,i=0,expiry;
 while(i<h){
  expiry=new Date(Date.parse(origin)+(++dte)*86400000).toISOString().slice(0,10);
  if(C.session(expiry))i++;
 }
 function series(symbol,phase){
  const bars=dates.map((date,i)=>{
   const close=125+.01*i+2*Math.cos(i*.6+phase)+4*Math.sin(i/9);
   return {date,close,open:close+.5*Math.sin(i),high:close+1,low:close-1,volume:1000+i};
  });
  return {bars,fetchedAt:asof,receivedAt:asof,provenance:{symbol,feed:'SIP',basisId:'fixture',verified:true,adjustmentBasis:'split',lastSession:origin,lastClose:bars.at(-1).close}};
 }
 return {symbol:'TEST',origin,asof,expiry,dte,stock:series('TEST',.4),benchmark:series('SPY',1)};
}
test('forecast session counts include holiday exclusions and all masses and paths agree',()=>{
 for(const h of [1,3,5,7,10,20]){
  const x=fixture(h),r=w.evaluate(x);
  assert.equal(r.h,h);assert.equal(r.expiry,x.expiry);
  assert.ok(r.low<r.median&&r.median<r.high);
  assert.ok(r.probabilities.every(p=>p>0&&p<1));
  assert.ok(Math.abs(r.probabilities.reduce((a,b)=>a+b,0)-1)<1e-12);
  for(const line of r.paths){assert.equal(line.length,h+1);assert.equal(line[0],r.spot);}
  assert.ok(r.paths[0].at(-1)<r.paths[1].at(-1)&&r.paths[1].at(-1)<r.paths[2].at(-1));
 }
});
test('invalid, short, unverified and stale inputs fail closed',()=>{
 for(const mutate of [
  x=>x.stock.bars.shift(),x=>x.stock.bars[343].volume=0,x=>x.stock.provenance.verified=false,
  x=>x.benchmark.provenance.feed='IEX',x=>x.stock.provenance.symbol='OTHER',
  x=>x.stock.fetchedAt='2026-12-11T15:00Z',x=>x.stock.bars.at(-1).date='2026-12-10',
  x=>x.benchmark.bars.splice(-11,1),x=>x.dte++
 ]){
  const f=fixture(5);mutate(f);assert.throws(()=>w.evaluate(f));
 }
 assert.throws(()=>w.evaluate(fixture(2)));
});
test('panel auto-load, rendering, stale ticker rejection and logout',()=>{
 const state={scope:'owner',symbol:'TEST',feed:'SIP'};
 let options,root,calls=0,selected={...state,symbol:''};
 function element(){
  const children=[],ids=new Map();
  return {children,value:'5',append(...items){children.push(...items);},replaceChildren(){children.length=0;},
   setAttribute(){},querySelector(k){if(!ids.has(k))ids.set(k,element());return ids.get(k);},querySelectorAll(){return [this.querySelector('first'),this.querySelector('second')];}};
 }
 const ui={URLSearchParams,location:{search:''},document:{createElement:element,createElementNS:element,addEventListener(){}},setInterval(){}};
 ui.window=ui;
 vm.runInNewContext(fs.readFileSync(path.join(folder,'panel.js'),'utf8'),ui);
 const cal={...C,expectedCompleted:()=>['2026-12-11']};
 const sync=ui.DPForecastPanel.install({anchor:{before(node){root=node;}},calendar:cal,read:()=>selected,money:String,
 client:{create(o){options=o;return {observe(c){if(c?.symbol)calls++;},reset(){}};}}});
 assert.equal(calls,0);selected=state;sync();assert.equal(calls,1);sync();assert.equal(calls,1);
 const result=w.evaluate(fixture(5)),report={...options.current(),state:'passed',result};
 options.report(report);const body=root.querySelector('.pi-body'),cases=root.querySelector('.pi-cases');
 assert.equal(body.hidden,false);assert.equal(cases.children.length,3);
 const total=cases.children.reduce((n,row)=>n+Number(row.children[0].textContent.split(' ')[1].slice(0,-1)),0);
 assert.ok(Math.abs(total-100)<1e-8);
 const date=root.querySelector('input'),dateNote=root.querySelector('.pi-date-note');
 date.value='2026-12-15';date.onchange();assert.match(dateNote.textContent,/not calibrated/);assert.equal(options.current().expiry,result.expiry);
 date.value='2026-12-16';date.onchange();assert.equal(options.current().expiry,'2026-12-16');assert.equal(body.hidden,true);
 root.querySelector('[data-h="5"]').onclick();assert.equal(options.current().expiry,result.expiry);
 options.report(report);assert.equal(body.hidden,false);
 selected={...state,symbol:'OTHER'};const previousCalls=calls;sync();assert.equal(calls,previousCalls+1);options.report(report);assert.equal(body.hidden,true);
 selected=null;sync();assert.equal(root.hidden,true);assert.equal(cases.children.length,0);
});
