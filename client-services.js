/* DP Capital browser services. Loaded only by the dashboard, not analytical workers or replay. */
(function(root){
const enc=new TextEncoder(),dec=new TextDecoder(),b64=a=>Array.from(new Uint8Array(a),x=>x.toString(16).padStart(2,'0')).join(''),unhex=s=>Uint8Array.from(s.match(/../g)||[],x=>parseInt(x,16));
async function derive(pass,salt){const key=await root.crypto.subtle.importKey('raw',enc.encode(pass),'PBKDF2',false,['deriveKey']);return root.crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:600000,hash:'SHA-256'},key,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);}
async function seal(uid,pass,obj){if(!uid||pass.length<12)throw Error('Use a vault passphrase of at least 12 characters.');const salt=root.crypto.getRandomValues(new Uint8Array(16)),iv=root.crypto.getRandomValues(new Uint8Array(12)),key=await derive(pass,salt),cipher=await root.crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:enc.encode('dp9:'+uid)},key,enc.encode(JSON.stringify(obj)));return JSON.stringify({v:1,salt:b64(salt),iv:b64(iv),cipher:b64(cipher)});}
async function open(uid,pass,raw){try{const v=JSON.parse(raw);if(v.v!==1||!(/^[0-9a-f]{32}$/.test(v.salt))||!(/^[0-9a-f]{24}$/.test(v.iv))||!(/^[0-9a-f]{32,20000}$/.test(v.cipher))||v.cipher.length%2)throw Error();const key=await derive(pass,unhex(v.salt)),plain=await root.crypto.subtle.decrypt({name:'AES-GCM',iv:unhex(v.iv),additionalData:enc.encode('dp9:'+uid)},key,unhex(v.cipher));return JSON.parse(dec.decode(plain));}catch{throw Error('Vault unlock failed. Check passphrase or remove the saved vault.');}}
Object.assign(root.DPV9,{seal,open});
})(globalThis);

/* Device-local encrypted records. A non-extractable key and ciphertext share an origin;
   this is convenience, not protection from same-origin malicious scripts. */
(function(E){
 const enc=new TextEncoder(),dec=new TextDecoder();
 async function deviceSeal(uid,obj,key){const iv=crypto.getRandomValues(new Uint8Array(12));return{iv,cipher:await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:enc.encode('dp9-device:'+uid)},key,enc.encode(JSON.stringify(obj)))}}
 async function deviceOpen(uid,record){return JSON.parse(dec.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:record.iv,additionalData:enc.encode('dp9-device:'+uid)},record.key,record.cipher)))}
 const db=()=>new Promise((resolve,reject)=>{const r=indexedDB.open('dp9-device-vault',1);r.onupgradeneeded=()=>r.result.createObjectStore('keys');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.onblocked=()=>reject(Error('Local credential storage blocked.'))});
 async function transact(uid,mode,fn){const d=await db();try{return await new Promise((resolve,reject)=>{const t=d.transaction('keys',mode),r=fn(t.objectStore('keys'),uid);t.oncomplete=()=>resolve(r.result);t.onabort=t.onerror=()=>reject(t.error||Error('Local vault transaction failed.'))})}finally{d.close()}}
 E.deviceSeal=deviceSeal;E.deviceOpen=deviceOpen;
 E.deviceSave=async(uid,obj,guard)=>{if(!uid)throw Error('Sign in first.');const key=await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']),record={key,...await deviceSeal(uid,obj,key)};if(!guard())throw Error('Account or selection changed.');await transact(uid,'readwrite',(s,k)=>s.put(record,k));};
 E.deviceLoad=async uid=>{const record=await transact(uid,'readonly',(s,k)=>s.get(k));return record?deviceOpen(uid,record):null};
 E.deviceForget=uid=>transact(uid,'readwrite',(s,k)=>s.delete(k));
})(globalThis.DPV9);

/* Browser-only market-data sockets. Fixed TLS destinations, no key in URLs/storage/logs.
   Web Locks prevents duplicate streams across same-origin tabs for the same credential ID.
   Without locks or provider access, continue using authenticated REST polling. */
(function(E){'use strict';
 E.createStream=function({WS=globalThis.WebSocket,locks=globalThis.navigator?.locks,clock=Date.now}={}){
  let ws=null,release=null,pending=false,epoch=0,cfg=null,keyId='',want=[],subscribed=[],authed=false,ready=false,retry=0,failures=0,deadline=null;const lastTrade=new Map();
  const notify=v=>{if(ready!==v){ready=v;cfg?.state?.(v);}};
  const clear=()=>{clearTimeout(deadline);deadline=null;};
  const close=(failed=false)=>{++epoch;clear();const old=ws;ws=null;authed=false;subscribed=[];notify(false);if(old){old.onopen=old.onmessage=old.onerror=old.onclose=null;try{old.close()}catch{}}if(release){release();release=null;}pending=false;if(failed){failures=Math.min(6,failures+1);retry=clock()+Math.min(120000,2000*2**failures)+Math.random()*1000;}};
  const send=(msg)=>{if(ws?.readyState!==1)return false;try{ws.send(JSON.stringify(msg));return true;}catch{close(true);return false;}};
  function subscribe(){if(!authed||!ws)return;const remove=subscribed.filter(x=>!want.includes(x)),add=want.filter(x=>!subscribed.includes(x));if(remove.length&&!send({action:'unsubscribe',trades:remove}))return;if(add.length&&!send({action:'subscribe',trades:add}))return;subscribed=want.slice();if(add.length||remove.length){notify(false);clear();deadline=setTimeout(()=>{if(!ready)close(true)},12000);}}
  function connect(e){if(e!==epoch||!cfg?.active()||!want.length)return false;const url=cfg.feed==='crypto'?'wss://stream.data.alpaca.markets/v1beta3/crypto/us':'wss://stream.data.alpaca.markets/v2/'+(cfg.feed==='sip'?'sip':'iex');let w;try{w=new WS(url);}catch{close(true);return false;}ws=w;clear();deadline=setTimeout(()=>{if(e===epoch&&!ready)close(true)},15000);
   w.onopen=()=>{if(e!==epoch||!cfg.active()){close();return;}send({action:'auth',key:cfg.key,secret:cfg.secret});};
   w.onmessage=evt=>{if(e!==epoch||!cfg.active())return;let rows;try{rows=JSON.parse(evt.data);}catch{return;}if(!Array.isArray(rows))return;for(const r of rows){if(e!==epoch||!r||typeof r!=='object')break;if(r.T==='error'){close(true);break;}if(r.T==='success'&&r.msg==='authenticated'){authed=true;subscribe();continue;}if(r.T==='subscription'){if(authed&&Array.isArray(r.trades)&&want.every(s=>r.trades.includes(s))){clear();failures=0;retry=0;notify(true);}continue;}if((r.T==='c'||r.T==='x')&&want.includes(r.S)&&lastTrade.get(r.S)?.id===(r.T==='c'?r.oi:r.i)){const old=lastTrade.get(r.S);lastTrade.delete(r.S);cfg.invalidate?.(r.S,old.time);continue;}if(r.T!=='t'||!ready||!want.includes(r.S)||!Number.isFinite(r.p)||r.p<=0)continue;
    // Conservative regular-trade subset; odd lots, late reports and special conditions do not update current stock price.
    if(cfg.feed!=='crypto'&&(!Array.isArray(r.c)||r.c.some(x=>x!=='@'&&x!==' ')))continue;
    const t=Date.parse(r.t),age=clock()-t;if(!Number.isFinite(t)||age<0||age>120000)continue;
    const prior=lastTrade.get(r.S);if(prior&&(t<prior.time||(t===prior.time&&typeof r.t==='string'&&typeof prior.stamp==='string'&&r.t<prior.stamp)))continue;lastTrade.set(r.S,{id:r.i,time:t,stamp:r.t});cfg.receive(r.S,{price:r.p,asOf:r.t,source:cfg.feed==='crypto'?'Alpaca US crypto · stream':'Alpaca '+cfg.feed.toUpperCase()+' · stream',previousClose:null});
   }};w.onerror=w.onclose=()=>{if(e===epoch)close(true)};return true;
  }
  return {get ready(){return ready},stop(){close();lastTrade.clear();cfg=null;keyId='';want=[];retry=0;failures=0;},sync(next){const symbols=[...new Set(next.symbols||[])].filter(s=>next.feed==='crypto'?s==='BTC/USD':/^[A-Z][A-Z0-9.\-]{0,15}$/.test(s)).slice(0,30).sort();if(!next.active()||!symbols.length||!WS||!locks?.request){this.stop();return;}const id=next.uid+'|'+next.generation+'|'+next.feed;if(keyId!==id){this.stop();keyId=id;}cfg=next;want=symbols;if(ws){subscribe();return;}if(pending||clock()<retry)return;pending=true;const e=++epoch;
   // Hash only the key ID (never secret) for the lock name, to coordinate same credentials across accounts/tabs.
   const lockName=async()=>{if(!globalThis.crypto?.subtle)return 'dp101-stream:'+next.feed+':'+next.uid;const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(next.key));return 'dp101-stream:'+next.feed+':'+Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('');};
   lockName().then(name=>{if(e!==epoch)return;return locks.request(name,{ifAvailable:true,mode:'exclusive'},lock=>{if(e!==epoch)return;if(!lock){pending=false;retry=clock()+15000;return;}return new Promise(resolve=>{release=resolve;pending=false;if(!connect(e)){release=null;resolve();}});});}).catch(()=>{if(e===epoch){pending=false;retry=clock()+30000;}});
  }};
 };
})(globalThis.DPV9);

/* V1.0.6: bounded quote scheduling and connection health, separate from trade freshness. */
(function(E){'use strict';
 E.quotePlan=function(symbols,quotes,lastPoll,now,day,regular,remaining,force=false){
  const missing=s=>!quotes[s]||!Number.isFinite(quotes[s].price),baseline=s=>quotes[s]?.baselineDay===day&&Number.isFinite(quotes[s]?.prevClose),age=s=>now-(quotes[s]?.updatedAt||0),wait=s=>now-(lastPoll.get(s)||0);
  const due=s=>wait(s)>=(missing(s)?15000:!baseline(s)?30000:force?10000:age(s)<60000?120000:regular?30000:180000);
  const priority=s=>missing(s)?0:!baseline(s)?1:age(s)>=60000?2:3;
  return [...new Set(symbols)].filter(due).sort((a,b)=>priority(a)-priority(b)||(lastPoll.get(a)||0)-(lastPoll.get(b)||0)).slice(0,Math.max(0,Math.min(12,remaining)));
 };
 // REST is a fallback, not proof of streaming. A recent REST quote must not
 // suppress polling for two minutes while a symbol has no active trade feed.
 // Keep the existing rolling 30-symbol/minute budget; pace routine fallback
 // at two symbols per three-second tick, with the original startup/force cap.
 E.liveQuotePlan=function(symbols,quotes,lastPoll,now,day,regular,remaining,force=false,trades=null,focused=null){
  if(!regular||force)return E.quotePlan(symbols,quotes,lastPoll,now,day,regular,remaining,force);
  const unique=[...new Set(symbols)],missing=unique.filter(s=>!Number.isFinite(quotes[s]?.price));
  // Spend at most one accelerated slot per tick. Keep the last ten
  // background slots on the ordinary fair schedule, even across switches.
  if(focused&&unique.includes(focused)&&remaining>10&&
     now-(lastPoll.get(focused)??-Infinity)>=3000&&
     now-(trades?.get(focused)??-Infinity)>=3000&&
     now-(quotes[focused]?.updatedAt??-Infinity)>=3000){
   const peers=unique.filter(s=>s!==focused);
   const rest=E.liveQuotePlan(peers,quotes,lastPoll,now,day,regular,remaining-1,false,trades);
   return [focused,...rest.slice(0,rest.length>2?11:1)];
  }
  const initial=E.quotePlan(missing,quotes,lastPoll,now,day,regular,remaining);
  if(initial.length)return initial;
  const streamed=s=>{const t=trades?.get(s);return Number.isFinite(t)&&now-t>=-1000&&now-t<6000;};
  const baseline=s=>quotes[s]?.baselineDay===day&&Number.isFinite(quotes[s]?.prevClose);
  // Share fallback slots among quiet symbols. Leave headroom for baselines
  // and preserve the existing pacing for widespread stream outages.
  const quiet=unique.filter(s=>!streamed(s)).length;
  const interval=Math.min(12000,Math.max(6000,3000*Math.floor(quiet/2)));
  const due=unique.filter(s=>!missing.includes(s)&&now-(lastPoll.get(s)||0)>=(streamed(s)?(baseline(s)?120000:30000):interval));
  // Check silent symbols first. Group poll times so older trades win within
  // each interval, while a permanently idle stock still yields its turn.
  const priority=s=>Math.floor((lastPoll.get(s)||0)/interval);
  due.sort((a,b)=>Number(streamed(a))-Number(streamed(b))||
   priority(a)-priority(b)||(quotes[a]?.updatedAt||0)-(quotes[b]?.updatedAt||0)||
   Number(baseline(a))-Number(baseline(b))||(lastPoll.get(a)||0)-(lastPoll.get(b)||0));
  // Spend newly freed budget on overdue symbols before resuming paced polling.
  const overdue=due.filter(s=>!streamed(s)&&now-(lastPoll.get(s)||0)>=30000);
  const chosen=overdue.length?overdue:due;
  return chosen.slice(0,Math.max(0,Math.min(overdue.length?12:2,remaining)));
 };
 E.watchHealth=function({open,watched,quotes,now,regular,lastRest,retrying}){const fresh=watched.filter(t=>Number.isFinite(quotes[t]?.updatedAt)&&now-quotes[t].updatedAt>=-1000&&now-quotes[t].updatedAt<60000).length;const recent=watched.filter(t=>Number.isFinite(quotes[t]?.updatedAt)&&now-quotes[t].updatedAt>=-1000&&now-quotes[t].updatedAt<120000).length;const restOK=lastRest>0&&now-lastRest<120000;
  const hasQuotes=watched.some(t=>Number.isFinite(quotes[t]?.price));const severe=watched.length>0&&(!hasQuotes||(regular&&recent<Math.ceil(watched.length/2)));
  return {fresh,recent,severe,mode:open?(severe?'partial':'stream'):retrying?'reconnecting':restOK?'partial':'disconnected',label:open?(severe?'Delayed':'Live'):retrying?'Reconnecting':restOK?'Delayed':'Offline'};
 };
})(globalThis.DPV9);

