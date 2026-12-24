'use strict';
// Compare native production output with a single reused candidate worker.
// Include new datasets, reuse without transfer, session boundaries and gaps.
const fs=require('fs'),path=require('path'),assert=require('node:assert/strict'),vm=require('vm');
const old=path.resolve(process.argv[2]),root=path.resolve(__dirname,'..');
const engine=require(path.join(old,'v9-engine-refactor.js'));
const cal=require(path.join(old,'assets/js/exchange-calendar.js'));
const x={console}; x.self=x;vm.createContext(x);
let result,id=0,validated=0,backtests=0;
x.postMessage=m=>{result=structuredClone(m)};
x.importScripts=(...urls)=>urls.forEach(u=>vm.runInContext(fs.readFileSync(path.join(root,u.split('?')[0]),'utf8'),x));
x.importScripts('analysis-worker-refactor.js');
for(const iso of ['2026-03-09T13:30Z','2026-12-14T15:00Z','2026-12-24T17:59:59Z','2026-12-24T18:00Z']){
 const now=Date.parse(iso);
 for(let i=0;i<5;i++){
  const ticker=['AAA','BBB','AAA','CCC','DDD'][i];
  const bars=Object.freeze(cal.expectedCompleted(now,i===4?35:210).map((date,k)=>{
   const p=(100+.03*k+5*Math.sin(k/5)+1.5*Math.sin(k*1.7)+3*i)*(i===3&&k<190?2:1);
   return Object.freeze({date,open:p,high:p+1,low:p-1,close:p,volume:1e6});
  }));
  for(const dte of [1,5,7,14,28,90]){
   const input={ticker,historySource:ticker+' · Alpaca SIP daily',inputs:{dte},includeBacktest:dte===7,
    quote:i===2?null:{symbol:ticker,price:bars.at(-1).close,previousClose:bars.at(-1).close,source:'Finnhub stock quote',asOf:iso}};
   const expected=engine.technicalSnapshot({...input,bars},now);
   x.onmessage({data:structuredClone({id:++id,now,input,policy:engine.structuralPolicy,dataset:dte===1?{bars}:null})});
   assert.equal(result.id,id);assert.equal(result.ok,true);assert.deepStrictEqual(result.snapshot,expected);
   if(expected.canEvaluate)validated++;
   if(expected.technical.backtest)backtests++;
  }
 }
}
assert.ok(validated>0&&backtests>0);
console.log(id,'exact snapshots,',validated,'evaluable,',backtests,'with descriptive backtests');
