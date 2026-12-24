'use strict';
// Reproduce from a full local checkout, after integrating phase 3. No network.
// node calendar-compute-bench.cjs REPO > result.json
const assert=require('node:assert/strict'),vm=require('node:vm'),cp=require('node:child_process'),fs=require('node:fs'),path=require('node:path'),{performance}=require('node:perf_hooks'),crypto=require('node:crypto');
const repo=path.resolve(process.argv[2]);const env={...process.env,GIT_NO_LAZY_FETCH:'1',GIT_CONFIG_COUNT:'1',GIT_CONFIG_KEY_0:'protocol.allow',GIT_CONFIG_VALUE_0:'never',GIT_TERMINAL_PROMPT:'0'};
const refs={production:'cfd94a894113f879f390e5ab47fd94e3e2fc0492',phase1:'ad7d0f20e9dc7f43bd538052fecde1b544ebfb7e',phase2:'98d73c400ac5da4ca5106488bef8cc2ece130dfa'};
const read=(ref,file)=>cp.execFileSync('git',['show',ref+':'+file],{cwd:repo,env,encoding:'utf8'});
const file='assets/js/exchange-calendar.js',engineFile='v9-engine-refactor.js',engine=fs.readFileSync(path.join(repo,engineFile),'utf8'),src=Object.fromEntries(Object.entries(refs).map(([label,ref])=>{assert.equal(read(ref,engineFile),engine);return [label,read(ref,file)];}));
src.phase3=fs.readFileSync(path.join(repo,file),'utf8');
assert.equal(src.phase3,src.phase2.replace('  if(isSession&&closeTime(day)<=now)days.push(day);',"  // Only today's New York session can still be incomplete. All earlier\n  // local dates precede now; avoid converting open/close on each prior day.\n  if(isSession&&(day!==today||closed))days.push(day);"));
const sha=s=>crypto.createHash('sha256').update(s).digest('hex');
let state=0x4f3257;
function rand(){state=(Math.imul(state,1664525)+1013904223)>>>0;return state/2**32}
function shuffle(v){const a=v.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(rand()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
function fresh(k,withEngine){const ctx=vm.createContext({});vm.runInContext(src[k],ctx);if(withEngine)vm.runInContext(engine,ctx);return {cal:ctx.dpExchange,engine:ctx.DPV9||null};}
const cal=fresh('production',false).cal;
const labels=Object.keys(src);
const tvals=['2026-06-08T15:30:00Z','2026-11-02T20:59:59.999Z','2026-12-14T15:30:00Z','2026-12-24T17:59:59.999Z','2026-12-24T18:00:00Z','2026-12-25T18:00:00Z'].map(Date.parse);
const all=[];
for(let block=0;block<24;block++){
 const now=tvals[block%tvals.length],rows=Object.freeze(Array.from(cal.expectedCompleted(now,750),(date,i)=>{const p=100+.03*i+5*Math.sin(i/5)+1.5*Math.sin(i*1.7);return Object.freeze({date,open:p,high:p+1,low:p-1,close:p,volume:1e6})}));
 const quote={symbol:'SYN',price:rows.at(-1).close,previousClose:rows.at(-1).close,source:'Finnhub stock quote',asOf:new Date(now).toISOString()};
 const input={ticker:'SYN',bars:rows,historySource:'Alpaca SIP daily',quote,inputs:{dte:7},includeBacktest:false};
 const expectedCal=JSON.stringify(rows.map(b=>b.date));let expectedEngine;
 const blockRows={block,now,order:shuffle(labels),measures:{}};
 for(const label of blockRows.order){
  const freshCalendar=fresh(label,false).cal,begin=performance.now();freshCalendar.expectedCompleted(now,1);const c0=freshCalendar.expectedCompleted(now,750);const coldCalendar=performance.now()-begin;
  assert.equal(JSON.stringify(c0),expectedCal);
  const warmStart=performance.now();const c1=freshCalendar.expectedCompleted(now,750);const warmCalendar=performance.now()-warmStart;assert.equal(JSON.stringify(c1),expectedCal);
  const freshEngine=fresh(label,true).engine,engStart=performance.now(),snapshot=freshEngine.technicalSnapshot(input,now),coldSnapshot=performance.now()-engStart;
  const encoded=JSON.stringify(snapshot);if(expectedEngine!==undefined)assert.equal(encoded,expectedEngine);else expectedEngine=encoded;
  blockRows.measures[label]={coldCalendar,warmCalendar,coldSnapshot};
 }
 all.push(blockRows);
}
const q=(v,p)=>v.slice().sort((a,b)=>a-b)[Math.max(0,Math.ceil(v.length*p)-1)];
const median=v=>{const s=v.slice().sort((a,b)=>a-b),k=s.length>>1;return s.length%2?s[k]:(s[k-1]+s[k])/2;};
const metrics=['coldCalendar','warmCalendar','coldSnapshot'];const summary={};
for(const metric of metrics)summary[metric]=Object.fromEntries(labels.map(label=>{
 const values=all.map(b=>b.measures[label][metric]);
 const ds=all.map(b=>b.measures[label][metric]-b.measures.phase2[metric]);
 const boot=Array.from({length:5000},()=>median(Array.from({length:ds.length},()=>ds[Math.floor(rand()*ds.length)])));
 return [label,{n:values.length,median:median(values),p95:q(values,.95),p99:null,pairedMedianDifferenceVsPhase2:median(ds),paired95IntervalVsPhase2:[q(boot,.025),q(boot,.975)]}];
}));
console.log(JSON.stringify({scope:'Fresh Node VM JS contexts, fixed clock, synthetic 750 completed daily bars, identical engine bytes. Cold calendar measures expectedCompleted(now,1) followed by expectedCompleted(now,750); coldSnapshot is first direct technicalSnapshot against that synthetic 750-bar input, no backtest. Context creation/source parse outside timed interval. Not provider/browser/network/worker startup latency. Four arms matched in 24 interleaved blocks randomized by fixed seed. Empirical nearest-rank p95, p99 withheld n<100; paired block bootstrap intervals descriptive.',sourceSHA256:Object.fromEntries(Object.entries(src).map(([k,s])=>[k,sha(s)])),engineSHA256:sha(engine),summary,all},null,2));
