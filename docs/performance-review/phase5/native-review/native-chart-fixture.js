/* LOCAL OFFLINE REVIEW ONLY. Synthetic values; no production authentication or data requests. */
(()=>{
'use strict';
const el=id=>document.getElementById(id),cal=window.dpExchange,chart=window.DPPriceChart;
const fixtureTime=Date.parse('2026-12-14T15:00:00Z');
let clock=fixtureTime,series='DEMO-A',pulse=null,n=0,sequence=0,frameBusy=false;
// Freeze only this standalone component's synthetic clock. No system settings or production runtime changed.
Date.now=()=>clock;
const round=x=>Math.round(x*100)/100;
const profile={'DEMO-A':{base:100,factor:1},'DEMO-B':{base:190,factor:1.6}};
const histories={};
function barsDaily(ticker){
 const dates=cal.expectedCompleted(fixtureTime,260);if(!dates||!dates.length)throw Error('Fixture calendar coverage unavailable');
 const {base,factor}=profile[ticker];
 return dates.map((date,i)=>{const open=round(base+i*.025*factor+5.2*Math.sin(i/13)+1.1*Math.sin(i*.91)),close=round(open+(Math.sin(i*1.73)*.82+.05)*factor);return {date,open,high:round(Math.max(open,close)+.72*factor),low:round(Math.min(open,close)-.67*factor),close,volume:Math.round(2500000+1400000*(1+Math.sin(i/8)))};});
}
for(const t of Object.keys(profile))histories[t]=barsDaily(t);
function sessionBars(ticker,day,interval,now){
 const h=cal.hours(day);if(!h)return [];
 const {factor}=profile[ticker],last=histories[ticker].at(-1).close;
 const end=Math.min(h.close,now),rows=[];
 for(let t=h.open,i=0;t+interval<=end;t+=interval,i++){
   const daySeed=Number(day.slice(8)),open=round(last+factor*(.17*daySeed+.95*Math.sin(i*.52))),close=round(open+factor*.31*Math.sin(i*1.31+.3));
   rows.push({time:new Date(t).toISOString(),open,close,high:round(Math.max(open,close)+.22*factor),low:round(Math.min(open,close)-.21*factor),volume:26000+((i*5621+daySeed*241)%40000)});
 }
 return rows;
}
function levelsFor(ticker){const p=histories[ticker].at(-1).close,tiers=['Immediate','Intermediate','Intermediate 2','Major structural'];return {support:tiers.map((tier,i)=>({tier,low:round(p*(.989-.022*i)),high:round(p*(.995-.022*i))})),resistance:tiers.map((tier,i)=>({tier,low:round(p*(1.011+.023*i)),high:round(p*(1.017+.023*i))}))};}
const levelCache=Object.fromEntries(Object.keys(profile).map(t=>[t,levelsFor(t)]));
function safeMock(signal,result){if(signal?.aborted)return Promise.reject(new DOMException('Synthetic fixture cancelled','AbortError'));return Promise.resolve(result);}
function paintSynthetic(){
 const ticker=series,history=histories[ticker],state=cal.state(clock),h=cal.hours(state.day),r=sessionBars(ticker,state.day,300000,clock),before=history.at(-1).close;
 const quote={price:round((r.at(-1)?.close??before)+.25*Math.sin(n/3)),previousClose:before,asOf:new Date(Math.min(clock,h.close-1)).toISOString()};
 const scope='LOCAL-OFFLINE-'+ticker+'-'+sequence;
 chart.sync({scope,ticker,history,quote,levels:levelCache[ticker],canLoad:true,feed:'iex',
  load:signal=>{const now=clock,day=cal.state(now).day;return safeMock(signal,{ticker,day,source:'OFFLINE SYNTHETIC OHLCV',bars:sessionBars(ticker,day,300000,now)});},
  loadWeek:signal=>{const now=clock,state=cal.state(now),days=cal.expectedCompleted(now,5)||[];const list=state.market==='regular'?[...days,state.day]:days;return safeMock(signal,{ticker,chartVersion:'week-v1',intervalMinutes:30,adjustment:'split',feed:'iex',bars:list.flatMap(d=>sessionBars(ticker,d,1800000,now))});}
 });
 el('fixtureSelected').textContent=ticker+' · Synthetic reference '+quote.price.toFixed(2)+' · '+new Date(clock).toISOString();
 for (const b of document.querySelectorAll('[data-fixture-ticker]'))b.setAttribute('aria-pressed',String(b.dataset.fixtureTicker===ticker));
}
function stopPulse(){if(pulse!==null)clearInterval(pulse);pulse=null;el('fixturePulse').textContent='Start synthetic quote pulse';el('fixturePulse').setAttribute('aria-pressed','false');}
function choose(t){if(t===series)return;stopPulse();series=t;sequence++;n=0;clock=fixtureTime;paintSynthetic();}
for(const b of document.querySelectorAll('[data-fixture-ticker]'))b.addEventListener('click',()=>choose(b.dataset.fixtureTicker));
el('fixturePulse').addEventListener('click',()=>{if(pulse!==null){stopPulse();return;}el('fixturePulse').textContent='Stop synthetic quote pulse';el('fixturePulse').setAttribute('aria-pressed','true');let shots=0;pulse=setInterval(()=>{if(document.hidden||shots++>=60){stopPulse();return;}clock+=2500;n++;paintSynthetic();},1500);});
document.addEventListener('visibilitychange',()=>{if(document.hidden)stopPulse();});
function appearance(theme){document.documentElement.dataset.mode=theme==='light'?'light':'dark';if(theme==='oled')document.documentElement.dataset.theme='mono';else delete document.documentElement.dataset.theme;document.dispatchEvent(new Event('dpAppearanceChanged'));for(const b of document.querySelectorAll('[data-fixture-theme]'))b.setAttribute('aria-pressed',String(b.dataset.fixtureTheme===theme));}
for(const b of document.querySelectorAll('[data-fixture-theme]'))b.addEventListener('click',()=>appearance(b.dataset.fixtureTheme));
for(const b of document.querySelectorAll('[data-fixture-width]'))b.addEventListener('click',()=>{el('proApp').style.setProperty('--fixture-width',b.dataset.fixtureWidth);for(const x of document.querySelectorAll('[data-fixture-width]'))x.setAttribute('aria-pressed',String(x===b));});
el('fixtureCadence').addEventListener('click',()=>{
 if(frameBusy)return;stopPulse();frameBusy=true;el('fixtureCadence').disabled=true;el('fixtureResult').textContent='Collecting foreground browser frame callback intervals…';const a=[];let prev;
 const finish=text=>{frameBusy=false;el('fixtureCadence').disabled=false;el('fixtureResult').textContent=text;};
 function sample(t){if(document.visibilityState!=='visible'){finish('Not measured: window was not visible.');return;}
   if(prev!==undefined&&t>prev)a.push(t-prev);prev=t;
   if(a.length<120){requestAnimationFrame(sample);return;}
   a.sort((x,y)=>x-y);const med=(a[59]+a[60])/2,p95=a[Math.ceil(a.length*.95)-1];finish('120 foreground requestAnimationFrame intervals: median '+med.toFixed(2)+' ms; p95 '+p95.toFixed(2)+' ms; approx callback rate '+(1000/med).toFixed(1)+' Hz. Browser callback cadence ONLY, not physical display refresh, input-to-pixel latency or production performance.');
 }
 requestAnimationFrame(sample);
});
window.addEventListener('error',()=>{el('fixtureError').hidden=false;el('fixtureError').textContent='A local fixture or browser component error occurred. Do not interpret this as a production or live-provider test.';});
window.addEventListener('unhandledrejection',()=>{el('fixtureError').hidden=false;el('fixtureError').textContent='A local fixture promise error occurred.';});
paintSynthetic();document.querySelector('#dpPriceChart [data-pc-period="1Y"]').click();appearance('dark');
})();
