/* Device-local, owner-gated experimental display. No cloud writes, no paid API calls. */
(function(root){'use strict';
const F=root.DPForecast,el=id=>document.getElementById(id),money=x=>Number.isFinite(x)?x.toLocaleString('en-US',{style:'currency',currency:'USD'}):'—';
const set=(id,t)=>{const x=el(id);if(x&&x.textContent!==String(t))x.textContent=t;};
let calibrations=null,loading=null,loadError=false,state=null,horizon=1,serial=0,bound=false,last=null,model=null,dbPromise=null,trackKey='',perfOwner=null,perfGuard=null,levels=null;
function expand(c){
 const off=new Set(c.off),special=new Map(c.special.map(x=>[x.date,x]));const calendar=[];
 for(let t=Date.parse(c.calendarStart);t<=Date.parse(c.calendarEnd);t+=86400000){
  const d=new Date(t),date=d.toISOString().slice(0,10);
  if(special.has(date))calendar.push(special.get(date));else if(![0,6].includes(d.getUTCDay())&&!off.has(date))calendar.push({date,open:'09:30',close:'16:00'});
 }return {...c,calendar};
}
function load(){
 if(calibrations||loading||loadError)return;
 const files={iex:'forecast-preview/calibration-v1.json?v=2',sip:'forecast-preview/calibration-sip-v1.json?v=1'};
 loading=Promise.all(Object.entries(files).map(async ([feed,url])=>{try{const r=await fetch(url,{cache:'no-cache',credentials:'omit'});if(!r.ok)throw Error('Missing calibration');const c=expand(await r.json());return [feed,F.validate(c)&&c.feed===feed?c:null];}catch{return [feed,null];}})).then(entries=>{calibrations=Object.fromEntries(entries);if(!Object.values(calibrations).some(Boolean)){calibrations=null;loadError=true;}}).catch(()=>{loadError=true;}).finally(()=>{loading=null;if(state&&state.active())render(state,true);});
}
function openDB(){if(!dbPromise)dbPromise=new Promise((resolve,reject)=>{const r=indexedDB.open('dp-forecast-research-v1',1);r.onupgradeneeded=()=>{const store=r.result.createObjectStore('records',{keyPath:'id'});store.createIndex('owner','owner');store.createIndex('ownerTicker','ownerTicker');};r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.onblocked=()=>reject(Error('Storage blocked'));}).catch(e=>{dbPromise=null;throw e;});return dbPromise;}
function txDone(tx){return new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error||Error('Aborted'));tx.onerror=()=>reject(tx.error);});}
function request(r){return new Promise((resolve,reject)=>{r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}
async function captureAndScore(s,p,cal){
 const db=await openDB();if(!s.active()||state?.owner!==s.owner||state?.ticker!==s.ticker)return;
 const tx=db.transaction('records','readwrite'),done=txDone(tx),store=tx.objectStore('records');
 const found=await request(store.index('ownerTicker').getAll(s.owner+'|'+s.ticker));
 if(!s.active()||state?.owner!==s.owner||state?.ticker!==s.ticker){tx.abort();await done.catch(()=>{});return;}
 const ids=new Set(found.map(r=>r.id));let captured=0;
 for(const r of found){if(r.result||r.feed!==p.feed||r.adjustment!==p.adjustment||r.version!==p.version)continue;const result=F.evaluate(r,s.rows.filter(b=>b.date<=p.origin),cal);if(result)store.put({...r,result,scoredAt:new Date().toISOString()});}
 if(p.preOpen&&F.context(cal,Date.now())?.origin===p.origin&&F.context(cal,Date.now())?.preOpen){
  for(const h of F.H){const id=[s.owner,p.version,p.feed,p.ticker,p.origin,h].join('|');if(ids.has(id))continue;store.add({id,owner:s.owner,ownerTicker:s.owner+'|'+p.ticker,version:p.version,ticker:p.ticker,feed:p.feed,adjustment:p.adjustment,origin:p.origin,spot:p.spot,capturedAt:new Date().toISOString(),...p.forecasts[h]});captured++;}
 }
 await done;
 if(s.active()&&state?.ticker===s.ticker)set('dpFcTracking',(p.preOpen?'Prospective capture: '+(captured?'recorded '+captured+' horizons.':'already recorded.'):'Next session underway; no retroactive forecast capture.')+' Device-local tracking; outcomes score when this symbol is revisited with completed data.');
}
function renderPerformance(owner,guard){
 perfOwner=owner;perfGuard=guard;if(!guard())return;el('dpFcPerformance').hidden=false;set('dpFcPerfStatus','Loading device-local observations…');
 openDB().then(async db=>{if(!guard()||perfOwner!==owner)return;const tx=db.transaction('records','readonly'),rows=await request(tx.objectStore('records').index('owner').getAll(owner));if(!guard()||perfOwner!==owner)return;
 const body=el('dpFcPerfBody');body.replaceChildren();set('dpFcPerfStatus','Only this browser · first capture before next session opens · no cloud sync · outcomes score when a symbol is revisited.');
 const t=document.createElement('table'),head=t.createTHead().insertRow();for(const v of ['Feed','Horizon','Pending','Scored','Excluded','Coverage','Baseline','Pinball gain','QLIKE gain']){const th=document.createElement('th');th.textContent=v;head.append(th);}
 const tb=t.createTBody(),fmt=x=>Number.isFinite(x)?x.toFixed(4):'—',pct=x=>Number.isFinite(x)?(x*100).toFixed(1)+'%':'—';
 for(const feed of ['sip','iex'])for(const h of F.H){const all=rows.filter(r=>r.h===h&&r.feed===feed&&r.version===F.VERSION),scored=all.filter(r=>r.result&&!r.result.excluded),n=scored.length,mean=fn=>n?scored.reduce((a,r)=>a+fn(r.result),0)/n:NaN;const tr=tb.insertRow();for(const v of [feed.toUpperCase(),h+'D',all.filter(r=>!r.result).length,n,all.filter(r=>r.result?.excluded).length,pct(mean(r=>+r.covered)),pct(mean(r=>+r.baselineCovered)),fmt(mean(r=>r.baselinePinball-r.pinball)),fmt(mean(r=>r.baselineQlike-r.qlike))])tr.insertCell().textContent=String(v);}
 body.append(t);
 }).catch(()=>{if(guard())set('dpFcPerfStatus','Device-local storage unavailable.');});
}
let calendarMonth=null,resizeObserver=null,drawSize='';
function monthKey(date){return date.slice(0,7);}
function monthShift(month,n){const d=new Date(month+'-01T00:00:00Z');d.setUTCMonth(d.getUTCMonth()+n);return d.toISOString().slice(0,7);}
function calendarRange(p){return [monthKey(p.forecasts[F.H[0]].target),monthKey(p.forecasts[F.H.at(-1)].target)];}
function drawCalendar(){
 if(!model||!calendarMonth)return;
 const [min,max]=calendarRange(model),first=new Date(calendarMonth+'-01T00:00:00Z'),next=new Date(monthShift(calendarMonth,1)+'-01T00:00:00Z');
 const days=Math.round((next-first)/86400000),targets=new Map(F.H.map(h=>[model.forecasts[h].target,h]));
 set('dpFcMonth',first.toLocaleDateString('en-US',{month:'long',year:'numeric',timeZone:'UTC'}));
 el('dpFcPrevMonth').disabled=calendarMonth<=min;el('dpFcNextMonth').disabled=calendarMonth>=max;
 const grid=el('dpFcDays');grid.replaceChildren();
 for(let i=0;i<first.getUTCDay();i++){const blank=document.createElement('span');blank.setAttribute('aria-hidden','true');grid.append(blank);}
 for(let day=1;day<=days;day++){
  const date=calendarMonth+'-'+String(day).padStart(2,'0'),h=targets.get(date),b=document.createElement('button');b.type='button';b.textContent=String(day);b.disabled=!h;b.setAttribute('aria-label',date+(h?' · '+h+' trading sessions':' · forecast unavailable'));
  if(h){b.dataset.fcDate=date;b.setAttribute('aria-pressed',String(h===horizon));const sm=document.createElement('small');sm.textContent=h+'D';b.append(sm);b.addEventListener('click',()=>{if(!model||model.forecasts[h]?.target!==date)return;horizon=h;el('dpFcDateDialog').close('selected');paint(model);el('dpFcCalendar').focus();});}
  grid.append(b);
 }
}
function chartSize(){const svg=el('dpFcChart');return [Math.max(280,Math.round(svg.clientWidth||640)),Math.max(160,Math.round(svg.clientHeight||190))];}
function draw(p,h){
 const svg=el('dpFcChart'),[w,ht]=chartSize();drawSize=w+'x'+ht;svg.setAttribute('viewBox','0 0 '+w+' '+ht);svg.replaceChildren();const ns='http://www.w3.org/2000/svg';
 const add=(tag,attrs={},label)=>{const e=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,String(v));if(label!==undefined)e.textContent=label;svg.append(e);return e;};
 const hs=F.H.filter(n=>n<=h),count=el('dpFcHistory').value==='auto'?Math.min(25,Math.max(6,h*2+1)):Number(el('dpFcHistory').value)||25;
 const history=p.history.slice(-count),points=[p.spot,...history.map(b=>b.close)],marks=[];
 for(const n of hs){const f=p.forecasts[n];points.push(f.low,f.high);}
 if(el('dpFcLevels').checked&&levels)for(const side of ['support','resistance']){const z=levels[side]?.[0];if(z&&Number.isFinite(z.low)&&Number.isFinite(z.high)&&z.low>0&&z.high>=z.low&&z.high<2*p.spot&&z.low>p.spot*.5){marks.push({side,price:z.low});if(z.high!==z.low)marks.push({side,price:z.high});}}
 points.push(...marks.map(z=>z.price));let min=Math.min(...points),max=Math.max(...points),pad=Math.max((max-min)*.09,p.spot*.005);min-=pad;max+=pad;
 const left=9,right=w-67,top=12,bottom=ht-24,span=history.length-1+h;
 const x=i=>left+(i+history.length-1)*(right-left)/span,y=v=>top+(max-v)*(bottom-top)/(max-min),path=arr=>arr.map((a,i)=>(i?'L':'M')+x(a[0]).toFixed(1)+' '+y(a[1]).toFixed(1)).join(' ');
 for(let i=0;i<4;i++){const v=max-(max-min)*i/3;add('line',{x1:left,x2:right,y1:y(v),y2:y(v),stroke:'currentColor',opacity:.09});add('text',{x:w-3,y:y(v)+3,'text-anchor':'end',fill:'currentColor','font-size':10,opacity:.67},money(v));}
 const upper=[[0,p.spot],...hs.map(n=>[n,p.forecasts[n].high])],lower=[[0,p.spot],...hs.map(n=>[n,p.forecasts[n].low])],med=[[0,p.spot],...hs.map(n=>[n,p.forecasts[n].median])];
 add('path',{d:path(upper)+' '+lower.slice().reverse().map(a=>'L'+x(a[0]).toFixed(1)+' '+y(a[1]).toFixed(1)).join(' ')+' Z',fill:'#8993a5',opacity:.19});
 for(const z of marks)add('line',{x1:left,x2:right,y1:y(z.price),y2:y(z.price),stroke:z.side==='support'?'#dc6262':'#29a673','stroke-dasharray':'3 5',opacity:.40});
 add('path',{d:path(history.map((b,i)=>[i-history.length+1,b.close])),fill:'none',stroke:'currentColor','stroke-width':1.8,'stroke-linecap':'round','stroke-linejoin':'round'});
 add('path',{d:path(upper),fill:'none',stroke:'#29a673','stroke-width':1.5,'stroke-dasharray':'4 4'});
 add('path',{d:path(lower),fill:'none',stroke:'#dc6262','stroke-width':1.5,'stroke-dasharray':'4 4'});
 add('path',{d:path(med),fill:'none',stroke:'currentColor','stroke-width':1.4,'stroke-dasharray':'4 4',opacity:.8});
 add('line',{x1:x(0),x2:x(0),y1:top,y2:bottom,stroke:'currentColor',opacity:.25,'stroke-dasharray':'3 3'});
 const fmtDate=d=>new Date(d+'T00:00:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'});
 add('text',{x:left,y:ht-6,fill:'currentColor','font-size':10,opacity:.7},fmtDate(history[0].date));
 if(x(0)-left>60&&right-x(0)>60)add('text',{x:x(0),y:ht-6,fill:'currentColor','font-size':10,'text-anchor':'middle',opacity:.7},fmtDate(p.origin));
 add('text',{x:right,y:ht-6,fill:'currentColor','font-size':10,'text-anchor':'end',opacity:.7},fmtDate(p.forecasts[h].target));
 const describe=n=>{const f=p.forecasts[n];return n+'D · '+fmtDate(f.target)+' · '+money(f.low)+' – '+money(f.high);};
 const restore=()=>set('dpFcHover',describe(h));restore();
 for(const n of hs){const f=p.forecasts[n],g=add('circle',{cx:x(n),cy:y(f.median),r:n===h?3.5:2.5,fill:'currentColor',tabindex:0,role:'img','aria-label':n+'D '+f.target+' '+money(f.low)+' to '+money(f.high)});const show=()=>set('dpFcHover',describe(n)+' · median '+money(f.median));g.addEventListener('mouseenter',show);g.addEventListener('focus',show);g.addEventListener('mouseleave',restore);g.addEventListener('blur',restore);const title=document.createElementNS(ns,'title');title.textContent=f.target+' · '+money(f.low)+' – '+money(f.high);g.append(title);}
}
function paint(p){const f=p.forecasts[horizon];el('dpFcContent').hidden=false;el('dpFcCalendar').disabled=false;
 for(const b of el('dpForecastPanel').querySelectorAll('[data-fc-h]'))b.setAttribute('aria-pressed',String(+b.dataset.fcH===horizon));
 set('dpFcDateLabel',new Date(f.target+'T00:00:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'}));set('dpFcSpot',money(p.spot));set('dpFcMedian',money(f.median));set('dpFcLow',money(f.low));set('dpFcHigh',money(f.high));set('dpFcTarget',new Date(f.target+'T00:00:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'}));set('dpFcVol',(f.annualVol*100).toFixed(1)+'%');set('dpFcStatus',p.ticker+' · '+p.feed.toUpperCase()+' split-adjusted close '+p.origin+' · Research only, not live-validated'+(p.preOpen?'':' · Session already underway'));const cov=p.retrospectiveCoverage?.[horizon];set('dpFcCoverage',Number.isFinite(cov)?'SIP retrospective coverage: '+(cov*100).toFixed(1)+'% for this horizon (pooled symbols; nominal 80%). Not a guarantee.':'Nominal 80% closing interval; not a guarantee.');draw(p,horizon);}
function clear(reason){if(el('dpFcDateDialog').open)el('dpFcDateDialog').close('cancel');model=null;el('dpFcContent').hidden=true;el('dpFcCalendar').disabled=true;set('dpFcDateLabel','');set('dpFcStatus',reason);set('dpFcTracking','');el('dpFcChart').replaceChildren();}
function render(s,force=false){
 if(!s.active()||!s.ticker){clear('Select a supported symbol with completed history.');return;}
 if(!calibrations){clear(loadError?'Research calibration unavailable.':'Loading research calibration…');load();return;}
 const source=String(s.source||''),feed=F.historyFeed(source),cal=F.selectCalibration(calibrations,source);
 if(!cal){clear('No verified feed-specific calibration for '+(source||'the selected history source')+'.');return;}
 const ctx=F.context(cal,s.now);
 if(!cal.symbols.includes(s.ticker)){clear('This symbol is outside the initial ten-stock research universe.');return;}
 if(!ctx){clear('Exchange calendar does not cover this date and all forecast horizons.');return;}
 const adjustment='split';
 if(!force&&last?.rows===s.rows&&last.ticker===s.ticker&&last.source===source&&last.origin===ctx?.origin&&last.preOpen===ctx?.preOpen){if(model&&s.levels){const old=JSON.stringify(levels),next=JSON.stringify(s.levels);if(old!==next){levels=s.levels;draw(model,horizon);}}return;}
 last={rows:s.rows,ticker:s.ticker,source,origin:ctx?.origin,preOpen:ctx?.preOpen};levels=s.levels||levels||null;
 const p=F.prepare(cal,{ticker:s.ticker,rows:s.rows,feed,adjustment,now:s.now});if(p.reason){clear(p.reason);return;}if(el('dpFcDateDialog').open&&model?.origin!==p.origin)el('dpFcDateDialog').close('cancel');p.retrospectiveCoverage=Object.fromEntries(F.H.map(h=>[h,cal.horizons[h].retrospectiveCoverage??null]));model=p;paint(p);
 const key=[s.owner,p.feed,p.ticker,p.origin,p.preOpen].join('|');if(key!==trackKey){trackKey=key;captureAndScore(s,p,cal).catch(()=>{if(s.active())set('dpFcTracking','Device-local forecast tracking unavailable.');});}
}
function bind(){if(bound||!el('dpForecastPanel'))return;bound=true;
 el('dpForecastPanel').addEventListener('click',e=>{const b=e.target.closest('[data-fc-h]');if(b){horizon=+b.dataset.fcH;if(model)paint(model);}});
 el('dpFcCalendar').addEventListener('click',()=>{if(!model)return;calendarMonth=monthKey(model.forecasts[horizon].target);drawCalendar();el('dpFcDateDialog').showModal();});
 el('dpFcCalendarClose').addEventListener('click',()=>el('dpFcDateDialog').close('cancel'));
 el('dpFcPrevMonth').addEventListener('click',()=>{if(model&&calendarMonth>calendarRange(model)[0]){calendarMonth=monthShift(calendarMonth,-1);drawCalendar();}});
 el('dpFcNextMonth').addEventListener('click',()=>{if(model&&calendarMonth<calendarRange(model)[1]){calendarMonth=monthShift(calendarMonth,1);drawCalendar();}});
 el('dpFcHistory').addEventListener('change',()=>{if(model)draw(model,horizon);});
 if(typeof ResizeObserver==='function'){resizeObserver=new ResizeObserver(()=>{if(model&&!el('dpFcContent').hidden&&chartSize().join('x')!==drawSize)draw(model,horizon);});resizeObserver.observe(el('dpFcChart'));}
 el('dpFcSettings').addEventListener('click',()=>{const p=el('dpFcSettingsPanel');p.hidden=!p.hidden;el('dpFcSettings').setAttribute('aria-expanded',String(!p.hidden));});
 el('dpFcExpand').addEventListener('click',()=>{const p=el('dpForecastPanel'),b=p.classList.toggle('dp-fc-expanded');el('dpFcExpand').setAttribute('aria-expanded',String(b));if(model)draw(model,horizon);});
 el('dpFcLevels').addEventListener('change',()=>{if(model)draw(model,horizon);});
 el('dpFcPerfRefresh').addEventListener('click',()=>{if(perfOwner&&perfGuard?.())renderPerformance(perfOwner,perfGuard);});
}
function reset(){state=null;last=null;model=null;levels=null;horizon=1;trackKey='';perfOwner=null;perfGuard=null;serial++;if(el('dpForecastPanel')){el('dpForecastPanel').hidden=true;clear('Select a supported symbol.');if(el('dpFcDateDialog').open)el('dpFcDateDialog').close('cancel');}if(el('dpFcPerformance')){el('dpFcPerformance').hidden=true;el('dpFcPerfBody').replaceChildren();}}
function sync(s){if(!F||!s.owner){reset();return;}bind();if(state?.owner!==s.owner||state?.generation!==s.generation||state?.ticker!==s.ticker){horizon=1;last=null;model=null;levels=null;trackKey='';if(el('dpFcDateDialog').open)el('dpFcDateDialog').close('cancel');}state=s;el('dpForecastPanel').hidden=false;render(s);}
root.DPForecastUI=Object.freeze({sync,reset,performance:(owner,guard)=>{if(F&&guard()){bind();renderPerformance(owner,guard);}}});
})(globalThis);
