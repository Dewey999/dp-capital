'use strict';
// Deterministic actual chart entrypoint and canvas command trace. No browser,
// account/provider traffic or wall-time claims. Generated bars only.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const sha=x=>crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex');
const names=['selectVisits','viewSlices','plotScans','clockLabels','draws','providerCalls'];
async function replay(root=path.resolve(__dirname,'..'),probe=false){
 const read=name=>fs.readFileSync(path.join(root,'assets/js',name+'.js'),'utf8');
 const chart=read('price-chart');
 const counts=Object.fromEntries(names.map(x=>[x,0])),groups={},states={};
 let now=Date.parse('2026-12-16T15:34:50Z'),cb=null,theme=0,trace=[],ticker='AAA',day='2026-12-16',account='mine',feedBars=12,weeklyFlag=false;
 const els=new Map(),globalEvents=new Map();
 const periods=['1D','1W','1M','3M','6M','1Y','YTD','MAX'].map(pcPeriod=>({dataset:{pcPeriod},pressed:String(pcPeriod==='1D'),getAttribute(){return this.pressed;},setAttribute(_,v){this.pressed=v;}}));
 const buttons=['line','candles'].map(pcType=>({dataset:{pcType},setAttribute(){}}));
 let styleState={font:'',strokeStyle:'#000',fillStyle:'#000',textAlign:'left',textBaseline:'alphabetic',lineWidth:1,globalAlpha:1};
 const context=new Proxy({measureText(s){return {width:String(s).length*6+(styleState.font.includes('600')?2:0)}},clearRect(...args){counts.draws++;trace=[['clearRect',args]];},
  setLineDash(a){styleState.dash=Array.from(a)},
 },{get(obj,k){if(k in obj)return obj[k];if(k in styleState)return styleState[k];return (...args)=>trace.push([k,args,{...styleState}]);},set(_,k,v){styleState[k]=v;return true}});
 function $(id){
  if(!els.has(id)){const attrs={},classes=new Set(),ev={},style={};
   style.setProperty=(k,v)=>{style[k]=String(v)};
   style.removeProperty=k=>{delete style[k]};
   style.getPropertyValue=k=>style[k]||'';
   els.set(id,{id,dataset:{},style,hidden:false,checked:false,disabled:false,textContent:'',title:'',clientWidth:800,clientHeight:240,
    getClientRects:()=>[{}],getBoundingClientRect:()=>({left:0,top:0,width:$(id).clientWidth,height:$(id).clientHeight}),
    classList:{remove:x=>classes.delete(x),add:x=>classes.add(x),contains:x=>classes.has(x)},setAttribute:(k,v)=>{attrs[k]=String(v)},getAttribute:k=>attrs[k]??null,
    addEventListener:(k,fn)=>{ev[k]=fn},call:(k,e={})=>ev[k]?.(e),setPointerCapture(){},getContext:()=>context,querySelectorAll:s=>s==='[data-pc-period]'?periods:s==='[data-pc-type]'?buttons:[]});
  }return els.get(id)
 }
 $('dpPcVolume').checked=$('dpPcSR').checked=true;
 const dateClass=class extends Date{static now(){return now;}};
 const intl={...Intl,NumberFormat:Intl.NumberFormat,DateTimeFormat:function(...a){if(a[0]===undefined)a[0]='en-US';const f=new Intl.DateTimeFormat(...a);return new Proxy(f,{get(obj,k){if(k==='format')return (...b)=>{if(a[1]?.hour&&a[1]?.minute&&!a[1]?.year)counts.clockLabels++;return obj.format(...b)};const v=obj[k];return typeof v==='function'?v.bind(obj):v}})}};
 const env=vm.createContext({Date:dateClass,Intl:intl,AbortController,document:{getElementById:$,addEventListener:(k,f)=>globalEvents.set(k,f),hidden:false},
  getComputedStyle:()=>({getPropertyValue:k=>['--muted','--border','--text','--green','--red'].includes(k)?k+theme:''}),requestAnimationFrame:f=>(cb=f,1),setTimeout:()=>0,clearTimeout(){},
  scanRows:n=>{counts.selectVisits+=n},countSlice:()=>counts.viewSlices++,scanPlot:n=>{counts.plotScans+=n}});
 // Count exact production work sites (rather than globally monkey-patching
 // built-ins). A source-site not present indicates removed work.
 let instrumented=chart.replace('return rows.filter(b=>b.date>=start&&b.date<=day);','scanRows(rows.length);return rows.filter(b=>b.date>=start&&b.date<=day);')
  .replace('rows=a.slice(end-n,end);','rows=(countSlice(),a.slice(end-n,end));')
  .replace('rows=a.slice(end-count,end);','rows=(countSlice(),a.slice(end-count,end));')
  .replace('range(rows.filter(b=>!b.quoteOnly))','range(rows.filter(b=>(scanPlot(1),!b.quoteOnly)))')
  .replace('rows.filter(b=>!b.quoteOnly).map(b=>b.volume)','rows.filter(b=>(scanPlot(1),!b.quoteOnly)).map(b=>b.volume)')
  .replace('for(const b of rows)if(!b.quoteOnly){low=Math.min','for(const b of rows){scanPlot(1);if(!b.quoteOnly){low=Math.min')
  .replace('maxV=Math.max(maxV,b.volume);}\n const range=','maxV=Math.max(maxV,b.volume);}}\n const range=');
 assert.notEqual(instrumented,chart);
 vm.runInContext(read('exchange-calendar'),env);vm.runInContext(instrumented,env);
 const fixture=(date,i)=>({date,open:101+i/100,low:99+i/100,high:105+i/100,close:102+i/100,volume:i+1000});
 const sessions=()=>Array.from(env.dpExchange.expectedCompleted(now,750));
 let history=sessions().map(fixture),quote={price:108,previousClose:102,asOf:new Date(now).toISOString()},sourceLevels={support:[{tier:'Immediate',low:102,high:103},{tier:'Intermediate',low:100,high:101,estimated:true}],resistance:[{tier:'Immediate',low:110,high:110.5,recovered:true,kind:'tentative'}]};
 const allIds=['dpPcEmpty','dpPcDeveloping','dpPcReadout','dpPcStamp','dpPcSource','dpPcLivePrice','dpPcHoverPrice','dpPcHoverTime','dpPcHoverVolume','dpPcHoverReadout','dpPcReset','dpPrDayHigh','dpPrDayLow','dpPrYearHigh','dpPrVol','dpPrOpen','dpPrPrev','v113SupportDistance','v114SupportSecondaryDistance'];
 const snapshot=()=>({trace:sha(trace),fields:sha(allIds.map(id=>{const e=$(id);return [id,e.hidden,e.hidden&&id.startsWith('dpPc')?null:e.textContent,e.disabled,e.hidden?null:e.dataset,e.hidden?null:[e.style.left,e.style.top,e.style.width]];}))});
 const frame=()=>{const f=cb;cb=null;if(f)f();return snapshot()};
 const next=()=>new Promise(setImmediate);
 function q() {return {...quote,asOf:new Date(now).toISOString()};}
 function sync(){
  env.DPPriceChart.sync({ticker,scope:[account,ticker].join('|'),history,quote,levels:sourceLevels,feed:'iex',canLoad:true,
    load:async()=>{counts.providerCalls++;const h=env.dpExchange.hours(day);return {ticker,day,source:'Alpaca IEX',bars:Array.from({length:feedBars},(_,i)=>({...fixture(day,i),time:h.open+300000*i}))}},
    loadWeek:async()=>{counts.providerCalls++;const hh=env.dpExchange.expectedCompleted(now,5);const bars=Array.from(hh).flatMap((d,i)=>Array.from({length:13},(_,j)=>({...fixture(d,i*13+j),time:env.dpExchange.hours(d).open+j*1800000,...(weeklyFlag&&i===4&&j===12?{quoteOnly:true,asOf:env.dpExchange.hours(d).open}: {})})));
      return {ticker,chartVersion:'week-v1',intervalMinutes:30,adjustment:'split',feed:'iex',bars}}});
 }
 function checkQuote(){
  const tag=$('dpPcLivePrice'),top=parseFloat(tag.style.top);
  assert.equal(tag.hidden,false);
  assert.equal(tag.textContent,'$'+quote.price.toFixed(2));
  assert.ok(trace.some(([op,args])=>op==='arc'&&args[1]===top),'quote dot aligned with tag');
  assert.ok(trace.some(([op,args])=>op==='moveTo'&&args[0]===0&&args[1]===top),'guide aligned with tag');
 }
 const ctl=p=>periods.find(b=>b.dataset.pcPeriod===p).onclick();
 const canvas=$('dpPcCanvas'),pointer={pointerType:'mouse',pointerId:1,clientX:0,clientY:0};
 const move=(x,y)=>canvas.call('click',{...pointer,clientX:x,clientY:y});
 const wheel=y=>canvas.call('wheel',{ctrlKey:true,deltaY:y,preventDefault(){}});
 const group=async(name,fn)=>{const start={...counts};const samples=await fn();groups[name]=Object.fromEntries(names.map(k=>[k,counts[k]-start[k]]));states[name]=sha(samples);};
 await group('daily-first',async()=>{ctl('1Y');sync();await next();return [frame()]});
 await group('historical-hover',async()=>Array.from({length:120},(_,i)=>{move(25+i*4,40+i%90);return frame()}));
 await group('historical-fresh-worker-snapshots',async()=>Array.from({length:60},(_,i)=>{
   sourceLevels=Object.fromEntries(Object.entries(sourceLevels).map(([side,v])=>[side,v.map(x=>({...x,distance:i/100,source:'tick-'+i}))]));
   quote={...quote,price:108+i/100};sync();return frame();
 }));
 await group('geometry-zoom-and-pan',async()=>{
  const out=[];for(let i=0;i<20;i++){wheel(i%2?1:-1);out.push(frame());}
  canvas.call('pointerdown',{...pointer,clientX:250});for(let i=0;i<20;i++){canvas.call('pointermove',{...pointer,clientX:250+i*4,clientY:75});move(250+i*4,75);out.push(frame())}
  canvas.call('pointerup');return out;
 });
 await group('historical-change-view',async()=>{
  // All visual controls must continue invalidating without a quote or history replacement.
  const out=[];for(const k of ['1M','3M','6M','MAX','1Y','YTD']){ctl(k);out.push(frame());checkQuote()}
  buttons[0].onclick();out.push(frame());buttons[1].onclick();out.push(frame());
  $('dpPcSR').checked=false;$('dpPcSR').onchange();out.push(frame());$('dpPcSR').checked=true;$('dpPcSR').onchange();out.push(frame());
  $('dpPcVolume').checked=false;$('dpPcVolume').onchange();out.push(frame());$('dpPcVolume').checked=true;$('dpPcVolume').onchange();out.push(frame());
  theme++;globalEvents.get('dpAppearanceChanged')();out.push(frame());
  return out;
 });
 await group('live-sparse-and-developing',async()=>{
  const out=[];ctl('1D');quote=q();sync();await next();out.push(frame());assert.notEqual($('dpPrVol').textContent,'—','valid mock intraday bars required');assert.match($('dpPcStamp').textContent,/completed bars/);
  // 12 completed five-minute bars then a changing quote-only candle; source
  // bars remain unchanged until periodic mock provider refresh.
  for(let i=0;i<180;i++){now+=10;quote={...q(),price:108+(Math.sin(i/9)/2)};sync();move(25+(i*3)%650, i%2?50:210);out.push(frame());}
  // No new quotes, repeated hover: quote-only candle can be reused while it is fresh.
  for(let i=0;i<60;i++){move(25+(i*7)%650,90);out.push(frame());}
  if(probe){
   const before=frame();
   await group('same-live-inputs',async()=>Array.from({length:60},()=>{
    quote={...quote};sync();const after=frame();assert.deepEqual(after,before);return after;
   }));
   canvas.call('pointermove',{...pointer,clientX:30,clientY:70});const fixed=frame();
   await group('same-crosshair',async()=>Array.from({length:60},(_,i)=>{
    canvas.call('pointermove',{...pointer,clientX:30+i%2,clientY:70});
    const after=frame();assert.deepEqual(after,fixed);return after;
   }));
   await group('live-price-change',async()=>{
    quote={...quote,price:quote.price+1};sync();const updated=frame();
    assert.notDeepEqual(updated,fixed);return [updated];
   });
   await group('freshness-boundary',async()=>{
    now+=120000;sync();frame();
    assert.doesNotMatch($('dpPcReadout').textContent,/last reported/);
    now+=1;sync();const stale=frame();
    assert.match($('dpPcReadout').textContent,/last reported/);
    assert.doesNotMatch($('dpPcStamp').textContent,/quote-only/);
    return [stale];
   });
  }
  now+=120001;globalEvents.get('visibilitychange')();await next();out.push(frame()); // developing quote expiry still computed
  return out;
 });
 await group('weekly-provider-and-hover',async()=>{
  ctl('1W');await next();const out=[frame()];checkQuote();assert.match($('dpPcSource').textContent,/30m ET/,'valid mock weekly response required');
  for(let i=0;i<80;i++){move(25+i*6,80);out.push(frame())}
  return out;
 });
 await group('weekly-exceptional-quote-flag',async()=>{
  weeklyFlag=true;now+=1800000;sync();await next();canvas.call('pointerleave');const out=[frame()];
  assert.match($('dpPcSource').textContent,/30m ET/);
  assert.match($('dpPcReadout').textContent,/Developing quote-only/);
  weeklyFlag=false;return out;
 });
 await group('invalidations',async()=>{
  const out=[];ctl('1Y');out.push(frame());
  sourceLevels={...sourceLevels,support:[{tier:'Immediate',low:97,high:99}]};sync();out.push(frame());
  history=history.map((b,i)=>i===history.length-1?{...b,low:70}:b);sync();out.push(frame());
  now+=86400000;day='2026-12-17';quote=q();sync();await next();out.push(frame());
  ticker='BBB';history=[];quote={};sourceLevels=null;sync();await next();out.push(frame());assert.equal($('dpPrYearHigh').textContent,'—');
  // Switch owner with new data and then revisit same ticker.
  account='other';history=sessions().map(fixture);quote={price:77,previousClose:76,asOf:new Date(now).toISOString()};sourceLevels={};sync();await next();out.push(frame());
  return out;
 });
 return {groups,states};
}
module.exports={replay};
if(require.main===module)(async()=>{const inputs=process.argv.slice(2);const results={};for(const root of inputs.length?inputs:[path.resolve(__dirname,'..')])results[path.basename(root)]=await replay(root);console.log(JSON.stringify(results,null,2));})().catch(e=>{console.error(e);process.exitCode=1});
