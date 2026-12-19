'use strict';
// Separate scoring job; deployed only after owner approval. No credentials in logs.
const {frozen,report,validateBatch,ENGINE,CUTOFF}=require('./score.cjs');
const {readFileSync}=require('node:fs');
const OBS='observations/v1/'+ENGINE+'/2026-12-', EVID='evidence/v1/'+ENGINE+'/', REPORT='reports/v1/'+ENGINE+'/v1-2026-pilot/';
const bucketOK=s=>typeof s==='string'&&/^[a-z0-9][a-z0-9._-]{1,220}[a-z0-9]$/.test(s);
async function run({storage,observationBucket,evidenceBucket,reportBucket,universe,E,C,asOf=Date.now()}){
 if(![observationBucket,evidenceBucket,reportBucket].every(bucketOK))throw Error('invalid bucket configuration');
 const names=(await storage.list(observationBucket,OBS)).filter(n=>typeof n==='string'&&n.startsWith(OBS)&&/^\d{2}\.json\.gz$/.test(n.slice(OBS.length))&&n.slice(-18,-8)<=CUTOFF).sort();
 const batches=[],evidence=[];
 for(const name of names){
  const bytes=await storage.read(observationBucket,name,64*1024*1024);
  const a=validateBatch(bytes,{C,universe});
  if(name!=='observations/v1/'+ENGINE+'/'+a.record.issueSession+'.json.gz')throw Error('archive name mismatch');
  batches.push(bytes);
  const e=await storage.readOptional(evidenceBucket,EVID+a.record.issueSession+'/'+a.sha256+'.json',16*1024*1024);
  if(e!==null){
   const rows=JSON.parse(e.toString('utf8'));
   if(!Array.isArray(rows)||rows.some(r=>r.batchSha256!==a.sha256))throw Error('invalid evidence file');
   evidence.push(...rows);
  }
 }
 const x=report({batches,evidence,asOf,universe,E,C}),name=REPORT+x.record.asOf.replace(/:/g,'-')+'-'+x.sha256+'.json';
 await storage.create(reportBucket,name,Buffer.from(JSON.stringify(x)));
 return {name,sessions:x.record.sessions,evaluatedSessions:x.record.evaluatedSessions};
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
  run({storage:adapter(),observationBucket:OBSERVATION_BUCKET,evidenceBucket:EVIDENCE_BUCKET,reportBucket:REPORT_BUCKET,universe:JSON.parse(readFileSync(VALIDATION_UNIVERSE,'utf8')),E,C}).then(x=>console.log(JSON.stringify(x))).catch(()=>{console.error('scoring job failed');process.exitCode=1;});
 }catch{console.error('scoring configuration invalid');process.exitCode=1;}
}
module.exports={run,adapter,OBS,EVID,REPORT};
