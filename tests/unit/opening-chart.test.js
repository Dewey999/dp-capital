const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');

test('1D uses fresh session quotes alone until completed bars arrive',async()=>{
 const day='2026-12-16',open=Date.parse(day+'T14:30:00Z');
 let now=open+120000,draw,timer,response,requests=0,dots=0;
 const elements={},noop=()=>{},line={setAttribute:noop,dataset:{pcType:'line'}};
 const rects=[],lines=[],labels=[];
 const ctx=new Proxy({fillRect:(...r)=>rects.push(r),lineTo:x=>lines.push(x),fillText:(...a)=>labels.push(a),measureText:()=>({width:40}),arc:()=>dots++},{get:(obj,k)=>obj[k]??noop});
 const getElementById=id=>elements[id]??={
  dataset:{},classList:{remove:noop},style:{setProperty:noop,removeProperty:noop},
  getClientRects:()=>[{}],setAttribute:noop,addEventListener:noop,getContext:()=>ctx,
  querySelectorAll:s=>s==='[data-pc-type]'?[line,candles]:[],clientWidth:720,clientHeight:260
 };
 const candles={setAttribute:noop,dataset:{pcType:'candles'}};
 const root=vm.createContext({
  Date:class extends Date{static now(){return now}},AbortController,
  requestAnimationFrame:f=>{draw=f;return 1},setTimeout:(fn,ms)=>{timer={fn,ms};return 1},
  clearTimeout:()=>{timer=null},document:{getElementById,addEventListener:noop},
  getComputedStyle:()=>({getPropertyValue:()=>''})
 });
 for(const file of ['exchange-calendar','price-chart'])
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../../assets/js/'+file+'.js'),'utf8'),root);
 const quote={price:101,asOf:new Date(now).toISOString()};
 const sync=async(q=quote,scope='A')=>{
  root.DPPriceChart.sync({ticker:'TEST',scope,quote:q,canLoad:true,load:()=>{requests++;return response}});
  await new Promise(setImmediate);draw();
 };
 const candle=time=>({time,open:100,low:99,high:103,close:102,volume:500});
 response={ticker:'TEST',day:'2026-12-15',bars:[candle(open-86400000)]};
 await sync();
 assert.equal(elements.dpPcEmpty.hidden,true);
 assert.match(elements.dpPcDeveloping.textContent,/Quote only/);
 assert.equal(elements.dpPcLivePrice.hidden,false);
 for(const id of ['dpPrOpen','dpPrVol','dpPrDayHigh'])assert.equal(elements[id].textContent,'—');
 line.onclick();draw();assert.equal(dots,1);
 now+=timer.ms;timer.fn();draw();
 assert.equal(elements.dpPcEmpty.hidden,false);
 assert.match(elements.dpPcEmpty.textContent,/9:35/);
 now=open+290000;
 response={ticker:'TEST',day,bars:[]};
 await sync({...quote,asOf:new Date(now).toISOString()});
 assert.equal(elements.dpPcEmpty.hidden,true);
 const before=requests;
 response.bars=[candle(open)];
 now+=timer.ms;timer.fn();await new Promise(setImmediate);draw();
 assert.equal(requests,before+1);
 assert.equal(elements.dpPcDeveloping.hidden,true);
 assert.equal(elements.dpPrOpen.textContent,'$100.00');
 assert.equal(elements.dpPrVol.textContent,'500');
 assert.equal(elements.dpPrDayHigh.textContent,'$103.00');
 assert.equal(timer,null);
 // Reproduce the first 17 minutes with three bars and a developing quote.
 now=open+17*60000;
 response.bars=[0,1,2].map(i=>candle(open+i*300000));
 elements.dpPcVolume.checked=true;
 candles.onclick();rects.length=labels.length=0;
 await sync({...quote,asOf:new Date(now).toISOString()});
 const bodies=rects.filter(r=>r[2]===24);
 assert.equal(bodies.length,7);
 const centers=bodies.map(r=>r[0]+12);
 const start=centers[0];
 assert.equal(start,28);
 assert.deepEqual(centers.map(x=>x-start),[0,0,56,56,112,112,168]);
 const times=labels.filter(([t])=>t.includes('AM'));
 assert.ok(times.length>=2);
 assert.ok(times.some(([t,x])=>t.includes('9:47')&&x+20===start+168));
 assert.ok(times.some(([t,x])=>t.includes('9:30')&&x+20===start));
 line.onclick();lines.length=0;draw();
 for(const offset of [56,112,168])assert.ok(lines.includes(start+offset));
 response.bars=[];
 for(const t of [open-1,now+1,now-120001]){
  await sync({...quote,asOf:new Date(t).toISOString()},String(t));
  assert.equal(elements.dpPcEmpty.hidden,false);
  assert.equal(elements.dpPcLivePrice.hidden,true);
 }

 now=Date.parse('2026-12-27T20:48Z');
 response={ticker:'TEST',day:'2026-12-24',bars:[candle(Date.parse('2026-12-24T14:30Z'))]};
 await sync(null,'holiday');
 assert.equal(elements.dpPrOpen.textContent,'$100.00');
 assert.equal(elements.dpPrVol.textContent,'500');
 assert.match(elements.dpPrDayLabel.textContent,/2026-12-24/);
 now=Date.parse('2026-12-28T14:31Z');
 await sync(null,'holiday');
 assert.equal(elements.dpPrVol.textContent,'—');
});
