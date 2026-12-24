'use strict';
// Local source only: each checkpoint must be present in the caller's repository.
// Usage: node calendar-cold.cjs REPOSITORY [--compare-only]
const assert=require('node:assert/strict'),vm=require('node:vm'),cp=require('node:child_process'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const repo=path.resolve(process.argv[2]);const env={...process.env,GIT_NO_LAZY_FETCH:'1',GIT_CONFIG_COUNT:'1',GIT_CONFIG_KEY_0:'protocol.allow',GIT_CONFIG_VALUE_0:'never',GIT_TERMINAL_PROMPT:'0'};
const refs={production:'cfd94a894113f879f390e5ab47fd94e3e2fc0492',phase1:'ad7d0f20e9dc7f43bd538052fecde1b544ebfb7e',phase2:'98d73c400ac5da4ca5106488bef8cc2ece130dfa'};
const src=Object.fromEntries(Object.entries(refs).map(([label,ref])=>[label,cp.execFileSync('git',['show',ref+':assets/js/exchange-calendar.js'],{cwd:repo,env,encoding:'utf8'})]));
const original='  if(isSession&&closeTime(day)<=now)days.push(day);';
const revised="  // Only today's New York session can still be incomplete. All earlier\n  // local dates precede now; avoid converting open/close on each prior day.\n  if(isSession&&(day!==today||closed))days.push(day);";
assert.equal(src.phase2.split(original).length,2);src.phase3=src.phase2.replace(original,revised);
if(process.argv.includes('--integrated')){const actual=fs.readFileSync(path.join(repo,'assets/js/exchange-calendar.js'),'utf8');assert.equal(actual,src.phase3,'Integrated calendar must equal isolated variant');src.phase3=actual;}
function context(code, instrument=true){
 const counts={formatToParts:0,isoString:0},RealDTF=Intl.DateTimeFormat,RealDate=Date;
 class CountingDate extends Date{toISOString(){counts.isoString++;return super.toISOString();}}
 function CountingDTF(...args){const f=new RealDTF(...args);return {formatToParts(...a){counts.formatToParts++;return f.formatToParts(...a)}};}
 const x={module:{exports:{}},...(instrument?{Intl:{...Intl,DateTimeFormat:CountingDTF},Date:CountingDate}:{})};
 vm.createContext(x);vm.runInContext(code,x);
 return {cal:x.module.exports,counts};
}
const serialize=v=>JSON.stringify(v);
const call=(c,fn)=>{try{return {ok:true,result:serialize(fn(c))}}catch(e){return {ok:false,type:e.name,message:e.message}}};
const baseline=context(src.production).cal,phase1=context(src.phase1).cal,phase2=context(src.phase2).cal,candidate=context(src.phase3).cal;
let checks=0,mutations=0,reverse=0;
const times=[
 '2022-12-30T21:00:00Z','2023-01-01T05:00:00Z','2023-01-03T14:29:59.999Z','2023-01-03T14:30:00Z','2023-01-03T20:59:59.999Z','2023-01-03T21:00:00Z',
 '2023-07-03T16:59:59Z','2023-07-03T17:00:00Z','2023-07-04T16:00:00Z',
 '2025-01-09T16:00:00Z','2026-03-06T21:00:00Z','2026-03-09T13:29:59.999Z','2026-03-09T13:30:00Z','2026-03-09T19:59:59.999Z','2026-03-09T20:00:00Z',
 '2026-11-01T05:59:59Z','2026-11-01T06:00:00Z','2026-11-02T20:59:59.999Z','2026-11-02T21:00:00Z',
 '2026-12-24T17:59:59.999Z','2026-12-24T18:00:00Z','2026-12-24T18:00:00.001Z','2026-12-25T04:59:59Z','2026-12-25T05:00:00Z',
 '2026-12-25T20:00:00Z','2026-12-26T18:00:00Z','2026-12-27T18:00:00Z','2028-12-29T21:00:00Z','2028-12-31T18:00:00Z','2029-01-01T05:00:00Z'].map(Date.parse);
times.push(NaN,Infinity,-Infinity,-1,0,-8640000000000001,8640000000000001,8640000000000000, -8640000000000000);
const sequence=[...times,...times.slice().reverse()];
for(let i=0;i<sequence.length;i++){
 const now=sequence[i];
 for(const count of [1,61,210,750,2,60,749,0,-1,NaN,1.5,751,'3']){
  const expected=call(baseline,c=>c.expectedCompleted(now,count));
  for(const c of [phase1,phase2,candidate])assert.deepStrictEqual(call(c,k=>k.expectedCompleted(now,count)),expected,[now,count]);
  checks++;if(i>=times.length)reverse++;
  if(expected.ok&&expected.result&&expected.result!=='null'){
   const copy=candidate.expectedCompleted(now,count);copy[0]='mutated';assert.equal(serialize(candidate.expectedCompleted(now,count)),expected.result,[now,count,'mutation']);mutations++;
  }
 }
}
const t=Date.parse('2026-12-14T15:30:00Z'),metrics=[];
for(const n of [1,61,210,750]){
 for(const [label,code] of Object.entries(src)){
  const cold=context(code),expected=serialize(baseline.expectedCompleted(t,n));
  assert.equal(serialize(cold.cal.expectedCompleted(t,n)),expected);
  const first={...cold.counts};
  assert.equal(serialize(cold.cal.expectedCompleted(t+2,n)),expected);const warm=Object.fromEntries(Object.keys(first).map(k=>[k,cold.counts[k]-first[k]]));
  metrics.push({label,n,cold:first,warm});
 }
}
assert.equal(metrics.find(x=>x.label==='phase3'&&x.n===750).cold.formatToParts,5);
console.log(JSON.stringify({scope:'Date-only public calendar, local Git source. Synthetic clock inputs only. No provider data/holdout.',sourceSHA256:Object.fromEntries(Object.entries(src).map(([k,s])=>[k,crypto.createHash('sha256').update(s).digest('hex')])),calendarChecks:checks,threeWayComparedChecks:checks*3,reverseClockChecks:reverse,defensiveCopyChecks:mutations,metrics},null,2));
