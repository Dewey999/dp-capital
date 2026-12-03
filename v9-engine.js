/* DP Capital V9 deterministic analytics and encrypted local credential vault. */
(function(root){'use strict';
const mean=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:NaN;
const sma=(a,n)=>a.length>=n?mean(a.slice(-n)):NaN;
const emaSeries=(a,n)=>{if(a.length<n)return[];let v=mean(a.slice(0,n)),out=[v];for(const x of a.slice(n)){v+=(x-v)*2/(n+1);out.push(v)}return out};
const wilder=(a,n)=>{if(a.length<n)return NaN;let v=mean(a.slice(0,n));for(const x of a.slice(n))v=(v*(n-1)+x)/n;return v};
const sd=a=>Math.sqrt(mean(a.map(x=>(x-mean(a))**2)));
function quality(a,now=Date.now()){
 if(!Array.isArray(a)||!a.length)return {ok:false,reason:'No completed bars'};
 let prior=0,maxGap=0;
 for(const b of a){const t=Date.parse(b.date);if(!/^\d{4}-\d{2}-\d{2}$/.test(b.date)||!Number.isFinite(t)||new Date(t).toISOString().slice(0,10)!==b.date||t<=prior||t>=now||![b.open,b.high,b.low,b.close,b.volume].every(Number.isFinite)||Math.min(b.open,b.high,b.low,b.close)<=0||b.high<Math.max(b.open,b.close,b.low)||b.low>Math.min(b.open,b.close,b.high)||b.volume<0)return{ok:false,reason:'Invalid, duplicate, unordered or future bar'};if(prior)maxGap=Math.max(maxGap,(t-prior)/864e5);prior=t;}
 const age=(now-prior)/864e5;
 return{ok:a.length>=60&&age<=7&&maxGap<=7,reason:a.length<60?'Fewer than 60 completed bars':age>7?'History stale (over 7 calendar days)':maxGap>7?'History gap exceeds 7 calendar days':'Basic history checks passed',ageDays:age,maxGapDays:maxGap};
}
function indicators(a,now=Date.now()){
 const q=quality(a,now),empty={quality:q,price:NaN,atr:NaN,rsi:NaN,vol:NaN,sma20:NaN,sma50:NaN,ema20:NaN,macd:NaN,support:[],resistance:[]};
 if(!a.length||q.ageDays==null)return empty;
 const c=a.map(b=>b.close),price=c.at(-1),tr=a.slice(1).map((b,i)=>Math.max(b.high-b.low,Math.abs(b.high-a[i].close),Math.abs(b.low-a[i].close))),atr=wilder(tr,14),changes=c.slice(1).map((v,i)=>v-c[i]),up=wilder(changes.map(x=>Math.max(0,x)),14),dn=wilder(changes.map(x=>Math.max(0,-x)),14),rsi=changes.length<14?NaN:dn===0?(up===0?50:100):100-100/(1+up/dn),ret=changes.map((_,i)=>Math.log(c[i+1]/c[i])).slice(-30),m=mean(ret),vol=ret.length===30?Math.sqrt(ret.reduce((s,r)=>s+(r-m)**2,0)/29)*Math.sqrt(252):NaN;
 const e12=emaSeries(c,12),e26=emaSeries(c,26),ml=e26.map((x,i)=>e12[i+14]-x),macd=ml.at(-1)??NaN,signal=emaSeries(ml,9).at(-1)??NaN,mid=sma(c,20),dev=c.length>=20?sd(c.slice(-20)):NaN;
 const levels=[];if(q.ok&&Number.isFinite(atr)&&atr>0){const pivots=[];for(let i=2;i<a.length-2;i++){const b=a[i],near=a.slice(i-2,i+3);if(near.every(x=>b.high>=x.high)&&near.some(x=>b.high>x.high))pivots.push({p:b.high,i});if(near.every(x=>b.low<=x.low)&&near.some(x=>b.low<x.low))pivots.push({p:b.low,i});}const tol=Math.max(atr*.5,price*.002),groups=[];for(const p of pivots.sort((a,b)=>a.p-b.p)){let g=groups.at(-1);if(g&&p.p-g[0].p<=tol)g.push(p);else groups.push([p]);}for(const g of groups){const distinct=new Set(g.map(x=>x.i));if(distinct.size<2)continue;const ps=g.map(x=>x.p),value=mean(ps);levels.push({value,count:distinct.size,low:Math.min(...ps),high:Math.max(...ps),score:Math.min(100,distinct.size*12+30*Math.max(...g.map(x=>x.i))/(a.length-1))});}}
 const support=levels.filter(g=>g.high<price).sort((a,b)=>b.value-a.value).slice(0,3),resistance=levels.filter(g=>g.low>price).sort((a,b)=>a.value-b.value).slice(0,3);
 const weekKey=date=>{const d=new Date(date+'T00:00:00Z');d.setUTCDate(d.getUTCDate()-((d.getUTCDay()+6)%7));return d.toISOString().slice(0,10)};
 const weekly=new Map(),currentWeek=weekKey(new Date(now).toISOString().slice(0,10));for(const b of a){const wk=weekKey(b.date);if(wk<currentWeek)weekly.set(wk,b.close);}const wc=[...weekly.values()],weeklyTrend=q.ok&&wc.length>=20?(sma(wc,10)>sma(wc,20)?'up':sma(wc,10)<sma(wc,20)?'down':'flat'):'unknown';
 const recent=a.slice(-60),lo=Math.min(...recent.map(x=>x.low)),hi=Math.max(...recent.map(x=>x.high));
 return{price,atr,rsi,vol,sma20:mid,sma50:sma(c,50),sma200:sma(c,200),ema20:emaSeries(c,20).at(-1)??NaN,macd,signal,macdHist:macd-signal,bbLower:mid-2*dev,bbUpper:mid+2*dev,fib:q.ok?[.236,.382,.5,.618,.786].map(r=>hi-(hi-lo)*r):[],support,resistance,quality:q,weeklyTrend,weeklyBars:wc.length,trend:q.ok&&Number.isFinite(sma(c,50))?(mid>sma(c,50)?'up':mid<sma(c,50)?'down':'flat'):'unknown'};
}
function ranges(ind,quote,dte,now=Date.now()){
 const age=quote?(now-Date.parse(quote.asOf))/60000:NaN;
 if(!ind?.quality?.ok||!Number.isFinite(age)||age< -1||age>20||!Number.isFinite(quote.price)||quote.price<=0||!Number.isFinite(ind.atr)||ind.atr<=0||!Number.isFinite(dte)||dte<1||dte>90)return{reason:'Unsure: matching, recent quote and sufficient validated history (1–90 DTE) required.'};
 const p=quote.price,move=ind.atr*Math.sqrt(Math.max(1,dte*5/7));if(Math.abs(p-ind.price)>3*ind.atr)return{reason:'Unsure: quote deviates materially from completed history.'};
 const s=ind.support.find(z=>z.high<p),r=ind.resistance.find(z=>z.low>p);const put=s?{low:Math.max(.01,s.low-move*.5),high:Math.min(s.low,p-move*.25)}:null,call=r?{low:Math.max(r.high,p+move*.25),high:r.high+move*.5}:null;
 return{put:put&&put.high>=put.low?put:null,call:call&&call.high>=call.low?call:null,dte,reason:'Illustrative technical ranges, not option-chain strikes, probabilities, or recommendations. Verify broker strikes, premium and assignment risk.'};
}
const enc=new TextEncoder(),dec=new TextDecoder(),b64=a=>Array.from(new Uint8Array(a),x=>x.toString(16).padStart(2,'0')).join(''),unhex=s=>Uint8Array.from(s.match(/../g)||[],x=>parseInt(x,16));
async function derive(pass,salt){const key=await root.crypto.subtle.importKey('raw',enc.encode(pass),'PBKDF2',false,['deriveKey']);return root.crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:600000,hash:'SHA-256'},key,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);}
async function seal(uid,pass,obj){if(!uid||pass.length<12)throw Error('Use a vault passphrase of at least 12 characters.');const salt=root.crypto.getRandomValues(new Uint8Array(16)),iv=root.crypto.getRandomValues(new Uint8Array(12)),key=await derive(pass,salt),cipher=await root.crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:enc.encode('dp9:'+uid)},key,enc.encode(JSON.stringify(obj)));return JSON.stringify({v:1,salt:b64(salt),iv:b64(iv),cipher:b64(cipher)});}
async function open(uid,pass,raw){try{const v=JSON.parse(raw);if(v.v!==1||!(/^[0-9a-f]{32}$/.test(v.salt))||!(/^[0-9a-f]{24}$/.test(v.iv))||!(/^[0-9a-f]{32,20000}$/.test(v.cipher))||v.cipher.length%2)throw Error();const key=await derive(pass,unhex(v.salt)),plain=await root.crypto.subtle.decrypt({name:'AES-GCM',iv:unhex(v.iv),additionalData:enc.encode('dp9:'+uid)},key,unhex(v.cipher));return JSON.parse(dec.decode(plain));}catch{throw Error('Vault unlock failed. Check passphrase or remove the saved vault.');}}
root.DPV9={quality,indicators,ranges,seal,open};if(typeof module!=='undefined')module.exports=root.DPV9;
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
 E.contractRanges=(chain,ind,quote,now=Date.now())=>{const none={put:null,call:null,reason:'Unsure: verified, fresh option chain and underlying history required.'};if(!chain?.complete||chain.sessions==null||!ind?.quality?.ok||!quote||!Number.isFinite(quote.price)||!Number.isFinite(Date.parse(quote.asOf))||now-Date.parse(quote.asOf)>1200000||Date.parse(quote.asOf)>now+60000||!Number.isFinite(ind.atr)||ind.atr<=0||Math.abs(quote.price-ind.price)>3*ind.atr)return none;
 const support=ind.support.find(z=>z.high<quote.price),resistance=ind.resistance.find(z=>z.low>quote.price),buffer=ind.atr*Math.sqrt(Math.max(1,chain.sessions))*.25;
 const eligible=chain.contracts.filter(c=>Number.isFinite(c.strike)&&Number.isFinite(c.delta)&&Math.abs(c.delta)>=chain.minDelta&&Math.abs(c.delta)<=chain.maxDelta&&Number.isFinite(Date.parse(c.quoteAsOf))&&now-Date.parse(c.quoteAsOf)<=1200000&&Date.parse(c.quoteAsOf)<=now+60000);
 const range=(side,zone)=>{if(!zone)return null;const matches=eligible.filter(c=>c.side===side&&(side==='put'?c.delta<0&&c.strike<=Math.min(zone.low,quote.price-buffer):c.delta>0&&c.strike>=Math.max(zone.high,quote.price+buffer)));return matches.length?{low:Math.min(...matches.map(c=>c.strike)),high:Math.max(...matches.map(c=>c.strike)),contracts:matches}:null};return{put:range('put',support),call:range('call',resistance),reason:'Delta-filtered listed strikes beyond technical zones and volatility buffer. No guarantee of profitability.'};};
})(globalThis.DPV9);

/* V9.0.3: conservative, per-analysis data quality. A rating is not a trade signal.
   Regular-session time is an indicative weekday clock, not a verified exchange holiday calendar. */
(function(E){
 const rank={Good:0,Limited:1,Poor:2,Unavailable:3};
 const group=()=>({status:'Good',reasons:[]});
 function note(g,status,reason){if(rank[status]>rank[g.status])g.status=status;g.reasons.push(reason)}
 function stampAge(stamp,now){const t=Date.parse(stamp);return Number.isFinite(t)?(now-t)/60000:NaN}
 function session(now){const parts=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',weekday:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(now).map(x=>[x.type,x.value]));const mins=Number(parts.hour)*60+Number(parts.minute);return !['Sat','Sun'].includes(parts.weekday)&&mins>=570&&mins<960}
 function previousWeekday(now){const f=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}),p=Object.fromEntries(f.formatToParts(now).map(x=>[x.type,x.value])),d=new Date(Date.UTC(+p.year,+p.month-1,+p.day));do{d.setUTCDate(d.getUTCDate()-1)}while([0,6].includes(d.getUTCDay()));return d.toISOString().slice(0,10)}
 E.assessQuality=function({ticker='',bars=[],ind,quote,chain,historySource='',warnings=[],optionError=''}={},now=Date.now()){
  const technical=group(),options=group();
  if(!ticker){note(technical,'Unavailable','Select a stock.');note(options,'Unavailable','Select a stock.');return{status:'Unavailable',technical,options}}
  const history=E.quality(bars,now);
  if(!bars.length)note(technical,'Unavailable','No matching completed daily history.');
  else if(history.ageDays==null||history.ageDays>7||history.maxGapDays>7)note(technical,'Poor',history.reason);
  else {
   if(!history.ok)note(technical,'Limited',history.reason+'; robust levels withheld.');
   else note(technical,'Good',`${bars.length} completed bars passed basic integrity and coverage checks.`);
   if(history.ageDays>3||bars.at(-1).date<previousWeekday(now))note(technical,'Limited','History predates the previous weekday or is more than three calendar days old; holidays and session coverage are not independently verified.');
   if(!ind||['rsi','atr','vol','macd','signal','sma50'].some(k=>!Number.isFinite(ind[k])))note(technical,'Limited','Some technical indicators are not ready.');
   if(ind?.quality?.ok&&(!ind.support?.length||!ind.resistance?.length))note(technical,'Limited','One or both technical zones are not established.');
   if(!/Alpaca/i.test(historySource)||/user CSV|demo|fictional/i.test(historySource))note(technical,'Limited','History source is unverified or imported.');
   else if(/\bIEX\b/i.test(historySource))note(technical,'Limited','IEX is a single-exchange feed, not consolidated market coverage.');
   else if(!/\bSIP\b/i.test(historySource))note(technical,'Limited','History feed coverage is not verified.');
  }
  const age=stampAge(quote?.asOf,now),quoteValid=Number.isFinite(quote?.price)&&quote.price>0&&Number.isFinite(age)&&age>=-1;
  if(!quoteValid)note(technical,quote?'Poor':'Limited',quote?'Invalid or future quote timestamp/price.':'No matching timestamped quote; historical analysis only.');
  else if(age>20){note(technical,age>5760||session(now)?'Poor':'Limited',`Last reported quote is ${Math.floor(age)} minutes old; not a fresh quote. Weekday regular-session check is indicative, not a holiday calendar.`)}
  else note(technical,'Good','Matching quote timestamp is within 20 minutes.');
  if(quoteValid&&Number.isFinite(ind?.atr)&&ind.atr>0&&Number.isFinite(ind.price)&&Math.abs(quote.price-ind.price)>3*ind.atr)note(technical,'Poor','Quote deviates by more than three ATR from completed history; review adjustment and market moves.');
  for(const w of warnings)if(typeof w==='string'&&w)note(technical,'Limited',w.slice(0,300));
  if(!chain){note(options,'Unavailable',optionError||'No matching option chain loaded.');}
  else if(chain.ticker!==ticker||!chain.complete||!Array.isArray(chain.contracts)){note(options,'Poor','Option chain is mismatched, incomplete or invalid.');}
  else{
   if(!Number.isInteger(chain.sessions)||chain.sessions<0)note(options,'Poor','Exchange calendar session count is unavailable.');
   const cAge=stampAge(chain.fetchedAt,now);if(!Number.isFinite(cAge)||cAge< -1||cAge>20)note(options,'Poor','Option chain retrieval timestamp is invalid or stale.');
   if(!quoteValid||age>20)note(options,'Poor','A fresh matching underlying quote is required for strike ranges.');
   if(!history.ok||technical.status==='Poor'||technical.status==='Unavailable'||/user CSV|demo|fictional/i.test(historySource))note(options,'Poor','Validated matching provider history is required for strike ranges.');
   if(chain.feed==='indicative')note(options,'Limited','Indicative options feed has modified quotes and delayed trades; Greeks are model-derived.');
   else if(chain.feed!=='opra')note(options,'Limited','Option feed coverage is not verified.');
   else note(options,'Good','OPRA feed; Greeks are model-derived, without an independent Greek timestamp.');
   if(!Number.isFinite(chain.minDelta)||!Number.isFinite(chain.maxDelta)||!(chain.minDelta>0&&chain.minDelta<=chain.maxDelta&&chain.maxDelta<1))note(options,'Poor','Invalid target delta bounds.');
   if(!chain.contracts.length)note(options,'Limited','No matching fresh contracts returned; do not infer strikes.');
   for(const c of chain.contracts){const a=stampAge(c.quoteAsOf,now);if(!Number.isFinite(c.strike)||c.strike<=0||!Number.isFinite(c.delta)||Math.abs(c.delta)<chain.minDelta||Math.abs(c.delta)>chain.maxDelta||!['put','call'].includes(c.side)||(c.side==='put'?c.delta>=0:c.delta<=0)||!Number.isFinite(a)||a< -1||a>20||!Number.isFinite(c.bid)||!Number.isFinite(c.ask)||c.bid<0||c.ask<=0||c.bid>c.ask){note(options,'Poor','At least one matching contract has invalid or stale strike, delta or quote evidence.');break;}}
   if(chain.contracts.some(c=>!Number.isFinite(c.iv)||c.iv<=0))note(options,'Limited','Implied volatility unavailable for some contracts.');
   for(const w of chain.warnings||[])if(typeof w==='string'&&w)note(options,'Limited',w.slice(0,300));
  }
  const status=technical.status==='Unavailable'&&options.status==='Unavailable'?'Unavailable':technical.status==='Poor'||options.status==='Poor'?'Poor':technical.status==='Good'&&options.status==='Good'?'Good':'Limited';
  return{status,technical,options};
 };
})(globalThis.DPV9);

/* V9.0.5: one structured snapshot for the visible options panel and Grok context. */
(function(E){'use strict';
 const finite=x=>Number.isFinite(x)?x:null;
 const good=q=>q==='Good'||q==='Limited';
 E.analysisSnapshot=function({ticker='',company='',quote=null,chain=null,ind={},quality,inputs={},historySource='',bars=[],fetchedAt=null}={},now=Date.now()){
  const matched=!!ticker;
  quality=matched&&quality?quality:E.assessQuality({},now);
  const params={dte:finite(inputs.dte),minDelta:finite(inputs.minDelta),maxDelta:finite(inputs.maxDelta),optionFeed:inputs.optionFeed||null};
  const age=now-Date.parse(quote?.asOf),valid=matched&&Number.isFinite(quote?.price)&&quote.price>0&&Number.isFinite(age)&&age>=-60000;
  const q=valid?{price:quote.price,asOf:quote.asOf,source:quote.source||null,fresh:age<=1200000,changePct:Number.isFinite(quote.previousClose)&&quote.previousClose>0?quote.price/quote.previousClose-1:null,previousClose:Number.isFinite(quote.previousClose)&&quote.previousClose>0?quote.previousClose:null}:null;
  const histOK=matched&&good(quality.technical.status),num=k=>histOK?finite(ind[k]):null;
  const support=histOK?(q?ind.support?.find(z=>z.high<q.price):ind.support?.[0]):null,resistance=histOK?(q?ind.resistance?.find(z=>z.low>q.price):ind.resistance?.[0]):null;
  const metrics={trend:histOK?ind.trend||null:null,weeklyTrend:histOK?ind.weeklyTrend||null:null,support:finite(support?.value),resistance:finite(resistance?.value),rsi:num('rsi'),atr:num('atr'),macd:num('macd'),signal:num('signal'),vol:num('vol'),sma20:num('sma20'),sma50:num('sma50'),sma200:num('sma200'),ema20:num('ema20'),bbLower:num('bbLower'),bbUpper:num('bbUpper'),historicalClose:num('price'),fib:histOK?ind.fib||null:null};
  const validInputs=Number.isInteger(params.dte)&&params.dte>=1&&params.dte<=90&&params.minDelta>0&&params.minDelta<=params.maxDelta&&params.maxDelta<1;
  const matchingChain=matched&&validInputs&&chain?.ticker===ticker&&chain.dte===params.dte&&chain.minDelta===params.minDelta&&chain.maxDelta===params.maxDelta&&chain.feed===params.optionFeed&&Array.isArray(chain.contracts)?chain:null;
  const canEvaluate=!!(matchingChain&&good(quality.options.status)&&q?.fresh&&histOK&&ind.quality?.ok&&matchingChain.complete&&Number.isInteger(matchingChain.sessions)&&matchingChain.sessions>=0);
  const raw=canEvaluate?E.contractRanges(matchingChain,ind,quote,now):{put:null,call:null,reason:!matchingChain?'Unsure: no option chain matches the selected ticker, DTE, delta and feed.':'Unsure: '+quality.options.reasons.join(' ')};
  const compactContract=c=>({symbol:c.symbol,side:c.side,strike:c.strike,delta:c.delta,iv:finite(c.iv),quoteAsOf:c.quoteAsOf,bid:finite(c.bid),ask:finite(c.ask)});
  const compactRange=r=>r?{low:r.low,high:r.high,distance:q?.fresh?[(r.low-q.price)/q.price,(r.high-q.price)/q.price]:null,contracts:r.contracts.map(c=>c.symbol)}:null;
  const evidence=matchingChain?{ticker,expiration:matchingChain.expiration,dte:matchingChain.dte,sessions:matchingChain.sessions,feed:matchingChain.feed,fetchedAt:matchingChain.fetchedAt,complete:matchingChain.complete,warnings:matchingChain.warnings||[],contracts:matchingChain.contracts.filter(c=>Number.isFinite(c.strike)&&c.strike>0&&Number.isFinite(c.delta)&&Number.isFinite(Date.parse(c.quoteAsOf))&&now-Date.parse(c.quoteAsOf)<=1200000&&Date.parse(c.quoteAsOf)<=now+60000).map(compactContract)}:null;
  const iv=canEvaluate?evidence.contracts.map(c=>c.iv).filter(v=>Number.isFinite(v)&&v>0):[];
  return {matched,ticker:matched?ticker:null,company:matched?company||null:null,inputs:params,quote:q,chain:evidence,put:compactRange(raw.put),call:compactRange(raw.call),canEvaluate,reason:canEvaluate&&!raw.put&&!raw.call&&!raw.reason.startsWith('Unsure')?'No listed contracts satisfy both the selected delta and technical criteria.':raw.reason,ivRange:iv.length?{low:Math.min(...iv),high:Math.max(...iv)}:null,technical:{status:quality.technical.status,metrics,historySource:matched?historySource:null,bars:matched?bars.length:0,first:matched?bars[0]?.date||null:null,last:matched?bars.at(-1)?.date||null:null,supportZones:histOK?ind.support||[]:[],resistanceZones:histOK?ind.resistance||[]:[]},quality,fetchedAt:matched?fetchedAt:null};
 };
})(globalThis.DPV9);

/* V9.0.16: deterministic checks of explicitly reported Grok claims against the
   exact send-time snapshot. No networking, credentials, or trading actions. */
(function(E){'use strict';
 const record=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
 const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
 const only=(o,keys)=>record(o)&&Object.keys(o).every(k=>keys.includes(k));
 const num=x=>typeof x==='number'&&Number.isFinite(x);
 const good=x=>x==='Good'||x==='Limited';
 const fresh=(stamp,now)=>{const a=now-Date.parse(stamp);return Number.isFinite(a)&&a>=-60000&&a<=1200000;};
 // Absolute rounding allowances, in the snapshot's units (not confidence scores).
 const tolerances=Object.freeze({price:.005,changePct:.00005,rsi:.05,atr:.005,macd:.0005,signal:.0005,vol:.0005,sma20:.005,sma50:.005,sma200:.005,ema20:.005,bbLower:.005,bbUpper:.005,historicalClose:.005,support:.005,resistance:.005,dte:0,minDelta:.0005,maxDelta:.0005});
 const labels={price:'Current price',changePct:'Price change (fraction)',rsi:'RSI',atr:'ATR',macd:'MACD',signal:'MACD signal',vol:'Historical volatility (fraction)',sma20:'SMA 20',sma50:'SMA 50',sma200:'SMA 200',ema20:'EMA 20',bbLower:'Lower Bollinger Band',bbUpper:'Upper Bollinger Band',historicalClose:'Historical close',support:'Support',resistance:'Resistance',dte:'DTE',minDelta:'Minimum absolute delta',maxDelta:'Maximum absolute delta'};
 const close=(a,b,t)=>num(a)&&num(b)&&Math.abs(a-b)<=t+Number.EPSILON*Math.max(1,Math.abs(a),Math.abs(b))*4;
 const fmt=n=>String(Number(n.toPrecision(10)));
 E.crossValidate=function(snapshot,answer,{complete=true,now=Date.now()}={}){
  const raw=String(answer||''),marker=/^```dp-validation[ \t]*\r?$/gm,starts=[...raw.matchAll(marker)];
  const prose=(starts.length?raw.slice(0,starts[0].index):raw).trim();
  const results=[];
  const add=(status,label,detail)=>results.push({status,label,detail});
  function finish(reason){
   const counts={match:0,conflict:0,unsupported:0};for(const r of results)counts[r.status]++;
   const lines=['**Local cross-check — '+(reason?'Unsure':counts.unsupported||counts.conflict?'Disagreement or insufficient evidence':results.length?'Reported claims checked':'Unsure')+'**'];
   if(reason)lines.push(reason);else if(!results.length)lines.push('No checkable numerical claims were supplied.');
   else for(const r of results)lines.push('- '+r.label+': '+r.detail);
   if(snapshot?.quality?.technical?.status==='Limited'||snapshot?.quality?.options?.status==='Limited')lines.push('Available data has coverage or quality limitations.');
   lines.push('Checks cover only the structured claims against the supplied snapshot, not all prose, external sources, model-derived Greeks or future outcomes. Agreement is not a forecast or trade validation.');
   if(prose)lines.push('**Grok analysis (not independently verified in full)**',prose);
   return {text:lines.join('\n\n'),results,counts,reason:reason||null,prose};
  }
  if(!complete)return finish('Response incomplete; no structured claims verified.');
  if(starts.length!==1)return finish('Missing or ambiguous structured claims; no numerical verification performed.');
  const block=raw.slice(starts[0].index).match(/^```dp-validation[ \t]*\r?\n([\s\S]*?)\r?\n```[ \t]*\s*$/);
  if(!block||block[1].length>24000)return finish('Malformed or oversized structured claims; no numerical verification performed.');
  let report;try{report=JSON.parse(block[1]);}catch{return finish('Invalid structured claims; no numerical verification performed.');}
  if(!only(report,['version','ticker','metrics','ranges'])||report.version!==1||!record(report.metrics)||!only(report.ranges,['put','call'])||!only(report.metrics,Object.keys(tolerances)))return finish('Unsupported claim format; no numerical verification performed.');
  if(!snapshot?.matched||!snapshot.ticker||report.ticker!==snapshot.ticker)return finish('No matching ticker evidence; no numerical verification performed.');
  const s=snapshot,p=s.inputs||{},q=s.quote,tech=s.technical||{},chain=s.chain;
  const quoteOK=q?.fresh===true&&fresh(q.asOf,now)&&num(q.price)&&q.price>0;
  const histOK=good(tech.status)&&good(s.quality?.technical?.status)&&tech.bars>0;
  const chainOK=s.canEvaluate===true&&quoteOK&&histOK&&good(s.quality?.options?.status)&&chain?.complete===true&&chain.ticker===s.ticker&&chain.dte===p.dte&&chain.feed===p.optionFeed&&fresh(chain.fetchedAt,now)&&Array.isArray(chain.contracts)&&Number.isInteger(chain.sessions)&&chain.sessions>=0&&Number.isInteger(p.dte)&&p.dte>=1&&p.dte<=90&&num(p.minDelta)&&num(p.maxDelta)&&p.minDelta>0&&p.minDelta<=p.maxDelta&&p.maxDelta<1;
  for(const [key,value] of Object.entries(report.metrics)){
   if(value===null)continue;
   let expected;if(key==='price'||key==='changePct')expected=quoteOK?q[key]:null;else if(key==='dte')expected=Number.isInteger(p.dte)&&p.dte>=1&&p.dte<=90?p.dte:null;else if(key==='minDelta'||key==='maxDelta')expected=num(p.minDelta)&&num(p.maxDelta)&&p.minDelta>0&&p.minDelta<=p.maxDelta&&p.maxDelta<1?p[key]:null;else expected=histOK?tech.metrics?.[key]:null;
   if(!num(value)||!num(expected)){add('unsupported',labels[key],'Unsure — unavailable, stale or invalid matching evidence.');continue;}
   if(close(value,expected,tolerances[key]))add('match',labels[key],'Agrees with local value '+fmt(expected)+' within rounding tolerance.');
   else add('conflict',labels[key],'Grok '+fmt(value)+' vs local '+fmt(expected)+'; disagreement, neither result assumed correct.');
  }
  for(const side of ['put','call']){
   if(!own(report.ranges,side)||report.ranges[side]===null)continue;
   const r=report.ranges[side],label=side==='put'?'Put range':'Call range';
   if(!chainOK||!only(r,['expiration','low','high','contracts'])||r.expiration!==chain.expiration||!num(r.low)||!num(r.high)||r.low<=0||r.high<r.low||!Array.isArray(r.contracts)||!r.contracts.length||r.contracts.length>240||r.contracts.some(x=>typeof x!=='string'||!x||x.length>100)||new Set(r.contracts).size!==r.contracts.length){add('unsupported',label,'Unsure — range or matching fresh chain evidence is unavailable or invalid.');continue;}
   const rows=r.contracts.map(symbol=>{const matches=chain.contracts.filter(c=>c.symbol===symbol);return matches.length===1?matches[0]:null;});
   const eligible=c=>c&&c.side===side&&num(c.strike)&&c.strike>0&&num(c.delta)&&(side==='put'?c.delta<0:c.delta>0)&&Math.abs(c.delta)>=p.minDelta&&Math.abs(c.delta)<=p.maxDelta&&fresh(c.quoteAsOf,now)&&num(c.bid)&&num(c.ask)&&c.bid>=0&&c.ask>0&&c.bid<=c.ask;
   if(!rows.every(eligible)||!close(r.low,Math.min(...rows.map(c=>c.strike)),.000001)||!close(r.high,Math.max(...rows.map(c=>c.strike)),.000001)){add('unsupported',label,'Unsure — reported contract IDs, side, delta, quotes or range endpoints do not match supplied listed contracts.');continue;}
   const local=s[side],localIds=new Set(local?.contracts||[]),overlap=r.contracts.filter(x=>localIds.has(x)).length;
   const detail=r.contracts.length+' listed contract(s) match expiration, side, delta and quote checks; '+overlap+' overlap with local qualifying contracts. Bounds do not imply every intervening strike exists.';
   if(!local||!num(local.low)||!num(local.high)){add('conflict',label,detail+' Local engine produced no qualifying range; unsure about suitability.');continue;}
   if(overlap===r.contracts.length&&overlap===localIds.size&&close(r.low,local.low,.000001)&&close(r.high,local.high,.000001))add('match',label,detail+' Agrees with the local range.');
   else add('conflict',label,detail+' Grok '+fmt(r.low)+'–'+fmt(r.high)+' vs local '+fmt(local.low)+'–'+fmt(local.high)+'; technical criteria differ, neither is automatically preferred.');
  }
  return finish(null);
 };
})(globalThis.DPV9);
