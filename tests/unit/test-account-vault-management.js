const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');

function build(j,m,{preview=true,status,saveResult={saved:true},forgetResult={saved:false},confirm=true}={}){
 const begin=j.indexOf('const dpVaultPreview='),end=j.indexOf('function dpCredentials()',begin);
 const section=m.slice(m.indexOf('// Account vault: distinguish'),m.indexOf('// Independent V1.0.20 on-demand'));
 if(begin<0||end<0||!section.includes('async function restoreDevice'))throw Error('Source anchors missing');
 return new Function('config', 'let authorized=true,activeUid="u1",auth={currentUser:{uid:"u1",getIdToken:async()=>"mock-token"}},location={search:config.preview?"":"?vault=device"},dpProductionApi="https://example.invalid/prod";class URLSearchParams{constructor(s){this.s=s}get(){return this.s?"device":null}};'+j.slice(begin,end)+
 'let calls=[],elements={},v105Tabs=["Finn","Alpaca","Claude"],vaultEpoch=0,v105VaultSession=0,vaultUid=null,grokBusy=false,arChecking=false,arCheckEpoch=0,arKey="",arVerifiedKey="",arVerifiedModel="",v105FinnEnabled=false,v105AlpacaEnabled=false,localLoads=0,localSaves=0,localForgets=0;'+
 'function $(id){return elements[id]??=( {id,dataset:{},setAttribute(){},value:"",checked:false,disabled:false,hidden:false,placeholder:"",parentElement:{lastChild:{nodeType:3,nodeValue:""}},addEventListener(){},click(){calls.push(["test",id])}})};function txt(id,s){$(id).textContent=s}function sameUser(u){return authorized&&activeUid===u&&auth.currentUser.uid===u}function dpCredentials(){return {finnhubKey:$("paFinnKey").value,alpacaKey:$("paAlpacaKey").value,alpacaSecret:$("paAlpacaSecret").value,feed:$("dpFeed").value,environment:$("dpEnv").value}};function arModel(){return "model"}function arKeyStatus(){}function arRefresh(){}function arSyncOwner(){}function v105InvalidateFinn(){v105FinnEnabled=false}function v105InvalidateAlpaca(){v105AlpacaEnabled=false}const document={addEventListener(){}};function setInterval(){}function restoreLocalDevice(){localLoads++}function saveLocalDevice(){localSaves++}function forgetLocalDevice(){localForgets++}async function dpDialog(){return config.confirm}async function dpApi(path,opts){calls.push([path,JSON.parse(opts.body)]);let d=path==="grok-connect"?{ok:true,data:{verified:true,model:JSON.parse(opts.body).model}}:path==="vault-status"?config.status:path==="vault-save"?{ok:true,status:200,data:config.saveResult}:{ok:true,status:200,data:config.forgetResult};return {ok:d.ok,status:d.status,json:async()=>d.data}};'+section+
 'return {$,calls,restoreDevice,saveDevice,dpVaultForget,dpVaultUsing,dpVaultDisconnect,dpVaultNormalize,dpVaultEligible,dpVaultActivate,localLoads:()=>localLoads,localSaves:()=>localSaves,localForgets:()=>localForgets,mode:()=>dpVaultMode,state:()=>dpVaultState,verifiedFinn(k){$("paFinnKey").value=k;v105FinnEnabled=true},switchUser(){activeUid="u2";auth.currentUser.uid="u2"}};')({preview,status,saveResult,forgetResult,confirm});
}
function assert(v,msg){if(!v)throw Error(msg);}
async function checks(j,m){
 const partial={ok:true,status:200,data:{providers:{finnhub:{saved:true},alpaca:{saved:false},claude:{saved:false}}}};
 const empty={ok:true,status:200,data:{providers:{finnhub:{saved:false},alpaca:{saved:false},claude:{saved:false}}}};
 const full={ok:true,status:200,data:{providers:{finnhub:{saved:true},alpaca:{saved:true,feed:"sip",environment:"paper"},claude:{saved:true}}}};
 const tests=[
  ["Grok account save, restore and forget",async()=>{
   const status={ok:true,data:{providers:{...empty.data.providers,grok:{saved:false}}}};
   const a=build(j,m,{status});await a.restoreDevice('u1');
   a.$('grokKey').value='xai-synthetic-example';
   a.$('grokSaveKey').checked=true;await a.$('grokCheck').onclick();
   assert(a.dpVaultUsing('grok')&&!a.$('grokKey').value,'saved without browser key');
   assert(a.calls.at(-1)[1].provider==='grok','isolated');
   status.data.providers.grok.saved=true;
   const b=build(j,m,{status});await b.restoreDevice('u1');
   assert(b.dpVaultUsing('grok')&&!b.$('grokKey').value,'restored');
   await new Promise(resolve=>setImmediate(resolve));
   assert(b.calls.at(-1)[1].useSavedCredentials&&!('grokKey' in b.calls.at(-1)[1]),'no browser secret');
   b.$('grokClear').onclick();
   assert(!b.dpVaultUsing('grok')&&b.state().providers.grok.saved,'saved after disconnect');
   await b.$('dpForget').onclick();
   assert(!b.dpVaultUsing('grok')&&b.calls.at(-1)[1].provider==='grok','forget all');
  }],
  ["default partial account restoration",async()=>{let a=build(j,m,{status:partial});await a.restoreDevice("u1");assert(a.dpVaultUsing("finnhub")&&!a.dpVaultUsing("alpaca")&&!a.dpVaultUsing("claude"),"partial");assert(a.$("paFinnKey").value===""&&a.$("paFinnKey").placeholder==="Saved on server"&&a.localLoads()===0,"no browser secret");}],
  ["all three restore and Alpaca metadata",async()=>{let a=build(j,m,{status:full});await a.restoreDevice("u1");assert(["finnhub","alpaca","claude"].every(a.dpVaultUsing),"restore");assert(a.$("dpFeed").value==="sip"&&a.$("dpEnv").disabled,"settings");}],
  ["explicitly ineligible uses existing device vault",async()=>{let a=build(j,m,{status:{ok:false,status:503,data:{error:"Account credential storage is not enabled for this account."}}});await a.restoreDevice("u1");assert(a.mode()==="device"&&a.localLoads()===1,"fallback");}],
  ["transient failure does not silently restore local secrets",async()=>{let a=build(j,m,{status:{ok:false,status:503,data:{error:"Account credential storage unavailable."}}});await a.restoreDevice("u1");assert(a.mode()==="unavailable"&&a.localLoads()===0&&!a.dpVaultEligible()&&!a.$("dpVaultRetry").hidden,"fail closed");}],
  ["explicit rollback bypasses account probe",async()=>{let a=build(j,m,{preview:false,status:full});await a.restoreDevice("u1");assert(a.localLoads()===1&&!a.calls.length,"rollback");}],
  ["verified explicit save clears raw field and activates server routing",async()=>{let a=build(j,m,{status:empty});await a.restoreDevice("u1");a.verifiedFinn("mock-key");a.$("v105RememberFinn").checked=true;await a.saveDevice("Finn");assert(a.dpVaultUsing("finnhub")&&a.$("paFinnKey").value===""&&a.calls.some(x=>x[0]==="vault-save"),"save");}],
  ["session-only and unverified keys never saved",async()=>{let a=build(j,m,{status:empty});await a.restoreDevice("u1");a.verifiedFinn("mock-key");await a.saveDevice("Finn");assert(!a.calls.some(x=>x[0]==="vault-save"),"unchecked");a.$("v105RememberFinn").checked=true;a.$("paFinnKey").value="";await a.saveDevice("Finn");assert(!a.calls.some(x=>x[0]==="vault-save"),"unverified");}],
  ["disconnect retains account storage",async()=>{let a=build(j,m,{status:partial});await a.restoreDevice("u1");a.dpVaultDisconnect("Finn");assert(!a.dpVaultUsing("finnhub")&&a.state().providers.finnhub.saved&&!a.calls.some(x=>x[0]==="vault-forget"),"disconnect");}],
  ["forget removes selection only after confirmation",async()=>{let a=build(j,m,{status:partial});await a.restoreDevice("u1");await a.dpVaultForget(["Finn"]);assert(!a.state().providers.finnhub.saved&&!a.dpVaultUsing("finnhub")&&a.calls.some(x=>x[0]==="vault-forget"),"forget");}],
  ["cancel forget preserves account key",async()=>{let a=build(j,m,{status:partial,confirm:false});await a.restoreDevice("u1");await a.dpVaultForget(["Finn"]);assert(a.dpVaultUsing("finnhub")&&!a.calls.some(x=>x[0]==="vault-forget"),"cancel");}],
  ["failed save preserves current raw session key",async()=>{let a=build(j,m,{status:empty,saveResult:{saved:false}});await a.restoreDevice("u1");a.verifiedFinn("mock-key");a.$("v105RememberFinn").checked=true;await a.saveDevice("Finn");assert(a.$("paFinnKey").value==="mock-key"&&!a.dpVaultUsing("finnhub"),"failure");}],
  ["account switch immediately invalidates routing",async()=>{let a=build(j,m,{status:full});await a.restoreDevice("u1");a.switchUser();assert(!a.dpVaultUsing("finnhub")&&!a.dpVaultEligible(),"scope");}],
  ["malformed status rejects untrusted settings",async()=>{let a=build(j,m,{status:{ok:true,status:200,data:{providers:{finnhub:{saved:true},alpaca:{saved:true,feed:"bad",environment:"paper"},claude:{saved:false}}}}});await a.restoreDevice("u1");assert(a.mode()==="unavailable"&&!a.dpVaultEligible(),"validation");}]
 ];
 for(const [name,fn] of tests){await fn();}
 return tests.map(t=>t[0]);
}

const root=path.resolve(__dirname,'../..');
test('account vault management lifecycle',async()=>{const cases=await checks(fs.readFileSync(path.join(root,'assets/js/journal.js'),'utf8'),fs.readFileSync(path.join(root,'assets/js/market-intelligence.js'),'utf8'));console.log('Passed '+cases.length+' managed vault cases');});
