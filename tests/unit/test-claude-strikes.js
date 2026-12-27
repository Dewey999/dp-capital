'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const source=require('./read-dashboard.cjs')();
const start=source.indexOf('function arStrikeCard('),end=source.indexOf('function arDraw()',start);
assert.ok(start>=0&&end>start);
const helpers=source.slice(source.indexOf('function arDistanceText('),source.indexOf('function arUpdateLiveDistances('));
const node=(tag,text,cls)=>({tag,text,cls,children:[],append(...items){this.children.push(...items);}});
const render=new Function('arE','money',helpers+source.slice(start,end)+';return arStrikeCard;')(node,x=>'$'+x.toFixed(2));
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
 assert.equal(card.children[0].children[1].text,'2026-12-24 · 4 DTE');
 assert.match(card.children[2].text,/Reference \$100.00/);
 assert.match(source,/host.append\(arLevelCards\(levels,modelDisplay,q\)\)/);
 assert.match(source,/const strikeCard=arStrikeCard\(s,r,provider\);if\(strikeCard\)host.append\(strikeCard\);\s+const digest=/);
});
test('legacy saved, partial and mismatched-expiry reports retain original rendering',()=>{
 assert.match(render(snap,{quote:{price:100}}).children[2].text,/No strike prices were saved/);
 assert.deepEqual(prices(render(snap,{...report(),partial:true}),0),['—','—','—']);
 assert.deepEqual(prices(render({...snap,expiration:'2026-12-31'},report()),0),['—','—','—']);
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

test('V2 renders six prices even without a selected reference or with a model-only reference',()=>{
 const r=report();r.strikeLevels.version=2;r.quote=null;
 assert.deepEqual(prices(render(snap,r),0),['$90.00','$95.00','$98.00']);
 assert.match(render(snap,r).children[2].text,/no reference price verified/);
 r.strikeLevels.referencePrice=101;r.strikeLevels.referenceSource='claude-estimate';
 assert.match(render(snap,r).children[2].text,/Claude reference \$101.00/);
});
test('all four tiers and multiple levels remain inside support and resistance panels',()=>{
 const a=source.indexOf('function arLevelCards(');
 const cards=new Function('arE','arRange',helpers+source.slice(a,start)+';return arLevelCards;')(node,z=>z.low+' – '+z.high);
 const levels=[{side:'support',tier:'Immediate',low:90,high:91,sourceLinked:true},{side:'support',tier:'Intermediate',low:85,high:86,sourceLinked:true},{side:'support',tier:'Intermediate',low:82,high:83,sourceLinked:false},{side:'resistance',tier:'Major structural',low:110,high:112,sourceLinked:true}];
 const out=cards(levels,true,{price:100},()=>node('a','Evidence'),z=>z.sourceLinked?'Source linked':'No verified source');
 for(const card of out.children)assert.deepEqual(card.children.slice(1).map(x=>x.children[0].text),['Immediate','Intermediate','Intermediate 2','Major structural']);
 assert.equal(out.children[0].children[2].children.length,3);
 assert.equal(out.children[1].children[1].children[1].text,'—');
 assert.doesNotMatch(source,/arE\('summary','All price levels'\)/);
});

test('compact level cards do not repeat source dates and links; full evidence is retained below',()=>{
 const a=source.indexOf('function arLevelCards(');
 const cards=new Function('arE','arRange',helpers+source.slice(a,start)+';return arLevelCards;')(node,z=>z.low+' – '+z.high);
 const out=cards([{side:'support',tier:'Immediate',low:90,high:91,sourceLinked:true,asOf:'2026-12-18',url:'https://example.test'}],true,{price:100});
 const row=out.children[0].children[1].children[1];
 assert.deepEqual(row.children.map(x=>x.text),['90 – 91','-9.00%']);
 assert.match(source,/priceEvidence.append\(arE\('summary','Price Evidence'\)\)/);
 assert.match(source,/Evidence through '\+level.asOf/);
});
