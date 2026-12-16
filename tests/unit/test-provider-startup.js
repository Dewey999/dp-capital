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
function scenario(source,script,{restOK=true,saved=true}={}){
 let clock=0,events=[],network=[],tasks=[],sockets=[];
 const schedule=(ms,fn)=>tasks.push({at:clock+ms,fn});
 const harness=new Function('api',`
 let authorized=true,activeUid='u',dpCredentialGeneration=0, v105FinnEnabled=false, finnEpoch=0,dpBackoff=0;
 let quoteRetryAt=0,lastQuoteSync=0,marketBusy=false,quotes={},dpInvalidTrades=new Map();
 let pollTimer=null,dpStreamTimer=null,dpStreamFrame=null,dpStreamBatch={},finnSocket=null,finnSubs=new Set(),finnRetry=0,finnFailures=0,finnLastEvent=0,finnLastTrade=new Map(),finnSubscribedAt=new Map(),finnCryptoSymbol={},finnPollAt=new Map(),finnLastREST=0,finnSocketOpenedAt=0,v106PollSpend=[],v106SevereSince=0;
 let finnCryptoFlight={},finnCryptoAt={},finnBtcBaseline={},finnBtcBaselineAt={};
 const Date={now:()=>api.now()},auth={currentUser:{uid:'u',getIdToken:async()=> 'mock'}};
 const dpProviderToken=user=>user.getIdToken(),dpVaultUsing=()=>api.saved,dpVaultRelay='wss://relay.test',dpCredentials=()=>({finnhubKey:'mock'});
 const dpHasFinn=()=>v105FinnEnabled,dpPollingSymbols=()=>['SPY'],getWatchSymbols=()=>['SPY'],watchIsOn=()=>true,dpOverviewCryptoPairs=()=>[];
 const document={hidden:false,querySelector:()=>({hidden:false}),getElementById:()=>({hidden:false,querySelector:()=>({hidden:false})})};
 const DPV9={watchHealth:()=>({fresh:0,recent:0,severe:false,mode:'stream',label:'Live'})};
 const v105Regular=()=>true,renderWatchlist=()=>{},setLiveBadge=()=>{},finnCrypto=()=>{},refreshQuotes=()=>{},saveDevice=()=>{},dpPublishQuotes=()=>{},dpWatchCacheSave=()=>{};
 const setInterval=()=>1,clearInterval=()=>{},clearTimeout=()=>{},finnState=(state,msg)=>api.event(state,msg),val=()=>'',el={};
 const $=()=>el,dpMarket=(route,data)=>api.rest(route,data),WebSocket=api.Socket;
 `+section(source,'let finnRelayReady=false','function dpInvalidateTrade(')+section(source,'function dpStreamTick(){','function dpKeysChanged(){')+
 section(script,"$('dpFinnTest').onclick=", "$('dpAlpacaTest').onclick=")+
 'return {start:el.onclick,enabled:()=>v105FinnEnabled,stop:dpStopStreams,ready:()=>finnRelayReady};')({
  saved,now:()=>clock,event:(state,msg)=>events.push({at:clock,state,msg}),
  rest:(route,data)=>new Promise(resolve=>{network.push({at:clock,route,data});schedule(800,()=>resolve({quotes:restOK?{SPY:{price:100}}:{}}));}),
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
if(process.env.DP_STARTUP_BASELINE)test('compare frozen baseline against candidate with identical synthetic delays',async()=>{
 const base=process.env.DP_STARTUP_BASELINE;
 const b=scenario(read(base,'assets/js/journal.js'),read(base,'assets/js/market-intelligence.js')),c=scenario(journal,market);
 await b.run();await c.run();
 const when=(s,state)=>s.events.find(e=>e.state===state)?.at;
 assert.equal(when(b,'on'),1200);assert.equal(when(c,'on'),800);
 assert.equal(b.network.length,c.network.length);assert.equal(b.sockets.length,c.sockets.length);
 console.log('Synthetic baseline/candidate: verified Finnhub connection 1200 -> 800 ms; same REST and socket counts.');
});
test('connection descriptions are separate from status-pulse pseudo-elements',()=>{
 const html=read(root,'index.html'),css=read(root,'assets/css/market-layout.css');
 assert.equal((html.match(/class="dp-provider-description"/g)||[]).length,3);
 assert.doesNotMatch(css,/content:attr\(data-description\)/);
 assert.match(css,/dp-provider-description\{grid-column:2;display:block;min-width:0/);
});
