'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),cp=require('node:child_process'),{webcrypto}=require('node:crypto');
const root=path.resolve(__dirname,'../..'),read=p=>fs.readFileSync(path.join(root,p),'utf8');
function context(){const env={TextEncoder,TextDecoder,crypto:webcrypto,console,setTimeout,clearTimeout};vm.createContext(env);vm.runInContext(read('assets/js/exchange-calendar.js'),env);return env;}
const old=context(),next=context();
vm.runInContext(cp.execFileSync('git',['show','b314eab95664367732c006e6192947868d2c2a24:calibration/collector/policies.js'],{cwd:root,encoding:'utf8'}),old);
vm.runInContext(cp.execFileSync('git',['show','1049c5b924bc38cfc7acd57c4822166962d3a39a:v9-engine.js'],{cwd:root,encoding:'utf8',maxBuffer:4e6}),old);
vm.runInContext(read('v9-engine-refactor.js'),next);
test('analytical runtime has no browser services; browser API and implementation are preserved',()=>{
 const names=['seal','open','deviceSeal','deviceOpen','deviceSave','deviceLoad','deviceForget','createStream','quotePlan','watchHealth'];
 for(const n of names)assert.equal(next.DPV9[n],undefined,n);
 vm.runInContext(read('client-services.js'),next);
 for(const n of names)assert.equal(String(next.DPV9[n]),String(old.DPV9[n]),n);
 for(const name of ['indicators','technicalSnapshot','structuralMap','strikeCandidates','historyProblem'])assert.equal(typeof next.DPV9[name],'function',name);
 assert.equal(next.DPV9.applyLevelPolicy,undefined);
 const html=read('index.html');assert.ok(html.indexOf('src="v9-engine-refactor.js?')<html.indexOf('src="client-services.js?'));
 assert.ok(!read('analysis-worker-refactor.js').includes('client-services'));
});
test('encrypted records remain compatible in both directions',async()=>{
 const data={example:'synthetic credential'},uid='test-user',pass='test-passphrase-only';
 const oldRecord=await old.DPV9.seal(uid,pass,data);
 assert.deepEqual(structuredClone(await next.DPV9.open(uid,pass,oldRecord)),data);
 const nextRecord=await next.DPV9.seal(uid,pass,data);
 assert.deepEqual(structuredClone(await old.DPV9.open(uid,pass,nextRecord)),data);
 await assert.rejects(next.DPV9.open('other-user',pass,oldRecord),/Vault unlock failed/);
 const key=await webcrypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']);
 // deviceSave persists the non-extractable key alongside deviceSeal's ciphertext.
 const oldDevice={key,...await old.DPV9.deviceSeal(uid,data,key)};
 const nextDevice={key,...await next.DPV9.deviceSeal(uid,data,key)};
 assert.deepEqual(structuredClone(await next.DPV9.deviceOpen(uid,oldDevice)),data);
 assert.deepEqual(structuredClone(await old.DPV9.deviceOpen(uid,nextDevice)),data);
 await assert.rejects(next.DPV9.deviceOpen('other-user',oldDevice));
 await assert.rejects(old.DPV9.deviceOpen('other-user',nextDevice));
});
