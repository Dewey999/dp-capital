'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),cp=require('node:child_process');
const root=path.resolve(__dirname,'../..'),read=p=>fs.readFileSync(path.join(root,p),'utf8');
function context(bundle){const x={};vm.createContext(x);for(const code of [read('assets/js/exchange-calendar.js'),bundle])vm.runInContext(code,x);return x;}
const old=context(cp.execFileSync('git',['show','424810fe49dc6241b7c5bdc4cf845af6ed68eb3e:v9-engine-refactor.js'],{cwd:root,encoding:'utf8'})),next=context(read('v9-engine-refactor.js'));
const now=Date.parse('2026-12-14T15:40:00Z');
function fixture(n,seed,kind){let s=seed>>>0,p=100;const rand=()=>{s=(Math.imul(1664525,s)+1013904223)>>>0;return s/4294967296};return next.dpExchange.expectedCompleted(now,n).map(date=>{let open=p*Math.exp((rand()-.5)*.018),close=open*Math.exp((rand()-.5)*(kind===1?.085:.035)+(kind===2?.0015:kind===3?-.0015:0));const high=Math.max(open,close)*(1+.018*rand()),low=Math.min(open,close)*(1-.018*rand());p=close;return {date,open,high,low,close,volume:1e6*(.5+rand())}})}
test('major refinement preserves nearer zones, strike prices and volatility in 20 synthetic cases',()=>{
 for(const n of [60,120,250,500,750])for(const kind of [0,1,2,3]){
  const bars=fixture(n,1234+n+kind,kind),input={ticker:'TEST',bars,historySource:'Alpaca SIP daily',inputs:{dte:4},quote:{symbol:'TEST',price:bars.at(-1).close,previousClose:bars.at(-1).close,source:'Finnhub stock quote',asOf:new Date(now).toISOString()}};
  // V5 adds explicit reference-basis metadata; compare original numerical and structural outputs.
  const a=old.DPV9.technicalSnapshot(input,now),b=next.DPV9.technicalSnapshot(input,now);
  for(const key of ['ranges','spot','quote','quantitative','horizon','canEvaluate','priceBasis'])assert.equal(JSON.stringify(a[key]),JSON.stringify(b[key]),key);
  const strip=z=>{const {major,...rest}=z;return rest;};
  for(const side of ['support','resistance'])assert.deepEqual(JSON.parse(JSON.stringify(a.technical.rankedLevels[side].filter(z=>z.tier!=='Major structural').map(strip))),JSON.parse(JSON.stringify(b.technical.rankedLevels[side].filter(z=>z.tier!=='Major structural').map(strip))));
  for(const side of ['put','call'])assert.deepEqual(JSON.parse(JSON.stringify(a.strikes[side].map(z=>z?.price??null))),JSON.parse(JSON.stringify(b.strikes[side].map(z=>z?.price??null))));
  assert.equal(JSON.stringify(a.technical.metrics),JSON.stringify(b.technical.metrics));
  assert.equal(JSON.stringify(old.DPV9.volatilityProfile(bars)),JSON.stringify(next.DPV9.volatilityProfile(bars)));
 }
});
