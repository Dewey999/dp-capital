const test=require('node:test'),assert=require('node:assert/strict');
const source=require('node:fs').readFileSync('assets/js/market-intelligence.js','utf8');
const code=source.slice(source.indexOf('let grokEpoch='),source.indexOf('function arSyncOwner()'));
function setup(paused=false,db=null){
 const elements={},calls=[],reports=[],storage=new Map();
 const state={ticker:'ABC',allow:true,user:true,provider:'grok',selection:'grok',shown:0,uid:1};
 const $=id=>elements[id]??=(id==='grokConfirmDialog'?{
  open:false,returnValue:'cancel',showModal(){this.open=true;state.shown++;state.prompt=$('grokConfirmWarning').textContent+' '+$('grokConfirmTiming').textContent},
  addEventListener(event,listener){assert.equal(event,'close');this.listener=listener;if(!state.manual)queueMicrotask(()=>this.close(state.allow?'confirm':'cancel'));},
  close(value){if(!this.open)return;this.open=false;this.returnValue=value;const listener=this.listener;this.listener=null;listener();}
 }:{replaceChildren(){},append(){}});
 const mocks={dpVaultEligible:()=>false,grokChecking:false,grokConnection:'',dpVaultBusy:false,dpVaultUsing:p=>p==="grok"&&state.saved===true,grokStorageUI:()=>{},arHistoryUI:()=>{},arUsesGrok:()=>!paused&&state.selection==='grok',v122Mode:'research',arOwner:1,dataRef:db,arHistoryKey:t=>t,arValidSaved:(p,t)=>p.snapshot.ticker===t,Option:function(){},location:{search:paused?'':'?grokTrial=1'},document:{createElement:()=>({childNodes:[]})},$,txt:(id,t)=>$(id).textContent=t,arSyncOwner:()=>state.uid,sameUser:uid=>state.user&&state.uid===uid,localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},
  arContext:()=>({ticker:state.ticker}),confirm:msg=>{state.prompt=msg;return state.allow;},dpCredentialGeneration:1,
  dpAlpacaGeneration:1,arAcquireReference:async()=>({price:12}),money:String,
  arReferenceMatches:()=>true,arRenderReport:(...args)=>reports.push(args),
  dpApi:async(path,options,active)=>{
   assert.ok(active());
   if(JSON.parse(options.body).checkOnly){
    assert.deepEqual(JSON.parse(options.body),state.saved&&!$('grokKey').value?{checkOnly:true,useSavedCredentials:true}:{checkOnly:true});
    return {ok:!state.old,json:async()=>({grokVersion:4,stream:true,billing:true,models:state.legacy?undefined:['grok-4.3','grok-4.7']})};
   }
   calls.push([path,JSON.parse(options.body)]);
   if(state.timeout)return {ok:false,status:504,json:async()=>({code:'GROK_TIMEOUT'})};
   const encoder=new TextEncoder();
   const events=[{stage:'accepted'},{stage:'search',count:3},{stage:'writing'}];
   if(!state.cut)events.push(state.code?{code:state.code}:{result:{provider:state.provider,model:state.returned||JSON.parse(options.body).model,report:{},referenceQuote:{price:12,symbol:'ABC'},asOf:new Date().toISOString(),usage:{cost_in_usd_ticks:1234567890}}});
   return new Response(new ReadableStream({start(controller){
    for(const event of events){
     const bytes=encoder.encode(JSON.stringify(event)+'\n');
     controller.enqueue(bytes.slice(0,6));controller.enqueue(bytes.slice(6));
    }
    controller.close();
   }}));
  }};
 const helpers=new Function(...Object.keys(mocks),code+';return {status:()=>grokConnection,grokCost,grokRows,grokStopHistory,grokOpen,grokRemove,grokRefresh,changeCredential:()=>{dpCredentialGeneration++},switchTab:()=>{v122Mode="tech"},setHistory:(ready,rows=[])=>{grokHistory={uid:arSyncOwner(),ticker:arContext().ticker,ready,rows,ref:{off(){}}}}}')( ...Object.values(mocks));
 $('grokKey').value='xai-synthetic-test-key';
 return {helpers,state,calls,reports,storage,$,run:$('grokRun').onclick};
}
test('Grok requires confirmation and sends only its own credentials',async()=>{
 const {state,calls,reports,run,$}=setup();
 state.allow=false;await run();assert.equal(calls.length,0);
 state.allow=true;await Promise.all([run(),run()]);
 assert.deepEqual(calls,[['grok-research',{grokKey:'xai-synthetic-test-key',model:'grok-4.3',explicitResearch:true,streamTrial:true,context:{ticker:'ABC'},referenceQuote:{price:12}}]]);
 assert.equal(reports.length,1);assert.equal(reports[0][2],'Grok');
 $('grokKey').value='';$('grokKey').oninput();assert.equal($('grokKey').value,'');
});
test('in-app Grok confirmation waits for explicit acceptance, prevents double dialogs, and never reuses consent',async()=>{
 const {state,calls,run,$}=setup();state.manual=true;
 const pending=run();assert.equal(state.shown,1);assert.equal(calls.length,0);
 assert.match($('grokConfirmTitle').textContent,/ABC/);
 assert.match($('grokConfirmTiming').textContent,/^Grok 4\.3 · Economy\.$/);
 await run();assert.equal(state.shown,1);assert.equal(calls.length,0);
 $('grokConfirmDialog').close('cancel');await pending;assert.equal(calls.length,0);
 const confirmed=run();assert.equal(state.shown,2);$('grokConfirmDialog').close('confirm');await confirmed;
 assert.equal(calls.length,1);
 const reopened=run();assert.equal(state.shown,3);$('grokConfirmDialog').close('cancel');await reopened;
 assert.equal(calls.length,1);
});
test('opt-out is explicit, per account and per model; duplicate and unavailable history still warn',async()=>{
 const h=setup();h.state.manual=true;h.state.old=true;
 const key='dp-grok-warning-off:1:grok-4.3';
 // Prime the selection, then provide an empty, verified history for routine reminders.
 let pending=h.run();h.$('grokConfirmDialog').close('cancel');await pending;
 h.helpers.setHistory(true);
 pending=h.run();h.$('grokConfirmSkip').checked=true;h.$('grokConfirmDialog').close('cancel');await pending;
 assert.equal(h.storage.has(key),false);
 pending=h.run();h.$('grokConfirmSkip').checked=true;h.$('grokConfirmDialog').close('confirm');await pending;
 assert.equal(h.storage.get(key),'1');
 const shown=h.state.shown;await h.run();assert.equal(h.state.shown,shown);
 h.$('grokModel').value='grok-4.7';pending=h.run();assert.equal(h.state.shown,shown+1);h.$('grokConfirmDialog').close('cancel');await pending;
 h.$('grokModel').value='grok-4.3';h.state.uid=2;pending=h.run();assert.equal(h.state.shown,shown+2);h.$('grokConfirmDialog').close('cancel');await pending;
 h.state.uid=1;h.helpers.setHistory(false);pending=h.run();assert.match(h.state.prompt,/Saved reports unavailable/);h.$('grokConfirmDialog').close('cancel');await pending;
 h.helpers.setHistory(true,[['r1',{snapshot:{ticker:'ABC'},result:{model:'grok-4.3',asOf:new Date().toISOString()}}]]);
 pending=h.run();assert.match(h.state.prompt,/Recent report available in Saved reports/);h.$('grokConfirmSkip').checked=false;h.$('grokConfirmDialog').close('confirm');await pending;
 assert.equal(h.storage.get(key),'0');
 assert.equal(h.calls.length,0); // mock capability check always rejects before a paid call
});
test('in-app Grok consent is invalidated if context, provider, key, model, account or credential generation changes',async()=>{
 const changes=[
  h=>{h.state.ticker='XYZ'},h=>{h.state.selection='claude'},h=>{h.state.user=false},
  h=>{h.$('grokKey').value='xai-changed-test-key'},h=>{h.$('grokModel').value='grok-4.7'},
  h=>{h.helpers.changeCredential()},h=>{h.helpers.switchTab()},
  h=>{h.state.saved=true;h.$('grokKey').value=''}
 ];
 for(const change of changes){
  const h=setup();h.state.manual=true;const pending=h.run();h.$('grokConfirmSkip').checked=true;change(h);h.$('grokConfirmDialog').close('confirm');await pending;assert.equal(h.calls.length,0);assert.equal(h.storage.size,0);
 }
});
test('ticker reset dismisses the pending Grok confirmation without requesting research',async()=>{
 const h=setup();h.state.manual=true;
 const pending=h.run();h.state.ticker='XYZ';h.helpers.grokRefresh({ticker:'XYZ'});await pending;
 assert.equal(h.$('grokConfirmDialog').open,false);assert.equal(h.calls.length,0);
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
 $('grokKey').value='';$('grokKey').oninput();$('grokKey').value='xai-synthetic-test-key';
 await run();assert.equal(calls.length,1);
 assert.match($('grokStatus').textContent,/paused/);
});

test('Claude selection prevents even a direct click from calling the API',async()=>{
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

test('Grok charge uses exact ticks and never estimates missing cost',()=>{
 const {helpers:{grokCost}}=setup();
 assert.equal(grokCost({cost_in_usd_ticks:1234567890}),'$0.123456789');
 assert.equal(grokCost({cost_in_usd_ticks:1}),'$0.0000000001');
 assert.equal(grokCost({cost_in_usd_ticks:0}),'$0.00');
 assert.equal(grokCost({}),'Cost unavailable');
});
test('history isolates providers, retains 20 per ticker and warns before another purchase',async()=>{
 let node={},listener,path=[];
 const db={child(k){path.push(k);return this;},on(_,fn){listener=fn;fn({val:()=>node});},off(){listener=null;},
  async transaction(fn){node=fn(node);listener({val:()=>node});return {committed:true,snapshot:this};},
  exists(){return true;},async remove(){node={};listener({val:()=>node});}};
 const {state,run,calls,reports,$,helpers}=setup(false,db);
 await run();
 assert.deepEqual(path.slice(0,2),['grokResearchHistory','ABC']);
 assert.ok(!JSON.stringify(node).includes('xai-synthetic'));
 assert.match($('grokStatus').textContent,/\$0.123456789/);
 const id=Object.keys(node.reports)[0],p=node.reports[id];
 const rows={};
 for(let i=0;i<22;i++)rows['r'+i]=p;
 assert.equal(helpers.grokRows({reports:rows},'ABC').length,20);
 assert.equal(helpers.grokRows(node,'XYZ').length,0);
 assert.equal(helpers.grokRows({reports:{rx:{...p,result:{...p.result,provider:'claude'}}}},'ABC').length,0);
 state.allow=false;await run();assert.match(state.prompt,/Recent report available in Saved reports/);
 $('grokKey').value='';
 assert.ok(helpers.grokOpen(id));
 assert.equal(reports.length,2);assert.equal(calls.length,1);
 assert.match($('grokStatus').textContent,/Historical/);
 state.allow=true;await helpers.grokRemove();assert.deepEqual(node,{});
 helpers.grokStopHistory();assert.equal(listener,null);
});

test('Economy never falls back to 4.7 on the old backend',async()=>{
 const {state,run,calls,$,reports}=setup();
 state.legacy=true;await run();
 assert.equal(calls.length,0);
 assert.match($('grokStatus').textContent,/No paid request sent/);
 $('grokModel').value='grok-4.7';await run();
 assert.equal(calls.length,1);
 assert.equal(calls[0][1].model,'grok-4.7');
 assert.match(state.prompt,/Grok 4\.7/);
 assert.equal(reports.length,1);
});
test('reject mismatched report models and never retry',async()=>{
 const {state,run,calls,reports}=setup();
 state.returned='grok-4.7';await run();
 assert.equal(reports.length,0);assert.equal(calls.length,1);
 assert.match(state.prompt,/Grok 4\.3/);
});

test('account research uses only the saved flag and a session key overrides it',async()=>{
 const {state,run,calls,$}=setup();
 state.saved=true;$('grokKey').value='';
 await run();
 assert.equal(calls[0][1].useSavedCredentials,true);
 assert.ok(!('grokKey' in calls[0][1]));
 $('grokKey').value='xai-synthetic-example';await run();
 assert.ok(!('useSavedCredentials' in calls[1][1]));
});

test('Grok status requires successful research and resets on credential changes',async()=>{
 const {helpers,run,$,state}=setup();

 assert.equal(helpers.status(),'');
 await run();
 assert.equal(helpers.status(),'grok-4.3');
 $('grokKey').oninput();
 assert.equal(helpers.status(),'');
 state.timeout=true;await run();
 assert.equal(helpers.status(),'error');
});
