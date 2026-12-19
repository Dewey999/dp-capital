'use strict';
// Separate scoring job; deployed only after owner approval. No credentials in logs.
const {frozen,report,validateBatch,ENGINE,CUTOFF,hash}=require('./score.cjs');
const {readFileSync}=require('node:fs');
const OBS='observations/v1/'+ENGINE+'/2026-12-', EVID='evidence/v1/'+ENGINE+'/', REPORT='reports/v1/'+ENGINE+'/v1-2026-pilot/';
const bucketOK=s=>typeof s==='string'&&/^[a-z0-9][a-z0-9._-]{1,220}[a-z0-9]$/.test(s);
async function readLatestEvidence(storage,bucket,a,asOf,expectedThrough){
 const prefix=EVID+a.record.issueSession+'/'+a.sha256+'/';
 const names=(await storage.list(bucket,prefix)).filter(n=>typeof n==='string'&&n.startsWith(prefix)&&/^\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}\.\d{3}Z-[a-f0-9]{64}\.json$/.test(n.slice(prefix.length))).filter(n=>Date.parse(n.slice(prefix.length,prefix.length+24).replace(/T(\d{2})-(\d{2})-(\d{2})/,'T$1:$2:$3'))<=asOf).sort();
 if(!names.length)return [];
 const name=names.at(-1),x=JSON.parse((await storage.read(bucket,name,16*1024*1024)).toString('utf8')),r=x.record;
 if(!r||x.sha256!==hash(r)||name!==prefix+r.asOf?.replace(/:/g,'-')+'-'+x.sha256+'.json'||r.schema!==1||r.producer!=='dual-provider-v1'||r.engineCommit!==ENGINE||r.batchSha256!==a.sha256||r.issueSession!==a.record.issueSession||!/^\d{4}-\d{2}-\d{2}$/.test(r.through)||r.through>CUTOFF||!Array.isArray(r.rows)||r.rows.some(v=>v.batchSha256!==a.sha256||v.actionReview?.through>r.through||v.actionReview?.checkedThrough!==r.through)||r.captured!==a.record.results.filter(v=>v.status==='captured').length||r.unavailable+r.rows.length!==r.captured)throw Error('invalid evidence revision');
 return r.through===expectedThrough?r.rows:[];
}
async function run({storage,observationBucket,evidenceBucket,reportBucket,universe,E,C,asOf=Date.now(),dryRun=true}){
 if(![observationBucket,evidenceBucket,reportBucket].every(bucketOK)||new Set([observationBucket,evidenceBucket,reportBucket]).size!==3)throw Error('invalid bucket configuration');
 if(!C.state(asOf).day||C.state(asOf).day>CUTOFF||C.state(asOf).day<'2026-12-01')return {status:'outside-pilot',sessions:0,evaluatedSessions:0};
 const expectedThrough=C.expectedCompleted(asOf-5*3600000,1)?.[0];
 const names=(await storage.list(observationBucket,OBS)).filter(n=>typeof n==='string'&&n.startsWith(OBS)&&/^\d{2}\.json\.gz$/.test(n.slice(OBS.length))&&n.slice(-18,-8)<=C.state(asOf).day).sort();
 const batches=[],evidence=[];
 for(const name of names){
  const bytes=await storage.read(observationBucket,name,64*1024*1024);
  const a=validateBatch(bytes,{C,universe});
  if(name!=='observations/v1/'+ENGINE+'/'+a.record.issueSession+'.json.gz')throw Error('archive name mismatch');
  batches.push(bytes);
  evidence.push(...await readLatestEvidence(storage,evidenceBucket,a,asOf,expectedThrough));
 }
 const x=report({batches,evidence,asOf,universe,E,C}),name=REPORT+x.record.asOf.replace(/:/g,'-')+'-'+x.sha256+'.json';
 if(!dryRun)await storage.create(reportBucket,name,Buffer.from(JSON.stringify(x)));
 return {status:dryRun?'dry-run':'report-created',name,sessions:x.record.sessions,evaluatedSessions:x.record.evaluatedSessions};
}
function adapter(fetcher=fetch){
 let token;
 async function getToken(){
  if(!token){
   const r=await fetcher('http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token',{headers:{'Metadata-Flavor':'Google'},signal:AbortSignal.timeout(10000)});
   if(!r.ok)throw Error('metadata unavailable');token=(await r.json()).access_token;if(!token)throw Error('metadata unavailable');
  }return token;
 }
 async function request(url,options={}){
  return fetcher(url,{...options,headers:{...options.headers,Authorization:'Bearer '+await getToken()},signal:AbortSignal.timeout(30000)});
 }
 const base=b=>'https://storage.googleapis.com/storage/v1/b/'+encodeURIComponent(b)+'/o';
 async function read(b,n,limit,optional=false){
  const r=await request(base(b)+'/'+encodeURIComponent(n)+'?alt=media');
  if(optional&&r.status===404)return null;
  if(!r.ok)throw Error('private object read failed '+r.status);
  const reader=r.body.getReader(),chunks=[];let size=0;
  try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>limit)throw Error('private object exceeds limit');chunks.push(Buffer.from(value));}}finally{await reader.cancel();}
  return Buffer.concat(chunks);
 }
 return {
  async list(b,prefix){const names=[],seen=new Set();let page;
   do{const q=new URLSearchParams({prefix,fields:'nextPageToken,items(name)',maxResults:'1000'});if(page)q.set('pageToken',page);
    const r=await request(base(b)+'?'+q);if(!r.ok)throw Error('private archive listing failed '+r.status);
    const v=await r.json();if(v.items&&!Array.isArray(v.items))throw Error('bad list response');
    for(const item of v.items||[])names.push(item.name);page=v.nextPageToken;if(page&&seen.has(page))throw Error('repeated page');seen.add(page);
   }while(page);return names;
  },
  read,readOptional:(b,n,l)=>read(b,n,l,true),
  async create(b,n,body){const q=new URLSearchParams({name:n,uploadType:'media',ifGenerationMatch:'0'});
   const r=await request('https://storage.googleapis.com/upload/storage/v1/b/'+encodeURIComponent(b)+'/o?'+q,{method:'POST',headers:{'Content-Type':'application/json'},body});
   if(!r.ok)throw Error('create-only report failure '+r.status);
  }
 };
}
if(require.main===module){
 try{
  const {OBSERVATION_BUCKET,EVIDENCE_BUCKET,REPORT_BUCKET,FROZEN_VALIDATION_ROOT,VALIDATION_UNIVERSE}=process.env;
  if(!FROZEN_VALIDATION_ROOT||!VALIDATION_UNIVERSE)throw Error('missing frozen root or universe');
  const {E,C}=frozen(FROZEN_VALIDATION_ROOT);
  run({storage:adapter(),observationBucket:OBSERVATION_BUCKET,evidenceBucket:EVIDENCE_BUCKET,reportBucket:REPORT_BUCKET,universe:JSON.parse(readFileSync(VALIDATION_UNIVERSE,'utf8')),E,C,dryRun:process.env.ENABLE_SCORE_WRITES!=='true'}).then(x=>console.log(JSON.stringify(x))).catch(()=>{console.error('scoring job failed');process.exitCode=1;});
 }catch{console.error('scoring configuration invalid');process.exitCode=1;}
}
module.exports={run,adapter,readLatestEvidence,OBS,EVID,REPORT};
