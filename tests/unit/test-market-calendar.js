const test=require('node:test'),assert=require('node:assert/strict');
const exchange=require('../../assets/js/exchange-calendar.js');
const fs=require('node:fs');
const mod=import('../../assets/js/market-calendar.mjs');
test('NYSE holidays, early close and cross-month holiday-adjusted weekly expiration',async()=>{
 const {monthEvents}=await mod;
 const dec=monthEvents('2026-12-01',exchange);
 assert(dec.some(e=>e.day==='2026-12-24'&&e.category==='exchange'&&e.time==='1:00 PM'));
 assert(dec.some(e=>e.day==='2026-12-25'&&e.category==='exchange'));
 assert(dec.some(e=>e.day==='2026-12-24'&&e.category==='options'));
 assert(dec.some(e=>e.day==='2026-12-31'&&e.category==='options'));
 assert(!dec.some(e=>e.day==='2026-12-25'&&e.category==='options'));
 const june=monthEvents('2027-06-01',exchange);
 assert(june.some(e=>e.day==='2027-06-17'&&e.title.includes('Triple witching')));
 assert(!june.some(e=>e.day==='2027-06-18'&&e.category==='options'));
});
test('verified macro schedules include revised 2027 Fed dates and do not extrapolate',async()=>{
 const {monthEvents,coverage,moveMonth}=await mod;
 const jan=monthEvents('2027-01-01',exchange);
 for(const [day,title] of [['08','Jobs / NFP'],['13','CPI inflation'],['14','PPI inflation'],['27','FOMC decision'],['28','GDP (advance estimate)'],['28','PCE / Personal income & outlays']])assert(jan.some(e=>e.day==='2027-01-'+day&&e.title===title));
 assert(monthEvents('2027-11-01',exchange).some(e=>e.day==='2027-11-17'&&e.title==='FOMC decision'&&e.status==='Tentative'));
 assert(!monthEvents('2027-12-01',exchange).some(e=>e.title==='FOMC decision'));
 assert(monthEvents('2027-10-01',exchange).some(e=>e.title.includes('no rate decision')));
 assert.deepEqual(monthEvents('2029-01-01',exchange),[]);
 assert(coverage('2029-01-01',exchange,'2029-01-01').some(e=>e.includes('unavailable')));
 assert(coverage('2027-01-01',exchange,'2027-03-01').some(e=>e.includes('overdue')));
 assert.equal(moveMonth('2026-12-01',1),'2027-01-01');
 assert.equal(moveMonth('2027-01-01',-1),'2026-12-01');
});
test('earnings invalid dates, duplicate records, out-of-window dates, unknown timing',async()=>{
 const {earningsEvents}=await mod;
 const actual=earningsEvents('TEST',[{date:'2027-02-30'},{date:'2026-12-31'},{date:'2027-01-05',hour:'amc'},{date:'2027-01-05',hour:'bmo'},{date:'2027-01-06',hour:'unknown'},{date:'2027-05-01'}],'2027-01-01','2027-03-31');
 assert.equal(actual.length,2);assert.equal(actual[0].time,'After market close');assert.equal(actual[1].time,'Time not reported');assert.equal(actual[0].title,'TEST earnings');
});
test('lazy calendar uses existing earnings cache and authenticated scope, no engine inputs',()=>{
 const html=fs.readFileSync('index.html','utf8'),js=fs.readFileSync('assets/js/market-intelligence.js','utf8');
 assert.match(html,/id="v122CalendarTab" role="tab" aria-selected="false"/);
 assert.match(html,/id="dpMarketCalendar" role="tabpanel" aria-labelledby="v122CalendarTab" hidden/);
 assert.doesNotMatch(html,/market-calendar\.(mjs|css)/);
 assert.match(js,/if\(!calendarContext\(\).active\)/);
 assert.match(js,/upcoming:dpUpcomingFor/);
 assert.match(js,/scope:JSON.stringify\(\[activeUid,dpCredentialGeneration\]\)/);
});
