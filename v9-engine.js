/* DP Capital V9 deterministic analytics and encrypted local credential vault. */
(function(root){'use strict';
const mean=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:NaN;
const sma=(a,n)=>a.length>=n?mean(a.slice(-n)):NaN;
const emaSeries=(a,n)=>{if(a.length<n)return[];let v=mean(a.slice(0,n)),out=[v];for(const x of a.slice(n)){v+=(x-v)*2/(n+1);out.push(v)}return out};
const wilder=(a,n)=>{if(a.length<n)return NaN;let v=mean(a.slice(0,n));for(const x of a.slice(n))v=(v*(n-1)+x)/n;return v};
const sd=a=>{const m=mean(a);return Math.sqrt(mean(a.map(x=>(x-m)**2)));};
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
 return{price,atr,rsi,vol,sma20:mid,sma50:sma(c,50),sma200:sma(c,200),ema20:emaSeries(c,20).at(-1)??NaN,macd,signal,macdHist:macd-signal,bbLower:mid-2*dev,bbUpper:mid+2*dev,fib:q.ok?[.236,.382,.5,.618,.786].map(r=>hi-(hi-lo)*r):[],support,resistance,levels,quality:q,weeklyTrend,weeklyBars:wc.length,trend:q.ok&&Number.isFinite(sma(c,50))?(mid>sma(c,50)?'up':mid<sma(c,50)?'down':'flat'):'unknown'};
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
 const sessionFmt=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',weekday:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}),weekdayFmt=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'});
 function session(now){const parts=Object.fromEntries(sessionFmt.formatToParts(now).map(x=>[x.type,x.value]));const mins=Number(parts.hour)*60+Number(parts.minute);return !['Sat','Sun'].includes(parts.weekday)&&mins>=570&&mins<960}
 function previousWeekday(now){const p=Object.fromEntries(weekdayFmt.formatToParts(now).map(x=>[x.type,x.value])),d=new Date(Date.UTC(+p.year,+p.month-1,+p.day));do{d.setUTCDate(d.getUTCDate()-1)}while([0,6].includes(d.getUTCDay()));return d.toISOString().slice(0,10)}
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

/* V1.0.1: stock-driven estimates. Historical volatility is NOT implied volatility.
   European Black-Scholes delta, r=q=0, calendar-year approximation; no option prices. */
(function(E){'use strict';
 const finite=Number.isFinite;
 const cdf=x=>{const a=Math.abs(x),t=1/(1+.2316419*a),v=1-Math.exp(-a*a/2)/Math.sqrt(2*Math.PI)*t*(.319381530+t*(-.356563782+t*(1.781477937+t*(-1.821255978+t*1.330274429))));return x>=0?v:1-v};
 const inverse=p=>{let lo=-9,hi=9;for(let i=0;i<45;i++){const m=(lo+hi)/2;if(cdf(m)<p)lo=m;else hi=m;}return (lo+hi)/2};
 E.inverseNormal=inverse;
 E.modelDelta=(s,k,vol,dte,side)=>{if(![s,k,vol,dte].every(finite)||Math.min(s,k,vol,dte)<=0||!['put','call'].includes(side))return NaN;const t=dte/365,d1=(Math.log(s/k)+.5*vol*vol*t)/(vol*Math.sqrt(t));return cdf(d1)-(side==='put'?1:0)};
 E.stockRanges=function(ind,quote,inputs,now=Date.now(),technicalStatus='Limited'){
  const no=reason=>({put:null,call:null,quantitative:null,reason:'Unsure: '+reason});
  const p=quote?.price,age=now-Date.parse(quote?.asOf),{dte,minDelta,maxDelta}=inputs||{};
  if(!Number.isInteger(dte)||dte<1||dte>90||!finite(minDelta)||!finite(maxDelta)||!(minDelta>0&&minDelta<=maxDelta&&maxDelta<1))return no('Enter valid 1–90 calendar DTE and absolute delta bounds.');
  if(!ind?.quality?.ok||!['Good','Limited'].includes(technicalStatus)||!finite(ind.atr)||ind.atr<=0||!finite(ind.vol)||ind.vol<=0||!finite(ind.price)||ind.price<=0)return no('Insufficient validated stock history, ATR or historical volatility.');
  if(!finite(p)||p<=0||!finite(age)||age<0||age>120000)return no('A matching stock trade no older than two minutes is required.');
  if(Math.abs(p-ind.price)>3*ind.atr)return no('Stock price deviates by more than three ATR from completed history.');
  const vol=ind.vol,t=dte/365,sigma=vol*Math.sqrt(t),move=p*sigma;
  const lower=p*Math.exp(-.5*sigma*sigma-sigma),upper=p*Math.exp(-.5*sigma*sigma+sigma),buffer=ind.atr*Math.sqrt(Math.max(1,dte*5/7))*.25;
  if(![sigma,move,lower,upper,buffer].every(finite)||lower<=0||upper<=0)return no('Model produced invalid price boundaries.');
  const validZone=z=>finite(z.low)&&finite(z.high)&&z.low>0&&z.high>=z.low;
  const support=(ind.support||[]).filter(z=>validZone(z)&&z.high<p).sort((a,b)=>b.high-a.high)[0],resistance=(ind.resistance||[]).filter(z=>validZone(z)&&z.low>p).sort((a,b)=>a.low-b.low)[0];
  const strike=d=>p*Math.exp(.5*sigma*sigma-inverse(d)*sigma);
  const range=(side,zone)=>{if(!zone)return null;let low,high;if(side==='put'){low=strike(1-minDelta);high=Math.min(strike(1-maxDelta),zone.low,p-buffer);}else{low=Math.max(strike(maxDelta),zone.high,p+buffer);high=strike(minDelta);} // Round inward, never widening a model range.
   low=Math.ceil(low*100-1e-8)/100;high=Math.floor(high*100+1e-8)/100;if(!finite(low)||!finite(high)||low<=0||high<low)return null;
   const delta=[E.modelDelta(p,low,vol,dte,side),E.modelDelta(p,high,vol,dte,side)];if(delta.some(d=>!finite(d)||Math.abs(d)<minDelta-1e-7||Math.abs(d)>maxDelta+1e-7))return null;
   return{low,high,delta:[Math.min(...delta),Math.max(...delta)],distance:[(low-p)/p,(high-p)/p],estimated:true};};
  const put=range('put',support),call=range('call',resistance);
  return {put,call,quantitative:{expectedMove:move,lower,upper,volatility:vol,atrBuffer:buffer,model:'European Black-Scholes delta; historical 30-return annualized volatility; r=0; q=0; DTE/365; no implied volatility'},reason:put||call?'Stock-based estimates only. Not listed strikes or market Greeks; verify expiration, delta and premium with broker.'+(!put?' Put: no range meets model and support constraints.':'')+(!call?' Call: no range meets model and resistance constraints.':''):'Unsure: no modeled strikes satisfy both technical zones and requested delta bounds.'};
 };
 const legacySnapshot=E.analysisSnapshot,legacyCheck=E.crossValidate;
 E.stockSnapshot=function(args={},now=Date.now()){
  const {ticker='',bars=[],ind={},quote,historySource='',warnings=[],inputs={}}=args;
  const old=E.assessQuality({ticker,bars,ind,quote,historySource,warnings},now),age=now-Date.parse(quote?.asOf);
  const sourceOK=/^Alpaca (IEX|SIP)\b/i.test(historySource)||historySource.startsWith(ticker+' · Alpaca ')&&/^Alpaca (IEX|SIP)\b/i.test(historySource.slice(ticker.length+3)),quoteSourceOK=/^Alpaca (IEX|SIP)\b|^Finnhub stock (quote|trade)$/i.test(quote?.source||'');
  const recent=bars.slice(-31),weekdays=recent.length?(()=>{let n=0;for(let t=Date.parse(recent[0].date),end=Date.parse(recent.at(-1).date);t<=end&&n<1000;t+=86400000)if(![0,6].includes(new Date(t).getUTCDay()))n++;return n;})():0;
  const coverageOK=recent.length===31&&recent.every(b=>![0,6].includes(new Date(b.date+'T00:00:00Z').getUTCDay()))&&weekdays>0&&recent.length/weekdays>=.85;
  const raw=ticker&&sourceOK&&quoteSourceOK&&coverageOK?E.stockRanges(ind,quote,inputs,now,old.technical.status):{put:null,call:null,quantitative:null,reason:!coverageOK&&ticker?'Unsure: insufficient recent weekday history coverage.':'Unsure: matching Alpaca stock data required.'};
  const options={status:!ticker?'Unavailable':!raw.quantitative?'Poor':'Limited',reasons:[raw.reason,...(raw.quantitative?['Historical volatility is not implied volatility. Model delta is an estimate; no options quotes or Greeks used.']:[])]};
  const quality={technical:old.technical,options,status:!ticker?'Unavailable':old.technical.status==='Poor'||options.status==='Poor'?'Poor':'Limited'};
  const s=legacySnapshot({...args,chain:null,quality},now);delete s.chain;delete s.ivRange;delete s.inputs.optionFeed;
  if(s.quote)s.quote.fresh=finite(age)&&age>=0&&age<=120000;
  Object.assign(s,{model:'stock-v1',put:raw.put,call:raw.call,quantitative:raw.quantitative,canEvaluate:!!raw.quantitative,reason:raw.reason,quality});return s;
 };
 E.crossValidate=function(s,answer,opts={}){
  if(s?.model!=='stock-v1')return legacyCheck(s,answer,opts);
  const raw=String(answer||''),matches=[...raw.matchAll(/^```dp-validation[ \t]*\r?$/gm)],prose=(matches.length?raw.slice(0,matches[0].index):raw).trim();
  const block=matches.length===1?raw.slice(matches[0].index).match(/^```dp-validation[ \t]*\r?\n([\s\S]*?)\r?\n```[ \t]*\s*$/):null;
  let report;try{if(block&&block[1].length<=24000)report=JSON.parse(block[1])}catch{}
  const obj=x=>x&&typeof x==='object'&&!Array.isArray(x),valid=opts.complete!==false&&obj(report)&&report.version===2&&report.ticker===s.ticker&&s.matched&&obj(report.metrics)&&obj(report.ranges)&&Object.keys(report).every(k=>['version','ticker','metrics','ranges'].includes(k))&&Object.keys(report.ranges).every(k=>['put','call'].includes(k));
  const wrap=(results,reason)=>{const counts={match:0,conflict:0,unsupported:0};for(const r of results)counts[r.status]++;const lines=['**Local cross-check — '+(reason||!results.length?'Unsure':counts.conflict||counts.unsupported?'Disagreement or insufficient evidence':'Reported claims checked')+'**',...(reason?[reason]:results.map(r=>'- '+r.label+': '+r.detail)),'Checks compare explicit claims with the send-time stock snapshot and modeled ranges, not live options Greeks, contract availability or all prose. Agreement is not a forecast or trade validation.'];if(prose)lines.push('**Grok analysis (not independently verified in full)**',prose);return{text:lines.join('\n\n'),results,counts,reason,prose};};
  if(!valid)return wrap([],'Incomplete, missing, malformed or mismatched structured stock-model claims.');
  // Reuse existing tested technical claim comparison, but never pass it an options chain.
  const metricsReport={version:1,ticker:report.ticker,metrics:report.metrics,ranges:{}};
  const checked=legacyCheck({...s,chain:null,quote:s.quote?{...s.quote,fresh:s.quote.fresh&&((opts.now??Date.now())-Date.parse(s.quote.asOf)<=120000)}:null},'```dp-validation\n'+JSON.stringify(metricsReport)+'\n```',opts);
  if(checked.reason)return wrap([],checked.reason);const results=[...checked.results];
  for(const side of ['put','call']){const r=report.ranges[side];if(r==null)continue;const local=s[side],age=(opts.now??Date.now())-Date.parse(s.quote?.asOf),label=side==='put'?'Estimated put range':'Estimated call range';let status='unsupported',detail='Unsure — missing, stale or invalid matching stock-model evidence.';
   if(s.canEvaluate&&s.quote?.fresh&&age>=0&&age<=120000&&obj(r)&&Object.keys(r).every(k=>['low','high','estimated'].includes(k))&&r.estimated===true&&finite(r.low)&&finite(r.high)&&r.low>0&&r.high>=r.low&&s.quantitative){const ds=[r.low,r.high].map(k=>Math.abs(E.modelDelta(s.quote.price,k,s.quantitative.volatility,s.inputs.dte,side)));if(ds.every(d=>finite(d)&&d>=s.inputs.minDelta-1e-6&&d<=s.inputs.maxDelta+1e-6)){status=local&&Math.abs(local.low-r.low)<=.005&&Math.abs(local.high-r.high)<=.005?'match':'conflict';detail=status==='match'?'Matches local modeled bounds within rounding tolerance.':'Modeled delta bounds fit, but local technical criteria or range differ. Neither is automatically preferred.';}else{status='conflict';detail='Reported bounds do not satisfy local model delta constraints.';}}
   results.push({status,label,detail});}
  return wrap(results,results.length?null:'No checkable claims supplied.');
 };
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

/* V1.0.3: adaptive stock-only model. Existing v1 protocol stays available for rollback. */
(function(E){'use strict';
 const num=Number.isFinite, good=s=>s==='Good'||s==='Limited', mean=a=>a.reduce((s,x)=>s+x,0)/a.length;
 const sampleVar=a=>{const m=mean(a);return a.reduce((s,x)=>s+(x-m)**2,0)/(a.length-1)};
 const cache=new WeakMap(),deltaCache=new Map();
 function inv(p){if(!deltaCache.has(p)){if(deltaCache.size>=128)deltaCache.delete(deltaCache.keys().next().value);deltaCache.set(p,E.inverseNormal(p));}return deltaCache.get(p);}
 function evidence(ind,bars,now){
  if(cache.has(ind))return cache.get(ind);
  const ret=bars.slice(1).map((b,i)=>Math.log(b.close/bars[i].close)),r30=ret.slice(-30),r60=ret.slice(-60);
  let vol=ind.vol,volInfo='30-return sample historical volatility',ratio=null;
  if(r60.length===60&&r60.every(num)&&r30.length===30){const v30=sampleVar(r30),v60=sampleVar(r60);if(v30>0&&v60>0){let ew=sampleVar(r60.slice(0,20));for(const r of r60.slice(20))ew=.94*ew+.06*r*r;const mix=.5*v30+.25*v60+.25*ew;ratio=Math.sqrt(Math.max(v30,v60,ew)/Math.min(v30,v60,ew));if(num(mix)&&mix>0){vol=Math.sqrt(252*mix);volInfo='50% 30-return sample variance, 25% 60-return sample variance, 25% EWMA variance (lambda .94; 20-return seed); annualized sqrt(252)';}}}
  const zones=[],pts=[],n=bars.length,tol=Math.max(ind.atr*.35,ind.price*.002);
  // Completed daily pivots at two scales; include recent, not-yet-confirmed extremes separately.
  for(const radius of [2,5])for(let i=radius;i<n-radius;i++){const b=bars[i],near=bars.slice(i-radius,i+radius+1);if(near.every(x=>b.high>=x.high)&&near.some(x=>b.high>x.high))pts.push({p:b.high,i,scale:radius,role:"high"});if(near.every(x=>b.low<=x.low)&&near.some(x=>b.low<x.low))pts.push({p:b.low,i,scale:radius,role:"low"});}
  const weeks=new Map(),weekKey=date=>{const d=new Date(date+'T00:00:00Z');d.setUTCDate(d.getUTCDate()-((d.getUTCDay()+6)%7));return d.toISOString().slice(0,10);};
  const currentWeek=weekKey(new Date(now).toISOString().slice(0,10));for(let i=0;i<n;i++){const b=bars[i],key=weekKey(b.date);if(key>=currentWeek)continue;let w=weeks.get(key);if(!w){w={high:b.high,low:b.low,hi:i,li:i};weeks.set(key,w);}if(b.high>w.high){w.high=b.high;w.hi=i;}if(b.low<w.low){w.low=b.low;w.li=i;}}
  const weekly=[...weeks.values()];for(let i=1;i<weekly.length-1;i++){const w=weekly[i],near=weekly.slice(i-1,i+2);if(near.every(x=>w.high>=x.high)&&near.some(x=>w.high>x.high))pts.push({p:w.high,i:w.hi,scale:7,role:"high"});if(near.every(x=>w.low<=x.low)&&near.some(x=>w.low<x.low))pts.push({p:w.low,i:w.li,scale:7,role:"low"});}
  const groups=[];for(const pt of pts.sort((a,b)=>a.p-b.p)){const g=groups.at(-1);if(g&&pt.p-g[0].p<=tol)g.push(pt);else groups.push([pt]);}
  for(const g of groups){
   const unique=[...new Set(g.map(x=>x.p))],low=Math.min(...unique),high=Math.max(...unique);
   // After a material close through a zone, require fresh role-specific touches to reconfirm it.
   // A broken level can still be a tentative reference, but cannot silently become a hard constraint.
   for(const role of ['low','high']){let broken=-1;for(let i=0;i<n;i++)if(role==='low'?bars[i].close<low-tol:bars[i].close>high+tol)broken=i;
    const rolePoints=g.filter(x=>x.role===role&&x.i>broken),distinct=[...new Set(rolePoints.map(x=>x.i))].sort((a,b)=>a-b),separated=[];for(const i of distinct)if(!separated.length||i-separated.at(-1)>=3)separated.push(i);
    if(!rolePoints.length)continue;const values=[...new Set(rolePoints.map(x=>x.p))];zones.push({low:Math.min(...values),high:Math.max(...values),value:mean(values),count:separated.length,last:distinct.at(-1),kind:separated.length>=2?'confirmed':'tentative',role,source:rolePoints.some(x=>x.scale===7)?'daily/weekly pivots':'daily pivots',evidencePoints:rolePoints.map(x=>({index:x.i,price:x.p,field:role})),touchIndices:separated,brokenIndex:broken});
   }
  }
  for(const window of [5,10,20,30,60,90,200]){if(n<window)continue;const recent=bars.slice(-window);for(const side of ['low','high']){let i=0;for(let j=1;j<recent.length;j++)if(side==='low'?recent[j].low<=recent[i].low:recent[j].high>=recent[i].high)i=j;const value=recent[i][side];zones.push({low:value,high:value,value,count:1,last:n-window+i,kind:'tentative',role:side,source:window+'-session '+side,evidencePoints:[{index:n-window+i,price:value,field:side}],touchIndices:[n-window+i]});}}
  // Recent one-session swings add provisional evidence only. A later material close through
  // the level invalidates it; these points never enter the confirmed pivot clusters.
  for(let i=Math.max(1,n-20);i<n-1;i++)for(const role of ['low','high']){
   const value=bars[i][role],a=bars[i-1][role],b=bars[i+1][role],isLow=role==='low';
   if(!(isLow?value<=a&&value<=b&&(value<a||value<b):value>=a&&value>=b&&(value>a||value>b)))continue;
   if(bars.slice(i+1).some(x=>isLow?x.close<value-tol:x.close>value+tol))continue;
   zones.push({low:value,high:value,value,count:1,last:i,kind:'tentative',role,source:'Recent daily swing '+role,evidencePoints:[{index:i,price:value,field:role}],touchIndices:[i]});
  }
  // Moving averages are dynamic references, not proven support/resistance.
  for(const [label,value] of [['SMA 20',ind.sma20],['SMA 50',ind.sma50],['SMA 200',ind.sma200],['EMA 20',ind.ema20]])if(num(value)&&value>0)zones.push({low:value,high:value,value,count:0,last:n-1,kind:'tentative',source:label});
  const out={vol,volInfo,ratio,zones};cache.set(ind,out);return out;
 }
 // V1.0.8: distinguish actionable-horizon evidence from historical context.
 // Scores are explicit heuristics, not probabilities or guarantees. Confirmation rules unchanged.
 E.selectTechnicalLevel=function(zones,{side,spot,reach,dte,n}){
  const put=side==='put',distance=z=>put?spot-z.high:z.low-spot;
  const age=z=>Math.max(0,n-1-z.last),horizon=Math.max(10,Math.min(60,dte*2)),maxTentativeAge=Math.max(20,Math.min(90,dte*3));
  const score=z=>1.25*Math.min(z.count,4)+4*Math.exp(-age(z)/horizon)-5*distance(z)/reach;
  const candidates=zones.filter(z=>num(z.low)&&num(z.high)&&num(z.value)&&z.low>0&&z.low<=z.value&&z.value<=z.high&&distance(z)>0&&(!z.role||z.role===(put?'low':'high')));
  const confirmed=candidates.filter(z=>z.kind==='confirmed'&&z.count>=2),nearby=confirmed.filter(z=>distance(z)<=reach).sort((a,b)=>score(b)-score(a)||distance(a)-distance(b));
  const zone=nearby[0]||null;
  const tentative=candidates.filter(z=>z.kind==='tentative'&&distance(z)<=reach&&age(z)<=maxTentativeAge).sort((a,b)=>(score(b)-(b.count===0?1:0))-(score(a)-(a.count===0?1:0))||distance(a)-distance(b));
  const historical=confirmed.filter(z=>distance(z)>reach).sort((a,b)=>score(b)-score(a)||distance(a)-distance(b))[0]||null;
  const describe=(z,relevant)=>z?{...z,relevant,distance:distance(z),score:score(z)}:null;
  return {zone,reference:describe(zone||tentative[0]||null,!!zone),historical:describe(historical,false)};
 };
 E.levelEvidence=function(z,bars=[],historical=false){
  if(!z)return null;
  const date=i=>Number.isInteger(i)&&i>=0&&i<bars.length?bars[i].date:null;
  const points=Array.isArray(z.evidencePoints)?z.evidencePoints:[], seen=new Set(), observed=[];
  for(const p of points){const b=bars[p.index],key=p.index+'|'+p.field;if(seen.has(key))continue;seen.add(key);if(b&&['low','high'].includes(p.field)&&num(p.price)&&num(b[p.field])&&Math.abs(b[p.field]-p.price)<1e-8)observed.push({date:b.date,price:p.price,field:p.field});}
  const expected=seen.size, verified=expected>0&&observed.length===expected;
  const dynamic=/^(SMA|EMA) /.test(z.source||'');
  const touches=(z.touchIndices||[]).map(date).filter(Boolean);
  return {source:z.source||'Unknown',lastDate:date(z.last),touchCount:z.count??null,touchDates:touches,observations:observed.sort((a,b)=>a.date.localeCompare(b.date)),match:dynamic?'dynamic':verified?'matched':'unverified',brokenDate:date(z.brokenIndex),reason:historical?'Outside selected DTE relevance threshold; historical reference only.':z.relevant?'Highest-ranked eligible confirmed zone: recency, touches and distance. Eligible for technical constraints.':dynamic?'Nearby moving-average reference; not confirmed support or resistance.':'Highest-ranked eligible nearby provisional reference; not a hard constraint.'};
 };
 E.adaptiveRanges=function(ind,quote,p,now=Date.now(),status='Limited',bars=[],prechecked=null){
  const fail=reason=>({put:null,call:null,quantitative:null,reason:'Unsure: '+reason,sideReasons:{put:reason,call:reason},support:null,resistance:null});
  // Reuse the original input, freshness, history and outlier gates before modeling.
  const gate=prechecked||E.stockRanges(ind,quote,p,now,status);if(!gate.quantitative)return fail(gate.reason.replace(/^Unsure: /,''));
  const {vol,volInfo,ratio,zones}=evidence(ind,bars,now),spot=quote.price,{dte,minDelta,maxDelta}=p,t=dte/365,sig=vol*Math.sqrt(t),buffer=gate.quantitative.atrBuffer;
  const lower=spot*Math.exp(-.5*sig*sig-sig),upper=spot*Math.exp(-.5*sig*sig+sig);if(![sig,lower,upper,buffer].every(num)||sig<=0||lower<=0||upper<=0)return fail('Invalid volatility model boundaries.');
  // Limit hard constraints to confirmed zones within a DTE-scaled reach; report other levels explicitly.
  const reach=Math.max(spot*sig*1.5,ind.atr*1.5),n=bars.length;
  function select(side){return E.selectTechnicalLevel(zones,{side,spot,reach,dte,n});}
  const selectedPut=select('put'),selectedCall=select('call'),support=selectedPut.zone,resistance=selectedCall.zone;
  // Invert the same delta function used to validate the rounded bounds.
  const strike=(delta,side)=>spot*Math.exp(.5*sig*sig-inv(side==='put'?1-delta:delta)*sig);
  const sideReasons={},unconstrained={};
  for(const side of ['put','call']){const put=side==='put',low=Math.ceil(strike(put?minDelta:maxDelta,side)*100-1e-8)/100,high=Math.floor(strike(put?maxDelta:minDelta,side)*100+1e-8)/100;if(low>0&&high>=low&&[low,high].every(k=>{const d=Math.abs(E.modelDelta(spot,k,vol,dte,side));return num(d)&&d>=minDelta-1e-7&&d<=maxDelta+1e-7;}))unconstrained[side]={low,high,estimated:true};}
  function range(side,zone){const put=side==='put',baseLow=strike(put?minDelta:maxDelta,side),baseHigh=strike(put?maxDelta:minDelta,side);let low=put?baseLow:Math.max(baseLow,spot+buffer),high=put?Math.min(baseHigh,spot-buffer):baseHigh;
   if(zone){if(put)high=Math.min(high,zone.low);else low=Math.max(low,zone.high);}
   const limits=[];const eps=1e-8;const binding=put?high:low,atrBoundary=put?spot-buffer:spot+buffer,zoneBoundary=put?zone?.low:zone?.high;const constrained=low>baseLow+eps||high<baseHigh-eps;if(constrained){if(Math.abs(binding-atrBoundary)<=eps)limits.push('ATR buffer');if(num(zoneBoundary)&&Math.abs(binding-zoneBoundary)<=eps)limits.push(put?'support':'resistance');}low=Math.ceil(low*100-1e-8)/100;high=Math.floor(high*100+1e-8)/100;
   if(![low,high].every(num)||low<=0||high<low){sideReasons[side]=(limits.length?limits.join(' + '):'Strike cent rounding')+' conflicts with requested delta.';return null;}
   const delta=[E.modelDelta(spot,low,vol,dte,side),E.modelDelta(spot,high,vol,dte,side)];if(delta.some(d=>!num(d)||Math.abs(d)<minDelta-1e-7||Math.abs(d)>maxDelta+1e-7)){sideReasons[side]='No valid rounded modeled delta range.';return null;}
   sideReasons[side]=(limits.length?'Limited by '+limits.join(' + ')+'. ':zone?'Technical zone and model aligned. ':'')+(!zone?'Model only · no nearby confirmed '+(put?'support':'resistance')+'. ':'')+'Strike endpoints rounded inward to cents.';
   return{low,high,delta:[Math.min(...delta),Math.max(...delta)],distance:[(low-spot)/spot,(high-spot)/spot],estimated:true,confirmation:zone?'technical':'model-only',constrained,limits,zone:zone?.value??null};
  }
  const put=range('put',support),call=range('call',resistance),reason=(put||call?'Stock-based estimates only. Not listed strikes or market Greeks; verify expiration, delta and premium with broker.':'Unsure: no modeled strikes satisfy requested delta and applicable constraints.')+(!put?' Put: '+sideReasons.put:'')+(!call?' Call: '+sideReasons.call:'');
  const publicLevel=z=>{if(!z)return null;const {evidencePoints,touchIndices,brokenIndex,...rest}=z;return rest;};const levelEvidence={support:E.levelEvidence(selectedPut.reference,bars),resistance:E.levelEvidence(selectedCall.reference,bars),historicalSupport:E.levelEvidence(selectedPut.historical,bars,true),historicalResistance:E.levelEvidence(selectedCall.historical,bars,true)};return{put,call,support:publicLevel(support),resistance:publicLevel(resistance),levelReferences:{support:publicLevel(selectedPut.reference),resistance:publicLevel(selectedCall.reference)},historicalReferences:{support:publicLevel(selectedPut.historical),resistance:publicLevel(selectedCall.historical)},levelEvidence,unconstrained,sideReasons,reason,quantitative:{expectedMove:spot*sig,lower,upper,volatility:vol,atrBuffer:buffer,volatilityMethod:volInfo,volatilityRatio:ratio,model:'European Black-Scholes delta; r=q=0; DTE/365; historical volatility, not IV'}};
 };
 E.adaptiveSnapshot=function(args={},now=Date.now()){
  const {ind={},bars=[],quote,inputs={}}=args;
  const validInput=Number.isInteger(inputs.dte)&&inputs.dte>=1&&inputs.dte<=90&&num(inputs.minDelta)&&num(inputs.maxDelta)&&inputs.minDelta>0&&inputs.minDelta<=inputs.maxDelta&&inputs.maxDelta<1;
  const evaluatedInputs=validInput?inputs:{dte:8,minDelta:.2,maxDelta:.3};
  const base=E.stockSnapshot({...args,inputs:evaluatedInputs},now);
  const historyFeed=String(args.historySource||'').match(/Alpaca (IEX|SIP)\b/i)?.[1]?.toUpperCase(),quoteFeed=String(quote?.source||'').match(/Alpaca (IEX|SIP)\b/i)?.[1]?.toUpperCase();
  const hybrid=!!historyFeed&&/^Finnhub stock (quote|trade)$/.test(quote?.source||'');
  // Compare yesterday's close (not unrelated live trades) to check basis and identity. A mismatch is never silently blended.
  const baselineOK=hybrid&&ind.quality?.ageDays<=4&&num(quote?.previousClose)&&quote.previousClose>0&&num(ind.price)&&Math.abs(quote.previousClose-ind.price)<=Math.max(.02,ind.price*.015);
  const matchingFeed=!!historyFeed&&(historyFeed===quoteFeed||baselineOK);
  // Input errors are not bad market data; assess data independently, then withhold invalid model results.
  const dataRaw=base.quantitative&&matchingFeed?E.adaptiveRanges(ind,quote,evaluatedInputs,now,base.quality.technical.status,bars,base):{put:null,call:null,quantitative:null,reason:base.quantitative&&!matchingFeed?'Unsure: Finnhub prior close and completed history are missing or materially inconsistent; verify feed, session and corporate actions.':base.reason,support:null,resistance:null,sideReasons:{}};
  const raw=validInput?dataRaw:{...dataRaw,put:null,call:null,quantitative:null,reason:'Unsure: enter valid 1–90 calendar DTE and absolute delta bounds.',sideReasons:{}};
  const tech=base.quality.technical;if(hybrid&&!baselineOK){tech.status='Poor';tech.reasons=[...tech.reasons,'Cross-provider price basis not established.'];}const coverage=historyFeed==='IEX'?'IEX single exchange; not consolidated.':'Feed coverage is provider-dependent.';
  const limitations=tech.reasons.filter(x=>!/passed basic integrity|within 20 minutes|IEX is a single-exchange|technical zones are not established/i.test(x));
  const quality=!base.matched?'Unavailable':!dataRaw.quantitative?'Poor':tech.status==='Poor'||tech.status==='Unavailable'?'Poor':limitations.length||dataRaw.quantitative.volatilityRatio>2||now-Date.parse(quote?.asOf)>60000?'Limited':'Good';
  base.inputs={dte:num(inputs.dte)?inputs.dte:null,minDelta:num(inputs.minDelta)?inputs.minDelta:null,maxDelta:num(inputs.maxDelta)?inputs.maxDelta:null};
  base.quality={status:quality,technical:{...tech},options:{status:!validInput&&quality!=='Poor'&&quality!=='Unavailable'?'Unavailable':quality,reasons:[raw.reason,coverage,...(hybrid?['Finnhub spot and Alpaca completed history; previous close consistency '+(baselineOK?'passed':'not established')+'. Cross-provider model, not consolidated quotes.']:[]),'Data quality measures stock evidence, not forecast or trade quality. Historical volatility is not implied volatility.',...(dataRaw.quantitative&&now-Date.parse(quote?.asOf)>60000?['Underlying quote is over one minute old; model requires a quote no older than two minutes.']:[]),...(dataRaw.quantitative?.volatilityRatio>2?['Short/long/EWMA volatility regimes differ materially.']:[])]}};
  if(base.matched&&base.technical?.metrics&&!dataRaw.quantitative){base.technical.metrics.support=null;base.technical.metrics.resistance=null;base.technical.supportZones=[];base.technical.resistanceZones=[];}
  if(base.matched&&base.technical?.metrics&&dataRaw.quantitative){base.technical.metrics.support=dataRaw.support?.value??null;base.technical.metrics.resistance=dataRaw.resistance?.value??null;base.technical.supportZones=dataRaw.support?[dataRaw.support]:[];base.technical.resistanceZones=dataRaw.resistance?[dataRaw.resistance]:[];base.technical.levelReferences=dataRaw.levelReferences||{};base.technical.historicalReferences=dataRaw.historicalReferences||{};base.technical.levelEvidence=dataRaw.levelEvidence||{};}
  Object.assign(base,{model:'stock-v2',put:raw.put,call:raw.call,quantitative:raw.quantitative,unconstrained:validInput?raw.unconstrained:null,sideReasons:raw.sideReasons,reason:raw.reason,canEvaluate:!!raw.quantitative,snapshotAt:new Date(now).toISOString()});
  return base;
 };
 E.rangeMarkers=function(r,side){if(!r||![r.low,r.high].every(num)||r.low<=0||r.high<r.low)return null;return{conservative:side==='put'?r.low:r.high,middle:(r.low+r.high)/2,aggressive:side==='put'?r.high:r.low};};
 E.checkAdaptive=function(s,answer,{complete=true,intent='custom',expectedVersion=null}={}){
  const raw=String(answer||'').trim(),marker=[...raw.matchAll(/^```dp-validation[ \t]*\r?$/gm)];let report=null,prose=raw;
  try{if(marker.length===1){prose=raw.slice(0,marker[0].index).trim();const b=raw.slice(marker[0].index).match(/^```dp-validation[ \t]*\r?\n([\s\S]*?)\r?\n```[ \t]*$/);if(b&&b[1].length<=24000)report=JSON.parse(b[1]);}else if(!marker.length&&raw.length<=24000){report=JSON.parse(raw);prose='';}}catch{}
  const obj=x=>x&&typeof x==='object'&&!Array.isArray(x),only=(x,keys)=>obj(x)&&Object.keys(x).every(k=>keys.includes(k));
  const fail=(reason,status='Unsure')=>({status,reason,results:[],report:null,prose:prose.slice(0,12000),text:status+' — '+reason+(prose?'\n\n'+prose:'')});
  if(!complete)return fail('Response incomplete.');if(!s?.matched)return fail('No matched stock snapshot.','Not cross-checked');
  if(!report)return fail('Missing or malformed structured response.');
  if(expectedVersion!==null&&report.version!==expectedVersion)return fail('Unexpected response protocol version. Verify matching backend and website releases.');
  if(!only(report,['version','ticker','context','metrics','ranges','summary'])||![3,4].includes(report.version)||!obj(report.metrics)||!only(report.ranges,['put','call'])||!only(report.context,['dte','expiration','minDelta','maxDelta','asOf'])||typeof report.summary!=='string'||report.summary.length>2000)return fail('Unsupported structured response format.');
  const p=s.inputs,c=report.context;if(report.ticker!==s.ticker||c.dte!==p.dte||c.minDelta!==p.minDelta||c.maxDelta!==p.maxDelta||c.expiration!==p.expiration||c.asOf!==(s.quote?.asOf??null))return fail('Ticker, DTE, delta, expiration or price timestamp mismatched.');
  const now=Date.parse(s.snapshotAt),age=now-Date.parse(s.quote?.asOf),quoteOK=s.quote?.fresh===true&&num(age)&&age>=0&&age<=120000,metrics=s.technical?.metrics||{},results=[];
  const tol={price:.005,changePct:.00005,rsi:.05,atr:.005,macd:.0005,signal:.0005,vol:.0005,historicalVol:.0005,modelVol:.0005,sma20:.005,sma50:.005,sma200:.005,ema20:.005,bbLower:.005,bbUpper:.005,historicalClose:.005,support:.005,resistance:.005,expectedMove:.005,lower:.005,upper:.005,trend:0,dte:0,minDelta:.0005,maxDelta:.0005};
  const unknown=Object.keys(report.metrics).filter(k=>!Object.prototype.hasOwnProperty.call(tol,k));for(const k of unknown)results.push({key:k,status:'unsupported',local:null,grok:null});
  const safeMetrics={};for(const [key,v] of Object.entries(report.metrics)){if(v===null||!Object.prototype.hasOwnProperty.call(tol,key))continue;const expected=['dte','minDelta','maxDelta'].includes(key)?p[key]:['price','changePct'].includes(key)?(quoteOK?s.quote[key]:null):['expectedMove','lower','upper'].includes(key)?s.quantitative?.[key]:key==='modelVol'?s.quantitative?.volatility:key==='historicalVol'?metrics.vol:good(s.quality.technical.status)?metrics[key]:null;const supported=key==='trend'?['up','down','flat','unknown'].includes(v)&&typeof expected==='string':num(v)&&num(expected)&&(!['vol','historicalVol','modelVol'].includes(key)||(v>0&&v<=10));if(supported)safeMetrics[key]=v;results.push({key,status:!supported?'unsupported':key==='trend'?v===expected?'match':'conflict':Math.abs(v-expected)<=tol[key]+1e-9?'match':'conflict',local:expected,grok:v});}
  const safeRanges={};for(const side of ['put','call']){const r=report.ranges[side];if(r==null)continue;const valid=only(r,['low','high','estimated'])&&r.estimated===true&&num(r.low)&&num(r.high)&&r.low>0&&r.high>=r.low;if(!valid){results.push({key:side,status:'unsupported',local:s[side],grok:null});continue;}let status='unsupported';const local=s[side];if(quoteOK&&s.canEvaluate&&s.quantitative){const modelVol=report.version===4?report.metrics.modelVol:s.quantitative.volatility;const declaredValid=num(modelVol)&&modelVol>0&&modelVol<=10;const delta=[r.low,r.high].map(k=>Math.abs(E.modelDelta(s.quote.price,k,declaredValid?modelVol:NaN,p.dte,side)));const inside=delta.every(d=>num(d)&&d>=p.minDelta-1e-7&&d<=p.maxDelta+1e-7);const constraints=side==='put'?r.high<=s.quote.price-s.quantitative.atrBuffer+1e-8&&(!s.technical.supportZones?.length||r.high<=s.technical.supportZones[0].low+1e-8):r.low>=s.quote.price+s.quantitative.atrBuffer-1e-8&&(!s.technical.resistanceZones?.length||r.low>=s.technical.resistanceZones[0].high-1e-8);status=!declaredValid?'unsupported':inside&&constraints&&local&&Math.abs(local.low-r.low)<=.005000001&&Math.abs(local.high-r.high)<=.005000001?'match':'conflict';if(declaredValid&&inside&&constraints)safeRanges[side]=r;if(report.version===4){results.push({key:side+'Constraints',status:constraints?'match':'conflict',local:'Required local ATR and confirmed-zone bounds',grok:constraints?'Satisfied':'Not satisfied'});results.push({key:side+'ModelDelta',status:!declaredValid?'unsupported':inside?'match':'conflict',local:[p.minDelta,p.maxDelta].map(x=>x.toFixed(3)).join('–'),grok:declaredValid?delta.map(x=>x.toFixed(4)).join(' / '):null});}}results.push({key:side,status,local,grok:r});}
  const required=intent==='put'||intent==='call'?(report.version===4?[intent,'historicalVol','modelVol']:[intent]):intent==='chart'?['trend','rsi','atr']:intent==='levels'?['support','resistance']:[];
  const missing=required.some(k=>!results.some(r=>r.key===k));const status=results.some(r=>r.status==='conflict')?'Disagreement':missing||!results.some(r=>!['dte','minDelta','maxDelta'].includes(r.key))||results.some(r=>r.status==='unsupported')?'Unsure':'Agreement';
  const reason=status==='Agreement'?'Reported claims match the send-time stock model within rounding tolerance.':status==='Disagreement'?'One or more reported claims differ from the local snapshot/model.':'Required claims missing or insufficient matching evidence.'+(unknown.length?' Unrecognized claims excluded: '+unknown.join(', ').slice(0,200)+'.':'');
  const clean={...report,metrics:safeMetrics,ranges:safeRanges};const rangeStatus=Object.fromEntries(['put','call'].map(side=>[side,results.find(r=>r.key===side)?.status||'unsupported']));return{status,rangeStatus,reason,report:clean,results,prose:prose.slice(0,12000),text:status+' — '+reason+'\n\n'+report.summary+(prose?'\n\n'+prose:'')};
 };
})(globalThis.DPV9);

/* V1.0.4: actual listed strike metadata is availability evidence only. */
(function(E){'use strict';
 E.matchListed=function(s,listing){const none={status:'unverified',put:[],call:[]};if(!s?.matched||!listing?.complete||listing.ticker!==s.ticker||listing.expiration!==s.inputs?.expiration||listing.dte!==s.inputs?.dte||!Array.isArray(listing.strikes?.put)||!Array.isArray(listing.strikes?.call))return none;const out={status:listing.strikes.put.length||listing.strikes.call.length?'verified':'no-expiration',put:[],call:[]};for(const side of ['put','call']){const r=s[side];if(!r||!s.quote?.fresh||!s.canEvaluate)continue;out[side]=[...new Set(listing.strikes[side].filter(k=>Number.isFinite(k)&&k>=r.low&&k<=r.high))].sort((a,b)=>a-b);}return out;};
})(globalThis.DPV9);

/* V1.0.6: bounded quote scheduling and connection health, separate from trade freshness. */
(function(E){'use strict';
 E.quotePlan=function(symbols,quotes,lastPoll,now,day,regular,remaining,force=false){
  const missing=s=>!quotes[s]||!Number.isFinite(quotes[s].price),baseline=s=>quotes[s]?.baselineDay===day&&Number.isFinite(quotes[s]?.prevClose),age=s=>now-(quotes[s]?.updatedAt||0),wait=s=>now-(lastPoll.get(s)||0);
  const due=s=>wait(s)>=(missing(s)?15000:!baseline(s)?30000:force?10000:age(s)<60000?120000:regular?30000:180000);
  const priority=s=>missing(s)?0:!baseline(s)?1:age(s)>=60000?2:3;
  return [...new Set(symbols)].filter(due).sort((a,b)=>priority(a)-priority(b)||(lastPoll.get(a)||0)-(lastPoll.get(b)||0)).slice(0,Math.max(0,Math.min(12,remaining)));
 };
 E.watchHealth=function({open,watched,quotes,now,regular,lastRest,retrying}){const fresh=watched.filter(t=>Number.isFinite(quotes[t]?.updatedAt)&&now-quotes[t].updatedAt>=-1000&&now-quotes[t].updatedAt<60000).length;const recent=watched.filter(t=>Number.isFinite(quotes[t]?.updatedAt)&&now-quotes[t].updatedAt>=-1000&&now-quotes[t].updatedAt<120000).length;const restOK=lastRest>0&&now-lastRest<120000;
  const hasQuotes=watched.some(t=>Number.isFinite(quotes[t]?.price));const severe=watched.length>0&&(!hasQuotes||(regular&&recent<Math.ceil(watched.length/2)));
  return {fresh,recent,severe,mode:open?(severe?'partial':'stream'):retrying?'reconnecting':restOK?'partial':'disconnected',label:open?(severe?'Delayed':'Live'):retrying?'Reconnecting':restOK?'Delayed':'Offline'};
 };
 // Strict allowlist: no local estimates, local indicators, technical zones or prior chat history sent for quick prompts.
 E.independentContext=function(s){return {ticker:s.ticker,company:s.company,inputs:s.inputs,quote:s.quote,history:{source:s.technical?.historySource,bars:s.technical?.bars,first:s.technical?.first,last:s.technical?.last},matched:s.matched,validatedHistory:['Good','Limited'].includes(s.quality?.technical?.status),modelInputsUsable:s.canEvaluate===true,snapshotAt:s.snapshotAt};};
})(globalThis.DPV9);

/* V1.0.9: bounded review evidence and deterministic sensitivity calculation.
   A review verdict is qualitative, not independent numerical agreement. */
(function(E){'use strict';
 const n=Number.isFinite, obj=x=>!!x&&typeof x==='object'&&!Array.isArray(x), exact=(x,keys)=>obj(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.prototype.hasOwnProperty.call(x,k));
 E.optionPreferences=function(x){return obj(x)&&Number.isInteger(x.dte)&&x.dte>=1&&x.dte<=90&&n(x.minDelta)&&n(x.maxDelta)&&x.minDelta>=.01&&x.maxDelta<=.99&&x.minDelta<=x.maxDelta?{dte:x.dte,minDelta:x.minDelta,maxDelta:x.maxDelta}:null;};
 E.reviewContext=function(s,bars=[],intent='put'){
  const t=s.technical||{},m=t.metrics||{},q=s.quantitative||{};
  const metricKeys=intent==='chart'?['trend','rsi','atr','macd','signal','sma20','sma50','sma200','vol']:['trend','rsi','atr','vol','support','resistance'];
  const level=z=>z?{value:z.value,kind:z.kind,low:z.low,high:z.high,count:z.count,source:z.source,relevant:z.relevant}:null;
  const refs=Object.fromEntries(['support','resistance'].map(k=>[k,level(t.levelReferences?.[k])]));
  const compactRange=r=>r?{low:r.low,high:r.high,delta:r.delta,confirmation:r.confirmation,constrained:r.constrained}:null;
  return {ticker:s.ticker,company:s.company,context:{dte:s.inputs.dte,expiration:s.inputs.expiration,minDelta:s.inputs.minDelta,maxDelta:s.inputs.maxDelta,asOf:s.quote?.asOf??null},quote:{price:s.quote?.price,source:s.quote?.source,previousClose:s.quote?.previousClose,asOf:s.quote?.asOf},snapshotAt:s.snapshotAt,history:{source:t.historySource,bars:t.bars,first:t.first,last:t.last,recentHLC:bars.slice(-12).map(b=>[b.date,b.high,b.low,b.close])},quality:{status:s.quality?.status,technical:s.quality?.technical?.status,options:s.quality?.options?.status,reasons:(s.quality?.options?.reasons||[]).slice(0,8)},metrics:Object.fromEntries(metricKeys.map(k=>[k,m[k]??null])),technicalReferences:refs,confirmedZones:{support:level(t.supportZones?.[0]),resistance:level(t.resistanceZones?.[0])},model:{historicalVol:m.vol??null,modelVol:q.volatility??null,volatilityMethod:q.volatilityMethod??null,volatilityRatio:q.volatilityRatio??null,atrBuffer:q.atrBuffer??null,expectedMove:q.expectedMove??null,assumptions:'European delta; r=q=0; calendar DTE/365; historical volatility, not IV'},ranges:{put:compactRange(s.put),call:compactRange(s.call)},sideReasons:s.sideReasons,canEvaluate:s.canEvaluate===true};
 };
 E.reviewScenario=function(s,vol,side){
  const p=s?.inputs||{},spot=s?.quote?.price,buf=s?.quantitative?.atrBuffer,age=Date.parse(s?.snapshotAt)-Date.parse(s?.quote?.asOf);
  if(!s?.matched||!s.canEvaluate||s.quote?.fresh!==true||!n(age)||age<0||age>120000||!E.optionPreferences(p)||!n(spot)||spot<=0||!n(buf)||buf<0||!n(vol)||vol<=0||vol>10||!['put','call'].includes(side))return null;
  const put=side==='put',sig=vol*Math.sqrt(p.dte/365),strike=d=>spot*Math.exp(.5*sig*sig-sig*E.inverseNormal(put?1-d:d));
  let lo=strike(put?p.minDelta:p.maxDelta),hi=strike(put?p.maxDelta:p.minDelta);
  // Hold send-time confirmed constraints fixed for a sensitivity scenario; do not promote or reselect levels.
  const zone=put?s.technical?.supportZones?.[0]:s.technical?.resistanceZones?.[0];
  if(put)hi=Math.min(hi,spot-buf,zone?.low??Infinity);else lo=Math.max(lo,spot+buf,zone?.high??-Infinity);
  lo=Math.ceil(lo*100-1e-8)/100;hi=Math.floor(hi*100+1e-8)/100;
  if(!n(lo)||!n(hi)||lo<=0||hi<lo)return null;
  const delta=[lo,hi].map(k=>E.modelDelta(spot,k,vol,p.dte,side));if(delta.some(d=>!n(d)||Math.abs(d)<p.minDelta-1e-7||Math.abs(d)>p.maxDelta+1e-7))return null;
  return {low:lo,high:hi,delta:[Math.min(...delta),Math.max(...delta)],estimated:true};
 };
 E.checkReview=function(s,answer,{complete=true,intent='put'}={}){
  const fail=reason=>({valid:false,reason,report:null,scenario:null,text:'Review unavailable — '+reason});
  if(!complete)return fail('Response incomplete.');if(!s?.matched||!['put','call','chart','levels'].includes(intent)||!['Good','Limited'].includes(s.quality?.technical?.status))return fail('No matching usable snapshot.');
  let r;try{if(typeof answer!=='string'||answer.length>12000)return fail('Invalid response size.');r=JSON.parse(answer);}catch{return fail('Malformed review response.');}
  const p=s.inputs,c=r?.context,short=x=>typeof x==='string'&&x.trim().length>0&&x.length<=1200;
  if(!exact(r,['version','ticker','context','verdict','summary','risk','alternative'])||r.version!==5||!exact(c,['dte','expiration','minDelta','maxDelta','asOf'])||!['consistent','challenge','unsure'].includes(r.verdict)||!short(r.summary)||!short(r.risk))return fail('Unsupported review schema.');
  if(r.ticker!==s.ticker||c.dte!==p.dte||c.expiration!==p.expiration||c.minDelta!==p.minDelta||c.maxDelta!==p.maxDelta||c.asOf!==(s.quote?.asOf??null))return fail('Review does not match the frozen market snapshot.');
  if(r.alternative!==null&&(!['put','call'].includes(intent)||!exact(r.alternative,['volatility','reason'])||!n(r.alternative.volatility)||r.alternative.volatility<=0||r.alternative.volatility>10||!short(r.alternative.reason)))return fail('Invalid alternative volatility assumption.');
  const scenario=r.alternative&&r.verdict!=='unsure'?E.reviewScenario(s,r.alternative.volatility,intent):null;
  const reason=r.verdict==='consistent'?'No material objection reported; not independent numerical confirmation.':r.verdict==='challenge'?'Grok challenges the local assumptions; review the evidence.':'Grok reports insufficient evidence.';
  const text='Grok evidence review (interpretation, not independently verified) — '+reason+'\n\n'+r.summary+'\n\nRisk: '+r.risk+(r.alternative?'\n\nAlternative volatility scenario (unverified assumption): '+(r.alternative.volatility*100).toFixed(2)+'%. '+r.alternative.reason+' '+(scenario?'Local sensitivity range: '+scenario.low.toFixed(2)+' – '+scenario.high.toFixed(2):'No verified scenario range displayed.'):'');
  return {valid:true,reason,report:r,scenario,text};
 };
})(globalThis.DPV9);
