(function(root){
'use strict';
function install({anchor,read,load,money,calendar,client}){
 if(!anchor||!client||!calendar||new URLSearchParams(location.search).get('dpForecast')==='0')return;
 const el=document.createElement('details');
 el.id='dpPrediction';el.hidden=true;
 el.innerHTML=`<summary>Prediction Intelligence <small>Experimental</small></summary>
  <div class="pi-controls"><label>Trading sessions <select aria-label="Forecast trading sessions">
  <option>1</option><option>3</option><option selected>5</option><option>7</option><option>10</option><option>20</option></select></label>
  <span class="pi-asof"></span></div>
  <div class="pi-status" role="status"></div><div class="pi-body" hidden>
  <div class="pi-stats"><span>Median <b></b></span><span>80% interval <b></b></span></div>
  <svg viewBox="0 0 400 112" role="img" aria-label="Illustrative paths from the completed close to three conditional medians"></svg>
  <div class="pi-cases"></div><div class="pi-note">Illustrative paths · Directional accuracy unproven</div></div>
  <button type="button" hidden>Retry</button>`;
 anchor.before(el);
 const get=s=>el.querySelector(s),status=get('.pi-status'),body=get('.pi-body'),retry=get('button'),select=get('select');
 let key='',lastScope='',bridge;
 function current(){
  const c=read();
  if(!c||!el.open||!c.symbol)return null;
  const origin=calendar.expectedCompleted(Date.now(),1)?.[0];
  if(!origin)return null;
  let n=0;
  for(let d=1;d<=90;d++){
   const expiry=new Date(Date.parse(origin)+d*86400000).toISOString().slice(0,10);
   const valid=calendar.session(expiry);
   if(valid===null)return null;
   if(valid&&++n===Number(select.value))return {...c,origin,expiry};
  }
  return null;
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
  const span=Math.max(...finals.map(x=>Math.abs(x-r.spot)));
  const y=v=>56-47*(v-r.spot)/span;
  draw('line',{x1:84,y1:56,x2:390,y2:56,stroke:'var(--muted)','stroke-opacity':.65,'stroke-dasharray':'4 4'});
  draw('text',{x:78,y:60,'text-anchor':'end',fill:'currentColor','font-size':13},money(r.spot));
  const pct=r.probabilities.map(p=>p*1000),rounded=pct.map(Math.floor);
  const order=[0,1,2].sort((i,j)=>(pct[j]-rounded[j])-(pct[i]-rounded[i]));
  const remaining=1000-rounded.reduce((a,b)=>a+b,0);
  for(let j=0;j<remaining;j++)rounded[order[j]]++;
  for(const i of [2,1,0]){
   const tone=['bear','flat','bull'][i],color=['var(--red)','var(--muted)','var(--green)'][i];
   const coords=r.paths[i].map((v,j)=>[84+306*j/r.h,y(v)]);
   draw('polyline',{points:coords.map(a=>a.join(',')).join(' '),fill:'none',stroke:color,'stroke-width':2.2});
   coords.slice(1).forEach(([cx,cy],j)=>draw('circle',{cx,cy,r:j===r.h-1?4:1.9,fill:color}));
   const box=document.createElement('div');box.className=tone;
   const label=document.createElement('span'),value=document.createElement('b');
   label.textContent=['Bearish','Neutral','Bullish'][i]+' '+(rounded[i]/10).toFixed(1)+'%';
   value.textContent=money(finals[i]);box.append(label,value);get('.pi-cases').append(box);
  }
  draw('circle',{cx:84,cy:56,r:3,fill:'currentColor'});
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
    if(lastScope){el.open=false;select.value='5';bridge.reset();clear();}
    lastScope=c?.scope||'';key='';
   }
   if(!c)return;
   const ctx=current(),next=JSON.stringify([el.open,ctx,c.symbol]);
   if(key===next)return;
   key=next;
   clear(!el.open?'':!c.symbol?'Waiting for completed stock history…':!ctx?'Exchange calendar unavailable.':'Checking completed sessions…');
   bridge.observe(ctx||{scope:c.scope});
  }catch{el.hidden=true;key='';}
 }
 retry.onclick=()=>{bridge.reset();key='';sync();};
 select.onchange=sync;el.ontoggle=sync;
 document.addEventListener('visibilitychange',sync);
 root.setInterval(sync,2000);
 sync();
 return sync;
}
root.DPForecastPanel={install};
})(window);
