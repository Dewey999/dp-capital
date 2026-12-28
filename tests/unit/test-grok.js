const test=require('node:test'),assert=require('node:assert/strict');
const source=require('node:fs').readFileSync('assets/js/market-intelligence.js','utf8');
const code=source.slice(source.indexOf('let grokEpoch='),source.indexOf('function arSyncOwner()'));
function setup(paused=false){
 const elements={},calls=[],reports=[];
 const $=id=>elements[id]??={replaceChildren(){}};
 const state={ticker:'ABC',allow:true,user:true,provider:'grok'};
 const mocks={location:{search:paused?'':'?grokTrial=1'},document:{createElement:()=>({childNodes:[]})},$,txt:(id,t)=>$(id).textContent=t,arSyncOwner:()=>1,sameUser:()=>state.user,
  arContext:()=>({ticker:state.ticker}),confirm:()=>state.allow,dpCredentialGeneration:1,
  dpAlpacaGeneration:1,arAcquireReference:async()=>({price:12}),money:String,
  arReferenceMatches:()=>true,arRenderReport:(...args)=>reports.push(args),
  dpApi:async(path,options,active)=>{
   assert.ok(active());
   if(JSON.parse(options.body).checkOnly){
    assert.deepEqual(JSON.parse(options.body),{checkOnly:true});
    return {ok:!state.old,json:async()=>({grokVersion:3,stream:true})};
   }
   calls.push([path,JSON.parse(options.body)]);
   if(state.timeout)return {ok:false,status:504,json:async()=>({code:'GROK_TIMEOUT'})};
   const encoder=new TextEncoder();
   const events=[{stage:'accepted'},{stage:'search',count:3},{stage:'writing'}];
   if(!state.cut)events.push(state.code?{code:state.code}:{result:{provider:state.provider,model:'grok-4.7',report:{}}});
   return new Response(new ReadableStream({start(controller){
    for(const event of events){
     const bytes=encoder.encode(JSON.stringify(event)+'\n');
     controller.enqueue(bytes.slice(0,6));controller.enqueue(bytes.slice(6));
    }
    controller.close();
   }}));
  }};
 new Function(...Object.keys(mocks),code)(...Object.values(mocks));
 $('grokKey').value='xai-synthetic-test-key';
 return {state,calls,reports,$,run:$('grokRun').onclick};
}
test('Grok requires confirmation and sends only its own credentials',async()=>{
 const {state,calls,reports,run,$}=setup();
 state.allow=false;await run();assert.equal(calls.length,0);
 state.allow=true;await Promise.all([run(),run()]);
 assert.deepEqual(calls,[['grok-research',{grokKey:'xai-synthetic-test-key',model:'grok-4.7',explicitResearch:true,streamTrial:true,context:{ticker:'ABC'},referenceQuote:{price:12}}]]);
 assert.equal(reports.length,1);assert.equal(reports[0][2],'Grok');
 $('grokClear').onclick();assert.equal($('grokKey').value,'');
});
test('Grok rejects stale selections, account changes and Claude responses',async()=>{
 for(const change of [{ticker:'XYZ'},{user:false},{provider:'claude'}]){
  const {state,run,reports}=setup();
  const pending=run();Object.assign(state,change);await pending;
  assert.equal(reports.length,0);
 }
});

test('old backend never receives key or paid request',async()=>{
 const {state,run,calls,$}=setup();
 state.old=true;await run();assert.equal(calls.length,0);
 assert.match($('grokStatus').textContent,/No paid request sent/);
});
test('timeout warns and blocks another paid run even after clear',async()=>{
 const {state,run,calls,$}=setup();
 state.timeout=true;await run();
 assert.match($('grokStatus').textContent,/timed out.*Charges may apply/);
 $('grokClear').onclick();$('grokKey').value='xai-synthetic-test-key';
 await run();assert.equal(calls.length,1);
 assert.match($('grokStatus').textContent,/paused/);
});

test('production pause prevents even a direct click from calling the API',async()=>{
 const {run,calls,reports}=setup(true);
 await run();assert.deepEqual(calls,[]);assert.deepEqual(reports,[]);
});

test('incomplete streams and rejected price echoes cannot trigger a second purchase',async()=>{
 for(const failure of [{cut:true},{code:'GROK_REFERENCE'}]){
  const {state,run,calls,reports,$}=setup();
  Object.assign(state,failure);await run();
  assert.match($('grokStatus').textContent,/Charges may apply/);
  await run();assert.equal(calls.length,1);assert.deepEqual(reports,[]);
 }
});
