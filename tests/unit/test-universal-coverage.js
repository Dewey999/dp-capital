'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
global.dpExchange=require('../../assets/js/exchange-calendar');
const C=global.dpExchange,E=require('../../v9-engine-refactor'),chart=require('../../assets/js/price-chart');
const now=Date.parse('2026-12-15T20:18:00Z'),tiers=['Immediate','Intermediate','Intermediate 2','Major structural'];
function fixture(n,seed=1){let x=seed>>>0,p=100;const rand=()=>{x=(Math.imul(1664525,x)+1013904223)>>>0;return x/4294967296};return C.expectedCompleted(now,n).map(date=>{const open=p*Math.exp((rand()-.5)*.018),close=open*Math.exp((rand()-.5)*.03+(seed%3-1)*.002),high=Math.max(open,close)*(1+.015*rand()),low=Math.min(open,close)*(1-.015*rand());p=close;return {date,open,high,low,close,volume:1e6*(.5+rand())};});}
function jump(b,i,m){for(const row of b.slice(i))for(const k of ['open','close','low','high'])row[k]*=m;return b;}
const input=(bars,dte=3)=>({ticker:'TEST',bars,historySource:'Alpaca SIP daily',inputs:{dte,expiration:'2026-12-18'},quote:{symbol:'TEST',price:bars.at(-1).close,previousClose:bars.at(-1).close,source:'Finnhub stock quote',asOf:new Date(now).toISOString()},includeBacktest:false});
function verify(s){
 const original=s.displayLevels??s.technical.rankedLevels,observed=s.expandedDisplayLevels??original;
 for(const side of ['support','resistance']){
  for(const z of original[side]||[])assert.equal(observed[side].find(x=>x.tier===z.tier),z);
  const d=side==='support'?-1:1,all=[...(observed[side]||[]),...(s.estimatedReferences?.[side]||[])].sort((a,b)=>tiers.indexOf(a.tier)-tiers.indexOf(b.tier));
  assert(all.length<=4&&new Set(all.map(z=>z.tier)).size===all.length);
  let edge=s.spot;
  for(const z of all){assert(z.low>0&&z.high>=z.low&&d*((d<0?z.high:z.low)-edge)>0);edge=d<0?z.low:z.high;if(z.estimated){assert(z.referenceOnly&&!z.evidence&&!z.evidencePoints&&!z.recovered);}}
 }
}
test('display supplements preserve all existing historical tiers and normal strikes',()=>{
 let added=0;
 for(const n of [60,120,179,180,250,500,750])for(let seed=1;seed<=20;seed++){
  const b=fixture(n,seed),s=E.technicalSnapshot(input(b),now);
  assert(s.canEvaluate);assert(!s.strikeRecovery);verify(s);
  const map=E.structuralMap(E.indicators(b,now),b,s.spot,now);
  assert.deepEqual(s.technical.rankedLevels,map.levels);
  assert.deepEqual(s.strikes,E.strikeCandidates(s,map.pool));
  for(const rows of Object.values(s.estimatedReferences||{}))added+=rows.length;
 }
 assert(added>0);
});
test('price discovery references are neutral, positive and never force unrepresentable ticks',()=>{
 const empty={support:[],resistance:[]};
 assert.deepEqual(E.referenceGrid(NaN,2,empty),empty);
 assert.deepEqual(E.referenceGrid(100,0,empty),empty);
 const h={support:[{tier:tiers[0],low:99,high:99},{tier:tiers[3],low:98.99,high:98.99}],resistance:[]};
 assert.equal(E.referenceGrid(100,2,h).support.length,0);
 const r=E.referenceGrid(100,2,empty);assert.equal(r.support.length,4);assert.equal(r.resistance.length,4);
 assert(r.support.every(z=>z.estimated&&z.referenceOnly&&z.low===z.high&&z.low>0));
 assert(r.resistance.every(z=>z.estimated&&z.referenceOnly&&z.low===z.high&&z.low>100));
 const z=chart.chartZones(r,80,120);assert.equal(z.length,8);assert(z.every(x=>x.estimated&&x.label.endsWith('Vol. ref')));
 assert.deepEqual(chart.structuralBounds(100.1,101,r,.01),{lo:100.1,hi:101});
});
test('strict 61-session suffix uses every original gate and exact independent strike results',()=>{
 for(const n of [61,69,180,449]){
  const b=jump(fixture(500),500-n-1,1.4),i=input(b),s=E.technicalSnapshot(i,now),suffix=b.slice(-n);
  assert(!s.canEvaluate&&s.historyFallback);
  assert.equal(E.historyProblem(suffix,now,'TEST','SIP',null),null);
  assert.equal(s.strikeRecovery?.sessions,n);
  const strict=E.technicalSnapshot({...i,bars:suffix},now);
  assert(strict.canEvaluate&&!strict.historyFallback);
  assert.deepEqual(s.strikeRecovery.strikes,strict.strikes);
  assert.deepEqual(s.strikes.put,[null,null,null]);assert.deepEqual(s.strikes.call,[null,null,null]);verify(s);
 }
 const short=jump(fixture(500),439,1.4),s=E.technicalSnapshot(input(short),now);assert(!s.strikeRecovery);
 const old=jump(fixture(500),50,1.4);
 for(const mutate of [i=>i.bars.splice(200,1),i=>i.bars[200].symbol='WRONG',i=>i.inputs.expiration='2026-12-17',i=>i.inputs.dte=null,i=>i.quote.symbol='WRONG']){
  const i=input(old.map(b=>({...b})));mutate(i);assert(!E.technicalSnapshot(i,now).strikeRecovery);
 }
 const invalid=input(fixture(350));invalid.bars.pop();const failed=E.technicalSnapshot(invalid,now);
 assert(!failed.estimatedReferences&&!failed.expandedDisplayLevels&&!failed.strikeRecovery);
});
test('strike and presentation paths use separate supplements and still reject stale snapshots',()=>{
 const ui=fs.readFileSync(path.resolve(__dirname,'../../assets/js/market-intelligence.js'),'utf8');
 const extract=(a,b)=>{const i=ui.indexOf(a),j=ui.indexOf(b,i+1);assert(i>=0&&j>i);return ui.slice(i,j);};
 const elements=new Map(),element=()=>({hidden:false,textContent:'',title:'',parentElement:{hidden:false},children:new Map(),querySelector(k){if(!this.children.has(k))this.children.set(k,element());return this.children.get(k);}});
 const $=id=>{if(!elements.has(id))elements.set(id,element());return elements.get(id);};
 const api=new Function('$','DPV9','money','dpSetUI','dpSLRenderDate','dpRegularQuote',
   extract('function dpStrikeCandidates(s){','// The same pinned intelligence engine')+
   extract('function dpWorkerQuoteCurrent(','function dpAnalysisJobCurrent(')+
   extract('function dpPresentationLevels(s){','function dpPaintOptions(s){')+
   ';return {dpStrikeView,dpRenderLegacyStrikeLevels,dpPresentationLevels,dpShelfEvidenceLabel,dpWorkerQuoteCurrent};'
 )($,E,x=>'$'+Number(x).toFixed(2),(el,k,v)=>{el[k]=v;},()=>{},(q,ts)=>E.regularQuote(q,q.symbol,ts));
 const i=input(jump(fixture(500),50,1.4)),s=E.technicalSnapshot(i,now);s.inputs.expiration=i.inputs.expiration;
 assert(s.strikeRecovery&&api.dpStrikeView(s).canEvaluate&&!s.canEvaluate);
 api.dpRenderLegacyStrikeLevels(s);
 assert.match($('dpSLQuant').textContent,/strictly checked recent sessions/);
 for(const side of ['put','call'])for(let j=0;j<3;j++)assert.notEqual($('dpSL-'+side+'-'+j).querySelector('strong').textContent,'—');
 assert(api.dpWorkerQuoteCurrent(s,i,i.quote,now));
 assert(!api.dpWorkerQuoteCurrent(s,i,{...i.quote,price:i.quote.price+1},now));
 assert(!api.dpWorkerQuoteCurrent(s,i,i.quote,now+121000));
 assert(!api.dpWorkerQuoteCurrent(s,{...i,inputs:{...i.inputs,expiration:'2026-12-17'}},i.quote,now));
 const estimated={tier:'Intermediate',low:9,high:9,estimated:true,method:'one-log-ATR-step'};
 const display=api.dpPresentationLevels({technical:{rankedLevels:{support:[],resistance:[]}},estimatedReferences:{support:[estimated],resistance:[]}});
 assert.equal(display.support[0],estimated);assert.match(api.dpShelfEvidenceLabel(estimated),/not observed structure.*excluded from strike/);
 const blank=E.technicalSnapshot(input(fixture(500),null),now);blank.inputs.expiration=null;
 api.dpRenderLegacyStrikeLevels(blank);
 assert.equal($('dpSL-put-0').querySelector('strong').textContent,'—');
});
test('worker and direct paths agree for strict recent-history recovery',()=>{
 const vm=require('node:vm'),root=path.resolve(__dirname,'../..'),published=[];
 const sandbox={self:{postMessage:m=>published.push(m)},Intl,Date};const context=vm.createContext(sandbox);
 sandbox.importScripts=(...urls)=>{for(const url of urls)vm.runInContext(fs.readFileSync(path.join(root,url.split('?')[0]),'utf8'),context);};
 vm.runInContext(fs.readFileSync(path.join(root,'analysis-worker-refactor.js'),'utf8'),context);
 const i=input(jump(fixture(500),50,1.4));
 const {bars,...rest}=i,policy={schema:1,id:E.levelPolicy,params:E.levelParameters};
 const direct=E.technicalSnapshot(i,now,policy);
 sandbox.self.onmessage({data:{id:1,now,input:rest,policy,dataset:{bars}}});
 assert.equal(published[0].ok,true);
 assert.deepEqual(JSON.parse(JSON.stringify(published[0].snapshot)),JSON.parse(JSON.stringify(direct)));
 assert(published[0].snapshot.strikeRecovery);
 sandbox.self.onmessage({data:{id:2,now,input:rest,policy:{...policy,id:'bad'}}});
 assert.equal(published[1].ok,false);
});
test('old session gaps recover display only from a clean contiguous tail across symbols',()=>{
 for(const ticker of ['IREN','NBIS','ANT'])for(const n of [60,120,499]){
  const bars=fixture(550,7);
  bars.splice(549-n,1);
  const i={...input(bars),ticker,quote:null};
  const s=E.technicalSnapshot(i,now);
  assert.match(s.reason,new RegExp(n+' consecutive sessions'));
  assert(!s.spot&&!s.quote&&!s.canEvaluate&&!s.strikeRecovery&&!s.technical.backtest);
  assert.deepEqual(s.technical.rankedLevels,{});
  const clean=E.technicalSnapshot({...i,bars:bars.slice(-n)},now);
  assert.deepEqual(s.expandedDisplayLevels,clean.expandedDisplayLevels??clean.displayLevels);
  assert.deepEqual(s.estimatedReferences,clean.estimatedReferences);
  for(const side of ['support','resistance']){
   const zones=[...s.expandedDisplayLevels[side],...(s.estimatedReferences?.[side]||[])];
   assert.equal(new Set(zones.map(z=>z.tier)).size,4);
  }
 }
});
test('short, mixed, malformed and unverified tails cannot supply display levels',()=>{
 for(const change of [b=>b.splice(-60,1),b=>b[0].symbol='OTHER',b=>b.at(-3).volume=-1,b=>jump(b,b.length-20,2)]){
  const b=fixture(300);b.splice(50,1);change(b);
  const s=E.technicalSnapshot(input(b),now);
  assert(!s.expandedDisplayLevels&&!s.estimatedReferences);
 }
});
test('short listings show observed or labeled estimated references without analytical outputs',()=>{
 for(const ticker of ['ANT','NBIS','IREN'])for(const n of [15,20,30,45,59]){
  const bars=fixture(n,5),s=E.technicalSnapshot({...input(bars),ticker},now);
  assert(!s.spot&&!s.canEvaluate&&!s.strikeRecovery&&!s.technical.backtest);
  assert.match(s.reason,/Short history/);
  for(const side of ['support','resistance']){
   const rows=[...(s.expandedDisplayLevels?.[side]||[]),...(s.estimatedReferences?.[side]||[])];
   assert.equal(new Set(rows.map(z=>z.tier)).size,4);
   for(const z of rows){
    assert(z.estimated?z.referenceOnly:z.recovered&&z.evidencePoints.every(p=>bars[p.index][p.field]===p.price));
    assert(side==='support'?z.high<bars.at(-1).close:z.low>bars.at(-1).close);
   }
  }
 }
 for(const change of [b=>b.pop(),b=>b.splice(3,1),b=>b[1].volume=-1,b=>b[2].symbol='OTHER',b=>jump(b,10,2),b=>b.splice(0,16)]){
  const b=fixture(30);change(b);const s=E.technicalSnapshot(input(b),now);
  assert(!s.expandedDisplayLevels&&!s.estimatedReferences);
 }
});
test('large price moves show a concise dated warning before 60 verified sessions',()=>{
 const bars=jump(fixture(120),60,1.5);
 const s=E.technicalSnapshot(input(bars),now);
 assert.equal(s.reason,'Levels unavailable. We need 60 verified trading days after the large price move on '+bars[60].date+'.');
});
