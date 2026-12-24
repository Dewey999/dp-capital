'use strict';
// Usage: node engine-contract.cjs /path/to/production /path/to/candidate
// No network or input files other than the named public JS runtime files.
const {Worker,isMainThread,workerData,parentPort}=require('node:worker_threads');
const assert=require('node:assert/strict'), path=require('node:path'), fs=require('node:fs'), vm=require('node:vm'),{createHash}=require('node:crypto'),{once}=require('node:events');
if(!isMainThread){
 const box={postMessage:msg=>parentPort.postMessage(msg)};
 box.self=box;vm.createContext(box);
 box.importScripts=(...urls)=>urls.forEach(url=>vm.runInContext(fs.readFileSync(path.join(workerData,url.split('?')[0]),'utf8'),box));
 box.importScripts('analysis-worker-refactor.js');parentPort.on('message',data=>box.onmessage({data}));
}else main().catch(e=>{console.error(e);process.exitCode=1});
async function main(){
 const [base,rc]=process.argv.slice(2).map(p=>path.resolve(p));
 const old=require(path.join(base,'v9-engine-refactor.js')),next=require(path.join(rc,'v9-engine-refactor.js')),cal=require(path.join(base,'assets/js/exchange-calendar.js'));
 const sha=(d,p)=>createHash('sha256').update(fs.readFileSync(path.join(d,p))).digest('hex');
 // Fingerprint the implementation and keep the same maths frozen.
 const engineFile='v9-engine-refactor.js';assert.equal(sha(base,engineFile),sha(rc,engineFile));
 const w0=new Worker(__filename,{workerData:base}),w1=new Worker(__filename,{workerData:rc});
 let id=0;const counts={messages:0,rejectedProtocol:0,fullParity:0,initialTransfers:0,subsequentReuse:0,descriptiveBacktests:0,fallback:0,strictSuffix:0,withheld:0,live:0,completedClose:0}, cases={};
 const post=async(w,m)=>{const pending=once(w,'message');w.postMessage(m);return (await pending)[0]};
 const rx=async(m)=>{const [a,b]=await Promise.all([post(w0,m),post(w1,m)]);assert.deepStrictEqual(b,a);counts.messages++;return b};
 const invalid=async(m)=>{assert.equal((await rx(m)).ok,false);counts.rejectedProtocol++};
 try{
 const t0=Date.parse('2026-12-14T15:30:00Z');
 const baseRows=(now,n=210)=>cal.expectedCompleted(now,n).map((date,i)=>{const p=100+.03*i+5*Math.sin(i/5)+1.5*Math.sin(i*1.7);return {date,open:p,high:p+1,low:p-1,close:p,volume:1e6}});
 const policy=old.structuralPolicy;
 await invalid(null);await invalid({id:++id,now:t0,input:{},policy});await invalid({id:++id,now:t0,input:{},policy,dataset:{bars:'invalid'}});
 const regular=baseRows(t0);
 const gaps=(i,m)=>regular.map((b,j)=>{let r={...b};if(j>=i)for(const k of ['open','close','high','low'])r[k]*=m;return r});
 const casesToRun=[
 ['normal',t0,regular],['long',t0,baseRows(t0,750)],['exact60',t0,baseRows(t0,60)],['short59',t0,baseRows(t0,59)],['empty',t0,[]],
 ['weakUnsupported',t0,regular,null,'Unverified daily'],['IEX',t0,regular,null,'Alpaca IEX daily'],
 ['missingQuote',t0,regular,'missing'],['oldQuote',t0,regular,'old'],['futureQuote',t0,regular,'future'],['wrongQuoteSymbol',t0,regular,'wrong'],['previousCloseMismatch',t0,regular,'previous'],
 ['beforeEarlyClose',Date.parse('2026-12-24T17:59:59Z'),null],['atEarlyClose',Date.parse('2026-12-24T18:00Z'),null],['earlyCloseWithStaleHistory',Date.parse('2026-12-24T18:00Z'),baseRows(Date.parse('2026-12-24T17:59:59Z'))],
 ['weekend',Date.parse('2026-12-19T15:30Z'),null],['missingLast',t0,regular.slice(0,-1)],['duplicateLast',t0,[...regular,regular.at(-1)]],
 ['missingMiddle',t0,regular.filter((_,i)=>i!==190)],['negativeVolume',t0,regular.map((b,i)=>i===170?{...b,volume:-1}:b)],['badOHLC',t0,regular.map((b,i)=>i===170?{...b,high:-1}:b)],
 ['longSplitSuffix',t0,gaps(65,2)],['shortSplitSuffix',t0,gaps(190,2)],['largeMove',t0,gaps(75,1.4)],['scopeRetagged',t0,regular.map(b=>({...b,symbol:'ALT',feed:'sip'}))],
 ];
 for(const [name,now,b0,quoteKind,history='Alpaca SIP daily'] of casesToRun){
  const rows=(b0||baseRows(now)).map(b=>Object.freeze({...b}));Object.freeze(rows);
  const px=rows.at(-1)?.close||101,ticker=name==='scopeRetagged'?'SWITCH':'SYN';
  const q={symbol:quoteKind==='wrong'?'OTHER':ticker,price:px,previousClose:quoteKind==='previous'?px*2:px,source:'Finnhub stock quote',asOf:new Date(now+(quoteKind==='old'?-600000:quoteKind==='future'?120000:0)).toISOString()};
  const observations=[];let sent=0;
  for(const [dte,bt,exp] of [[4,false],[4,true],[7,true],[7,false],[7,true,'2026-12-31'],[0,false]]){
   const input={ticker,historySource:history,quote:quoteKind==='missing'?null:q,inputs:{dte,...(exp?{expiration:exp}:{})},includeBacktest:bt};
   const x=old.technicalSnapshot({...input,bars:rows},now,policy),y=next.technicalSnapshot({...input,bars:rows},now,policy);assert.deepStrictEqual(y,x);
   const out=await rx({id:++id,now,input,policy,...(!sent?{dataset:{bars:rows}}:{})});assert.equal(out.ok,true);assert.equal(out.id,id);assert.deepStrictEqual(out.snapshot,x);
   counts.fullParity++;counts[sent?'subsequentReuse':'initialTransfers']++;sent++;
   if(x.technical.backtest)counts.descriptiveBacktests++;
   if(x.historyFallback)counts.fallback++;if(x.strikeRecovery)counts.strictSuffix++;
   if(!x.spot)counts.withheld++;if(x.strikeBasis==='live')counts.live++;if(x.strikeBasis==='completed-close')counts.completedClose++;
   observations.push({dte,bt,eval:x.canEvaluate,spot:x.spot,basis:x.strikeBasis,fallback:!!x.historyFallback,strictSuffix:!!x.strikeRecovery,backtest:!!x.technical.backtest});
  }
  cases[name]=observations;
 }
 await invalid({id:++id,now:NaN,input:{},policy});await invalid({id:++id,now:t0,input:{},policy,dataset:{bars:23}});
 for(const k of ['withheld','live','completedClose','strictSuffix','fallback','descriptiveBacktests'])assert.ok(counts[k]>0,k);
 console.log(JSON.stringify({scope:'All synthetic 2026 OHLC; Node synchronous public entry points and two separate real Node message-transport workers loading actual browser worker scripts through importScripts adaptation; not native Edge or Safari.',engineSHA256:sha(base,engineFile),baselineWorkerSHA256:sha(base,'analysis-worker-refactor.js'),candidateWorkerSHA256:sha(rc,'analysis-worker-refactor.js'),counts,cases},null,2));
 }finally{await Promise.all([w0.terminate(),w1.terminate()]);}
}
