'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'../../assets/js/journal.js'),'utf8');
const logic=src.slice(src.indexOf('const alpacaRows='),src.indexOf('const finnRepairAt='));
const flush=()=>new Promise(r=>setImmediate(r));
const now=Date.parse('2026-12-16T15:00:00Z');
const quote=(price,offset=0,source='Alpaca SIP')=>({source,price,asOf:new Date(now+offset).toISOString(),previousClose:100});
function setup(vault,request){
 const api={vault,feed:'sip',calls:0,symbols:['SPY','QQQ'],now,request,quotes:{SPY:{price:101,updatedAt:now-20000}}};
 return Object.assign(api,new Function('api',`
 const setTimeout=(fn,ms)=>{if(ms===3100)api.wake=fn;return fn},clearTimeout=fn=>{if(fn===api.wake)api.wake=null};
 const Date=class extends globalThis.Date{static now(){return api.now}};
 let activeUid='mock',authorized=true,auth={currentUser:{uid:'mock'}},dpAlpacaGeneration=1,v105AlpacaEnabled=true;
 const document={hidden:false},quotes=api.quotes,dpCredentials=()=>({feed:api.feed}),dpHasKeys=()=>true,
 watchIsOn=()=>true,v105Regular=()=>true,getWatchSymbols=()=>api.symbols,dpVaultUsing=()=>api.vault,
 dpMarket=(path,data,signal)=>{api.calls++;return api.request(data,signal)},dpQuoteDay=(t=api.now)=>t<api.now-86400000?'prior':'day',
 DPV9={createStream(){if(api.vault)throw Error('vault used direct socket');return {sync(c){api.cfg=c},stop(){api.stopped=true}}}},
 renderWatchlist=()=>{},dpPriceFlash=()=>{},fmtPrice=p=>p.toFixed(2);
 `+logic+';return {note:s=>watchSession?.notes.get(s),sync:syncWatchAlpaca,price:watchPrice,stop:stopWatchAlpaca,disconnect(){++dpAlpacaGeneration}}')(api));
}
test('SIP streams all watch symbols, preserves newer trades and isolates analytical quotes',async()=>{
 const h=setup(false,async()=>({quotes:{SPY:quote(102,-500)}}));
 h.sync();assert.deepEqual(h.cfg.symbols,h.symbols);assert.equal(h.cfg.feed,'sip');
 h.cfg.receive('SPY',quote(103,0,'Alpaca SIP · stream'));await flush();
 assert.equal(h.price('SPY').price,103);assert.equal(h.quotes.SPY.price,101);
 h.cfg.receive('QQQ',quote(104));assert.equal(h.price('QQQ').change,4);
 h.cfg.invalidate('SPY',now);assert.equal(h.price('SPY').price,101);
 h.disconnect();h.cfg.receive('SPY',quote(200));assert.equal(h.price('SPY').price,101);
 h.stop();assert.ok(h.stopped);assert.equal(h.price('QQQ'),undefined);
});
test('vault rejects stale, future, mismatched and non-SIP data and accepts newer Finnhub per ticker',async()=>{
 for(const q of [quote(1,-20000),quote(1,1000),quote(1,0,'Alpaca IEX'),{...quote(1),symbol:'QQQ'},quote(-1)]){
  const h=setup(true,async()=>({quotes:{SPY:q,QQQ:quote(104)}}));h.sync();await flush();
  assert.equal(h.price('SPY').price,101);assert.equal(h.price('QQQ').price,104);
  h.quotes.QQQ={price:105,updatedAt:now+1};assert.equal(h.price('QQQ').price,105);
 }
});
test('failed SIP access backs off while Finnhub remains available and switching feeds resets backoff',async()=>{
 const h=setup(true,async()=>{throw Object.assign(Error(),{httpStatus:403})});
 h.sync();await flush();h.now+=3000;h.sync();assert.equal(h.calls,1);assert.equal(h.price('SPY').price,101);
 h.now+=120000;h.feed='iex';h.sync();await flush();assert.equal(h.calls,2);assert.match(h.note('SPY'),/IEX access denied/);
});
test('no overlapping snapshots or publication after teardown',async()=>{
 let finish;const h=setup(true,()=>new Promise(resolve=>finish=resolve));
 h.sync();h.now+=6000;h.sync();assert.equal(h.calls,1);h.stop();
 finish({quotes:{SPY:quote(110)}});await flush();assert.equal(h.price('SPY').price,101);
});
test('snapshots skip fresh SPCX and poll quiet SPY again after the server cache window',async()=>{
 const batches=[];
 const h=setup(true,async({symbols})=>{batches.push(symbols);return {quotes:{SPY:quote(105,h.now-now)}}});
 h.symbols=['SPY','SPCX'];
 h.quotes.SPCX={source:'Finnhub stock trade',prevClose:120,baselineDay:'day',price:123,updatedAt:now};
 h.sync();await flush();
 h.now+=2999;h.sync();assert.equal(h.calls,1);
 h.quotes.SPCX.updatedAt=h.now;
 h.now+=101;h.wake();await flush();
 assert.deepEqual(batches,[['SPY'],['SPY']]);
 assert.equal(h.price('SPCX').price,123);
 h.now+=3100;h.wake();await flush();
 assert.deepEqual(batches[2],['SPY','SPCX']);
 h.stop();assert.equal(h.wake,null);
});
test('wrapped provider denial backs off and only exposes a safe reason',async()=>{
 const h=setup(true,async()=>{throw Object.assign(Error('Provider HTTP 403 — private detail'),{httpStatus:503})});
 h.sync();await flush();
 assert.equal(h.note('SPY'),'SIP access denied (403)');
 h.now+=35000;h.sync();assert.equal(h.calls,1);
});
test('per-row diagnostics distinguish missing, delayed, and superseded snapshots',async()=>{
 const h=setup(true,async()=>({quotes:{SPY:quote(99,-22000),SPCX:quote(104,-5000)}}));
 h.symbols.push('SPCX');h.quotes.SPCX={updatedAt:now-3500,price:106};
 h.sync();await flush();
 assert.match(h.note('SPY'),/22.0 s .*too old/);
 assert.match(h.note('QQQ'),/missing/);
 assert.match(h.note('SPCX'),/Finnhub newer/);
 assert.equal(h.price('SPCX').price,106);
});
const iexQuote=(p,offset=0)=>quote(p,offset,'Alpaca IEX (single exchange)');
test('IEX fills quiet watchlist rows, preserves Finnhub baseline and yields on a timestamp tie',async()=>{
 for(const vault of [true,false]){
  const batches=[];
  const h=setup(vault,async({symbols})=>{batches.push(symbols);return {quotes:{SPY:iexQuote(103,-100),SPCX:iexQuote(201,-500)}}});
  h.feed='iex';h.symbols=['SPY','QQQ','SPCX'];
  h.quotes.QQQ={updatedAt:now-200,prevClose:390,baselineDay:'day',price:400,source:'Finnhub stock quote'};
  Object.assign(h.quotes.SPY,{prevClose:99,baselineDay:'day'});
  h.sync();await flush();
  assert.deepEqual(batches,[['SPY','SPCX']]);assert.equal(h.cfg,undefined);
  assert.equal(h.price('SPY').change,4);assert.equal(h.quotes.SPY.price,101);
  assert.equal(h.price('SPCX').price,201);assert.equal(h.price('QQQ').price,400);
  h.quotes.SPCX={price:202,updatedAt:now-500};
  assert.equal(h.price('SPCX').price,202);h.stop();
 }
});
test('IEX never replaces fresh Finnhub during a pending request',async()=>{
 let finish;
 const h=setup(true,()=>new Promise(resolve=>finish=resolve));
 h.feed='iex';h.sync();h.quotes.SPY={price:120,updatedAt:now-500};
 finish({quotes:{SPY:iexQuote(123)}});await flush();
 assert.equal(h.price('SPY').price,120);
});
test('IEX rejects other feeds, stale data, clock skew and older trades',async()=>{
 for(const q of [quote(90),iexQuote(90,-15001),iexQuote(90,100),iexQuote(90,-6000),iexQuote(-1),{...iexQuote(90),symbol:'BAD'}]){
  const h=setup(true,async()=>({quotes:{SPY:q}}));h.feed='iex';
  h.quotes.SPY.updatedAt=now-5000;h.sync();await flush();
  assert.equal(h.price('SPY').price,101);
 }
});
test('a fresh trade can use a same-session snapshot close without adopting an older price',async()=>{
 const batches=[];
 const h=setup(true,async({symbols})=>{batches.push(symbols);return {quotes:{AMZN:iexQuote(77,-60000)}}});
 h.feed='iex';h.symbols=['AMZN','META'];
 h.quotes.AMZN={updatedAt:now,price:102,prevClose:null,baselineDay:'day'};
 h.quotes.META={updatedAt:now,price:212,prevClose:208,baselineDay:'day'};
 h.sync();await flush();
 assert.deepEqual(batches,[['AMZN']]);
 assert.equal(h.price('AMZN').price,102);assert.equal(h.price('AMZN').change,2);
 assert.equal(h.price('AMZN').pct,2);assert.equal(h.quotes.AMZN.prevClose,null);
 h.now+=3100;
 h.quotes.AMZN={...h.quotes.AMZN,price:99,updatedAt:h.now};
 h.quotes.META.updatedAt=h.now;
 h.wake();await flush();
 assert.equal(h.calls,1);assert.equal(h.price('AMZN').pct,-1);
 h.stop();assert.equal(h.price('AMZN').prevClose,null);
});
test('an IEX close survives a switch back to a Finnhub trade and yields to the Finnhub close',async()=>{
 const h=setup(true,async()=>({quotes:{SPY:iexQuote(101,-1000)}}));h.feed='iex';
 h.sync();await flush();
 assert.equal(h.price('SPY').change,1);
 h.quotes.SPY={price:104,baselineDay:'day',prevClose:null,updatedAt:now};
 assert.equal(h.price('SPY').pct,4);
 Object.assign(h.quotes.SPY,{prevClose:103,change:1,pct:100/103});
 assert.equal(h.price('SPY').change,1);assert.equal(h.price('SPY').prevClose,103);
});
test('missing or untrusted previous closes never manufacture change values',async()=>{
 for(const q of [iexQuote(95,-90000000),iexQuote(95,10),{...iexQuote(95),previousClose:-1},
  {...iexQuote(95),previousClose:null},{...iexQuote(95),symbol:'META'},quote(95)]){
  const h=setup(true,async()=>({quotes:{SPY:q}}));h.feed='iex';
  h.quotes.SPY={updatedAt:now,price:105,baselineDay:'day',prevClose:null};
  h.sync();await flush();
  assert.equal(h.price('SPY').prevClose,null);assert.equal(h.price('SPY').price,105);
 }
});
