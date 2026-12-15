const test=require('node:test'),assert=require('node:assert/strict');
const {intraday,dailyRows,range,select}=require('../../assets/js/price-chart.js');
const day='2026-12-15',open=Date.parse(day+'T14:30Z'),cal={hours:()=>({open,close:open+23400000}),state:()=>({day})},b={open:10,high:12,low:9,close:11,volume:100};
test('intraday rejects mismatched ticker, malformed, premarket and future data',()=>{const r={ticker:'TEST',day,bars:[{...b,time:open},{...b,time:open+300000},{...b,time:open-300000},{...b,time:open+900000},{...b,date:day}]};assert.equal(intraday(r,'OTHER',cal,open+600000).length,0);assert.deepEqual(intraday(r,'TEST',cal,open+600000).map(x=>x.t),[open,open+300000]);});
test('daily range and period selection',()=>{const rows=dailyRows([{...b,date:'2026-12-14'},{...b,date:'2026-10-01',high:20,volume:200},{...b,date:'bad'}]);assert.equal(select(rows,'1W',day).length,1);assert.deepEqual(range(rows),{low:9,high:20,volume:300});assert.equal(range([]),null);});

const {cursorPrice}=require('../../assets/js/price-chart.js');
test('crosshair price follows vertical plot geometry and excludes volume area',()=>{assert.equal(cursorPrice(4,90,110,108),110);assert.equal(cursorPrice(54,90,110,108),100);assert.equal(cursorPrice(104,90,110,108),90);assert.equal(cursorPrice(105,90,110,108),null);assert.equal(cursorPrice(NaN,90,110,108),null);});

const {rangeMarker}=require('../../assets/js/price-chart.js');
test('observed range stays visible for new lows, highs and unavailable quotes',()=>{
 const r={low:123.54,high:243.34};
 assert.deepEqual(rangeMarker(r,121.32),{position:0,status:'below'});
 assert.deepEqual(rangeMarker(r,250),{position:100,status:'above'});
 assert.deepEqual(rangeMarker(r,r.low),{position:0,status:'within'});
 assert.deepEqual(rangeMarker(r,r.high),{position:100,status:'within'});
 assert.deepEqual(rangeMarker(r,NaN),{position:null,status:'unavailable'});
 assert.deepEqual(rangeMarker({low:10,high:10},10),{position:50,status:'within'});
 assert.equal(rangeMarker(null,10),null);
 assert.equal(rangeMarker({low:10,high:9},10),null);
});
