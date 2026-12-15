'use strict';
const {createHash}=require('node:crypto');
const {gunzipSync}=require('node:zlib');
const ENGINE='a1bff77417fc6c7ad23a7ab7c5f2a877cd402891';
const PREFIX='observations/v1/'+ENGINE+'/';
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
async function readStatus({list,download,now=Date.now}){
 const days=sessionNames(await list(PREFIX)),latest=days.at(-1)||null;
 return {schema:1,engine:'V5.1 Shelf Lean',engineCommit:ENGINE,universe:127,archivedSessions:days.length,latest:latest?summarizeBatch(await download(PREFIX+latest+'.json.gz'),latest):null,checkedAt:new Date(now()).toISOString(),scoring:'pending-independent-verification',schedule:{time:'09:10',zone:'America/New_York',weekdays:true,liveState:'not-queried'}};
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
 const {OWNER_UID,OBSERVATION_BUCKET,FIREBASE_PROJECT_ID,PORT='8080'}=process.env;
 if(!OWNER_UID||!OBSERVATION_BUCKET||!FIREBASE_PROJECT_ID)throw Error('missing configuration');
 const app=initializeApp({credential:applicationDefault(),projectId:FIREBASE_PROJECT_ID});
 const bucket=new Storage().bucket(OBSERVATION_BUCKET);
 const read=()=>readStatus({list:async prefix=>(await bucket.getFiles({prefix}))[0].map(f=>f.name),download:async name=>(await bucket.file(name).download({decompress:false}))[0]});
 require('node:http').createServer(makeHandler({ownerUid:OWNER_UID,origin:'https://dewey999.github.io',verify:t=>getAuth(app).verifyIdToken(t,true),read})).listen(Number(PORT),'0.0.0.0');
}
module.exports={sessionNames,summarizeBatch,readStatus,makeHandler,ENGINE,PREFIX};
