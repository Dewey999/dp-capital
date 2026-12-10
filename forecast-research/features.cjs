'use strict';
// Offline, read-only research. Never applies a policy or loads browser services.
const E=require('../v9-engine-refactor.js');
const Q=require('../quant-layer.js');
const POLICY='distance-v1', HORIZONS=[1,2,5,10,20], WINDOW=252;
const finite=Number.isFinite;
const avg=a=>a.reduce((s,x)=>s+x,0)/a.length;
const ret=(a,n)=>Math.log(a.at(-1).close/a.at(-1-n).close);
const safe=x=>finite(x)?x:null;
function corr(a,b){
 const x=avg(a),y=avg(b),u=a.map(v=>v-x),v=b.map(w=>w-y);
 const den=Math.sqrt(u.reduce((s,z)=>s+z*z,0)*v.reduce((s,z)=>s+z*z,0));
 return den>0?u.reduce((s,z,i)=>s+z*v[i],0)/den:null;
}
function returns(a,n){return a.slice(-n-1).slice(1).map((b,i)=>Math.log(b.close/a.at(i-n-1).close));}
function snapshot(bars,spy,qqq){
 if([bars,spy,qqq].some(a=>a.length!==WINDOW||a.at(-1).date!==bars.at(-1).date))throw Error('aligned completed windows required');
 const now=Date.parse(bars.at(-1).date+'T23:59:59Z'), i=E.indicators(bars,now),p=i.price,atr=i.atr;
 if(!i.quality.ok||!(p>0&&atr>0))return null;
 const ranked=E.rankedTechnicalLevels(i,bars,p,now,undefined,null,POLICY);
 const v=E.volatilityProfile(bars),g=Q.fitGarch(returns(bars,120));
 const level=(z,side)=>({distance:z?(side==='support'?p-z.high:z.low-p)/atr:null,
  width:z?(z.high-z.low)/atr:null,strength:z?.strength??null,
  touches:z?.count??null,reactions:z?.reactions??null,volumeTouches:z?.volumeTouches??null,
  confirmed:z?Number(z.kind==='confirmed'):null,retested:z?Number(z.kind==='retested'):null,
  reversal:z?Number(z.levelType==='role-reversal'):null});
 const f={atr:atr/p,rsi:i.rsi/100,macd:i.macd/atr,macdHist:i.macdHist/atr,
  sma20:p/i.sma20-1,sma50:p/i.sma50-1,sma200:p/i.sma200-1,ema20:p/i.ema20-1,
  bollinger:(p-i.bbLower)/(i.bbUpper-i.bbLower),
  fibDistance:Math.min(...i.fib.map(z=>Math.abs(p-z)))/atr,
  trend:i.trend==='up'?1:i.trend==='down'?-1:0,
  weeklyTrend:i.weeklyTrend==='up'?1:i.weeklyTrend==='down'?-1:i.weeklyTrend==='flat'?0:null,
  relativeVolume:bars.at(-1).volume/avg(bars.slice(-21,-1).map(b=>b.volume)),
  historicalVol:i.vol,ewma:v?.ewma,volRatio:v?.ratio,
  garch1:g?Math.sqrt(Q.forecast(g,1)):null,
  ret1:ret(bars,1),ret5:ret(bars,5),ret20:ret(bars,20),
  spy1:ret(spy,1),spy5:ret(spy,5),spy20:ret(spy,20),
  qqq1:ret(qqq,1),qqq5:ret(qqq,5),qqq20:ret(qqq,20),
  relativeSpy20:ret(bars,20)-ret(spy,20),relativeQqq20:ret(bars,20)-ret(qqq,20),
  corrSpy:corr(returns(bars,60),returns(spy,60)),corrQqq:corr(returns(bars,60),returns(qqq,60))};
 // Only completed, confirmed pivots (two subsequent completed bars).
 const pivots={high:[],low:[]};
 for(let j=2;j<bars.length-2;j++)for(const side of ['high','low']){
  const near=bars.slice(j-2,j+3).map(b=>b[side]),z=bars[j][side];
  if(z===(side==='high'?Math.max(...near):Math.min(...near))&&near.some(v=>v!==z))pivots[side].push(z);
 }
 for(const side of ['high','low']){const z=pivots[side];f[side+'Swing']=z.length>=2?(z.at(-1)-z.at(-2))/atr:null;}
 for(const side of ['support','resistance'])for(const [k,v] of Object.entries(level(ranked[side]?.[0],side)))f[side+'_'+k]=v;
 return {price:p,atr,features:Object.fromEntries(Object.entries(f).map(([k,v])=>[k,safe(v)])),levels:{support:ranked.support?.[0]||null,resistance:ranked.resistance?.[0]||null},garch:g,ewma:v?.ewma??null};
}
function label(s,future,h){
 const threshold=.25*s.atr/s.price*Math.sqrt(h),r=Math.log(future.at(-1).close/s.price);
 const event=(side,z)=>{
  if(!z)return null;
  const support=side==='support';
  const first=future.findIndex(b=>support?b.low<=z.high:b.high>=z.low);
  if(first<0)return null; // untested is not a hold
  const broken=future.slice(first).some(b=>support?b.close<z.low-.1*s.atr:b.close>z.high+.1*s.atr);
  return Number(broken);
 };
 return {return:r,direction:r>threshold?2:r< -threshold?0:1,
  threshold,supportBreak:event('support',s.levels.support),resistanceBreak:event('resistance',s.levels.resistance),
  variance:future.reduce((a,b,i)=>a+Math.log(b.close/(i?future[i-1].close:s.price))**2,0)};
}
module.exports={snapshot,label,HORIZONS,WINDOW,POLICY};
