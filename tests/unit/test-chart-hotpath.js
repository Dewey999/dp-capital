'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {replay}=require('../../perf/chart-hotpath.cjs');
test('display-only chart hot-path preserves the exact generated canvas trace across live quote and interaction cases',async()=>{
 const {groups,states}=await replay();
 assert.equal(groups['historical-hover'].draws,120,'crosshair still paints every interaction');
 assert.equal(groups['historical-hover'].selectVisits,0);
 assert.equal(groups['historical-hover'].viewSlices,0);
 assert.equal(groups['historical-hover'].plotScans,0);
 assert.equal(groups['historical-fresh-worker-snapshots'].draws,59,'quote changes move the marker');
 assert.equal(groups['geometry-zoom-and-pan'].draws,40);
 assert.equal(groups['live-sparse-and-developing'].draws,242);
 assert.equal(groups['weekly-provider-and-hover'].providerCalls,1);
 assert.equal(groups['weekly-provider-and-hover'].viewSlices,1);
 // Updated for current quote and spaced level captions (chart v33). These hashes
 // are deterministic synthetic canvas operations and visible element state,
 // not physical screenshots; preserve semantic checks if appearance changes.
 const references={
   'daily-first':'fbbba164096feecc4df8dcb527c968b7858eab90caf6f6259f160071eacd4e40',
   'historical-hover':'8b5d26a5784aae6ecc250aa51bf0414ed4b171591ec513fa3ace7246131dcb3d',
   'historical-fresh-worker-snapshots':'164678c2b0ac36b23267977e4251d613e2fa8daae827589bef70438ddf7b4127',
   'geometry-zoom-and-pan':'a9bad948ea8ba943187eaa16918cbb3a561850a9b0635b4a96b08d5377b3f20e',
   'historical-change-view':'54d0c86ea9d6a65455e0828026627b4f8a28607199d40b694b839004fd59e4e1',
   'live-sparse-and-developing':'cbaa88795119859d414c76c2fc4cab9f5442f6ecdf219e2bd7d1e148961e8b4d',
   'weekly-provider-and-hover':'15982ecee49378bf67ff33985b91354645c24b39c5e86f56acf3675af1fe6f5d',
   'weekly-exceptional-quote-flag':'b3931e7c72d55b1150849156c226e2b821d7dd97a49e847c423fb7cd2f68e072',
   'invalidations':'62ea5be2ba3ad18a5fa117fb5ace254a3282182bfdefe45a95cd756cc44590b3',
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
