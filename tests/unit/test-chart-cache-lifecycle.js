'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const {replay}=require('../../perf/chart-cache-lifecycle.cjs');
test('30 chart owner/ticker cycles reset one-entry render caches and keep listener count bounded',async()=>{
 const r=await replay(path.resolve(__dirname,'../..'));
 assert.equal(r.scopeChanges,30);assert.equal(r.cacheResetAssertions,30);
 assert.equal(r.lateAbortedResponseRejected,true);assert.equal(r.hiddenOwnerReset,true);
 assert.equal(r.finalListeners,r.initialListeners);assert.equal(r.perScopeFlightCountAfterSettlement,0);
});
