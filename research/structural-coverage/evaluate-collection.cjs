'use strict';
// Replay captured market-only data. No provider calls and no output of raw prices to GitHub.
const fs=require('node:fs'),zlib=require('node:zlib'),assert=require('node:assert/strict');
const C=global.dpExchange=require('../../assets/js/exchange-calendar'),E=require('../../v9-engine-refactor');
const {extendedSelector,referenceGrid,merged,verify}=require('./candidate.cjs');
const {strictRecentSuffix,strictRecentStrike}=require('./strike-suffix.cjs');
const recover=extendedSelector(E);
const input=process.argv[2];if(!input)throw Error('Pass local collector .json.gz');
const payload=JSON.parse(zlib.gunzipSync(fs.readFileSync(input)));
assert.equal(payload.format,'dp-coverage-phase5-1');assert.equal(payload.as_of_session,'2026-12-14');
const exp=C.expectedCompleted,ins=C.inspectRecent,cache=new Map();
C.expectedCompleted=(now,n=61)=>{const k=now+'|'+n;if(!cache.has(k))cache.set(k,exp(now,n));return cache.get(k);};
C.inspectRecent=(bars,now,count)=>{if(count!==bars.length)return ins(bars,now,count);const dates=C.expectedCompleted(now,count);return dates&&dates.length===bars.length&&bars.every((b,i)=>b.date===dates[i])?{ok:true}:{ok:false,reason:'Exact session sequence unavailable'};};
const shot=process.argv[4]?JSON.parse(fs.readFileSync(process.argv[4])):{}; // Optional locally transcribed screenshot price and prior close.
const count=m=>Object.values(m||{}).flat().length,strikeCount=x=>[...(x?.put||[]),...(x?.call||[])].filter(Boolean).length;
const summarize=m=>Object.fromEntries(['support','resistance'].map(side=>[side,(m?.[side]||[]).map(z=>({tier:z.tier,low:z.low,high:z.high,kind:z.kind,source:z.source}))]));
function replay(ticker,rows,feed,now,quote=null,inputs={dte:4,expiration:'2026-12-18'}){
 const bars=rows.slice(-750),source='Alpaca '+feed.toUpperCase()+' daily',i={ticker,bars,historySource:source,quote,inputs,includeBacktest:false};
 const problem=E.historyProblem(bars,now,ticker,feed.toUpperCase(),null),base=E.technicalSnapshot(i,now),prior=base.displayLevels??base.technical.rankedLevels;
 let historical=prior,estimates={support:[],resistance:[]},suffix=null,area=problem?strictRecentSuffix(E,i,now,base):null;
 let usable=!problem?bars:area?.suffix;
 if(usable?.length&&base.spot>0){
  const strict=problem?E.technicalSnapshot({...i,bars:usable,inputs:{},includeBacktest:false},now):base;
  if(strict.spot===base.spot&&strict.priceBasis===base.priceBasis){
   const ind=E.indicators(usable,now);
   historical=recover(ind,usable,base.spot,prior);estimates=referenceGrid(base.spot,ind.atr,historical);
   verify(base.spot,prior,historical);verify(base.spot,historical,merged(historical,estimates));
   for(const side of ['support','resistance'])for(const z of historical[side]||[])if(!(prior[side]||[]).includes(z))assert(z.evidencePoints.every(p=>usable[p.index][p.field]===p.price));
   if(area)suffix=area.sessions;
  }
 }
 const recoveredStrike=strictRecentStrike(E,i,now,base);
 return {ticker,feed,bars:bars.length,latest:bars.at(-1)?.date,problem,reason:base.reason,spot:base.spot,prior:count(prior),historical:count(historical),display:count(merged(historical,estimates)),estimates:count(estimates),strikeBefore:strikeCount(base.strikes),strikeAfter:strikeCount(recoveredStrike?.strikes??base.strikes),strictSuffix:suffix,strikeSuffix:recoveredStrike?.sessions??null,historyReview:base.historyReview,priorZones:summarize(prior),historicalZones:summarize(historical),estimateZones:summarize(estimates),strikeModelBefore:base.canEvaluate,strikeModelAfter:base.canEvaluate||!!recoveredStrike};
}
const report={format:payload.format,collectorErrors:payload.errors,feeds:{},examples:[],deep:[]};
for(const [key,data] of Object.entries(payload.records)){
 if(key.endsWith('_broad')){
  const rows=Object.entries(data.bars).map(([t,r])=>replay(t,r,data.feed,Date.parse('2026-12-14T21:01:00Z')));
  const summary={tickers:rows.length,strict:rows.filter(r=>!r.problem).length,provisional:rows.filter(r=>r.problem&&r.spot>0).length,unavailable:rows.filter(r=>!r.spot).length,slots:rows.length*8,phase4:0,historical:0,display:0,estimated:0,strikeBefore:0,strikeAfter:0,strikeModelsBefore:0,strikeModelsAfter:0};
  for(const r of rows){summary.phase4+=r.prior;summary.historical+=r.historical;summary.display+=r.display;summary.estimated+=r.estimates;summary.strikeBefore+=r.strikeBefore;summary.strikeAfter+=r.strikeAfter;summary.strikeModelsBefore+=+r.strikeModelBefore;summary.strikeModelsAfter+=+r.strikeModelAfter;}
  report.feeds[data.feed]={summary,rows};
 }
 if(key.endsWith('_deep')){
  for(const [t,r] of Object.entries(data.bars)){
   const q=shot[t],now=Date.parse('2026-12-15T20:18:30Z');
   const quote=q?{symbol:t,price:q[0],previousClose:q[1],source:'Finnhub stock quote',asOf:'2026-12-15T20:18:00Z'}:null;
   // Screenshot-derived reference only: approximate minute, not a new live observation.
   const current=replay(t,r,data.feed,now,quote,{dte:3,expiration:'2026-12-18'});
   report.examples.push(current);
   const older=r.slice(0,Math.max(0,r.length-750)),p=current.spot;
   const low=older.filter(b=>p>0&&b.low<p),high=older.filter(b=>p>0&&b.high>p);
   report.deep.push({ticker:t,feed:data.feed,allRows:r.length,first:r[0]?.date,olderRows:older.length,olderBelowSpot:low.length,olderAboveSpot:high.length,olderLow:low.length?Math.min(...low.map(b=>b.low)):null,olderHigh:high.length?Math.max(...high.map(b=>b.high)):null,warning:'Older records are diagnostic only; pre-2023 schedule not verified by the current engine'});
  }
 }
}
const output=process.argv[3]||'collection-report.json';
fs.writeFileSync(output,JSON.stringify(report,null,2),{mode:0o600,flag:'wx'});
console.log(JSON.stringify({feeds:Object.fromEntries(Object.entries(report.feeds).map(([k,v])=>[k,v.summary])),examples:report.examples.map(({ticker,feed,prior,historical,display,estimates,strikeBefore,strikeAfter,strictSuffix,strikeSuffix,problem})=>({ticker,feed,prior,historical,display,estimates,strikeBefore,strikeAfter,strictSuffix,strikeSuffix,problem})),deep:report.deep},null,2));
