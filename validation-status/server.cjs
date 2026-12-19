'use strict';
const {createHash}=require('node:crypto');
const {gunzipSync}=require('node:zlib');
const ENGINE='a1bff77417fc6c7ad23a7ab7c5f2a877cd402891';
const PREFIX='observations/v1/'+ENGINE+'/';
const REPORT_PREFIX='reports/v1/'+ENGINE+'/v1-2026-pilot/';
const NUMERIC_FIELDS=['opportunities','unavailable','pending','unverified','sealed','evaluated','contact','gapThrough','held','reaction','reactionKnown','otm','atm','touched','distanceSum'];
const statuses=new Set(['captured','engine-rejected','failed','snapshot-unavailable','deadline-missed']);
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const validDay=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x+'T00:00:00Z'))&&new Date(x+'T00:00:00Z').toISOString().slice(0,10)===x;
function sessionNames(names){
 return [...new Set(names.filter(n=>typeof n==='string'&&n.startsWith(PREFIX)&&n.endsWith('.json.gz')).map(n=>n.slice(PREFIX.length,-8)).filter(validDay))].sort();
}
function summarizeBatch(bytes,day){
 const x=JSON.parse(gunzipSync(bytes,{maxOutputLength:64*1024*1024}).toString('utf8')),r=x.record;
 if(!r||digest(r)!==x.sha256||r.schema!==1||r.engineCommit!==ENGINE||r.issueSession!==day||r.mode!=='prospective-unscored'||!Array.isArray(r.results)||r.results.length!==127)throw Error('invalid archive');
 const counts={captured:0,'engine-rejected':0,failed:0,'snapshot-unavailable':0,'deadline-missed':0},seen=new Set();
 const unavailable=[];
 for(const v of r.results){
  if(!v||typeof v.ticker!=='string'||!/^[A-Z0-9][A-Z0-9.-]{0,14}$/.test(v.ticker)||seen.has(v.ticker)||!statuses.has(v.status))throw Error('invalid record');
  seen.add(v.ticker);counts[v.status]++;
  if(v.status==='captured'){
   const a=v.snapshot;
   if(!a?.record||a.sha256!==digest(a.record)||a.record.ticker!==v.ticker||a.record.engineCommit!==ENGINE||a.record.issueSession!==day||v.scoringStatus!=='basis-unverified'||!Array.isArray(v.history)||digest(v.history)!==a.record.historyHash)throw Error('invalid snapshot');
  }else unavailable.push({ticker:v.ticker,status:v.status});
 }
 return {session:day,counts,unavailable};
}
function summarizeReport(bytes,now){
 const x=JSON.parse(Buffer.from(bytes).toString('utf8')),r=x.record;
 if(!r||digest(r)!==x.sha256||r.schema!==1||r.engineCommit!==ENGINE||r.protocol!=='v1-2026-pilot'||r.cutoff!=='2026-12-31'||!Number.isFinite(Date.parse(r.asOf))||Date.parse(r.asOf)>now||!Number.isSafeInteger(r.sessions)||r.sessions<0||r.sessions>366||!Number.isSafeInteger(r.evaluatedSessions)||r.evaluatedSessions<0||r.evaluatedSessions>r.sessions||!Number.isSafeInteger(r.captured)||!Number.isSafeInteger(r.missing)||r.captured<0||r.missing<0||r.captured+r.missing!==127*r.sessions)throw Error('invalid report');
 const result={schema:1,protocol:r.protocol,cutoff:r.cutoff,asOf:r.asOf,sessions:r.sessions,evaluatedSessions:r.evaluatedSessions,captured:r.captured,missing:r.missing,zones:{},strikes:{},uncertainty:'Descriptive counts only; correlated and overlapping observations.'};
 function group(v,zone){
  if(!v||NUMERIC_FIELDS.some(k=>!Number.isFinite(v[k])||v[k]<0||(k!=='distanceSum'&&!Number.isSafeInteger(v[k]))))throw Error('invalid metric');
  if(v.opportunities!==127*r.sessions||v.opportunities!==v.unavailable+v.pending+v.unverified+v.sealed+v.evaluated||v.contact>v.evaluated||v.gapThrough>v.contact||v.held>v.contact||v.reactionKnown>v.contact||v.reaction>v.reactionKnown||v.otm+v.atm>v.evaluated||v.touched>v.evaluated)throw Error('invalid metric totals');
  const base={opportunities:v.opportunities,evaluated:v.evaluated,unavailable:v.unavailable,pending:v.pending,unverified:v.unverified,sealed:v.sealed};
  return zone?{...base,contact:v.contact,gapThrough:v.gapThrough,held:v.held,reaction:v.reaction,reactionKnown:v.reactionKnown}:{...base,otm:v.otm,atm:v.atm,touched:v.touched,meanDistance:v.evaluated?v.distanceSum/v.evaluated:null};
 }
 for(const tier of ['Immediate','Intermediate','Intermediate 2','Major structural'])for(const side of ['support','resistance']){const k=tier+'/'+side;result.zones[k]=group(r.zones?.[k],true);}
 for(const d of [1,4,7,14,30])for(const side of ['put','call'])for(let slot=0;slot<3;slot++){const k=d+'/'+side+'/'+slot;result.strikes[k]=group(r.strikes?.[k],false);}
 return result;
}
async function latestReport({list,download,now}){
 const names=(await list(REPORT_PREFIX)).filter(n=>typeof n==='string'&&n.startsWith(REPORT_PREFIX)&&/^\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}\.\d{3}Z-[a-f0-9]{64}\.json$/.test(n.slice(REPORT_PREFIX.length))).sort();
 if(!names.length)return null;
 const name=names.at(-1),bytes=await download(name);
 if(Buffer.byteLength(bytes)>128*1024)throw Error('oversized report');
 const envelope=JSON.parse(Buffer.from(bytes).toString('utf8'));
 if(!name.endsWith('-'+envelope.sha256+'.json')||name.slice(REPORT_PREFIX.length,REPORT_PREFIX.length+24)!==envelope.record?.asOf?.replace(/:/g,'-'))throw Error('report name mismatch');
 return summarizeReport(bytes,now);
}
async function readStatus({list,download,now=Date.now,reportReader=null}){
 const days=sessionNames(await list(PREFIX)),latest=days.at(-1)||null;
 let report=null,scoring='pending-independent-verification';
 if(reportReader)try{report=await reportReader();if(report)scoring=report.evaluatedSessions?'verified-pilot-report':'no-verified-outcomes';}catch{scoring='report-unavailable';}
 return {schema:1,engine:'V5.1 Shelf Lean',engineCommit:ENGINE,universe:127,archivedSessions:days.length,latest:latest?summarizeBatch(await download(PREFIX+latest+'.json.gz'),latest):null,checkedAt:new Date(now()).toISOString(),scoring,report,schedule:{time:'09:10',zone:'America/New_York',weekdays:true,liveState:'not-queried'}};
}
function makeHandler({verify,ownerUid,read,origin}){
 return async(req,res)=>{
  res.setHeader('Cache-Control','no-store, private');res.setHeader('Vary','Origin');
  const reply=(code,obj)=>{res.statusCode=code;res.setHeader('Content-Type','application/json');res.end(JSON.stringify(obj));};
  if(req.headers.origin!==origin)return reply(403,{error:'forbidden'});
  res.setHeader('Access-Control-Allow-Origin',origin);
  res.setHeader('Access-Control-Allow-Methods','GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers','Authorization');
  if(req.method==='OPTIONS'){res.statusCode=204;return res.end();}
  if(req.method!=='GET'||req.url!=='/status')return reply(404,{error:'not-found'});
  const token=/^Bearer ([^\s]+)$/.exec(req.headers.authorization||'')?.[1];
  if(!token)return reply(401,{error:'unauthorized'});
  let decoded;try{decoded=await verify(token);}catch{return reply(401,{error:'unauthorized'});}
  if(!ownerUid||decoded?.uid!==ownerUid)return reply(403,{error:'forbidden'});
  try{return reply(200,await read());}catch{return reply(503,{error:'archive-unavailable'});}
 };
}
if(require.main===module){
 const {initializeApp,applicationDefault}=require('firebase-admin/app');
 const {getAuth}=require('firebase-admin/auth');
 const {Storage}=require('@google-cloud/storage');
 const {OWNER_UID,OBSERVATION_BUCKET,FIREBASE_PROJECT_ID,VALIDATION_REPORT_BUCKET,PORT='8080'}=process.env;
 if(!OWNER_UID||!OBSERVATION_BUCKET||!FIREBASE_PROJECT_ID)throw Error('missing configuration');
 const app=initializeApp({credential:applicationDefault(),projectId:FIREBASE_PROJECT_ID});
 const bucket=new Storage().bucket(OBSERVATION_BUCKET);
 const list=async prefix=>(await bucket.getFiles({prefix}))[0].map(f=>f.name),download=async name=>(await bucket.file(name).download({decompress:false}))[0];
 // Enable only after explicit release approval and verified private reports.
 const reportsEnabled=process.env.ENABLE_VALIDATION_REPORTS==='true';
 if(reportsEnabled&&(!VALIDATION_REPORT_BUCKET||VALIDATION_REPORT_BUCKET===OBSERVATION_BUCKET))throw Error('separate validation report bucket required');
 const reportBucket=reportsEnabled?new Storage().bucket(VALIDATION_REPORT_BUCKET):null;
 const reportReader=reportBucket?()=>latestReport({list:async prefix=>(await reportBucket.getFiles({prefix}))[0].map(f=>f.name),download:async name=>(await reportBucket.file(name).download({decompress:false}))[0],now:Date.now()}):null;
 const read=()=>readStatus({list,download,reportReader});
 require('node:http').createServer(makeHandler({ownerUid:OWNER_UID,origin:'https://dewey999.github.io',verify:t=>getAuth(app).verifyIdToken(t,true),read})).listen(Number(PORT),'0.0.0.0');
}
module.exports={sessionNames,summarizeBatch,readStatus,makeHandler,ENGINE,PREFIX,REPORT_PREFIX,summarizeReport,latestReport};
