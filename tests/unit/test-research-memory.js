'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const source=require('node:fs').readFileSync(require.resolve('../../assets/js/market-intelligence.js'),'utf8');
const cache=source.slice(source.indexOf('let arCache='),source.indexOf('function arHistoryStop('));
function setup(storage){
 return new Function('localStorage',`
  let arOwner='A',activeUid='A',authorized=true;
  const window={},sameUser=uid=>authorized&&uid===activeUid;
  ${cache}
  return {remember:arRememberReport,label:window.dpSavedResearchInfo,dates:arCache,
   legacy:arLegacyReports,forget:arForgetLegacy,switchTo(uid){activeUid=arOwner=uid;arResetCache();}};
 `)(storage);
}
const report=ticker=>({snapshot:{ticker},result:{asOf:'2026-12-14T14:00Z',report:{headline:ticker}}});
test('watchlist keeps only the newest 50 timestamps and clears on deletion and account change',()=>{
 const api=setup({});
 for(let i=0;i<51;i++)api.remember('T'+i,report('T'+i));
 assert.equal(api.dates.size,50);
 assert.equal(api.label('T0'),'');
 assert.equal(api.dates.get('T50'),Date.parse(report('T50').result.asOf));
 assert.match(api.label('T50'),/^Saved research/);
 api.remember('T50',null);
 assert.equal(api.label('T50'),'');
 api.switchTo('B');
 assert.equal(api.dates.size,0);
});
test('legacy migration reads once on demand, preserves other reports and isolates owners',()=>{
 const reads=[],writes=[];
 const api=setup({getItem(key){reads.push(key);return JSON.stringify([report(key.endsWith(':A')?'AAA':'BBB'),report('CCC'),{}]);},
  setItem(key,value){writes.push([key,JSON.parse(value)]);}});
 assert.equal(api.legacy('B'),null);
 assert.deepEqual(reads,[]);
 assert.deepEqual(api.legacy('A').get('AAA'),report('AAA'));
 assert.equal(api.legacy('A').size,2);
 api.forget('AAA');
 assert.deepEqual(writes,[['dp-research-v21:A',[report('CCC')]]]);
 api.switchTo('B');
 assert.equal(api.legacy('A'),null);
 assert.deepEqual(reads,['dp-research-v21:A']);
 assert.deepEqual([...api.legacy('B').keys()],['BBB','CCC']);
 assert.equal(reads.length,2);
});
test('a first save before history arrives still migrates the existing report',async()=>{
 const store=source.slice(source.indexOf('async function arStore(')).split('\n')[0];
 let saved;
 const ref={child(){return this;},async transaction(apply){saved=apply(null);return {committed:true};}};
 const legacy=report('AAA'),next=report('AAA');
 next.result.asOf='2026-12-15T14:00Z';
 const save=new Function('dataRef','localStorage',`
  const window={},arOwner='A',sameUser=uid=>uid===arOwner;
  ${cache}
  ${store}
  return arStore;
 `)(ref,{getItem:()=>JSON.stringify([legacy])});
 assert.equal(await save('B',next),false);
 assert.equal(saved,undefined);
 assert.equal(await save('A',next),true);
 assert.deepEqual(Object.values(saved.reports),[next,legacy]);
});
