/* Device-local, owner-gated experimental display. No cloud writes, no paid API calls. */
(function(root){'use strict';
const F=root.DPForecast,el=id=>document.getElementById(id),money=x=>Number.isFinite(x)?x.toLocaleString('en-US',{style:'currency',currency:'USD'}):'—';
const set=(id,t)=>{const x=el(id);if(x&&x.textContent!==String(t))x.textContent=t;};
let cal=null,loading=null,loadError=false,state=null,horizon=1,serial=0,bound=false,last=null,model=null,dbPromise=null,trackKey='',perfOwner=null,perfGuard=null,levels=null;
const historyCache=new Map();let historyFlight=null;
function cancelHistory(){if(historyFlight){historyFlight.controller.abort();historyFlight=null;}}
function cacheHistory(key,entry){historyCache.set(key,entry);while(historyCache.size>12)historyCache.delete(historyCache.keys().next().value);}
function historyKey(s,ctx){return [s.owner,s.generation,s.ticker,ctx.origin].join('|');}
function requestIex(s,ctx){const key=historyKey(s,ctx);if(historyFlight?.key===key)return;cancelHistory();const controller=new AbortController(),flight={key,controller};historyFlight=flight;
 Promise.resolve().then(()=>{if(!s.active()||controller.signal.aborted)throw Error('Selection changed');return s.fetchHistory(controller.signal);}).then(r=>{if(historyFlight!==flight||!s.active())return;if(r?.ticker!==s.ticker||F.historyFeed(r.historySource)!=='iex'||!Array.isArray(r.bars))throw Error('Unverified IEX response');cacheHistory(key,{rows:r.bars,source:r.historySource});}).catch(()=>{if(historyFlight===flight&&s.active()&&!controller.signal.aborted)cacheHistory(key,{error:true});}).finally(()=>{if(historyFlight!==flight)return;historyFlight=null;if(state?.active()&&state.owner===s.owner&&state.generation===s.generation&&state.ticker===s.ticker)render(state,true);});
}
function expand(c){
 const off=new Set(c.off),special=new Map(c.special.map(x=>[x.date,x]));const calendar=[];
 for(let t=Date.parse(c.calendarStart);t<=Date.parse(c.calendarEnd);t+=86400000){
  const d=new Date(t),date=d.toISOString().slice(0,10);
  if(special.has(date))calendar.push(special.get(date));else if(![0,6].includes(d.getUTCDay())&&!off.has(date))calendar.push({date,open:'09:30',close:'16:00'});
 }return {...c,calendar};
}
function load(){
 if(cal||loading||loadError)return;
 loading=fetch('forecast-preview/calibration-v1.json?v=1',{cache:'no-cache',credentials:'omit'}).then(r=>{if(!r.ok)throw Error('Missing calibration');return r.json();}).then(v=>{const c=expand(v);if(!F.validate(c))throw Error('Invalid calibration');cal=c;}).catch(()=>{loadError=true;}).finally(()=>{loading=null;if(state&&state.active())render(state,true);});
}
function openDB(){if(!dbPromise)dbPromise=new Promise((resolve,reject)=>{const r=indexedDB.open('dp-forecast-research-v1',1);r.onupgradeneeded=()=>{const store=r.result.createObjectStore('records',{keyPath:'id'});store.createIndex('owner','owner');store.createIndex('ownerTicker','ownerTicker');};r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.onblocked=()=>reject(Error('Storage blocked'));}).catch(e=>{dbPromise=null;throw e;});return dbPromise;}
function txDone(tx){return new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error||Error('Aborted'));tx.onerror=()=>reject(tx.error);});}
function request(r){return new Promise((resolve,reject)=>{r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}
async function captureAndScore(s,p){
 const db=await openDB();if(!s.active()||state?.owner!==s.owner||state?.ticker!==s.ticker)return;
 const tx=db.transaction('records','readwrite'),done=txDone(tx),store=tx.objectStore('records');
 const found=await request(store.index('ownerTicker').getAll(s.owner+'|'+s.ticker));
 if(!s.active()||state?.owner!==s.owner||state?.ticker!==s.ticker){tx.abort();await done.catch(()=>{});return;}
 const ids=new Set(found.map(r=>r.id));let captured=0;
 for(const r of found){if(r.result||r.feed!==p.feed||r.adjustment!==p.adjustment)continue;const result=F.evaluate(r,s.rows.filter(b=>b.date<=p.origin),cal);if(result)store.put({...r,result,scoredAt:new Date().toISOString()});}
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
 const t=document.createElement('table'),head=t.createTHead().insertRow();for(const v of ['Horizon','Pending','Scored','Excluded','Coverage','Baseline','Pinball gain','QLIKE gain']){const th=document.createElement('th');th.textContent=v;head.append(th);}
 const tb=t.createTBody(),fmt=x=>Number.isFinite(x)?x.toFixed(4):'—',pct=x=>Number.isFinite(x)?(x*100).toFixed(1)+'%':'—';
 for(const h of F.H){const all=rows.filter(r=>r.h===h),scored=all.filter(r=>r.result&&!r.result.excluded),n=scored.length,mean=fn=>n?scored.reduce((a,r)=>a+fn(r.result),0)/n:NaN;const tr=tb.insertRow();for(const v of [h+'D',all.filter(r=>!r.result).length,n,all.filter(r=>r.result?.excluded).length,pct(mean(r=>+r.covered)),pct(mean(r=>+r.baselineCovered)),fmt(mean(r=>r.baselinePinball-r.pinball)),fmt(mean(r=>r.baselineQlike-r.qlike))])tr.insertCell().textContent=String(v);}
 body.append(t);
 }).catch(()=>{if(guard())set('dpFcPerfStatus','Device-local storage unavailable.');});
}
function draw(p,h){
 const svg=el('dpFcChart');svg.replaceChildren();const ns='http://www.w3.org/2000/svg';
 const add=(tag,attrs={},label)=>{const e=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,String(v));if(label!==undefined)e.textContent=label;svg.append(e);return e;};
 const hs=F.H.filter(n=>n<=h),history=p.history,points=[p.spot,...history.map(b=>b.close)],marks=[];
 for(const n of hs){const f=p.forecasts[n];points.push(f.low,f.high);}
 if(el('dpFcLevels').checked&&levels)for(const side of ['support','resistance']){const z=levels[side]?.[0];if(z&&Number.isFinite(z.low)&&Number.isFinite(z.high)&&z.low>0&&z.high>=z.low&&z.high<2*p.spot&&z.low>p.spot*.5){marks.push({side,price:z.low});if(z.high!==z.low)marks.push({side,price:z.high});}}
 points.push(...marks.map(z=>z.price));let min=Math.min(...points),max=Math.max(...points),pad=Math.max((max-min)*.09,p.spot*.005);min-=pad;max+=pad;
 const x=i=>14+(i+24)*565/(24+h),y=v=>12+(max-v)*192/(max-min),path=arr=>arr.map((a,i)=>(i?'L':'M')+x(a[0]).toFixed(1)+' '+y(a[1]).toFixed(1)).join(' ');
 for(let i=0;i<5;i++){const v=max-(max-min)*i/4;add('line',{x1:14,x2:580,y1:y(v),y2:y(v),stroke:'currentColor',opacity:.10});add('text',{x:636,y:y(v)+3,'text-anchor':'end',fill:'currentColor','font-size':10,opacity:.72},money(v));}
 const upper=[[0,p.spot],...hs.map(n=>[n,p.forecasts[n].high])],lower=[[0,p.spot],...hs.map(n=>[n,p.forecasts[n].low])],med=[[0,p.spot],...hs.map(n=>[n,p.forecasts[n].median])];
 add('path',{d:path(upper)+' '+lower.slice().reverse().map(a=>'L'+x(a[0]).toFixed(1)+' '+y(a[1]).toFixed(1)).join(' ')+' Z',fill:'#8993a5',opacity:.19});
 for(const z of marks)add('line',{x1:14,x2:580,y1:y(z.price),y2:y(z.price),stroke:z.side==='support'?'#dc6262':'#29a673','stroke-dasharray':'3 5',opacity:.5});
 add('path',{d:path(history.map((b,i)=>[i-history.length+1,b.close])),fill:'none',stroke:'currentColor','stroke-width':1.8});
 add('path',{d:path(upper),fill:'none',stroke:'#29a673','stroke-width':1.5,'stroke-dasharray':'4 4'});
 add('path',{d:path(lower),fill:'none',stroke:'#dc6262','stroke-width':1.5,'stroke-dasharray':'4 4'});
 add('path',{d:path(med),fill:'none',stroke:'currentColor','stroke-dasharray':'4 4',opacity:.75});
 add('line',{x1:x(0),x2:x(0),y1:10,y2:207,stroke:'currentColor',opacity:.35,'stroke-dasharray':'3 3'});
 add('text',{x:14,y:226,fill:'currentColor','font-size':10,opacity:.7},history[0].date);
 add('text',{x:x(0),y:226,fill:'currentColor','font-size':10,'text-anchor':'middle',opacity:.7},p.origin);
 add('text',{x:579,y:226,fill:'currentColor','font-size':10,'text-anchor':'end',opacity:.7},p.forecasts[h].target);
 for(const n of hs){const f=p.forecasts[n],g=add('circle',{cx:x(n),cy:y(f.median),r:3,fill:'currentColor',tabindex:0,role:'img','aria-label':n+'D '+f.target+' '+money(f.low)+' to '+money(f.high)});const show=()=>set('dpFcHover',n+'D · '+f.target+' · median '+money(f.median)+' · 80% range '+money(f.low)+' – '+money(f.high));g.addEventListener('mouseenter',show);g.addEventListener('focus',show);const title=document.createElementNS(ns,'title');title.textContent=f.target+' · '+money(f.low)+' – '+money(f.high);g.append(title);}
}
function paint(p){const f=p.forecasts[horizon];el('dpFcContent').hidden=false;el('dpFcCalendar').disabled=false;
 for(const b of el('dpForecastPanel').querySelectorAll('[data-fc-h]'))b.setAttribute('aria-pressed',String(+b.dataset.fcH===horizon));
 set('dpFcDateLabel',f.target);set('dpFcSpot',money(p.spot));set('dpFcMedian',money(f.median));set('dpFcLow',money(f.low));set('dpFcHigh',money(f.high));set('dpFcTarget',f.target);set('dpFcVol',(f.annualVol*100).toFixed(1)+'%');set('dpFcStatus',p.ticker+' · IEX split-adjusted close '+p.origin+' · Research only, not live-validated'+(p.preOpen?'':' · Session already underway'));draw(p,horizon);}
function clear(reason){model=null;el('dpFcContent').hidden=true;el('dpFcCalendar').disabled=true;set('dpFcDateLabel','');set('dpFcStatus',reason);set('dpFcTracking','');el('dpFcChart').replaceChildren();}
function render(s,force=false){
 if(!s.active()||!s.ticker){clear('Select a supported symbol with completed history.');return;}
 if(!cal){clear(loadError?'Research calibration unavailable.':'Loading research calibration…');load();return;}
 const ctx=F.context(cal,s.now);
 if(!cal.symbols.includes(s.ticker)){clear('This symbol is outside the initial ten-stock research universe.');return;}
 if(!ctx){clear('Exchange calendar does not cover this date and all forecast horizons.');return;}
 let source=String(s.source||''),feed=F.historyFeed(source);
 if(feed==='sip'){
  const key=historyKey(s,ctx),cached=historyCache.get(key);
  if(cached?.error){clear('Separate IEX history unavailable. Refresh the page to retry; the main SIP feed is unchanged.');return;}
  if(!cached){clear('Loading separate IEX history for the forecast; your main SIP feed is unchanged…');if(typeof s.fetchHistory==='function')requestIex(s,ctx);return;}
  s={...s,rows:cached.rows,source:cached.source};source=s.source;feed=F.historyFeed(source);
 }
 if(feed!=='iex'){clear('Preview requires verified Alpaca IEX split-adjusted daily history. Received: '+(source||'no source metadata')+'.');return;}
 const adjustment='split';
 if(!force&&last?.rows===s.rows&&last.ticker===s.ticker&&last.source===source&&last.origin===ctx?.origin&&last.preOpen===ctx?.preOpen){if(model&&s.levels){const old=JSON.stringify(levels),next=JSON.stringify(s.levels);if(old!==next){levels=s.levels;draw(model,horizon);}}return;}
 last={rows:s.rows,ticker:s.ticker,source,origin:ctx?.origin,preOpen:ctx?.preOpen};levels=s.levels||levels||null;
 const p=F.prepare(cal,{ticker:s.ticker,rows:s.rows,feed,adjustment,now:s.now});if(p.reason){clear(p.reason);return;}model=p;paint(p);
 const key=[s.owner,p.ticker,p.origin,p.preOpen].join('|');if(key!==trackKey){trackKey=key;captureAndScore(s,p).catch(()=>{if(s.active())set('dpFcTracking','Device-local forecast tracking unavailable.');});}
}
function bind(){if(bound||!el('dpForecastPanel'))return;bound=true;
 el('dpForecastPanel').addEventListener('click',e=>{const b=e.target.closest('[data-fc-h]');if(b){horizon=+b.dataset.fcH;if(model)paint(model);}});
 el('dpFcCalendar').addEventListener('click',()=>{if(!model)return;const sel=el('dpFcDateSelect');sel.replaceChildren();for(const h of F.H){const o=document.createElement('option');o.value=h;o.textContent=model.forecasts[h].target+' · '+h+'D';sel.append(o);}sel.value=horizon;el('dpFcDateDialog').returnValue='cancel';el('dpFcDateDialog').showModal();});
 el('dpFcDateDialog').addEventListener('close',()=>{if(el('dpFcDateDialog').returnValue==='apply'&&model){horizon=+el('dpFcDateSelect').value;if(F.H.includes(horizon))paint(model);}});
 el('dpFcSettings').addEventListener('click',()=>{const p=el('dpFcSettingsPanel');p.hidden=!p.hidden;el('dpFcSettings').setAttribute('aria-expanded',String(!p.hidden));});
 el('dpFcExpand').addEventListener('click',()=>{const p=el('dpForecastPanel'),b=p.classList.toggle('dp-fc-expanded');el('dpFcExpand').setAttribute('aria-expanded',String(b));});
 el('dpFcLevels').addEventListener('change',()=>{if(model)draw(model,horizon);});
 el('dpFcPerfRefresh').addEventListener('click',()=>{if(perfOwner&&perfGuard?.())renderPerformance(perfOwner,perfGuard);});
}
function reset(){cancelHistory();historyCache.clear();state=null;last=null;model=null;levels=null;horizon=1;trackKey='';perfOwner=null;perfGuard=null;serial++;if(el('dpForecastPanel')){el('dpForecastPanel').hidden=true;clear('Select a supported symbol.');if(el('dpFcDateDialog').open)el('dpFcDateDialog').close('cancel');}if(el('dpFcPerformance')){el('dpFcPerformance').hidden=true;el('dpFcPerfBody').replaceChildren();}}
function sync(s){if(!F||!s.owner){reset();return;}bind();if(state?.owner!==s.owner||state?.generation!==s.generation||state?.ticker!==s.ticker){cancelHistory();if(state?.owner!==s.owner||state?.generation!==s.generation)historyCache.clear();horizon=1;last=null;model=null;levels=null;trackKey='';if(el('dpFcDateDialog').open)el('dpFcDateDialog').close('cancel');}state=s;el('dpForecastPanel').hidden=false;render(s);}
root.DPForecastUI=Object.freeze({sync,reset,performance:(owner,guard)=>{if(F&&guard()){bind();renderPerformance(owner,guard);}}});
})(globalThis);
