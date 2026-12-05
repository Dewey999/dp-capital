'use strict';
const crypto=require('node:crypto');
const {isDeepStrictEqual}=require('node:util');
const {normalize,neighbors}=require('./policies');
const STATE='engine/state.json';
const hash=text=>crypto.createHash('sha256').update(text).digest('hex');
const conflict=message=>Object.assign(Error(message),{code:409});
const iso=()=>new Date().toISOString();
async function read(bucket,path){
  const file=bucket.file(path);
  try{
    const [meta]=await file.getMetadata();
    const [bytes]=await bucket.file(path,{generation:meta.generation}).download();
    return {value:JSON.parse(bytes),generation:meta.generation};
  }catch(e){if(Number(e.code)===404)return {value:null,generation:0};throw e;}
}
async function put(bucket,path,value,generation=0){
  await bucket.file(path).save(JSON.stringify(value),{resumable:false,contentType:'application/json',
    preconditionOpts:{ifGenerationMatch:generation}});
}
async function immutable(bucket,path,value){
  const old=(await read(bucket,path)).value;
  if(old){
    if(!isDeepStrictEqual(old,value))throw conflict('Immutable record differs');
    return;
  }
  try{await put(bucket,path,value);}catch(e){
    if(Number(e.code)!==412)throw e;
    const existing=(await read(bucket,path)).value;
    if(!isDeepStrictEqual(existing,value))throw conflict('Immutable record differs');
  }
}
async function active(bucket){
  const state=await read(bucket,STATE);
  if(state.value){
    if(!normalize(state.value.policy)||!state.value.revision)throw Error('Incompatible active record');
    return state;
  }
  if((await read(bucket,'config/continuous-initialized.json')).value)throw Error('Active pointer requires recovery');
  const release=(await read(bucket,'releases/confirmed-retest-v1.json')).value;
  if(release&&release.policy!=='confirmed-retest-v1')throw Error('Unrecognized legacy release');
  const id=release?'confirmed-retest-v1':'distance-v1';
  return {generation:0,value:{revision:'legacy-'+id,policy:normalize(id),sequence:0,
    publications:release?1:0,lastApproved:release?.publishedAt||null,previous:null}};
}
async function options(bucket,s){
  const list=[],seen=new Set([s.policy.id]);
  let row=s;
  // Page through the audit chain only for explicit history requests.
  while(row.previous){
    row=(await read(bucket,'engine/history/'+row.previous+'.json')).value;
    if(!row)throw Error('Missing policy history');
    if(!seen.has(row.policy.id)){list.push({revision:row.revision,policy:row.policy.id});seen.add(row.policy.id);}
  }
  if(row.revision==='legacy-confirmed-retest-v1'&&!seen.has('distance-v1'))list.push({revision:'legacy-distance-v1',policy:'distance-v1'});
  return list;
}
const passKeys=['integrity','encounters','stocks','duration','blocks','diversity','power','improvement','coverage','failures','severity','falseBreak','consistency','strata','structural','accuracy','protected','backup'];
function eligible(v){
  return v?.status==='Ready for Approval'&&v.protocol==='paired-close-v1'&&
    v.encounters>=200&&v.stocks>=30&&v.days>=126&&v.blocks>=12&&v.lowerBound>0&&
    passKeys.every(k=>v.checks?.[k]?.pass===true)&&!!normalize(v.candidate)&&/^[a-f0-9]{64}$/.test(v.evidenceHash);
}
async function mirrorCommitted(backup,state){
  const key='committed/state.json';
  for(let i=0;i<4;i++){
    const old=await read(backup,key);
    if(old.value?.sequence>state.sequence||old.value?.revision===state.revision)return;
    if(old.value?.sequence===state.sequence)throw Error('Conflicting recovery pointer');
    try{await put(backup,key,state,old.generation);return;}catch(e){if(Number(e.code)!==412)throw e;}
  }
  throw Error('Recovery pointer busy');
}
async function verifyManifest(bucket,backup,prefix,manifest){
  const names=new Set(manifest?.map(x=>x.name));
  if(!Array.isArray(manifest)||manifest.length!==37||names.size!==37||!names.has(prefix+'frozen.json'))
    throw conflict('Incomplete evidence manifest');
  const scores=manifest.filter(x=>x.name.startsWith(prefix)&&/^\d{4}-\d{2}-\d{2}-score\.json$/.test(x.name.slice(prefix.length)));
  if(scores.length!==18||scores.some(x=>!names.has(x.name.replace('-score.json','-issue.json'))))throw conflict('Invalid scoring windows');
  for(let i=0;i<manifest.length;i+=6){
    await Promise.all(manifest.slice(i,i+6).map(async item=>{
      const [[live],[saved]]=await Promise.all([bucket.file(item.name).getMetadata(),backup.file(item.name).getMetadata()]);
      if(String(live.generation)!==item.generation||live.crc32c!==item.crc32c||saved.crc32c!==item.crc32c||
         String(live.size)!==item.size||String(saved.size)!==item.size)throw conflict('Reviewed evidence has changed');
    }));
  }
}
async function change(bucket,backup,body,kind,contract){
  if(!body||typeof body.revision!=='string'||!/^[-a-z0-9]{1,90}$/.test(body.target||'')||
     (kind==='publish'&&!/^[a-f0-9]{64}$/.test(body.evidenceHash||'')))throw conflict('Invalid review');
  const requestId=hash(JSON.stringify([kind,body.revision,body.target,body.evidenceHash||null]));
  const snapshot=await active(bucket),s=snapshot.value;
  if(s.revision===requestId){await mirrorCommitted(backup,s);return s;}
  if(s.revision!==body.revision)throw conflict('Baseline changed');
  let policy,evidence=null;
  if(kind==='publish'){
    const prefix='cycles/'+s.revision+'/';
    const status=(await read(bucket,prefix+'status.json')).value;
    if(status?.attempt!==body.target)throw conflict('Review changed');
    evidence=(await read(bucket,prefix+body.target+'/verdict.json')).value;
    if(!eligible(evidence)||(contract&&evidence.contract!==contract)||!neighbors(s.policy).some(p=>p.id===evidence.candidate.id)||evidence.baseline!==s.revision||evidence.attempt!==body.target||
       evidence.evidenceHash!==body.evidenceHash||evidence.candidate.id===s.policy.id)throw conflict('Ineligible evaluation');
    // The worker archives the exact closed verdict and the scored evidence before exposing readiness.
    const archived=(await read(backup,prefix+body.target+'/verdict.json')).value;
    if(!isDeepStrictEqual(archived,evidence))throw conflict('Recovery copy unavailable');
    await verifyManifest(bucket,backup,prefix+body.target+'/',evidence.manifest);
    policy=normalize(evidence.candidate);
  }else{
    if(!(await options(bucket,s)).some(v=>v.revision===body.target))throw conflict('Unapproved rollback target');
    policy=body.target==='legacy-distance-v1'?normalize('distance-v1'):
      normalize((await read(bucket,'engine/history/'+body.target+'.json')).value?.policy);
    if(!policy)throw conflict('Incompatible rollback');
  }
  await immutable(bucket,'engine/history/'+s.revision+'.json',s);
  await immutable(backup,'engine/history/'+s.revision+'.json',s);
  const path='engine/history/'+requestId+'.json';
  let next=(await read(bucket,path)).value;
  if(!next){
    const now=iso();
    next={revision:requestId,policy,sequence:s.sequence+1,previous:s.revision,kind,
      publications:s.publications+(kind==='publish'?1:0),changedAt:now,
      lastApproved:kind==='publish'?now:s.lastApproved,lastApprovedPolicy:kind==='publish'?policy.id:(s.lastApprovedPolicy||(s.publications?s.policy.id:null)),review:kind==='publish'?{attempt:body.target,evidenceHash:body.evidenceHash}:null};
    try{await put(bucket,path,next);}catch(e){if(Number(e.code)!==412)throw e;next=(await read(bucket,path)).value;}
  }
  await immutable(backup,path,next);
  try{await put(bucket,STATE,next,snapshot.generation);}catch(e){
    if(Number(e.code)!==412)throw e;
    const after=(await active(bucket)).value;
    if(after.revision!==requestId)throw conflict('Concurrent decision');
    await mirrorCommitted(backup,after);return after;
  }
  await mirrorCommitted(backup,next);return next;
}
module.exports={read,put,immutable,hash,active,change,eligible,options,mirrorCommitted};
