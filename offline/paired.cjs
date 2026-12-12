'use strict';
// Compare probabilities at identical production strikes. No model sees outcome bars.
const fs=require('fs'), assert=require('assert/strict'),crypto=require('crypto');
const E=require('../v9-engine-refactor'),cal=require('../assets/js/exchange-calendar');
const C=require('./call-distributions.cjs'),V=require('./candidate-distributions.cjs');
const R=require('./discontinuity-reference.cjs'),{horizons}=require('./stress-replay.cjs');
const {adjacent}=require('./predictive-replay.cjs');
const [file,other,actions,only]=process.argv.slice(2);
const extended=process.argv[6]==='extension';
const raw=fs.readFileSync(file),panel=JSON.parse(raw),audit=JSON.parse(fs.readFileSync(actions));
const digest=b=>crypto.createHash('sha256').update(b).digest('hex');
const secondary=fs.readFileSync(other),publicTest=extended&&audit.source==='US-adjusted',pub=audit.source==='Pubmarks'||publicTest;
assert(audit.schema===1&&audit.primarySHA256===digest(raw));
if(pub)assert(audit.secondarySHA256===digest(secondary));
const ref=pub?JSON.parse(secondary):R.load(raw,JSON.parse(secondary)).reference;
assert.deepEqual(Object.keys(audit.boundaries).sort(),panel.map(x=>x.ticker).sort());
for(const {ticker,bars} of panel){
 if(only&&ticker!==only)continue;
 assert(bars.every((b,i)=>cal.session(b.date)&&(!i||b.date>bars[i-1].date)&&
  [b.open,b.high,b.low,b.close,b.volume].every(Number.isFinite)&&b.volume>=0&&
  b.low>0&&b.low<=Math.min(b.open,b.close)&&b.high>=Math.max(b.open,b.close)));
 const ev=R.index(bars,ref[ticker]||[]),cuts=audit.boundaries[ticker];
 assert(Object.keys(cuts).every(d=>bars.some(b=>b.date===d)));
 const stats={ticker,scheduled:0,used:0,unknown:0,missing:0,rows:0,events:[...ev].map(([d,e])=>[d,e.verified])};
 let start=0;
 for(let i=1;i<bars.length-1;i++){
  const date=bars[i].date;
  if(cuts[date]||((!extended||pub)&&!adjacent(bars[i-1],bars[i],true)))start=i;
  if((!extended||pub)&&ev.get(date)?.verified===false)start=i+1;
  if(date<(publicTest?'2025-01-01':'2024-01-01'))continue;
  stats.scheduled++;
  if(i-start<199)continue;
  let past=bars.slice(Math.max(start,i-749),i+1),now=cal.closeTime(date),spot=bars[i].close;
  if(extended&&!pub){
   const checked=R.history(E,past,now,ticker,ev);
   if(checked.problem){stats[checked.problem]=(stats[checked.problem]||0)+1;continue;}
   past=checked.past;
  }
  const feed=pub?audit.source:'IEX',proof={symbol:ticker,feed,adjustmentBasis:'split',verified:true,
    basisId:audit.primarySHA256,lastSession:date,lastClose:spot,corroboration:{}};
  for(const [d,e] of ev)if(e.verified&&d<=date)proof.corroboration[d]=e;
  const problem=E.historyProblem(past,now,ticker,feed,proof);
  if(problem){stats[problem]=(stats[problem]||0)+1;continue;}
  const ind=E.indicators(past,now),atr=ind.atr;
  assert(atr>0);
  const {levels,pool}=E.structuralMap(ind,past,spot,now),v=E.volatilityProfile(past);
  const hs=horizons(date),c=C.prepare(past,Object.values(hs).map(t=>t.h),ticker+'/'+date,extended?0:1024);
  const gjr=extended?V.fit(c.r,true):null;
  const sr=['support','resistance'].map(s=>levels[s]?.[0]?.value??null);
  const forecasts=[];
  for(const [day,{end,h}] of Object.entries(hs)){
   const dte=+day,dist=E.distribution(spot,v,dte);
   if(!dist){stats.missing++;continue;}
   const strikes=E.strikeCandidates({matched:true,spot,quote:{basis:'historical reference'},inputs:{dte},quality:{status:'Limited'},quantitative:{expectedMove:dist.expectedMove},technical:{rankedLevels:levels,metrics:{atr}}},pool);
   const ds=C.distributions(c,h,dist.variance),a=C.predictions(ds,spot,spot,'call');
   const rv=extended?null:V.har(c.r.map(x=>Math.max(1e-10,x*x)),c.r,h);
   for(const side of ['call','put'])for(let tier=0;tier<3;tier++){
    const k=strikes[side][tier]?.price;
    if(!(k>0)){stats.missing++;continue;}
    assert(side==='call'?k>=spot:k<=spot);
    const {p}=C.predictions(ds,spot,k,side);
    if(extended){
     const variance=V.integrated(gjr,h);
     if(!variance)throw Error('Missing GJR estimate');
     p.gjr=C.normal(variance,-variance/2)(Math.log(k/spot));
     forecasts.push({ticker,date,end,h,dte,side,tier,spot,k,i,n:past.length,
       harFallback:a.fallback.includes('har'),anchor:{garch:a.p.garch,har:a.p.har},
       p:{baseline:p.baseline,garch:p.garch,har:p.har,gjr:p.gjr,switch:p[dte<=7?'splice_shrink':'splice_base']}});
     continue;
    }
    forecasts.push({ticker,date,end,h,dte,side,tier,spot,k,atr,sr,i,n:past.length,
     rv:rv||dist.variance,rvFallback:!rv,harFallback:a.fallback.includes('har'),
     anchor:{garch:a.p.garch,har:a.p.har},p:{baseline:p.baseline,garch:p.garch,har:p.har,fhs:p.har_fhs,
     switch:p[dte<=7?'splice_shrink':'splice_base']}});
   }
  }
  stats.used++;
  for(const f of forecasts){
   if(f.end>bars.at(-1).date)continue;
   const path=bars.slice(i+1,i+1+f.h);
   if(path.at(-1)?.date!==f.end||path.some((b,j)=>cuts[b.date]||!adjacent(bars[i+j],b,true)||ev.get(b.date)?.verified===false)){stats.unknown++;continue;}
   const terminal=path.at(-1).close;
   const events=path.filter(b=>ev.has(b.date)).map(b=>b.date);
   console.log(JSON.stringify({...f,terminal,events,y:+(f.side==='call'?terminal<f.k:terminal>f.k)}));stats.rows++;
  }
 }
 console.error(JSON.stringify(stats));
}
