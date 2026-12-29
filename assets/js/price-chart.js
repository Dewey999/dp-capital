/* Display only; provider OHLCV remains unchanged. Quote-only overlay is not provider OHLCV. */
(function(root){
'use strict';
const valid=b=>b&&[b.open,b.high,b.low,b.close,b.volume].every(Number.isFinite)&&b.low>0&&b.volume>=0&&b.low<=Math.min(b.open,b.close)&&b.high>=Math.max(b.open,b.close);
const stamp=b=>{const r=b.timestamp??b.time??b.date??b.t;return typeof r==='number'?(r<1e12?r*1000:r):typeof r==='string'&&r.includes('T')?Date.parse(r):NaN;};
function intraday(r,ticker,cal,now){if(r?.ticker!==ticker||!Array.isArray(r.bars)||typeof r.day!=='string'||r.day>cal.state(now).day)return [];const h=cal.hours(r.day);if(!h)return [];const m=new Map();for(const b of r.bars){const t=stamp(b);if(valid(b)&&t>=h.open&&t<h.close&&t<=now)m.set(t,{...b,t});}return [...m.values()].sort((a,b)=>a.t-b.t);}
function weekRows(r,ticker,feed,cal,now,count=5){
 if(r?.chartVersion!=='week-v1'||r.ticker!==ticker||r.intervalMinutes!==30||r.adjustment!=='split'||
    !['sip','iex'].includes(r.feed)||r.feed!==String(feed).toLowerCase()||!Array.isArray(r.bars))return [];
 const sessions=cal.expectedCompleted(now,count);
 if(!sessions)return [];
 const {day,market}=cal.state(now),halfHour=1800000;
 const byDay=new Map(sessions.map(d=>[d,new Map()]));
 if(market==='regular')byDay.set(day,new Map());
 for(const b of r.bars){
  const t=stamp(b);
  if(!valid(b)||!Number.isFinite(t)||t+halfHour>now)continue;
  // US regular-session opens and closes are on the same UTC date.
  const date=new Date(t).toISOString().slice(0,10),bucket=byDay.get(date);
  if(!bucket)continue;
  const h=cal.hours(date);
  if(t>=h.open&&t+halfHour<=h.close&&(t-h.open)%halfHour===0)bucket.set(t,{...b,date,t});
 }
 const days=[...byDay.values()];
 if(days.length>count&&!days.at(-1).size)days.pop();
 const selected=days.slice(-count);
 if(selected.some(d=>!d.size))return [];
 return selected.flatMap(d=>[...d.values()].sort((a,b)=>a.t-b.t));
}
function weeklyHistory(r,ticker,feed,cal,now){
 // Reuse earlier completed sessions in the response without widening the chart.
 for(let count=10;count>=5;count--){
  const rows=weekRows(r,ticker,feed,cal,now,count);
  if(rows.length&&new Set(rows.map(b=>b.date)).size>=5)return rows;
 }
 return [];
}
async function loadSession(client,cal,signal,retainedDay,clock=Date.now){
 let r;
 try{r=await client.load(signal);}catch(error){if(signal.aborted)throw error;}
 const now=clock(),state=cal.state(now);
 const target=state.market==='regular'?state.day:cal.expectedCompleted(now,1)?.[0];
 if(!target||signal.aborted)return null;
 const rows=r?.day===target?intraday(r,client.ticker,cal,now):[];
 if(rows.length)return {day:target,rows,source:r.source||'Alpaca'};
 // Keep any existing five-minute chart through a failed closed-market refresh.
 if(state.market==='regular'||target===retainedDay||!client.loadWeek)return null;
 const history=await client.loadWeek(signal);
 const fallback=weekRows(history,client.ticker,client.feed,cal,now,1);
 return fallback.length?{day:target,rows:fallback,source:'Alpaca',halfHourly:true}:null;
}
function dailyRows(rows){return (Array.isArray(rows)?rows:[]).filter(b=>valid(b)&&/^\d{4}-\d{2}-\d{2}$/.test(b.date)).sort((a,b)=>a.date.localeCompare(b.date));}
function range(rows){if(!rows.length)return null;let low=Infinity,high=-Infinity,volume=0;for(const b of rows){low=Math.min(low,b.low);high=Math.max(high,b.high);volume+=b.volume;}return {low,high,volume};}
function cutoff(day,n){return new Date(Date.parse(day+'T00:00:00Z')-n*86400000).toISOString().slice(0,10);}
function select(rows,period,day){if(period==='MAX')return rows;const start=period==='YTD'?day.slice(0,4)+'-01-01':cutoff(day,{'1W':7,'1M':31,'3M':93,'6M':183,'1Y':365}[period]||7);return rows.filter(b=>b.date>=start&&b.date<=day);}
const PRICE_PAD=12;
function cursorPrice(y,low,high,height,pad=PRICE_PAD){return Number.isFinite(y)&&height>2*pad&&y>=pad&&y<=height-pad?high-(y-pad)/(height-2*pad)*(high-low):null;}
function candleWidth(step){return Math.max(1,Math.min(40,step*.62));}
// Keep fallback daily bars together on wide screens. The axes and S/R
// overlays still span the full plot. Use this same origin for pointer hits.
function plotSlots(pw,count,weekly){
 const step=weekly?Math.min(pw/count,96):pw/count;
 return {step,left:weekly?(pw-step*count)/2:0,width:weekly?Math.max(1,Math.min(20,step*.44)):candleWidth(step)};
}
// Left-align sparse five-minute sessions. Missing intervals occupy space but have no hover target.
function intradaySlots(pw,rows,interval=QUOTE_INTERVAL){
 const positions=rows.map(b=>Math.round((b.t-rows[0].t)/interval));
 const span=positions.at(-1)+1,step=Math.min(56,pw/span);
 return {positions,step,left:0,width:Math.max(1,Math.min(24,step*.62))};
}
function slotAt(x,{left,step,count,positions}){
 const slot=Math.floor((x-left)/step);
 if(positions)return positions.indexOf(slot);
 return slot>=0&&slot<count?slot:-1;
}
function zoneDistance(z,p){if(!z||!Number.isFinite(z.low)||!Number.isFinite(z.high)||z.low<=0||z.high<z.low||!Number.isFinite(p)||p<=0)return null;return p<z.low?(z.low-p)/p*100:p>z.high?(z.high-p)/p*100:0;}
const volumeFmt=new Intl.NumberFormat('en-US',{maximumFractionDigits:4});
function fullVolume(v){return Number.isFinite(v)&&v>=0?volumeFmt.format(v):'—';}
function rangeMarker(r,p){if(!r||!Number.isFinite(r.low)||!Number.isFinite(r.high)||r.low<=0||r.high<r.low)return null;if(!Number.isFinite(p)||p<=0)return {position:null,status:'unavailable'};return {position:p<r.low?0:p>r.high?100:r.high===r.low?50:Math.max(0,Math.min(100,(p-r.low)/(r.high-r.low)*100)),status:p<r.low?'below':p>r.high?'above':'within'};}
const AXIS=72,TAG_H=18;
// Reserve the cursor/live-price column on wider layouts, between the
// structural captions and the static grid scale. Small charts overlay it
// inside the plot, leaving the structural and static axis labels intact.
function priceRails(w,{axisWidth,tagWidth:neededTag,gutterWidth}){
 const axis=Math.min(Math.floor(w*.45),Math.max(28,axisWidth)),axisLeft=w-axis;
 const rail=w>=500?neededTag+4:0;
 const gutter=Math.min(gutterWidth,Math.floor((axisLeft-rail)*.22));
 const pw=axisLeft-rail-gutter,tagWidth=Math.max(1,Math.min(neededTag,rail?rail-4:pw-2));
 const tagLeft=rail?axisLeft-rail+2:Math.max(0,pw-tagWidth-1);
 return {axisLeft,gutter,pw,tagLeft,tagWidth};
}
function compactLevelCaption(z){
 const id=z.label.split(' · ')[0];
 return z.estimated?id+' · Vol. ref':z.recovered?id+(z.label.includes('Tent.')?' · Tent':' · Hist'):z.rank===3?id+' · Major':id;
}
function viewWindow(total,width,limit=Infinity,offset=0){const normal=Math.min(total,Math.max(1,Math.floor((width-AXIS)/3))),count=Math.min(total,Number.isFinite(limit)?Math.max(1,limit):normal),back=Math.min(Math.max(0,offset),Math.max(0,total-count));return {normal,count,back,changed:count!==normal||back!==0};}
function axisPrice(p){return Number.isFinite(p)?'$'+p.toFixed(Math.abs(p)<1?4:Math.abs(p)<10?3:2):'—';}
// Round only the grid interval. Keep the chart bounds, quote tags and
// candle coordinates on the original continuous price scale.
function priceTicks(lo,hi,height){
 const span=hi-lo;
 if(!Number.isFinite(span)||span<=0||!Number.isFinite(height)||height<=0)return [];
 // Prefer the same density on every timeframe. Short charts may fit fewer
 // labels; keep their text clear and choose natural decimal intervals.
 const spacing=TAG_H,target=Math.max(1,Math.min(5,Math.floor(height/spacing)+1));
 const raw=span/Math.max(1,target-1),exponent=Math.floor(Math.log10(raw)),unit=10**exponent;
 // Fill gaps between conventional steps when they leave the grid sparse.
 const factors=[.1,.2,.25,.5,.75,1,1.5,2,2.5,3,4,5,7.5,10,15,20];
 let best=null;
 for(const factor of factors){
  const step=factor*unit;
  if(!Number.isFinite(step)||step<=0)continue;
  const first=Math.ceil(Math.max(0,lo)/step-1e-10),last=Math.floor(hi/step+1e-10);
  const count=last-first+1;
  if(count<1||count>6||(count>1&&height*(step/span)<spacing))continue;
  const distance=Math.abs(count-target),intervalDistance=Math.abs(Math.log(step/raw));
  if(!best||distance<best.distance||(distance===best.distance&&intervalDistance<best.intervalDistance))
   best={factor,step,distance,intervalDistance};
 }
 if(!best)return [];
 const {factor,step}=best;
 const decimals=(String(factor).split('.')[1]?.length??0)-(factor%10===0?1:0);
 const digits=Math.max(0,Math.min(100,-exponent+decimals));
 const first=Math.ceil(Math.max(0,lo)/step-1e-10),last=Math.floor(hi/step+1e-10),ticks=[];
 for(let i=0;i<14&&first+i<=last;i++){
  const price=Number(((first+i)*step).toFixed(digits));
  if(price<lo||price>hi||ticks.at(-1)?.price===price)continue;
  const label='$'+price.toFixed(digits);
  ticks.push({price,label});
 }
 return ticks.reverse();
}
function timeTag(center,width,plotWidth){const size=Math.min(width,plotWidth);return {left:Math.max(0,Math.min(plotWidth-size,center-size/2)),width:size};}
const TIERS=['Immediate','Intermediate','Intermediate 2','Major structural'];
// Only these level fields affect the canvas; fresh analytical snapshots may
// contain new distance/source evidence without changing any drawable geometry.
function sameChartLevels(a,b){
 if(a===b)return true;
 if(!a||!b)return false;
 for(const side of ['support','resistance']){
  const left=a[side]||[],right=b[side]||[];
  if(left.length!==right.length)return false;
  for(let i=0;i<left.length;i++){
   const l=left[i],r=right[i];
   if(l===r)continue;
   if(!l||!r||l.tier!==r.tier||l.low!==r.low||l.high!==r.high||l.estimated!==r.estimated||l.recovered!==r.recovered||l.kind!==r.kind)return false;
  }
 }
 return true;
}

function validZone(z){return !!z&&Number.isFinite(z.low)&&Number.isFinite(z.high)&&z.low>0&&z.high>=z.low;}
function structuralBounds(lo,hi,levels,pad){
 const span=hi-lo,cap=span*.5;
 if(!Number.isFinite(span)||span<=0)return {lo,hi};
 let low=lo,high=hi;
 for(const side of ['support','resistance']){
  const z=levels?.[side]?.find(x=>x.tier==='Immediate');
  if(!validZone(z)||z.estimated)continue;
  if(z.low-pad>=lo-cap&&z.high+pad<=hi+cap){low=Math.min(low,z.low-pad);high=Math.max(high,z.high+pad);}
 }
 return {lo:low,hi:high};
}
function chartZones(levels,lo,hi){
 const zones=[];
 for(const side of ['support','resistance'])for(const z of levels?.[side]||[]){
  const rank=TIERS.indexOf(z.tier);
  if(!validZone(z)||rank<0||z.high<lo||z.low>hi)continue;
  const boundary=z.high<=hi?z.high:z.low>=lo?z.low:null;
  zones.push({side,rank,low:Math.max(lo,z.low),high:Math.min(hi,z.high),boundary,label:(side==='support'?'S':'R')+(rank+1)+' · '+(z.estimated?'Vol. ref':(rank===3?'Major':z.tier)+(z.recovered?(z.kind==='tentative'?' · Tent. ref':' · Hist. ref'):'')),...(z.recovered?{recovered:true}:{}),...(z.estimated?{estimated:true}:{})});
 }
 return zones;
}
function chartLabelRows(zones,y,priceH){
 const occupied=[],labels=[];
 for(const z of [...zones].sort((a,b)=>Number(!!a.estimated)-Number(!!b.estimated)||a.rank-b.rank||b.boundary-a.boundary)){
  if(z.boundary===null)continue;
  const bottom=y(z.boundary)-2,top=bottom-10;
  if(top<0||bottom>priceH||occupied.some(r=>top<r.bottom+2&&bottom>r.top-2))continue;
  occupied.push({top,bottom});labels.push({...z,bottom});
 }
 return labels;
}
const QUOTE_INTERVAL=300000,QUOTE_FRESH=120000;
function observedQuote(previous,q,hours,now){
 const t=Date.parse(q?.asOf),p=q?.price;
 if(!hours||!Number.isFinite(t)||!Number.isFinite(p)||p<=0||t<hours.open||t>=hours.close||t>now)return null;
 const bucket=hours.open+Math.floor((t-hours.open)/QUOTE_INTERVAL)*QUOTE_INTERVAL;
 if(previous&&t<previous.asOf)return previous;
 if(previous?.t===bucket){
  if(t===previous.asOf&&p===previous.close)return previous;
  return {...previous,high:Math.max(previous.high,p),low:Math.min(previous.low,p),close:p,asOf:t};
 }
 return {t:bucket,asOf:t,open:p,high:p,low:p,close:p,volume:null,quoteOnly:true};
}
function developingQuote(bars,observed,q,hours,now){
 const last=bars.at(-1),t=Date.parse(q?.asOf);
 if(!last||!observed||!hours||now<hours.open||now>=hours.close||t!==observed.asOf||q?.price!==observed.close||now-t>QUOTE_FRESH||t>now||observed.t<last.t+QUOTE_INTERVAL||last.t<hours.open||last.t>=hours.close)return null;
 return observed;
}
function averageSeries(rows,type,n){
 let sum=0,previous;
 return rows.map((bar,i)=>{
  if(bar.quoteOnly)return null; // Only the final bar can be developing.
  if(i<n)sum+=bar.close;
  if(i<n-1)return null;
  if(i===n-1)return previous=sum/n;
  if(type==='EMA')return previous=previous+(bar.close-previous)*2/(n+1);
  sum+=bar.close-rows[i-n].close;
  return sum/n;
 });
}
if(typeof module==='object'&&module.exports){module.exports={weeklyHistory,averageSeries,loadSession,weekRows,intraday,dailyRows,range,select,cursorPrice,rangeMarker,viewWindow,axisPrice,priceTicks,priceRails,compactLevelCaption,timeTag,candleWidth,plotSlots,intradaySlots,slotAt,zoneDistance,fullVolume,structuralBounds,chartZones,chartLabelRows,observedQuote,developingQuote};return;}
const $=id=>document.getElementById(id),c=$('dpPcCanvas');if(!c)return;
const host=$('dpPriceChart'),ctx=c.getContext('2d'),fmt=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}),compact=new Intl.NumberFormat('en-US',{notation:'compact',maximumFractionDigits:2}),tf=new Intl.DateTimeFormat(undefined,{hour:'numeric',minute:'2-digit',timeZone:'America/New_York'});
const money=v=>Number.isFinite(v)&&v>0?fmt.format(v):'—',vol=v=>Number.isFinite(v)&&v>=0?compact.format(v):'—',set=(id,v)=>{if($(id).textContent!==v)$(id).textContent=v;};
let s={},daily=[],hist=null,bars=[],barRange=null,day='',source='',attempt=0,flight=null,failed=false,period='1D',line=false,frame=0,hover=-1,hoverY=NaN,limit=Infinity,offset=0,drag=null,shown=[],geometry=null,stats=null,statsDay='',observed=null;
const presets=[['EMA',9,'#eab308'],['EMA',21,'#f97316'],['EMA',50,'#a78bfa'],['SMA',20,'#488cff'],['SMA',50,'#06b6d4'],['SMA',200,'#ec4899']];
const menu=$('dpMaMenu'),prefKey='dp.chart.averages.v1';
let highlight=null,overlays=[],maSource,series=[];
if(menu?.showPopover){
 let saved;
 try{saved=JSON.parse(root.localStorage.getItem(prefKey));}catch{}
 menu.innerHTML='<strong>Moving averages</strong><p>Solid EMA · Dashed SMA. Select a legend entry to highlight it. Counts show completed bars available / required. Arrows mark values beyond the price scale.</p>'+presets.map(([type,n],i)=>
  '<div class="ma-row"><label><input type="checkbox"> '+type+'</label><input type="number" min="1" max="500" required aria-label="'+type+' '+(i+1)+' period"><input type="color" aria-label="'+type+' '+(i+1)+' color"><select aria-label="'+type+' '+(i+1)+' width"><option value="1">1 px</option><option value="2">2 px</option><option value="3">3 px</option></select></div>').join('')+
  '<label><input type="checkbox" id="dpFitMA"> Fit all averages to the price scale</label><br><label><input type="checkbox" id="dpCross"> Mark crossings of the first two enabled averages</label>';
 const controls=Array.from(menu.querySelectorAll('.ma-row'),(row,i)=>{
  const [on,num,color,width]=row.querySelectorAll('input,select'),[type,n,tint]=presets[i],p=saved?.items?.[i];
  on.checked=typeof p?.on==='boolean'?p.on:[0,1,4].includes(i);
  num.value=Number.isInteger(p?.n)&&p.n>=1&&p.n<=500?p.n:n;
  color.value=/^#[0-9a-f]{6}$/i.test(p?.color)?p.color:tint;
  width.value=[1,2,3].includes(p?.width)?p.width:1;
  return ()=>({type,on:on.checked,n:num.valueAsNumber,color:color.value,width:+width.value});
 });
 $('dpFitMA').checked=saved?.fit===true;
 $('dpCross').checked=saved?.cross===true;
 function apply(save){
  const items=controls.map(read=>read());
  highlight=null;
  overlays=items.filter(p=>p.on);
  $('dpMaLegend').replaceChildren(...overlays.map(p=>{
   const item=document.createElement('button');
   item.type='button';
   item.title='Highlight '+p.type+' '+p.n+' · Select again to restore all lines';
   item.style.setProperty('--ma-color',p.color);
   item.dataset.ma=p.type;
   item.setAttribute('aria-pressed','false');
   item.onclick=()=>{
    highlight=highlight===item?null:item;
    for(const o of overlays)o.label.setAttribute('aria-pressed',String(highlight===o.label));
    paint();
   };
   p.label=item;
   return item;
  }));
  maSource=null;
  if(save){
   try{root.localStorage.setItem(prefKey,JSON.stringify({items,fit:$('dpFitMA').checked,cross:$('dpCross').checked}));}catch{}
   paint();
  }
 }
 apply(false);
 menu.onchange=e=>{
  if(!e.target.reportValidity()){e.target.valueAsNumber=Math.max(1,Math.min(500,Math.round(+e.target.value)||1));}
  apply(true);
 };
 $('dpMaButton').hidden=false;
 menu.ontoggle=()=>{
  if(!menu.matches(':popover-open'))return;
  const r=$('dpMaButton').getBoundingClientRect();
  menu.style.left=Math.max(6,Math.min(r.left,root.innerWidth-menu.offsetWidth-6))+'px';
  menu.style.top=Math.max(6,Math.min(r.bottom+5,root.innerHeight-menu.offsetHeight-6))+'px';
 };
}
let selectedDays=null,developingRows=null,viewportData=null,timeLabels=new WeakMap();
// These are one-entry render caches scoped to the current chart. All source
// arrays are replaced (never updated in place) by the validated loaders.
function shownData(a,count,back){
 if(viewportData?.source===a&&viewportData.count===count&&viewportData.back===back)return viewportData;
 const end=a.length-back,rows=a.slice(end-count,end);
 let low=Infinity,high=-Infinity,maxV=1;
 for(const b of rows)if(!b.quoteOnly){low=Math.min(low,b.low);high=Math.max(high,b.high);maxV=Math.max(maxV,b.volume);}
 const range=low===Infinity?rows[0]:{low,high};
 return viewportData={source:a,count,back,rows,range,maxV};
}
function withDeveloping(base,quote){
 if(!quote){developingRows=null;return base;}
 if(developingRows?.base!==base||developingRows.quote!==quote)developingRows={base,quote,rows:[...base,quote]};
 return developingRows.rows;
}
function barTime(b){
 const stamp=period==='1D'&&b.quoteOnly?b.asOf:b.t;
 let entry=timeLabels.get(b);
 if(!entry||entry.stamp!==stamp){entry={stamp,label:tf.format(new Date(stamp))};timeLabels.set(b,entry);}
 return entry.label;
}
const visible=()=>!!s.scope&&!document.hidden&&!$('proApp').hidden&&!$('v122Tech').hidden&&!!host.getClientRects().length;
function collapse(){host.classList.remove('dp-pc-expanded');$('dpPcExpand').setAttribute('aria-label','Expand chart');}
function assign(node,key,value){if(node[key]!==value)node[key]=value;}
function hideHover(){ assign($('dpPcHoverPrice'),'hidden',true);assign($('dpPcHoverTime'),'hidden',true);assign($('dpPcHoverVolume'),'hidden',true); assign($('dpPcHoverReadout'),'hidden',true); }
function resetView(){hover=-1;hoverY=NaN;drag=null;hideHover();limit=Infinity;offset=0;assign($('dpPcReset'),'disabled',true);paint();}
let weekHistory=[],week=[],weekFlight=null,weekAttempt=0,weekKey='';
function loadWeek(){
 if(period!=='1W'||!s.canLoad||!s.loadWeek||weekFlight||!visible())return;
 const now=Date.now(),key=root.dpExchange.state(now).day+'|'+Math.floor(now/1800000);
 if(weekKey===key&&now-weekAttempt<60000)return;
 weekKey=key;weekAttempt=now;
 const f=weekFlight=new AbortController(),{scope,ticker,feed,loadWeek:request}=s;
 const current=()=>weekFlight===f&&scope===s.scope;
 Promise.resolve().then(()=>request(f.signal)).then(r=>{
  if(!current())return;
  const time=Date.now();
  weekHistory=weeklyHistory(r,ticker,feed,root.dpExchange,time);
  week=weekRows(r,ticker,feed,root.dpExchange,time);
 }).catch(()=>{if(current())week=[];}).finally(()=>{
  if(!current())return;
  weekFlight=null;
  if(period==='1W')paint();
 });
 paint();
}
let halfHourly=false;
function reset(){halfHourly=false;clearTimeout(openingTimer);weekFlight?.abort();weekFlight=null;week=[];weekHistory=[];weekAttempt=0;weekKey='';observed=null;assign($('dpPcLivePrice'),'hidden',true);flight?.abort();flight=null;daily=[];hist=null;bars=[];barRange=null;shown=[];geometry=null;selectedDays=developingRows=viewportData=null;timeLabels=new WeakMap();day='';source='';attempt=0;failed=false;stats=null;statsDay='';collapse();resetView();}
function bar(id,r,p,label){const e=$(id+'Track'),m=rangeMarker(r,p),outside=m?.status==='below'||m?.status==='above';assign(e,'hidden',!m);assign(e.dataset,'marker',m?.status||'unavailable');if(m?.position!=null)e.style.setProperty('--pos',m.position+'%');else e.style.removeProperty('--pos');const status=outside?' · '+m.status+' range':'';set(id+'Label',label+status);assign(e,'title',m?(m.position==null?'Current reference price unavailable':money(p)+(outside?' — '+m.status+' observed range':' — within observed range')):'Range unavailable');const aria=label+': '+money(r?.low)+' to '+money(r?.high)+(m?.position!=null?'; current '+e.title:'; current price unavailable');if(e.getAttribute?.('aria-label')!==aria)e.setAttribute('aria-label',aria);set(id+'Low',money(r?.low));set(id+'High',money(r?.high));}
function refs(){const cal=root.dpExchange,today=cal.state(Date.now()).day;if(!today)return;const q=s.quote,h=cal.hours(today),t=Date.parse(q?.asOf),regular=h&&t>=h.open&&t<h.close&&t<=Date.now();if(statsDay!==today){statsDay=today;const start=cutoff(today,365),yr=daily.filter(b=>b.date>=start&&b.date<=today);stats={yr:range(yr),complete:daily.length>0&&daily[0].date<=cutoff(today,358),avg:daily.length>=20?range(daily.slice(-20)).volume/20:null};}
 const state=cal.state(Date.now());
 const session=state.market==='regular'?today:cal.expectedCompleted(Date.now(),1)?.[0];
 const rows=session&&day===session?bars:[],r=rows.length?barRange:null;
 const prior=rows.length&&day!==today;
 set('dpPrPrev',money(q?.previousClose));set('dpPrOpen',money(rows.length&&rows[0].t===cal.hours(day)?.open?rows[0].open:null));bar('dpPrDay',r,!prior&&regular?q?.price:NaN,prior?day+' · completed bars':'Day range · completed bars');bar('dpPrYear',stats.yr,q?.price,stats.complete?'52-week range':'Available range (≤52W)');set('dpPrVol',vol(r?.volume));set('dpPrAvg',vol(stats.avg));assign($('dpPrVol'),'title','Available completed regular-session bars; not a consolidated live total');assign($('dpPrYearLabel'),'title','Available split-adjusted daily bars through the last completed session. The current quote may be outside these observed bounds.');}
function load(){loadWeek();if(!s.canLoad||flight||!visible())return;const now=Date.now(),delay=root.dpExchange.state(now).market==='regular'?60000:300000;if(attempt&&now-attempt<delay)return;attempt=now;const scope=s.scope,f=new AbortController();flight=f;failed=false;
 loadSession(s,root.dpExchange,f.signal,day).then(result=>{
  if(flight!==f||scope!==s.scope)return;
  if(!result){failed=true;return;}
  bars=result.rows;barRange=range(bars);day=result.day;
  source=String(result.source);halfHourly=!!result.halfHourly;
 }).catch(()=>{if(flight===f&&!f.signal.aborted)failed=true;}).finally(()=>{if(flight===f){flight=null;refs();paint();}});}
function sync(next){
 // A quote cannot change a daily candle. Keep reference fields current,
 // including previous close, without rasterizing unchanged historical data.
 const changed=s.scope!==next.scope;
 if(changed)reset();
 const dirty=changed||period==='1D'||hist!==next.history||!sameChartLevels(s.levels,next.levels)||
   s.quote?.previousClose!==next.quote?.previousClose||!geometry;
 s=next;const now=Date.now(),cal=root.dpExchange;observed=observedQuote(observed,s.quote,cal.hours(cal.state(now).day),now);updateDistances();if(hist!==s.history){hist=s.history;daily=dailyRows(hist);selectedDays=null;statsDay='';}const dayChanged=statsDay!==cal.state(now).day;refs();if(dirty||dayChanged)paint();load();}
function updateDistances(){const p=s.quote?.price;for(const side of ['support','resistance']){const name=side==='support'?'Support':'Resistance';for(const [tier,id] of [['Immediate','v113'+name],['Intermediate','v114'+name+'Secondary'],['Intermediate 2','v116'+name+'Mid'],['Major structural','v115'+name+'Major']]){const z=s.levels?.[side]?.find(x=>x.tier===tier),d=zoneDistance(z,p),e=$(id+'Distance');if(!e)continue;const missing=!!s.levels&&!z;const distance=missing?'No eligible level':d===null?'—':d===0?'Inside zone':(d>0?'+':'−')+Math.abs(d).toFixed(2)+'%';const value=distance+(z?.estimated?' · Vol. ref':z?.recovered?(z.kind==='tentative'?' · Tent. ref':' · Hist. ref'):'');if(e.textContent!==value)e.textContent=value;assign(e.dataset,'unavailable',String(d===null));assign(e,'title',z?.estimated?'Estimated spacing reference · not observed structure or price forecast · excluded from strikes':z?.recovered?'Historical reference only · '+(z.kind==='tentative'?'tentative evidence':'multiple mature events')+' · predictive confirmation unverified · excluded from strikes':missing?'No separate eligible structural zone':d===null?'Current quote or structural level unavailable':'Distance from latest quote to nearest zone boundary');}}}
function all(){
 const now=Date.now(),cal=root.dpExchange,{day:today,market}=cal.state(now);
 if(period==='1W'&&week.length)return week;
 if(period!=='1D'){
  if(!today)return [];
  if(!selectedDays||selectedDays.period!==period||selectedDays.day!==today)selectedDays={period,day:today,rows:select(daily,period,today)};
  return selectedDays.rows;
 }
 if(market==='regular'&&day!==today){
  const h=cal.hours(today),q=observedQuote(null,s.quote,h,now);
  return q&&now-q.asOf<=QUOTE_FRESH&&observed?.asOf===q.asOf?[observed]:[];
 }
 const q=day===today?developingQuote(bars,observed,s.quote,cal.hours(today),now):null;
 return withDeveloping(bars,q);
}
let openingTimer;
function checkOpening(now,h,preview){
 clearTimeout(openingTimer);
 if(!h||now<h.open||now>=h.close)return;
 const first=h.open+QUOTE_INTERVAL+1500;
 const retry=!s.canLoad?Infinity:attempt<h.open+QUOTE_INTERVAL?Math.max(now+1,first):attempt+60000;
 const expire=preview?preview.asOf+QUOTE_FRESH+1:Infinity;
 openingTimer=setTimeout(()=>{
  if(!visible()||period!=='1D')return;
  if(day!==root.dpExchange.state(Date.now()).day&&Date.now()<h.close&&Date.now()>=retry&&s.canLoad&&!flight){
   if(attempt<h.open+QUOTE_INTERVAL)attempt=0;
   load();
  }
  paint();
 },Math.max(1,Math.min(flight?Infinity:retry,expire,h.close)-now));
}
function paint(){if(!frame)frame=requestAnimationFrame(()=>{frame=0;draw();});}
function draw(){if(!visible())return;const w=c.clientWidth,h=c.clientHeight;if(w<80||h<60)return;const dpr=Math.min(2,root.devicePixelRatio||1),bw=Math.round(w*dpr),bh=Math.round(h*dpr);if(c.width!==bw||c.height!==bh){c.width=bw;c.height=bh;}ctx.setTransform(bw/w,0,0,bh/h,0,0);ctx.clearRect(0,0,w,h);const a=all(),view=viewWindow(a.length,period==='1W'?Math.max(w,AXIS+3*a.length):w,limit,offset),data=shownData(a,view.count,view.back),rows=data.rows;offset=view.back;assign($('dpPcReset'),'disabled',!view.changed);shown=rows;const isWeek=period==='1W',multi=isWeek&&week.length>0;
 const now=Date.now(),state=root.dpExchange.state(now),hToday=root.dpExchange.hours(state.day);
 const waiting=period==='1D'&&state.market==='regular'&&day!==state.day;
 const opening=waiting&&now<hToday.open+QUOTE_INTERVAL;
 const preview=waiting&&rows[0]?.quoteOnly;
 clearTimeout(openingTimer);
 if(waiting&&(s.canLoad||preview))checkOpening(now,hToday,preview?rows[0]:null);
 assign($('dpPcDeveloping'),'hidden',!isWeek&&!rows.at(-1)?.quoteOnly);
 set('dpPcDeveloping',isWeek?(multi?'30m ET':weekFlight?'Loading 30m…':rows.length?'Daily fallback':'Unavailable'):preview?(opening?'Quote only · First bar at 9:35 ET':'Quote only · Waiting for bars'):'Developing');
 assign($('dpPcEmpty'),'hidden',!!rows.length);set('dpPcSource',period==='1D'?(waiting?'Current session':source||'Alpaca intraday'):multi?'30m ET · completed regular-session bars · split basis':'Daily history · split basis');assign($('dpPcStamp'),'title',$('dpPcSource').textContent);set('dpPcStamp',period==='1D'?(waiting?(preview?'Quote only · No completed bars':'') :day?day+' ET · completed '+(halfHourly?'30m ':'')+'bars'+(rows.at(-1)?.quoteOnly?' + quote-only':'')+(failed?' · refresh unavailable':''):''):(rows.length?rows[0].date+' – '+rows.at(-1).date:''));if(!rows.length){for(const p of overlays)assign(p.label,'textContent','');set('dpPcEmpty',period==='1D'?(opening&&s.canLoad?'First 5-minute bar closes at 9:35 ET':flight?'Loading session bars…':s.canLoad?'Intraday bars unavailable':'Connect Alpaca'):'Historical bars unavailable');set('dpPcReadout','');geometry=null;hideHover();assign($('dpPcLivePrice'),'hidden',true);return;}
const st=getComputedStyle(host),color=(k,f)=>st.getPropertyValue(k).trim()||f,muted=color('--muted','#888'),border=color('--border','#888'),text=color('--text','#888'),green=color('--green','#008c55'),red=color('--red','#d22');
const ph=h-22,v=$('dpPcVolume').checked,priceH=v?ph*.79:ph,r=data.range,pad=Math.max((r.high-r.low)*.09,r.high*.0005,.01);let lo=r.low-pad,hi=r.high+pad;
const basis=multi?weekHistory:period==='1D'?a:daily;
if(maSource!==basis){
 maSource=basis;
 series=overlays.map(p=>({...p,values:averageSeries(basis,p.type,p.n)}));
 if(!series.length&&menu?.showPopover)set('dpMaLegend','');
}
if(data.maBasis!==basis){
 data.maBasis=basis;
 data.maStart=basis===a||multi?basis.length-offset-rows.length:basis.indexOf(rows[0]);
}
const startMA=data.maStart;
if(series.length&&($('dpFitMA').checked||highlight))for(const {values,label} of series)for(let j=startMA;j<startMA+rows.length;j++){
 if(highlight&&label!==highlight)continue;
 const p=values[j];
 if(p!=null){lo=Math.min(lo,p-pad);hi=Math.max(hi,p+pad);}
}
const q=s.quote,cal=root.dpExchange,session=cal.state(Date.now()),hours=cal.hours(session.day),qt=Date.parse(q?.asOf),live=period==='1D'&&(preview||day===session.day)&&hours&&qt>=hours.open&&qt<hours.close&&qt<=Date.now()&&Number.isFinite(q?.price)&&q.price>0&&offset===0;
if(live){lo=Math.min(lo,q.price-pad);hi=Math.max(hi,q.price+pad);}for(const b of rows)if(b.quoteOnly){lo=Math.min(lo,b.low-pad);hi=Math.max(hi,b.high+pad);}const showSR=$('dpPcSR').checked;if(showSR&&offset===0)({lo,hi}=structuralBounds(lo,hi,s.levels,pad));const zones=showSR?chartZones(s.levels,lo,hi):[];
const y=p=>PRICE_PAD+(hi-p)/(hi-lo)*(priceH-2*PRICE_PAD),ticks=priceTicks(lo,hi,priceH-2*PRICE_PAD);
const labels=chartLabelRows(zones,y,priceH).map(z=>({...z,caption:compactLevelCaption(z)}));
// Size each column from its actual text, not three fixed-width columns.
// Keep these dimensions independent of the hovered value.
const axisFont=st.fontFamily||"system-ui";
const widthOf=(font,items,pad,min)=>{ctx.font=font;return Math.max(min,Math.ceil((Math.max(0,...items.map(t=>ctx.measureText(t).width))+pad)/4)*4);};
const gridWidth=widthOf('11px '+axisFont,ticks.map(t=>t.label),12,28);
const markerPrices=[lo,hi,...[.9999,9.999].filter(p=>p>=lo&&p<=hi),...(live?[q.price]:[])];
const markerWidth=widthOf('600 11px '+axisFont,markerPrices.map(axisPrice),14,44);
const levelWidth=labels.length?widthOf('10px '+axisFont,labels.map(z=>z.caption),8,0):0;
const {gutter,pw,tagLeft,tagWidth}=priceRails(w,{axisWidth:gridWidth,tagWidth:markerWidth,gutterWidth:levelWidth});
const weekly=isWeek&&!multi&&!line,{step,left,width:cw,positions}=period==='1D'?intradaySlots(pw,rows,halfHourly?1800000:QUOTE_INTERVAL):plotSlots(pw,rows.length,weekly);
const x=i=>left+((positions?.[i]??i)+.5)*step;const i=hover<0?rows.length-1:Math.min(hover,rows.length-1),b=rows[i],hy=Number.isFinite(hoverY)?hoverY:hover>=0?y(b.close):NaN,hp=cursorPrice(hy,lo,hi,priceH),ly=live?y(q.price):NaN,showLive=live&&(hp===null||Math.abs(hy-ly)>=TAG_H+2),volumeHover=v&&hover>=0&&Number.isFinite(hoverY)&&hoverY>=priceH&&hoverY<=ph;ctx.font='11px '+axisFont;ctx.textBaseline='middle';
for(const {price:p,label} of ticks){const yy=y(p);ctx.strokeStyle=border;ctx.globalAlpha=.5;ctx.beginPath();ctx.moveTo(0,yy);ctx.lineTo(pw,yy);ctx.stroke();ctx.globalAlpha=1;ctx.fillStyle=muted;ctx.textAlign='right';ctx.fillText(label,w-6,yy);ctx.textAlign='left';}
for(const z of zones){const top=y(z.high),bottom=y(z.low);ctx.fillStyle=z.side==='support'?red:green;ctx.globalAlpha=z.recovered?.035:.06;if(!z.estimated)ctx.fillRect(0,top,pw,Math.max(1,bottom-top));if(z.boundary!==null){const yy=y(z.boundary);ctx.lineWidth=.75;ctx.globalAlpha=z.estimated?.45:z.recovered?.36:.55;ctx.strokeStyle=z.estimated?muted:z.side==='support'?red:green;ctx.setLineDash(z.estimated?[2,5]:[4,4]);ctx.beginPath();ctx.moveTo(0,yy);ctx.lineTo(pw,yy);ctx.stroke();ctx.setLineDash([]);ctx.lineWidth=1;}ctx.globalAlpha=1;}
const maxV=data.maxV;if(line){
 ctx.strokeStyle=text;ctx.lineWidth=1.5;ctx.beginPath();
 const connected=i=>i>0&&i<rows.length&&(!positions||positions[i]===positions[i-1]+1);
 rows.forEach((b,i)=>connected(i)?ctx.lineTo(x(i),y(b.close)):ctx.moveTo(x(i),y(b.close)));
 ctx.stroke();ctx.lineWidth=1;
 rows.forEach((b,i)=>{
  if((connected(i)||connected(i+1))&&!(positions&&i===rows.length-1))return;
  ctx.fillStyle=text;ctx.beginPath();ctx.arc(x(i),y(b.close),3,0,Math.PI*2);ctx.fill();
 });
}
rows.forEach((b,i)=>{const xx=x(i),cc=b.close>=b.open?green:red;ctx.fillStyle=cc;ctx.strokeStyle=cc;if(!line){ctx.globalAlpha=b.quoteOnly?.65:1;ctx.beginPath();ctx.moveTo(xx,y(b.high));ctx.lineTo(xx,y(b.low));ctx.stroke();ctx.fillRect(xx-cw/2,Math.min(y(b.open),y(b.close)),cw,Math.max(1,Math.abs(y(b.open)-y(b.close))));ctx.globalAlpha=1;}if(v&&!b.quoteOnly){const vh=b.volume/maxV*(ph-priceH-3);ctx.globalAlpha=volumeHover&&i===hover?.95:.40;ctx.fillRect(xx-cw/2,ph-vh,cw,vh);ctx.globalAlpha=1;}});
if(series.length){
ctx.save();ctx.beginPath();ctx.rect(0,PRICE_PAD,pw,priceH-2*PRICE_PAD);ctx.clip();
for(const {values,color,width,type,label} of series){
 ctx.globalAlpha=highlight&&highlight!==label?.18:1;
 ctx.setLineDash(type==='SMA'?[7,4]:[]);
 ctx.strokeStyle=color;ctx.lineWidth=highlight===label?width+1:width;ctx.beginPath();
 rows.forEach((bar,j)=>{
  const k=startMA+j,p=values[k];
  if(p==null)return;
  if(j&&values[k-1]!=null&&(!positions||positions[j]===positions[j-1]+1))ctx.lineTo(x(j),y(p));
  else ctx.moveTo(x(j),y(p));
 });
 ctx.stroke();ctx.lineWidth=1;
}
ctx.globalAlpha=1;ctx.setLineDash([]);
if(!highlight&&series.length>=2&&$('dpCross').checked){
 const [fast,slow]=series.map(s=>s.values);
 rows.forEach((bar,j)=>{
  const k=startMA+j;
  if([fast[k],slow[k],fast[k-1],slow[k-1]].some(p=>p==null))return;
  const before=fast[k-1]-slow[k-1],after=fast[k]-slow[k];
  if((before<=0&&after>0)||(before>=0&&after<0)){
   ctx.fillStyle=after>0?green:red;ctx.beginPath();ctx.arc(x(j),y(fast[k]),3,0,Math.PI*2);ctx.fill();
  }
 });
}
ctx.restore();
for(const s of series){
 const k=startMA+i,value=s.values[k];
 const display=value==null?(b.quoteOnly?'—':(k+1)+'/'+s.n+' bars'):
  (value>hi?'↑ ':value<lo?'↓ ':'')+axisPrice(value);
 assign(s.label,'textContent',s.type+' '+s.n+' '+display);
}
}
// Keep level identifiers in a dedicated gutter between the candles and price axis.
ctx.font='10px '+axisFont;ctx.textAlign='left';ctx.textBaseline='bottom';
for(const z of labels){
 const id=z.label.split(' · ')[0],label=z.caption;
 const caption=ctx.measureText(label).width+8<=gutter?label:(z.estimated?id+' · Vol':z.recovered?id+(z.label.includes('Tent.')?' · Tent':' · Hist'):id); if(ctx.measureText(caption).width+8>gutter)continue;
 ctx.fillStyle=z.estimated?muted:z.side==='support'?red:green;
 ctx.fillText(caption,pw+4,z.bottom);
}
ctx.font='11px '+axisFont;ctx.textBaseline='middle';
if(live){ctx.strokeStyle=muted;ctx.setLineDash([3,3]);ctx.beginPath();ctx.moveTo(0,ly);ctx.lineTo(pw+1,ly);ctx.stroke();ctx.setLineDash([]);}
const placePrice=(id,p,yy,show)=>{const e=$(id);assign(e,'hidden',!show);if(show){set(id,axisPrice(p));e.style.left=tagLeft+'px';e.style.width=tagWidth+'px';e.style.top=yy+'px';}};
placePrice('dpPcLivePrice',q?.price,ly,showLive);assign($('dpPcLivePrice').dataset,'direction',Number.isFinite(q?.previousClose)&&q.previousClose>0?q.price<q.previousClose?'down':q.price>q.previousClose?'up':'flat':'flat');
const label=b=>period==='1D'?barTime(b):multi?b.date.slice(5)+' '+barTime(b)+' ET':b.date,first=label(rows[0]),last=label(rows.at(-1)),timeY=h-11;
let tag=null;
// A price level exists across the plot, even where there is no bar.
if(hover>=0||hp!==null){
 ctx.strokeStyle=muted;ctx.setLineDash([3,3]);ctx.beginPath();
 if(hover>=0){ctx.moveTo(x(i),0);ctx.lineTo(x(i),ph);}
 if(hp!==null){ctx.moveTo(0,hy);ctx.lineTo(pw+1,hy);}
 ctx.stroke();ctx.setLineDash([]);
}
placePrice('dpPcHoverPrice',hp,hy,hp!==null);
if(hover>=0){const xx=x(i);const vt=$('dpPcHoverVolume');assign(vt,'hidden',!volumeHover);if(volumeHover){const str=b.quoteOnly?'Volume unavailable (quote-only)':'Volume: '+fullVolume(b.volume);set('dpPcHoverVolume',str);ctx.font='600 11px '+axisFont;const vg=timeTag(xx,Math.ceil(ctx.measureText(str).width)+14,pw);ctx.font='11px '+axisFont;vt.style.width=vg.width+'px';vt.style.left=vg.left+'px';vt.style.top=Math.max(PRICE_PAD,priceH-10)+'px';}
const tt=$('dpPcHoverTime'),str=label(b);ctx.font='600 11px '+axisFont;tag=timeTag(xx,Math.ceil(ctx.measureText(str).width)+12,pw);ctx.font='11px '+axisFont;set('dpPcHoverTime',str);tt.style.width=tag.width+'px';tt.style.left=tag.left+'px';tt.style.top=timeY+'px';assign(tt,'hidden',false);
}else{
 assign($('dpPcHoverTime'),'hidden',true);
 assign($('dpPcHoverVolume'),'hidden',true);
}
ctx.fillStyle=muted;ctx.textBaseline='middle';ctx.textAlign='left';const fw=ctx.measureText(first).width,lw=ctx.measureText(last).width;
if(positions){
 // Anchor times to actual bars. Give the latest time priority on small screens.
 let right=pw;
 const stride=[1,2,3,6,12,24,48,78].find(n=>n*step>=64)||78;
 for(let k=rows.length-1;k>=0;k--){
  if(k!==rows.length-1&&positions[k]%stride)continue;
  const title=label(rows[k]),width=ctx.measureText(title).width;
  const start=Math.max(0,Math.min(pw-width,x(k)-width/2));
  if(start+width>right||(tag&&start<tag.left+tag.width+4&&start+width>tag.left-4))continue;
  ctx.fillText(title,start,timeY);right=start-8;
 }
}else if(multi){
 ctx.textAlign='center';
 let lastRight=-5;
 for(let k=0;k<rows.length;){
  let end=k+1;
  while(end<rows.length&&rows[end].date===rows[k].date)end++;
  const mid=(x(k)+x(end-1))/2,date=rows[k].date.slice(5).replace('-','/'),half=ctx.measureText(date).width/2+2;
  if(mid-half>lastRight&&mid-half>=0&&mid+half<=pw&&(!tag||mid+half<tag.left||mid-half>tag.left+tag.width)){
   ctx.fillText(date,mid,timeY);lastRight=mid+half;
  }
  k=end;
 }
 ctx.textAlign='left';
}else if(weekly){
 ctx.textAlign='center';
 rows.forEach((row,k)=>{
  const date=step>=52?row.date.slice(5).replace('-','/'):row.date.slice(8);
  const mid=x(k),half=ctx.measureText(date).width/2+3;
  if(half*2<=step&&(!tag||mid+half<tag.left||mid-half>tag.left+tag.width))ctx.fillText(date,mid,timeY);
 });
 ctx.textAlign='left';
}else{
if(!tag||tag.left>=fw+5)ctx.fillText(first,1,timeY);
if(rows.length>1&&pw>=fw+lw+12&&(!tag||tag.left+tag.width<=pw-lw-5)){ctx.textAlign='right';ctx.fillText(last,pw-1,timeY);ctx.textAlign='left';}
}
set('dpPcReadout',label(b)+(b.quoteOnly?' · Developing quote-only · observed O '+money(b.open)+' H '+money(b.high)+' L '+money(b.low)+' C '+money(b.close)+' · V unavailable':' · O '+money(b.open)+' H '+money(b.high)+' L '+money(b.low)+' C '+money(b.close)+' V '+vol(b.volume))+(live?' · Quote '+axisPrice(q.price)+' · '+tf.format(new Date(qt))+' ET'+(Date.now()-qt>120000?' (last reported)':''):''));const readout=$('dpPcHoverReadout');assign(readout,'hidden',hover<0);if(hover>=0)set('dpPcHoverReadout',label(b)+(b.quoteOnly?' · Developing':'')+' · O '+money(b.open)+' H '+money(b.high)+' L '+money(b.low)+' C '+money(b.close)+' V '+vol(b.volume));geometry={pw,step,ph,left,positions,count:rows.length};}
function zoom(f){const n=all().length;if(!n)return;const viewWidth=period==='1W'?Math.max(c.clientWidth,AXIS+3*n):c.clientWidth,v=viewWindow(n,viewWidth,limit,offset),current=v.count;let next=Math.min(n,Math.max(Math.min(8,n),Math.round(current*f)));if(next===current)return;offset=Math.min(offset,Math.max(0,n-next));limit=next===v.normal?Infinity:next;hover=-1;hoverY=NaN;hideHover();assign($('dpPcReset'),'disabled',!viewWindow(n,viewWidth,limit,offset).changed);paint();}
host.querySelectorAll('[data-pc-period]').forEach(b=>b.onclick=()=>{
 period=b.dataset.pcPeriod;
 host.querySelectorAll('[data-pc-period]').forEach(x=>{const pressed=String(x===b);if(x.getAttribute('aria-pressed')!==pressed)x.setAttribute('aria-pressed',pressed);});
 resetView();load();
});
function setType(value){
 const next=value==='line';
 if(line===next)return false;
 line=next;
 host.querySelectorAll('[data-pc-type]').forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.pcType===(line?'line':'candles'))));
 if(visible())paint();
 return true;
}
host.querySelectorAll('[data-pc-type]').forEach(b=>b.onclick=()=>{
 const value=b.dataset.pcType;
 if(setType(value)&&typeof authorized!=='undefined'&&authorized&&typeof savePref==='function')savePref('priceChartType',value);
});
$('dpPcExpand').onclick=()=>{if(host.classList.contains('dp-pc-expanded'))collapse();else{host.classList.add('dp-pc-expanded');$('dpPcExpand').setAttribute('aria-label','Collapse chart');}paint();};
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!menu?.matches?.(':popover-open')){collapse();paint();}});
$('dpPcSR').onchange=paint;$('dpPcVolume').onchange=paint;$('dpPcReset').onclick=resetView;
c.addEventListener('pointerdown',e=>{if(e.pointerType==='touch')return;drag={x:e.clientX,offset};c.setPointerCapture(e.pointerId);});
c.addEventListener('pointermove',e=>{if(!geometry)return;if(drag)offset=Math.max(0,Math.min(Math.max(0,all().length-shown.length),drag.offset+Math.round((e.clientX-drag.x)/geometry.step)));const rect=c.getBoundingClientRect(),x=(e.clientX-rect.left)*c.clientWidth/rect.width,yy=(e.clientY-rect.top)*c.clientHeight/rect.height;
 const inside=x>=0&&x<=c.clientWidth&&yy>=0&&yy<=geometry.ph;
 hover=inside&&x<=geometry.pw?slotAt(x,geometry):-1;
 hoverY=inside?yy:NaN;paint();});
for(const event of ['pointerup','pointercancel','lostpointercapture'])c.addEventListener(event,()=>{drag=null;});c.addEventListener('pointerleave',()=>{if(!drag){hover=-1;hoverY=NaN;hideHover();paint();}});
c.addEventListener('wheel',e=>{if(!e.ctrlKey&&!e.metaKey)return;e.preventDefault();zoom(e.deltaY>0?1.25:.8);},{passive:false});
c.addEventListener('keydown',e=>{if(e.key==='+'||e.key==='='){e.preventDefault();zoom(.8);}else if(e.key==='-'){e.preventDefault();zoom(1.25);}else if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();hoverY=NaN;hover=Math.max(0,Math.min(shown.length-1,(hover<0?shown.length-1:hover)+(e.key==='ArrowLeft'?-1:1)));paint();}});
if(typeof ResizeObserver==='function')new ResizeObserver(()=>{if(!visible())collapse();paint();load();}).observe(c);
document.addEventListener('dpAppearanceChanged',paint);document.addEventListener('visibilitychange',()=>{paint();load();});
root.DPPriceChart={sync,setType};
})(typeof window==='undefined'?globalThis:window);
