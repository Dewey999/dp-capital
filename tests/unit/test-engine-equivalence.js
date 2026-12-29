'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),cp=require('node:child_process');
const root=path.resolve(__dirname,'../..'),read=p=>fs.readFileSync(path.join(root,p),'utf8');
function context(bundle){const x={};vm.createContext(x);for(const code of [read('assets/js/exchange-calendar.js'),bundle])vm.runInContext(code,x);return x;}
const at=sha=>context(cp.execFileSync('git',['show',sha+':v9-engine-refactor.js'],{cwd:root,encoding:'utf8'}));
const old=at('5cbfd0bb07ade07e0e7c9cd00dcf79fc53d14bdd'),lean=at('fc2c1493a63c44ba482b23c5a285963776209815'),next=context(read('v9-engine-refactor.js'));
const now=Date.parse('2026-12-14T15:40:00Z');
function fixture(n,seed,kind){let s=seed>>>0,p=100;const rand=()=>{s=(Math.imul(1664525,s)+1013904223)>>>0;return s/4294967296};return next.dpExchange.expectedCompleted(now,n).map(date=>{let open=p*Math.exp((rand()-.5)*.018),close=open*Math.exp((rand()-.5)*(kind===1?.085:.035)+(kind===2?.0015:kind===3?-.0015:0));const high=Math.max(open,close)*(1+.018*rand()),low=Math.min(open,close)*(1-.018*rand());p=close;return {date,open,high,low,close,volume:1e6*(.5+rand())}})}
test('Shelf Lean preserves frozen structural selections and V5 nonstructural calculations',()=>{
 const encode=x=>JSON.stringify(x,(k,v)=>k==='major'?undefined:v);
 for(const n of [60,120,250,500,750])for(const kind of [0,1,2,3]){
  const bars=fixture(n,1234+n+kind,kind);
  for(const dte of [null,1,4,7,14,30]){
   const input={ticker:'TEST',bars,historySource:'Alpaca SIP daily',inputs:{dte},quote:{symbol:'TEST',price:bars.at(-1).close,previousClose:bars.at(-1).close,source:'Finnhub stock quote',asOf:new Date(now).toISOString()},includeBacktest:false};
   const a=old.DPV9.technicalSnapshot(input,now),f=lean.DPV9.technicalSnapshot(input,now),b=next.DPV9.technicalSnapshot(input,now);
   for(const key of ['spot','quote','quantitative','horizon','canEvaluate','priceBasis'])assert.equal(encode(a[key]),encode(b[key]),key);
   for(const key of ['ranges','technical','relevance'])assert.equal(encode(f[key]),encode(b[key]),key);
   if(!dte||!b.canEvaluate)assert.equal(encode(f.strikes),encode(b.strikes));
   else {
    const pool=next.DPV9.structuralMap(next.DPV9.indicators(bars,now),bars,b.spot,now).pool;
    assert.equal(encode(b.strikes),encode(next.DPV9.strikeCandidates(b,pool)));
   }
   const metric=m=>{const {support,resistance,...rest}=m;return rest;};
   assert.equal(encode(metric(a.technical.metrics)),encode(metric(b.technical.metrics)));
   for(const side of ['support','resistance'])for(const z of b.technical.rankedLevels[side]||[])assert.equal(z.major,z.tier==='Major structural');
   assert.equal(encode(old.DPV9.volatilityProfile(bars)),encode(next.DPV9.volatilityProfile(bars)));
  }
 }
});
