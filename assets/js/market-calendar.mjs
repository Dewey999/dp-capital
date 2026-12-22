// Display-only calendar. Dates are civil dates in America/New_York, not local-browser dates.
const DAY=86400000;
const utc=day=>Date.parse(day+'T00:00:00Z');
const date=t=>new Date(t).toISOString().slice(0,10);
const shift=(day,n)=>date(utc(day)+n*DAY);
const monthStart=day=>day.slice(0,7)+'-01';
export const moveMonth=(day,n)=>{const d=new Date(utc(monthStart(day)));d.setUTCMonth(d.getUTCMonth()+n);return date(+d);};
const monthFmt=new Intl.DateTimeFormat('en-US',{month:'long',year:'numeric',timeZone:'UTC'});
const dayFmt=new Intl.DateTimeFormat('en-US',{weekday:'short',month:'short',day:'numeric',timeZone:'UTC'});
const timeFmt=new Intl.DateTimeFormat('en-US',{hour:'numeric',minute:'2-digit',timeZone:'America/New_York'});
const sources={
 exchange:['NYSE','https://www.nyse.com/trade/hours-calendars'],
 options:['OIC','https://www.optionseducation.org/optionsoverview/options-basics'],
 bls:['BLS 2027','https://www.bls.gov/schedule/2027/'],
 bls26:['BLS Dec 2026','https://www.bls.gov/schedule/2026/12_sched_list.htm'],
 bea:['BEA release schedule','https://www.bea.gov/news/schedule'],
 bea27:['BEA 2027 (next-year schedule)','https://www.bea.gov/news/schedule/next-year'],
 fed:['Federal Reserve (revised Nov 12)','https://www.federalreserve.gov/newsevents/pressreleases/monetary20261112a.htm'],
 fed26:['Federal Reserve','https://www.federalreserve.gov/newsevents/pressreleases/monetary20261209a.htm'],
 earnings:['Finnhub','https://finnhub.io/docs/api/earnings-calendar']
};
export const reviewed='2026-12-21';
const categories={all:'All events',macro:'Economic',earnings:'Earnings',exchange:'Market hours',options:'Options'};
function macro(day,title,time,source,status='Published schedule'){return {day,title,time,source,status,category:'macro'};}
// Explicit published dates, never repeat a previous year's release pattern.
// BLS series for January–December 2027, matched against its annual calendar.
const macroEvents=[
 macro('2026-12-04','Jobs / NFP','8:30 AM','bls26'),
 macro('2026-12-10','CPI inflation','8:30 AM','bls26'),
 macro('2026-12-15','PPI inflation','8:30 AM','bls26'),
 macro('2026-12-09','FOMC decision','2:00 PM','fed26'),
 macro('2026-12-23','GDP (third estimate)','8:30 AM','bea'),
 macro('2026-12-23','PCE / Personal income & outlays','8:30 AM','bea')
];
for(const [title,days] of [
 ['Jobs / NFP',[8,5,5,2,7,4,2,6,3,8,5,3]],
 ['CPI inflation',[13,11,10,13,12,10,14,11,14,14,10,10]],
 ['PPI inflation',[14,12,12,14,13,11,15,10,10,15,12,15]]
])days.forEach((d,i)=>macroEvents.push(macro('2027-'+String(i+1).padStart(2,'0')+'-'+String(d).padStart(2,'0'),title,'8:30 AM','bls')));
[28,25,31,29,27,25,29,25,30,28,24,22].forEach((d,i)=>{
 const day='2027-'+String(i+1).padStart(2,'0')+'-'+d;
 macroEvents.push(macro(day,'GDP ('+['advance','second','third'][i%3]+' estimate)','8:30 AM','bea27'));
 macroEvents.push(macro(day,'PCE / Personal income & outlays','8:30 AM','bea27'));
});
for(const day of ['2027-01-27','2027-03-17','2027-04-28','2027-06-09','2027-07-28','2027-09-15','2027-11-17','2028-01-26'])
 macroEvents.push(macro(day,'FOMC decision','Time not specified','fed','Tentative'));
macroEvents.push(macro('2027-10-27','FOMC strategy meeting (no rate decision)','Time not specified','fed','Tentative'));
export function monthEvents(month,exchange){
 const start=monthStart(month),end=moveMonth(start,1),out=macroEvents.filter(e=>e.day>=start&&e.day<end);
 for(let day=start;day<end;day=shift(day,1)){
  const weekday=new Date(utc(day)).getUTCDay(),session=exchange.session(day);
  if(session===false&&weekday!==0&&weekday!==6)out.push({day,title:'NYSE holiday / closed',time:'All day',category:'exchange',source:'exchange',status:'Published schedule'});
  if(session===true){
   const close=timeFmt.format(exchange.hours(day).close);
   if(close!=='4:00 PM')out.push({day,title:'NYSE early close',time:close,category:'exchange',source:'exchange',status:'Published schedule'});
  }
 }
 // Include a Friday just beyond month-end if its holiday-adjusted expiry is in this month.
 for(let day=start;day<shift(end,7);day=shift(day,1)){
  if(new Date(utc(day)).getUTCDay()!==5||exchange.session(day)===null)continue;
  let expiry=day;
  while(exchange.session(expiry)===false)expiry=shift(expiry,-1);
  if(exchange.session(expiry)!==true||(expiry<start||expiry>=end))continue;
  const d=Number(day.slice(-2)),monthly=d>=15&&d<=21,quarterly=monthly&&[3,6,9,12].includes(Number(day.slice(5,7)));
  out.push({day:expiry,title:quarterly?'Triple witching / monthly expiry':monthly?'Standard monthly options expiry':'Standard weekly options expiry',time:'Contract-specific',category:'options',source:'options',status:'Calculated · verify contract'});
 }
 return out.sort(sortEvents);
}
function sortEvents(a,b){return a.day.localeCompare(b.day)||a.title.localeCompare(b.title);}
export function earningsEvents(ticker,events,today,until){
 const out=[],seen=new Set();
 for(const e of Array.isArray(events)?events:[]){
  const day=e?.date;
  if(typeof day!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(day)||!Number.isFinite(utc(day))||date(utc(day))!==day||day<today||day>until||seen.has(day))continue;
  seen.add(day);
  const time=({bmo:'Before market open',amc:'After market close',dmh:'During market hours'})[e.hour]||'Time not reported';
  out.push({day,title:ticker+' earnings',category:'earnings',source:'earnings',time,status:'Provider estimate · verify with issuer'});
 }
 return out;
}
export function coverage(month,exchange,today){
 const messages=[];
 if(exchange.session(monthStart(month))===null)messages.push('NYSE / options coverage unavailable for this month.');
 const m=month.slice(0,7);
 if(m<'2026-12'||m>'2027-12')messages.push(m==='2028-01'?'Macro coverage partial: only published FOMC date.':'Macro schedule unavailable for this month.');
 if(today>shift(reviewed,45))messages.push('Official schedule review overdue; dates may have changed.');
 return messages;
}
function node(tag,cls,text){const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n;}
function sourceLink(key){const [title,url]=sources[key];const a=node('a','',title);a.href=url;a.target='_blank';a.rel='noopener noreferrer';return a;}
export function mount(host,{exchange,today,context,upcoming}){
 let month=monthStart(today()),filter='all',selected=null,rows=[],status='',scope='',run=0,busy=false,timer=null;
 host.innerHTML='<div class="mc-top"><div class="mc-controls"><button type="button" data-move="-1" aria-label="Previous month">‹</button><h2 aria-live="polite"></h2><button type="button" data-move="1" aria-label="Next month">›</button><button type="button" data-today>Today</button></div><span class="mc-zone">Eastern Time (ET)</span></div><div class="mc-filters" aria-label="Filter events"></div><div class="mc-layout"><div class="mc-grid-wrap"><div class="mc-grid" aria-label="Month calendar"></div></div><aside class="mc-agenda"><div class="mc-agenda-head"><h3></h3><button type="button" data-clear hidden>Show month</button></div><div class="mc-list"></div></aside></div><div class="mc-status" role="status"></div><div class="mc-sources"></div>';
 const $=s=>host.querySelector(s),grid=$('.mc-grid'),list=$('.mc-list'),filters=$('.mc-filters');
 for(const [key,label] of Object.entries(categories)){
  const b=node('button','mc-filter',label);b.type='button';b.dataset.category=key;b.onclick=()=>{filter=key;selected=null;paint();if(key==='all'||key==='earnings')void load();};filters.append(b);
 }
 const change=n=>{month=moveMonth(month,n);selected=null;paint();void load();};
 host.querySelectorAll('[data-move]').forEach(b=>b.onclick=()=>change(Number(b.dataset.move)));
 $('[data-today]').onclick=()=>{month=monthStart(today());selected=null;paint();void load();};
 $('[data-clear]').onclick=()=>{selected=null;paint();};
 const sourceBox=$('.mc-sources');
 sourceBox.append(node('span','', 'Official schedule reviewed '+reviewed+' · '));
 for(const key of ['exchange','options','bls','bea','fed','earnings'])sourceBox.append(sourceLink(key));
 function paint(){
  const first=month,last=moveMonth(month,1),current=today(),events=[...monthEvents(month,exchange),...rows.filter(e=>e.day>=first&&e.day<last)].sort(sortEvents).filter(e=>filter==='all'||e.category===filter);
  $('.mc-controls h2').textContent=monthFmt.format(utc(month));
  for(const b of filters.children)b.setAttribute('aria-pressed',String(b.dataset.category===filter));
  const focused=grid.contains(document.activeElement)?document.activeElement.dataset.day:null;
  grid.replaceChildren(...['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(d=>node('span','mc-weekday',d)));
  const start=shift(first,-new Date(utc(first)).getUTCDay());
  for(let i=0;i<42;i++){
   const day=shift(start,i),inMonth=day>=first&&day<last;
   const box=node('button','mc-day');box.type='button';box.disabled=!inMonth;
   box.dataset.day=day;box.setAttribute('aria-pressed',String(day===selected));if(day===current)box.setAttribute('aria-current','date');
   box.append(node('span','mc-date',String(Number(day.slice(-2)))));
   const daily=inMonth?events.filter(e=>e.day===day):[];
   box.setAttribute('aria-label',day+' · '+daily.length+' events');
   for(const e of daily.slice(0,3)){const chip=node('span','mc-chip',e.title);chip.dataset.category=e.category;chip.title=e.title;box.append(chip);}
   if(daily.length>3)box.append(node('span','mc-more','+'+(daily.length-3)+' more'));
   box.onclick=()=>{selected=selected===day?null:day;paint();grid.querySelector('[data-day="'+day+'"]')?.focus();};grid.append(box);
  }
  if(focused)grid.querySelector('[data-day="'+focused+'"]')?.focus({preventScroll:true});
  const agenda=events.filter(e=>selected?e.day===selected:month===monthStart(current)?e.day>=current:true);
  $('.mc-agenda h3').textContent=selected?dayFmt.format(utc(selected)):month===monthStart(current)?'Upcoming this month':'Events this month';
  $('[data-clear]').hidden=!selected;list.replaceChildren();
  for(const e of agenda){
   const item=node('div','mc-event');item.dataset.category=e.category;
   const dateLabel=node('time','mc-event-date',dayFmt.format(utc(e.day)));dateLabel.dateTime=e.day;
   const detail=node('div','mc-detail');detail.append(node('strong','',e.title),node('span','',e.time+' · '+e.status),sourceLink(e.source));
   item.append(dateLabel,detail);list.append(item);
  }
  if(!agenda.length)list.append(node('p','mc-empty','No matching published events.'));
  $('.mc-status').textContent=[...coverage(month,exchange,current),status].filter(Boolean).join(' ');
 }
 function reset(){++run;busy=false;rows=[];scope='';status='';clearInterval(timer);timer=null;host.hidden||paint();}
 async function load(){
  const c=context(),current=today(),until=shift(current,90),key=JSON.stringify([c.scope,current,c.symbols]);
  if(key!==scope){++run;busy=false;rows=[];scope=key;status='';}
  if(!c.active){reset();return;}
  if(!c.connected){rows=[];status='Connect Finnhub to see watchlist earnings.';paint();return;}
  if(!c.symbols.length){status='Add watchlist stocks to see their earnings.';paint();return;}
  if(moveMonth(month,1)<=current||month>until){status='Earnings coverage: today through '+until+' only.';paint();return;}
  if(filter!=='all'&&filter!=='earnings'){paint();return;}
  if(busy)return;
  busy=true;const token=++run;const next=[];let failed=0,oldest=Infinity;
  const valid=()=>{const x=context();return token===run&&x.active&&x.connected&&JSON.stringify([x.scope,today(),x.symbols])===key;};
  status='Checking watchlist earnings…';paint();
  try{
   for(const ticker of c.symbols){
    if(!valid())return;
    const e=upcoming(ticker),pending=e.status==='loading';
    try{if(pending)await e.promise;if(e.status!=='ready'||!Array.isArray(e.events))throw Error('Unavailable');next.push(...earningsEvents(ticker,e.events,current,until));oldest=Math.min(oldest,e.at);}catch{failed++;}
    if(!valid())return;
    rows=next.slice(); // scoped partial results; never write another account's data
    if(pending){status='Checking watchlist earnings · '+(next.length)+' dates found…';paint();await new Promise(resolve=>setTimeout(resolve,4000));}
   }
   if(!valid())return;
   status='Finnhub earnings estimates · '+(c.symbols.length-failed)+'/'+c.symbols.length+' stocks checked · through '+until+(Number.isFinite(oldest)?' · oldest check '+dayFmt.format(utc(exchange.state(oldest).day))+' '+timeFmt.format(oldest)+' ET':'')+(failed?' · '+failed+' unavailable.':' · dates may change.');
   paint();
  }finally{if(token===run)busy=false;}
 }
 function show(){if(!timer)timer=setInterval(()=>{void load();},60000);paint();void load();}
 function hide(){reset();}
 return {show,hide};
}
