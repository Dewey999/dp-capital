'use strict';
// Offline accelerated direct SIP service lifecycle: real createStream code,
// synthetic clock, socket, lock and trade messages. No wall-time claim.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const tick=()=>new Promise(r=>setImmediate(r));
function harness(root){
 const source=fs.readFileSync(path.join(root,'client-services.js'),'utf8'),a=source.indexOf('/* Browser-only market-data sockets.'),b=source.indexOf('/* V1.0.6: bounded quote scheduling',a);assert.ok(a>=0&&b>a);
 const epoch=Date.parse('2026-12-24T15:00Z');let time=epoch,nextTimer=0,active=0,maxSockets=0,auths=0,subs=0,unsubs=0,locksAsked=0,lockGrants=0,received=0,invalidated=0,states=0,digestHook=null;
 const sockets=[],held=new Set(),timers=new Map();
 const locks={async request(name,opts,fn){assert.deepEqual([opts.ifAvailable,opts.mode],[true,'exclusive']);locksAsked++;if(held.has(name))return fn(null);held.add(name);lockGrants++;try{return await fn({})}finally{held.delete(name)}}};
 class FakeWS{constructor(url){assert.equal(url,'wss://stream.data.alpaca.markets/v2/sip');this.readyState=0;sockets.push(this);active++;maxSockets=Math.max(maxSockets,active);}send(raw){const msg=JSON.parse(raw);if(msg.action==='auth')auths++;else if(msg.action==='subscribe')subs++;else if(msg.action==='unsubscribe')unsubs++;else throw Error('Unexpected socket action');}close(){if(this.readyState===3)return;this.readyState=3;active--;}}
 const math=Object.create(Math);math.random=()=>0;
 const scope={DPV9:{},TextEncoder,Math:math,crypto:{subtle:{digest(...args){return digestHook?digestHook(...args):Promise.resolve(new Uint8Array(32).buffer)}}},setTimeout:(fn,ms)=>{const id=++nextTimer;timers.set(id,{fn,at:time+ms});return id},clearTimeout:id=>timers.delete(id)};vm.createContext(scope);vm.runInContext(source.slice(a,b),scope);
 const create=lock=>scope.DPV9.createStream({WS:FakeWS,locks:lock,clock:()=>time});
 const cfg=(uid='fixture-a',generation=1,symbols=['SPY','QQQ'])=>({uid,generation,feed:'sip',symbols,key:'synthetic-key',secret:'synthetic-secret',active:()=>true,state:()=>states++,receive:(symbol,q)=>{assert.ok(symbols.includes(symbol)&&q.source==='Alpaca SIP · stream');received++;},invalidate:()=>invalidated++});
 const emit=(s,rows)=>s.onmessage?.({data:JSON.stringify(rows)});
 function ready(s,symbols=['SPY','QQQ']){assert.equal(s.readyState,0);s.readyState=1;s.onopen();emit(s,[{T:'success',msg:'authenticated'}]);emit(s,[{T:'subscription',trades:symbols}]);}
 function trade(s,symbol='SPY',offset=0,id=1){emit(s,[{T:'t',S:symbol,p:101,t:new Date(time+offset).toISOString(),i:id,c:['@']}]);}
 function advance(ms){const end=time+ms;while(true){const next=[...timers.entries()].filter(([,x])=>x.at<=end).sort((a,b)=>a[1].at-b[1].at)[0];if(!next)break;timers.delete(next[0]);time=next[1].at;next[1].fn();}time=end;}
 const counts=()=>({active,maxSockets,auths,subs,unsubs,locksAsked,lockGrants,received,invalidated,states,timers:timers.size,locksHeld:held.size,sockets:sockets.length});
 return {create,locks,cfg,emit,ready,trade,advance,counts,sockets,now:()=>time,hookDigest:fn=>digestHook=fn};
}
async function testRoot(root){
 const h=harness(root),stream=h.create(h.locks);let config=h.cfg();stream.sync(config);await tick();h.ready(h.sockets.at(-1));assert.equal(stream.ready,true);
 for(let i=0;i<100;i++){
  const s=h.sockets.at(-1);const before=h.counts();h.trade(s,'SPY',0,i+1);h.trade(s,'SPY',-20,i+2);assert.equal(h.counts().received,before.received+1);
  const late=s.onmessage;s.onerror();await tick();assert.equal(stream.ready,false);assert.equal(h.counts().active,0);assert.equal(h.counts().locksHeld,0);stream.sync(config);h.advance(3999);stream.sync(config);await tick();assert.equal(h.counts().sockets,before.sockets);
  h.advance(1);stream.sync(config);await tick();const n=h.sockets.at(-1);h.ready(n);assert.equal(stream.ready,true);
  late({data:JSON.stringify([{T:'t',S:'SPY',p:1,t:new Date(h.now()).toISOString(),i:99,c:['@']}])});assert.equal(h.counts().received,before.received+1);
  // Repeated actual owner/generation rotation: one active lock/socket, no stale callback publication.
  if(i%10===0){const stale=n.onmessage;config=h.cfg('fixture-'+i,i+2);stream.sync(config);await tick();stream.sync(config);await tick();const next=h.sockets.at(-1);h.ready(next);stale({data:'[{"T":"error"}]'});assert.equal(stream.ready,true);}
  assert.equal(h.counts().active,1);assert.equal(h.counts().timers,0);assert.equal(h.counts().locksHeld,1);
 }
 stream.stop();await tick();const soak=h.counts();assert.equal(soak.active,0);assert.equal(soak.timers,0);assert.equal(soak.locksHeld,0);assert.equal(soak.maxSockets,1);assert.equal(soak.received,100);
 // Existing same-origin lock/timer policy, including absent-Web-Locks fallback.
 const l=harness(root),first=l.create(l.locks),second=l.create(l.locks),c=l.cfg();first.sync(c);await tick();l.ready(l.sockets.at(-1));second.sync(c);await tick();assert.equal(l.counts().active,1);assert.equal(l.counts().sockets,1);first.stop();await tick();l.advance(14999);second.sync(c);await tick();assert.equal(l.counts().sockets,1);l.advance(1);second.sync(c);await tick();l.ready(l.sockets.at(-1));second.stop();await tick();const noLocks=l.create(null);noLocks.sync(c);await tick();assert.equal(noLocks.ready,false);const lock=l.counts();assert.equal(lock.sockets,2);assert.equal(lock.active,0);assert.equal(lock.locksHeld,0);assert.equal(lock.timers,0);
 // Key-ID hashing can still be pending when teardown occurs; no obsolete lock or socket.
 const p=harness(root),pending=p.create(p.locks);let release;p.hookDigest(()=>new Promise(r=>release=r));pending.sync(p.cfg());pending.stop();release(new Uint8Array(32).buffer);await tick();const staleDigest=p.counts();assert.equal(staleDigest.sockets,0);assert.equal(staleDigest.locksAsked,0);assert.equal(staleDigest.timers,0);
 return {root,simulatedReconnectCycles:100,simulatedOwnerRotations:10,soak,lock,staleDigest,status:'pass',note:'Accelerated exact source with fake WS/locks, no real-hours or transport latency claim.'};
}
(async()=>{for(const root of process.argv.slice(2))console.log(JSON.stringify(await testRoot(root)));})().catch(e=>{console.error(e);process.exitCode=1});
