'use strict';
// Development-only close-origin study. Never treats a daily close as an observed live quote.
const fs=require('node:fs'),cp=require('node:child_process'),path=require('node:path'),vm=require('node:vm');
const {createHash}=require('node:crypto'),assert=require('node:assert/strict');
const E=require('../v9-engine-refactor'),Q=require('../quant-layer'),cal=require('../assets/js/exchange-calendar');
const frozen='b314eab95664367732c006e6192947868d2c2a24';
const read=p=>cp.execFileSync('git',['show',frozen+':'+p],{cwd:path.resolve(__dirname,'..'),encoding:'utf8',maxBuffer:4e6});
const ctx=vm.createContext({});
for(const p of ['calibration/collector/policies.js','v9-engine-refactor.js','calibration/collector/selector-v3.cjs']){
 vm.runInContext(read(p).replace(/module.exports\s*=\s*dpStrikeCandidates;?/,'globalThis.select=dpStrikeCandidates;'),ctx);
}
const old=ctx.DPV9,hash=x=>createHash('sha256').update(x).digest('hex');
const day=86400000;
function atClose(bars,ticker){
 const last=bars.at(-1),now=cal.closeTime(last.date),spot=last.close;
 if(!now||E.historyProblem(bars,now,ticker,'IEX',null))return null;
 const ind=E.indicators(bars,now),atr=ind.atr;
 if(!(atr>0))return null;
 const {levels,pool}=E.structuralMap(ind,bars,spot,now),previous=old.rankedTechnicalLevels(ind,bars,spot,now);
 return {previous,levels,pool,spot,atr,profile:E.volatilityProfile(bars)};
}
function select(f,dte){
 const {previous,levels,pool,spot,atr,profile:v}=f;
 const oldVol=dte<=10?v.short:dte<=30?v.baseline:v.long;
 const prior=oldVol**2*dte/365,dist=E.distribution(spot,v,dte);
 if(!dist||!(prior>0))return null;
 // The marker enables the pure price selector on a historical reference only.
 const reference=(zones,move)=>({matched:true,spot,quote:{basis:'historical reference'},
  inputs:{dte},quality:{status:'Limited'},quantitative:{expectedMove:move},
  technical:{rankedLevels:zones,metrics:{atr}}});
 return {prior,current:dist.variance,flat:v.windows[20]**2*dte/365,
  before:ctx.select(reference(previous,spot*Math.sqrt(prior))),
  after:E.strikeCandidates(reference(levels,dist.expectedMove),pool)};
}
function evaluate(f,p,future){
 const terminal=future.at(-1).close,{spot,atr}=f;
 const max=Math.max(...future.map(b=>b.high)),min=Math.min(...future.map(b=>b.low));
 const rows=[],bands=[];
 for(const model of ['prior','current','flat']){
  const {lower,upper}=Q.band(spot,p[model]);
  bands.push({model,covered:terminal>=lower&&terminal<=upper,width:(upper-lower)/spot,
   intervalLoss:(upper-lower+2/.31731050786291415*Math.max(0,lower-terminal,terminal-upper))/spot});
 }
 for(const side of ['put','call'])for(let tier=0;tier<3;tier++){
  const put=side==='put';
  const outcome=k=>{
   if(!(k>0))return null;
   const y=+(put?terminal>k:terminal<k),exc=put?k-min:max-k;
   const models={};
   for(const model of ['prior','current','flat']){
    const prob=Q.terminalOTM(spot,k,p[model],side);
    assert(Number.isFinite(prob));models[model]={prob,brier:(prob-y)**2};
   }
   return {k,y,tie:k===terminal,touch:exc>=0,penetration:Math.max(0,exc/atr),distance:Math.abs(k-spot)/atr,models};
  };
  rows.push({side,tier,previous:outcome(p.before[side][tier]?.price),unified:outcome(p.after[side][tier]?.price),
   blind:outcome(spot*(1+(put?-1:1)*[1.5,1,.5][tier]*Math.sqrt(p.current)))});
 }
 return {rows,bands};
}
function structure(f,past,future,key){
 const {previous,levels,spot,atr}=f,results=[];
 for(const side of ['support','resistance']){
  const support=side==='support',field=support?'low':'high';
  const pivots=past.slice(2,-2).map((b,j)=>({k:b[field],w:past.slice(j,j+5).map(x=>x[field])}))
   .filter(({k,w})=>support?k<spot&&k===Math.min(...w)&&Math.max(...w)>k:k>spot&&k===Math.max(...w)&&Math.min(...w)<k)
   .sort((a,b)=>Math.abs(a.k-spot)-Math.abs(b.k-spot));
  const k=pivots[0]?.k;
  const sets={previous:previous[side]||[],unified:levels[side]||[],pivot:k?[{low:k,high:k,tier:'Immediate'}]:[]};
  const z=sets.unified[0];
  if(z){
   const step=.25*atr,bin=Math.floor(z.distance/step),width=z.high-z.low;
   const u=(parseInt(hash(key+side).slice(0,8),16)+.5)/2**32;
   const dist=(bin+u)*step,low=support?spot-dist-width:spot+dist;
   if(low>0)sets.placebo=[{low,high:low+width,tier:'Immediate'}];
  }
  for(const [model,zones] of Object.entries(sets))for(const zone of zones){
   results.push({model,side,tier:zone.tier,kind:zone.kind,low:zone.low,high:zone.high,
    ...E.outcome(zone,side,future,atr)});
  }
 }
 return results;
}
function replay(panel,emit){
 const tickers=new Set(),stats={origins:0,excluded:0,missing:0,paired:0,oldLoss:0,newLoss:0,flatLoss:0,changed:0};
 const counts={};
 for(const {ticker,bars} of panel){
  assert(/^[A-Z][A-Z0-9.-]{0,14}$/.test(ticker)&&!tickers.has(ticker)&&Array.isArray(bars));tickers.add(ticker);
  assert(bars.length>=220&&bars.every((b,i)=>cal.session(b.date)&&(!i||b.date>bars[i-1].date)&&
   [b.open,b.close,b.high,b.low,b.volume].every(Number.isFinite)&&b.low>0&&b.low<=Math.min(b.open,b.close)&&b.high>=Math.max(b.open,b.close)&&b.volume>=0));
  // One origin per five sessions. Retain the full panel of symbols for date-block inference.
  for(let i=199;i+20<bars.length;i+=5){
   const past=bars.slice(Math.max(0,i-749),i+1),date=bars[i].date,key=ticker+'/'+date;
   const f=atClose(past,ticker);
   if(!f){stats.excluded++;emit({ticker,date,excluded:true});continue;}
   stats.origins++;
   const future=[];
   for(let j=i+1;j<bars.length;j++){
    const b=bars[j],dte=(Date.parse(b.date)-Date.parse(date))/day;
    if(dte>90)break;
    let next=Date.parse(bars[j-1].date)+day;
    while(next<Date.parse(b.date)&&cal.session(new Date(next).toISOString().slice(0,10))===false)next+=day;
    const prev=bars[j-1].close;
    if(next!==Date.parse(b.date)||[b.open,b.close].some(v=>Math.abs(Math.log(v/prev))>=Math.log(1.2)-1e-12)){
     stats.missing++;emit({ticker,date,incompleteFrom:dte});break;
    }
    future.push(b);
    if([1,5,10,20].includes(future.length)){
     const levels=structure(f,past,future,key);
     if(future.length===5)for(const x of levels.filter(z=>z.tier==='Immediate')){
      const t=counts[x.model]??={contacts:0,resolved:0,reactions:0,gaps:0,breaks:0};
      if(x.event==='gap-through')t.gaps++;
      if(x.event==='contact'){t.contacts++;if(!x.held)t.breaks++;if(x.reaction!==null){t.resolved++;if(x.reaction)t.reactions++;}}
     }
     const ranges={};
     for(const [model,map] of [['previous',f.previous],['unified',f.levels]])for(const tier of ['Immediate','Intermediate']){
      const band=E.bracket(map,f.spot,tier);
      ranges[model+tier]=band?{width:(band.high-band.low)/f.spot,contained:b.close>=band.low&&b.close<=band.high,
       path:future.every(x=>x.low>=band.low&&x.high<=band.high)}:null;
     }
     emit({ticker,date,end:b.date,sessions:future.length,levels,ranges});
    }
    const p=select(f,dte);
    if(!p)continue;
    const result=evaluate(f,p,future);
    for(const row of result.rows)if(row.previous&&dte>10){
     stats.paired++;stats.oldLoss+=row.previous.models.prior.brier;
     stats.newLoss+=row.previous.models.current.brier;stats.flatLoss+=row.previous.models.flat.brier;
     if(row.previous.k!==row.unified?.k)stats.changed++;
    }
    emit({ticker,date,end:b.date,dte,...result});
   }
  }
 }
 if(stats.paired)for(const k of ['oldLoss','newLoss','flatLoss'])stats[k]=+(stats[k]/stats.paired).toFixed(6);
 return {stats,counts};
}
module.exports={replay};
if(require.main===module){
 const raw=fs.readFileSync(process.argv[2]),out=process.argv[3]?fs.openSync(process.argv[3],'wx',0o600):null;
 const result=replay(JSON.parse(raw),row=>{if(out!==null)fs.writeSync(out,JSON.stringify(row)+'\n');});
 if(out!==null)fs.closeSync(out);
 console.log('Development only. Close-origin, IEX, 11–90 calendar day fixed-strike Brier and five-session structural outcomes.');
 console.log('Input SHA256',hash(raw));
 console.log(JSON.stringify(result));
}
