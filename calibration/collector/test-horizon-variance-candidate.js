'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {integratedVariance,challenger,pairedScore}=require('./horizon-variance-candidate.cjs');
const engine=require('./session-snapshot-candidate.cjs');
const {expectedCompleted}=require('./session-quality-candidate.cjs');
const source=require('./read-dashboard.cjs')();
const select=new Function(source.match(/function dpStrikeCandidates\(s\)\{[\s\S]*?(?=\nfunction dpRenderStrikeLevels)/)[0]+';return dpStrikeCandidates')();
test('integrated variance cannot shrink across 1–90 DTE even with sharp regime changes',()=>{
 for(const profile of [{short:.9,baseline:.1,long:.05},{short:.1,baseline:.9,long:1.5},{short:.4,baseline:.4,long:.4}]){
  let prior=0;
  for(let d=1;d<=90;d++){const v=integratedVariance(profile,d);assert.ok(v>prior);prior=v;}
  assert.ok(Math.abs(integratedVariance(profile,7)-7*profile.short**2/365)<1e-12);
 }
 assert.equal(integratedVariance({short:.4,baseline:null,long:.4},14),null);
 assert.equal(integratedVariance({short:.4},7),7*.4*.4/365);
 for(const d of [0,91,1.5,null])assert.equal(integratedVariance({short:.4},d),null);
});
test('real selector stays unchanged at short horizons; fixed-strike scoring uses identical outcomes',()=>{
 const now=Date.parse('2026-12-10T15:00Z');
 const {fixture,settle}=require('./fixture-v3.cjs');
 const {issue}=require('./receipt-v3.cjs');
 for(let dte=1;dte<=90;dte++){
  const s=engine.technicalSnapshot(fixture(now,dte),now),spot=s.spot;
  assert.ok(s.canEvaluate);const before=JSON.stringify(s),r=challenger(s,select);assert.ok(r);
  assert.equal(JSON.stringify(s),before);assert.equal(r.releaseEligible,false);
  if(dte<=10){assert.ok(Math.abs(r.variance-r.baselineVariance)<1e-12);assert.deepEqual(r.baselineStrikes,r.candidateStrikes);}
  for(const strikes of [r.baselineStrikes,r.candidateStrikes])for(const side of ['put','call']){
   const prices=strikes[side].filter(Boolean).map(x=>x.price);
   for(const [i,p] of prices.entries()){
    assert.ok(Math.abs(p*100-Math.round(p*100))<1e-8);
    assert.ok(side==='put'?p<spot:p>spot);
    if(i)assert.ok(side==='put'?p>prices[i-1]:p<prices[i-1]);
   }
  }
  const receipt=issue(s),settlement=settle(receipt),future=settlement.bars;
  assert.equal(pairedScore(r,spot,[future[0]]),null);
  const scored=pairedScore(receipt,settlement);assert.equal(scored.rows.length,6);assert.equal(scored.releaseEligible,false);
  assert.ok(scored.rows.some(x=>x.fixed));
  for(const row of scored.rows)if(row.fixed){
   assert.equal(row.fixed.y,Number(row.side==='put'?future[0].close>row.fixed.strike:future[0].close<row.fixed.strike));
   assert.ok(row.fixed.baselineBrier>=0&&row.fixed.baselineBrier<=1&&row.fixed.candidateBrier>=0&&row.fixed.candidateBrier<=1);
   if(dte<=10)assert.ok(Math.abs(row.fixed.baselineBrier-row.fixed.candidateBrier)<1e-12);
  }
 }
});
