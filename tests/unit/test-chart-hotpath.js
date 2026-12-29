'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {replay}=require('../../perf/chart-hotpath.cjs');
test('display-only chart hot-path preserves the exact generated canvas trace across live quote and interaction cases',async()=>{
 const {groups,states}=await replay();
 assert.equal(groups['historical-hover'].draws,120,'crosshair still paints every interaction');
 assert.equal(groups['historical-hover'].selectVisits,0);
 assert.equal(groups['historical-hover'].viewSlices,0);
 assert.equal(groups['historical-hover'].plotScans,0);
 assert.equal(groups['historical-fresh-worker-snapshots'].draws,0,'non-geometric changes do not paint the historical chart');
 assert.equal(groups['geometry-zoom-and-pan'].draws,40);
 assert.equal(groups['live-sparse-and-developing'].draws,242);
 assert.equal(groups['weekly-provider-and-hover'].providerCalls,1);
 assert.equal(groups['weekly-provider-and-hover'].viewSlices,1);
 // Updated for uniform axis precision and spacing (chart v28). These hashes
 // are deterministic synthetic canvas operations and visible element state,
 // not physical screenshots; preserve semantic checks if appearance changes.
 const references={
   'daily-first':'179ed465f3b9294fc72dc078e50cccc1efe9bd936724412a740d5451f183f9d5',
   'historical-hover':'fc1a3740018bd519fd8b14a72e836888a36282a2bb220074d8f2f6d934522a38',
   'historical-fresh-worker-snapshots':'7ccaf626c68103cc277570fd09273e280534601d3a6a3f61974e5098fac6f3a5',
   'geometry-zoom-and-pan':'88a221b8bbd5e0679a9b82053e07ef562c55d77482018fdbbeb1e797507937bb',
   'historical-change-view':'808631041e309a35da1c4155e0a0feee7c2dd50831805d5f09bfa33fd38b599c',
   'live-sparse-and-developing':'12757302a543ffae2a7a7793162b012347662216ad6c0914c1c3be4dcfeaa772',
   'weekly-provider-and-hover':'02879a721bb076f01636a2f98e51df5dd89ca3ede7cd2b693a7b744ce5630462',
   'weekly-exceptional-quote-flag':'2ea464e36d58631e3167560908891c43b38c13f45c6b642966a76243765651b7',
   'invalidations':'727ae847e6a9da7920082544a9132735b3a945b6af020857a3dea090a4b0be99',
 };
 assert.deepEqual(states,references);
});

test('unchanged intraday inputs and crosshair skip redraws but quote expiry repaints',async()=>{
 const {groups}=await replay(undefined,true);
 for(const key of ['same-live-inputs','same-crosshair']){
  assert.equal(groups[key].draws,0);
  assert.equal(groups[key].providerCalls,0);
 }
 assert.equal(groups['live-price-change'].draws,1);
 assert.equal(groups['freshness-boundary'].draws,1);
});
