'use strict';
// Shadow diagnostics only. No release authority, no active-policy writes.
const finite=Number.isFinite;
const positive=x=>finite(x)&&x>0;
const SIDES=['support','resistance'],DTES=[4,7,14,30],TIERS=['Conservative','Balanced','Aggressive'];
const mean=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:null;
const sign=s=>s==='support'?1:-1;
const near=(z,s)=>s==='support'?z.high:z.low;
const far=(z,s)=>s==='support'?z.low:z.high;
function validBar(b){
 return b&&typeof b.date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(b.date)&&
 [b.open,b.high,b.low,b.close,b.volume].every(finite)&&b.low>0&&
 b.low<=Math.min(b.open,b.close)&&b.high>=Math.max(b.open,b.close)&&b.volume>=0;
}
function validDate(d){return typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&finite(Date.parse(d))&&new Date(Date.parse(d)).toISOString().slice(0,10)===d;}
function validZone(z,spot,s){
 return z&&positive(z.low)&&positive(z.high)&&z.low<=z.high&&
 sign(s)*(spot-near(z,s))>0;
}
function zone(low,high,side){return {low,high,side};}
// Validate against provider calendar with timezone-aware close instants, not UTC midnight.
// Never infer an actual split from a price jump. Require independently verified basis;
// large discontinuities are advisory until corroborated by raw/adjusted data.
function inspectHistory(bars,calendar,asof,{adjustmentVerified=false}={}){
 if(!Array.isArray(bars)||!Array.isArray(calendar)||!finite(asof))return {ok:false,reason:'missing history or calendar',flags:[]};
 const closes=new Map();
 for(const c of calendar){
  if(!validDate(c.date)||!finite(c.closeMs)||closes.has(c.date))return {ok:false,reason:'invalid calendar',flags:[]};
  closes.set(c.date,c.closeMs);
 }
 const flags=[];
 for(let i=0;i<bars.length;i++){
  const b=bars[i];
  if(!validBar(b)||!validDate(b.date)||!closes.has(b.date)||closes.get(b.date)>asof||
     (i&&b.date<=bars[i-1].date))return {ok:false,reason:'invalid or uncompleted session',flags};
  if(i&&Math.abs(Math.log(b.open/bars[i-1].close))>=Math.log(1.4))flags.push({date:b.date,kind:'large overnight move; verify corporate actions'});
 }
 if(bars.length<60)return {ok:false,reason:'insufficient history',flags};
 // Never impute missing recent exchange sessions in the shadow protocol.
 const first=bars.at(-31).date,last=bars.at(-1).date;
 const recent=new Set(bars.slice(-31).map(b=>b.date));
 if([...closes.keys()].some(d=>d>=first&&d<=last&&!recent.has(d)))return {ok:false,reason:'missing recent exchange session',flags};
 if(!adjustmentVerified)return {ok:false,reason:'split-adjustment basis unverified',flags};
 return {ok:true,flags};
}
// Match distance in predeclared 0.25 ATR bins. Width/side preserved exactly.
// Matching exact distance and width would reproduce the engine zone itself.
function placebo(z,spot,atr,side,u){
 if(!validZone(z,spot,side)||!positive(atr)||!finite(u)||u<0||u>=1)return null;
 const d=sign(side)*(spot-near(z,side)),width=z.high-z.low,bin=.25*atr;
 const lo=Math.floor(d/bin)*bin,hi=lo+bin;
 const min=Math.max(lo,Math.min(hi/1000,1e-6*spot));
 const max=side==='support'?Math.min(hi,spot-width-1e-8):hi;
 if(!(max>min))return null;
 const edge=spot-sign(side)*(min+(max-min)*u);
 const result=side==='support'?zone(edge-width,edge,side):zone(edge,edge+width,side);
 return validZone(result,spot,side)?result:null;
}
function rawPivot(bars,spot,side){
 let best=null;const field=side==='support'?'low':'high';
 for(let i=2;i<bars.length-2;i++){
  const p=bars[i][field],window=bars.slice(i-2,i+3);
  if(!(window.every(b=>sign(side)*(b[field]-p)>=0)&&window.some(b=>sign(side)*(b[field]-p)>0)))continue;
  const z=zone(p,p,side);
  if(validZone(z,spot,side)&&(!best||Math.abs(p-spot)<Math.abs(best.low-spot)))best=z;
 }
 return best;
}
function movingAverage(bars,spot,side){
 const available=[20,50,200].filter(n=>bars.length>=n).map(n=>mean(bars.slice(-n).map(b=>b.close)))
  .map(p=>zone(p,p,side)).filter(z=>validZone(z,spot,side));
 return available.sort((a,b)=>Math.abs(a.low-spot)-Math.abs(b.low-spot))[0]||null;
}
// Same descriptive daily-close protocol for engine and every benchmark.
// Future rows must be complete and split-consistent; callers enforce that separately.
function classify(z,atr,rows){
 if(!z||!positive(atr)||!rows.length||!rows.every(validBar))return null;
 const s=z.side,sg=sign(s),n=sg*near(z,s),f=sg*far(z,s);
 let touched=false,bounce=false,ambiguous=false,broken=false;
 for(const b of rows){
  const low=Math.min(sg*b.low,sg*b.high),high=Math.max(sg*b.low,sg*b.high),close=sg*b.close,opening=sg*b.open;
  if(close<f-.25*atr){broken=true;break;}
  if(low<=n+.2*atr&&high>=f-.2*atr)touched=true;
  if(touched&&close>=n+.5*atr){
   if(opening<f-.25*atr||low<f-.25*atr)ambiguous=true;
   else bounce=true;
  }
 }
 return broken?'broken':ambiguous?'inconclusive':bounce?'held':touched?'inconclusive':'untested';
}
function strikeOutcome(strike,side,spot,rows){
 if(!positive(strike)||!positive(spot)||!rows.length||!rows.every(validBar))return null;
 const put=side==='put';
 if(!(put?strike<spot:strike>spot))return null;
 const terminal=rows.at(-1).close,extreme=put?Math.min(...rows.map(b=>b.low)):Math.max(...rows.map(b=>b.high));
 return {otm:Number(put?terminal>strike:terminal<strike),touch:Number(put?extreme<=strike:extreme>=strike),
  adverse:Math.max(0,(put?spot-extreme:extreme-spot)/spot),
  penetration:Math.max(0,(put?strike-extreme:extreme-strike)/spot)};
}
function volatilityStrikes(spot,move){
 if(!positive(spot)||!positive(move))return {put:[null,null,null],call:[null,null,null]};
 const build=side=>[1.5,1,.5].map(m=>{
  const raw=spot+(side==='put'?-1:1)*move*m;
  const price=(side==='put'?Math.floor(raw*100+1e-8):Math.ceil(raw*100-1e-8))/100;
  return positive(price)?{price}:null;
 });
 return {put:build('put'),call:build('call')};
}
function describeLevels(rows){
 const counts={held:0,broken:0,inconclusive:0,untested:0};
 for(const v of rows)if(Object.hasOwn(counts,v))counts[v]++;
 const eligible=Object.values(counts).reduce((a,b)=>a+b,0),resolved=counts.held+counts.broken;
 const encounters=resolved+counts.inconclusive;
 return {...counts,eligible,missing:rows.length-eligible,resolved,encounters,
  conditionalHold:resolved?counts.held/resolved:null,
  holdPerEncounter:encounters?counts.held/encounters:null,
  holdPerOpportunity:eligible?counts.held/eligible:null};
}
function describeStrikes(rows){
 const eligible=rows.filter(r=>r&&finite(r.p)&&r.p>=0&&r.p<=1&&[0,1].includes(r.otm));
 const bins=Array.from({length:10},(_,i)=>{
  const v=eligible.filter(r=>Math.min(9,Math.floor(r.p*10))===i);
  return {bin:i,n:v.length,forecast:mean(v.map(r=>r.p)),observed:mean(v.map(r=>r.otm))};
 });
 return {n:eligible.length,missing:rows.length-eligible.length,forecast:mean(eligible.map(r=>r.p)),
  observed:mean(eligible.map(r=>r.otm)),brier:mean(eligible.map(r=>(r.p-r.otm)**2)),
  touch:mean(eligible.map(r=>r.touch)),adverse:mean(eligible.map(r=>r.adverse)),
  penetration:mean(eligible.map(r=>r.penetration)),distance:mean(eligible.map(r=>r.distance)),bins};
}
function pairedLevels(rows,a,b){
 const pairs=rows.filter(r=>r[a]!=null&&r[b]!=null);
 const d=pairs.map(r=>Number(r[a]==='held')-Number(r[b]==='held'));
 return {n:pairs.length,tickers:new Set(pairs.map(r=>r.ticker)).size,
  engine:describeLevels(pairs.map(r=>r[a])),baseline:describeLevels(pairs.map(r=>r[b])),
  excessHoldPerOpportunity:mean(d),engineDistanceATR:mean(pairs.map(r=>r.distances?.[a]).filter(finite)),baselineDistanceATR:mean(pairs.map(r=>r.distances?.[b]).filter(finite))};
}
function pairedStrikes(rows){
 const pairs=rows.filter(r=>r.engine&&r.baseline);
 return {n:pairs.length,tickers:new Set(pairs.map(r=>r.ticker)).size,
  engine:describeStrikes(pairs.map(r=>r.engine)),baseline:describeStrikes(pairs.map(r=>r.baseline)),
  differenceOTM:mean(pairs.map(r=>r.engine.otm-r.baseline.otm)),
  differenceDistance:mean(pairs.map(r=>r.engine.distance-r.baseline.distance))};
}
module.exports={SIDES,DTES,TIERS,validBar,validDate,validZone,inspectHistory,placebo,rawPivot,movingAverage,classify,strikeOutcome,volatilityStrikes,describeLevels,describeStrikes,pairedLevels,pairedStrikes};
