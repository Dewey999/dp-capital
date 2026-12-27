const test=require('node:test'),assert=require('node:assert/strict');
const source=require('node:fs').readFileSync('assets/js/market-intelligence.js','utf8');
const code=source.slice(source.indexOf('let grokEpoch='),source.indexOf('function arSyncOwner()'));
function setup(){
 const elements={},calls=[],reports=[];
 const $=id=>elements[id]??={replaceChildren(){}};
 const state={ticker:'ABC',allow:true,user:true,provider:'grok'};
 const mocks={$,txt:(id,t)=>$(id).textContent=t,arSyncOwner:()=>1,sameUser:()=>state.user,
  arContext:()=>({ticker:state.ticker}),confirm:()=>state.allow,dpCredentialGeneration:1,
  dpAlpacaGeneration:1,arAcquireReference:async()=>({price:12}),money:String,
  arReferenceMatches:()=>true,arRenderReport:(...args)=>reports.push(args),
  dpApi:async(path,options,active)=>{
   assert.ok(active());
   calls.push([path,JSON.parse(options.body)]);
   return {ok:true,json:async()=>({provider:state.provider,model:'grok-4.7',report:{}})};
  }};
 new Function(...Object.keys(mocks),code)(...Object.values(mocks));
 $('grokKey').value='xai-synthetic-test-key';
 return {state,calls,reports,$,run:$('grokRun').onclick};
}
test('Grok requires confirmation and sends only its own credentials',async()=>{
 const {state,calls,reports,run,$}=setup();
 state.allow=false;await run();assert.equal(calls.length,0);
 state.allow=true;await Promise.all([run(),run()]);
 assert.deepEqual(calls,[['grok-research',{grokKey:'xai-synthetic-test-key',model:'grok-4.7',explicitResearch:true,context:{ticker:'ABC'},referenceQuote:{price:12}}]]);
 assert.equal(reports[0][0],$('grokContent'));assert.equal(reports[0][2],'Grok');
 $('grokClear').onclick();assert.equal($('grokKey').value,'');
});
test('Grok rejects stale selections, account changes and Claude responses',async()=>{
 for(const change of [{ticker:'XYZ'},{user:false},{provider:'claude'}]){
  const {state,run,reports}=setup();
  const pending=run();Object.assign(state,change);await pending;
  assert.equal(reports.length,0);
 }
});
