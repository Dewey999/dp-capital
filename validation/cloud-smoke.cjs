'use strict';
// Cloud-only smoke: synthetic marker, no prospective records or personal data.
const {dryRun}=require('./collector.cjs');
const {randomUUID}=require('node:crypto');
async function main(){
 const bucket=process.env.OBSERVATION_BUCKET;
 if(!/^[a-z0-9][a-z0-9._-]{1,220}[a-z0-9]$/.test(bucket||''))throw Error('invalid-bucket');
 const report=await dryRun({symbols:['AAPL','MSFT','SPY'],credentials:{id:process.env.ALPACA_RESEARCH_ID,secret:process.env.ALPACA_RESEARCH_SECRET}});
 console.log(JSON.stringify({provider:report.counts,fullHistory:report.fullHistory}));
 if(report.counts.ready!==3||report.fullHistory!==3)throw Error('provider-smoke-failed');
 const t=await fetch('http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token',{headers:{'Metadata-Flavor':'Google'},signal:AbortSignal.timeout(10000)});
 if(!t.ok)throw Error('identity-unavailable');
 const {access_token:token}=await t.json();if(!token)throw Error('identity-unavailable');
 const headers={Authorization:'Bearer '+token};
 const name='smoke/'+randomUUID()+'.json';
 const url=new URL('https://storage.googleapis.com/upload/storage/v1/b/'+encodeURIComponent(bucket)+'/o');
 url.search=new URLSearchParams({uploadType:'media',name,ifGenerationMatch:'0'});
 const opts={method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({kind:'synthetic-storage-smoke',createdAt:new Date().toISOString()}),signal:AbortSignal.timeout(30000)};
 const first=await fetch(url,opts);if(!first.ok)throw Error('create-HTTP-'+first.status);
 const duplicate=await fetch(url,opts);if(![403,412].includes(duplicate.status))throw Error('duplicate-guard-HTTP-'+duplicate.status);
 const objectUrl='https://storage.googleapis.com/storage/v1/b/'+encodeURIComponent(bucket)+'/o/'+encodeURIComponent(name);
 const get=await fetch(objectUrl,{headers,signal:AbortSignal.timeout(10000)});
 if(get.status!==403)throw Error('read-guard-HTTP-'+get.status);
 console.log(JSON.stringify({storage:'PASS',create:first.status,duplicate:duplicate.status,read:get.status,marker:name}));
}
main().catch(e=>{console.error(e.message?.match(/^[a-zA-Z0-9-]+$/)?e.message:'smoke-failure');process.exitCode=1;});
