'use strict';
// Conservative action-separated replay. Never bridge a quarantined price-basis boundary.
const fs=require('node:fs'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const E=require('../v9-engine-refactor'),cal=require('../assets/js/exchange-calendar');
const Q=require('../quant-layer'),R=require('./discontinuity-reference.cjs');
const C=require('./candidate-distributions.cjs');
const {adjacent}=require('./predictive-replay.cjs');
const DAY=86400000,D=[1,4,7,14,30,60,90],day=d=>Date.parse(d+'T00:00:00Z');
const date=t=>new Date(t).toISOString().slice(0,10);
function horizons(origin){
 const out={};let h=0;
 for(let d=1;d<=90;d++){
  const end=date(day(origin)+d*DAY),session=cal.session(end);
  if(session===null)break;
  if(session){h++;if(D.includes(d))out[d]={end,h};}
 }
 return out;
}
function run(panel,ref,audit,emit){
 const stats={scheduled:0,accepted:0,excluded:{},unknownOutcomes:0,actionCrossingOutcomes:0,actionWarmupExcluded:0,rows:0,fallback:{},coverage:{},structuralRows:0};
 for(const {ticker,bars} of panel){
  const events=R.index(bars,ref.reference[ticker]||[]);
  assert(Object.hasOwn(audit.boundaries,ticker));
  const boundaries=Object.keys(audit.boundaries[ticker]).sort();
  const actionIndices=boundaries.map(d=>bars.findIndex(b=>b.date===d));
  assert(actionIndices.every(i=>i>=0));
  let segmentStart=0,actionPointer=0;
  assert(bars.length>=220&&bars.every((b,i)=>cal.session(b.date)===true&&(!i||b.date>bars[i-1].date)&&[b.open,b.high,b.low,b.close,b.volume].every(Number.isFinite)&&b.low>0&&b.low<=Math.min(b.open,b.close)&&b.high>=Math.max(b.open,b.close)&&b.volume>=0));
  const cv=stats.coverage[ticker]={scheduled:0,accepted:0,rows:0};
  for(let i=199;i<bars.length-1;i++){
   const origin=bars[i].date,now=cal.closeTime(origin);
   while(actionPointer<actionIndices.length&&actionIndices[actionPointer]<=i){segmentStart=actionIndices[actionPointer++];}
   if(origin<'2024-01-01')continue;

   cv.scheduled++;stats.scheduled++;
   if(i-segmentStart+1<200){stats.actionWarmupExcluded++;continue;}
   const checked=R.history(E,bars.slice(Math.max(segmentStart,i-749),i+1),now,ticker,events);
   if(checked.problem){stats.excluded[checked.problem]=(stats.excluded[checked.problem]||0)+1;continue;}
   const past=checked.past,spot=past.at(-1).close,ind=E.indicators(past,now),atr=ind.atr;
   if(!(atr>0)){stats.excluded.indicators=(stats.excluded.indicators||0)+1;continue;}
   const {levels,pool}=E.structuralMap(ind,past,spot,now),v=E.volatilityProfile(past);
   const hs=horizons(origin),targets=Object.values(hs).map(x=>x.h);
   if(!targets.length)continue;
   // Candidate calculation happens before any future bar is read.
   const returns=past.slice(1).map((b,j)=>Math.log(b.close/past[j].close));
   const g=C.fit(returns),forecasts={};
   for(const d of D){
    if(!hs[d])continue;
    const dist=E.distribution(spot,v,d);if(!dist)continue;
    const strikes=E.strikeCandidates({matched:true,spot,quote:{basis:'historical reference'},inputs:{dte:d},quality:{status:'Limited'},quantitative:{expectedMove:dist.expectedMove},technical:{rankedLevels:levels,metrics:{atr}}},pool);
    const gv=C.integrated(g,hs[d].h);
    const anchor={baseline:Q.cdf(Math.sqrt(dist.variance)/2),garch:gv?Q.cdf(Math.sqrt(gv)/2):Q.cdf(Math.sqrt(dist.variance)/2)};
    forecasts[d]=[];
    for(const side of ['put'])for(let tier=0;tier<3;tier++){
     const k=strikes[side][tier]?.price;if(!(k>0))continue;
     const b=Q.terminalOTM(spot,k,dist.variance,side),p=gv?Q.terminalOTM(spot,k,gv,side):b;
     assert(k<=spot&&Number.isFinite(b)&&Number.isFinite(p));
     forecasts[d].push({side,tier,k,p:{baseline:b,garch:p},anchor,fallback:gv?[]:['garch']});
    }
   }
   cv.accepted++;stats.accepted++;
   let future=[],shocked=false;
   const endIndex=new Map();
   for(let j=i+1;j<bars.length&&day(bars[j].date)-day(origin)<=90*DAY;j++){
    const b=bars[j];
    if(Object.hasOwn(audit.boundaries[ticker],b.date))break;
    const shock=R.shock(bars[j-1],b);
    if(!adjacent(bars[j-1],b,true)||(shock&&!events.get(b.date)?.verified))break;
    shocked||=shock;future.push(b);endIndex.set(b.date,{b,shocked});
   }
   for(const d of D){
    const target=hs[d];if(!target||target.end>bars.at(-1).date)continue;
    if(boundaries.some(b=>origin<b&&b<=target.end)){stats.actionCrossingOutcomes++;continue;}
    const actual=endIndex.get(target.end);
    if(!actual){stats.unknownOutcomes++;continue;}
    for(const f of forecasts[d]||[]){
     for(const m of f.fallback)stats.fallback[m]=(stats.fallback[m]||0)+1;
     emit({ticker,date:origin,end:target.end,dte:d,side:f.side,tier:f.tier,k:f.k,
       y:+(f.side==='put'?actual.b.close>f.k:actual.b.close<f.k),p:f.p,anchor:f.anchor,spot,terminal:actual.b.close,shocked:actual.shocked,trimmed:checked.trimmed});
     stats.rows++;cv.rows++;
    }
   }

  }
  console.error(ticker,JSON.stringify(cv));
 }
 return stats;
}
if(require.main===module){
 const raw=fs.readFileSync(process.argv[2]),ref=R.load(raw,JSON.parse(fs.readFileSync(process.argv[3])));
 const audit=JSON.parse(fs.readFileSync(process.argv[4]));
 assert(audit.schema===1&&audit.primarySHA256===crypto.createHash('sha256').update(raw).digest('hex'));
 assert.deepEqual(Object.keys(audit.boundaries).sort(),JSON.parse(raw).map(x=>x.ticker).sort());
 const a=fs.openSync(process.argv[5],'wx',0o600);
 try{const stats=run(JSON.parse(raw),ref,audit,r=>fs.writeSync(a,JSON.stringify(r)+'\n'));
 console.log(JSON.stringify({inputSHA256:crypto.createHash('sha256').update(raw).digest('hex'),referenceStatus:ref.status,originStride:1,simulationPaths:0,experiment:'frozen-downside-stress-validation',stats}));}
 finally{fs.closeSync(a);}
}
module.exports={horizons,run};
