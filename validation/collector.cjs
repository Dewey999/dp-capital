'use strict';
// Research-only provider adapter. No cloud writes, deployment, trading or learning.
const C=require('../assets/js/exchange-calendar.js');
const E=require('../v9-engine-refactor.js');
const V=require('./observational.cjs');
const universe=require('./universe.json');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const valid=x=>Number.isFinite(x)&&x>0;
const fail=code=>Object.assign(Error(code),{code});
let nextRequest=0;
async function throttle(){
 const now=Date.now(),at=Math.max(now,nextRequest);nextRequest=at+300;
 if(at>now)await sleep(at-now);
}
async function getPage(url,credentials,fetcher=fetch){
 for(let i=0;i<3;i++){
  await throttle();
  let response;
  try{response=await fetcher(url,{headers:{'APCA-API-KEY-ID':credentials.id,'APCA-API-SECRET-KEY':credentials.secret},signal:AbortSignal.timeout(20000)});}
  catch{if(i===2)throw fail('network-failure');await sleep(1000*2**i);continue;}
  if(response.ok){try{return await response.json();}catch{throw fail('invalid-provider-json');}}
  const status=response.status;
  if(i===2||!(status===429||status>=500))throw fail('HTTP-'+status);
  const retry=response.headers?.get('retry-after');
  const seconds=retry===null||retry===undefined?NaN:Number(retry);
  await sleep(Math.max(1000*2**i,Number.isFinite(seconds)?Math.min(seconds,30)*1000:0));
 }
 throw fail('provider-failure');
}
function normalize(rows,expected,symbol){
 if(!Array.isArray(rows)||!rows.length)throw fail('no-bars');
 const dates=new Set(expected);let last='';
 const bars=rows.map(b=>{
  const t=Date.parse(b.t),date=Number.isFinite(t)?C.state(t).day:null;
  if(!date||!dates.has(date)||date<=last||![b.o,b.h,b.l,b.c].every(valid)||
    !Number.isFinite(b.v)||b.v<0||b.h<Math.max(b.o,b.c)||b.l>Math.min(b.o,b.c)||b.h<b.l)
   throw fail('invalid-or-unordered-bars');
  last=date;
  return {date,open:b.o,high:b.h,low:b.l,close:b.c,volume:b.v,symbol,feed:'SIP'};
 });
 if(bars.length<60)throw fail('insufficient-history');
 const suffix=expected.slice(-bars.length);
 if(bars.some((b,i)=>b.date!==suffix[i]))throw fail('missing-or-stale-sessions');
 return bars;
}
async function load(symbol,expected,credentials,fetcher=fetch){
 if(!/^[A-Z0-9][A-Z0-9.-]{0,14}$/.test(symbol))throw fail('invalid-symbol');
 const url=new URL('https://data.alpaca.markets/v2/stocks/'+encodeURIComponent(symbol)+'/bars');
 url.search=new URLSearchParams({timeframe:'1Day',start:expected[0]+'T00:00:00Z',end:expected.at(-1)+'T23:59:59Z',adjustment:'split',feed:'sip',limit:'10000',sort:'asc'});
 const all=[],tokens=new Set();
 for(let i=0;i<20;i++){
  const data=await getPage(url.toString(),credentials,fetcher);
  if(!data||data.symbol!==symbol||!Array.isArray(data.bars))throw fail('invalid-provider-response');
  all.push(...data.bars);
  if(all.length>expected.length)throw fail('excess-provider-bars');
  const next=data.next_page_token;
  if(!next)return normalize(all,expected,symbol);
  if(typeof next!=='string'||tokens.has(next))throw fail('invalid-pagination');
  tokens.add(next);url.searchParams.set('page_token',next);
 }
 throw fail('pagination-limit');
}
async function dryRun({symbols=universe,credentials,clock=Date.now,loader=load,concurrency=4}={}){
 if(!credentials?.id||!credentials?.secret)throw fail('missing-research-credentials');
 if(!symbols.length||new Set(symbols).size!==symbols.length)throw fail('invalid-universe');
 if(!Number.isInteger(concurrency)||concurrency<1||concurrency>4)throw fail('invalid-concurrency');
 const started=clock(),expected=C.expectedCompleted(started,750);
 if(!expected)throw fail('calendar-unavailable');
 const results=new Array(symbols.length);let cursor=0;
 async function worker(){
  while(cursor<symbols.length){
   const i=cursor++,ticker=symbols[i];let bars;
   try{
    bars=await loader(ticker,expected,credentials);
    const now=clock();
    if(C.expectedCompleted(now,1)?.[0]!==expected.at(-1))throw fail('session-boundary-crossed');
    const problem=E.historyProblem(bars,now,ticker,'SIP',null);
    if(problem){results[i]={ticker,status:'engine-rejected',bars:bars.length,reason:problem};continue;}
    const snap=E.technicalSnapshot({ticker,bars,historySource:'Alpaca SIP daily',includeBacktest:false},now);
    if(!valid(snap.spot)){results[i]={ticker,status:'snapshot-unavailable',bars:bars.length};continue;}
    const levels=snap.technical?.rankedLevels;
    const zones=['support','resistance'].reduce((n,s)=>n+Object.keys(V.TIERS).filter(t=>levels?.[s]?.some(z=>z.tier===t)).length,0);
    results[i]={ticker,status:'ready',bars:bars.length,coverage:bars.length===750?'full':'short-contiguous',zones};
   }catch(e){results[i]={ticker,status:'failed',bars:bars?.length??0,reason:e.code||'unexpected-failure'};}
  }
 }
 await Promise.all(Array.from({length:Math.min(concurrency,symbols.length)},worker));
 const counts={};
 for(const r of results)counts[r.status]=(counts[r.status]||0)+1;
 return {mode:'dry-run-only',engineCommit:V.ENGINE,startedAt:new Date(started).toISOString(),expectedFirst:expected[0],expectedLast:expected.at(-1),symbols:symbols.length,counts,fullHistory:results.filter(r=>r.status==='ready'&&r.coverage==='full').length,shortHistory:results.filter(r=>r.status==='ready'&&r.coverage==='short-contiguous').length,zones:results.reduce((n,r)=>n+(r.zones||0),0),maxZones:8*symbols.length,basis:'split-adjusted provider history; independent outcome basis verification pending',results};
}
if(require.main===module){
 const args=process.argv.slice(2);
 if(args[0]!=='--dry-run'||args.slice(1).some(x=>!universe.includes(x))){
  console.error('Usage: node validation/collector.cjs --dry-run [approved symbols]');process.exitCode=2;
 }else dryRun({symbols:args.length>1?args.slice(1):universe,credentials:{id:process.env.ALPACA_RESEARCH_ID,secret:process.env.ALPACA_RESEARCH_SECRET}})
  .then(r=>{console.log(JSON.stringify(r,null,2));if(r.counts.ready!==r.symbols)process.exitCode=1;})
  .catch(e=>{console.error(e.code||'collector-failure');process.exitCode=2;});
}
module.exports={normalize,load,dryRun};
