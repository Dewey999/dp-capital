async loops=>{
 const frame=()=>new Promise(r=>requestAnimationFrame(r)), sleep=ms=>new Promise(r=>setTimeout(r,ms));
 const rows=dpExchange.expectedCompleted(Date.now(),210).map((date,i)=>{
   const p=100+.03*i+5*Math.sin(i/5)+1.5*Math.sin(i*1.7);
   return {date,open:p,high:p+1,low:p-1,close:p,volume:1e6};
 });
 const price=rows.at(-1).close,calls=[],out={ready:times.alpaca,cold:[],repeat:[],menu:[],hover:[],switchFrame:[],same:[],zoom:[],chartWork:{},watch:[],ingest:[]};
 dpMarket=async(path,body,signal)=>{
   const ticker=body.target||body.symbols?.[0];
   if(path==='finn-search')return {candidates:[{ticker,company:ticker+' Synthetic'}]};
   if(path!=='market'&&path!=='finn-quotes')return {};
   calls.push([path,ticker]);
   await sleep(path==='market'?180:120);
   if(signal?.aborted) throw signal.reason;
   const stamp=new Date(Date.now()).toISOString();
   if(path==='market')return {bars:rows.map(r=>({...r})),ticker,historySource:'Alpaca IEX daily',fetchedAt:stamp};
   return {quotes:{[ticker]:{source:'Finnhub stock quote',price,previousClose:price,asOf:stamp}}};
 };
 const period=p=>document.querySelector('[data-pc-period="'+p+'"]').click();
 period('1Y');
 const sync=DPPriceChart.sync;
 let done,wanted,last;
 DPPriceChart.sync=s=>{
   sync(s);
   if(s.history?.length===210 && s.quote?.price===price && s.ticker===wanted){
     last=s;
     if(done){const finish=done;done=null;requestAnimationFrame(finish)}
   }
 };
 const tickers=['SPY','QQQ','SPCX',...Array.from({length:22},(_,i)=>'T'+i)];
 const orig=paintWatchlist,base=Date.now(),sent=[];
 let seen=0,sequence=0,streamStarted=false;
 // Admit three cold selected quotes first, then expand the sustained concurrent
 // watchlist. Avoid forcing the app to exceed its actual rolling quote allowance.
 function startTraffic(){if(streamStarted)return;streamStarted=true;document.documentElement.dataset.watch='on';watchlist=tickers;dpStreamTick();
 paintWatchlist=function(){orig();const n=watchRows.get('SPY')?.quote?.updatedAt-base;if(n>seen){seen=n;out.watch.push(performance.now()-sent[n])}};}
 const emit=()=>{if(!streamStarted)return;const i=++sequence;const data=JSON.stringify({type:'trade',data:tickers.map((s,k)=>({s,t:base+i,p:100+k+i/100}))});sent[i]=performance.now();finnSocket.onmessage({data});out.ingest.push(performance.now()-sent[i]);};
 for(const t of ['TEST','ABCD','WXYZ',...Array(loops*2).fill(['TEST','ABCD','WXYZ']).flat()]){
   if(out.cold.length===3)startTraffic();
   const start=performance.now();
   wanted=t;
   const selection=new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('timeout '+JSON.stringify(calls))),5000);done=()=>{clearTimeout(timer);resolve()};dpResearchSelect(t);});
   const traffic=(async()=>{if(streamStarted)for(let i=0;i<4;i++){emit();await sleep(15);}})();
   await selection;const usable=performance.now()-start;await traffic;
   if(document.querySelector('#paTarget').value!==t)throw Error('stale ticker');
   (out.cold.length<3?out.cold:out.repeat).push(usable);
   await sleep(65);
 }
 out.marketCalls=calls.filter(x=>x[0]==='market').length;
 out.quoteCalls=calls.filter(x=>x[0]==='finn-quotes').length;
 await sleep(400);
 const canvas=document.querySelector('#dpPcCanvas'),host=document.querySelector('#dpPriceChart');
 new MutationObserver(ms=>changes+=ms.length).observe(host,{subtree:true,childList:true,attributes:true,characterData:true});
 const rect=canvas.getBoundingClientRect();
 if(!rect.width||!last)throw Error('chart not visible');
 for(const name of ['same','hover','zoom','switchFrame']){
   changes=0;draws.length=0;
   for(let i=0;i<(name==='hover'?120:30)*loops;i++){
     const start=performance.now();emit();
     if(name==='same')sync({...last});
     if(name==='hover')canvas.dispatchEvent(new PointerEvent('pointermove',{clientX:rect.left+50+i%(rect.width-140),clientY:rect.top+55+i%92}));
     if(name==='zoom')canvas.dispatchEvent(new WheelEvent('wheel',{ctrlKey:true,deltaY:i%2?1:-1}));
     if(name==='switchFrame')period(['1M','3M','1Y'][i%3]);
     await frame();out[name].push(performance.now()-start);
   }
   out.chartWork[name]={ms:draws.slice(),changes};
 }
 out.validation=[];
 const panel=document.querySelector('#dpLocalAnalysis'),summary=document.querySelector('#dpBacktestSummary');
 for(let i=0;i<3;i++){
   const t=performance.now();emit();panel.open=true;
   await new Promise(resolve=>panel.addEventListener("toggle",resolve,{once:true}));
   for(let k=0;k<300&&(!summary.textContent||summary.textContent.includes('Calculating'));k++)await frame();
   if(!summary.textContent||summary.textContent.includes('Calculating'))throw Error('validation timeout');
   out.validation.push(performance.now()-t);out.summary=summary.textContent;
   panel.open=false;await sleep(120);
 }
 document.querySelector('#dpSLCalendar').click();await frame();
 if(!document.querySelector('#dpSLDateDialog').open)throw Error('date menu did not open');
 const grid=document.querySelector('#dpSLDateGrid');
 let gridWrites=0;
 new MutationObserver(ms=>gridWrites+=ms.length).observe(grid,{childList:true});
 for(let i=0;i<20;i++){
   const t=performance.now();emit();document.querySelector('#dpSLDateToggle').click();await frame();out.menu.push(performance.now()-t);
 }
 out.gridWrites=gridWrites;
 document.querySelector('#dpSLDateDialog').close();
 await sleep(350);
 if(tickers.some(t=>watchRows.get(t)?.quote?.updatedAt!==base+sequence))throw Error('lost final stream quote');
 out.streamBatches=sequence;out.streamRecords=sequence*tickers.length;

 out.workers=workerCount;out.jobs=jobs;out.tasks=tasks;
 return out;
}
