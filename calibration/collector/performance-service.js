'use strict';
// Private observational data only. No policy writes, research contributions or promotion.
const {normalize}=require('./policies');
const {active,read,put,hash}=require('./registry');
const ROOT='reports/performance-v1/';
// Equivalent calculation family, separate immutable build IDs. Keep the existing
// dedup key so upgraded and cached browsers cannot create a second daily sample.
const ENGINE='8b7d701991de17eb0adc3371bd5dc988fdabbcbe';
const REFACTORED_ENGINE='edfb8af681e060509169250bdb1f7025da59d022';
const acceptedEngines=new Set([ENGINE,REFACTORED_ENGINE]);
const tiers=new Set(['Immediate','Intermediate','Intermediate 2','Major structural']);
const kinds=new Set(['confirmed','tentative','candidate','retested','dynamic']);
const types=new Set(['traditional','role-reversal','dynamic-reference','nearby-swing']);
const pos=x=>Number.isFinite(x)&&x>0&&x<1e9;
function day(ms){const p=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(ms));const v=Object.fromEntries(p.map(x=>[x.type,x.value]));return `${v.year}-${v.month}-${v.day}`;}
function validate(raw,now){
 if(!raw||typeof raw!=='object'||Array.isArray(raw)||JSON.stringify(raw).length>16000||!acceptedEngines.has(raw.engine)||typeof raw.ticker!=='string'||! /^[A-Z][A-Z0-9.-]{0,14}$/.test(raw.ticker)||!['iex','sip'].includes(raw.feed)||!['live','close'].includes(raw.basis)||!pos(raw.spot)||!pos(raw.atr)||raw.atr>=raw.spot||!Number.isSafeInteger(raw.capturedAt)||raw.capturedAt>now+60000||raw.capturedAt<now-300000||day(raw.capturedAt)!==day(now)||!['Good','Limited'].includes(raw.quality))return null;
 const policy=normalize(raw.calculation);if(!policy)return null;
 if(!Array.isArray(raw.levels)||raw.levels.length<1||raw.levels.length>8)return null;
 const levels=[],seen=new Set();
 for(const z of raw.levels){
  if(!z||!['support','resistance'].includes(z.side)||!tiers.has(z.tier)||!pos(z.low)||!pos(z.high)||z.low>z.high||(z.side==='support'?z.high>=raw.spot:z.low<=raw.spot))return null;
  const k=[z.side,z.tier].join('|');if(seen.has(k))return null;seen.add(k);
  levels.push({side:z.side,tier:z.tier,low:z.low,high:z.high,kind:kinds.has(z.kind)?z.kind:'other',type:types.has(z.type)?z.type:'other',strength:Number.isFinite(z.strength)&&Math.abs(z.strength)<1000?z.strength:null});
 }
 return {schema:1,method:'daily-close-v1',engine:raw.engine,ticker:raw.ticker,feed:raw.feed,basis:raw.basis,spot:raw.spot,atr:raw.atr,capturedAt:raw.capturedAt,receivedAt:now,day:day(now),timeframe:'daily',quality:raw.quality,trend:['up','down','flat','unknown'].includes(raw.trend)?raw.trend:null,volatility:Number.isFinite(raw.volatility)&&raw.volatility>=0&&raw.volatility<100?raw.volatility:null,policy:policy.id,calculation:policy,levels};
}
async function routePerformance({bucket,owner,method,path,body},now=Date.now()){
 if(path==='/performance/record'&&method==='POST'){
  const observation=validate(body,now);if(!observation)return {code:400};
  const {value:s}=await active(bucket);
  // Stale cached policies cannot masquerade as the active release.
  if(s.policy.id!==observation.policy)return {code:409};
  observation.revision=s.revision;
  const key=ROOT+'observations/'+observation.day+'/'+hash([observation.ticker,ENGINE,observation.policy].join('|'))+'.json';
  try{await put(bucket,key,observation);}catch(e){if(Number(e.code)!==412)throw e;return {data:{recorded:false,duplicate:true}};}
  return {data:{recorded:true}};
 }
 if(path==='/performance'&&method==='GET'){
  if(!owner)return {code:403};
  const {value:summary}=await read(bucket,ROOT+'summary.json');
  const {value:s}=await active(bucket);
  const {value:report}=await read(bucket,'cycles/'+s.revision+'/status.json');
  const c=report?.comparison;
  const ready=report?.protocol==='paired-close-v1'&&report?.baseline===s.revision&&['Ready for Approval','Validation Failed'].includes(report.status)&&!!report.evidenceHash&&report.encounters>=200&&report.stocks>=30&&report.blocks>=12&&report.days>=126&&Number.isFinite(c?.baseline?.utility)&&Number.isFinite(c?.candidate?.utility);
  const comparison=ready?{active:s.policy.id,candidate:report.candidate?.id||null,baseline:c.baseline.utility,candidateUtility:c.candidate.utility,delta:c.candidate.utility-c.baseline.utility,encounters:report.encounters,stocks:report.stocks,days:report.days,status:report.status}:null;
  // Separate evidence report. A missing, stale or unavailable diagnostic
  // must never break the existing performance view or change policy.
  let evidence=null;
  try{
   const {value:v}=await read(bucket,'reports/evidence-v2/latest.json');
   const id=typeof v?.policy==='string'?v.policy:v?.policy?.id;
   if(v?.protocol==='engine-evidence-v2'&&v.releaseEligible===false&&v.revision===s.revision&&id===s.policy.id&&/^[0-9a-f]{64}$/.test(v.contract||'')&&JSON.stringify(v).length<=500000)evidence=v;
  }catch{}
  return {data:{summary:summary?.byPolicy?.[s.policy.id]||null,allRecorded:summary?.recorded??0,asOf:summary?.asOf||null,scanComplete:summary?.scanComplete??false,comparison,evidence,active:s.policy.id}};
 }
 return {code:404};
}
module.exports={routePerformance,validate,day,ROOT,ENGINE,REFACTORED_ENGINE};
