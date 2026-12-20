'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const source=require('./read-dashboard.cjs')();
const start=source.indexOf('function arStrikeCard('),end=source.indexOf('function arDraw()',start);
assert.ok(start>=0&&end>start);
const node=(tag,text,cls)=>({tag,text,cls,children:[],append(...items){this.children.push(...items);}});
const render=new Function('arE','money',source.slice(start,end)+';return arStrikeCard;')(node,x=>'$'+x.toFixed(2));
const snap={ticker:'TEST',dte:4,expiration:'2026-12-24'};
const report=()=>({quote:{price:100},strikeLevels:{dte:4,expiration:'2026-12-24',put:{conservative:90,balanced:95,aggressive:98},call:{conservative:110,balanced:105,aggressive:102}}});
const cells=(card,side)=>card.children[1].children[side].children[1].children;
const prices=(card,side)=>cells(card,side).map(x=>x.children[1].text);
test('Claude strike cards show six exact prices and signed reference distances',()=>{
 const card=render(snap,report());
 assert.deepEqual(prices(card,0),['$90.00','$95.00','$98.00']);
 assert.deepEqual(prices(card,1),['$110.00','$105.00','$102.00']);
 assert.equal(cells(card,0)[0].children[2].text,'-10.00%');
 assert.equal(cells(card,1)[0].children[2].text,'+10.00%');
 assert.match(card.children[2].text,/2026-12-24 · 4 DTE · Reference \$100.00/);
 assert.match(source,/host.append\(more\);\s+const strikeCard=arStrikeCard\(s,r\);if\(strikeCard\)host.append\(strikeCard\);\s+const digest=/);
});
test('legacy saved, partial and mismatched-expiry reports retain original rendering',()=>{
 assert.equal(render(snap,{quote:{price:100}}),null);
 assert.equal(render(snap,{...report(),partial:true}),null);
 assert.equal(render({...snap,expiration:'2026-12-31'},report()),null);
 assert.equal(render({...snap,dte:null},report()),null);
});
test('bad, duplicate and unordered prices are not silently fixed',()=>{
 const r=report();
 r.strikeLevels.put={conservative:99,balanced:95,aggressive:98};
 r.strikeLevels.call={conservative:110,balanced:'105',aggressive:100};
 const card=render(snap,r);
 assert.deepEqual(prices(card,0),['—','—','—']);
 assert.deepEqual(prices(card,1),['$110.00','—','—']);
 r.strikeLevels.put={conservative:90,aggressive:90};
 assert.deepEqual(prices(render(snap,r),0),['—','—','—']);
 assert.deepEqual(prices(render(snap,{...r,quote:null}),1),['—','—','—']);
});
