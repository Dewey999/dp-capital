const test=require('node:test'),assert=require('node:assert/strict');
const {intraday,dailyRows,range,select}=require('../../assets/js/price-chart.js');
const day='2026-12-15',open=Date.parse(day+'T14:30Z'),cal={hours:()=>({open,close:open+23400000}),state:()=>({day})},b={open:10,high:12,low:9,close:11,volume:100};
test('intraday rejects mismatched ticker, malformed, premarket and future data',()=>{const r={ticker:'TEST',day,bars:[{...b,time:open},{...b,time:open+300000},{...b,time:open-300000},{...b,time:open+900000},{...b,date:day}]};assert.equal(intraday(r,'OTHER',cal,open+600000).length,0);assert.deepEqual(intraday(r,'TEST',cal,open+600000).map(x=>x.t),[open,open+300000]);});
test('daily range and period selection',()=>{const rows=dailyRows([{...b,date:'2026-12-14'},{...b,date:'2026-10-01',high:20,volume:200},{...b,date:'bad'}]);assert.equal(select(rows,'1W',day).length,1);assert.deepEqual(range(rows),{low:9,high:20,volume:300});assert.equal(range([]),null);});

const {cursorPrice}=require('../../assets/js/price-chart.js');
test('crosshair price follows vertical plot geometry and excludes volume area',()=>{assert.equal(cursorPrice(4,90,110,108),110);assert.equal(cursorPrice(54,90,110,108),100);assert.equal(cursorPrice(104,90,110,108),90);assert.equal(cursorPrice(105,90,110,108),null);assert.equal(cursorPrice(NaN,90,110,108),null);});
