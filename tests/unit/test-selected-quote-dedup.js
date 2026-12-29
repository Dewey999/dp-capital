'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const test=require('node:test');
function read(p){return fs.readFileSync(p,'utf8');}
function part(s,start,end){const i=s.indexOf(start),j=s.indexOf(end,i+start.length);assert.ok(i>=0&&j>i,start);return s.slice(i,j);}
const journal=read('assets/js/journal.js'),market=read('assets/js/market-intelligence.js'),services=read('client-services.js');
const plannerScope={DPV9:{}};vm.createContext(plannerScope);vm.runInContext(part(services,'/* V1.0.6: bounded quote scheduling','})(globalThis.DPV9);')+'})(globalThis.DPV9);',plannerScope);
const planner=plannerScope.DPV9;
const base=Date.parse('2026-12-14T15:00:00Z');
const source=part(journal,'function dpFocusedTicker()', 'let dpMarketQuoteDue=')+part(journal,'let dpSelectionFinnFlight=null,dpQuoteRefreshSymbols=null;','window.addEventListener(\'pagehide\'');
const selectCode=part(market,' const quoteForSelection=async()=>{',' void quoteForSelection().catch');
const waitCode=part(market,'async function waitForSelectionQuotes(refresh,signal)','let marketQuoteAbort=');
const price=107,day='2026-12-14';
const publishCode=part(journal,'function dpSharedQuote(','// Finnhub owns');
function harness(stale=false,symbols=['WXYZ','SPY','QQQ']){
 const called=[],pending=[],quotes={},lastPoll=new Map(),controller=new AbortController();
 let active=true;
 const h=new Function('api','planner','base','day',`
 const Date=class extends globalThis.Date {static now(){return base;}};
 let authorized=true,quoteRetryAt=0,quoteRefresh=null,lastQuoteSync=0,quoteController=null;
 const auth={currentUser:{uid:'u'}},DPV9=planner;let activeUid='u',dpCredentialGeneration=1,finnEpoch=1;
 const {quotes,lastPoll: finnPollAt}=api,dpFinnStartupClaims=new Map();
 let dpFinnConservativeUntil=0,v106PollSpend=[],finnLastREST=0,dpBackoff=0;
 const dpHasFinn=()=>true,dpPollingSymbols=()=>[...api.symbols],dpQuoteDay=()=>day,v105Regular=()=>true;
 const finnSocket={readyState:1},finnRelayReady=true,finnLastTrade=new Map();
 const document={hidden:false,dispatchEvent(){},getElementById:id=>({hidden:false,dataset:{resolved:id==='paTarget'?'WXYZ':''}}),querySelector:()=>({hidden:false})},dpMarket=api.market,dpWatchCacheSave=()=>{},finnState=()=>{};
 const t='WXYZ',active=()=>api.active()&&!api.controller.signal.aborted,quoteSignal=api.controller.signal;
 let marketContext={ticker:t,quote:null};
 const renderWorkspace=()=>{}, watchPrice=()=>null,renderWatchlist=()=>{},dpInvalidTrades=new Map(),CustomEvent=class {};
 `+publishCode+source+waitCode+selectCode+`
 return {poll:refreshQuotes,select:quoteForSelection,getPoll:()=>lastQuoteSync,getQuote:()=>marketContext.quote,guard:()=>dpSelectionFinnFlight,bumpEpoch:()=>{finnEpoch++;},changeCred:()=>{dpCredentialGeneration++;},changeUser:()=>{activeUid=auth.currentUser.uid='v';},setBudget:n=>{v106PollSpend=Array(n).fill(base);},budget:()=>v106PollSpend.length,backoff:()=>quoteRetryAt,claim:t=>dpFinnStartupClaims.set(t,{}),claimed:t=>dpFinnStartupClaims.has(t)};
 `)({symbols,quotes,lastPoll,controller,active:()=>active,market:(name,body,signal)=>{
  called.push({name,symbols:[...body.symbols]});
  return new Promise((resolve,reject)=>pending.push({resolve,reject,body,signal}));
 }},planner,base,day);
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
 assert.equal(h.quotes.WXYZ,undefined);assert.equal(h.getQuote(),null); // The obsolete response cannot reach either surface.
 assert.equal(h.guard(),null);h.finish(h.pending[1]);await p;
 assert.equal(h.quotes.WXYZ.price,price);
 checks.push('stream epoch changed: old selected in-flight guard no longer blocks current fallback');
 console.log(JSON.stringify({passed:checks.length,checks},null,2));
});

test('missing selected quote is not queued behind unrelated polls, and only waits for its own batch',async()=>{
 let syms=['AAA'],h=harness(false,syms),poll=h.poll();
 syms.unshift('WXYZ');let selected=h.select();
 assert.deepEqual(h.called.map(x=>x.symbols),[['AAA'],['WXYZ']]);
 h.finish(h.pending[1]);await selected;assert.equal(h.getQuote().price,price);
 h.finish(h.pending[0]);await poll;assert.equal(h.budget(),2);

 syms=['WXYZ',...Array.from({length:15},(_,i)=>'T'+i)];h=harness(false,syms);
 poll=h.poll(true);selected=h.select();
 assert.equal(h.called.length,2);assert.equal(h.called.filter(b=>b.symbols.includes('WXYZ')).length,1);
 let finished=false;selected.then(()=>{finished=true;});
 h.finish(h.pending.find(b=>b.body.symbols.includes('WXYZ')));await new Promise(r=>setImmediate(r));
 assert.equal(finished,true);assert.equal(h.getQuote().price,price);
 h.finish(h.pending.find(b=>!b.body.symbols.includes('WXYZ')));await poll;await selected;
 assert.equal(h.budget(),16);
});

test('rejected, mismatched and invalidated quotes never bypass canonical validation into the selected view',async()=>{
 for(const delta of [{symbol:'OTHER'},{price:-1},{source:'unverified'},{asOf:'unknown'},{asOf:new Date(base+2000).toISOString()}]){
  const h=harness(),s=h.select();
  h.pending[0].resolve({quotes:{WXYZ:{price:100,previousClose:99,source:'Finnhub stock quote',asOf:new Date(base).toISOString(),...delta}}});
  await s;assert.equal(h.getQuote(),null);assert.equal(h.quotes.WXYZ,undefined);assert.equal(h.lastPoll.get('WXYZ'),undefined);
 }
 const h=harness(true),s=h.select();delete h.quotes.WXYZ; // Stream invalidation while the fallback request is pending.
 h.pending[0].reject(Error('network unavailable'));await s;assert.equal(h.getQuote(),null);
});

test('selected requests respect provider rate limit responses, HTTP errors and the shared rolling symbol budget',async()=>{
 for(const failure of ['status','body']){
  const h=harness(),s=h.select();if(failure==='status')h.pending[0].reject(Object.assign(Error('busy'),{httpStatus:429}));
  else h.pending[0].resolve({quotes:{},rateLimited:true});
  await s;const blocked=h.select();assert.equal(h.called.length,1);await blocked;await h.poll();
  assert.equal(h.called.length,1);assert.equal(h.budget(),1);assert.equal(h.backoff(),base+30000);
 }
 const h=harness();h.setBudget(41);const s=h.select();h.pending[0].resolve({quotes:{}});await s;const blocked=h.select();assert.equal(h.called.length,1);await blocked;await h.poll(true);
 assert.equal(h.budget(),42);assert.equal(h.called.length,1);
});


test('a new selection never waits on a previous account, credential generation or stream epoch batch',async()=>{
 for(const mode of ['bumpEpoch','changeCred','changeUser']){
  const h=harness(),old=h.poll();assert.equal(h.called.length,1);h[mode]();
  const now=h.select();assert.equal(h.called.length,2);
  h.finish(h.pending[1]);await now;
  const selected=h.getQuote();assert.equal(selected.price,price);
  h.pending[0].resolve({quotes:{WXYZ:{source:'Finnhub stock quote',price:700,previousClose:106,asOf:new Date(base).toISOString()}}});
  await old;assert.equal(h.getQuote().price,price);assert.equal(h.quotes.WXYZ.price,price);
 }
});

test('actual fallback dispatch and accepted selected quote release startup sibling cleanup ownership at exact same timestamp',async()=>{
 let h=harness();h.claim('WXYZ');const p=h.poll();assert.equal(h.claimed('WXYZ'),false);h.finish(h.pending[0]);await p;
 h=harness();h.claim('WXYZ');const s=h.select();assert.equal(h.claimed('WXYZ'),true);h.finish(h.pending[0]);await s;assert.equal(h.claimed('WXYZ'),false);
 h=harness();h.claim('WXYZ');const failed=h.select();h.pending[0].reject(Error('no valid response'));await failed;assert.equal(h.claimed('WXYZ'),true);
});
test('background polling yields to selected quote and returns exact delay at capacity',async()=>{
 const h=harness();h.setBudget(30);
 await h.poll(true);assert.equal(h.called.length,0);
 const selected=h.select();assert.equal(h.called.length,1);
 h.finish(h.pending[0]);await selected;assert.equal(h.getQuote().price,107);
 const full=harness();full.setBudget(42);
 assert.equal(await full.select(),60000);assert.equal(full.called.length,0);
});

test('unrelated failed polls back off independently while provider limits remain shared',async()=>{
 for(const [error,delay] of [[Error('offline'),0],[{httpStatus:503},0],[{httpStatus:429},30000],[Error('quota exhausted'),30000]]){
  const symbols=['AAA'],h=harness(false,symbols);
  const poll=h.poll();
  h.pending[0].reject(error);
  await poll;
  symbols.unshift('WXYZ');
  const selection=h.select();
  assert.equal(h.called.length,delay?1:2);
  if(delay)assert.equal(await selection,delay);
  else{
   h.finish(h.pending[1]);await selection;
   assert.equal(h.getQuote().price,price);
  }
 }
});
