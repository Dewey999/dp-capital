'use strict';
// Research-only challenger. Never replaces the production expected move.
// Integrate positive marginal variance by horizon, instead of switching the
// variance estimate for the entire elapsed period at days 11 and 31.
const q=require('../../quant-layer');
const positive=x=>Number.isFinite(x)&&x>0;
function integratedVariance(profile,dte){
 if(!Number.isInteger(dte)||dte<1||dte>90||!profile)return null;
 const {short,baseline,long}=profile;
 const segments=[[Math.min(dte,10),short],[Math.max(0,Math.min(dte-10,20)),baseline],[Math.max(0,dte-30),long]];
 if(segments.some(([n,v])=>n>0&&!positive(v)))return null;
 const variance=segments.reduce((sum,[n,v])=>n?sum+n*v*v/365:sum,0);
 return positive(variance)?variance:null;
}
function challenger(snapshot,select){
 const dte=snapshot?.inputs?.dte,spot=snapshot?.spot;
 if(!snapshot?.matched||!snapshot.quote||!snapshot.canEvaluate||!['Good','Limited'].includes(snapshot.quality?.status)||!positive(spot)||!positive(snapshot.quantitative?.volatility)||typeof select!=='function')return null;
 const variance=integratedVariance(snapshot.technical?.volatilityProfile,dte);
 if(!variance)return null;
 const sigma=Math.sqrt(variance),move=spot*sigma,volatility=Math.sqrt(variance*365/dte);
 if(![move,volatility,spot+move].every(positive))return null;
 const quantitative={...snapshot.quantitative,expectedMove:move,volatility,lower:Math.max(0,spot-move),upper:spot+move,volatilityMethod:'Research only: integrated marginal variance'};
 const candidate={...snapshot,quantitative};
 // Actual production selector; keep rank and structural inputs unchanged.
 const baselineStrikes=select(snapshot),candidateStrikes=select(candidate);
 const baselineVariance=snapshot.quantitative.volatility**2*dte/365;
 const fixed={put:[],call:[]};
 for(const side of ['put','call'])for(const row of baselineStrikes[side]){
  const strike=row?.price;
  fixed[side].push(positive(strike)?{strike,baseline:q.terminalOTM(spot,strike,baselineVariance,side),candidate:q.terminalOTM(spot,strike,variance,side)}:null);
 }
 return {variance,baselineVariance,expectedMove:move,baselineMove:snapshot.quantitative.expectedMove,
  baselineBand:q.band(spot,baselineVariance),candidateBand:q.band(spot,variance),
  baselineStrikes,candidateStrikes,fixed,releaseEligible:false};
}
function pairedScore(receipt,settlement){
 const future=settlement?.bars;
 if(!require('./receipt-v3.cjs').valid(receipt,settlement))return null;
 const {result,spot}=receipt;
 if(!result||!positive(spot)||!Array.isArray(future)||!future.length||future.some(b=>!b||![b.low,b.high,b.close].every(positive)||b.low>b.close||b.high<b.close))return null;
 const terminal=future.at(-1).close,low=Math.min(...future.map(b=>b.low)),high=Math.max(...future.map(b=>b.high));
 const inBand=b=>b?Number(terminal>=b.lower&&terminal<=b.upper):null;
 const coverage={baseline:inBand(result.baselineBand),candidate:inBand(result.candidateBand)};
 const outcome=(price,side)=>positive(price)&&(side==='put'?price<spot:price>spot)?{otm:Number(side==='put'?terminal>price:terminal<price),touch:Number(side==='put'?low<=price:high>=price),penetration:Math.max(0,side==="put"?price-low:high-price),distance:Math.abs(price/spot-1)}:null;
 const rows=[];
 for(const side of ['put','call'])for(let i=0;i<3;i++){
  const pair=result.fixed[side][i],y=pair?outcome(pair.strike,side):null;
  const b=outcome(result.baselineStrikes[side][i]?.price,side),c=outcome(result.candidateStrikes[side][i]?.price,side);
  for(const [model,out] of [['baseline',b],['candidate',c]])if(out){
   const selection=result[model+'Strikes'][side][i];
   out.structural=Number(selection.stage===1||selection.stage===2);
   out.price=selection.price;
  }
  rows.push({side,tier:i,
   fixed:y&&Number.isFinite(pair.baseline)&&Number.isFinite(pair.candidate)?{...pair,y:y.otm,baselineBrier:(pair.baseline-y.otm)**2,candidateBrier:(pair.candidate-y.otm)**2}:null,
   baseline:b,candidate:c});
 }
 return {id:receipt.id,policyVersion:receipt.policyVersion,feed:receipt.feed,symbol:receipt.symbol,dte:receipt.dte,volatility:receipt.volatility,coverage,rows,
  structures:receipt.zones.map(z=>structure(z,future,receipt.atr)),releaseEligible:false};
}
function structure(z,bars,atr){
 const support=z.side==='support';
 const touched=bars.filter(b=>support?b.low<=z.high:b.high>=z.low);
 const penetration=Math.max(0,...touched.map(b=>support?z.low-b.low:b.high-z.high));
 return {...z,touched:!!touched.length,held:touched.length?bars.every(b=>support?b.close>=z.low:b.close<=z.high):null,
  penetration,penetrationATR:penetration/atr};
}
module.exports={integratedVariance,challenger,pairedScore,structure};
