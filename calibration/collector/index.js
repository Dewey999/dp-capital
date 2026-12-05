'use strict';
const {initializeApp}=require('firebase-admin/app');
const {getStorage}=require('firebase-admin/storage');
const {getDatabase}=require('firebase-admin/database');
const {getAuth}=require('firebase-admin/auth');
const {onValueCreated}=require('firebase-functions/v2/database');
const {onRequest}=require('firebase-functions/v2/https');
const {defineString}=require('firebase-functions/params');
const {collectRecord}=require('./contributions');
initializeApp();
const name=defineString('STUDY_BUCKET'),OWNER='rDKLG3YGY5Mc6DfWwGnifsi9uQm2';
async function collect(event){
  const row=event.data, uid=event.params.uid||OWNER;
  const account=event.params.uid?'users/'+uid+'/optionsTracker':'optionsTracker';
  await collectRecord(getStorage().bucket(name.value()),uid,row.val(),Date.parse(event.time),event.id,
    async(ticker,id)=>(await getDatabase().ref(account+'/researchHistory/'+ticker.replaceAll('.','%2E')+'/reports/'+id).get()).val());
  // Remove only this exact queue value if a browser retried while delivery was in flight.
  await row.ref.transaction(v=>v==null||JSON.stringify(v)===JSON.stringify(row.val())?null:undefined);
}
const trigger=ref=>onValueCreated({ref,region:'us-central1',instance:'tracker-807d7-default-rtdb',retry:true,maxInstances:5},collect);
exports.collectAccountLevels=trigger('/users/{uid}/optionsTracker/researchSharing/queue/{run}');
exports.collectOwnerLevels=trigger('/optionsTracker/researchSharing/queue/{run}');
const {route}=require('./service');
exports.engineProgress=onRequest({region:'us-central1',cors:true,invoker:'public',maxInstances:3},async(req,res)=>{
  res.set('Cache-Control','no-store');res.set('X-DP-Study-Protocol','2');
  let user;
  try{user=await getAuth().verifyIdToken((req.get('authorization')||'').replace(/^Bearer /,''),true);}
  catch{return res.sendStatus(401);}
  if(!user.firebase?.sign_in_provider||user.firebase.sign_in_provider==='anonymous')return res.sendStatus(403);
  try{
    const store=getStorage(),bucket=store.bucket(name.value());
    const result=await route({bucket,backup:store.bucket(name.value()+'-recovery'),owner:user.uid===OWNER,
      contract:require('./contract.json').digest,method:req.method,path:req.path,query:req.query,body:req.body});
    return res.status(result.code||200).json(result.data||{});
  }catch(e){return res.status(Number(e.code)===409?409:503).json({error:Number(e.code)===409?'Review changed or ineligible':'Study service unavailable'});}
});
