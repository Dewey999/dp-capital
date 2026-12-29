/* Pure wheel price references. No chain, premium or assignment assumptions. */
(function(E){'use strict';
function dpStrikeCandidates(s,poolBySide=null){
 const empty=reason=>({put:[null,null,null],call:[null,null,null],reason});
 const valid=n=>Number.isFinite(n)&&n>0;
 const spot=s?.spot,atr=s?.technical?.metrics?.atr,dte=s?.inputs?.dte;
 if(!s?.matched||!valid(spot)||!valid(atr)||!['Good','Limited'].includes(s.quality?.status))return empty('Insufficient validated price or historical data.');
 const move=s.quantitative?.expectedMove;
 const completed=s.strikeBasis==='completed-close'&&s.canEvaluate===true&&Number.isInteger(s.horizon?.modelDays)&&s.horizon.modelDays>=1&&s.horizon.modelDays<=90;
 if(dte&&((!s.quote&&!completed)||!valid(move)))return empty('Expiration estimates unavailable; clear DTE for structural levels.');

 // Subtracting nearby prices can put an exact threshold just below it.
 const meetsGap=(a,b,gap)=>Math.abs(a-b)+4*Number.EPSILON*Math.max(a,b)>=gap;
 const insideHalfMove=price=>!meetsGap(price,spot,.5*move);
 const ranked=Number.isInteger(dte)&&dte>=1&&dte<=90;
 // Only dated references use the narrower V5.2 edge cushion.
 const buffer=ranked?Math.max(.10*atr,move/15):Math.max(.15*atr,dte?.10*move:0);
 const get=side=>{
  const put=side==='support',direction=put?-1:1,zones=poolBySide?.[side]||s.technical.rankedLevels?.[side]||[];
  const strict=[],secondary=[];
  const round=n=>(put?Math.floor(n*100+1e-8):Math.ceil(n*100-1e-8))/100;
  for(const z of zones){
   if(z.evidence?.match!=='matched'||!valid(z.low)||!valid(z.high)||z.low>z.high||(put?z.high>=spot:z.low<=spot))continue;
   const primary=['confirmed','retested','tentative'].includes(z.kind)&&!(z.kind==='tentative'&&z.levelType==='role-reversal');
   const fallback=z.kind==='candidate'&&z.levelType==='role-reversal'&&!!z.evidence.breakoutDate;
   if(!primary&&!fallback)continue;
   const edge=put?z.low:z.high,price=round(edge+direction*buffer),distance=direction*(price-spot);
   if(!valid(price)||!valid(distance)||(dte&&!ranked&&insideHalfMove(price)))continue;
   const item={price,pct:(price/spot-1)*100,edge,low:z.low,high:z.high,tier:z.tier,kind:z.kind,strength:Number.isFinite(z.strength)?z.strength:0,stage:primary&&(!ranked||z.kind!=='tentative')?1:2};
   if(ranked&&insideHalfMove(price))item.insideHalfMove=true;
   (primary?strict:secondary).push(item);
  }
  const byDistance=(a,b)=>Math.abs(a.pct)-Math.abs(b.pct);
  const byEvidence=(a,b)=>a.stage-b.stage||b.strength-a.strength||byDistance(a,b);
  const distinct=rows=>{const map=new Map();for(const x of rows.sort(byEvidence))if(!map.has(x.price))map.set(x.price,x);return [...map.values()].sort(byDistance);};
  const primary=distinct(strict);
  const pool=primary.length>=3?primary:distinct([...primary,...secondary]);
  if(ranked){
   // DTE relevance bands are expected-move heuristics, NOT calibrated
   // probability constraints. Keep matched structure first within each band.
   // V5.2 keeps structural evidence first and rounds outward to cents.
   const targets=[1,.65,.35],bands=[[.8,1.3],[.5,.85],[.25,.5]];
   const minGap=Math.max(.01,.1*atr,.1*move),dist=x=>direction*(x.price-spot);
   const structural=distinct([...primary,...secondary]);
   const estimates=targets.map(multiplier=>{
    const price=round(spot+direction*move*multiplier);
    return {price,pct:(price/spot-1)*100,kind:'volatility-estimate',tier:'Historical volatility target',stage:4,multiplier,...(insideHalfMove(price)?{insideHalfMove:true}:{})};
   }).filter(x=>valid(x.price)&&valid(dist(x)));
   const options=distinct([...structural,...estimates].map(x=>({...x,strength:x.strength??0})));
   const eligible=(x,i)=>{const ratio=dist(x)/move;return ratio>=bands[i][0]-1e-8&&ratio<=bands[i][1]+.01/move+1e-8;};
   const perTier=bands.map((_,i)=>options.filter(x=>eligible(x,i)));
   // Prefer confirmed evidence in bounds, then separated coverage and
   // proximity to the existing risk targets. Never fabricate
   // a structural level or force an ineligible price to fill an empty slot.
   let best=[null,null,null],bestScore=null;
   const better=(a,b)=>{if(!b)return true;for(let i=0;i<a.length;i++)if(Math.abs(a[i]-b[i])>1e-9)return a[i]>b[i];return false;};
   const visit=(i,selected,lastDistance)=>{
    if(i===3){
     const filled=selected.filter(Boolean);
     const score=[filled.filter(x=>x.stage===1).length,filled.length,filled.filter(x=>x.stage<=2).length,
      // Half-move exposure is disclosed, not penalized in aggressive ranking.
      -selected.reduce((n,x,j)=>n+(x?Math.abs(dist(x)/move-targets[j]):0),0),filled.reduce((n,x)=>n+(x.strength||0),0)];
     if(better(score,bestScore)){bestScore=score;best=selected.slice();}return;
    }
    visit(i+1,[...selected,null],lastDistance);
    for(const x of perTier[i]){
     const distance=dist(x);
     if(distance<=lastDistance-minGap+1e-8)visit(i+1,[...selected,x],distance);
    }
   };
   visit(0,[],Infinity);return best;
  }
  // No expiration: retain the original structural-only behavior.
  if(!pool.length)return [null,null,null];
  if(pool.length===1){
   const x=pool[0],distance=Math.abs(x.price-spot),far=distance>=Math.max(3*atr,dte?2*move:0);
   return x.tier==='Major structural'||far?[x,null,null]:x.tier==='Immediate'?[null,null,x]:[null,x,null];
  }
  const near=pool[0],far=pool.at(-1);
  if(pool.length>=3){
   const inner=pool.slice(1,-1).sort(byEvidence);
   return [far,inner[0],near];
  }
  const midpoint=round((near.price+far.price)/2),minGap=Math.max(.01,.1*atr);
  const estimate=valid(midpoint)&&meetsGap(midpoint,near.price,minGap)&&meetsGap(midpoint,far.price,minGap)&&(!dte||!insideHalfMove(midpoint))
   ?{price:midpoint,pct:(midpoint/spot-1)*100,kind:'estimated',tier:'Interpolated target',stage:3,anchors:[near.price,far.price]}:null;
  return [far,estimate,near];
 };
 return {put:get('support'),call:get('resistance'),reason:(s.quote?'Validated quote':'Historical close only')+' · '+(dte?dte+'D historical volatility '+(ranked?'ranking (puts and calls)':'filter'):'Structural levels only')+(s.quality.status==='Limited'?' · Limited data':'')};
}
E.strikeCandidates=dpStrikeCandidates;
})(globalThis.DPV9);
