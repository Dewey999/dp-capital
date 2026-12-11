'use strict';
// Run: node calibration/collector/test-strike-levels.js
// Real historical replay: node calibration/collector/test-strike-levels.js --replay path/to/bars.json
// JSON: [{"ticker":"SYMBOL","bars":[{"date":"YYYY-MM-DD","open":100,"high":101,"low":99,"close":100,"volume":1000000},...]}]
// Replay is descriptive underlying-price analysis, not option premium, assignment or profitability.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process');
const root=path.resolve(__dirname,'../..'),baseline='7ff47de021f0db9700f0dbd3ab46e1b07622fa6f';
const compile=html=>{const m=html.match(/function dpStrikeCandidates\(s\)\{[\s\S]*?(?=\nfunction dpRenderStrikeLevels)/);assert.ok(m,'Missing strike function');return new Function(m[0]+';return dpStrikeCandidates')();};
const old=compile(cp.execFileSync('git',['show',baseline+':assets/js/market-intelligence.js'],{cwd:root,encoding:'utf8',maxBuffer:4e6}));
const next=compile(require('./read-dashboard.cjs')());
const zone=(low,high,tier,kind='confirmed')=>({low,high,tier,kind,strength:5,evidence:{match:'matched'}});
const fixture=(spot,atr,move,support,resistance)=>({matched:true,spot,quote:{},quality:{status:'Good'},inputs:{dte:7},quantitative:{expectedMove:move},technical:{metrics:{atr},rankedLevels:{support,resistance}}});
const fixtures=[
 ['SPCX',fixture(141.67,7.67,11.37,[zone(139.22,139.22,'Immediate'),zone(126.88,126.88,'Intermediate'),zone(126.71,126.71,'Intermediate 2'),zone(104.83,107.01,'Major structural')],[zone(141.87,141.87,'Immediate'),zone(143.21,143.21,'Intermediate'),zone(147.29,147.60,'Intermediate 2')])],
 ['NVDA',fixture(128.01,10.48,18.46,[zone(124.5,126.54,'Immediate')],[zone(134.39,134.39,'Immediate'),zone(141.17,141.17,'Intermediate'),zone(141.18,141.18,'Intermediate 2'),zone(221.09,221.09,'Major structural')])],
 ['TSLA',fixture(351.42,19.67,34.64,[zone(351.26,351.26,'Immediate'),zone(338.15,344.33,'Intermediate'),zone(329.57,329.57,'Intermediate 2')],[zone(354.05,354.05,'Immediate'),zone(364.02,364.02,'Intermediate'),zone(380.15,380.15,'Intermediate 2'),zone(430.5,433.60,'Major structural')])],
 ['COIN',fixture(98.74,8.60,12.30,[zone(90.32,90.32,'Immediate')],[zone(100.59,100.59,'Immediate'),zone(111.72,111.72,'Intermediate'),zone(129.41,129.41,'Intermediate 2'),zone(213.47,216.05,'Major structural')])]
];
const prices=rows=>rows.map(x=>x?.price??null);
function regression(){
 const expected=[
  [[125.55,130.30,135.98],[158.73,153.04,148.76]],
  [[100.32,109.55,118.78],[155.70,143.03,136.24]],
  [[299.46,316.78,326.10],[403.38,383.62,367.49]],
  [[80.29,89.03,92.59],[117.19,113.01,104.89]]
 ];
 for(const [n,[ticker,s]] of fixtures.entries()){
  const out=next(s);assert.deepEqual([prices(out.put),prices(out.call)],expected[n],ticker);
  if(n>0)assert.deepEqual(prices(out.put),prices(old(s).put),ticker+' sensible puts unchanged');
  else assert.deepEqual(prices(out.call),prices(old(s).call),'SPCX sensible calls unchanged');
  for(const bad of [{...s,matched:false},{...s,quote:null},{...s,quality:{status:'Poor'}},{...s,quantitative:null}])assert.ok([...next(bad).put,...next(bad).call].every(x=>!x));
  const unmatched=JSON.parse(JSON.stringify(s));for(const side of ['support','resistance'])unmatched.technical.rankedLevels[side].forEach(z=>z.evidence.match='dynamic');
  assert.ok([...next(unmatched).put,...next(unmatched).call].every(x=>!x||x.stage===4));
  for(const dte of [null,1,4,7,14,30,90])for(let i=0;i<100;i++){
   const t=JSON.parse(JSON.stringify(s));t.inputs.dte=dte;t.quantitative.expectedMove=s.quantitative.expectedMove*(.2+i/35);
   if(i%3===0)t.technical.rankedLevels.support=t.technical.rankedLevels.support.slice(i%4);
   if(i%5===0)t.technical.rankedLevels.resistance=t.technical.rankedLevels.resistance.slice(i%4);
   const before=JSON.stringify(t),result=next(t);assert.equal(JSON.stringify(t),before);
   if(!dte){assert.deepEqual(result,old(t));continue;}
   const move=t.quantitative.expectedMove,gap=Math.max(.01,.1*t.technical.metrics.atr,.1*move),bands=[[1.15,2.1],[.75,1.35],[.35,.85]];
   for(const side of ['put','call']){
    let prior=Infinity;
    result[side].forEach((x,j)=>{
     if(!x)return;
     const d=(side==='put'?-1:1)*(x.price-t.spot);
     assert.ok(x.price>0&&d>0&&prior-d>=gap-1e-7);
     assert.ok(d/move>=bands[j][0]-1e-8&&d/move<=bands[j][1]+.01/move+1e-8);prior=d;
     if(x.stage<=2)assert.ok(t.technical.rankedLevels[side==='put'?'support':'resistance'].some(z=>z.evidence.match==='matched'&&(side==='put'?z.low:z.high)===x.edge));
     else assert.equal(x.stage,4);
    });
   }
  }
 }
 console.log('Passed four screenshot-shaped comparisons, quality/evidence checks, 400 unchanged blank-DTE scenarios and 2,400 varied selected-DTE scenarios.');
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
