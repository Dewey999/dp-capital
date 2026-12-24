(function(root){
'use strict';
// NYSE equity sessions. Includes the January 9, 2025 national day of mourning.
// Session list copied from the reviewed market clock, NYSE 2023–2028.
// Dates outside the published coverage fail closed; do not guess holidays.
const DAY=86400000;
const holidays=new Set([
 '2023-01-02','2023-01-16','2023-02-20','2023-04-07','2023-05-29','2023-06-19','2023-07-04','2023-09-04','2023-11-23','2023-12-25',
 '2024-01-01','2024-01-15','2024-02-19','2024-03-29','2024-05-27','2024-06-19','2024-07-04','2024-09-02','2024-11-28','2024-12-25',
 '2025-01-01','2025-01-09','2025-01-20','2025-02-17','2025-04-18','2025-05-26','2025-06-19','2025-07-04','2025-09-01','2025-11-27','2025-12-25',
 '2026-01-01','2026-01-19','2026-02-16','2026-04-03','2026-05-25','2026-06-19','2026-07-03','2026-09-07','2026-11-26','2026-12-25','2027-01-01','2027-01-18','2027-02-15','2027-03-26','2027-05-31','2027-06-18','2027-07-05','2027-09-06','2027-11-25','2027-12-24','2028-01-17','2028-02-21','2028-04-14','2028-05-29','2028-06-19','2028-07-04','2028-09-04','2028-11-23','2028-12-25']);
const early=new Set(['2023-07-03','2023-11-24','2024-07-03','2024-11-29','2024-12-24','2025-07-03','2025-11-28','2025-12-24','2026-11-27','2026-12-24','2027-11-26','2028-07-03','2028-11-24']);
const fmt=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
function parts(now){return Object.fromEntries(fmt.formatToParts(now).map(x=>[x.type,x.value]));}
function key(t){return new Date(t).toISOString().slice(0,10);}
function dateMs(s){
 if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s))return NaN;
 const t=Date.parse(s+'T00:00:00Z');return Number.isFinite(t)&&key(t)===s?t:NaN;
}
function session(day){
 const t=dateMs(day);if(!Number.isFinite(t)||day<'2023-01-01'||day>'2028-12-31')return null;
 const weekday=new Date(t).getUTCDay();
 return weekday!==0&&weekday!==6&&!holidays.has(day);
}
function easternInstant(day,minutes){
 const t=dateMs(day);if(!Number.isFinite(t))return NaN;
 const wall=t+minutes*60000;let guess=wall;
 for(let i=0;i<4;i++){const p=parts(guess),observed=Date.UTC(+p.year,+p.month-1,+p.day,+p.hour,+p.minute,+p.second),delta=wall-observed;if(!delta)return guess;guess+=delta;}
 return NaN;
}
// Cache only dates inside this schedule revision.
const schedule=new Map();
function hours(day){
 if(session(day)!==true)return null;
 if(!schedule.has(day))schedule.set(day,Object.freeze({open:easternInstant(day,570),close:easternInstant(day,early.has(day)?780:960)}));
 return schedule.get(day);
}
function closeTime(day){return hours(day)?.close??null;}
function state(now){
 if(!Number.isSafeInteger(now)||Math.abs(now)>8640000000000000)return {market:'unknown'};
 const p=parts(now),day=p.year+'-'+p.month+'-'+p.day,h=hours(day);
 return {day,market:!h?(session(day)===null?'unknown':'closed'):now<h.open?'premarket':now<h.close?'regular':'afterhours'};
}
function horizon(issueTimestamp,dte){
 const {day,market}=state(issueTimestamp);
 if(market!=='regular'||!Number.isInteger(dte)||dte<1||dte>90)return null;
 const expectedSessions=[];
 // Only full daily candles strictly after issue. Never silently substitute a different expiration.
 for(let i=1;i<=dte;i++){
  const date=key(dateMs(day)+DAY*i);
  if(session(date)===null)return null;
  if(session(date))expectedSessions.push(date);
 }
 if(!expectedSessions.length||expectedSessions.at(-1)!==key(dateMs(day)+DAY*dte))return null;
 return {issueSession:day,expirationDate:key(dateMs(day)+DAY*dte),expectedSessions};
}
// For a fixed New York calendar date, the completed-session suffix changes
// only at that day's exact close. Keep one bounded window per JS context.
// Return a copy, including on the first call, so callers can mutate safely.
let completedWindow=null;
function expectedCompleted(now,count=61){
 if(!Number.isFinite(now)||!Number.isSafeInteger(count)||count<1||count>750)return null;
 const p=parts(now),today=p.year+'-'+p.month+'-'+p.day,days=[];
 const close=closeTime(today),closed=close!==null&&now>=close;
 if(completedWindow?.today===today&&completedWindow.closed===closed&&completedWindow.days.length>=count)
  return completedWindow.days.slice(-count);
 for(let t=dateMs(today);days.length<count;t-=DAY){
  const day=key(t),isSession=session(day);
  if(isSession===null)return null;
  // Only today's New York session can still be incomplete. All earlier
  // local dates precede now; avoid converting open/close on each prior day.
  if(isSession&&(day!==today||closed))days.push(day);
 }
 completedWindow={today,closed,days:days.reverse()};
 return days.slice();
}
function inspectRecent(bars,now,count=61){
 const expected=expectedCompleted(now,count);
 if(!expected)return {ok:false,reason:'Session calendar coverage unavailable',expectedLast:null,missing:[]};
 const expectedLast=expected.at(-1);
 const no=(reason,missing=[])=>({ok:false,reason,expectedLast,missing});
 if(!Array.isArray(bars)||!bars.length)return no('No completed daily bars',expected);
 // Generic full-history OHLC and adjustment integrity checks still apply upstream.
 let previous='';
 for(const b of bars){
  if(!b||!Number.isFinite(dateMs(b.date))||b.date<=previous)return no('Invalid, duplicate or unordered history');
  previous=b.date;
 }
 if(bars.at(-1).date>expectedLast)return no('History contains a not-yet-completed or future session');
 const seen=new Set(bars.map(b=>b.date)),missing=expected.filter(day=>!seen.has(day));
 if(bars.at(-1).date!==expectedLast)return no('Latest completed session missing',missing);
 const recent=bars.filter(b=>b.date>=expected[0]).map(b=>b.date);
 if(missing.length)return no('Recent exchange sessions missing',missing);
 if(recent.length!==expected.length||recent.some((day,i)=>day!==expected[i]))return no('Unexpected non-session date in recent history');
 return {ok:true,reason:'Exact completed-session coverage verified',expectedLast,missing:[]};
}
const api={state,hours,horizon,session,closeTime,expectedCompleted,inspectRecent};
if(typeof module==='object'&&module.exports)module.exports=api;
else root.dpExchange=Object.freeze(api);
})(globalThis);
