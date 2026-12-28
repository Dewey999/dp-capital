const test=require('node:test'),assert=require('node:assert/strict');
const {averageSeries}=require('../../assets/js/price-chart.js');
test('completed closes seed EMA and roll SMA without developing quotes',()=>{
 const bars=[1,2,3,6,4].map(close=>({close})).concat({quoteOnly:true,close:10});
 assert.deepEqual(averageSeries(bars,'EMA',3),[null,null,2,4,4,null]);
 assert.deepEqual(averageSeries(bars,'SMA',3),[null,null,2,11/3,13/3,null]);
 assert.ok(averageSeries(bars,'SMA',200).every(v=>v===null));
});
