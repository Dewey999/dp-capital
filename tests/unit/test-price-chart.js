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

const {structuralBounds,chartZones,chartLabelRows}=require('../../assets/js/price-chart.js');
test('nearby immediate levels enter scale without pulling distant zones into view',()=>{
 const levels={support:[{tier:'Immediate',low:11.95,high:11.95},{tier:'Intermediate',low:8,high:9}],resistance:[{tier:'Immediate',low:12.61,high:12.61},{tier:'Major structural',low:14.09,high:14.18}]};
 const b=structuralBounds(12.02,12.59,levels,.04);
 assert.ok(b.lo<11.95&&b.hi>12.61);
 assert.deepEqual(structuralBounds(12.02,12.59,{support:[{tier:'Immediate',low:8,high:8}]},.04),{lo:12.02,hi:12.59});
 assert.deepEqual(chartZones(levels,b.lo,b.hi).map(z=>z.label),['S1 · Immediate','R1 · Immediate']);
});
test('visible labels preserve structural tier identity and skip overlapping text',()=>{
 const levels={resistance:[{tier:'Immediate',low:100,high:101},{tier:'Intermediate',low:101,high:102},{tier:'Intermediate 2',low:110,high:110},{tier:'Major structural',low:119,high:125}]};
 const z=chartZones(levels,90,120);
 assert.deepEqual(z.map(x=>x.label),['R1 · Immediate','R2 · Intermediate','R3 · Intermediate 2','R4 · Major']);
 assert.equal(z[3].boundary,119);
 const labels=chartLabelRows(z,p=>12+(120-p)*3,112);
 assert.ok(labels.some(x=>x.label==='R1 · Immediate'));
 assert.ok(!labels.some(x=>x.label==='R2 · Intermediate'));
 assert.ok(labels.every(x=>x.bottom>=10&&x.bottom<=112));
 assert.deepEqual(chartZones({support:[{tier:'Immediate',low:80,high:130}]},90,120).map(x=>x.boundary),[null]);
});

const {observedQuote,developingQuote}=require('../../assets/js/price-chart.js');
test('quote-only candle tracks only observed prices and never invents volume',()=>{
 const hours={open,close:open+23400000},now=open+660000,quote=(price,t)=>({price,asOf:new Date(t).toISOString()});
 const a=observedQuote(null,quote(11,open+600000),hours,now);
 assert.equal(a.open,11);assert.equal(a.volume,null);assert.equal(a.quoteOnly,true);
 const b=observedQuote(a,quote(12,open+630000),hours,now);
 const c=observedQuote(b,quote(10,open+650000),hours,now);
 assert.deepEqual([c.open,c.high,c.low,c.close],[11,12,10,10]);
 assert.equal(observedQuote(c,quote(99,open+620000),hours,now),c);
 const d=observedQuote(c,quote(13,open+900000),hours,open+900000);
 assert.deepEqual([d.open,d.high,d.low,d.close],[13,13,13,13]);
 assert.equal(observedQuote(c,quote(13,open-1),hours,now),null);
});
test('developing overlay is separate, reconciles with provider bars, rejects stale and invalid quotes',()=>{
 const hours={open,close:open+23400000},now=open+660000,q={price:11.5,asOf:new Date(open+650000).toISOString()},o=observedQuote(null,q,hours,now),completed=[{t:open+300000,close:11,volume:100}];
 assert.equal(developingQuote(completed,o,q,hours,now),o);
 assert.equal(completed.length,1);
 assert.equal(developingQuote([...completed,{t:open+600000,close:11,volume:100}],o,q,hours,now),null);
 assert.equal(developingQuote(completed,o,q,hours,now+121000),null);
 assert.equal(developingQuote(completed,o,{...q,price:12},hours,now),null);
 assert.equal(developingQuote(completed,o,q,hours,hours.close),null);
 assert.equal(developingQuote([],o,q,hours,now),null);
});

const {weekRows,plotSlots,slotAt}=require('../../assets/js/price-chart.js');
const exchange=require('../../assets/js/exchange-calendar.js');
function weeklyFixture(now){
 const bars=exchange.expectedCompleted(now,5).flatMap(date=>{
  const {open}=exchange.hours(date);
  return Array.from({length:15},(_,i)=>({...b,date:new Date(open+(i-1)*1800000).toISOString()}));
 });
 return {ticker:'TEST',intervalMinutes:30,chartVersion:'week-v1',adjustment:'split',feed:'iex',bars};
}
test('1W uses regular completed half hours and exact exchange sessions',()=>{
 const now=Date.parse('2026-12-11T23:00Z'),r=weeklyFixture(now);
 const get=x=>weekRows(x,'TEST','iex',exchange,now);
 r.bars.reverse();r.bars.push(r.bars[2]);
 const rows=get(r);
 assert.equal(rows.length,65);
 assert.equal(rows[0].date,'2026-12-07');
 assert.equal(rows.at(-1).t,Date.parse('2026-12-11T20:30Z'));
 for(const bad of [{ticker:'OTHER'},{feed:'sip'},{intervalMinutes:5},{chartVersion:null},{adjustment:'raw'},{bars:r.bars.slice(15,70)}]){
  assert.deepEqual(get({...r,...bad}),[]);
 }
 const early=Date.parse('2026-11-27T23:00Z');
 assert.equal(weekRows(weeklyFixture(early),'TEST','iex',exchange,early).length,59);
});
test('1W adds the current session only after a completed interval and drops the oldest',()=>{
 const now=Date.parse('2026-12-14T15:01Z'),r=weeklyFixture(now);
 r.bars.push({...b,date:'2026-12-14T14:30Z'},{...b,date:'2026-12-14T15:00Z'});
 const rows=weekRows(r,'TEST','iex',exchange,now);
 assert.equal(rows.length,53);
 assert.equal(rows[0].date,'2026-12-08');
 assert.equal(rows.at(-1).t,Date.parse('2026-12-14T14:30Z'));
});
test('1W daily fallback keeps candles compact and hover aligned',()=>{
 const g={...plotSlots(1200,5,true),count:5};
 assert.equal(g.width,20);
 assert.equal(slotAt(0,g),-1);
 assert.equal(slotAt(600,g),2);
 assert.equal(slotAt(1200,g),-1);
});

const {priceTicks}=require('../../assets/js/price-chart.js');
test('rounded grid prices use natural steps without changing chart bounds or exact price tags',()=>{
 const labels=(lo,hi,h)=>priceTicks(lo,hi,h).map(t=>t.label);
 assert.deepEqual(labels(335.78,438.32,270),['$420','$400','$380','$360','$340']);
 assert.deepEqual(labels(99.6,100.6,180),['$100.50','$100.25','$100.00','$99.75']);
 assert.deepEqual(labels(.075,.133,180),['$0.120','$0.105','$0.090','$0.075']);
 assert.deepEqual(labels(10,10.04,180),['$10.04','$10.03','$10.02','$10.01','$10.00']);
 assert.deepEqual(labels(100,110,180),['$110.0','$107.5','$105.0','$102.5','$100.0']);
 assert.equal(axisPrice(100.123),'$100.12');
});
test('price ticks are unique, bounded, evenly spaced and adapt to height',()=>{
 for(const low of [0.00003,.077,1.234,99.234,1000,1000000]){
  for(const span of [low*.0001,low*.03,low*.9]){
   for(const height of [50,100,180,400,900]){
    const high=low+span,rows=priceTicks(low,high,height);
    assert.ok(rows.length>=1&&rows.length<=6,JSON.stringify({low,high,height,rows}));
    assert.equal(new Set(rows.map(t=>t.label)).size,rows.length);
    for(const t of rows){assert.ok(t.price>=low&&t.price<=high);assert.equal(Number(t.label.slice(1)),t.price);}
    if(rows.length>2){const step=rows[0].price-rows[1].price;
     for(let i=2;i<rows.length;i++)assert.ok(Math.abs(rows[i-1].price-rows[i].price-step)<=Math.max(1e-14,high*1e-12));
    }
   }
  }
 }
 assert.ok(priceTicks(335,438,400).length>priceTicks(335,438,60).length);
 for(const args of [[10,10,180],[NaN,20,100],[10,20,0],[20,10,100]])assert.deepEqual(priceTicks(...args),[]);
});

test('compact monthly chart retains rounded labels when a coarse step leaves only two',()=>{
 assert.deepEqual(priceTicks(110.3,153.6,125).map(t=>t.price),[150,140,130,120]);
 assert.deepEqual(priceTicks(110.3,153.6,50).map(t=>t.price),[140,120]);
 assert.deepEqual(priceTicks(128.2,152.6,125).map(t=>t.price),[150,145,140,135,130]);
 const tiny=priceTicks(.001103,.001536,125);
 assert.deepEqual(tiny.map(t=>t.label),['$0.0015','$0.0014','$0.0013','$0.0012']);
});

test('all common chart ranges aim for the same readable tick density',()=>{
 for(const [lo,hi] of [[148,152],[128,153],[108,154],[108,191],[96,232],[.04,.08],[24,31],[330,439],[1700,3000]]){
  for(const height of [125,160,260]){
   const rows=priceTicks(lo,hi,height);
   assert.ok(rows.length>=4&&rows.length<=6,JSON.stringify({lo,hi,height,rows}));
   for(let i=1;i<rows.length;i++)assert.ok((rows[i-1].price-rows[i].price)/(hi-lo)*height>=18-1e-8);
  }
 }
});

const {priceRails,compactLevelCaption}=require('../../assets/js/price-chart.js');
test('separate price tag rail keeps static labels visible with and without S/R',()=>{
 for(const zones of [true,false]){
  for(const w of [500,1000,1600]){
   const r=priceRails(w,{axisWidth:36,tagWidth:56,gutterWidth:zones?24:0});
   assert.ok(r.tagLeft>=r.pw+r.gutter);
   assert.ok(r.tagLeft+r.tagWidth<=r.axisLeft);
   assert.equal(r.tagWidth,56);
  }
  for(const w of [220,295,390,499]){
   const r=priceRails(w,{axisWidth:36,tagWidth:56,gutterWidth:zones?24:0});
   assert.ok(r.tagLeft>=0&&r.tagLeft+r.tagWidth<=r.pw);
   assert.equal(r.axisLeft,w-36);
  }
 }
});

test('compact rail preserves chart space and meaningful level identifiers',()=>{
 const r=priceRails(1000,{axisWidth:36,tagWidth:56,gutterWidth:24});
 assert.equal(r.pw,880);
 assert.equal(r.gutter,24);
 assert.equal(compactLevelCaption({label:'S1 · Immediate',rank:0}),'S1');
 assert.equal(compactLevelCaption({label:'R4 · Major',rank:3}),'R4 · Major');
 assert.equal(compactLevelCaption({label:'R4 · Vol. ref',rank:3,estimated:true}),'R4 · Vol. ref');
 assert.equal(compactLevelCaption({label:'R4 · Major · Hist. ref',rank:3,recovered:true}),'R4 · Hist');
});

const {loadSession,intradaySlots:sessionSlots}=require('../../assets/js/price-chart.js');
test('closed 1D uses only the latest session after 8 ET, through holidays and weekends',async()=>{
 for(const [time,date] of [['2026-12-12T01:05Z','2026-12-11'],['2026-12-26T18:00Z','2026-12-24'],['2026-12-28T12:00Z','2026-12-24']]){
  const now=Date.parse(time),client={ticker:'TEST',feed:'iex',load:async()=>({bars:[]}),loadWeek:async()=>weeklyFixture(now)};
  const result=await loadSession(client,exchange,{},'',()=>now);
  assert.equal(result.day,date);
  assert.equal(result.rows.length,date.endsWith('24')?7:13);
  assert.ok(result.rows.every(row=>row.date===date));
  assert.equal(sessionSlots(500,result.rows,1800000).positions[1],1);
  assert.equal(await loadSession(client,exchange,{},date,()=>now),null);
 }
});
test('1D prefers five-minute bars and never substitutes yesterday during regular hours',async()=>{
 const date='2026-12-11',client={ticker:'TEST',load:async()=>({ticker:'TEST',day:date,bars:[{...b,t:exchange.hours(date).open}]}),loadWeek:()=>assert.fail()};
 const read=time=>loadSession(client,exchange,{},'',()=>Date.parse(time));
 assert.equal((await read('2026-12-13T15:00Z')).day,date);
 assert.equal(await read('2026-12-14T15:00Z'),null);
});

test('intraday axes keep comparable density and uniform precision across symbols',()=>{
 for(const [lo,hi] of [[392.6,399.9],[154.4,158.4],[139.7,143.9],[272.9,275.8]]){
  const ticks=priceTicks(lo,hi,160);
  assert.ok(ticks.length>=4&&ticks.length<=6);
  assert.equal(new Set(ticks.map(t=>t.label.split('.')[1]?.length??0)).size,1);
 }
 assert.equal(priceTicks(392.6,399.9,160).length,5);
});
test('weekly history seeds averages before the five displayed sessions',()=>{
 const {weeklyHistory,averageSeries}=require('../../assets/js/price-chart.js');
 const now=Date.parse('2026-12-11T23:00Z'),r=weeklyFixture(now);
 const prior=exchange.expectedCompleted(now,6)[0];
 const open=exchange.hours(prior).open;
 for(let i=0;i<13;i++)r.bars.push({...b,date:new Date(open+i*1800000).toISOString()});
 const history=weeklyHistory(r,'TEST','iex',exchange,now);
 const visible=weekRows(r,'TEST','iex',exchange,now);
 assert.equal(history.length,visible.length+13);
 assert.equal(history[13].t,visible[0].t);
 assert.ok(Number.isFinite(averageSeries(history,'EMA',9)[13]));
 assert.equal(averageSeries(history,'SMA',200)[13],null);
});
