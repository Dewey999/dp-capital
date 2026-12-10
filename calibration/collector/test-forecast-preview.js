'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),F=require('../../forecast-preview.js');
function fixture(){
 const c={version:F.VERSION,feed:'iex',adjustment:'split',cutoff:'2025-10-20',symbols:['X'],calendarStart:'2024-01-01',calendarEnd:'2027-12-31',calendar:[],horizons:{}};
 for(let t=Date.parse(c.calendarStart);t<=Date.parse(c.calendarEnd);t+=86400000){const d=new Date(t);if([0,6].includes(d.getUTCDay()))continue;c.calendar.push({date:d.toISOString().slice(0,10),open:'09:30',close:'16:00'});}
 for(const h of F.H)c.horizons[h]={q:[-1.3,0,1.3],b:[-.03,0,.03],n:2000};
 const now=Date.parse('2026-12-10T14:00:00Z'),ctx=F.context(c,now),rows=c.calendar.slice(ctx.index-251,ctx.index+1).map((d,i)=>{const p=100+i*.1+Math.sin(i/3)*2;return {date:d.date,open:p,close:p,low:p-1,high:p+1,volume:1000};});
 return {c,now,ctx,rows};
}
test('forecast preview is causal, exact-session and fails closed',()=>{
 const {c,now,ctx,rows}=fixture(),input={ticker:'X',feed:'iex',adjustment:'split',now,rows},before=JSON.stringify(rows);
 const p=F.prepare(c,input);assert.ok(p.forecasts);assert.equal(p.origin,ctx.origin);assert.equal(p.preOpen,true);assert.equal(p.forecasts[5].target,ctx.targets[5]);assert.equal(JSON.stringify(rows),before);
 for(const h of F.H){let a=p.forecasts[h];assert.ok(a.low<a.median&&a.median<a.high&&a.variance>0);}
 assert.ok(F.prepare(c,{...input,feed:'sip'}).reason);assert.ok(F.prepare(c,{...input,adjustment:'raw'}).reason);assert.ok(F.prepare(c,{...input,ticker:'Y'}).reason);
 assert.ok(F.prepare(c,{...input,rows:rows.slice(1)}).reason);const gap=rows.slice();gap[30]={...gap[31]};assert.ok(F.prepare(c,{...input,rows:gap}).reason);
 assert.equal(F.context(c,Date.parse('2026-12-10T15:00:00Z')).preOpen,false);
 assert.ok(F.prepare(c,{...input,now:Date.parse('2026-12-10T22:00:00Z')}).reason);
});
test('score only complete outcomes, exclude changed origin',()=>{
 const {c,now,rows,ctx}=fixture(),p=F.prepare(c,{ticker:'X',feed:'iex',adjustment:'split',now,rows});
 const r={...p.forecasts[1],spot:p.spot,origin:p.origin,version:p.version,feed:p.feed};
 assert.equal(F.evaluate(r,rows,c),null);const end={...rows.at(-1),date:ctx.targets[1]};
 const scored=F.evaluate(r,[...rows,end],c);assert.ok(scored.covered);assert.ok(Number.isFinite(scored.pinball));
 const revised=rows.slice();revised[revised.length-1]={...revised.at(-1),close:p.spot*.9};assert.ok(F.evaluate(r,[...revised,end],c).excluded);
});

test('forecast history feed is accepted only for verified split-adjusted daily source labels',()=>{
 assert.equal(F.historyFeed('Alpaca IEX · daily · split-adjusted'),'iex');
 assert.equal(F.historyFeed('Alpaca SIP · daily · split-adjusted'),'sip');
 for(const s of ['Alpaca IEX','Alpaca IEX · daily · raw','Alpaca IEX · 5Min · split-adjusted','unverified IEX split-adjusted','',null])assert.equal(F.historyFeed(s),null);
});

test('native SIP and IEX use matching calibration; cross-feed score is denied',()=>{
 const {c,now,rows}=fixture(),sip={...c,feed:'sip',horizons:Object.fromEntries(F.H.map(h=>[h,{...c.horizons[h],q:[-1.5,.1,1.4]}]))},both={iex:c,sip};
 assert.equal(F.selectCalibration(both,'Alpaca SIP · daily · split-adjusted'),sip);
 assert.equal(F.selectCalibration(both,'Alpaca IEX · daily · split-adjusted'),c);
 assert.equal(F.selectCalibration({sip:c},'Alpaca SIP · daily · split-adjusted'),null);
 const p=F.prepare(sip,{ticker:'X',feed:'sip',adjustment:'split',now,rows}),q=F.prepare(c,{ticker:'X',feed:'iex',adjustment:'split',now,rows});
 assert.ok(p.forecasts&&q.forecasts);assert.notEqual(p.forecasts[1].low,q.forecasts[1].low);
 assert.equal(F.evaluate({...p.forecasts[1],feed:'sip',version:p.version,spot:p.spot,origin:p.origin},rows,c),null);
});
