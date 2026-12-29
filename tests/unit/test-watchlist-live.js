'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),cp=require('node:child_process');
const root=path.resolve(__dirname,'../..'),read=p=>fs.readFileSync(path.join(root,p),'utf8');
const baseline='3d676071f84d6287463e04f3f5b5287d428f6a7b';
const old=p=>cp.execFileSync('git',['show',baseline+':'+p],{cwd:root,encoding:'utf8'});
function section(s,a,b){const i=s.indexOf(a),j=s.indexOf(b,i);assert.ok(i>=0&&j>i);return s.slice(i,j);}
function planner(source){
 const scope={DPV9:{}};vm.createContext(scope);
 vm.runInContext(section(source,'/* V1.0.6: bounded quote scheduling','})(globalThis.DPV9);')+'})(globalThis.DPV9);',scope);
 return scope.DPV9;
}
const plan=planner(read('client-services.js')),day='2026-12-16',origin=Date.parse(day+'T15:00:00Z');
function fixture(n){const symbols=Array.from({length:n},(_,i)=>'T'+i),quotes=Object.fromEntries(symbols.map(s=>[s,{price:100,prevClose:99,baselineDay:day,updatedAt:origin}])),last=new Map(symbols.map(s=>[s,origin]));return {symbols,quotes,last};}
test('recent REST is not a streaming signal; healthy trades suppress redundant polls',()=>{
 const {symbols,quotes,last}=fixture(5),now=origin+15000,trades=new Map(symbols.map(s=>[s,now]));
 assert.equal(plan.quotePlan(symbols,quotes,last,now,day,true,42).length,0);
 assert.deepEqual(Array.from(plan.liveQuotePlan(symbols,quotes,last,now,day,true,42,false,null)),['T0','T1']);
 assert.equal(plan.liveQuotePlan(symbols,quotes,last,now,day,true,42,false,trades).length,0);
 assert.equal(plan.liveQuotePlan(symbols,quotes,last,now,day,false,42,false,null).length,0);
 assert.equal(plan.liveQuotePlan(symbols,quotes,last,now,day,true,0,false,null).length,0);
});
test('startup missing and forced quotes preserve prior planner caps',()=>{
 const {symbols,quotes,last}=fixture(25),now=origin+15000;
 assert.equal(plan.liveQuotePlan(symbols,{},new Map(),now,day,true,42).length,12);
 assert.equal(plan.liveQuotePlan(symbols,quotes,last,now,day,true,42,true).length,12);
 assert.equal(plan.liveQuotePlan(symbols,{},new Map(),now,day,true,1).length,1);
});
function replay(planner, n, useLive){
 const {symbols,quotes,last}=fixture(n),spent=Array(n).fill(origin),counts=new Map(),first=new Map(),gaps=[];
 for(let dt=3000;dt<=300000;dt+=3000){
  const now=origin+dt;while(spent.length&&spent[0]<=now-60000)spent.shift();
  const budget=42-spent.length;
  const batch=useLive?planner.liveQuotePlan(symbols,quotes,last,now,day,true,budget,false,null):planner.quotePlan(symbols,quotes,last,now,day,true,budget);
  for(const s of batch){gaps.push(now-last.get(s));if(!first.has(s))first.set(s,dt);last.set(s,now);quotes[s].updatedAt=now;spent.push(now);counts.set(s,(counts.get(s)||0)+1);}
  assert.ok(spent.length<=42);
 }
 return {firstMax:Math.max(...first.values()),firstMin:Math.min(...first.values()),maxGap:Math.max(...gaps),medianGap:gaps.sort((a,b)=>a-b)[Math.floor(gaps.length/2)],covered:first.size,requests:[...counts.values()].reduce((a,b)=>a+b,0)};
}
test('synthetic five-minute fallback replay: budget and fairness',()=>{
 const oldPlan=planner(old('client-services.js'));
 for(const n of [5,25]){
  const base=replay(oldPlan,n,false),next=replay(plan,n,true);
  assert.equal(next.covered,n);assert.ok(next.firstMax<=base.firstMax);assert.ok(next.medianGap<base.medianGap);
  console.log('REST fallback replay',n,'symbols:',JSON.stringify({base,next}));
 }
});
function socketHarness(source){
 let now=origin,sequence=0,tasks=new Map(),writes=[],notifications=[],sockets=[],rows=[],symbols=['T0','T1'],quotes={};
 const api={now:()=>now,quotes,symbols,paint:()=>writes.push(now-origin),event:e=>notifications.push({at:now-origin,detail:e.detail}),set:(fn,ms)=>{const id=++sequence;tasks.set(id,{at:now+ms,fn});return id;},clear:id=>tasks.delete(id),Socket:class{constructor(){this.readyState=0;sockets.push(this)}send(raw){rows.push(JSON.parse(raw))}close(){this.readyState=3}}};
 const runtime=new Function('api',`
 const Date=class extends globalThis.Date{static now(){return api.now()}};
 let authorized=true,activeUid='u',dpCredentialGeneration=0,quotes=api.quotes,dpInvalidTrades=new Map();
 let dpStreamTimer=null,dpStreamFrame=null,dpStreamBatch={},finnSocket=null,finnSubs=new Set(),finnRetry=0,finnFailures=0,finnLastEvent=0,finnLastTrade=new Map(),finnSubscribedAt=new Map(),finnCryptoSymbol={},finnPollAt=new Map(),finnLastREST=0,finnSocketOpenedAt=0,v106PollSpend=[],v106SevereSince=0,finnEpoch=0;
 let finnCryptoFlight={},finnCryptoAt={},finnBtcBaseline={},finnBtcBaselineAt={};
 const auth={currentUser:{uid:'u'}},dpVaultUsing=()=>false,dpCredentials=()=>({finnhubKey:'synthetic'}),dpHasFinn=()=>true,dpPollingSymbols=()=>api.symbols,getWatchSymbols=()=>api.symbols,dpOverviewCryptoPairs=()=>[],dpQuoteDay=()=> '2026-12-16',v105Regular=()=>true;
 const document={hidden:false,getElementById:id=>({hidden:false,dataset:{resolved:id==="paTarget"?api.focus:null}}),querySelector:()=>({hidden:!!api.hidden}),dispatchEvent:api.event},CustomEvent=class{constructor(type,o){this.type=type;this.detail=o.detail}};
 const DPV9={watchHealth:()=>({fresh:0,recent:0,severe:false,mode:'stream',label:'Live'})};
 const renderWatchlist=api.paint,fmtPrice=p=>p.toFixed(2),dpPriceFlash=()=>{},finnState=()=>{},setLiveBadge=()=>{},finnCrypto=()=>{},finnPublishCrypto=()=>{},WebSocket=api.Socket,setTimeout=api.set,clearTimeout=api.clear,clearInterval=()=>{};
 `+section(source,'function dpSharedQuote(','// Finnhub owns')+section(source,'let finnRelayReady=false','function dpInvalidateTrade(')+section(source,'function dpStreamTick(){','function syncWatchlistStream()')+'return {tick:dpStreamTick,publish:dpPublishQuotes,close:finnClose,stop:dpStopStreams};')(api);
 function advance(ms){const end=now+ms;while(true){const next=[...tasks.entries()].filter(([,t])=>t.at<=end).sort((a,b)=>a[1].at-b[1].at)[0];if(!next)break;tasks.delete(next[0]);now=next[1].at;next[1].fn();}now=end;}
 runtime.tick();const ws=sockets[0];ws.readyState=1;ws.onopen();writes.length=0;
 function trade(p,t=now,s='T0'){ws.onmessage?.({data:JSON.stringify({type:'trade',data:[{s,p,t}]})});}
 function rest(p,t=now,pc=99,s='T0'){runtime.publish({[s]:{price:p,asOf:new Date(t).toISOString(),previousClose:pc,source:'Finnhub stock quote'}});}
 return {focus:(s,hidden=false)=>{api.focus=s;api.hidden=hidden},runtime,ws,trade,rest,advance,writes,notifications,quotes,rows,now:()=>now,symbols};
}
const source=read('assets/js/journal.js');
test('actual socket-to-watchlist scheduling baseline versus candidate; chart notification remains coalesced',()=>{
 const timings=[];
 for(const code of [cp.execFileSync('git',['show','1376207291b07e4dd7c96a6f81793ba008553755:assets/js/journal.js'],{cwd:root,encoding:'utf8'}),source]){
  const h=socketHarness(code);
  h.trade(100);h.advance(2);h.trade(101);h.advance(100);
  assert.equal(h.quotes.T0.price,101);assert.equal(h.notifications.length,1);
  timings.push({watchlistScheduleMs:h.writes[0],marketEventMs:h.notifications[0].at});
 }
 assert.equal(timings[0].watchlistScheduleMs,16);assert.equal(timings[1].watchlistScheduleMs,1);
 assert.ok(timings[1].marketEventMs>=80&&timings[1].marketEventMs<=100);
 console.log('Synthetic socket scheduling, excludes DOM paint:',JSON.stringify(timings));
});
test('older and same-time REST cannot replace a stream price, but previous close can update',()=>{
 const h=socketHarness(source);h.trade(102);h.advance(16);h.rest(90,origin-2000,98);h.rest(91,origin,97);
 assert.equal(h.quotes.T0.price,102);assert.equal(h.quotes.T0.prevClose,97);
 h.trade(75,origin-500);h.advance(100);assert.equal(h.quotes.T0.price,102);
 assert.equal(h.notifications.at(-1).detail.T0.price,102);
 h.rest(103,h.now(),97);assert.equal(h.quotes.T0.price,103);
});
test('queued trades from disconnected sockets cannot publish, and removed symbols are ignored',()=>{
 const h=socketHarness(source);h.trade(102);h.runtime.close();h.advance(100);assert.equal(h.quotes.T0,undefined);
 const j=socketHarness(source);j.trade(103);j.symbols.shift();j.runtime.tick();j.advance(100);assert.equal(j.quotes.T0,undefined);
});
test('subscription repair requires recent REST evidence, only affects stale symbol, and is bounded',()=>{
 const h=socketHarness(source);h.advance(45000);h.ws.onmessage({data:'{"type":"ping"}'});h.advance(45000);h.rest(102);h.runtime.tick();
 assert.deepEqual(h.rows.slice(-2),[{type:'unsubscribe',symbol:'T0'},{type:'subscribe',symbol:'T0'}]);
 const count=h.rows.length;h.advance(3000);h.runtime.tick();assert.equal(h.rows.length,count);
 assert.equal(h.rows.filter(x=>x.type==='subscribe'&&x.symbol==='T1').length,1);
});
test('one quiet ticker gets fallback independently of position and healthy peers',()=>{
 for(const silent of ['SPY','QQQ','NVDA']){
  const symbols=['SPY','QQQ','NVDA'],now=origin+6000;
  const quotes=Object.fromEntries(symbols.map(s=>[s,{price:101,prevClose:100,baselineDay:day,updatedAt:origin}]));
  const last=new Map(symbols.map(s=>[s,origin])),trades=new Map(symbols.map(s=>[s,s===silent?origin:now]));
  const batch=t=>Array.from(plan.liveQuotePlan(symbols,quotes,last,t,day,true,42,false,trades));
  assert.deepEqual(batch(now-1),[]);
  assert.deepEqual(batch(now),[silent]);
  trades.set(silent,now);assert.deepEqual(batch(now),[]);
 }
});
test('early repair requires trading after subscription and respects 90s cooldown',()=>{
 const h=socketHarness(source),count=()=>h.rows.filter(x=>x.type==='unsubscribe').length;
 h.rest(101);h.advance(15000);h.runtime.tick();assert.equal(count(),0);
 h.rest(102);h.runtime.tick();assert.equal(count(),1);
 h.advance(18000);h.rest(103);h.runtime.tick();assert.equal(count(),1);
 h.advance(36000);h.ws.onmessage({data:'{"type":"ping"}'});h.advance(36000);h.rest(104);h.runtime.tick();assert.equal(count(),2);
});
test('skip only verified last-session quotes on closed dates',()=>{
 const js=read('assets/js/journal.js');
 const checked=new Function('globalThis',section(js,'function dpClosedQuoteChecked','async function refreshQuotes')+'return dpClosedQuoteChecked')({dpExchange:require('../../assets/js/exchange-calendar.js')});
 const now=Date.parse('2026-12-27T21:09Z'),q={updatedAt:Date.parse('2026-12-24T18:00Z'),baselineDay:'2026-12-27',price:100,prevClose:99};
 assert.ok(checked(q,now));
 for(const change of [{prevClose:null},{baselineDay:'2026-12-24'},{updatedAt:q.updatedAt-86400000}])assert.ok(!checked({...q,...change},now));
 assert.ok(!checked({...q,baselineDay:'2026-12-28'},Date.parse('2026-12-28T15:00Z')));
});
test('five quiet stocks start at six seconds, oldest first, without starvation',()=>{
 const {symbols,quotes,last}=fixture(5);
 quotes.T2.updatedAt-=60000;
 const next=t=>Array.from(plan.liveQuotePlan(symbols,quotes,last,origin+t,day,true,1));
 assert.deepEqual(next(6000),['T2']);
 last.set('T2',origin+6000);
 assert.deepEqual(next(12000),['T0']);
});
test('new REST trade repairs a silent subscription at nine seconds',()=>{
 const h=socketHarness(source);
 h.advance(9000);h.rest(105);h.runtime.tick();
 assert.deepEqual(h.rows.slice(-2),[{type:'unsubscribe',symbol:'T0'},{type:'subscribe',symbol:'T0'}]);
});
test('silent socket closes after a minute during trading',()=>{
 const h=socketHarness(source);h.advance(59000);h.runtime.tick();assert.ok(h.ws.onmessage);
 h.advance(3000);h.runtime.tick();assert.equal(h.ws.onmessage,null);
});
test('rolling 30-symbol budget covers every silent stock even when one never trades',()=>{
 const {symbols,quotes,last}=fixture(25),seen=new Set(),spent=[];
 for(let now=origin+3000;now<=origin+300000;now+=3000){
  while(spent.length&&spent[0]<=now-60000)spent.shift();
  for(const s of plan.liveQuotePlan(symbols,quotes,last,now,day,true,30-spent.length)){
   seen.add(s);last.set(s,now);spent.push(now);
   if(s!=='T0')quotes[s].updatedAt=now;
  }
  assert.ok(spent.length<=30);
 }
 assert.equal(seen.size,25);
});
test('selected trade expedites an already queued update and follows navigation',()=>{
 const h=socketHarness(source);
 h.focus('T1');h.trade(101);h.advance(5);h.trade(102,h.now(),'T1');h.advance(30);
 assert.equal(h.notifications.length,1);
 assert.equal(h.notifications[0].detail.T1.price,102);
 assert.equal(h.notifications[0].detail.T0.price,101);
 h.focus('T0',true);h.trade(103);h.advance(35);assert.equal(h.notifications.length,1);
 h.focus('T0');h.trade(104);h.advance(30);assert.equal(h.notifications.length,2);
});
test('only the selected symbol repairs at six seconds with REST evidence',()=>{
 const h=socketHarness(source);h.focus('T1');h.advance(6000);
 for(const s of h.symbols)h.rest(101,h.now(),99,s);
 h.runtime.tick();
 assert.deepEqual(h.rows.filter(x=>x.type==='unsubscribe').map(x=>x.symbol),['T1']);
});
test('selected fallback respects trade freshness, switching, sessions and quota',()=>{
 const {symbols,quotes,last}=fixture(5),trades=new Map();
 const poll=(s,dt,budget=30,regular=true)=>Array.from(plan.liveQuotePlan(symbols,quotes,last,origin+dt,day,regular,budget,false,trades,s));
 assert.deepEqual(poll('T4',2999),[]);
 assert.deepEqual(poll('T4',3000),['T4']);
 assert.deepEqual(poll('T2',3000),['T2']);
 assert.deepEqual(poll('T2',3000,10),[]);
 assert.deepEqual(poll('T2',3000,30,false),[]);
 trades.set('T2',origin+2500);assert.deepEqual(poll('T2',3000),[]);
 assert.deepEqual(poll('T4',6000,0),[]);
});
test('focus does not starve peers during a five minute outage',()=>{
 const {symbols,quotes,last}=fixture(25),spent=[],seen=new Set();
 for(let now=origin+3000;now<=origin+300000;now+=3000){
  while(spent.length&&spent[0]<=now-60000)spent.shift();
  const batch=plan.liveQuotePlan(symbols,quotes,last,now,day,true,30-spent.length,false,null,'T24');
  assert.equal(new Set(batch).size,batch.length);
  for(const s of batch){seen.add(s);last.set(s,now);spent.push(now);}
  assert.ok(spent.length<=30);
 }
 assert.equal(seen.size,25);
});
test('watchlist stops additions at 20 and preserves legacy lists',()=>{
 let list=fixture(19).symbols,message='';
 const add=new Function('getWatchSymbols','persistWatchlist','toast',section(source,'function addWatchSymbol(','function removeWatchSymbol(')+'return addWatchSymbol')(()=>list,next=>{list=next;return true},m=>message=m);
 assert.equal(add('NEW'),true);
 assert.equal(add('EXTRA'),false);
 assert.match(message,/20 symbols/);
 assert.equal(list.length,20);
 const clean=new Function(section(source,'function cleanSymbols(','function tradeSymbols(')+'return cleanSymbols')();
 list=clean(fixture(25).symbols);
 assert.equal(add('EXTRA'),false);
 assert.deepEqual(list,fixture(25).symbols);
});
test('quiet stocks qualify after 12 seconds and catch up at 30 without exceeding remaining slots',()=>{
 const {symbols,quotes,last}=fixture(20);
 const next=(dt,budget)=>plan.liveQuotePlan(symbols,quotes,last,origin+dt,day,true,budget);
 assert.equal(next(11999,30).length,0);
 assert.equal(next(12000,30).length,2);
 assert.equal(next(30000,7).length,7);
 assert.equal(next(30000,0).length,0);
});
