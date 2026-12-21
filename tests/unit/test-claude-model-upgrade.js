'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'../..');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const source=fs.readFileSync(path.join(root,'assets/js/market-intelligence.js'),'utf8');
const selector=html.match(/<select id="v122Model">([\s\S]*?)<\/select>/)[1];
const catalog=source.match(/const arModels=(\{[^;]+\});/)[1];
const modelMap=JSON.parse(catalog.replace(',.1,.5',',0.1,0.5'));
test('new model picker and prices match supported model IDs; legacy preferences remain available',()=>{
 const ids=[...selector.matchAll(/value="([^"]+)"/g)].map(m=>m[1]);
 assert.deepEqual(ids,['claude-haiku-5-5','claude-sonnet-5-6','claude-opus-5-6','claude-sonnet-5-5','claude-opus-5-5']);
 assert.deepEqual([...ids].sort(),Object.keys(modelMap).sort());
 assert.deepEqual(modelMap['claude-sonnet-5-6'],['Sonnet 5.6',2,10]);
 assert.deepEqual(modelMap['claude-opus-5-6'],['Opus 5.6',4,20]);
 assert.match(source,/Object.hasOwn\(arModels,saved\)/);
 assert.match(source,/let model='claude-haiku-5-5'/);
});
test('model costs preserve historical reports and apply the same published 5.6 rates',()=>{
 const fn=new Function('arModels',source.match(/function arEstimate\(result\).*?\n/)[0]+'return arEstimate;')(modelMap);
 const usage={input_tokens:100000,output_tokens:10000,web_search_requests:4};
 for(const m of ['sonnet','opus']) {
   const old=fn({model:'claude-'+m+'-5-5',usage}),next=fn({model:'claude-'+m+'-5-6',usage});
   assert.equal(old,next);
   assert.ok(old>0);
 }
 assert.equal(fn({model:'unknown',usage}),null);
});
test('Opus retention disclosure and coordinated cache-busting',()=>{
 const chunk=source.slice(source.indexOf('let arVerifiedModel='),source.indexOf('let v122Mode='));
 let message='';
 const get=new Function('$','txt',chunk+'return arModelCost;')(()=>({value:'claude-opus-5-6'}),(_,v)=>message=v);
 get();assert.match(message,/30-day retention/);assert.match(message,/zero data retention/);
 assert.equal((html.match(/market-intelligence\.js\?v=claude56-1/g)||[]).length,2);
});
