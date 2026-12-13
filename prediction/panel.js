(function(root){
'use strict';
function install({anchor,read,load,money,calendar,client}){
 if(!anchor||!client||!calendar||new URLSearchParams(location.search).get('dpForecast')==='0')return;
 const el=document.createElement('details');
 el.id='dpPrediction';el.hidden=true;
 el.innerHTML=`<summary><span>Prediction Intelligence</span><small>Experimental</small><span class="pi-closed">Open to view the forecast</span></summary>
  <div class="pi-controls"><div class="pi-horizons"><span>Trading sessions</span><div class="pi-segments" role="group" aria-label="Forecast trading sessions">
  <button type="button" data-h="1">1D</button><button type="button" data-h="3">3D</button><button type="button" data-h="5">5D</button><button type="button" data-h="7">7D</button><button type="button" data-h="10">10D</button><button type="button" data-h="20">20D</button></div>
  <select hidden aria-label="Forecast trading sessions"><option>1</option><option>3</option><option selected>5</option><option>7</option><option>10</option><option>20</option></select></div>
  <label class="pi-date">Custom date <input type="date" aria-label="Forecast target date" title="Available for calibrated 1, 3, 5, 7, 10 and 20 trading-session horizons only"></label></div>
  <div class="pi-date-note" role="status"></div><div class="pi-asof"></div>
  <div class="pi-status" role="status"></div><div class="pi-body" hidden>
  <div class="pi-chart"><svg viewBox="0 0 400 170" role="img" aria-label="Illustrative paths from the completed close to three conditional medians"></svg></div>
  <div class="pi-results"><div class="pi-label">Scenario probability · Ending price</div><div class="pi-cases"></div>
  <div class="pi-stats"><span>Median forecast <b></b></span><span>80% prediction interval <b></b></span></div></div>
  <div class="pi-note">Illustrative paths from completed close · Directional accuracy unproven</div></div>
  <button class="pi-retry" type="button" hidden>Retry</button>`;
 anchor.before(el);
 const get=s=>el.querySelector(s),status=get('.pi-status'),body=get('.pi-body'),retry=get('.pi-retry'),select=get('select'),date=get('input'),dateNote=get('.pi-date-note');
 const horizons=[1,3,5,7,10,20];
 let key='',lastScope='',bridge;
 function targetDate(origin,h){
  if(!origin||!horizons.includes(h))return null;
  let n=0;
  for(let d=1;d<=90;d++){
   const expiry=new Date(Date.parse(origin)+d*86400000).toISOString().slice(0,10);
   const valid=calendar.session(expiry);
   if(valid===null)return null;
   if(valid&&++n===h)return expiry;
  }
  return null;
 }
 function current(){
  const c=read();
  if(!c||!el.open||!c.symbol)return null;
  const origin=calendar.expectedCompleted(Date.now(),1)?.[0],expiry=targetDate(origin,Number(select.value));
  return expiry?{...c,origin,expiry}:null;
 }
 function controls(ctx){
  for(const h of horizons)get('[data-h="'+h+'"]').setAttribute('aria-pressed',String(h===Number(select.value)));
  date.value=ctx?.expiry||'';
  const origin=ctx?.origin;
  date.disabled=!origin;
  date.min=targetDate(origin,1)||'';
  date.max=targetDate(origin,20)||'';
 }
 function clear(message='',failed=false){
  body.hidden=true;status.textContent=message;retry.hidden=!failed;
  get('.pi-asof').textContent='';get('.pi-cases').replaceChildren();get('svg').replaceChildren();
  for(const b of el.querySelectorAll('.pi-stats b'))b.textContent='';
 }
 function render(r){
  clear();get('.pi-asof').textContent=r.symbol+' · '+r.origin+' → '+r.expiry;
  const stats=el.querySelectorAll('.pi-stats b');
  stats[0].textContent=money(r.median);stats[1].textContent=money(r.low)+' – '+money(r.high);
  const svg=get('svg'),ns='http://www.w3.org/2000/svg';
  const draw=(name,attrs,text='')=>{
   const node=document.createElementNS(ns,name);
   for(const [k,v] of Object.entries(attrs))node.setAttribute(k,v);
   node.textContent=text;svg.append(node);
  };
  const finals=r.paths.map(x=>x.at(-1));
  const values=[r.spot,...finals],min=Math.min(...values),max=Math.max(...values),pad=Math.max((max-min)*.12,r.spot*.0001);
  const low=min-pad,high=max+pad,x0=76,x1=390,y0=12,y1=138;
  const y=v=>y1-(y1-y0)*(v-low)/(high-low);
  for(let i=0;i<=4;i++){
   const v=low+(high-low)*i/4,cy=y(v);
   draw('line',{x1:x0,y1:cy,x2:x1,y2:cy,stroke:'var(--border)','stroke-width':.7});
   draw('text',{x:x0-6,y:cy+3,'text-anchor':'end',fill:'var(--muted)','font-size':10},money(v));
  }
  draw('line',{x1:x0,y1:y(r.spot),x2:x1,y2:y(r.spot),stroke:'var(--muted)','stroke-opacity':.75,'stroke-dasharray':'4 4'});
  for(const j of [...new Set([0,Math.round(r.h/2),r.h])]){
   const x=x0+(x1-x0)*j/r.h;
   draw('text',{x,y:158,'text-anchor':j===0?'start':j===r.h?'end':'middle',fill:'var(--muted)','font-size':10},j===0?'Close':'D+'+j);
  }
  const pct=r.probabilities.map(p=>p*1000),rounded=pct.map(Math.floor);
  const order=[0,1,2].sort((i,j)=>(pct[j]-rounded[j])-(pct[i]-rounded[i]));
  const remaining=1000-rounded.reduce((a,b)=>a+b,0);
  for(let j=0;j<remaining;j++)rounded[order[j]]++;
  for(const i of [2,1,0]){
   const tone=['bear','flat','bull'][i],color=['var(--red)','var(--muted)','var(--green)'][i];
   const coords=r.paths[i].map((v,j)=>[x0+(x1-x0)*j/r.h,y(v)]);
   draw('polyline',{points:coords.map(a=>a.join(',')).join(' '),fill:'none',stroke:color,'stroke-width':2.2});
   coords.slice(1).forEach(([cx,cy],j)=>draw('circle',{cx,cy,r:j===r.h-1?4:1.9,fill:color}));
   const box=document.createElement('div');box.className=tone;
   const label=document.createElement('span'),value=document.createElement('b');
   label.textContent=['Bearish','Neutral','Bullish'][i]+' '+(rounded[i]/10).toFixed(1)+'%';
   value.textContent=money(finals[i]);box.append(label,value);get('.pi-cases').append(box);
  }
  draw('circle',{cx:x0,cy:y(r.spot),r:3,fill:'currentColor'});
  body.hidden=false;
 }
 function report(s){
  const c=current();
  if(!c||c.symbol!==s.symbol||c.expiry!==s.expiry)return;
  if(s.state==='passed'&&s.scope===c.scope&&s.origin===c.origin&&s.result.h===Number(select.value)){
   render(s.result);
  }else if(s.state==='unavailable')clear('Forecast unavailable. Requires 505 verified stock sessions and matching SPY history.',true);
 }
 bridge=client.create({load,calendar,current,report,makeWorker:()=>new Worker('prediction/worker.js?v=1')});
 function sync(){
  try{
   const c=read();
   el.hidden=!c;
   if(!c||c.scope!==lastScope){
    if(lastScope){el.open=false;select.value='5';bridge.reset();clear();dateNote.textContent='';}
    lastScope=c?.scope||'';key='';
   }
   if(!c)return;
   const ctx=current(),next=JSON.stringify([el.open,ctx,c.symbol]);
   if(key===next)return;
   key=next;
   controls(ctx);
   clear(!el.open?'':!c.symbol?'Waiting for completed stock history…':!ctx?'Exchange calendar unavailable.':'Checking completed sessions…');
   bridge.observe(ctx||{scope:c.scope});
  }catch{el.hidden=true;key='';}
 }
 retry.onclick=()=>{bridge.reset();key='';sync();};
 select.onchange=()=>{dateNote.textContent='';sync();};
 for(const h of horizons)get('[data-h="'+h+'"]').onclick=()=>{select.value=String(h);dateNote.textContent='';sync();};
 date.onchange=()=>{
  const ctx=current(),chosen=date.value;
  const h=ctx&&horizons.find(n=>targetDate(ctx.origin,n)===chosen);
  if(!h){controls(ctx);dateNote.textContent='Choose a date matching 1, 3, 5, 7, 10 or 20 trading sessions. Other horizons are not calibrated.';return;}
  select.value=String(h);dateNote.textContent='';sync();
 };
 el.ontoggle=sync;
 document.addEventListener('visibilitychange',sync);
 root.setInterval(sync,2000);
 sync();
 return sync;
}
root.DPForecastPanel={install};
})(window);
