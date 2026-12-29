'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {replay}=require('../../perf/chart-invalidation.cjs');
test('real sync path skips unchanged historical canvases with estimated levels but preserves live DOM and invalidation',async()=>{
 const {cold,repeat,readouts}=await replay();
 assert.ok(cold.draws>=1&&cold.providerCalls===1);
 assert.ok(cold.dateCutoffs<10,'annual cutoff should not be converted once per candle');
 assert.equal(repeat.draws,59,'only changed quotes repaint the marker');
 assert.equal(repeat.rangeScans12,0);
 assert.equal(repeat.providerCalls,0);
 assert.notEqual(readouts[0].v113SupportDistance,readouts[1].v113SupportDistance);
 assert.match(readouts[1].dpPcReadout,/Quote [$]110[.]59/);
});
