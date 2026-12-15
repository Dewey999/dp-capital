const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'../..');
const read=name=>fs.readFileSync(path.join(root,name),'utf8');
const journal=read('assets/js/journal.js'),market=read('assets/js/market-intelligence.js');
function section(src,start,end){
 const a=src.indexOf(start),b=src.indexOf(end,a+start.length);
 assert.ok(a>=0&&b>a,'source section not found');
 return src.slice(a,b);
}
test('hidden journal defers cloud rendering until visible and authorized',()=>{
 const code=section(journal,'function dpFlushJournalRender(){','let manualYears');
 const api=new Function('let authorized=true,activeUid="u",dpCloudRenderPending=true,calls=0;const auth={currentUser:{uid:"u"}},shell={hidden:true},document={hidden:false,querySelector:()=>shell};function render(){calls++;}'+code+'return {flush:dpFlushJournalRender,shell,document,auth,dirty:()=>{dpCloudRenderPending=true},pending:()=>dpCloudRenderPending,calls:()=>calls};')();
 assert.equal(api.flush(),false);assert.equal(api.pending(),true);
 api.shell.hidden=false;api.document.hidden=true;
 assert.equal(api.flush(),false);
 api.document.hidden=false;api.auth.currentUser.uid='other';
 assert.equal(api.flush(),false);
 api.auth.currentUser.uid='u';
 assert.equal(api.flush(),true);assert.equal(api.calls(),1);
 assert.equal(api.flush(),false);
 api.dirty();assert.equal(api.flush(),true);assert.equal(api.calls(),2);
});
test('cached history crossing a session boundary refreshes ordinary path before recovery',async()=>{
 const code=section(market,'async function dpResolveStructuralHistory(','// END structural history recovery');
 const resolve=new Function('const dpExchange={expectedCompleted:()=>["2026-12-14"]};function dpHistoryValidation(h){return h?.valid?null:"stale"};function dpVerifiedHistoryResponse(){throw Error("unexpected recovery")};'+code+'return dpResolveStructuralHistory')();
 const calls=[],fresh={ticker:'TEST',bars:[{date:'2026-12-14'}],valid:true};
 const load=async shadow=>{calls.push(shadow);return fresh;};
 const audits=[];
 assert.equal(await resolve('TEST',null,()=>true,load,{ticker:'TEST',bars:[{date:'2026-12-11'}],valid:false},'sip',()=>10,a=>audits.push(a)),fresh);
 assert.deepEqual(calls,[false]);assert.deepEqual(audits,[{ordinary:'passed',retry:'not needed'}]);
 calls.length=0;
 assert.equal(await resolve('TEST',null,()=>true,load,fresh,'sip',()=>10),fresh);
 assert.deepEqual(calls,[]);
});
test('failed ordinary and recovery HTTP statuses remain observable',async()=>{
 const code=section(market,'async function dpResolveStructuralHistory(','// END structural history recovery');
 const resolve=new Function('function dpHistoryValidation(h){return "missing"};'+code+'return dpResolveStructuralHistory')();
 const audit=[];
 const load=async shadow=>{const e=Error('unavailable');e.httpStatus=shadow?502:503;throw e;};
 await assert.rejects(resolve('TEST',null,()=>true,load,null,'sip',()=>10,a=>audit.push(a)),/unavailable/);
 assert.deepEqual(audit,[{ordinary:'missing',retry:'unavailable',ordinaryHttpStatus:503,retryHttpStatus:502}]);
});

test('current-session integrity failures go directly to verified recovery without replacing ordinary history',async()=>{
 const code=section(market,'async function dpResolveStructuralHistory(','// END structural history recovery');
 const resolve=new Function('const dpExchange={expectedCompleted:()=>["2026-12-14"],closeTime:()=>1};function dpHistoryValidation(){return "discontinuity"};function dpVerifiedHistoryResponse(){return null};'+code+'return dpResolveStructuralHistory')();
 const calls=[],old={ticker:'TEST',bars:[{date:'2026-12-14'}]};
 const result=await resolve('TEST',null,()=>true,async shadow=>{calls.push(shadow);return {ticker:'OTHER',bars:[]};},old,'sip',()=>10);
 assert.equal(result,old);assert.deepEqual(calls,[true]);
});
