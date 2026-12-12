'use strict';
// Offline only. Same production structural selector, same strikes for every probability model.
const fs=require('node:fs'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const E=require('../v9-engine-refactor'),Q=require('../quant-layer'),cal=require('../assets/js/exchange-calendar');
const R=require('./discontinuity-reference.cjs');
const D=[4,7,14,30],DAY=86400000;
const day=s=>Date.parse(s+'T00:00:00Z');
const valid=b=>b&&cal.session(b.date)===true&&[b.open,b.high,b.low,b.close,b.volume].every(Number.isFinite)&&b.low>0&&b.low<=Math.min(b.open,b.close)&&b.high>=Math.max(b.open,b.close)&&b.volume>=0;
function shock(a,b){return [b.open,b.close].some(x=>Math.abs(Math.log(x/a.close))>=Math.log(1.2)-1e-12);}
function adjacent(a,b,includeShocks=false){
 let next=day(a.date)+DAY;
 while(next<day(b.date)&&cal.session(new Date(next).toISOString().slice(0,10))===false)next+=DAY;
 return next===day(b.date)&&(includeShocks||!shock(a,b));
}
function run(panel,emit,{includeShocks=false,reference=null}={}){
 const seen=new Set(),stats={origins:0,excluded:0,brokenPaths:0,rows:0,abstained:0,missingGarch:0,shockRows:0,verifiedEvents:0,unverifiedEvents:0,trimmedOrigins:0,unverifiedFuturePaths:0,coverage:{},structure:{}};
 for(const {ticker,bars} of panel){
  assert(/^[A-Z][A-Z0-9.-]{0,14}$/.test(ticker)&&!seen.has(ticker)&&Array.isArray(bars)&&bars.length>=220);
  seen.add(ticker);assert(bars.every((b,i)=>valid(b)&&(!i||b.date>bars[i-1].date)));
  const events=reference?R.index(bars,reference.reference[ticker]||[]):null;
  const verified=events?[...events.values()].filter(e=>e.verified).length:0;
  const unverified=events?events.size-verified:0;
  stats.verifiedEvents+=verified;stats.unverifiedEvents+=unverified;
  const coverage=stats.coverage[ticker]={eligible:0,excluded:0,rows:0,verifiedEvents:verified,unverifiedEvents:unverified,trimmed:0,reasons:{}};
  for(let i=199;i<bars.length-1;i++){
   const origin=bars[i].date,now=cal.closeTime(origin);let past=bars.slice(Math.max(0,i-749),i+1);
   coverage.eligible++;
   const checked=events?R.history(E,past,now,ticker,events):{past,problem:E.historyProblem(past,now,ticker,'IEX',null)};
   if(checked.problem){stats.excluded++;coverage.excluded++;coverage.reasons[checked.problem]=(coverage.reasons[checked.problem]||0)+1;continue;}
   past=checked.past;
   if(checked.trimmed){stats.trimmedOrigins++;coverage.trimmed++;}
   const ind=E.indicators(past,now),spot=bars[i].close,atr=ind.atr;
   if(!(atr>0)){stats.excluded++;coverage.excluded++;continue;}
   const {levels,pool}=E.structuralMap(ind,past,spot,now),v=E.volatilityProfile(past);
   if(!v){stats.excluded++;coverage.excluded++;continue;}
   stats.origins++;
   const returns=past.slice(1).map((b,j)=>Math.log(b.close/past[j].close));
   const g=Q.fitGarch(returns),future=[];let shocked=false;
   for(let j=i+1;j<bars.length;j++){
    const b=bars[j],d=(day(b.date)-day(origin))/DAY;
    if(d>30)break;
    const isShock=shock(bars[j-1],b);
    if(events&&isShock&&!events.get(b.date)?.verified){stats.unverifiedFuturePaths++;stats.brokenPaths++;break;}
    if(!adjacent(bars[j-1],b,events?true:includeShocks)){stats.brokenPaths++;break;}
    shocked=shocked||shock(bars[j-1],b);
    future.push(b);
    if(future.length===5)for(const side of ['support','resistance']){
     const z=levels[side]?.find(x=>x.tier==='Immediate');
     if(!z)continue;
     const o=E.outcome(z,side,future,atr);
     if(!o)continue;
     const a=stats.structure[side]??={eligible:0,contact:0,gap:0,resolved:0,reaction:0};
     a.eligible++;if(o.event==='contact')a.contact++;if(o.event==='gap-through')a.gap++;
     if(o.reaction!==null){a.resolved++;if(o.reaction)a.reaction++;}
    }
    if(!D.includes(d))continue;
    const dist=E.distribution(spot,v,d);
    if(!dist){stats.abstained++;continue;}
    const strikes=E.strikeCandidates({matched:true,spot,quote:{basis:'historical reference'},inputs:{dte:d},quality:{status:'Limited'},quantitative:{expectedMove:dist.expectedMove},technical:{rankedLevels:levels,metrics:{atr}}},pool);
    const gv=Q.forecast(g,future.length),flat=v.windows[20]**2*d/365;
    for(const side of ['put','call'])for(let tier=0;tier<3;tier++){
     const k=strikes[side][tier]?.price;if(!(k>0)){stats.abstained++;continue;}
     const p=Q.terminalOTM(spot,k,dist.variance,side),q=Q.terminalOTM(spot,k,gv,side),f=Q.terminalOTM(spot,k,flat,side);
     if(!Number.isFinite(p)||!Number.isFinite(f)){stats.abstained++;continue;}
     if(q===null)stats.missingGarch++;
     emit({ticker,date:origin,end:b.date,dte:d,side,tier,y:+(side==='put'?b.close>k:b.close<k),p,g:q,flat:f,shocked,trimmed:!!checked.trimmed});stats.rows++;coverage.rows++;if(shocked)stats.shockRows++;
    }
   }
  }
  console.error('Completed',ticker,'cumulative rows',stats.rows);
 }
 return stats;
}
module.exports={run,adjacent};
if(require.main===module){
 const raw=fs.readFileSync(process.argv[2]);const fd=fs.openSync(process.argv[3],'wx',0o600);
 try{const includeShocks=process.argv.includes('--include-shocks');
 const refArg=process.argv.find(a=>a.startsWith('--reference='));
 const reference=refArg?R.load(raw,JSON.parse(fs.readFileSync(refArg.slice(12)))):null;
 if(reference&&includeShocks)throw Error('Choose verified reference or unverified shock sensitivity, not both');
 const stats=run(JSON.parse(raw),r=>fs.writeSync(fd,JSON.stringify(r)+'\n'),{includeShocks,reference});
 console.log(JSON.stringify({inputSHA256:crypto.createHash('sha256').update(raw).digest('hex'),includeShocks,referenceStatus:reference?.status??null,stats}));}
 finally{fs.closeSync(fd);}
}
