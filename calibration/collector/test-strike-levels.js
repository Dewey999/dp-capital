'use strict';
// Run: node calibration/collector/test-strike-levels.js
// Real historical replay: node calibration/collector/test-strike-levels.js --replay path/to/bars.json
// JSON: [{"ticker":"SYMBOL","bars":[{"date":"YYYY-MM-DD","open":100,"high":101,"low":99,"close":100,"volume":1000000},...]}]
// Replay is descriptive underlying-price analysis, not option premium, assignment or profitability.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process');
const root=path.resolve(__dirname,'../..'),baseline='44e4482aa828556ba74af49625e0faf62a4bd625';
const compile=html=>{const m=html.match(/function dpStrikeCandidates\(s\)\{[\s\S]*?(?=\nfunction dpRenderStrikeLevels)/);assert.ok(m,'Missing strike function');return new Function(m[0]+';return dpStrikeCandidates')();};
const old=compile(cp.execFileSync('git',['show',baseline+':index.html'],{cwd:root,encoding:'utf8',maxBuffer:4e6}));
const next=compile(fs.readFileSync(path.join(root,'index.html'),'utf8'));
const zone=(low,high,tier,kind='confirmed')=>({low,high,tier,kind,strength:5,evidence:{match:'matched'}});
const sample={matched:true,spot:131.7,quote:{},quality:{status:'Good'},inputs:{dte:14},quantitative:{expectedMove:16},technical:{metrics:{atr:5},rankedLevels:{support:[zone(126.71,126.71,'Immediate','tentative'),zone(126.28,126.28,'Intermediate'),zone(120.39,120.39,'Intermediate 2','tentative'),zone(104.83,107.01,'Major structural')],resistance:[zone(134.50,134.50,'Immediate'),zone(138.17,138.17,'Intermediate'),zone(140.76,142.74,'Intermediate 2'),zone(142.87,142.87,'Major structural')]}}};
function regression(){
 assert.deepEqual(old(sample).put.map(x=>x.price),[103.23,111.01,118.79]);
 const r=next(sample);assert.deepEqual(r.put.map(x=>x.price),[103.23,118.79,124.68]);assert.ok(r.put.every(x=>x.stage<=2));assert.ok(r.put[2].insideHalfMove);
 for(const dte of [null,4,7,13,31,90]){const s={...sample,inputs:{dte}};assert.deepEqual(next(s),old(s));}
 for(const s of [{...sample,matched:false},{...sample,quote:null},{...sample,quality:{status:'Poor'}},{...sample,quantitative:null}])assert.ok(next(s).put.every(x=>!x));
 const unmatched=JSON.parse(JSON.stringify(sample));unmatched.technical.rankedLevels.support.forEach(z=>z.evidence.match='dynamic');assert.ok(next(unmatched).put.every(x=>!x||x.stage===4));
 for(let n=1;n<=150;n++){const s=JSON.parse(JSON.stringify(sample));s.quantitative.expectedMove=1+n/3;s.inputs.dte=n%2?14:30;s.technical.rankedLevels.support=s.technical.rankedLevels.support.slice(n%4);const before=JSON.stringify(s),out=next(s);assert.equal(JSON.stringify(s),before);assert.deepEqual(out.call,old(s).call);let prior=-Infinity;for(const x of out.put.filter(Boolean)){assert.ok(x.price>prior&&x.price<s.spot);prior=x.price;}if(out.put[0])assert.ok(s.spot-out.put[0].price>=.5*s.quantitative.expectedMove-1e-8);}
 console.log('Passed screenshot-shaped regression, quality checks, unchanged other DTE/calls, and 150 varied scenarios.');
}
function replay(series){
 const engine=require(path.join(root,'v9-engine-refactor.js')),DAY=86400000;
 const result={note:'Historical daily-close proxy for quote at as-of; nonoverlapping calendar horizons per ticker. End close/path low are underlying-only proxies, not option expiry, assignment, P&L or probabilities.',horizons:{}};
 for(const dte of [14,30]){
  const rows=Array.from({length:3},()=>({eligible:0,baselineAvailable:0,candidateAvailable:0,paired:0,baselineTerminalBelow:0,candidateTerminalBelow:0,baselinePathBelow:0,candidatePathBelow:0,baselineDistanceSum:0,candidateDistanceSum:0,baselineStructural:0,candidateStructural:0}));
  for(const item of series){
   const bars=item.bars;assert.ok(typeof item.ticker==='string'&&Array.isArray(bars));
   assert.ok(bars.every((b,i)=>/^\d{4}-\d{2}-\d{2}$/.test(b.date)&&(!i||bars[i-1].date<b.date)&&[b.open,b.high,b.low,b.close,b.volume].every(Number.isFinite)&&b.low>0&&b.low<=Math.min(b.open,b.close)&&b.high>=Math.max(b.open,b.close)&&b.volume>=0),'Invalid input bars');
   for(let i=100;i<bars.length-1;){
    const asof=Date.parse(bars[i].date),cut=asof+dte*DAY;let j=i+1;while(j<bars.length&&Date.parse(bars[j].date)<=cut)j++;
    if(j===bars.length)break;
    const future=bars.slice(i+1,j),prior=bars.slice(0,i+1),now=asof+21*3600000,spot=bars[i].close;
    i=Math.max(i+1,j);
    if(!future.length||Date.parse(future.at(-1).date)<cut-3*DAY||future.some((b,k)=>Date.parse(b.date)-Date.parse(k?future[k-1].date:prior.at(-1).date)>4*DAY))continue;
    const snapshot=engine.technicalSnapshot({ticker:item.ticker,bars:prior,ind:engine.indicators(prior,now),historySource:'Alpaca SIP daily',quote:{source:'Finnhub stock quote',price:spot,previousClose:spot,asOf:new Date(now).toISOString()},inputs:{dte}},now);
    if(!snapshot.quote||!snapshot.quantitative||!['Good','Limited'].includes(snapshot.quality.status))continue;
    const a=old(snapshot).put,b=next(snapshot).put,low=Math.min(...future.map(x=>x.low)),end=future.at(-1).close;
    rows.forEach((r,k)=>{r.eligible++;if(a[k])r.baselineAvailable++;if(b[k])r.candidateAvailable++;if(!a[k]||!b[k])return;r.paired++;r.baselineTerminalBelow+=Number(end<=a[k].price);r.candidateTerminalBelow+=Number(end<=b[k].price);r.baselinePathBelow+=Number(low<=a[k].price);r.candidatePathBelow+=Number(low<=b[k].price);r.baselineDistanceSum+=(spot-a[k].price)/spot;r.candidateDistanceSum+=(spot-b[k].price)/spot;r.baselineStructural+=Number(a[k].stage<=2);r.candidateStructural+=Number(b[k].stage<=2);});
   }
  }
  result.horizons[dte]=Object.fromEntries(rows.map((r,k)=>{const {baselineDistanceSum,candidateDistanceSum,...counts}=r;return [['Conservative','Balanced','Aggressive'][k],{...counts,baselineMeanDistance:r.paired?baselineDistanceSum/r.paired:null,candidateMeanDistance:r.paired?candidateDistanceSum/r.paired:null}];}));
 }
 return result;
}
regression();
if(process.argv[2]==='--replay'){assert.ok(process.argv[3],'Provide historical OHLCV JSON file');console.log(JSON.stringify(replay(JSON.parse(fs.readFileSync(process.argv[3],'utf8'))),null,2));}
