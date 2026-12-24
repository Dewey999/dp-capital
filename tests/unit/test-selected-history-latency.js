const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const js=fs.readFileSync('assets/js/market-intelligence.js','utf8');
const fn=js.slice(js.indexOf('let marketQuoteAbort=null;'),js.indexOf('let selectionController=null, pendingSelection=null;'));
function deferred(){let resolve;return {p:new Promise(r=>resolve=r),resolve};}
function fixture({cached,hasAlpaca=true,rejectQuote=false}={}){
 const hist=deferred(),quote=deferred(),priorBatch=deferred(), calls=[],paints=[],statuses=[];
 const now=Date.now(), current={ticker:'SPCX',price:154,previousClose:152,asOf:new Date(now).toISOString()};
 const old={...current,price:153,asOf:new Date(now-90000).toISOString()};
 const env = {
  $:()=>node, txt:(k,v)=>statuses.push([k,v]),closeSuggestions:()=>{},earnChoose:()=>{},resetOptions:()=>{},syncWatchlistStream:()=>{},dpHasKeys:()=>hasAlpaca,dpHasFinn:()=>true,
  v103CachedSearch:()=>({exact:true,rows:[{ticker:'SPCX',company:'Fixture'}]}), validTicker:()=>true,
  dpCredentials:()=>({feed:'iex'}),dpSharedQuote:()=>env.q,
  dpMarket:(path,data,signal)=>{calls.push({path,data,signal}); return path==='market'?hist.p:rejectQuote?Promise.reject(new Error('quote unavailable')):quote.p;},
  dpResolveStructuralHistory:async (t,s,a,load,init,f,c,report)=>{if(init) return init;const h=await load(false);report({ordinary:'passed',retry:'not needed'});return h;},
  waitForSelectionQuotes:()=>priorBatch.p,
  dpPublishQuotes:()=>{env.q=current;},setAlpaca:()=>{}, q:cached,
  renderWorkspace:()=>paints.push(read()),
 };
 const node={value:'',dataset:{},disabled:false};let read;
 const entry=new Function('ctx','let { $,txt,closeSuggestions,earnChoose,resetOptions,syncWatchlistStream,dpHasKeys,dpHasFinn,v103CachedSearch,validTicker,dpCredentials,dpSharedQuote,dpMarket,dpResolveStructuralHistory,waitForSelectionQuotes,dpPublishQuotes,setAlpaca,renderWorkspace}=ctx; let authorized=true,marketBusy=false,researchUid="mine",activeUid="mine",quoteSeq=0,dpCredentialGeneration=0,dpAlpacaGeneration=0,historyTicker="",bars=[],dataLabel="",lastTarget="",marketContext=null,quoteRefresh=ctx.batch,dpQuoteRefreshSymbols=ctx.batch?new Map([["SPCX",{pending:ctx.batch,active:()=>true}]]):null,v106PollSpend=[],quoteRetryAt=0,dpSelectionFinnFlight=null,finnEpoch=0,finnPollAt=new Map(),dpFinnStartupClaims=new Map(); '+fn+';return {retrieveMarket,read:()=>({ticker:historyTicker,rows:bars.length,quote:marketContext?.quote?.price,busy:marketBusy}),changeOwner:()=>{activeUid="other";}}');
 const source={ticker:'SPCX',bars:[{date:'2026-12-18',close:154}],historySource:'Alpaca IEX daily',warnings:[]};
 return {setup:(batch=false)=>{env.batch=batch;const built=entry(env);read=built.read;return built;},hist,quote,priorBatch,calls,paints,statuses,old,current,source,env};
}
const turn=()=>new Promise(r=>setImmediate(r));
test('validated history renders without waiting for a slow quote; the late quote fills in without reloading history',async()=>{
 const f=fixture();f.env.q=f.old;const t=f.setup();
 const run=t.retrieveMarket('SPCX',new AbortController().signal);
 f.hist.resolve(f.source);await run;
 assert.deepEqual(t.read(),{ticker:'SPCX',rows:1,quote:153,busy:false});
 assert.deepEqual(f.calls.map(x=>x.path),['market','finn-quotes']);
 f.quote.resolve({quotes:{SPCX:f.current}});await turn();
 assert.equal(t.read().quote,154);assert.equal(t.read().rows,1);
});
test('pending shared quote batch does not block history or start a duplicate quote',async()=>{
 const f=fixture();const t=f.setup(f.priorBatch.p);
 const run=t.retrieveMarket('SPCX',new AbortController().signal);
 f.hist.resolve(f.source);await run;
 assert.equal(t.read().rows,1);assert.equal(f.calls.length,1);
 f.env.q=f.current;f.priorBatch.resolve();await turn();
 assert.equal(t.read().quote,154);assert.equal(f.calls.length,1);
});
test('superseded credentials/account cannot publish the late quote',async()=>{
 const f=fixture();f.env.q=f.old;const t=f.setup();
 const run=t.retrieveMarket('SPCX',new AbortController().signal);
 f.hist.resolve(f.source);await run;t.changeOwner();
 f.quote.resolve({quotes:{SPCX:f.current}});await turn();
 assert.equal(t.read().quote,153);
});
test('abort propagates to the background quote even when chart already loaded',async()=>{
 const f=fixture();f.env.q=f.old;const t=f.setup();const controller=new AbortController();
 const run=t.retrieveMarket('SPCX',controller.signal);
 f.hist.resolve(f.source);await run;
 controller.abort();
 assert.equal(f.calls.find(x=>x.path==='finn-quotes').signal.aborted,true);
 f.quote.resolve({quotes:{SPCX:f.current}});await turn();
 assert.equal(t.read().quote,153);
});
test('quote failure does not clear valid history',async()=>{
 const f=fixture({rejectQuote:true});f.env.q=f.old;const t=f.setup();
 const run=t.retrieveMarket('SPCX',new AbortController().signal);
 f.hist.resolve(f.source);await run;
 assert.equal(t.read().rows,1);
});
