'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const e=require('./evidence-v2.cjs'),replay=require('./evidence-replay.cjs');
const DAY=86400000;
function fixture(){
 const bars=[],calendar=[];
 for(let t=Date.parse('2026-01-01');t<Date.parse('2026-12-01');t+=DAY){
  if([0,6].includes(new Date(t).getUTCDay()))continue;
  const n=bars.length,c=100+Math.sin(n/5)*6+Math.sin(n*1.7)*1.1+n*.03;
  const date=new Date(t).toISOString().slice(0,10);
  bars.push({date,open:c,high:c+1,low:c-1,close:c,volume:1e6});
  calendar.push({date,closeMs:t+21*3600000});
 }
 return {ticker:'TEST',bars,calendar,asof:bars.at(-1).date,asofMs:calendar.at(-1).closeMs,adjustmentVerified:true};
}
test('exchange close and split basis must be verified; large moves are flags not proof of splits',()=>{
 const j=fixture();
 assert.equal(e.inspectHistory(j.bars,j.calendar,j.asofMs-1,{adjustmentVerified:true}).ok,false);
 assert.equal(e.inspectHistory(j.bars,j.calendar,j.asofMs,{adjustmentVerified:true}).ok,true);
 assert.equal(e.inspectHistory(j.bars,j.calendar,j.asofMs).ok,false);
 const missing=j.bars.filter((_,i)=>i!==j.bars.length-3);
 assert.equal(e.inspectHistory(missing,j.calendar,j.asofMs,{adjustmentVerified:true}).ok,false);
 const moved=JSON.parse(JSON.stringify(j.bars));Object.assign(moved.at(-1),{open:50,close:51,high:52,low:49});
 const r=e.inspectHistory(moved,j.calendar,j.asofMs,{adjustmentVerified:true});
 assert.equal(r.ok,true);assert.ok(r.flags.length);
 const early=j.calendar.map((x,i)=>i===j.calendar.length-1?{...x,closeMs:x.closeMs-3*3600000}:x);
 assert.equal(e.inspectHistory(j.bars,early,early.at(-1).closeMs,{adjustmentVerified:true}).ok,true);
});
test('placebo is paired by side, width and distance band; no random future bars enter it',()=>{
 for(const side of e.SIDES)for(let k=0;k<100;k++){
  const z=side==='support'?{low:96,high:97}:{low:103,high:104};
  const p=e.placebo(z,100,2,side,k/100);
  assert.ok(e.validZone(p,100,side));assert.ok(Math.abs(p.high-p.low-1)<1e-10);
  assert.equal(Math.floor(Math.abs((side==='support'?p.high:p.low)-100)/.5),6);
 }
});
test('resolved, unresolved, untested and missing denominators are different',()=>{
 const r=e.describeLevels(['held','broken','inconclusive','untested',null]);
 assert.equal(r.conditionalHold,.5);assert.equal(r.holdPerEncounter,1/3);assert.equal(r.holdPerOpportunity,.25);assert.equal(r.missing,1);
 const b={date:'2026-12-01',open:100,high:103,low:96,close:101,volume:1};
 assert.deepEqual(e.strikeOutcome(98,'put',100,[b]),{otm:1,touch:1,adverse:.04,penetration:.02});
 assert.equal(e.strikeOutcome(102,'call',100,[b]).otm,1);
 assert.equal(e.strikeOutcome(102,'call',100,[]),null);
});
test('actual shipped selector replay, independent baselines and paired outcomes',()=>{
 const j=fixture(),before=JSON.stringify(j),f=replay.forecast(j,'distance-v1');
 assert.ok(!f.excluded,f.excluded);assert.equal(before,JSON.stringify(j));
 assert.equal(f.asof,j.asof);assert.ok(f.levels.support.Immediate);
 for(const d of e.DTES)for(const side of ['put','call'])assert.equal(f.strikes[d][side].length,3);
 const engine=require('../../v9-engine-refactor'),q=require('../../quant-layer'),fs=require('node:fs');
 const code=fs.readFileSync(require.resolve('../../assets/js/market-intelligence.js'),'utf8').match(/function dpStrikeCandidates\(s\)\{[\s\S]*?(?=\nfunction dpRenderStrikeLevels)/)[0];
 const select=new Function(code+';return dpStrikeCandidates')();
 const s=engine.technicalSnapshot({ticker:j.ticker,bars:j.bars,ind:engine.indicators(j.bars,j.asofMs),quote:{source:'Finnhub stock quote',price:f.spot,previousClose:f.spot,asOf:new Date(j.asofMs).toISOString()},historySource:'Alpaca IEX daily',inputs:{dte:7}},j.asofMs,'distance-v1');
 const actual=select(s),p=q.snapshot(s,actual);
 for(const side of ['put','call'])for(let i=0;i<3;i++){
  assert.equal(f.strikes[7][side][i].engine?.price,actual[side][i]?.price);
  assert.equal(f.strikes[7][side][i].engine?.p,p[side][i]??undefined);
 }
 const rows=Array.from({length:5},(_,i)=>({date:'2026-12-0'+(i+1),open:f.spot,high:f.spot+1,low:f.spot-1,close:f.spot,volume:100}));
 const scored=replay.scoreForecast(f,{5:rows,10:[]},{7:rows,14:[]});
 assert.ok(scored.levels.some(r=>r.horizon===10&&r.engine===null));
 assert.ok(scored.strikes.some(r=>r.horizon===14&&r.engine===null));
 const report=replay.summarize(scored);
 assert.equal(report.releaseEligible,false);
 assert.ok(report.strikes['7/put/Conservative']);
 assert.equal(report.strikes['14/put/Conservative'].engine.n,0);
 assert.ok(report.levels['5/support/Immediate'].benchmarks.placebo);
});
