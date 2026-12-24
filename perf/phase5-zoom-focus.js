async ({count,trafficFirst})=>{
 const $=id=>document.getElementById(id),sleep=ms=>new Promise(r=>setTimeout(r,ms)),frame=()=>new Promise(r=>requestAnimationFrame(r));
 const rows=dpExchange.expectedCompleted(Date.now(),210).map((date,i)=>{
  const p=100+.03*i+5*Math.sin(i/5)+1.5*Math.sin(i*1.7);return {date,open:p,high:p+1,low:p-1,close:p,volume:1e6};
 });
 const price=rows.at(-1).close,base=Date.now(),calls=[];
 dpMarket=async(path,body,signal)=>{
  const ticker=body.target||body.symbols?.[0];
  if(path==='finn-search')return {candidates:[{ticker,company:ticker+' Synthetic'}]};
  if(path!=='market'&&path!=='finn-quotes')return {};
  calls.push([path,ticker]);await sleep(path==='market'?180:120);if(signal?.aborted)throw signal.reason;
  return path==='market'?{bars:rows.map(r=>({...r})),ticker,historySource:'Alpaca IEX daily',fetchedAt:new Date(Date.now()).toISOString()}:
   {quotes:{[ticker]:{source:'Finnhub stock quote',price,previousClose:price,asOf:new Date(Date.now()).toISOString()}}};
 };
 const period=p=>document.querySelector('[data-pc-period="'+p+'"]').click();
 period('1Y');const sync=DPPriceChart.sync;let done=false,last;
 DPPriceChart.sync=s=>{sync(s);if(s.ticker==='TEST'&&s.history?.length===210&&s.quote?.price===price){last=s;done=true;}};
 dpResearchSelect('TEST');
 for(let i=0;i<300&&!done;i++)await frame();
 if(!done||!last||$('paTarget').value!=='TEST')throw Error('selected data not ready');
 for(let i=0;i<300&&!last?.levels;i++)await frame();
 if(!last?.levels||!$('dpStockTitle').textContent.includes('TEST'))throw Error('selected engine snapshot not ready');
 const tickers=['SPY','QQQ','SPCX',...Array.from({length:22},(_,i)=>'T'+i)];
 document.documentElement.dataset.watch='on';watchlist=tickers;dpStreamTick();
 let sequences=0,recorded=false,watchDraws=[],batchTimes=[],frames=[];
 const orig=paintWatchlist;
 paintWatchlist=function(){const start=performance.now();orig();if(recorded)watchDraws.push({start,end:performance.now(),stamp:watchRows.get('SPY')?.quote?.updatedAt??null})};
 const emit=()=>{
  const index=++sequences;
  const start=performance.now();
  finnSocket.onmessage({data:JSON.stringify({type:'trade',data:tickers.map((s,k)=>({s,t:base+index,p:100+k+index/100}))})});
  if(recorded)batchTimes.push({seq:index,start,end:performance.now()})
 };
 for(let i=0;i<4;i++){emit();await frame();}
 await sleep(900);if(tickers.some(t=>watchRows.get(t)?.quote?.updatedAt!==base+sequences))throw Error('initial quote not delivered');
 const project=xs=>xs.map(b=>[b.date,b.open,b.high,b.low,b.close,b.volume]);
 if(JSON.stringify(project(last.history))!==JSON.stringify(project(rows)))throw Error('admitted chart bars differ');
 const canvas=$('dpPcCanvas'),host=$('dpPriceChart');
 const sendZoom=deltaY=>{
  const e=new WheelEvent('wheel',{ctrlKey:true,deltaY,cancelable:true});
  canvas.dispatchEvent(e);if(!e.defaultPrevented)throw Error('chart wheel not handled');
 };
 for(let j=0;j<6;j++){sendZoom(j%2?1:-1);await frame();}
 $('dpPcReset').click();await frame();
 if(!canvas.getBoundingClientRect().width)throw Error('chart not visible');
 let mutations=0;
 const observer=new MutationObserver(es=>{mutations+=es.length});observer.observe(host,{subtree:true,childList:true,attributes:true,characterData:true});
 // Capture a structurally matched populated state; Python takes explicit GC
 // snapshots before/after the measured groups, not during.
 window.dpFocused={run:async (mode,iterations)=>{
  $('dpPcReset').click();await frame();await sleep(250);
  recorded=true;frames=[];watchDraws=[];batchTimes=[];mutations=0;window.dpDrawTrace=[];const start=performance.now();
  for(let i=0;i<iterations;i++){
   const before=performance.now();if(mode==='traffic')emit();const input=performance.now();
   const deltaY=i%2?1:-1;sendZoom(deltaY);const clicked=performance.now();
   await frame();const end=performance.now();
   const active=document.querySelector('[data-pc-period="1Y"]').getAttribute('aria-pressed')==='true';
   if(!active||$('paTarget').value!=='TEST')throw Error('wrong period/selection');
   frames.push({i,deltaY,before,input,clicked,end,elapsed:end-before,handler:clicked-input,resetDisabled:$('dpPcReset').disabled});
  }
  const finish=performance.now(),finishedMutations=mutations;recorded=false;
  await sleep(900);if(tickers.some(t=>watchRows.get(t)?.quote?.updatedAt!==base+sequences))throw Error('lost quote chronology');
  const digest=[...document.querySelectorAll('[data-pc-period]')].map(e=>[e.dataset.pcPeriod,e.getAttribute('aria-pressed')]);
  const draws=window.dpDrawTrace.filter(x=>x.start>=start&&x.start<=finish);
  if(draws.length!==iterations||draws.some(x=>!x.view||x.view.period!=='1Y'||x.view.count<8))throw Error('missing measured chart draw '+draws.length);
  if(draws.some((x,i)=>i%2?x.view.count<=draws[i-1].view.count:(i>0&&x.view.count>=draws[i-1].view.count)))throw Error('zoom did not alternate viewport');
  return {mode,frames,draws,watchDraws,batchTimes,mutations:finishedMutations,start,finish,
   summary:$('dpPcReadout').textContent,periodList:digest,selected:$('paTarget').value,
   quoteStamp:watchRows.get('SPY').quote.updatedAt,quoteValues:tickers.map(t=>[t,watchRows.get(t).quote.price,watchRows.get(t).quote.updatedAt]),
   streams:sequences,streamsValid:true};
 },resetInstrumentation:()=>{frames=[];watchDraws=[];batchTimes=[];window.dpDrawTrace=[];window.focusLong=[];window.focusLoaf=[];},
 visual:()=>({selected:$('paTarget').value,active:document.activeElement?.id??null,resetDisabled:$('dpPcReset').disabled,view:window.dpDrawTrace.at(-1)?.view??null,readout:$('dpPcReadout').textContent,stamp:$('dpPcStamp').textContent,
  periodControls:[...document.querySelectorAll('[data-pc-period]')].map(e=>{const cs=getComputedStyle(e),r=e.getBoundingClientRect();return {period:e.dataset.pcPeriod,pressed:e.getAttribute('aria-pressed'),tabIndex:e.tabIndex,disabled:e.disabled,text:e.textContent,style:[cs.color,cs.backgroundColor,cs.borderColor],size:[r.width,r.height]}}),
  raster:canvas.toDataURL('image/png'),canvasSize:[canvas.width,canvas.height]})};
 return {modeOrder:trafficFirst?['traffic','quiet']:['quiet','traffic'],count,calls,rowCount:rows.length,admittedBars:project(last.history),source:$('dpPcSource').textContent,selected:$('paTarget').value,ready:{...times}};
}
