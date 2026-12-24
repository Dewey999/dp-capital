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
 // Compared to cfd94a8 / ad7d0f2 / 98d73c4 when recorded. These hashes
 // are deterministic synthetic canvas operations and visible element state,
 // not physical screenshots; preserve semantic checks if appearance changes.
 const references={
   'daily-first':'7d0155961c1ad5be49aa016c3b96bd301c4e4c29b28edacf7763c4dfa5288279',
   'historical-hover':'0232973de17cd328b128560b633c48dd60b6bccd198ad0cee8475742a98e79eb',
   'historical-fresh-worker-snapshots':'a42ebb0212957ca87c572f1ed2e9c550bc32fa901b50923f54d7f9364b16113c',
   'geometry-zoom-and-pan':'c2282042a5fa96c3478ec6d993b42d5f879d96e4237eaf5f12dc48d452eaab26',
   'historical-change-view':'6860e88e4afce2a6989e9f813ff0d8ced010ae4f28aa9aa9742a435aa33ab21c',
   'live-sparse-and-developing':'05ad2d2effc90f985de3ef74d889e1b938590d3102c88115432489aaf7d8d3a3',
   'weekly-provider-and-hover':'7a6afe39906bcde8bfcc2fb70cabf14210de7bca326a239fd9632b3cd32e9131',
   'weekly-exceptional-quote-flag':'408d8ea07e7f54bf98e44d47ace43b1e30dd876c66a730dd1d385997a92176ba',
   'invalidations':'2e2a86e8511fe38ec4db9b0f48c33cd6322e4a1b10d49b97249426a7e8aa588c',
 };
 assert.deepEqual(states,references);
});
