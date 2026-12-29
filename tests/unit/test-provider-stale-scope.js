'use strict';
// Synthetic delayed token and startup-batch controls using exact runtime functions.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=process.env.DP_PROVIDER_SCOPE_SOURCE||path.resolve(__dirname,'../..');
const journal=fs.readFileSync(path.join(root,'assets/js/journal.js'),'utf8'),market=fs.readFileSync(path.join(root,'assets/js/market-intelligence.js'),'utf8');
function section(s,a,b){const i=s.indexOf(a),j=s.indexOf(b,i+a.length);assert.ok(i>=0&&j>i,a);return s.slice(i,j);}
function defer(){let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b});return {promise,resolve,reject};}
function transport({saved=false,delayedBody=false,status=200,badJSON=false,networkError=false}={}){
 const token=defer(),body=defer(),calls=[];let tokenLookups=0;
 const api={saved,token:()=>{tokenLookups++;return token.promise;},fetch:(url,options)=>{
  // Mock only: do not record credential values or token strings.
  const data=JSON.parse(options.body);calls.push({route:url.split('/').pop(),saved:data.useSavedCredentials===true,usesVault:url.startsWith('https://vault.fixture.invalid/'),symbols:data.symbols,target:data.target,method:options.method,cache:options.cache,credentials:options.credentials,hasAuth:typeof options.headers.Authorization==='string'});
  if(networkError)return Promise.reject(Error('synthetic network unavailable')); return Promise.resolve({ok:status>=200&&status<300,status,json:()=>badJSON?Promise.reject(Error('invalid body')):delayedBody?body.promise:Promise.resolve(status>=400?{error:'Synthetic provider error'}:{ok:true})});
 }};
 const run=new Function('api',`
 let authorized=true,activeUid='fixture',dpCredentialGeneration=1,dpAlpacaGeneration=1;
 const auth={currentUser:{uid:'fixture',getIdToken:api.token}},dpVaultPreview=true,dpVaultApi='https://vault.fixture.invalid',dpProductionApi='https://api.fixture.invalid';
 let credentials={finnhubKey:'fake-OLD',alpacaKey:'fake-A',alpacaSecret:'fake-S',feed:'iex',environment:'paper'};
 const dpVaultUsing=p=>api.saved,dpVaultEligible=()=>true,dpVaultProvider=p=>p.startsWith('finn-')?'finnhub':'alpaca',dpCredentials=()=>({...credentials}),fetch=api.fetch;
 `+section(journal,'let dpTokenFlight=null;','const dpQuoteDayFormat=')+`
 return {market:dpMarket,api:dpApi,rotateFinn(){dpCredentialGeneration++;credentials.finnhubKey='fake-NEW'},rotateAlpaca(){dpAlpacaGeneration++;credentials.feed='sip';credentials.alpacaKey='fake-NEW'},switchUser(){activeUid='other';auth.currentUser={uid:'other',getIdToken:api.token}},logout(){authorized=false;}};`)(api);
 return {...run,token,body,calls,tokenLookups:()=>tokenLookups};
}
const settled=p=>p.then(value=>({value}),error=>({error}));

test('rotate raw or saved Finnhub credentials during shared token lookup: obsolete request never dispatches, current request dispatches once',async()=>{
 for(const saved of [false,true]){
  const h=transport({saved});const old=settled(h.market('finn-quotes',{symbols:['SPY']}));await Promise.resolve();h.rotateFinn();
  const current=settled(h.market('finn-quotes',{symbols:['QQQ']}));h.token.resolve('synthetic-token');
  const [a,b]=await Promise.all([old,current]);assert.match(a.error.message,/Account or credentials changed/);assert.deepEqual(b.value,{ok:true});
  assert.equal(h.tokenLookups(),1);assert.equal(h.calls.length,1,'obsolete same-account dispatch is forbidden');
  assert.deepEqual(h.calls[0],{route:'finn-quotes',saved,usesVault:saved,symbols:['QQQ'],target:undefined,method:'POST',cache:'no-store',credentials:'omit',hasAuth:true});
 }
});
test('Alpaca generation changes suppress obsolete request dispatch but preserve current independent Finnhub path',async()=>{
 for(const saved of [false,true]){
  const h=transport({saved});const obsolete=settled(h.market('market',{target:'SPY',historyOnly:true}));await Promise.resolve();h.rotateAlpaca();
  const good=settled(h.market('market',{target:'QQQ',historyOnly:true}));const finn=settled(h.market('finn-quotes',{symbols:['SPY']}));h.token.resolve('synthetic-token');
  const [a,b,c]=await Promise.all([obsolete,good,finn]);assert.match(a.error.message,/Account or credentials changed/);assert.deepEqual(b.value,{ok:true});assert.deepEqual(c.value,{ok:true});
  assert.equal(h.tokenLookups(),1);assert.equal(h.calls.length,2);assert.deepEqual(h.calls.map(r=>[r.route,r.target??r.symbols]),[['market','QQQ'],['finn-quotes',['SPY']]]);
 }
 const h=transport();const priorFinn=settled(h.market('finn-quotes',{symbols:['SPY']}));await Promise.resolve();h.rotateAlpaca();h.token.resolve('synthetic-token');assert.deepEqual((await priorFinn).value,{ok:true});assert.equal(h.calls.length,1);
});
test('account switch, signout and already-dispatched response retain existing isolation',async()=>{
 for(const mode of ['switchUser','logout']){
  const h=transport(),old=settled(h.market('market',{target:'SPY'}));h[mode]();h.token.resolve('synthetic-token');assert.match((await old).error.message,/Account changed/);assert.equal(h.calls.length,0);
 }
 const h=transport({delayedBody:true}),old=settled(h.market('market',{target:'SPY'}));h.token.resolve('synthetic-token');await new Promise(r=>setImmediate(r));assert.equal(h.calls.length,1);h.rotateAlpaca();h.body.resolve({ok:true});assert.match((await old).error.message,/Account or credentials changed/);
 const ordinary=transport();const unguarded=ordinary.api('vault-status',{method:'POST',body:'{}'});ordinary.token.resolve('synthetic-token');await unguarded;assert.equal(ordinary.calls.length,1);assert.equal(ordinary.calls[0].route,'vault-status');assert.equal(ordinary.calls[0].usesVault,true);
});

function startup(at=Date.parse('2026-12-24T15:00Z')){
 const calls=[],events=[],lastPoll=new Map(),pending=[],state={symbols:['SPY','QQQ']};
 const scopes=new Function('api',`
 let dpQuoteWarmupAt=-Infinity,activeUid='fixture',dpCredentialGeneration=1,v105FinnEnabled=false,finnVerifying=false,finnLastREST=0,quoteRetryAt=0,v106PollSpend=[];
 const Date={now:()=>api.at},finnPollAt=api.lastPoll,dpFinnStartupClaims=new Map(),dpVaultUsing=()=>true,watchIsOn=()=>true,getWatchSymbols=()=>api.state.symbols,dpPollingSymbols=()=>api.state.symbols;
 const finnState=(state)=>api.events.push(state),dpMarket=(route,data)=>api.call(route,data),dpStreamTick=()=>{},dpPublishQuotes=()=>{},dpWatchCacheSave=()=>{},syncWatchlistStream=()=>{},saveDevice=()=>{},dpStopStreams=()=>{},val=()=>'',marketBusy=false,el={},$=()=>el;
 `+section(market,"$('dpFinnTest').onclick=", "$('dpAlpacaTest').onclick=")+`
 return {start:el.onclick,advance(ms){api.at+=ms},rotate(){dpCredentialGeneration++;finnPollAt.clear();dpFinnStartupClaims.clear();},changeUser(){activeUid='other';finnPollAt.clear();dpFinnStartupClaims.clear();},claims:()=>dpFinnStartupClaims.size,budget:()=>v106PollSpend.length};`)({lastPoll,at,events,state,call:(route,data)=>{calls.push({route,symbols:data.symbols});const d=defer();pending.push(d);return d.promise;}});
 const normal=()=>({quotes:{SPY:{price:100}}});
 return {...scopes,calls,events,lastPoll,pending,at,normal,setSymbols:s=>{state.symbols=s;}};
}
test('obsolete failed startup sibling may not erase current credential or account poll cooldown',async()=>{
 for(const change of ['rotate','changeUser']){
  const h=startup(),run=h.start();assert.deepEqual(h.calls.map(c=>c.symbols),[['SPY'],['QQQ']]);h.pending[0].resolve(h.normal());await run;
  assert.equal(h.lastPoll.get('QQQ'),h.at);h[change]();h.lastPoll.set('QQQ',h.at+1000);
  h.pending[1].reject(Error('synthetic stale failure'));await new Promise(r=>setImmediate(r));assert.equal(h.lastPoll.get('QQQ'),h.at+1000);
 }
});
test('current startup sibling failure only clears its own timestamp, not a newer successful dispatch',async()=>{
 for(const newer of [false,true]){
  const h=startup(),run=h.start();h.pending[0].resolve(h.normal());await run;assert.equal(h.budget(),2);assert.equal(h.lastPoll.get('QQQ'),h.at);
  if(newer)h.lastPoll.set('QQQ',h.at+250);
  h.pending[1].reject(Error('synthetic failure'));await new Promise(r=>setImmediate(r));assert.equal(h.lastPoll.get('QQQ'),newer?h.at+250:undefined);
 }
});

test('same-clock concurrent startup attempts never let a failed sibling erase a shared/current cooldown; unique failed attempt still retries',async()=>{
 for(const at of [0,-10000,Date.parse('2026-12-24T15:00Z')]){
  const h=startup(at),a=h.start(),b=h.start();h.pending[0].resolve(h.normal());await a;h.pending[2].resolve(h.normal());await b;
  h.pending[3].resolve({quotes:{QQQ:{price:110}}});h.pending[1].reject(Error('synthetic same-time prior failure'));await new Promise(r=>setImmediate(r));assert.equal(h.lastPoll.get('QQQ'),at);
  const single=startup(at),run=single.start();single.pending[0].resolve(single.normal());await run;single.pending[1].reject(Error('synthetic unique failure'));await new Promise(r=>setImmediate(r));assert.equal(single.lastPoll.has('QQQ'),false);
 }
});

test('late mandatory verification success cannot move a newer poll timestamp backwards',async()=>{
 const h=startup(),run=h.start();h.lastPoll.set('QQQ',h.at+200);h.pending[0].resolve(h.normal());await run;assert.equal(h.lastPoll.get('QQQ'),h.at+200);h.pending[1].reject(Error('synthetic delayed sibling'));await new Promise(r=>setImmediate(r));assert.equal(h.lastPoll.get('QQQ'),h.at+200);assert.equal(h.claims(),0);
});

test('current transport outcomes preserve shared token flight, typed errors and network errors',async()=>{
 const h=transport({saved:true});const both=[h.market('finn-quotes',{symbols:['SPY']}),h.market('market',{target:'SPY'})];h.token.resolve('synthetic-token');assert.deepEqual(await Promise.all(both),[{ok:true},{ok:true}]);assert.equal(h.tokenLookups(),1);assert.equal(h.calls.length,2);assert.ok(h.calls.every(c=>c.saved&&c.usesVault));
 for(const c of [{status:429},{status:503,badJSON:true},{networkError:true}]){const k=transport(c),result=settled(k.market('market',{target:'SPY'}));k.token.resolve('synthetic-token');const {error}=await result;assert.equal(k.calls.length,1);assert.equal(error.httpStatus,c.status);assert.match(error.message,c.networkError?/network unavailable/:c.badJSON?/backend unavailable/:/Synthetic provider error/);}
});
test('pending startup cleanup remains bounded; a still-relevant older genuine failure retains its retry ownership',async()=>{
 const fillers=Array.from({length:11},(_,i)=>'F'+i),h=startup(),a=h.start();h.pending[0].resolve(h.normal());await a;h.setSymbols(['SPY',...fillers,'NVDA']);const b=h.start();h.setSymbols(['SPY',...fillers,'QQQ','NVDA']);h.pending[2].resolve(h.normal());await b;assert.equal(h.claims(),2);h.pending[1].reject(Error('older still-relevant sibling failure'));await new Promise(r=>setImmediate(r));assert.equal(h.lastPoll.has('QQQ'),false);assert.equal(h.claims(),1);h.pending[3].resolve({quotes:{NVDA:{price:112}}});await new Promise(r=>setImmediate(r));assert.equal(h.claims(),0);
 const long=startup();for(let i=0;i<120;i++){long.advance(60000);long.setSymbols(['SPY',...fillers,'T'+i]);const p=long.start();long.pending[i*2].resolve(long.normal());await p;assert.ok(long.claims()<=12);}
 for(let i=0;i<120;i++)long.pending[i*2+1].reject(Error('synthetic pending sibling completed'));await new Promise(r=>setImmediate(r));assert.equal(long.claims(),0);assert.equal(long.lastPoll.has('T119'),false);
});
test('pending verification counts immediately and cannot cross the shared ceiling',async()=>{
 const h=startup();
 const tasks=Array.from({length:40},()=>h.start());
 assert.equal(h.budget(),57);
 assert.equal(h.calls.length,57);
 for(const d of h.pending)d.resolve(h.normal());
 await Promise.all(tasks);
 assert.equal(h.budget(),57);
 h.advance(60000);
 const next=h.start();
 assert.equal(h.budget(),2);
 for(const d of h.pending.slice(57))d.resolve(h.normal());
 await next;
});
