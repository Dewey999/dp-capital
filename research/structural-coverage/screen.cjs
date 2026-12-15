'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const C=global.dpExchange=require('../../assets/js/exchange-calendar');
const E=require('../../v9-engine-refactor'),{extendedSelector,referenceGrid,merged,verify,TIERS}=require('./candidate.cjs');
const recoverExtended=extendedSelector(E),panel=JSON.parse(fs.readFileSync(process.argv[2]));
const step=Number(process.argv[3]||23);
const exp=C.expectedCompleted,inspect=C.inspectRecent,calendarCache=new Map(),dcache=new Map();
C.expectedCompleted=(now,n=61)=>{const k=now+'|'+n;if(!calendarCache.has(k))calendarCache.set(k,exp(now,n));return calendarCache.get(k);};
C.inspectRecent=(bars,now,count)=>{if(count!==bars.length)return inspect(bars,now,count);const dates=C.expectedCompleted(now,count);return dates&&dates.length===bars.length&&bars.every((b,i)=>b.date===dates[i])?{ok:true}:{ok:false,reason:'Exact session sequence unavailable'};};
const groups={all:{},extremes:{},support:{},resistance:{}};
const fresh=()=>({slots:0,phase4:0,extended:0,withEstimates:0,historicalAdded:0,estimatesAdded:0,contactsHistorical:0,holdsHistorical:0,contactsEstimate:0,holdsEstimate:0});
for(const k of Object.keys(groups))for(const t of ['all',...TIERS])groups[k][t]=fresh();
let origins=0,excluded=0,existing=0,complete=0,complete4=0,completeExtended=0,invalidGrid=0;
const tickerResults={},out=[];
const valid=f=>f.every(x=>[x.open,x.high,x.low,x.close,x.volume].every(Number.isFinite)&&x.low>0&&x.low<=Math.min(x.open,x.close)&&x.high>=Math.max(x.open,x.close)&&x.volume>=0);
for(const [ticker,rows] of Object.entries(panel))for(let i=179;i<rows.length-20;i++){
 if(i%step!==Math.floor(step/2)||rows[i].date<'2024')continue;
 const b=rows.slice(Math.max(0,i-749),i+1),date=b.at(-1).date,now=C.closeTime(date)+1000;
 if(E.historyProblem(b,now,ticker,'SIP',null)){excluded++;continue;}
 const ind=E.indicators(b,now),p=ind.price,a=ind.atr;if(!Number.isFinite(a)||a<=0)continue;
 const f=rows.slice(i+1,i+21),key=date+'|'+f.at(-1).date;
 if(!dcache.has(key))dcache.set(key,C.expectedCompleted(C.closeTime(f.at(-1).date),21)?.join());
 if(dcache.get(key)!==[date,...f.map(x=>x.date)].join()||!valid(f))continue;origins++;
 const analytical=E.structuralMap(ind,b,p,now),frozen=JSON.stringify(analytical),base=E.displayStructuralRecovery(ind,b,p,analytical.levels),
  recovered=recoverExtended(ind,b,p,base),estimates=referenceGrid(p,a,recovered),display=merged(recovered,estimates);
 verify(p,base,recovered);verify(p,recovered,display);
 for(const z of Object.values(recovered).flat())if(z.recovered){assert(z.evidencePoints.length);assert(z.evidencePoints.every(pt=>b[pt.index][pt.field]===pt.price));}
 assert.equal(JSON.stringify(analytical),frozen);
 const tr=tickerResults[ticker]??=(fresh());
 const n=m=>Object.values(m).flat().length;
 complete4+=+(n(base)===8);completeExtended+=+(n(recovered)===8);complete+=+(n(display)===8);
 for(const side of ['support','resistance']){
 const d=side==='support'?-1:1,edge=side==='support'?p<=Math.min(...b.slice(-180).map(x=>x.low))+a:p>=Math.max(...b.slice(-180).map(x=>x.high))-a;
 const score=z=>{if(!z)return null;const e=d<0?z.high:z.low;if(e<=0||d*(e-p)<=0)return null;const fixed=d<0?{high:e,low:Math.max(e-.04*a,e*.01)}:{low:e,high:e+.04*a},r=E.outcome(fixed,side,f,a);return {contact:+(r.event==='contact'),hold:+(r.event==='contact'&&r.held),distance:d*(e-p)/a};};
 for(const tier of TIERS){
  const get=m=>m[side].find(z=>z.tier===tier);
  const z=get(base),h=get(recovered),e=get(display),addedHist=!z&&h,addedEst=!h&&e;existing+=+!!z;
  const x=addedHist?score(h):null,y=addedEst?score(e):null;
  for(const g of [groups.all,groups[side],...(edge?[groups.extremes]:[])])for(const r of [g.all,g[tier]]){r.slots++;r.phase4+=+!!z;r.extended+=+!!h;r.withEstimates+=+!!e;r.historicalAdded+=+!!addedHist;r.estimatesAdded+=+!!addedEst;r.contactsHistorical+=x?.contact||0;r.holdsHistorical+=x?.hold||0;r.contactsEstimate+=y?.contact||0;r.holdsEstimate+=y?.hold||0;}
  tr.slots++;tr.phase4+=+!!z;tr.extended+=+!!h;tr.withEstimates+=+!!e;tr.historicalAdded+=+!!addedHist;tr.estimatesAdded+=+!!addedEst;
  if(addedHist||addedEst||!e)out.push({ticker,date,side,tier,reference:addedHist?'historical':addedEst?'estimate':'none',score:x||y});
 }
 }
}
const result={step,origins,excluded,existing,complete4,completeExtended,complete,groups,tickerResults,rows:out};
fs.writeFileSync(process.argv[4]||'archive-screen.json',JSON.stringify(result),{mode:0o600,flag:'wx'});
console.log(JSON.stringify({origins,excluded,existing,complete4,completeExtended,complete,all:groups.all.all,extremes:groups.extremes.all},null,2));
