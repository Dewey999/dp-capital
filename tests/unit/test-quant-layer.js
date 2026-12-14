'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process');
const q=require('../../quant-layer'),root=path.resolve(__dirname,'../..');
const close=(a,b,tol=1e-6)=>assert.ok(Math.abs(a-b)<tol,`${a} vs ${b}`);
const s={matched:true,quote:{},canEvaluate:true,quality:{status:'Good'},spot:100,inputs:{dte:7},quantitative:{volatility:.4}};
const c={put:[{price:90},{price:95},{price:98}],call:[{price:110},{price:105},{price:102}]};
test('CDF, terminal OTM, complement and monotonicity',()=>{
 close(q.cdf(0),.5);close(q.cdf(1.96),.9750021);close(q.cdf(-1.96),.0249979);
 close(q.terminalOTM(100,100,.04,'put'),.46017216);
 close(q.terminalOTM(100,100,.04,'call'),.53982784);
 for(const k of [1,50,100,150,10000])close(q.terminalOTM(100,k,.04,'put')+q.terminalOTM(100,k,.04,'call'),1);
 const p=q.snapshot(s,c);assert.ok(p.put[0]>p.put[1]&&p.put[1]>p.put[2]&&p.call[0]>p.call[1]&&p.call[1]>p.call[2]);
 assert.ok(p.range.lower<100&&p.range.upper>100);
});
test('fail closed; no mutation; no probability for absent strike',()=>{
 const before=JSON.stringify([s,c]);q.snapshot(s,c);assert.equal(JSON.stringify([s,c]),before);
 for(const bad of [{...s,quote:null},{...s,canEvaluate:false},{...s,inputs:{dte:null}},{...s,quality:{status:'Poor'}},{...s,quantitative:{volatility:NaN}}])assert.equal(q.snapshot(bad,c),null);
 assert.equal(q.snapshot(s,{put:[null]}).put[0],null);
 assert.equal(q.terminalOTM(100,90,-1,'put'),null);
});
test('GARCH stationary recursion, fit and validation',()=>{
 const g={alpha:.1,beta:.8,omega:.1,longRun:1,nextVariance:2};
 close(q.forecast(g,1),2);close(q.forecast(g,2),3.9);
 const r=Array.from({length:250},(_,i)=>.012*Math.sin(i*1.7)*(i>180?2:1)),fit=q.fitGarch(r);
 assert.ok(fit&&fit.alpha+fit.beta<1);assert.equal(q.forecast(fit,1),fit.nextVariance);
 assert.equal(q.fitGarch([1,2]),null);assert.equal(q.fitGarch(Array(150).fill(0)),null);
 assert.equal(q.forecast({...g,beta:1},3),null);
});
test('Strike Levels render is advisory and clears missing or pending data',()=>{
 const html=require('./read-dashboard.cjs')();
 const extract=(start,end)=>{const i=html.indexOf(start),j=html.indexOf(end,i);assert.ok(i>=0&&j>i);return html.slice(i,j);};
 const els=new Map();
 const el=()=>({hidden:false,textContent:'',title:'',dataset:{},parentElement:{hidden:false},setAttribute(){},getAttribute(){return null;},querySelectorAll(){return [];},querySelector(sel){this.children??=new Map();if(!this.children.has(sel))this.children.set(sel,el());return this.children.get(sel);}});
 const $=id=>{if(!els.has(id))els.set(id,el());return els.get(id);};
 const money=x=>'$'+Number(x).toFixed(2),set=(e,k,v)=>{e[k]=v;};
 const render=new Function('DPV9','$','window','money','dpSetUI','txt',"const RealDate=globalThis.Date;const Date=class extends RealDate{static now(){return RealDate.parse('2026-12-14T15:00:00Z');}};const dpExchange=window.dpExchange;"+extract('function dpRenderStrikeLevels(s){','function page(')+extract('function dpIndicatorSummary(s){','function renderLocalAnalysis(s){')+extract('function dpRangeModel(s){','function dpPaintOptions(s){')+extract('function dpSLMarketDate(','function dpSLSyncCalendar(')+extract('function dpStrikeCandidates(s){','// The same pinned intelligence engine')+extract('function dpStrikePending(dte){','function dpAnalysisFallback(')+';return {render:dpRenderStrikeLevels,pending:dpStrikePending};') (require('../../v9-engine-refactor'),$,{DPQuant:q,dpExchange:require('../../assets/js/exchange-calendar')},money,set,(id,v)=>set($(id),'textContent',v));
 const sample={...s,ticker:'TEST',inputs:{dte:7,expiration:'2026-12-21'},quantitative:{volatility:.4,expectedMove:5},technical:{metrics:{atr:2},rankedLevels:{support:[],resistance:[]}}};
 render.render(sample);
 assert.match($('dpSLQuant').textContent,/Structural strike references/);
 assert.match($('dpSLCalendarLabel').textContent,/\(7D\)$/);
 const otm=$('dpSL-put-0').querySelector('.dp-sl-otm');
 assert.equal(otm.hidden,true);assert.equal(otm.textContent,'');
 render.pending(14);assert.equal(otm.hidden,true);assert.equal(otm.textContent,'');
 assert.equal($('dpSLQuant').parentElement.hidden,true);assert.match($('dpSLCalendarLabel').textContent,/\(14D\)$/);
 assert.equal($('dpTIRSI').textContent,'—');assert.match($('dpImmediateRangeEmpty').textContent,/Calculating/);
 render.render({...sample,quote:null,canEvaluate:false});assert.equal(otm.hidden,true);assert.match($('dpSLQuant').textContent,/unavailable/);
 render.render({...sample,inputs:{dte:7,expiration:null}});assert.equal($('dpSL-put-0').querySelector('strong').textContent,'—');
 render.render({...sample,inputs:{dte:null}});assert.equal($('dpSLQuant').hidden,true);assert.equal(otm.hidden,true);assert.equal($('dpSLCalendarLabel').textContent,'Choose date');
});
