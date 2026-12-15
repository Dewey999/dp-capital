const test=require('node:test'),assert=require('node:assert/strict');
const {intraday,dailyRows,range,select}=require('../../assets/js/price-chart.js');
const day='2026-12-15',open=Date.parse(day+'T14:30Z'),cal={hours:()=>({open,close:open+23400000}),state:()=>({day})},b={open:10,high:12,low:9,close:11,volume:100};
test('intraday rejects mismatched ticker, malformed, premarket and future data',()=>{const r={ticker:'TEST',day,bars:[{...b,time:open},{...b,time:open+300000},{...b,time:open-300000},{...b,time:open+900000},{...b,date:day}]};assert.equal(intraday(r,'OTHER',cal,open+600000).length,0);assert.deepEqual(intraday(r,'TEST',cal,open+600000).map(x=>x.t),[open,open+300000]);});
test('daily range and period selection',()=>{const rows=dailyRows([{...b,date:'2026-12-14'},{...b,date:'2026-10-01',high:20,volume:200},{...b,date:'bad'}]);assert.equal(select(rows,'1W',day).length,1);assert.deepEqual(range(rows),{low:9,high:20,volume:300});assert.equal(range([]),null);});

const {cursorPrice}=require('../../assets/js/price-chart.js');
test('crosshair price follows vertical plot geometry and excludes volume area',()=>{assert.equal(cursorPrice(12,90,110,108),110);assert.equal(cursorPrice(54,90,110,108),100);assert.equal(cursorPrice(96,90,110,108),90);assert.equal(cursorPrice(97,90,110,108),null);assert.equal(cursorPrice(NaN,90,110,108),null);});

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

const {viewWindow,axisPrice,timeTag}=require('../../assets/js/price-chart.js');
test('reset state reflects effective zoom and pan and follows width',()=>{
 assert.deepEqual(viewWindow(200,372),{normal:100,count:100,back:0,changed:false});
 assert.deepEqual(viewWindow(200,372,80,20),{normal:100,count:80,back:20,changed:true});
 assert.deepEqual(viewWindow(200,372,100,0),{normal:100,count:100,back:0,changed:false});
 assert.deepEqual(viewWindow(8,372,Infinity,20),{normal:8,count:8,back:0,changed:false});
 assert.equal(viewWindow(0,372).changed,false);
 assert.equal(viewWindow(200,672).changed,false);
});
test('axis tags share precision and time labels stay inside plot',()=>{
 assert.equal(axisPrice(147.18),'$147.18');assert.equal(axisPrice(1.234),'$1.234');assert.equal(axisPrice(.1234),'$0.1234');
 assert.deepEqual(timeTag(2,60,240),{left:0,width:60});
 assert.deepEqual(timeTag(120,60,240),{left:90,width:60});
 assert.deepEqual(timeTag(238,60,240),{left:180,width:60});
});

const {candleWidth,zoneDistance,fullVolume}=require('../../assets/js/price-chart.js');
test('candle width is proportionate and bounded; nearest-zone distance uses actual quote',()=>{assert.equal(candleWidth(100),40);assert.equal(candleWidth(10),6.2);assert.equal(zoneDistance({low:90,high:95},100),-5);assert.equal(zoneDistance({low:105,high:110},100),5);assert.equal(zoneDistance({low:95,high:105},100),0);assert.equal(zoneDistance(null,100),null);assert.equal(fullVolume(123456),'123,456');});
