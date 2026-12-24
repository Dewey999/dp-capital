'use strict';
// Accelerated, entirely synthetic execution of actual Alpaca watch session source.
const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path');
const flush=()=>new Promise(r=>setImmediate(r));
const source=root=>fs.readFileSync(path.join(root,'assets/js/journal.js'),'utf8');
function harness(root,{code=429,wrapped=false}={}){
 const s=source(root),a=s.indexOf('const alpacaRows='),b=s.indexOf('const finnRepairAt=',a);assert.ok(a>=0&&b>a);
 const epoch=Date.parse('2026-12-24T15:00Z'),api={time:epoch,hidden:false,watch:true,regular:true,symbols:['SPY','QQQ'],feed:'iex',vault:true,requests:[],failure:code,wrapped,defer:false,late:[],quotes:{SPY:{price:101,updatedAt:epoch-30000}}};
 const built=new Function('api',`
 const Date=class extends globalThis.Date{static now(){return api.time}};
 const document={get hidden(){return api.hidden}};let authorized=true,activeUid='fixture-a',dpAlpacaGeneration=1,v105AlpacaEnabled=true;
 const auth={currentUser:{uid:'fixture-a'}},quotes=api.quotes,dpCredentials=()=>({feed:api.feed}),dpVaultUsing=()=>api.vault,dpHasKeys=()=>v105AlpacaEnabled;
 const watchIsOn=()=>api.watch,v105Regular=()=>api.regular,getWatchSymbols=()=>api.symbols,dpQuoteDay=(t=api.time)=>t<api.time-86400000?'prior':'day';
 let counter=0;const tasks=new Map(),setTimeout=(f,ms)=>{const id=++counter;tasks.set(id,{fn:f,at:Date.now()+ms});return id},clearTimeout=id=>tasks.delete(id);
 const DPV9={createStream:()=>{throw Error('vault should not create direct socket')}},renderWatchlist=()=>{},dpPriceFlash=()=>{},fmtPrice=p=>p.toFixed(2);
 const dpMarket=(route,data,signal)=>{api.requests.push({at:api.time,route,symbols:[...data.symbols]});if(api.defer)return new Promise((resolve,reject)=>api.late.push({resolve,reject,signal}));if(api.failure)return Promise.reject(Object.assign(Error(api.wrapped?'Provider HTTP '+api.failure:'synthetic failure'),{httpStatus:api.wrapped?503:api.failure}));return Promise.resolve({quotes:{SPY:{price:105,previousClose:100,source:api.feed==='iex'?'Alpaca IEX (single exchange)':'Alpaca SIP',asOf:new Date(api.time).toISOString()}}})};
 `+s.slice(a,b)+`
 return {sync:syncWatchAlpaca,stop:stopWatchAlpaca,rows:()=>alpacaRows.size,carry:()=>typeof watchRateLimit==='undefined'||!watchRateLimit?null:{fields:Object.keys(watchRateLimit).sort(),until:watchRateLimit.until},note:s=>watchSession?.notes.get(s),session:()=>watchSession?{retry:watchSession.retry,controller:!!watchSession.controller}:null,price:s=>watchPrice(s)?.price,
  rotate(){dpAlpacaGeneration++;stopWatchAlpaca()},account(){authorized=false;stopWatchAlpaca();activeUid='fixture-b';auth.currentUser.uid=activeUid;authorized=true},advance(ms){api.time+=ms;for(const [id,t] of [...tasks])if(t.at<=api.time){tasks.delete(id);t.fn();}},timers:()=>tasks.size};`)(api);
 return Object.assign(api,built);
}
async function caseRun(root,wrapped){
 const h=harness(root,{wrapped}),snap=()=>({requests:h.requests.length,note:h.note('SPY'),controller:h.session()?.controller??false,timers:h.timers(),price:h.price('SPY')});
 h.sync();await flush();const first=snap();
 h.advance(1000);h.hidden=true;h.stop();h.hidden=false;h.sync();await flush();const foreground=snap();
 h.advance(1000);h.symbols=['QQQ','SPY','NVDA'];h.sync();await flush();const listChange=snap();
 h.advance(1000);h.watch=false;h.sync();h.watch=true;h.sync();await flush();const reopen=snap();
 h.failure=0;h.advance(120000);h.sync();await flush();const recovery=snap();assert.equal(recovery.price,105);assert.equal(h.quotes.SPY.price,101);
 h.stop();const stopped={rows:h.rows(),timers:h.timers()};assert.deepEqual(stopped,{rows:0,timers:0});return {wrapped,first,foreground,listChange,reopen,recovery,stopped,requests:h.requests};
}
async function controls(root){
 const tests=[];
 for(const mode of ['rotate','account']){const h=harness(root);h.sync();await flush();h.advance(1000);h[mode]();const cleared=h.carry()===null;h.failure=0;h.sync();await flush();tests.push({mode,requests:h.requests.length,price:h.price('SPY'),cleared,carry:h.carry()});assert.equal(h.requests.length,2);assert.equal(h.price('SPY'),105);assert.equal(cleared,true);assert.equal(h.carry(),null);h.stop();}
 for(const code of [401,403,503]){const h=harness(root,{code});h.sync();await flush();h.hidden=true;h.stop();h.hidden=false;h.sync();await flush();tests.push({code,requests:h.requests.length,price:h.price('SPY'),carry:h.carry()});assert.equal(h.requests.length,2);assert.equal(h.carry(),null);h.stop();}
 for(const mode of ['feed switch','vault route switch']){const feed=harness(root);feed.sync();await flush();if(mode==='feed switch')feed.feed='sip';else feed.vault=false;feed.failure=0;feed.sync();await flush();tests.push({mode,requests:feed.requests.length,carry:feed.carry()});assert.equal(feed.requests.length,2);assert.equal(feed.carry(),null);feed.stop();}
 const good=harness(root,{code:0});good.sync();await flush();const initialTimer=good.timers();good.hidden=true;good.stop();const stopped=good.timers();good.hidden=false;good.sync();await flush();tests.push({mode:'ordinary success recreate',requests:good.requests.length,timers:[initialTimer,stopped,good.timers()],carry:good.carry()});assert.equal(good.requests.length,2);assert.deepEqual([initialTimer,stopped,good.timers()],[1,0,1]);assert.equal(good.carry(),null);good.stop();
 for(const mode of ['hide','rotate','account']){const h=harness(root);h.defer=true;h.sync();assert.equal(h.late.length,1);if(mode==='hide'){h.hidden=true;h.stop();h.hidden=false;}else h[mode]();assert.equal(h.late[0].signal.aborted,true);h.late[0].reject(Object.assign(Error('Provider HTTP 429'),{httpStatus:503}));await flush();const settledCarry=h.carry();h.defer=false;h.failure=0;h.sync();await flush();tests.push({mode:'late stale '+mode,requests:h.requests.length,carryAfterRejected:settledCarry,price:h.price('SPY')});assert.equal(settledCarry,null);assert.equal(h.requests.length,2);assert.equal(h.price('SPY'),105);h.stop();}
 return tests;
}
async function expiryAndStress(root){
 const h=harness(root);const begin=h.time;h.sync();await flush();const accepted=h.carry();h.hidden=true;h.stop();h.advance(-1000);h.hidden=false;h.sync();await flush();const rollback=h.requests.length;
 h.hidden=true;h.stop();h.advance(120999);h.hidden=false;h.sync();await flush();const beforeExpiry=h.requests.length;h.failure=0;h.advance(1);h.sync();await flush();const atExpiry=h.requests.length;const price=h.price('SPY');h.stop();
 const r=harness(root);r.sync();await flush();for(let i=0;i<120;i++){r.hidden=true;r.stop();r.advance(100);r.hidden=false;r.symbols=['SPY','T'+i];r.sync();await flush();}const stress={cycles:120,requests:r.requests.length,carry:r.carry(),timers:r.timers(),price:r.price('SPY')};r.account();const logoutCleared=r.carry()===null;r.stop();
 return {accepted,begin,rollback,beforeExpiry,atExpiry,price,stress,logoutCleared,pass:accepted?.until===begin+120000&&rollback===1&&beforeExpiry===1&&atExpiry===2&&price===105&&stress.requests===1&&stress.timers===0&&logoutCleared};
}
(async()=>{for(const root of process.argv.slice(2)){const cases=[await caseRun(root,false),await caseRun(root,true)],c=await controls(root),expiry=await expiryAndStress(root);console.log(JSON.stringify({root,cases,controls:c,expiry,allSameScopeHeld:cases.every(x=>x.first.requests===1&&x.foreground.requests===1&&x.listChange.requests===1&&x.reopen.requests===1&&x.recovery.requests===2)}));}})().catch(e=>{console.error(e);process.exitCode=1});
