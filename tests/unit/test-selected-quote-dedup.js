'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const test=require('node:test');
function read(p){return fs.readFileSync(p,'utf8');}
function part(s,start,end){const i=s.indexOf(start),j=s.indexOf(end,i+start.length);assert.ok(i>=0&&j>i,start);return s.slice(i,j);}
const journal=read('assets/js/journal.js'),market=read('assets/js/market-intelligence.js'),services=read('client-services.js');
const plannerScope={DPV9:{}};vm.createContext(plannerScope);vm.runInContext(part(services,'/* V1.0.6: bounded quote scheduling','})(globalThis.DPV9);')+'})(globalThis.DPV9);',plannerScope);
const planner=plannerScope.DPV9;
const base=Date.parse('2026-12-14T15:00:00Z');
const source=part(journal,'let dpSelectionFinnFlight=null,dpQuoteRefreshSymbols=null;','window.addEventListener(\'pagehide\'');
const selectCode=part(market,' const quoteForSelection=async()=>{',' void quoteForSelection().catch');
const waitCode=part(market,'async function waitForSelectionQuotes(refresh,signal)','let marketQuoteAbort=');
const price=107,day='2026-12-14';
const api={};
function harness(stale=false){
 const called=[],pending=[],quotes={},lastPoll=new Map(),controller=new AbortController();
 let active=true;
 const h=new Function('api','planner','base','day',`
 const Date=class extends globalThis.Date {static now(){return base;}};
 let authorized=true,quoteRetryAt=0,quoteRefresh=null,lastQuoteSync=0,quoteController=null;
 const auth={currentUser:{uid:'u'}},activeUid='u',dpCredentialGeneration=1,DPV9=planner;let finnEpoch=1;
 const {quotes,lastPoll: finnPollAt}=api;
 let v106PollSpend=[],finnLastREST=0,dpBackoff=0;
 const dpHasFinn=()=>true,dpPollingSymbols=()=>['WXYZ','SPY','QQQ'],dpQuoteDay=()=>day,v105Regular=()=>true;
 const finnSocket={readyState:1},finnRelayReady=true,finnLastTrade=new Map();
 const document={hidden:false},dpMarket=api.market,dpPublishQuotes=api.publish,dpWatchCacheSave=()=>{},finnState=()=>{};
 const t='WXYZ',active=()=>api.active()&&!api.controller.signal.aborted,quoteSignal=api.controller.signal;
 let marketContext={ticker:t,quote:null};
 const renderWorkspace=()=>{},dpSharedQuote=s=>quotes[s]&&({...quotes[s],symbol:s,previousClose:quotes[s].prevClose});
 `+source+waitCode+selectCode+`
 return {poll:refreshQuotes,select:quoteForSelection,getPoll:()=>lastQuoteSync,getQuote:()=>marketContext.quote,guard:()=>dpSelectionFinnFlight,bumpEpoch:()=>{finnEpoch++;}};
 `)({quotes,lastPoll,controller,active:()=>active,market:(name,body,signal)=>{
  called.push({name,symbols:[...body.symbols]});
  return new Promise((resolve,reject)=>pending.push({resolve,reject,body,signal}));
 },publish:qs=>{for(const [s,q] of Object.entries(qs))if(q.source==='Finnhub stock quote')quotes[s]={...q,prevClose:q.previousClose,updatedAt:Date.parse(q.asOf),baselineDay:day};}},planner,base,day);
 for(const s of ['SPY','QQQ']){quotes[s]={price:99,prevClose:98,updatedAt:base,baselineDay:day};lastPoll.set(s,base);}
 if(stale){quotes.WXYZ={price:90,prevClose:89,updatedAt:base-100000,asOf:new Date(base-100000).toISOString(),baselineDay:day};}
 function finish(p){p.resolve({quotes:Object.fromEntries(p.body.symbols.map(s=>[s,{source:'Finnhub stock quote',price:107,previousClose:106,asOf:new Date(base).toISOString()}]))});}
 return {...h,called,pending,finish,lastPoll,quotes,cancel:()=>controller.abort(),invalidate:()=>{active=false;}};
}

test('selected and fallback quote work deduplicates both orders; failed, invalid, stale and aborted selection leaves fallback available',async()=>{
 const checks=[];
 let h=harness();
 let s=h.select();assert.equal(h.called.length,1);let p=h.poll();
 assert.equal(h.called.length,1);await p;h.pending.forEach(h.finish);await s;
 assert.equal(h.getQuote().price,price);assert.equal(h.lastPoll.get('WXYZ'),base);assert.equal(h.guard(),null);
 checks.push('selection begins before poll: one WXYZ call, exact accepted quote and successful cooldown');
 h=harness();s=h.select();h.finish(h.pending[0]);await s;p=h.poll();await p;
 assert.equal(h.called.length,1);checks.push('selection begins and succeeds before poll: one WXYZ call');
 for(const stale of [false,true]){
  h=harness(stale);p=h.poll();s=h.select();assert.equal(h.called.length,1);
  h.finish(h.pending[0]);await Promise.all([p,s]);assert.equal(h.called.length,1);assert.equal(h.getQuote().price,price);
  checks.push('poll before selection '+(stale?'stale baseline':'missing quote')+': one WXYZ call, correct selected price');
 }
 h=harness();s=h.select();h.pending[0].reject(Error('mock network failure'));await s;
 assert.equal(h.guard(),null);assert.equal(h.lastPoll.get('WXYZ'),undefined);
 p=h.poll();assert.equal(h.called.length,2);h.finish(h.pending[1]);await p;
 checks.push('selection network failure: no false cooldown, fallback runs');
 h=harness();s=h.select();h.pending[0].resolve({quotes:{WXYZ:{source:'invalid',price:100,previousClose:100,asOf:new Date(base).toISOString()}}});await s;
 assert.equal(h.guard(),null);assert.equal(h.lastPoll.get('WXYZ'),undefined);
 p=h.poll();assert.equal(h.called.length,2);h.finish(h.pending[1]);await p;
 checks.push('invalid provider payload: no false cooldown, fallback runs');
 for(const mode of ['cancel','invalidate']){
  h=harness();s=h.select();h[mode]();p=h.poll();
  assert.equal(h.called.length,2);h.finish(h.pending[0]);await s;
  assert.equal(h.getQuote(),null);assert.equal(h.guard(),null);h.finish(h.pending[1]);await p;
  assert.equal(h.quotes.WXYZ.price,price);
  checks.push(mode+': old selected response ignored, fallback does not wait on stale flight');
 }
 h=harness();s=h.select();h.bumpEpoch();p=h.poll();
 assert.equal(h.called.length,2);h.finish(h.pending[0]);await s;
 // Original selection publication behavior is unchanged, but old epoch does
 // not write its own cooldown; the current fallback request already owns it.
 assert.equal(h.guard(),null);h.finish(h.pending[1]);await p;
 assert.equal(h.quotes.WXYZ.price,price);
 checks.push('stream epoch changed: old selected in-flight guard no longer blocks current fallback');
 console.log(JSON.stringify({passed:checks.length,checks},null,2));
});
