'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const source=require('./read-dashboard.cjs')();
const start=source.indexOf('function arHeaderRender('),end=source.indexOf('function arDraw()',start);
assert.ok(start>=0&&end>start);
const ids=['arIdentity','arStamp','arUsage','arOutlook','arRisk','arReference','arSummary'];
function render(p){
 const nodes=Object.fromEntries(ids.map(id=>[id,{textContent:'',dataset:{},hidden:true}]));
 const fn=new Function('txt','$','arEstimate','arModelName','money',source.slice(start,end)+';return arHeaderRender;')((id,v)=>nodes[id].textContent=v,id=>nodes[id],r=>r.cost??null,m=>m,v=>'$'+v.toFixed(2));
 fn(p);return nodes;
}
test('compact header retains report identity, date, model, duration, cost, outlook and risk',()=>{
 const n=render({snapshot:{ticker:'TEST',dte:4},durationMs:25300,result:{asOf:'2026-12-20T20:14:59Z',model:'Sonnet 5.5',cost:.1366,report:{outlook:'Bullish pullback',risk:'High',quote:{price:154}}}});
 assert.equal(n.arIdentity.textContent,'TEST · 4 DTE');
 assert.match(n.arStamp.textContent,/Researched .*Sonnet 5.5/);
 assert.equal(n.arUsage.textContent,'25.3 s · Est. $0.1366');
 assert.equal(n.arOutlook.dataset.tone,'positive');assert.equal(n.arRisk.textContent,'Risk: High');assert.equal(n.arRisk.dataset.tone,'warning');
 assert.match(n.arReference.textContent,/\$154.00/);assert.equal(n.arSummary.hidden,false);
});
test('legacy and unavailable metadata are labeled without inventing values',()=>{
 const n=render({snapshot:{ticker:'TEST'},result:{model:'Legacy',asOf:'2026-12-20T20:14:59Z',report:{outlook:'Bearish',risk:'Unknown'}}});
 assert.equal(n.arIdentity.textContent,'TEST');assert.equal(n.arUsage.textContent,'Cost unavailable');
 assert.match(n.arReference.textContent,/reference price unavailable/);assert.equal(n.arOutlook.dataset.tone,'negative');
 assert.equal(n.arRisk.dataset.tone,'neutral');
});
test('single summary houses metadata and freshness; clearing reports hides the summary',()=>{
 const s=require('node:fs').readFileSync(require('node:path').join(__dirname,'../../index.html'),'utf8');
 for(const id of ids.concat(['arFresh']))assert.equal((s.match(new RegExp('id="'+id+'"','g'))||[]).length,1,id);
 assert.match(s,/id="arSummary"[\s\S]*?id="arFresh"[\s\S]*?id="arReference"/);
 assert.doesNotMatch(source,/arE\('div',null,'arStatusLine'\)/);
 assert.match(source,/txt\('arStamp',''\);txt\('arUsage',''\);\$\('arSummary'\).hidden=true/);
});
