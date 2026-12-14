/* Frozen completed-session inference client. No outcomes or model fitting. */
(function(root){'use strict';
function create({load, makeWorker, calendar, current, clock=Date.now, report=()=>{}, historyTimeout=15000}){
 let scope=null, epoch=0, worker=null, timer=null, job=null, serial=0, controller=null, cache=new Map(), completed=new Map(), failed=new Map(), busy=false, latest=null, attempts=[];
 const abort=()=>{epoch++;controller?.abort();controller=null;clearTimeout(timer);timer=null;worker?.terminate();worker=null;job=null;busy=false;latest=null;cache.clear();completed.clear();failed.clear();attempts=[];};
 function reset(){abort();scope=null;report({state:'idle'});}
 function valid(s){return s&&typeof s.scope==='string'&&s.scope&&/^[A-Z0-9.\-]{1,16}$/.test(s.symbol)&&typeof s.expiry==='string'&&/^\d{4}-\d\d-\d\d$/.test(s.expiry);}
 const origin=()=>calendar.expectedCompleted(clock(),1)?.[0];
 // Bound memory and provider load without a permanent per-session lockout.
 function remember(map,key,value,limit){map.delete(key);map.set(key,value);while(map.size>limit)map.delete(map.keys().next().value);}
 function recall(map,key,limit){if(!map.has(key))return undefined;const value=map.get(key);remember(map,key,value,limit);return value;}
 function observe(s){
  if(!s||typeof s.scope!=='string'||!s.scope){if(scope!==null)reset();return;}
  const o=origin();if(!o){if(scope!==null)reset();return;}
  const k=s.scope+'|'+o;
  if(k!==scope){abort();scope=k;}
  if(!valid(s)){latest=null;report({state:'idle'});return;}
  const d=(Date.parse(s.expiry)-Date.parse(o))/86400000;
  // Permit prospective inference without reading reserved outcomes.
  if(!Number.isInteger(d)||d<1||d>90||calendar.session(s.expiry)!==true){latest=null;report({state:'ineligible',symbol:s.symbol});return;}
  const key=JSON.stringify([s.symbol,s.expiry]); latest={...s,origin:o,dte:d,key};
  if(completed.has(key)){report(recall(completed,key,96));return;}
  const previous=failed.get(key);if(previous?.until>clock()){report(previous.status);return;}
  if(busy)return;
  void run(latest);
 }
 function still(s,e){const c=current();return e===epoch&&valid(c)&&c.scope===s.scope&&c.symbol===s.symbol&&c.expiry===s.expiry&&origin()===s.origin&&latest?.key===s.key;}
 async function series(symbol,s,e,signal){
  const minimum=symbol===s.symbol?200:61;
  if(cache.has(symbol)&&cache.get(symbol).bars.length>=minimum)return recall(cache,symbol,12);
  // At most 16 uncached loads in any five-minute window.
  const at=clock();attempts=attempts.filter(t=>at-t<300000);
  if(attempts.length>=16)throw Error('History request rate limit');
  attempts.push(at);
  let deadline;let response;
  try{response=await Promise.race([Promise.resolve().then(()=>load(symbol,signal)),new Promise((_,reject)=>{deadline=setTimeout(()=>reject(Error('History request timed out')),historyTimeout);})]);}
  finally{clearTimeout(deadline);}
  const receivedAt=new Date(clock()).toISOString();
  if(e!==epoch||signal.aborted||current()?.scope!==s.scope||origin()!==s.origin)throw Error('Shadow context changed');
  if(response?.mode!=='shadow-history-v2'||response.ticker!==symbol||!Array.isArray(response.bars)||response.shadowProvenance?.verified!==true||response.shadowProvenance?.feed!==s.feed)throw Error('Shadow history unavailable or unverified');
  if(response.bars.length<minimum)throw Error(symbol===s.symbol?'Stock history below minimum':'Benchmark history below minimum');
  if(response.bars.at(-1)?.date!==s.origin)throw Error('Shadow history unavailable or unverified');
  const p=response.shadowProvenance;
  const value={bars:response.bars,provenance:p,fetchedAt:response.historyRetrievedAt,receivedAt};
  remember(cache,symbol,value,12);return value;
 }
 async function run(s){
  const e=epoch;busy=true;controller=new AbortController();const signal=controller.signal;
  // Only display fixed diagnostic categories, never arbitrary provider errors.
  const fail=(reason='Calculation or history unavailable',discard=false)=>{
   if(e!==epoch)return;
   if(discard){cache.delete(s.symbol);cache.delete('SPY');}
   const status={state:'unavailable',symbol:s.symbol,expiry:s.expiry,reason};
   remember(failed,s.key,{until:clock()+60000,status},96);
   if(still(s,e))report(status);
   finish(e,s);
  };
  try{
   report({state:'checking',symbol:s.symbol,expiry:s.expiry});
   // Sequential loads, shared SPY; never send credentials to worker.
   const benchmark=await series('SPY',s,e,signal);
   if(!still(s,e)){finish(e,s);return;}
   const stock=await series(s.symbol,s,e,signal);
   if(!still(s,e)){finish(e,s);return;}
   worker=makeWorker();const id=++serial;job={id};
   worker.onmessage=event=>{
    if(e!==epoch||job?.id!==id||event.data?.id!==id)return;
    const m=event.data;
    if(!m.ok){
     const reason=String(m.reason||'');
     const horizon=reason==='Insufficient history for selected HAR horizon';
     const data=/^(Invalid retrieval time|Insufficient or excessive history|Mismatched origin|Missing split-basis provenance|Insufficient matching Alpaca history|Latest completed exchange session unavailable|Session calendar coverage unavailable|No completed daily bars|Invalid, duplicate, unordered or future bar|Unverified price basis or mismatched history|Inconsistent symbol, feed or price basis|Large price discontinuity requires independent adjustment verification|Feed mismatch|SPY alignment)/.test(reason)||/session|bar|history|basis/i.test(reason)&&!horizon;
     fail(horizon?'More historical sessions required for this expiration.':data?'Historical input failed strict validation.':'Quantitative distribution unavailable.',data);
     return;
    }
    if(m.result?.symbol!==s.symbol||m.result?.origin!==s.origin||m.result?.expiry!==s.expiry||m.result?.theoretical!==true){fail('Mismatched worker result.',true);return;}
    if(still(s,e)){const status={state:'passed',symbol:s.symbol,origin:s.origin,expiry:s.expiry,dte:s.dte,model:m.result.model,scope:s.scope,result:m.result};remember(completed,s.key,status,96);report(status);}
    finish(e,s);
   };
   worker.onerror=()=>fail('Calculation worker failed.');worker.onmessageerror=()=>fail('Calculation worker failed.');timer=setTimeout(()=>fail('Calculation timed out.'),25000);
   worker.postMessage({id,type:'evaluate',input:{symbol:s.symbol,origin:s.origin,dte:s.dte,expiry:s.expiry,asof:new Date(clock()).toISOString(),stock,benchmark}});
  }catch(err){
   const messages={'History request rate limit':'History request budget temporarily reached.','History request timed out':'Historical data request timed out.','Stock history below minimum':'Direct model requires at least 200 completed stock sessions.','Benchmark history below minimum':'Direct model requires at least 61 completed benchmark sessions.'};
   fail(messages[err?.message]||'Historical data retrieval unavailable.');
  }
 }
 function finish(e,s){if(e!==epoch)return;clearTimeout(timer);timer=null;worker?.terminate();worker=null;job=null;controller?.abort();controller=null;busy=false;const next=latest;if(next&&next.key!==s.key)observe(next);}
 return Object.freeze({observe,reset});
}
const api=Object.freeze({create});if(typeof module==='object'&&module.exports)module.exports=api;else root.DPShadowClient=api;
})(globalThis);
