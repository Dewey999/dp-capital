'use strict';
// Independent shadow replay. Read only; no credentials or remote writes.
// Forecasts use the current browser engine and exact live strike selector.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const evidence=require('./evidence-v2.cjs');
const root=path.resolve(__dirname,'../..');
const enginePath=path.join(root,'v9-engine-refactor.js'),selectorPath=path.join(root,'assets/js/market-intelligence.js');
const engine=require(enginePath),quant=require(path.join(root,'quant-layer.js'));
const selectorSource=fs.readFileSync(selectorPath,'utf8');
const match=selectorSource.match(/function dpStrikeCandidates\(s\)\{[\s\S]*?(?=\nfunction dpRenderStrikeLevels)/);
assert.ok(match,'Reviewed production selector missing');
const select=new Function(match[0]+';return dpStrikeCandidates')();
const hash=s=>crypto.createHash('sha256').update(s).digest('hex');
const contract=hash([enginePath,selectorPath,path.join(root,'quant-layer.js'),path.join(__dirname,'evidence-v2.cjs'),__filename].map(p=>hash(fs.readFileSync(p))).join(':'));
const uniform=seed=>Number.parseInt(hash(seed).slice(0,12),16)/2**48;
const DAY=86400000;
const {DTES,SIDES,TIERS}=evidence;
const copyZone=(z,side)=>z?{low:z.low,high:z.high,side,kind:z.kind??null,type:z.levelType??null,tier:z.tier??null,strength:Number.isFinite(z.strength)?z.strength:null,touches:Number.isFinite(z.count)?z.count:null}:null;
function forecast(job,policy){
 const {ticker,bars,calendar,asof,asofMs}=job;
 const integrity=evidence.inspectHistory(bars,calendar,asofMs,{adjustmentVerified:job.adjustmentVerified===true});
 if(!integrity.ok||bars.at(-1)?.date!==asof)return {ticker,asof,excluded:integrity.ok?'as-of bar unavailable':integrity.reason,flags:integrity.flags};
 // The live selector normally requires a validated intraday quote. This is an
 // explicitly labelled completed-close proxy, not a Finnhub quote observation.
 const ind=engine.indicators(bars,asofMs),spot=bars.at(-1).close;
 const quote={source:'Finnhub stock quote',price:spot,previousClose:spot,asOf:new Date(asofMs).toISOString()};
 const snapshots=Object.fromEntries(DTES.map(dte=>[dte,engine.technicalSnapshot({ticker,bars,ind,quote,historySource:'Alpaca IEX daily',inputs:{dte}},asofMs,policy)]));
 const ref=snapshots[7],atr=ref.technical.metrics.atr;
 if(!ref.canEvaluate||!(atr>0))return {ticker,asof,excluded:'production quality gate',flags:integrity.flags};
 const levels={};
 for(const side of SIDES){
  const list=ref.technical.rankedLevels[side]||[];
  levels[side]={};
  for(const tier of ['Immediate','Intermediate','Major structural']){
   const raw=tier==='Major structural'?list.find(z=>z.major):list.find(z=>z.tier===tier);
   const actual=copyZone(raw,side);
   if(!evidence.validZone(actual,spot,side)){levels[side][tier]=null;continue;}
   levels[side][tier]={engine:actual,placebo:evidence.placebo(actual,spot,atr,side,uniform(contract+'|'+ticker+'|'+asof+'|'+side+'|'+tier)),
    rawPivot:evidence.rawPivot(bars,spot,side),sma:evidence.movingAverage(bars,spot,side)};
  }
 }
 const strikes={};
 for(const dte of DTES){
  const s=snapshots[dte],actual=select(s),base=evidence.volatilityStrikes(spot,s.quantitative?.expectedMove);
  const qp=quant.snapshot(s,actual),bp=quant.snapshot(s,base);
  strikes[dte]={};
  for(const side of ['put','call'])strikes[dte][side]=TIERS.map((tier,i)=>{
   const entry=(x,p)=>x&&Number.isFinite(p)?{price:x.price,p,stage:x.stage??null}:null;
   return {tier,engine:entry(actual[side][i],qp?.[side]?.[i]),baseline:entry(base[side][i],bp?.[side]?.[i])};
  });
 }
 return {ticker,asof,spot,atr,quality:ref.quality.status,flags:integrity.flags,regime:ref.technical.metrics.trend,
  volatility:ref.quantitative.volatility,levels,strikes};
}
function scoreForecast(f,levelRows,strikeRows){
 const out={levels:[],strikes:[]};
 if(!f||f.excluded)return out;
 for(const side of SIDES)for(const [tier,z] of Object.entries(f.levels[side])){
  if(!z)continue;
  for(const [h,rows] of Object.entries(levelRows)){
   const r={ticker:f.ticker,day:f.asof,side,tier,horizon:Number(h),kind:z.engine.kind,type:z.engine.type,touches:z.engine.touches,strength:z.engine.strength,
    regime:f.regime,volatility:f.volatility};
   r.distances={};
   for(const k of ['engine','placebo','rawPivot','sma']){
    r[k]=evidence.classify(z[k],f.atr,rows);
    const v=z[k];r.distances[k]=v?Math.abs(f.spot-(side==='support'?v.high:v.low))/f.atr:null;
   }
   out.levels.push(r);
  }
 }
 for(const [h,rows] of Object.entries(strikeRows)){
  for(const side of ['put','call'])for(const item of f.strikes[h][side]){
   const r={ticker:f.ticker,day:f.asof,side,tier:item.tier,horizon:Number(h)};
   for(const k of ['engine','baseline']){
    const x=item[k],y=x&&evidence.strikeOutcome(x.price,side,f.spot,rows);
    r[k]=y?{...y,p:x.p,distance:Math.abs(x.price/f.spot-1),stage:x.stage}:null;
   }
   out.strikes.push(r);
  }
 }
 return out;
}
// Approximate separate symbol and calendar-block clustering of the pooled
// paired mean; report the larger standard error. Not release evidence.
function clustered(rows){
 const n=rows.length,mu=n?rows.reduce((s,r)=>s+r.delta,0)/n:0;
 const groups=axis=>{
  const m=new Map();
  for(const r of rows){const k=axis(r);m.set(k,(m.get(k)||0)+r.delta-mu);}
  return [...m.values()];
 };
 const se=a=>a.length<20?null:Math.sqrt(a.length/(a.length-1)*a.reduce((s,x)=>s+x*x,0))/(n||1);
 const symbols=groups(r=>r.ticker),blocks=groups(r=>Math.floor(Date.parse(r.day)/(35*DAY)));
 const a=se(symbols),b=se(blocks),radius=a!=null&&b!=null?2.1*Math.max(a,b):null;
 return {method:'approximate separate one-way cluster standard errors for pooled paired mean; larger SE, 2.1 multiplier; not formal two-way inference',
  symbols:symbols.length,blocks:blocks.length,interval:radius==null?null:[Math.max(-1,mu-radius),Math.min(1,mu+radius)]};
}
function summarize(scored){
 const levels={},strikes={};
 for(const r of scored.levels){const k=[r.horizon,r.side,r.tier].join('/');(levels[k]??=[]).push(r);}
 for(const r of scored.strikes){const k=[r.horizon,r.side,r.tier].join('/');(strikes[k]??=[]).push(r);}
 const l=Object.fromEntries(Object.entries(levels).map(([k,rows])=>[k,{
  engine:evidence.describeLevels(rows.map(r=>r.engine)),
  benchmarks:Object.fromEntries(['placebo','rawPivot','sma'].map(b=>{
   const paired=rows.filter(r=>r.engine!=null&&r[b]!=null).map(r=>({...r,delta:Number(r.engine==='held')-Number(r[b]==='held')}));
   return [b,{...evidence.pairedLevels(rows,'engine',b),uncertainty:clustered(paired)}];
  }))
 }]));
 const s=Object.fromEntries(Object.entries(strikes).map(([k,rows])=>[k,{engine:evidence.describeStrikes(rows.map(r=>r.engine)),volatilityOnly:evidence.describeStrikes(rows.map(r=>r.baseline)),paired:evidence.pairedStrikes(rows)}]));
 // Exploratory strength strata: selected levels only, not counterfactual
 // re-ranking. No learned multiplier is fitted or used in production.
 const strata={};
 for(const r of scored.levels){
  if(r.horizon!==5||r.tier!=='Immediate')continue;
  const strength=Number.isFinite(r.strength)?(r.strength<5?'below 5':r.strength<9?'5–9':'9 or higher'):'unknown';
  const key=[r.side,r.kind??'unknown',strength].join('/');
  (strata[key]??=[]).push(r);
 }
 const strengthDiagnostics=Object.fromEntries(Object.entries(strata).map(([k,rows])=>{
  const paired=rows.filter(r=>r.engine!=null&&r.placebo!=null);
  return [k,{...evidence.pairedLevels(paired,'engine','placebo'),status:paired.length>=100&&new Set(paired.map(r=>r.ticker)).size>=20?'Exploratory only':'Insufficient'}];
 }));
 return {protocol:'engine-evidence-v2',contract,releaseEligible:false,notes:[
  'Close-basis proxy using the exact active selector; no actual option contracts, premiums, early assignment, or profit estimates.',
  'Placebo preserves zone width and samples a predeclared 0.25 ATR distance bin. Exact-distance matching would reproduce the same zone.',
  'Raw pivot and moving average use completed historical bars only; missing comparisons are reported by paired counts.',
  'Hold per opportunity includes untested and unresolved observations. Conditional hold is descriptive, not proof of edge.',
  'Overlapping outcomes and correlated tickers limit inference. Approximate clustered intervals are descriptive only.',
  'No automatic calibration or promotion. Performance weighting requires independently frozen development and untouched forward validation.'
 ],levels:l,strikes:s,strengthDiagnostics};
}
function main(){
 const input=JSON.parse(fs.readFileSync(0,'utf8'));
 if(input.mode==='contract'){process.stdout.write(JSON.stringify({contract}));return;}
 if(input.mode==='forecast'){
  assert.ok(Array.isArray(input.jobs)&&input.jobs.length<=64);
  process.stdout.write(JSON.stringify({contract,forecasts:input.jobs.map(j=>forecast(j,input.policy))}));return;
 }
 if(input.mode==='scoreBatch'){
  assert.ok(Array.isArray(input.jobs)&&input.jobs.length<=64);
  const out={levels:[],strikes:[]};
  for(const j of input.jobs){const r=scoreForecast(j.forecast,j.levelRows||{},j.strikeRows||{});out.levels.push(...r.levels);out.strikes.push(...r.strikes);}
  process.stdout.write(JSON.stringify(out));return;
 }
 if(input.mode==='score'){
  process.stdout.write(JSON.stringify(scoreForecast(input.forecast,input.levelRows||{},input.strikeRows||{})));return;
 }
 if(input.mode==='summarize'){process.stdout.write(JSON.stringify(summarize(input.scored)));return;}
 throw Error('Unknown evidence replay mode');
}
if(require.main===module)main();
module.exports={contract,forecast,scoreForecast,summarize};
