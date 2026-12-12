'use strict';
// Offline feed corroboration only. Keep production history contract unchanged.
const assert=require('node:assert/strict');
const crypto=require('node:crypto');
const LIMIT=.02; // fixed log-price and return agreement tolerance; diagnostic, not tuned
const fields=['open','high','low','close'];
const valid=b=>b&&fields.every(k=>Number.isFinite(b[k])&&b[k]>0)&&b.low<=Math.min(b.open,b.close)&&b.high>=Math.max(b.open,b.close);
const near=(a,b)=>Math.abs(Math.log(a/b))<=LIMIT;
const shock=(a,b)=>['open','close'].some(k=>Math.abs(Math.log(b[k]/a.close))>=Math.log(1.2)-1e-12);
function corroborates(a,b,x,y){
 if(![a,b,x,y].every(valid)||a.date!==x.date||b.date!==y.date)return false;
 return fields.every(k=>near(a[k],x[k])&&near(b[k],y[k]))&&
  ['open','close'].every(k=>near(b[k]/a.close,y[k]/x.close));
}
function load(raw,reference){
 const digest=crypto.createHash('sha256').update(raw).digest('hex');
 assert(reference.schema===1&&reference.source==='Alpaca'&&reference.feed==='sip'&&reference.adjustment==='split');
 assert(reference.primarySHA256===digest,'Reference does not match original panel');
 assert(['available','feed_access_denied'].includes(reference.status));
 return reference;
}
function index(bars,referenceBars){
 const refs=new Map();
 for(const b of referenceBars){assert(!refs.has(b.date));refs.set(b.date,b);}
 const events=new Map();
 for(let i=1;i<bars.length;i++){
  const a=bars[i-1],b=bars[i];
  if(!shock(a,b))continue;
  const verified=corroborates(a,b,refs.get(a.date),refs.get(b.date));
  events.set(b.date,{index:i,verified,previousClose:a.close,open:b.open,close:b.close});
 }
 return events;
}
function history(E,bars,now,ticker,events){
 const last=bars.at(-1);
 const proof={symbol:ticker,feed:'IEX',adjustmentBasis:'split',verified:true,
  basisId:'offline-iex-sip-split-v1',lastSession:last.date,lastClose:last.close,corroboration:{}};
 let cut=0;
 for(let i=1;i<bars.length;i++){
  if(!shock(bars[i-1],bars[i]))continue;
  const e=events.get(bars[i].date);
  if(e?.verified&&e.previousClose===bars[i-1].close&&e.open===bars[i].open&&e.close===bars[i].close)
   proof.corroboration[bars[i].date]={previousClose:e.previousClose,open:e.open,close:e.close};
  else cut=i+1; // exclude questionable bar itself; never bridge the gap
 }
 const past=bars.slice(cut);
 if(past.length<200)return {problem:'Unverified discontinuity; insufficient clean suffix'};
 const problem=E.historyProblem(past,now,ticker,'IEX',proof);
 return {past,problem,trimmed:cut>0};
}
module.exports={load,index,history,corroborates,shock};
if(require.main===module){
 const a={date:'2025-01-02',open:100,high:102,low:99,close:100};
 const b={date:'2025-01-03',open:125,high:132,low:124,close:130};
 assert(shock(a,b));assert(corroborates(a,b,a,b));
 assert(!corroborates(a,b,a,{...b,open:250,high:264,low:248,close:260}));
 assert(!corroborates(a,b,a,undefined));
 assert(!corroborates(a,b,a,{...b,date:'2025-01-06'}));
 assert(index([a,b],[a,b]).get(b.date).verified);
 assert(!index([a,b],[a]).get(b.date).verified);
 const stub={historyProblem:()=>null};
 const prefix=Array.from({length:200},(_,i)=>({...a,date:String(i)}));
 const suffix=Array.from({length:200},(_,i)=>({...b,date:'suffix'+i}));
 const data=[...prefix,b,...suffix];
 assert.equal(history(stub,data,0,'TEST',index(data,[])).past.length,200);
 assert(history(stub,[...prefix,b],0,'TEST',index([...prefix,b],[])).problem);
 assert.equal(history(stub,data,0,'TEST',index(data,[prefix.at(-1),b])).past.length,401);
 const raw=Buffer.from('[]'),ref={schema:1,source:'Alpaca',feed:'sip',adjustment:'split',status:'available',primarySHA256:crypto.createHash('sha256').update(raw).digest('hex')};
 assert.equal(load(raw,ref),ref);assert.throws(()=>load(Buffer.from('[1]'),ref));
 console.log('Corroboration, mismatch, clean-suffix and hash checks passed');
}
