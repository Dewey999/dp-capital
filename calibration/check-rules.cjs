'use strict';
// Runs only against a local emulator with the authenticated production rules export.
const assert=require('node:assert/strict');
const host=process.env.FIREBASE_DATABASE_EMULATOR_HOST;
if(!/^127\.0\.0\.1:\d+$/.test(host||''))throw Error('Local rules emulator required');
const owner='rDKLG3YGY5Mc6DfWwGnifsi9uQm2', project='tracker-807d7';
function jwt(uid){
  const b=o=>Buffer.from(JSON.stringify(o)).toString('base64url');
  return b({alg:'none',typ:'JWT'})+'.'+b({sub:uid,user_id:uid,aud:project,iss:'https://securetoken.google.com/'+project,
    iat:Math.floor(Date.now()/1000)-60,exp:Math.floor(Date.now()/1000)+3600,firebase:{sign_in_provider:'password'}})+'.';
}
async function probe(uid,path,allowed){
  const url=new URL('http://'+host+'/'+path+'.json');url.searchParams.set('ns',project+'-default-rtdb');
  if(uid)url.searchParams.set('auth',jwt(uid));
  for(const method of ['GET','PUT']){
    const r=await fetch(url,{method,...(method==='PUT'?{body:JSON.stringify({test:true})}:{})});
    if(allowed)assert.equal(r.status,200,method+' own '+path);
    else assert.ok([401,403].includes(r.status),method+' cross-account '+path);
  }
}
(async()=>{
  for(const leaf of ['researchSharing/queue/probe','researchHistory/TEST/reports/probe']){
    await probe('study-a','users/study-a/optionsTracker/'+leaf,true);
    await probe('study-b','users/study-a/optionsTracker/'+leaf,false);
    await probe('study-a','optionsTracker/'+leaf,false);
    await probe(null,'optionsTracker/'+leaf,false);
    await probe(owner,'optionsTracker/'+leaf,true);
  }
  console.log('Account isolation verified against the exported rules.');
})().catch(e=>{console.error(e.message);process.exitCode=1;});
