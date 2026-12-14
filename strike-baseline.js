/* Explicit uncalibrated completed-close fallback. No structural strike selection,
   no fabricated provenance, no provider calls, no changes to the frozen V4.1 worker. */
(function(root,factory){const api=factory;if(typeof module==='object'&&module.exports)module.exports=api;else root.DPStrikeBaseline=api(root.DPV9,root.DPQuant,root.dpExchange);})(globalThis,function(E,Q,C){
'use strict';
const positive=x=>Number.isFinite(x)&&x>0,targets=[.65,.70,.75,.80];
function calculate({ticker,bars,feed,provenance=null,expiry,now}={}){
 if(!E||!Q||!C||!Number.isFinite(now)||!['IEX','SIP'].includes(feed)||!Array.isArray(bars))return null;
 const origin=C.expectedCompleted(now,1)?.[0],today=C.state(now).day;
 if(!origin||!today||typeof expiry!=='string'||expiry<=today||C.session(expiry)!==true)return null;
 const dte=(Date.parse(expiry)-Date.parse(origin))/86400000;
 if(!Number.isInteger(dte)||dte<1||dte>90||E.historyProblem(bars,now,ticker,feed,provenance))return null;
 const spot=bars.at(-1).close,profile=E.volatilityProfile(bars),dist=E.distribution(spot,profile,dte);
 if(!dist||!positive(dist.variance))return null;
 const v=dist.variance,sd=Math.sqrt(v);
 const side=Object.fromEntries(['put','call'].map(side=>[side,targets.map(target=>{
  // Solve the same historical lognormal CDF as the existing quant layer.
  let lo=-8,hi=8;for(let i=0;i<55;i++){const mid=(lo+hi)/2;if(Q.cdf(mid)<target)lo=mid;else hi=mid;}
  const z=(lo+hi)/2,direction=side==='put'?-1:1;
  const strike=spot*Math.exp(-v/2+direction*sd*z);
  const probability=Q.terminalOTM(spot,strike,v,side);
  if(!positive(strike)||direction*(strike-spot)<=0||!Number.isFinite(probability)||Math.abs(probability-target)>1e-7)return {target,status:'unavailable',strike:null,probability:null};
  return {target,status:'ok',strike,probability};
 })]));
 return {mode:'historical-baseline',model:'historical-lognormal-uncalibrated',symbol:ticker,origin,expiry,dte,spot,side,sessions:bars.length,variance:v,theoretical:true};
}
return Object.freeze({calculate});
});
