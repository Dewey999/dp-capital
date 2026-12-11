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
test('quant advisory cannot change reviewed engine sources, learning clients or pinned strike selection',()=>{
 const base='de38d58723bf4fe8f218ea5610975d81d08c763d';
 const prior=p=>cp.execFileSync('git',['show',base+':'+p],{cwd:root,encoding:'utf8',maxBuffer:4e6});
 for(const p of ['engine-performance.js','engine-progress.js'])assert.equal(fs.readFileSync(path.join(root,p),'utf8'),prior(p));
 // Engine and worker were deliberately refactored; their exact reviewed blob IDs
 // are still pinned below, and mandatory baseline-output tests run separately.
 const approved={"v9-engine-refactor.js":"edfb8af681e060509169250bdb1f7025da59d022","client-services.js":"0910534ce2a2413e0865f77b0305f0155445686f"};
 assert.equal(fs.readFileSync(path.join(root,'v9-engine.js'),'utf8'),prior('v9-engine.js'));
 assert.equal(fs.readFileSync(path.join(root,'analysis-worker.js'),'utf8'),prior('analysis-worker.js'));
 // Reporting UI is allowed to evolve; exact observation capture remains pinned.
 const capture=s=>s.slice(s.indexOf(' function capture('),s.indexOf(' const visible='));
 const performance=fs.readFileSync(path.join(root,'engine-performance-refactor.js'),'utf8');
 const previous=prior('engine-performance.js').replace("8b7d701991de17eb0adc3371bd5dc988fdabbcbe","edfb8af681e060509169250bdb1f7025da59d022");
 assert.equal(capture(performance),capture(previous));
 assert.equal(cp.execFileSync('git',['hash-object','analysis-worker-refactor.js'],{cwd:root,encoding:'utf8'}).trim(),'d24e01773a11cc5c3a1043f35b4d5ce5ab98a2db');
 for(const [p,sha] of Object.entries(approved))assert.equal(cp.execFileSync('git',['hash-object',p],{cwd:root,encoding:'utf8'}).trim(),sha,p);
 const extract=h=>h.match(/function dpStrikeCandidates\(s\)\{[\s\S]*?(?=\nfunction dpRenderStrikeLevels)/)?.[0];
 const html=require('./read-dashboard.cjs')();assert.ok(extract(html));assert.equal(extract(html),extract(cp.execFileSync('git',['show','32c5e71747ab19dcfd452e3542ac0b6457fbd055:assets/js/market-intelligence.js'],{cwd:root,encoding:'utf8',maxBuffer:4e6})));
 assert.equal((html.match(/class="dp-sl-otm"/g)||[]).length,6);
});

test('Strike Levels render is advisory and clears missing or pending data',()=>{
 const html=require('./read-dashboard.cjs')();
 const extract=(start,end)=>{const i=html.indexOf(start),j=html.indexOf(end,i);assert.ok(i>=0&&j>i);return html.slice(i,j);};
 const els=new Map();
 const el=()=>({hidden:false,textContent:'',title:'',dataset:{},parentElement:{hidden:false},setAttribute(){},getAttribute(){return null;},querySelectorAll(){return [];},querySelector(sel){this.children??=new Map();if(!this.children.has(sel))this.children.set(sel,el());return this.children.get(sel);}});
 const $=id=>{if(!els.has(id))els.set(id,el());return els.get(id);};
 const money=x=>'$'+Number(x).toFixed(2),set=(e,k,v)=>{e[k]=v;};
 const render=new Function('$','window','money','dpSetUI','txt',extract('function dpIndicatorSummary(s){','function renderLocalAnalysis(s){')+extract('function dpRangeModel(s){','function dpPaintOptions(s){')+extract('function dpSLMarketDate(','function dpSLSyncCalendar(')+extract('function dpStrikeCandidates(s){','// The same pinned intelligence engine')+extract('function dpStrikePending(dte){','function dpAnalysisFallback(')+';return {render:dpRenderStrikeLevels,pending:dpStrikePending};')($,{DPQuant:q},money,set,(id,v)=>set($(id),'textContent',v));
 const sample={...s,ticker:'TEST',quantitative:{volatility:.4,expectedMove:5},technical:{metrics:{atr:2},rankedLevels:{support:[],resistance:[]}}};
 render.render(sample);
 assert.match($('dpSLQuant').textContent,/uncalibrated/);
 assert.match($('dpSLCalendarLabel').textContent,/\(7D\)$/);
 const otm=$('dpSL-put-0').querySelector('.dp-sl-otm');
 assert.equal(otm.hidden,false);assert.match(otm.textContent,/est\. OTM/);
 render.pending(14);assert.equal(otm.hidden,true);assert.equal(otm.textContent,'');
 assert.equal($('dpSLQuant').parentElement.hidden,true);assert.match($('dpSLCalendarLabel').textContent,/\(14D\)$/);
 assert.equal($('dpTIRSI').textContent,'—');assert.match($('dpImmediateRangeEmpty').textContent,/Calculating/);
 render.render({...sample,quote:null});assert.equal(otm.hidden,true);assert.match($('dpSLQuant').textContent,/unavailable/);
 render.render({...sample,inputs:{dte:null}});assert.equal($('dpSLQuant').hidden,true);assert.equal(otm.hidden,true);assert.equal($('dpSLCalendarLabel').textContent,'Choose date');
});
