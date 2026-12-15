'use strict';
// Research only. Imports no browser services and never changes the analytical map.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const TIERS=['Immediate','Intermediate','Intermediate 2','Major structural'];
// Use EXACT Phase 4 scan and preserve Phase 4 display output as the input.
// Change only max lookback, younger eligible histories, and missing Immediate eligibility.
function extendedSelector(E){
  const file=fs.readFileSync(path.join(__dirname,'../../v9-engine-refactor.js'),'utf8');
  const start=file.indexOf('function recoveryCandidates('),end=file.indexOf('E.displayStructuralRecovery=displayStructuralRecovery;',start);
  assert(start>=0&&end>start);
  let s=file.slice(start,end);
  for(const [from,to] of [
    ['n-500','n-750'],
    ['b.length<=180','b.length<60'],
    ['near.length>0&&near.length<3','near.length<3'],
    ['const prev=chosen.at(-1);if(d*(d<0?z.high-prev.low:z.low-prev.high)<=0)continue;','const prev=chosen.at(-1);if(prev&&d*(d<0?z.high-prev.low:z.low-prev.high)<=0)continue;'],
    ["tier:chosen.length===1?'Intermediate':'Intermediate 2'","tier:['Immediate','Intermediate','Intermediate 2'][chosen.length]"]
  ]){
    assert.equal(s.split(from).length,2,'Unexpected baseline '+from);
    s=s.replace(from,to);
  }
  return new Function('E',s+';return displayStructuralRecovery;')(E);
}
const cent=p=>Math.round(p*100)/100;
const innerEdge=(z,d)=>d<0?z.high:z.low;
const outerEdge=(z,d)=>d<0?z.low:z.high;

// Volatility-spaced reference prices, NOT observed S/R or expected-return forecasts.
// Use log-price geometry so support stays positive, and interpolate between already
// observed tiers only where there is room for distinct cents. No strike inputs.
function referenceGrid(spot,atr,historical){
 const out={support:[],resistance:[]};
 if(!Number.isFinite(spot)||spot<=0||!Number.isFinite(atr)||atr<=0)return out;
 const spacing=Math.log1p(atr/spot);
 if(!Number.isFinite(spacing)||spacing<=0)return out;
 for(const side of ['support','resistance']){
  const d=side==='support'?-1:1;
  const fixed=new Map((historical[side]||[]).map(z=>[TIERS.indexOf(z.tier),z]));
  if(fixed.has(-1))continue;
  let inner=spot;
  for(let i=0;i<TIERS.length;){
   if(fixed.has(i)){inner=outerEdge(fixed.get(i),d);i++;continue;}
   const from=i;while(i<TIERS.length&&!fixed.has(i))i++;
   const next=fixed.get(i),outer=next?innerEdge(next,d):null;
   const gap=next?d*Math.log(outer/inner)/(i-from+1):spacing;
   if(!Number.isFinite(gap)||gap<=0)continue;
   let previous=inner;
   const batch=[];
   for(let j=from;j<i;j++){
    const p=cent(inner*Math.exp(d*gap*(j-from+1)));
    if(!Number.isFinite(p)||p<=0||d*(p-previous)<=0||d*(cent(p)-cent(previous))<=0||d*(p-spot)<=0||(next&&(d*(outer-p)<=0||d*(cent(outer)-p)<=0)))break;
    batch.push({tier:TIERS[j],low:p,high:p,value:p,distance:Math.abs(p-spot),
      source:'ATR-spaced reference (not historical structure)',kind:'estimated',estimated:true,referenceOnly:true,method:next?'interpolated-log-gap':'one-log-ATR-step'});
    previous=p;
   }
   // Leave unrepresentable tiny gaps empty; don't shift genuine prices or fabricate precision.
   if(batch.length===i-from)out[side].push(...batch);
  }
 }
 return out;
}
function merged(historical,estimates){
 const out={};
 for(const side of ['support','resistance'])out[side]=[...(historical[side]||[]),...(estimates[side]||[])].sort((a,b)=>TIERS.indexOf(a.tier)-TIERS.indexOf(b.tier));
 return out;
}
function verify(spot,old,out){
 for(const side of ['support','resistance']){
  const d=side==='support'?-1:1,rows=out[side]||[];
  assert(rows.length<=4);
  assert.equal(new Set(rows.map(r=>r.tier)).size,rows.length);
  for(const z of (old[side]||[])) assert.equal(rows.find(r=>r.tier===z.tier),z);
  for(let i=0;i<rows.length;i++){
    const z=rows[i];assert(z.low>0&&z.low<=z.high&&Number.isFinite(z.low)&&Number.isFinite(z.high));
    assert(d*(innerEdge(z,d)-spot)>0);
    if(i)assert(d*(innerEdge(z,d)-outerEdge(rows[i-1],d))>0);
    if(z.estimated){assert(z.referenceOnly);assert(!z.evidencePoints&&!z.evidence&&!z.recovered);}
  }
 }
}
module.exports={extendedSelector,referenceGrid,merged,verify,TIERS};
