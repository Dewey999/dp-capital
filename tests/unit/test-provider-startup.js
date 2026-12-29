'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const read=(root,file)=>fs.readFileSync(path.join(root,file),'utf8');
const root=path.resolve(__dirname,'../..'),journal=read(root,'assets/js/journal.js'),market=read(root,'assets/js/market-intelligence.js');
function section(s,a,b){const start=s.indexOf(a),end=s.indexOf(b,start);assert.ok(start>=0&&end>start);return s.slice(start,end);}
test('concurrent provider auth shares only an in-flight lookup for the same user',async()=>{
 const run=new Function(section(journal,'let dpTokenFlight=null;','async function dpApi(')+'return dpProviderToken')();
 let resolve,calls=0;
 const u={getIdToken:()=>{calls++;return new Promise(r=>resolve=r)}};
 const a=run(u),b=run(u);assert.equal(a,b);await Promise.resolve();assert.equal(calls,1);
 const v={getIdToken:async()=> 'different'};assert.equal(await run(v),'different');
 resolve('old');assert.equal(await a,'old');
 const c=run(u);await Promise.resolve();assert.equal(calls,2);resolve('fresh');assert.equal(await c,'fresh');
 const broken={getIdToken:async()=>{throw Error('refresh failure')}};
 await assert.rejects(run(broken),/refresh failure/);
 await assert.rejects(run(broken),/refresh failure/);
});
// Exercise the actual stream tick and connection test handlers, with deterministic
// network delays and no live API calls. Real browser/layout smoke is separate.
function scenario(source,script,{restOK=true,saved=true,symbols=['SPY'],slowBatch=false,focus=''}={}){
 let clock=0,events=[],network=[],tasks=[],sockets=[];
 const schedule=(ms,fn)=>tasks.push({at:clock+ms,fn});
 const harness=new Function('api',`
 let authorized=true,activeUid='u',dpCredentialGeneration=0, v105FinnEnabled=false, finnEpoch=0,dpBackoff=0;
 let dpQuoteWarmupAt=-Infinity,quoteRetryAt=0,lastQuoteSync=0,marketBusy=false,quotes={},dpInvalidTrades=new Map();
 let pollTimer=null,dpStreamTimer=null,dpStreamFrame=null,dpStreamBatch={},finnSocket=null,finnSubs=new Set(),finnRetry=0,finnFailures=0,finnLastEvent=0,finnLastTrade=new Map(),finnSubscribedAt=new Map(),finnCryptoSymbol={},finnPollAt=new Map(),finnLastREST=0,finnSocketOpenedAt=0,v106PollSpend=[],v106SevereSince=0;
 let finnCryptoFlight={},finnCryptoAt={},finnBtcBaseline={},finnBtcBaselineAt={};
 const Date={now:()=>api.now()},auth={currentUser:{uid:'u',getIdToken:async()=> 'mock'}};
 const dpProviderToken=user=>user.getIdToken(),dpVaultUsing=()=>api.saved,dpVaultRelay='wss://relay.test',dpCredentials=()=>({finnhubKey:'mock'});
 const dpHasFinn=()=>v105FinnEnabled,dpPollingSymbols=()=>api.symbols,getWatchSymbols=()=>api.symbols,watchIsOn=()=>true,dpOverviewCryptoPairs=()=>[];
 const document={hidden:false,querySelector:()=>({hidden:false}),getElementById:()=>({hidden:false,querySelector:()=>({hidden:false})})};
 const DPV9={watchHealth:()=>({fresh:0,recent:0,severe:false,mode:'stream',label:'Live'})};
 const v105Regular=()=>true,renderWatchlist=()=>{},setLiveBadge=()=>{},finnCrypto=()=>{},refreshQuotes=()=>{},saveDevice=()=>{},dpPublishQuotes=()=>{},dpWatchCacheSave=()=>{};
 const setInterval=()=>1,clearInterval=()=>{},clearTimeout=()=>{},finnState=(state,msg)=>api.event(state,msg),val=()=>api.focus,el={};
 const marketContext={ticker:api.focus},dpRenderHeaderEarnings=t=>api.event('earnings',t),dpRenderValuation=t=>api.event('valuation',t);
 marketBusy=!!api.focus;
 const $=()=>el,dpMarket=(route,data)=>api.rest(route,data),WebSocket=api.Socket;
 `+section(source,'let finnRelayReady=false','function dpInvalidateTrade(')+section(source,'function dpStreamTick(){','function dpKeysChanged(){')+
 section(script,"$('dpFinnTest').onclick=", "$('dpAlpacaTest').onclick=")+
 'return {start:el.onclick,enabled:()=>v105FinnEnabled,stop:dpStopStreams,ready:()=>finnRelayReady};')({
  saved,symbols,focus,now:()=>clock,event:(state,msg)=>events.push({at:clock,state,msg}),
  rest:(route,data)=>new Promise(resolve=>{network.push({at:clock,route,data});schedule(slowBatch&&data.symbols.includes('NVDA')?1800:800,()=>resolve({quotes:restOK?Object.fromEntries(data.symbols.map(s=>[s,{price:100}])):{}}));}),
  Socket:class {
   constructor(){this.readyState=0;sockets.push(this);events.push({at:clock,state:'socket-start'});schedule(300,()=>{if(this.readyState===3)return;this.readyState=1;this.onopen?.();});}
   send(s){const x=JSON.parse(s);events.push({at:clock,state:x.type});if(x.type==='auth')schedule(100,()=>{if(this.readyState===1)this.onmessage?.({data:JSON.stringify({type:'ready'})});});}
   close(){this.readyState=3;events.push({at:clock,state:'socket-close'});}
  }
 });
 return {events,network,sockets,harness,async run(){
  const finished=harness.start();
  while(tasks.length){tasks.sort((a,b)=>a.at-b.at);const next=tasks.shift();clock=next.at;next.fn();for(let i=0;i<12;i++)await Promise.resolve();}
  await finished;return {events,network};
 }};
}
test('saved Finnhub REST and relay overlap, but no subscriptions or connected status precede REST success',async()=>{
 const s=scenario(journal,market);await s.run();
 assert.equal(s.events.find(e=>e.state==='socket-start').at,0);
 assert.equal(s.events.find(e=>e.state==='subscribe').at,800);
 assert.equal(s.events.find(e=>e.state==='on').at,800);
 assert.equal(s.network.length,1);assert.equal(s.sockets.length,1);
 assert.ok(s.harness.enabled());
});
test('failed REST closes the prewarmed relay without subscribing or reporting connected',async()=>{
 const s=scenario(journal,market,{restOK:false});await s.run();
 assert.equal(s.sockets[0].readyState,3);
 assert.equal(s.harness.enabled(),false);
 assert.ok(s.events.some(e=>e.state==='error'));
 assert.ok(!s.events.some(e=>['on','subscribe'].includes(e.state)));
});
test('device/session keys do not open their direct WebSocket before REST verification',async()=>{
 const s=scenario(journal,market,{saved:false});await s.run();
 assert.equal(s.events.find(e=>e.state==='socket-start').at,800);
 assert.equal(s.events.find(e=>e.state==='on').at,1100);
});
test('saved startup verifies SPY separately and defers background snapshots',async()=>{
 const symbols=['SPY','NVDA','QQQ','TSLA','MSFT','AAPL','META','AMZN','GOOGL','AMD','AVGO','IWM','DIA','NFLX','BAC','JPM','SOFI','PLTR'];
 const c=scenario(journal,market,{symbols,slowBatch:true});await c.run();
 assert.equal(c.events.find(e=>e.state==='on').at,800);
 assert.deepEqual(c.network.map(e=>e.data.symbols).flat(),symbols.slice(0,6));
 assert.ok(c.network.every(e=>e.at===0&&e.data.symbols.length<=12));
 assert.equal(c.sockets.length,1);
 if(process.env.DP_STARTUP_BASELINE){
  const base=process.env.DP_STARTUP_BASELINE;
  for(const slowBatch of [true,false]){
   const b=scenario(read(base,'assets/js/journal.js'),read(base,'assets/js/market-intelligence.js'),{symbols,slowBatch});
   const c=scenario(journal,market,{symbols,slowBatch});
   await b.run();await c.run();
   const when=s=>s.events.find(e=>e.state==='on').at;
   assert.equal(when(b),slowBatch?1800:800);assert.equal(when(c),800);
   assert.equal(c.network.flatMap(e=>e.data.symbols).length,6);
   assert.equal(b.sockets.length,c.sockets.length);
   console.log('Synthetic '+(slowBatch?'slow sibling':'uniform')+': Finnhub '+when(b)+' -> '+when(c)+' ms; REST batches '+b.network.length+' -> '+c.network.length+'; '+symbols.length+' symbols on watchlist.');
  }
 }
});
test('cold startup bounds REST bursts and subscribes all thirty symbols in both modes',async()=>{
 const symbols=['SPY',...Array.from({length:29},(_,i)=>'T'+i)];
 for(const saved of [true,false]){
  const c=scenario(journal,market,{symbols,saved});await c.run();
  assert.deepEqual(c.network.flatMap(e=>e.data.symbols),symbols.slice(0,6));
  assert.equal(c.events.filter(e=>e.state==="subscribe").length,30);
  assert.equal(c.network.length,saved?2:1);
  assert.ok(c.network.every(e=>e.data.symbols.length<=12));
  assert.equal(c.sockets.length,1);
 }
});
test('verified Alpaca starts snapshot scheduler immediately, never before Finnhub or on failed validation',async()=>{
 const handler=source=>new Function('api',`
 let activeUid='u',dpAlpacaGeneration=1,v105AlpacaEnabled=false,marketBusy=false;
 const el={},$=()=>el,val=()=>'',setAlpaca=()=>{},dpMarket=async()=>({bars:api.ok?[{}]:[]}),
 dpHasFinn=()=>api.finn,dpStreamTick=()=>api.ticks++,saveDevice=()=>{};
 `+section(source,"$('dpAlpacaTest').onclick=",'/* v902 local vault below */')+'return el.onclick;');
 for(const finn of [true,false])for(const ok of [true,false]){
  const api={finn,ok,ticks:0};await handler(market)(api)();assert.equal(api.ticks,Number(finn&&ok));
 }
 if(process.env.DP_STARTUP_BASELINE){
  const base={finn:true,ok:true,ticks:0};await handler(read(process.env.DP_STARTUP_BASELINE,'assets/js/market-intelligence.js'))(base)();
  assert.equal(base.ticks,0);
  console.log('Synthetic scheduler: immediate after historical verification vs waiting up to 3000 ms for the next tick.');
 }
});
test('connection descriptions are separate from status-pulse pseudo-elements',()=>{
 const html=read(root,'index.html'),css=read(root,'assets/css/market-layout.css');
 assert.equal((html.match(/class="dp-provider-description"/g)||[]).length,4);
 assert.doesNotMatch(css,/content:attr\(data-description\)/);
 assert.match(css,/dp-provider-description\{grid-column:2;display:block;min-width:0/);
});
test('a cold selection starts both header lookups immediately after verification despite pending history',async()=>{
 for(const saved of [true,false]){
  const h=scenario(journal,market,{saved,focus:'TEST',symbols:['TEST','NVDA','SPY'],slowBatch:saved});
  await h.run();
  assert.deepEqual(h.events.filter(e=>['earnings','valuation'].includes(e.state)).map(e=>[e.state,e.at,e.msg]),
    [['earnings',800,'TEST'],['valuation',800,'TEST']]);
 }
});
test('startup force polls cannot spend the whole minute in one burst',()=>{
 const capacity=new Function('dpQuoteWarmupAt',section(journal,'function dpBackgroundCapacity(','function dpClosedQuoteChecked(')+'return dpBackgroundCapacity')(1000);
 let spent=6;
 for(let dt=0;dt<15000;dt+=500){
  const extra=Math.max(0,capacity(1000+dt,spent));
  assert.equal(extra,dt>0&&dt%3000===0?6:0);
  spent+=extra;
 }
 assert.equal(spent,30);
 assert.equal(capacity(16000,30),14);
 assert.equal(capacity(16000,24,61000),0);
 assert.equal(capacity(61000,24,61000),0);
 assert.equal(capacity(66000,24,61000),20);
});
