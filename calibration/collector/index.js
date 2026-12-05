'use strict';
const {createHash} = require('node:crypto');
const {initializeApp} = require('firebase-admin/app');
const {getStorage} = require('firebase-admin/storage');
const {onValueCreated} = require('firebase-functions/v2/database');
const {defineString} = require('firebase-functions/params');
const {observation} = require('./schema');
initializeApp();
const bucketName=defineString('STUDY_BUCKET');
async function collect(event) {
  const row=event.data;
  const raw=row.val();
  {
    let data;
    try {data=observation(raw,Date.parse(event.time));} catch { /* Drop malformed client records. */ }
    if (data) {
      const id=createHash('sha256').update(event.id).digest('hex');
      const day=new Date(data.receivedAt).toISOString().slice(0,10);
      const object=getStorage().bucket(bucketName.value()).file('observations/'+day+'/'+id+'.json');
      try {
        await object.save(JSON.stringify(data),{resumable:false,contentType:'application/json',
          preconditionOpts:{ifGenerationMatch:0}});
      } catch (error) {if (Number(error.code)!==412) throw error;}
    }
  }
  await row.ref.remove();
}
const trigger=ref=>onValueCreated({ref,region:'us-central1',instance:'tracker-807d7-default-rtdb',
  retry:true,maxInstances:5},collect);
exports.collectAccountLevels=trigger('/users/{uid}/optionsTracker/researchSharing/queue/{run}');
exports.collectOwnerLevels=trigger('/optionsTracker/researchSharing/queue/{run}');

const {onRequest}=require('firebase-functions/v2/https');
const {getAuth}=require('firebase-admin/auth');
const OWNER='rDKLG3YGY5Mc6DfWwGnifsi9uQm2';
const BASE='distance-v1', NEXT='confirmed-retest-v1';
async function readJson(file,fallback=null){
  try{return JSON.parse((await file.download())[0]);}
  catch(e){if(Number(e.code)===404)return fallback;throw e;}
}
exports.engineProgress=onRequest({region:'us-central1',cors:true,invoker:"public",maxInstances:3},async(req,res)=>{
  res.set('Cache-Control','no-store');
  let user;
  try{user=await getAuth().verifyIdToken((req.get('authorization')||'').replace(/^Bearer /,''));}
  catch{return res.sendStatus(401);}
  const bucket=getStorage().bucket(bucketName.value());
  const policyFile=bucket.file('releases/confirmed-retest-v1.json');
  const readPolicy=async()=>(await readJson(policyFile))?.policy===NEXT?NEXT:BASE;
  try{
    if(req.method==='GET'&&req.path==='/policy')return res.json({policy:await readPolicy()});
    if(user.uid!==OWNER)return res.sendStatus(403);
    if(req.method==='GET'&&req.path==='/observations'){
      const cursor=req.query.cursor;
      if(cursor&&(typeof cursor!=='string'||cursor.length>2048))return res.sendStatus(400);
      const [files,next]=await bucket.getFiles({prefix:'observations/',maxResults:25,
        autoPaginate:false,pageToken:cursor||undefined});
      const rows=await Promise.all(files.map(async f=>({run:await readJson(f),
        score:await readJson(bucket.file(f.name.replace(/^observations\//,'scores/daily-v1/')))})));
      return res.json({rows,cursor:next?.pageToken||null});
    }
    const report=await readJson(bucket.file('owner/latest.json'));
    if(req.method==='GET'&&req.path==='/summary')return res.json({report,policy:await readPolicy()});
    if(req.method==='POST'&&req.path==='/publish'){
      if(req.body?.policy!==NEXT||!report||req.body.reviewedAt!==report.evaluatedAt||
         !report.cohorts?.holdout?.uniqueEncounters||report.cohorts.holdout.baseline.bouncePerEncounter==null||
         report.cohorts.holdout.challenger.bouncePerEncounter==null)return res.sendStatus(409);
      try{await policyFile.save(JSON.stringify({policy:NEXT,reviewedAt:report.evaluatedAt,
        publishedAt:new Date().toISOString()}),{resumable:false,preconditionOpts:{ifGenerationMatch:0}});}
      catch(e){if(Number(e.code)!==412)throw e;}
      return res.json({policy:NEXT});
    }
    return res.sendStatus(404);
  }catch{return res.status(503).json({error:'Study service unavailable'});}
});
