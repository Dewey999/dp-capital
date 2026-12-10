/* Isolated GARCH research preview; no dependencies on the structural engine. */
(function(root,factory){const api=factory(typeof module==='object'&&module.exports?require('./quant-layer.js'):root.DPQuant);if(typeof module==='object'&&module.exports)module.exports=api;else root.DPForecast=api;})(globalThis,function(Q){
'use strict';
const H=Object.freeze([1,2,5,10,20]),VERSION='garch-empirical-preview-v1',positive=x=>Number.isFinite(x)&&x>0;
const iso=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(Date.parse(d)).toISOString().slice(0,10)===d;
const ny=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
function clock(now){const p=Object.fromEntries(ny.formatToParts(new Date(now)).map(x=>[x.type,x.value]));return {date:p.year+'-'+p.month+'-'+p.day,time:p.hour+':'+p.minute};}
function historyFeed(source){const m=/^Alpaca (IEX|SIP) · daily · split-adjusted$/i.exec(String(source||''));return m?m[1].toLowerCase():null;}
function ordered(q){return Array.isArray(q)&&q.length===3&&q.every(Number.isFinite)&&q[0]<q[1]&&q[1]<q[2];}
function validate(c){
 if(c?.version!==VERSION||!['iex','sip'].includes(c.feed)||c.adjustment!=='split'||c.cutoff!=='2025-10-20'||!Array.isArray(c.symbols)||!c.symbols.length||!Array.isArray(c.calendar)||!c.calendar.length||!iso(c.calendarStart)||!iso(c.calendarEnd))return false;
 if(!c.calendar.every((x,i)=>iso(x.date)&&x.date>=c.calendarStart&&x.date<=c.calendarEnd&&/^\d{2}:\d{2}$/.test(x.open)&&/^\d{2}:\d{2}$/.test(x.close)&&x.open<x.close&&(!i||c.calendar[i-1].date<x.date)))return false;
 return H.every(h=>{const v=c.horizons?.[h];return v&&ordered(v.q)&&ordered(v.b)&&Number.isInteger(v.n)&&v.n>=1000&&v.q.every(x=>Math.abs(x)<10)&&v.b.every(x=>Math.abs(x)<2);});
}
function context(c,now){
 const {date,time}=clock(now);if(date<c.calendarStart||date>c.calendarEnd)return null;
 const i=c.calendar.findLastIndex(x=>x.date<date||(x.date===date&&time>=x.close));
 if(i<0||i+20>=c.calendar.length)return null;
 const origin=c.calendar[i],next=c.calendar[i+1],preOpen=date<next.date||(date===next.date&&time<next.open);
 return {origin:origin.date,targets:Object.fromEntries(H.map(h=>[h,c.calendar[i+h].date])),preOpen,index:i,day:date};
}
function validBar(b){return b&&iso(b.date)&&['open','high','low','close','volume'].every(k=>Number.isFinite(b[k]))&&Math.min(b.open,b.high,b.low,b.close)>0&&b.low<=Math.min(b.open,b.close)&&b.high>=Math.max(b.open,b.close)&&b.volume>=0;}
function price(p,r){const v=p*Math.exp(r);return positive(v)?v:null;}
function selectCalibration(calibrations,source){const feed=historyFeed(source),c=feed&&calibrations?.[feed];return c&&c.feed===feed&&validate(c)?c:null;}
function prepare(c,{ticker,feed,adjustment,rows,now}){
 if(!validate(c))return {reason:'Calibration or exchange calendar unavailable.'};
 if(feed!==c.feed||adjustment!==c.adjustment)return {reason:'Preview requires matching feed-specific calibration and verified split-adjusted completed history.'};
 if(!c.symbols.includes(ticker))return {reason:'This symbol is outside the initial research universe.'};
 const ctx=context(c,now);
 if(!ctx)return {reason:'Exchange calendar does not cover this date and all forecast horizons.'};
 const window=rows?.slice(-252);
 if(ctx.index<251||window?.length!==252||!window.every((b,j)=>validBar(b)&&b.date===c.calendar[ctx.index-251+j].date))return {reason:'Requires 252 consecutive completed sessions ending '+ctx.origin+'.'};
 const spot=window.at(-1).close;
 const returns=window.slice(-121).slice(1).map((b,j)=>Math.log(b.close/window[window.length-121+j].close));
 if(returns.some(r=>!Number.isFinite(r)||Math.abs(r)>.5))return {reason:'Abnormal return or corporate-action discontinuity.'};
 const g=Q?.fitGarch(returns);
 if(!g)return {reason:'GARCH variance unavailable.'};
 const h30=window.slice(-31).slice(1).map((b,j)=>Math.log(b.close/window[window.length-31+j].close));
 const mean=h30.reduce((a,b)=>a+b,0)/30, daily=h30.reduce((a,b)=>a+(b-mean)**2,0)/29;
 if(!positive(daily))return {reason:'Historical variance unavailable.'};
 const forecasts={};
 for(const h of H){
  const variance=Q.forecast(g,h),fit=c.horizons[h];
  if(!positive(variance))return {reason:'Variance forecast unavailable.'};
  const q=fit.q.map(z=>price(spot,z*Math.sqrt(variance))),b=fit.b.map(z=>price(spot,z));
  if(!ordered(q)||!ordered(b))return {reason:'Invalid price range.'};
  forecasts[h]={h,target:ctx.targets[h],low:q[0],median:q[1],high:q[2],benchmark:b,variance,baselineVariance:daily*h,annualVol:Math.sqrt(variance*252/h)};
 }
 return {version:c.version,ticker,feed,adjustment,origin:ctx.origin,spot,preOpen:ctx.preOpen,forecasts,history:window.slice(-25),calendarIndex:ctx.index};
}
function evaluate(record,rows,c){
 if(record.version!==VERSION||!validate(c)||record.feed!==c.feed||!positive(record.spot)||!Array.isArray(rows))return null;
 const origin=rows.findIndex(b=>b.date===record.origin),end=rows.findIndex(b=>b.date===record.target);
 if(end<0)return null;
 if(origin<0||end-origin!==record.h||!positive(rows[origin]?.close)||Math.abs(rows[origin].close/record.spot-1)>.0001)return {excluded:'Origin history changed or incomplete'};
 const k=c.calendar.findIndex(x=>x.date===record.origin);
 const slice=rows.slice(origin,end+1);
 if(k<0||!slice.every((b,j)=>validBar(b)&&b.date===c.calendar[k+j]?.date))return {excluded:'Missing exchange session'};
 const r=slice.slice(1).map((b,j)=>Math.log(b.close/slice[j].close));
 if(r.some(x=>Math.abs(x)>.5||!Number.isFinite(x)))return {excluded:'Abnormal return or corporate action'};
 const actual=slice.at(-1).close,rv=r.reduce((a,b)=>a+b*b,0),y=Math.log(actual/record.spot);
 const pin=(q)=>q.reduce((sum,x,i)=>{const e=y-Math.log(x/record.spot),a=[.1,.5,.9][i];return sum+Math.max(a*e,(a-1)*e);},0)/3;
 return {actual,covered:actual>=record.low&&actual<=record.high,baselineCovered:actual>=record.benchmark[0]&&actual<=record.benchmark[2],pinball:pin([record.low,record.median,record.high]),baselinePinball:pin(record.benchmark),qlike:Math.log(record.variance)+rv/record.variance,baselineQlike:Math.log(record.baselineVariance)+rv/record.baselineVariance};
}
return Object.freeze({H,VERSION,validate,context,prepare,evaluate,clock,historyFeed,selectCalibration});
});
