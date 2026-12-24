'use strict';
// Isolated closure witness. Actual chart entrypoint, fake providers/DOM. No
// browser timing, accounts, credential access or real market observations.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
async function replay(root,{cycles=30,dailyBars=25}={}){
 assert.ok(Number.isInteger(cycles)&&cycles>=1&&cycles<=2000);assert.ok(Number.isInteger(dailyBars)&&dailyBars>=25&&dailyBars<=750);
 const read=f=>fs.readFileSync(path.join(root,'assets/js',f+'.js'),'utf8');
 let source=read('price-chart');
 // Only in the isolated fixture, not an application debug surface.
 assert.equal(source.split('root.DPPriceChart={sync,setType};').length,2);
 source=source.replace('root.DPPriceChart={sync,setType};','root.DPPriceChart={sync,setType,witness:()=>({selectedDays,developingRows,viewportData,timeLabels,scope:s.scope,daily,week,bars,shown,geometry,flight,weekFlight})};');
 let cb=null,now=Date.parse('2026-12-16T16:02:00Z'),hidden=false,listenerCount=0;
 const els=new Map(),events={},periods=['1D','1Y','1W'].map(pcPeriod=>({dataset:{pcPeriod},pressed:String(pcPeriod==='1D'),getAttribute(){return this.pressed;},setAttribute(_,v){this.pressed=v;}})),noop=()=>{};
 const ctx=new Proxy({measureText:()=>({width:40})},{get:(o,k)=>o[k]??noop});
 function $(id){if(!els.has(id))els.set(id,{dataset:{},style:{setProperty:noop,removeProperty:noop},classList:{remove:noop,contains:()=>false},addEventListener(){listenerCount++},setAttribute:noop,getClientRects:()=>[{}],getContext:()=>ctx,querySelectorAll:s=>s==='[data-pc-period]'?periods:[],clientWidth:800,clientHeight:240});return els.get(id);}
 const rootCtx=vm.createContext({document:{getElementById:$,get hidden(){return hidden},addEventListener(k,f){listenerCount++;events[k]=f}},getComputedStyle:()=>({getPropertyValue:()=>''}),Intl,AbortController,Date:class extends Date{static now(){return now}},requestAnimationFrame:f=>(cb=f,1),setTimeout:()=>1,clearTimeout:noop});
 vm.runInContext(read('exchange-calendar'),rootCtx);vm.runInContext(source,rootCtx);
 const chart=rootCtx.DPPriceChart,ls=listenerCount;
 const frame=()=>{const f=cb;cb=null;f?.();};
 const tick=()=>new Promise(setImmediate);
 let account='A',ticker='AAA',price=100,state=0;
 const requests=[],bar=(p,d)=>({date:d,open:p,low:p-1,high:p+1,close:p,volume:p*30});
 const daily=(p)=>Array.from(rootCtx.dpExchange.expectedCompleted(now,dailyBars)).map(d=>bar(p,d));
 function provider(scope,symbol,signal){return new Promise(resolve=>requests.push({scope,symbol,signal,resolve}));}
 function sync(hist){const scope=account+'|'+ticker,symbol=ticker;chart.sync({ticker,scope,history:hist,quote:{price,asOf:new Date(now).toISOString(),previousClose:price},levels:{},canLoad:true,feed:'iex',load:signal=>provider(scope,symbol,signal)});}
 function resolve(r,p){const day=rootCtx.dpExchange.state(now).day;r.resolve({ticker:r.symbol,day,bars:[{...bar(p,day),time:rootCtx.dpExchange.hours(day).open}]});}
 const ctrl=p=>periods.find(b=>b.dataset.pcPeriod===p).onclick();
 sync(daily(100));await tick();const old=requests.at(-1);assert.equal(old.scope,'A|AAA');
 account='B';ticker='BBB';price=200;ctrl('1Y');sync(daily(200));await tick();assert.equal(old.signal.aborted,true);
 let current=requests.at(-1);assert.equal(current.scope,'B|BBB');resolve(current,200);await tick();frame();
 const proof=chart.witness();assert.equal(proof.viewportData.rows[0].close,200);assert.equal(proof.bars[0].close,200);
 resolve(old,50);await tick();frame();assert.equal(chart.witness().bars[0].close,200,'aborted old result repainted new owner');
 const before=chart.witness();hidden=true;account='C';price=300;sync(daily(300));await tick();
 const after=chart.witness();assert.equal(after.scope,'C|BBB');assert.equal(after.selectedDays,null);assert.equal(after.viewportData,null);assert.equal(after.developingRows,null);assert.equal(after.bars.length,0);assert.equal(after.shown.length,0);assert.equal(after.geometry,null);assert.notEqual(after.timeLabels,before.timeLabels);
 hidden=false;events.visibilitychange();await tick();current=requests.at(-1);resolve(current,300);await tick();frame();
 let maxView=0,maxPicked=0,owners=0,checked=0,maxActive=0;
 for(let i=0;i<cycles;i++){
   const prev=chart.witness();account='U'+i;ticker='T'+i;price=400+i;const hist=daily(price);ctrl(i%2?'1D':'1Y');sync(hist);await tick();
   const fresh=chart.witness();assert.notEqual(fresh.timeLabels,prev.timeLabels);assert.equal(fresh.selectedDays,null);assert.equal(fresh.viewportData,null);assert.equal(fresh.developingRows,null);assert.equal(fresh.shown.length,0);assert.equal(fresh.geometry,null);
   let r=requests.at(-1);assert.equal(r.scope,account+'|'+ticker);resolve(r,price);await tick();frame();
   const w=chart.witness();assert.equal(w.scope,r.scope);assert.equal(w.bars[0].close,price);
   if(i%2===0){assert.ok(w.selectedDays.rows.length);assert.equal(w.viewportData.source,w.selectedDays.rows);assert.equal(w.viewportData.rows,w.shown);checked++;}
   else {assert.ok(w.viewportData.rows.length);assert.equal(w.viewportData.rows,w.shown);assert.ok(w.viewportData.rows.every(b=>b.quoteOnly||b.close===price));checked++;}
   maxView=Math.max(maxView,w.viewportData.rows.length);maxPicked=Math.max(maxPicked,w.selectedDays?.rows.length||0);maxActive=Math.max(maxActive,Number(!!w.flight)+Number(!!w.weekFlight));owners++;
   assert.equal(listenerCount,ls,'event listener accumulation');
 }
 return {dailyBars,scopeChanges:owners,cacheResetAssertions:checked,lateAbortedResponseRejected:true,hiddenOwnerReset:true,maxViewportRows:maxView,maxSelectedRows:maxPicked,perScopeFlightCountAfterSettlement:maxActive,initialListeners:ls,finalListeners:listenerCount,providerCalls:requests.length};
}
module.exports={replay};
if(require.main===module)replay(process.argv[2]||'.',{cycles:Number(process.env.DP_CHART_CYCLES||30),dailyBars:Number(process.env.DP_CHART_DAILY_BARS||25)}).then(x=>console.log(JSON.stringify(x,null,2))).catch(e=>{console.error(e);process.exitCode=1});
