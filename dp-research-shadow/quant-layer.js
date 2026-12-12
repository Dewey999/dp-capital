/* Independent, advisory-only quantitative layer. Standard lognormal and GARCH mathematics; reference: https://github.com/51bodila/quant-trading-math (MIT). No external package or API. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.DPQuant=api;})(globalThis,function quantFactory(){
 'use strict';
 const finite=Number.isFinite, positive=x=>finite(x)&&x>0;
 // Abramowitz-Stegun normal CDF approximation, absolute error < 8e-8.
 function cdf(x){
  if(x===Infinity)return 1;if(x===-Infinity)return 0;if(!finite(x))return null;
  const z=Math.abs(x),t=1/(1+.2316419*z);
  const tail=Math.exp(-z*z/2)/Math.sqrt(2*Math.PI)*t*(.319381530+t*(-.356563782+t*(1.781477937+t*(-1.821255978+t*1.330274429))));
  return x===0?.5:x>0?1-tail:tail;
 }
 // Lognormal terminal price with zero expected simple return, historical
 // variance, no dividends/jumps. Not risk-neutral IV, delta or assignment.
 function terminalOTM(spot,strike,variance,side){
  if(![spot,strike,variance].every(positive)||!['put','call'].includes(side))return null;
  const z=(Math.log(strike)-Math.log(spot)+variance/2)/Math.sqrt(variance);
  return cdf(side==='put'?-z:z);
 }
 function band(spot,variance){
  if(![spot,variance].every(positive))return null;
  const s=Math.sqrt(variance),lower=spot*Math.exp(-variance/2-s),upper=spot*Math.exp(-variance/2+s);
  return positive(lower)&&positive(upper)?{lower,upper}:null;
 }
 function snapshot(s,candidates){
  const d=s?.inputs?.dte,v=s?.quantitative?.volatility,spot=s?.spot;
  if(!s?.matched||!s.quote||!s.canEvaluate||!['Good','Limited'].includes(s.quality?.status)||!positive(spot)||!positive(v)||!Number.isInteger(d)||d<1||d>90)return null;
  const variance=s.quantitative.variance??v*v*d/365,range=band(spot,variance);
  if(!range)return null;
  return {method:'historical-lognormal-v1',volatility:v,range,put:[0,1,2].map(i=>terminalOTM(spot,candidates?.put?.[i]?.price,variance,'put')),call:[0,1,2].map(i=>terminalOTM(spot,candidates?.call?.[i]?.price,variance,'call'))};
 }
 // Research-only variance-targeted GARCH(1,1); fit fixed parameter grid
 // on prior completed daily returns using Gaussian quasi-likelihood.
 function fitGarch(returns){
  if(!Array.isArray(returns)||returns.length<120||returns.length>1000||returns.some(x=>!finite(x)||Math.abs(x)>.5))return null;
  const scale=returns.reduce((a,x)=>a+x*x,0)/returns.length;
  if(!positive(scale)||scale<1e-10)return null;
  let best=null;
  for(const alpha of [.03,.06,.1,.15,.2])for(const beta of [.65,.75,.85,.9,.94]){
   if(alpha+beta>=.99)continue;
   const omega=scale*(1-alpha-beta);let v=scale,loss=0;
   for(const x of returns){loss+=Math.log(v)+x*x/v;v=omega+alpha*x*x+beta*v;}
   if(finite(loss)&&positive(v)&&(!best||loss<best.loss))best={alpha,beta,omega,longRun:scale,nextVariance:v,loss};
  }
  return best;
 }
 function forecast(model,sessions){
  if(!model||!Number.isInteger(sessions)||sessions<1||sessions>90||![model.alpha,model.beta,model.omega,model.nextVariance,model.longRun].every(finite)||model.alpha<0||model.beta<0||model.alpha+model.beta>=1||!positive(model.omega)||!positive(model.nextVariance)||!positive(model.longRun))return null;
  let total=0,v=model.nextVariance;
  for(let i=0;i<sessions;i++){total+=v;v=model.omega+(model.alpha+model.beta)*v;}
  return positive(total)?total:null;
 }
 return Object.freeze({cdf,terminalOTM,band,snapshot,fitGarch,forecast});
});
