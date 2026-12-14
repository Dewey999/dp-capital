'use strict';
// Read-only capture/evaluation. No learning, tuning, production writes or scheduler.
const crypto=require('node:crypto');
const E=require('../v9-engine-refactor.js');
const C=require('../assets/js/exchange-calendar.js');
const ENGINE='a1bff77417fc6c7ad23a7ab7c5f2a877cd402891';
const DTE=Object.freeze([1,4,7,14,30]);
const TIERS=Object.freeze({'Immediate':1,'Intermediate':5,'Intermediate 2':10,'Major structural':20});
const digest=x=>crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex');
const valid=n=>Number.isFinite(n)&&n>0;
const iso=t=>new Date(t).toISOString();
const dateAdd=(d,n)=>iso(Date.parse(d+'T00:00:00Z')+n*86400000).slice(0,10);
const keyOf=(d,ticker)=>'v1/'+ENGINE+'/'+d+'/'+ticker+'.json';
const freeze=x=>{if(x&&typeof x==='object'&&!Object.isFrozen(x)){Object.values(x).forEach(freeze);Object.freeze(x);}return x;};
function capture(input,now=Date.now()){
 const state=C.state(now),h=C.hours(state.day);
 if(state.market!=='premarket'||!h||now<h.open-30*60000)throw Error('Capture only during final 30 minutes before a valid exchange session');
 if(!input||typeof input.ticker!=='string'||!/^[A-Z0-9][A-Z0-9.-]{0,14}$/.test(input.ticker))throw Error('Invalid ticker');
 if(!/^Alpaca (SIP|IEX)\b/i.test(input.historySource||''))throw Error('Expected Alpaca history');
 if(!Array.isArray(input.bars))throw Error('Missing history');
 // Never silently accept a partial current-day candle or an out-of-order dataset.
 const check=C.inspectRecent(input.bars,now,input.bars.length);
 if(!check.ok)throw Error(check.reason);
 const bars=freeze(structuredClone(input.bars));
 const base={ticker:input.ticker,bars,historySource:input.historySource,provenance:input.provenance??null,includeBacktest:false};
 const snap=E.technicalSnapshot(base,now);
 const zones=[];
 for(const side of ['support','resistance'])for(const tier of Object.keys(TIERS)){
  const z=snap.technical?.rankedLevels?.[side]?.find(x=>x.tier===tier);
  zones.push({side,tier,horizonSessions:TIERS[tier],zone:z??null});
 }
 const strikes=DTE.map(dte=>{
  const s=E.technicalSnapshot({...base,inputs:{dte}},now);
  return {dte,horizon:s.horizon??null,basis:s.strikeBasis??null,reason:s.quality?.options?.reasons??[],put:s.strikes?.put??[null,null,null],call:s.strikes?.call??[null,null,null]};
 });
 const record={schema:1,engineCommit:ENGINE,issueSession:state.day,issuedAt:iso(now),ticker:input.ticker,historySource:input.historySource,
  historyHash:digest(bars),lastSession:bars.at(-1)?.date??null,referencePrice:snap.spot??null,priceBasis:snap.priceBasis,atr:snap.technical?.metrics?.atr??null,
  quality:snap.quality?.status??'Unavailable',reason:snap.reason,historyFallback:snap.historyFallback??null,
  basisId:input.provenance?.verified===true?input.provenance.basisId??null:null,zones,strikes};
 return freeze({key:keyOf(state.day,input.ticker),record,sha256:digest(record)});
}
function verify(envelope){
 const r=envelope?.record;
 if(!r||r.schema!==1||r.engineCommit!==ENGINE||envelope.sha256!==digest(r)||envelope.key!==keyOf(r.issueSession,r.ticker))throw Error('Snapshot integrity failure');
 const state=C.state(Date.parse(r.issuedAt));
 if(state.day!==r.issueSession||state.market!=='premarket')throw Error('Invalid issue timestamp');
 return r;
}
function sessionList(start,count){
 const out=[];
 for(let i=0;out.length<count&&i<120;i++){
  const d=dateAdd(start,i),s=C.session(d);
  if(s===null)throw Error('Calendar coverage unavailable');
  if(s)out.push(d);
 }
 if(out.length!==count)throw Error('Incomplete calendar');
 return out;
}
function evaluation(envelope,{bars,basisId,verified=false},now=Date.now()){
 const r=verify(envelope);
 // Future prices must be independently verified on the same split basis as the original record.
 // An unverified basis is pending, never counted as a successful or failed level.
 if(!verified||!r.basisId||basisId!==r.basisId)return {status:'basis-unverified',zones:[],strikes:[]};
 if(!Array.isArray(bars))throw Error('Missing outcome bars');
 const byDate=new Map();let previous='';
 for(const b of bars){
  if(!b||typeof b.date!=='string'||b.date<=previous||C.session(b.date)!==true||C.closeTime(b.date)>now||b.symbol&&b.symbol!==r.ticker||b.basisId&&b.basisId!==basisId||
   ![b.open,b.high,b.low,b.close].every(valid)||b.high<Math.max(b.open,b.close)||b.low>Math.min(b.open,b.close)||b.high<b.low)throw Error('Invalid outcome bars');
  byDate.set(b.date,b);previous=b.date;
 }
 const window=dates=>dates.every(d=>C.closeTime(d)<=now&&byDate.has(d))?dates.map(d=>byDate.get(d)):null;
 const zones=r.zones.map(z=>{
  if(!z.zone||!valid(r.atr))return {...z,status:'unavailable',outcome:null};
  const rows=window(sessionList(r.issueSession,z.horizonSessions));
  return {...z,status:rows?'evaluated':'pending',outcome:rows?E.outcome(z.zone,z.side,rows,r.atr):null};
 });
 const strikes=r.strikes.flatMap(s=>['put','call'].flatMap(side=>s[side].map((strike,slot)=>{
  const row={dte:s.dte,side,slot,strike,expiration:s.horizon?.expirationDate??null};
  if(!strike||!valid(strike.price)||!row.expiration)return {...row,status:'unavailable',otm:null};
  const close=window([row.expiration])?.[0]?.close;
  if(!valid(close))return {...row,status:'pending',otm:null};
  return {...row,status:'evaluated',close,otm:side==='put'?close>strike.price:close<strike.price,atTheMoney:close===strike.price};
 })));
 return {status:'ok',zones,strikes};
}
module.exports={capture,evaluation,verify,ENGINE,DTE,TIERS};
