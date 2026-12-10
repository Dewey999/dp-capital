'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'../..'),engine=require('../../v9-engine-refactor');
test('worker matches the pinned engine and reuses historical dataset',()=>{
 const outputs=[],env={TextEncoder,TextDecoder,console};
 env.self=env;env.postMessage=m=>outputs.push(structuredClone(m));vm.createContext(env);
 env.importScripts=(...urls)=>{for(const url of urls)vm.runInContext(fs.readFileSync(path.join(root,url.split('?')[0]),'utf8'),env);};
 vm.runInContext(fs.readFileSync(path.join(root,'analysis-worker-refactor.js'),'utf8'),env);
 const now=Date.parse('2026-12-07T17:00:00Z'),all=[];
 for(let t=now-1100*86400000;t<now-86400000;t+=86400000){const d=new Date(t);if([0,6].includes(d.getUTCDay()))continue;const c=100+Math.sin(all.length/5)*6+Math.sin(all.length*1.9)*2;all.push({date:d.toISOString().slice(0,10),open:c,high:c+1,low:c-1,close:c,volume:1e6});}
 const bars=all.slice(-750),ind=engine.indicators(bars,now),quote={source:'Finnhub stock quote',price:ind.price,previousClose:ind.price,asOf:new Date(now).toISOString()};
 const initial={ticker:'TEST',historySource:'Alpaca SIP daily',quote,inputs:{dte:14}};
 const policy={schema:1,id:engine.levelPolicy,params:engine.levelParameters};
 for(let i=1;i<=25;i++){
  const n=now+(i-1)*1000,input=i===1?initial:{...initial,quote:i===24?null:{...quote,price:ind.price+(i%7-3)*.12,asOf:new Date(n).toISOString()},inputs:{dte:[null,4,7,14,30][i%5]}};
  const expected=engine.technicalSnapshot({...input,bars,ind},n);
  env.onmessage({data:structuredClone({id:i,now:n,input,policy,...(i===1?{dataset:{bars,ind}}:{})})});
  const result=outputs.pop();assert.ok(result.ok);assert.equal(result.id,i);assert.deepEqual(result.snapshot,expected);
  if(i===1){assert.ok(expected.technical.rankedLevels.support.length);assert.ok(expected.technical.backtest.horizons[5].windows>0);}
 }
 env.onmessage({data:{id:26,now,input:initial,policy:{schema:1,id:'invalid',params:{}}}});
 assert.equal(outputs.pop().ok,false);
});
