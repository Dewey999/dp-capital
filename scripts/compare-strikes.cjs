// Offline replay. Supply a directory of SYMBOL.json Yahoo chart responses.
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process'),vm=require('node:vm'),assert=require('node:assert/strict');
const calendar=global.dpExchange=require('../assets/js/exchange-calendar.js');
const engine=require('../v9-engine-refactor.js');
const prior={DPV9:{}};
vm.runInNewContext(cp.execFileSync('git',['show','8b11d42f5a1ed789fa1dae5cac82519a4625ca30:engine-src/strike-selector.js'],{encoding:'utf8'}),prior);
const groups={},skipped={};
for(const ticker of ['SPY','NVDA','TSLA','COIN']){
 const data=JSON.parse(fs.readFileSync(path.join(process.argv[2],ticker+'.json'))).chart.result[0];
 assert.equal(data.meta.symbol,ticker);
 const q=data.indicators.quote[0];
 const rows=data.timestamp.map((t,i)=>({date:new Date(t*1000).toISOString().slice(0,10),open:q.open[i],high:q.high[i],low:q.low[i],close:q.close[i],volume:q.volume[i]}));
 const closes=new Map(rows.map(b=>[b.date,b.close]));
 for(let i=249;i<rows.length;i++){
  const {date,close:spot}=rows[i],now=Date.parse(date+'T22:00:00Z');
  if(date<'2024-01-01'||date>'2025-12-31'||new Date(now).getUTCDay()!==1)continue;
  const bars=rows.slice(i-249,i+1),issue=engine.historyProblem(bars,now,ticker,'Yahoo');
  if(issue){skipped[issue]=(skipped[issue]||0)+1;continue;}
  const ind=engine.indicators(bars,now),{pool}=engine.structuralMap(ind,bars,spot,now),profile=engine.volatilityProfile(bars);
  for(const dte of [1,4,7,11,14,30]){
   const horizon=engine.completedStrikeHorizon(now,dte,date);
   const end=closes.get(horizon?.expirationDate);
   if(!end||horizon.expirationDate>'2025-12-31')continue;
   const s={spot,matched:true,quality:{status:'Limited'},technical:{metrics:{atr:ind.atr}},inputs:{dte},strikeBasis:'completed-close',canEvaluate:true,horizon,quantitative:engine.distribution(spot,profile,horizon.modelDays)};
   if(!s.quantitative)continue;
   const a=prior.DPV9.strikeCandidates(s,pool),b=engine.strikeCandidates(s,pool);
   for(const side of ['put','call'])for(let j=0;j<3;j++){
    const pair=[a[side][j],b[side][j]];
    for(const key of [side+j,ticker,'DTE'+dte,'all']){
     const g=groups[key]??={total:0,paired:0,available:[0,0],distance:[0,0],beyond:[0,0],structural:[0,0]};
     g.total++;
     pair.forEach((x,k)=>{if(x)g.available[k]++});
     if(!pair.every(Boolean))continue;
     g.paired++;
     pair.forEach((x,k)=>{
      g.distance[k]+=Math.abs(x.pct);
      g.beyond[k]+=Number(side==='put'?end<x.price:end>x.price);
      g.structural[k]+=Number(x.stage<=2);
     });
    }
   }
  }
 }
}
assert.ok(groups.all?.paired);
console.log('Skipped Monday histories',skipped);
for(const [key,g] of Object.entries(groups)){
 const means=g.distance.map(x=>(x/g.paired).toFixed(2));
 const pct=arr=>arr.map(x=>(100*x/g.paired).toFixed(1));
 console.log(key,g.total,g.paired,g.available.join('/'),means.join('/'),pct(g.beyond).join('/'),pct(g.structural).join('/'));
}
