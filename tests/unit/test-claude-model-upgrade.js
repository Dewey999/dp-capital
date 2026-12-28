'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'../..');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const source=fs.readFileSync(path.join(root,'assets/js/market-intelligence.js'),'utf8');
const selector=html.match(/<select id="v122Model">([\s\S]*?)<\/select>/)[1];
const catalog=source.match(/const arModels=(\{[^;]+\});/)[1];
const modelMap=JSON.parse(catalog.replace(',.1,.5',',0.1,0.5'));
const chunk=source.slice(source.indexOf('let arVerifiedModel='),source.indexOf('let v122Mode='));
const models=['claude-haiku-5-5','claude-sonnet-5-6','claude-opus-5-6'];
function stored(initial={}){
 const map=new Map(Object.entries(initial));return {map,getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)};
}
test('picker contains only current model IDs; catalog retains historical labels and prices',()=>{
 const ids=[...selector.matchAll(/value="([^"]+)"/g)].map(m=>m[1]);
 assert.deepEqual(ids,models);
 const toolbar=html.match(/<select aria-label="Claude model" id="claudeModel"[^>]*>([\s\S]*?)<\/select>/)[1];
 assert.deepEqual([...toolbar.matchAll(/value="([^"]+)"/g)].map(m=>m[1]),models);
 assert.deepEqual(new Function(chunk+'return arCurrentModels;')(),models);
 assert.deepEqual(modelMap['claude-sonnet-5-6'],['Sonnet 5.6',2,10]);
 assert.deepEqual(modelMap['claude-opus-5-6'],['Opus 5.6',4,20]);
 assert.deepEqual(modelMap['claude-sonnet-5-5'],['Sonnet 5.5',2,10]);
 assert.deepEqual(modelMap['claude-opus-5-5'],['Opus 5.5',4,20]);
 assert.match(source,/\$\('v122Model'\)\.value=arLoadModel\(uid\)/);
});
test('saved preferences migrate idempotently, remain per account, and default safely',()=>{
 const prefix='dp-research-model:',storage=stored({[prefix+'a']:'claude-sonnet-5-5',[prefix+'b']:'claude-opus-5-5',[prefix+'c']:'claude-haiku-5-5',[prefix+'bad']:'__proto__',[prefix+'null']:'claude-opus-5-5'});
 const load=new Function('localStorage',chunk+'return arLoadModel;')(storage);
 assert.equal(load('a'),models[1]);assert.equal(storage.map.get(prefix+'a'),models[1]);assert.equal(load('a'),models[1]);
 assert.equal(storage.map.get(prefix+'b'),'claude-opus-5-5');
 assert.equal(load('b'),models[2]);assert.equal(storage.map.get(prefix+'b'),models[2]);
 assert.equal(load('c'),models[0]);assert.equal(load('bad'),models[0]);assert.equal(load('missing'),models[0]);assert.equal(load(null),models[0]);
 assert.equal(storage.map.get(prefix+'null'),'claude-opus-5-5');assert.equal(storage.map.has(prefix+'missing'),false);
});
test('unavailable or read-only storage never prevents current model selection',()=>{
 const load=storage=>new Function('localStorage',chunk+'return arLoadModel;')(storage);
 assert.equal(load({getItem(){throw Error('blocked')}})('a'),models[0]);
 assert.equal(load({getItem(){return 'claude-opus-5-5'},setItem(){throw Error('blocked')}})('a'),models[2]);
});
test('model costs preserve historical reports and apply the same published 5.6 rates',()=>{
 const fn=new Function('arModels',source.match(/function arEstimate\(result\).*?\n/)[0]+'return arEstimate;')(modelMap);
 const usage={input_tokens:100000,output_tokens:10000,web_search_requests:4};
 for(const m of ['sonnet','opus']) {
   const old=fn({model:'claude-'+m+'-5-5',usage}),next=fn({model:'claude-'+m+'-5-6',usage});
   assert.equal(old,next);assert.ok(old>0);
 }
 assert.equal(fn({model:'unknown',usage}),null);
});
test('Opus retention disclosure and coordinated cache-busting',()=>{
 let message='';
 const get=new Function('$','txt',chunk+'return arModelCost;')(()=>({value:models[2]}),(_,v)=>message=v);
 get();assert.match(message,/30-day data retention/);assert.match(message,/zero data retention/);assert.doesNotMatch(message,/Select Opus 5.5/);
 assert.equal((html.match(/market-intelligence\.js\?v=quotes-only-claude-reference-2/g)||[]).length,2);
 assert.match(html,/id="arConfirmModelNotice" hidden/);
});
function confirmation(initial={}){
 const storage=stored(initial),context={ticker:'TEST',dte:4},nodes={},state={uid:'a',model:models[2],shown:0};
 const $=id=>nodes[id]??=(id==='v122Model'?{get value(){return state.model;}}:id==='arConfirmDialog'?{addEventListener(_,fn){this.close=fn},showModal(){state.shown++}}:{});
 const block=source.slice(source.indexOf('function arWarningOff('),source.indexOf("$('arRun').onclick="));
 const confirm=new Function('$','txt','localStorage','sameUser','arContext',chunk+"let arKey='mock',arBusy=false,arChecking=false;"+block+'return arConfirmPaid;')($,(id,v)=>$(id).textContent=v,storage,uid=>uid===state.uid,()=>context);
 const finish=accepted=>{const d=$('arConfirmDialog');d.returnValue=accepted?'confirm':'cancel';d.close()};
 return {storage,context,state,confirm,finish,$};
}
test('Opus disclosure cannot be bypassed by saved skip-warning; cancellation does not acknowledge',async()=>{
 const h=confirmation({'dp-research-warning-off:a':'1'});
 let pending=h.confirm('a',h.context);assert.equal(h.state.shown,1);assert.match(h.$('arConfirmModelNotice').textContent,/30-day data retention/);
 h.finish(false);assert.equal(await pending,false);assert.equal(h.storage.map.has('dp-research-opus56-ack:a'),false);
 pending=h.confirm('a',h.context);h.finish(true);assert.equal(await pending,true);assert.equal(h.storage.map.get('dp-research-opus56-ack:a'),'1');
 assert.equal(await h.confirm('a',h.context),true);assert.equal(h.state.shown,2);
});
test('acknowledgment is per account and stale or switched models cannot confirm',async()=>{
 const h=confirmation({'dp-research-warning-off:a':'1','dp-research-opus56-ack:a':'1','dp-research-warning-off:b':'1'});
 h.state.uid='b';let pending=h.confirm('b',h.context);assert.equal(h.state.shown,1);h.state.model=models[1];h.finish(true);assert.equal(await pending,false);assert.equal(h.storage.map.has('dp-research-opus56-ack:b'),false);
 h.state.model=models[2];pending=h.confirm('b',h.context);h.state.uid='a';h.finish(true);assert.equal(await pending,false);assert.equal(h.storage.map.has('dp-research-opus56-ack:b'),false);
});
