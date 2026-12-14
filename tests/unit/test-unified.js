'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),cp=require('node:child_process');
const engine=require('../../v9-engine-refactor'),cal=require('../../assets/js/exchange-calendar'),q=require('../../quant-layer');
const root=path.resolve(__dirname,'../..'),read=p=>fs.readFileSync(path.join(root,p),'utf8');
const now=Date.parse('2026-12-10T15:00Z');
function sample(time=now,n=210){
 const bars=cal.expectedCompleted(time,n).map((date,i)=>{
  const p=100+.03*i+5*Math.sin(i/5)+1.5*Math.sin(i*1.7);
  return {date,open:p,high:p+1,low:p-1,close:p,volume:1e6};
 });
 const price=bars.at(-1).close;
 return {ticker:'TEST',bars,historySource:'TEST · Alpaca SIP daily',inputs:{dte:7},
  quote:{symbol:'TEST',price,previousClose:price,source:'Finnhub stock quote',asOf:new Date(time).toISOString()}};
}
function seal(x){x.bars=Object.freeze(x.bars.map(Object.freeze));return x;}
test('all 1–90 variance horizons against direct daily sums',()=>{
 const grid=[.05,.2,.35,.6,1.2];
 for(const short of grid)for(const baseline of grid)for(const long of grid){
  let sum=0,prior=0;
  for(let d=1;d<=90;d++){
   sum+=(d<=10?short:d<=30?baseline:long)**2/365;
   const actual=engine.integratedVariance({short,baseline,long},d);
   assert(actual>prior&&Math.abs(actual-sum)<1e-12);
   prior=actual;
  }
 }
 for(const d of [1.1,0,91,null,Infinity])assert.equal(engine.integratedVariance({short:.2},d),null);
 assert.equal(engine.integratedVariance({short:.2},11),null);
});
test('all 2023–28 openings, closings, early days and domain limits',()=>{
 const counts=[],early=[];
 for(let year=2023;year<=2028;year++){
  let n=0,e=0;
  for(let t=Date.UTC(year,0,1);t<Date.UTC(year+1,0,1);t+=864e5){
   const date=new Date(t).toISOString().slice(0,10),h=cal.hours(date);
   if(!h){assert.equal(cal.state(t+17*36e5).market,'closed');continue;}
   n++;if(h.close-h.open===3.5*36e5)e++;
   assert.deepEqual([h.open-1,h.open,h.close-1,h.close].map(x=>cal.state(x).market),['premarket','regular','regular','afterhours']);
  }
  counts.push(n);early.push(e);
 }
 assert.deepEqual(counts,[250,252,250,251,251,251]);assert.deepEqual(early,[2,3,3,2,1,2]);
 assert.equal(cal.session('2025-01-09'),false);assert.equal(cal.session('2029-01-02'),null);
});
test('structural invariance, quote basis, closed dates and ordered strike tiers on all DTE',()=>{
 const x=seal(sample()),base=engine.technicalSnapshot({...x,inputs:{}},now);
 assert.equal(base.canEvaluate,false);
 assert(base.ranges.immediate&&base.ranges.intermediate);
 for(let dte=1;dte<=90;dte++){
  const s=engine.technicalSnapshot({...x,inputs:{dte}},now);
  assert.deepEqual(s.technical.rankedLevels,base.technical.rankedLevels);
  assert.deepEqual(s.ranges,base.ranges);
  const date=new Date(now+dte*864e5).toISOString().slice(0,10);
  assert.equal(s.canEvaluate,cal.session(date));
  if(!s.canEvaluate){assert(s.strikes.call.concat(s.strikes.put).every(z=>!z));continue;}
  const probs=q.snapshot(s,s.strikes);assert.deepEqual(s.quantitative.terminalBand,probs.range);
  for(const side of ['put','call']){
   let prev=Infinity;
   for(const [i,z] of s.strikes[side].entries()){
    if(!z)continue;
    const d=(z.price-s.spot)*(side==='put'?-1:1);
    assert(d>0&&prev>d);prev=d;
    assert(Math.abs(probs[side][i]-q.terminalOTM(s.spot,z.price,s.quantitative.variance,side))<1e-13);
   }
  }
 }
});
test('actual Monday after Christmas works, late quote and extended hours fall back safely',()=>{
 const t=Date.parse('2026-12-28T15:00Z'),x=seal(sample(t));
 assert(engine.technicalSnapshot(x,t).canEvaluate);
 for(const z of [{symbol:'OTHER'},{asOf:new Date(t-120001).toISOString()},{asOf:new Date(t+1).toISOString()},{previousClose:1}]){
  const s=engine.technicalSnapshot({...x,quote:{...x.quote,...z}},t);
  assert(!s.quote&&!s.canEvaluate&&s.spot===x.bars.at(-1).close);
 }
 const holiday=Date.parse('2026-12-25T15:00Z'),s=engine.technicalSnapshot(sample(holiday),holiday);
 assert(!s.quote&&s.spot>0&&!s.canEvaluate);
});
test('older missing sessions, same-day rows, bad provenance and hidden split discontinuities are blocked',()=>{
 for(const change of [a=>a.bars.splice(12,1),a=>a.bars.push({...a.bars.at(-1),date:'2026-12-10'}),
  a=>a.provenance={verified:false},a=>a.bars[2].basisId='different',a=>a.bars[25].volume=-1,
  a=>a.bars.slice(0,-40).forEach(b=>{for(const k of ['open','low','high','close'])b[k]*=2;})]){
  const x=sample(now,350);change(x);
  const s=engine.technicalSnapshot(x,now);assert(!s.canEvaluate&&!s.spot&&!s.quote);
 }
 const short=seal(sample(now,75)),s=engine.technicalSnapshot(short,now);
 assert(s.spot>0&&s.technical.metrics.sma200===null);
});
test('gap-through, failed reaction before recovery and censored contact stay distinct',()=>{
 const z={low:99,high:100},assess=b=>engine.outcome(z,'support',b,2);
 assert.equal(assess([{low:94,high:97,close:96}]).event,'gap-through');
 const fail=assess([{low:98,high:100,close:98},{low:100,high:103,close:102}]);
 assert(!fail.held&&fail.reclaimed&&fail.reaction===false);
 assert.equal(assess([{low:99,high:100,close:100}]).reaction,null);
 assert.equal(assess([{low:99,high:102,close:101}]).reaction,true);
});
test('worker and direct path agree, reject altered settings and ignore supplied indicators',()=>{
 const result=[],ctx={console};ctx.self=ctx;ctx.postMessage=m=>result.push(structuredClone(m));
 vm.createContext(ctx);ctx.importScripts=(...urls)=>urls.forEach(url=>vm.runInContext(read(url.split('?')[0]),ctx));
 vm.runInContext(read('analysis-worker-refactor.js'),ctx);
 const {bars,...input}=seal(sample());
 for(let id=1;id<=3;id++){
  input.inputs.dte=[0,7,14,30][id];
  const policy=structuredClone(engine.structuralPolicy);
  if(id===3)policy.params.cluster=.5;
  ctx.onmessage({data:{id,input,policy,now,dataset:id===1?{bars,ind:{price:1}}:null}});
  const r=result.pop();
  if(id===3){assert(!r.ok);continue;}
  assert.deepEqual(r.snapshot,engine.technicalSnapshot({...input,bars},now));
 }
});
test('dashboard entrypoints have no observation, publication or learning dependencies',()=>{
 const html=read('index.html');
 const sources=[html,read('analysis-worker-refactor.js'),read('v9-engine-refactor.js'),
  ...Array.from(html.matchAll(/<script[^>]*src="([^"?]+)\??[^"]*"/g),m=>m[1]).filter(x=>!x.startsWith('https:')).map(read)];
 for(const source of sources)assert.doesNotMatch(source,/engineProgress|calibration\/collector|researchSharing|dpPerformance|dp-level-outbox|dp-approved-structural|epNav|engineWorkspace|finishStudy|applyLevelPolicy/);
 assert.match(html,/id="arRun"/);assert.match(html,/id="earnPanel"/);
 assert.equal(engine.levelPolicy,'distance-v1');
 assert(Object.isFrozen(engine.levelParameters));
 const old=cp.execFileSync('git',['show','b314eab95664367732c006e6192947868d2c2a24:calibration/collector/policies.js'],{cwd:root,encoding:'utf8'});
 const scope={};vm.runInNewContext(old,scope);
 assert.deepEqual(engine.structuralPolicy,structuredClone(scope.DPLevelPolicies.normalize('distance-v1')));
});
test('walk-forward replay pairs fixed strikes and never scores across a missing session',()=>{
 const {replay}=require('../../offline/replay.cjs');
 const {ticker,bars}=sample(now,240),rows=[];
 const result=replay([{ticker,bars}],x=>rows.push(x));
 assert(result.stats.paired>0);assert(rows.some(r=>r.levels?.length&&r.sessions===5));
 const first=rows.find(r=>r.rows);assert.equal(first.rows.length,6);
 assert.equal(first.rows[0].previous.models.current.brier,first.rows[0].previous.models.prior.brier);
 const end=bars[205].date;bars.splice(205,1);
 const partial=[];
 assert(replay([{ticker,bars}],x=>partial.push(x)).stats.missing>0);
 assert(!partial.some(r=>r.date<end&&r.end>=end));
});

test('structural-only suffix recovery is explicit, retains strict strike contract and rejects unsafe histories',()=>{
 const x=sample(now,350),cut=100;
 x.bars.slice(0,cut).forEach(b=>{for(const k of ['open','low','high','close'])b[k]*=2;});
 assert.match(engine.historyProblem(x.bars,now,x.ticker,'SIP',null),/discontinuity/);
 const s=engine.technicalSnapshot(x,now),clean=engine.technicalSnapshot({...x,bars:x.bars.slice(cut+1)},now);
 assert.deepEqual(s.historyFallback,{sessions:249,excluded:101,firstSession:x.bars[101].date});
 assert.equal(s.quality.status,'Limited');assert(s.spot>0&&!s.canEvaluate);
 assert(s.strikes.call.concat(s.strikes.put).every(z=>!z));
 assert.deepEqual(s.technical.metrics,clean.technical.metrics);
 assert.deepEqual(s.technical.rankedLevels,clean.technical.rankedLevels);
 assert.deepEqual(s.ranges,clean.ranges);
 assert.match(s.reason,/earlier rows excluded/);
 const multiple=sample(now,350);
 multiple.bars.slice(0,100).forEach(b=>{for(const k of ['open','low','high','close'])b[k]*=2;});
 multiple.bars.slice(0,175).forEach(b=>{for(const k of ['open','low','high','close'])b[k]*=2;});
 assert.equal(engine.technicalSnapshot(multiple,now).historyFallback.excluded,176);
 const normal=engine.technicalSnapshot(sample(),now);assert.equal(normal.historyFallback,null);
 for(const mutate of [a=>a.bars[200].basisId='bad',a=>a.bars[200].symbol='OTHER',a=>a.bars[200].volume=-1,a=>a.bars.splice(200,1),a=>a.provenance={verified:false}]){
  const y=sample(now,350);y.bars.slice(0,100).forEach(b=>{for(const k of ['open','low','high','close'])b[k]*=2;});mutate(y);
  const bad=engine.technicalSnapshot(y,now);assert(!bad.spot&&!bad.historyFallback);
 }
 const tooRecent=sample(now,350);tooRecent.bars.slice(0,-40).forEach(b=>{for(const k of ['open','low','high','close'])b[k]*=2;});
 const bad=engine.technicalSnapshot(tooRecent,now);assert(!bad.spot&&!bad.historyFallback);
});

test('ordinary large moves retain provisional technical analysis without enabling legacy expiry',()=>{
 const x=sample(now,210),i=190;
 // Model a 23% intraday move, preserving valid OHLC and the subsequent price regime.
 for(const b of x.bars.slice(i+1))for(const k of ['open','high','low','close'])b[k]*=1.23;
 const b=x.bars[i];b.close*=1.23;b.high=b.close+1;
 assert.match(engine.historyProblem(x.bars,now,x.ticker,'SIP',null),/discontinuity/);
 const s=engine.technicalSnapshot(x,now);
 assert(s.spot>0&&Number.isFinite(s.technical.metrics.rsi)&&Number.isFinite(s.technical.metrics.atr)&&Number.isFinite(s.technical.metrics.macd));
 assert.equal(s.quality.status,'Limited');assert.equal(s.historyFallback.excluded,0);
 assert(s.historyReview.some(e=>!e.suspect));assert.match(s.reason,/Provisional/);
 assert(!s.canEvaluate&&!s.technical.backtest);assert(s.strikes.call.concat(s.strikes.put).every(z=>!z));
 const overnight=sample(now,210);
 for(const b of overnight.bars.slice(i))for(const k of ['open','high','low','close'])b[k]*=1.27;
 const t=engine.technicalSnapshot(overnight,now);assert(t.spot>0&&!t.canEvaluate);
 const recentSplit=sample(now,210);
 for(const b of recentSplit.bars.slice(i))for(const k of ['open','high','low','close'])b[k]*=2;
 const blocked=engine.technicalSnapshot(recentSplit,now);assert(!blocked.spot);assert.match(blocked.reason,/possible split/);
 const wrong=sample(now,210);
 for(const b of wrong.bars.slice(i))for(const k of ['open','high','low','close'])b[k]*=1.27;
 wrong.bars[205].symbol='OTHER';assert(!engine.technicalSnapshot(wrong,now).spot);
});

test('completed-close structural strikes outside regular session preserve origin, expiry and fail-closed data checks',()=>{
 for(const [stamp,dte,origin,days,expiry] of [
 ['2026-12-11T22:00Z',7,'2026-12-11',7,'2026-12-18'],
 ['2026-12-12T15:00Z',6,'2026-12-11',7,'2026-12-18'],
 ['2026-12-14T13:00Z',4,'2026-12-11',7,'2026-12-18'],
 ['2026-12-14T22:00Z',4,'2026-12-14',4,'2026-12-18']]){
  const t=Date.parse(stamp),x=sample(t,75);x.inputs={dte};x.quote=null;
  const s=engine.technicalSnapshot(x,t);
  assert.equal(s.strikeBasis,'completed-close');assert.equal(s.quote,null);assert.equal(s.spot,x.bars.at(-1).close);
  assert.equal(s.horizon.issueSession,origin);assert.equal(s.horizon.expirationDate,expiry);assert.equal(s.horizon.modelDays,days);
  assert.deepEqual(s.quantitative,engine.distribution(s.spot,engine.volatilityProfile(x.bars),days));
  assert(s.strikes.put.some(Boolean)&&s.strikes.call.some(Boolean));
  for(const side of ['put','call']){let prev=Infinity;for(const z of s.strikes[side]){if(!z)continue;const d=(side==='put'?-1:1)*(z.price-s.spot);assert(d>0&&d<prev);prev=d;}}
  const missing=sample(t,75);missing.inputs={dte};missing.bars.pop();assert(!engine.technicalSnapshot(missing,t).canEvaluate);
  const proof=sample(t,75);proof.inputs={dte};proof.provenance={verified:false};assert(!engine.technicalSnapshot(proof,t).canEvaluate);
 }
 const t=Date.parse('2026-12-14T16:00Z'),x=sample(t,75);x.quote=null;x.inputs={dte:4};assert(!engine.technicalSnapshot(x,t).canEvaluate);
 const closed=Date.parse('2026-12-12T15:00Z'),y=sample(closed,75);y.inputs={dte:1};assert(!engine.technicalSnapshot(y,closed).canEvaluate);
 assert.equal(engine.completedStrikeHorizon(closed,90,'2026-12-11'),null);
});

test('explicit expiration mismatch withholds dated strikes, not structural levels',()=>{
 const x=seal(sample()),valid=engine.technicalSnapshot({...x,inputs:{dte:4,expiration:'2026-12-14'}},now);
 assert(valid.canEvaluate);
 for(const expiry of ['2026-12-15',null,'invalid']){
  const s=engine.technicalSnapshot({...x,inputs:{dte:4,expiration:expiry}},now);
  assert(!s.canEvaluate);assert(s.strikes.put.concat(s.strikes.call).every(z=>!z));
  assert.deepEqual(s.technical.rankedLevels,valid.technical.rankedLevels);
 }
 const closed=Date.parse('2026-12-14T13:00Z'),y=sample(closed,75);y.quote=null;
 assert(engine.technicalSnapshot({...y,inputs:{dte:4,expiration:'2026-12-18'}},closed).canEvaluate);
 assert(!engine.technicalSnapshot({...y,inputs:{dte:4,expiration:'2026-12-21'}},closed).canEvaluate);
});
