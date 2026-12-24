'use strict';
// Local public JS sources only. No market data, provider calls, login, or holdout.
// Usage: node phase4-compute-study.cjs /path/to/repo vm|worker BLOCKS SEED
const assert=require('node:assert/strict'),vm=require('node:vm'),cp=require('node:child_process'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),os=require('node:os');
const {Worker,isMainThread,workerData,parentPort}=require('node:worker_threads'),{performance,PerformanceObserver}=require('node:perf_hooks');
const epoch=()=>performance.timeOrigin+performance.now();
const sha=s=>crypto.createHash('sha256').update(s).digest('hex');
const settle=()=>new Promise(r=>setImmediate(()=>setImmediate(r)));
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
function gcProbe(){
 const events=[];
 const take=(list)=>events.push(...list.map(e=>({at:performance.timeOrigin+e.startTime,ms:e.duration,kind:e.detail?.kind??null,flags:e.detail?.flags??null})));
 const obs=new PerformanceObserver(list=>take(list.getEntries()));obs.observe({entryTypes:['gc']});
 return {events,async flush(){await settle();take(obs.takeRecords());},stop(){obs.disconnect();}};
}
function mem(){const {heapUsed,heapTotal,external,arrayBuffers}=process.memoryUsage();return {heapUsed,heapTotal,external,arrayBuffers};}
function cpu(){return process.threadCpuUsage();}
function cpuMs(before){const c=process.threadCpuUsage(before);return (c.user+c.system)/1000;}
function overlaps(items,a,b){return items.filter(e=>e.at<b&&e.at+e.ms>a);}
function gcMs(items,a,b){return items.reduce((sum,e)=>sum+Math.max(0,Math.min(b,e.at+e.ms)-Math.max(a,e.at)),0);}
function readContext(s,loadEngine=true){
 const box={};
 vm.createContext(box);
 vm.runInContext(s.cal,box,{filename:'exchange-calendar.js'});
 if(loadEngine)vm.runInContext(s.engine,box,{filename:'v9-engine-refactor.js'});
 return box;
}
function statsFor(t,events){
 const gc=overlaps(events,t.start,t.end);
 return {...t,gc,gcOverlapMs:gcMs(gc,t.start,t.end),wallMinusThreadCpuMs:t.end-t.start-t.threadCpuMs};
}
if(!isMainThread){
 const probe=gcProbe();
 const loadingStarted=epoch(),loadedBefore=mem(),box={};let current;
 box.self=box;
 vm.createContext(box);
 box.importScripts=(...urls)=>urls.forEach(url=>{const f=url.split('?')[0],s=f==='assets/js/exchange-calendar.js'?workerData.cal:f==='v9-engine-refactor.js'?workerData.engine:null;if(s===null)throw Error('Unexpected worker import: '+f);vm.runInContext(s,box,{filename:f});});
 box.postMessage=(message)=>{current.postStart=epoch();current.threadCpuMs=cpuMs(current.threadStart);parentPort.postMessage({type:'result',message});current.postEnd=epoch();};
 vm.runInContext(workerData.worker,box,{filename:'analysis-worker-refactor.js'});
 const loadingFinished=epoch(),loadedAfter=mem();
 parentPort.postMessage({type:'ready',loadingStarted,loadingFinished,loadedBefore,loadedAfter});
 parentPort.on('message',async(data)=>{
  if(current)throw Error('Overlapping benchmark jobs');
  const before=mem(),threadStart=cpu(),start=epoch();
  current={threadStart};
  box.onmessage({data});
  const done=epoch(),threadCpuMs=current.threadCpuMs??cpuMs(threadStart),after=mem();
  const t={start,end:current.postStart??done,postEnd:current.postEnd??done,handlerEnd:done,threadCpuMs,before,after};
  await probe.flush();
  const meta=statsFor(t,probe.events);meta.handlerGc=overlaps(probe.events,start,done);
  current=null;
  parentPort.postMessage({type:'meta',id:data.id,meta});
 });
}else main().catch(e=>{console.error(e.stack||e);process.exitCode=1;});
async function main(){
 const repo=path.resolve(process.argv[2]),mode=process.argv[3],blocks=Number(process.argv[4]||60),seed=Number(process.argv[5]||0x4f3257)>>>0;
 assert.ok(['vm','worker'].includes(mode));assert.ok(Number.isSafeInteger(blocks)&&blocks>=1&&blocks<=200);
 const env={...process.env,GIT_NO_LAZY_FETCH:'1',GIT_CONFIG_COUNT:'1',GIT_CONFIG_KEY_0:'protocol.allow',GIT_CONFIG_VALUE_0:'never',GIT_TERMINAL_PROMPT:'0'};
 const refs={production:'cfd94a894113f879f390e5ab47fd94e3e2fc0492',phase1:'ad7d0f20e9dc7f43bd538052fecde1b544ebfb7e',phase2:'98d73c400ac5da4ca5106488bef8cc2ece130dfa',phase3:'9e1e30430e9832a326c74c6ed5cbf5dec9fa9325'};
 const paths={cal:'assets/js/exchange-calendar.js',engine:'v9-engine-refactor.js',worker:'analysis-worker-refactor.js'};
 const read=(ref,f)=>cp.execFileSync('git',['show',ref+':'+f],{cwd:repo,env,encoding:'utf8'});
 const arms=Object.fromEntries(Object.entries(refs).map(([label,ref])=>[label,Object.fromEntries(Object.entries(paths).map(([k,f])=>[k,read(ref,f)]))]));
 arms.phase3aa=arms.phase3;
 if(!process.argv.includes('--baseline-only'))arms.phase4=Object.fromEntries(Object.entries(paths).map(([k,f])=>[k,fs.readFileSync(path.join(repo,f),'utf8')]));
 for(const a of Object.values(arms))assert.equal(a.engine,arms.production.engine,'Frozen engine bytes must remain unchanged');
 const hashes=Object.fromEntries(Object.entries(arms).map(([label,s])=>[label,Object.fromEntries(Object.entries(s).map(([k,v])=>[k,sha(v)]))]));
 assert.deepStrictEqual(hashes.phase3aa,hashes.phase3);
 const labels=Object.keys(arms),ref=readContext(arms.production),cal=ref.dpExchange,engine=ref.DPV9;
 const times=['2026-06-08T15:30:00Z','2026-11-02T20:59:59.999Z','2026-12-14T15:30:00Z','2026-12-24T17:59:59.999Z','2026-12-24T18:00:00Z','2026-12-25T18:00:00Z'].map(Date.parse);
 let random=seed;
 function rand(){random=(Math.imul(1664525,random)+1013904223)>>>0;return random/2**32}
 function shuffle(v){const a=v.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(rand()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
 const fixture=times.map((now,i)=>{
  const bars=Object.freeze(Array.from(cal.expectedCompleted(now,750),(date,k)=>{const p=100+.03*k+5*Math.sin(k/5)+1.5*Math.sin(k*1.7);return Object.freeze({date,open:p,high:p+1,low:p-1,close:p,volume:1e6})}));
  const ticker='SYN',quote={symbol:ticker,price:bars.at(-1).close,previousClose:bars.at(-1).close,source:'Finnhub stock quote',asOf:new Date(now).toISOString()};
  const input={ticker,bars,historySource:'Alpaca SIP daily',quote,inputs:{dte:7},includeBacktest:false};
  const warm={...input,inputs:{dte:4}};
  return {now,input,warm,expected:JSON.stringify(engine.technicalSnapshot(input,now)),expectedWarm:JSON.stringify(engine.technicalSnapshot(warm,now))};
 });
 const probe=gcProbe(),raw=[];
 async function runVm(a,f){
  const loadBegin=epoch(),ctx=readContext(a),loadEnd=epoch(),e=ctx.DPV9;
  const result={loadingMs:loadEnd-loadBegin};
  for(const [kind,job,target] of [['cold',f.input,f.expected],['warm',f.warm,f.expectedWarm]]){
   const before=mem(),threadStart=cpu(),start=epoch();
   const snap=e.technicalSnapshot(job,f.now);
   const end=epoch(),threadCpuMs=cpuMs(threadStart),after=mem();assert.equal(JSON.stringify(snap),target);
   await probe.flush();
   result[kind]=statsFor({start,end,threadCpuMs,before,after},probe.events);
   result[kind].wallMs=end-start;
  }
  return result;
 }
 async function runWorker(a,f){
  const created=epoch(),worker=new Worker(__filename,{workerData:a}),ready={};let waitJob=null,result={};
  try{
   let rejectWorker;
   const failed=new Promise((_,reject)=>rejectWorker=reject);
   // The rejection is observed in Promise.race below; no detached rejection.
   worker.on('error',rejectWorker);worker.on('exit',code=>{if(code!==0&&waitJob)rejectWorker(Error('Worker exited '+code));});
   worker.on('message',m=>{
    if(m.type==='ready'){Object.assign(ready,m,{received:epoch()});return;}
    if(!waitJob)return;
    if(m.type==='result'){waitJob.received=epoch();waitJob.message=m.message;}
    else if(m.type==='meta'&&m.id===waitJob.id){waitJob.resolve(m.meta);}
   });
   const {bars,...input}=f.input,{bars:ignored,...warm}=f.warm;
   for(const [kind,job,expected,id] of [['cold',{id:1,now:f.now,input,policy:engine.structuralPolicy,dataset:{bars}},f.expected,1],['warm',{id:2,now:f.now,input:warm,policy:engine.structuralPolicy},f.expectedWarm,2]]){
    const posted=epoch(),before=mem(),threadStart=cpu();
    const received=new Promise(resolve=>waitJob={id,resolve});
    worker.postMessage(job);const postedDone=epoch(),mainPostThreadCpuMs=cpuMs(threadStart);
    let timer;
    const timeout=new Promise((_,reject)=>timer=setTimeout(()=>reject(Error('Worker response timeout')),30000));
    let meta;
    try{meta=await Promise.race([received,failed,timeout]);}finally{clearTimeout(timer);}
    const {message,received:receivedAt}=waitJob;waitJob=null;
    assert.equal(message.ok,true);assert.equal(message.id,id);assert.equal(JSON.stringify(message.snapshot),expected);
    await probe.flush();
    const mainGc=overlaps(probe.events,posted,receivedAt);
    result[kind]={...meta,wallMs:meta.end-meta.start,posted,postedDone,receivedAt,roundTripMs:receivedAt-posted,
      mainPostThreadCpuMs,mainHeapBefore:before,mainHeapAfter:mem(),mainGc,mainGcOverlapMs:gcMs(mainGc,posted,receivedAt)};
   }
   result.workerBoot={created,...ready,loadingMs:ready.loadingFinished-ready.loadingStarted,creationToLoadedMs:ready.loadingFinished-created};
   assert.ok(Number.isFinite(result.workerBoot.loadingMs));
   return result;
  }finally{waitJob=null;await worker.terminate();}
 }
 const phase4Head=cp.execFileSync('git',['rev-parse','HEAD'],{cwd:repo,env,encoding:'utf8'}).trim();
 const reports=[];let schedule=[];
 for(let b=0;b<blocks;b++){
  if(b%labels.length===0){const l=shuffle(labels),rotations=Array.from({length:l.length},(_,i)=>l.slice(i).concat(l.slice(0,i)));schedule=shuffle(rotations);}
  const order=schedule[b%labels.length],f=fixture[b%fixture.length],measures={};
  for(const label of order)measures[label]=await (mode==='vm'?runVm:runWorker)(arms[label],f);
  reports.push({block:b,now:f.now,order,measures});
 }
 await probe.flush();probe.stop();
 const keys=['cold.wallMs','warm.wallMs'];
 if(mode==='worker')keys.push('cold.roundTripMs','warm.roundTripMs','workerBoot.creationToLoadedMs','workerBoot.loadingMs');
 const get=(x,key)=>key.split('.').reduce((v,p)=>v[p],x);
 const q=(v,p)=>v.slice().sort((a,b)=>a-b)[Math.max(0,Math.ceil(v.length*p)-1)];
 const median=v=>{const s=v.slice().sort((a,b)=>a-b),k=s.length>>1;return s.length%2?s[k]:(s[k-1]+s[k])/2;};
 const sum=v=>v.reduce((a,b)=>a+b,0);
 const bootstrap=d=>{const v=Array.from({length:3000},()=>median(Array.from({length:d.length},()=>d[Math.floor(rand()*d.length)])));return [q(v,.025),q(v,.975)]};
 const summary=Object.fromEntries(keys.map(metric=>[metric,Object.fromEntries(labels.map(label=>{
   const vals=reports.map(b=>get(b.measures[label],metric)),ds=reports.map(b=>get(b.measures[label],metric)-get(b.measures.phase2,metric)),aa=reports.map(b=>get(b.measures[label],metric)-get(b.measures.phase3,metric));
   return [label,{n:vals.length,median:median(vals),p95:vals.length>=20?q(vals,.95):null,p99:vals.length>=100?q(vals,.99):null,max:Math.max(...vals),pairedMedianDifferenceVsP2:median(ds),paired95IntervalVsP2:bootstrap(ds),pairedMedianDifferenceVsP3:median(aa),paired95IntervalVsP3:bootstrap(aa)}];
 }))]));
 const diagnostic=Object.fromEntries(labels.map(label=>{
   const samples=reports.map(b=>b.measures[label].cold),sort=samples.slice().sort((a,b)=>b.wallMs-a.wallMs),n=Math.max(1,Math.ceil(samples.length*.05)),tail=sort.slice(0,n);
   return [label,{n:samples.length,anyOverlappingGc:samples.filter(x=>x.gc.length).length,totalOverlapGcMs:sum(samples.map(x=>x.gcOverlapMs)),
    medianThreadCpuMs:median(samples.map(x=>x.threadCpuMs)),medianWallMinusThreadCpuMs:median(samples.map(x=>x.wallMinusThreadCpuMs)),
    heapBeforeMedianBytes:median(samples.map(x=>x.before.heapUsed)),heapAfterMedianBytes:median(samples.map(x=>x.after.heapUsed)),
    tailCount:n,tailWithGc:tail.filter(x=>x.gc.length).length,tail:tail.map(({wallMs,threadCpuMs,gcOverlapMs,wallMinusThreadCpuMs})=>({wallMs,threadCpuMs,gcOverlapMs,wallMinusThreadCpuMs}))}];
 }));
 console.log(JSON.stringify({protocol:'Phase4 matched calendar/analytical compute diagnostics. Actual pinned public engine and browser worker script with Node VM/importScripts adapter. Fresh VM context or fresh Node worker isolate per arm/block, source context/parse outside first analytical snapshot timer, no explicit GC. Worker cold includes actual worker handler dataset freeze, exact compute and separate message round trip. Warm reuses same history and changes DTE. Staged GC observations only: overlap does not by itself establish causal effect, no recorded GC does not prove host contention. Thread CPU includes JS thread user/system; wall-minus-thread-CPU is descriptive, not a proof of scheduler or GC cause. Node is not native Chromium/Safari/Edge. No network/provider/account/holdout access. Within-block label order balanced by shuffled rotations. Six clock cases fixed (750 synthetic history bars), full JSON equality with reference for both DTE. No exclusions. n<100 p99 withheld. Paired block bootstrap intervals descriptive.',mode,blocks,seed,phase4Head,node:process.version,v8:process.versions.v8,platform:process.platform,cpuCount:os.availableParallelism(),hashes,summary,diagnostic,reports},null,2));
}
