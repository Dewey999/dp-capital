'use strict';
// Input: one feed, exchange calendar, split-adjusted daily OHLCV. No credentials.
const fs=require('node:fs');
const {snapshot,label,HORIZONS,WINDOW,POLICY}=require('./features.cjs');
const Q=require('../quant-layer.js');
function build(input,emit){
 const {feed,sessions,bars}=input;
 if(!['iex','sip'].includes(feed)||!Array.isArray(sessions)||sessions.length<WINDOW+20||!bars?.SPY||!bars?.QQQ)throw Error('Invalid market dataset');
 const dates=new Set(sessions);
 if(dates.size!==sessions.length||sessions.some((d,i)=>!/^\d{4}-\d{2}-\d{2}$/.test(d)||(i&&d<=sessions[i-1])))throw Error('Invalid calendar');
 const by={};
 for(const [ticker,rows] of Object.entries(bars)){
  if(!/^[A-Z][A-Z0-9.-]{0,14}$/.test(ticker)||!Array.isArray(rows))throw Error('Invalid symbol');
  const m=new Map();
  for(const b of rows){
   if(!dates.has(b.date)||m.has(b.date)||!['open','high','low','close','volume'].every(k=>Number.isFinite(b[k]))||Math.min(b.open,b.high,b.low,b.close)<=0||b.high<Math.max(b.open,b.close,b.low)||b.low>Math.min(b.open,b.close,b.high)||b.volume<0)throw Error('Invalid daily bar: '+ticker);
   m.set(b.date,b);
  }
  by[ticker]=m;
 }
 let count=0;
 for(let i=WINDOW-1;i<sessions.length-1;i++){
  const days=sessions.slice(i-WINDOW+1,i+1),get=(ticker,ds)=>ds.map(d=>by[ticker].get(d));
  const spy=get('SPY',days),qqq=get('QQQ',days);
  if(spy.some(b=>!b)||qqq.some(b=>!b))continue;
  for(const ticker of Object.keys(by).sort()){
   const past=get(ticker,days);if(past.some(b=>!b))continue;
   const s=snapshot(past,spy,qqq);if(!s)continue;
   for(const h of HORIZONS){
    const ds=sessions.slice(i+1,i+h+1);if(ds.length!==h)continue;
    const future=get(ticker,ds);if(future.some(b=>!b))continue;
    const garchVariance=s.garch?Q.forecast(s.garch,h):null;
    const ewmaVariance=Number.isFinite(s.ewma)&&s.ewma>0?s.ewma**2*h/252:null;
    emit({schema:1,policy:POLICY,feed,ticker,asof:sessions[i],end:ds.at(-1),horizon:h,
      features:s.features,...label(s,future,h),garchVariance,ewmaVariance});
    count++;
   }
  }
 }
 return count;
}
if(require.main===module){
 const input=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
 const fd=fs.openSync(process.argv[3],'wx');
 try{const count=build(input,r=>fs.writeSync(fd,JSON.stringify(r)+'\n'));console.error('Research rows: '+count);}
 finally{fs.closeSync(fd);}
}
module.exports={build};
