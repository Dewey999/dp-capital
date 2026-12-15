'use strict';
// Prospective observations only: real server clock in CLI; no training, tuning or scoring.
const C=require('../assets/js/exchange-calendar.js');
const E=require('../v9-engine-refactor.js');
const V=require('./observational.cjs');
const {load}=require('./collector.cjs');
const universe=require('./universe.json');
const {gzipSync}=require('node:zlib');
const {createHash}=require('node:crypto');
const fail=code=>Object.assign(Error(code),{code});
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
function windowAt(now){
 const s=C.state(now),h=C.hours(s.day);
 if(!h||s.market!=='premarket'||now<h.open-30*60000)return null;
 return {day:s.day,deadline:h.open};
}
async function captureBatch({credentials,symbols=universe,clock=Date.now,loader=load,concurrency=4}={}){
 if(!credentials?.id||!credentials?.secret)throw fail('missing-research-credentials');
 if(!symbols.length||new Set(symbols).size!==symbols.length||!Number.isInteger(concurrency)||concurrency<1||concurrency>4)throw fail('invalid-configuration');
 const start=clock(),w=windowAt(start);
 if(!w)throw fail('outside-capture-window');
 const dates=C.expectedCompleted(start,750);
 if(!dates)throw fail('calendar-unavailable');
 const results=new Array(symbols.length);let cursor=0;
 const allowed=t=>t>=start&&t<w.deadline&&windowAt(t)?.day===w.day;
 async function worker(){
  while(cursor<symbols.length){
   const i=cursor++,ticker=symbols[i];let bars;
   if(!allowed(clock())){results[i]={ticker,status:'deadline-missed'};continue;}
   try{
    bars=await loader(ticker,dates,credentials);
    const now=clock();
    if(!allowed(now)){results[i]={ticker,status:'deadline-missed'};continue;}
    const problem=E.historyProblem(bars,now,ticker,'SIP',null);
    if(problem){results[i]={ticker,status:'engine-rejected',reason:problem,history:bars};continue;}
    const snapshot=V.capture({ticker,bars,historySource:'Alpaca SIP daily',provenance:null},now);
    if(!allowed(clock())){results[i]={ticker,status:'deadline-missed'};continue;}
    if(!Number.isFinite(snapshot.record.referencePrice)||snapshot.record.referencePrice<=0){results[i]={ticker,status:'snapshot-unavailable',history:bars};continue;}
    results[i]={ticker,status:'captured',scoringStatus:'basis-unverified',snapshot,history:bars};
   }catch(e){results[i]={ticker,status:'failed',reason:e.code||'unexpected-failure'};}
  }
 }
 await Promise.all(Array.from({length:Math.min(concurrency,symbols.length)},worker));
 const finished=clock();
 if(!allowed(finished))throw fail('batch-deadline-missed');
 const record={schema:1,mode:'prospective-unscored',engineCommit:V.ENGINE,issueSession:w.day,startedAt:new Date(start).toISOString(),finishedAt:new Date(finished).toISOString(),expectedLast:dates.at(-1),results};
 return {record,sha256:hash(record)};
}
async function storeOnce(bucket,batch,fetcher=fetch){
 if(!/^[a-z0-9][a-z0-9._-]{1,220}[a-z0-9]$/.test(bucket||''))throw fail('invalid-archive-bucket');
 const {record}=batch;
 if(batch.sha256!==hash(record)||record.mode!=='prospective-unscored'||!windowAt(Date.parse(record.finishedAt))||windowAt(Date.parse(record.finishedAt)).day!==record.issueSession)throw fail('invalid-archive');
 const tokenResponse=await fetcher('http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token',{headers:{'Metadata-Flavor':'Google'},signal:AbortSignal.timeout(10000)});
 if(!tokenResponse.ok)throw fail('identity-unavailable');
 const {access_token:token}=await tokenResponse.json();
 if(!token)throw fail('identity-unavailable');
 const name='observations/v1/'+record.engineCommit+'/'+record.issueSession+'.json.gz';
 const url=new URL('https://storage.googleapis.com/upload/storage/v1/b/'+encodeURIComponent(bucket)+'/o');
 url.search=new URLSearchParams({uploadType:'media',name,ifGenerationMatch:'0'});
 // Never upload from outside the actual session's capture window.
 if(windowAt(Date.now())?.day!==record.issueSession)throw fail('archive-deadline-missed');
 const r=await fetcher(url.toString(),{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/gzip'},body:gzipSync(JSON.stringify(batch)),signal:AbortSignal.timeout(30000)});
 if(r.status===412)throw fail('archive-already-exists');
 if(!r.ok)throw fail('archive-HTTP-'+r.status);
 return name;
}
if(require.main===module){
 const now=Date.now(),s=C.state(now);
 if(C.session(s.day)===false){console.log('Skipped: exchange closed');}
 else if(process.argv.length!==2){console.error('No command-line overrides allowed');process.exitCode=2;}
 else captureBatch({credentials:{id:process.env.ALPACA_RESEARCH_ID,secret:process.env.ALPACA_RESEARCH_SECRET}})
 .then(async batch=>{
  const name=await storeOnce(process.env.OBSERVATION_BUCKET,batch);
  const counts={};for(const x of batch.record.results)counts[x.status]=(counts[x.status]||0)+1;
  console.log(JSON.stringify({name,session:batch.record.issueSession,counts,scoring:'disabled pending independent basis verification'}));
 }).catch(e=>{console.error(e.code||'capture-failure');process.exitCode=1;});
}
module.exports={captureBatch,windowAt,storeOnce};
