'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const period=require('../../perf/phase4-period-attr.cjs');
test('timeframe transitions publish the new pressed state without redundant attributes and keep reset/load',()=>{
 const r=period.test(path.resolve(__dirname,'../../assets/js/price-chart.js'));
 assert.deepEqual(r.switches,{writes:180,changed:180,reset:90,load:90});
 assert.deepEqual(r.same,{writes:0,changed:0,reset:10,load:10});
});
