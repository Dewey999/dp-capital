/* Independent observation/reporting layer. Never calls or changes the calculation engine. */
(()=>{
 'use strict';
 const BASE='https://us-central1-tracker-807d7.cloudfunctions.net/engineProgress';
 const ENGINE='8b7d701991de17eb0adc3371bd5dc988fdabbcbe';
 const sent=new Map();let epoch=0,view=null,owner=null;
 const el=id=>document.getElementById(id);
 const node=(tag,text)=>{const n=document.createElement(tag);if(text!=null)n.textContent=String(text);return n;};
 const day=t=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(t);
 async function request(path,body,user){
  const token=await user.getIdToken();if(firebase.auth().currentUser?.uid!==user.uid)throw Error('Account changed');
  const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),15000);
  try{const response=await fetch(BASE+path,{method:body?'POST':'GET',cache:'no-store',signal:ctl.signal,headers:{Authorization:'Bearer '+token,...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});
   if(!response.ok)throw Error('Performance service unavailable ('+response.status+')');return await response.json();
  }finally{clearTimeout(timer);}
 }
 function capture(s,uid,calculation){
  const user=firebase.auth().currentUser,feed=/Alpaca (IEX|SIP)\b/i.exec(s?.technical?.historySource||'')?.[1]?.toLowerCase();
  if(!user||user.uid!==uid||!s?.matched||!feed||!calculation?.id||!['Good','Limited'].includes(s.quality?.status)||!(s.spot>0&&s.technical.metrics.atr>0))return;
  const now=Date.now(),key=[uid,s.ticker,feed,calculation.id,day(now)].join('|');
  if((sent.get(key)||0)>now)return;
  const levels=[];for(const side of ['support','resistance'])for(const z of s.technical.rankedLevels[side]||[])levels.push({side,tier:z.tier,low:z.low,high:z.high,kind:z.kind,type:z.levelType,strength:z.strength});
  if(!levels.length)return;
  const body={engine:ENGINE,ticker:s.ticker,feed,spot:s.spot,atr:s.technical.metrics.atr,capturedAt:now,basis:s.quote?'live':'close',quality:s.quality.status,trend:s.technical.metrics.trend,volatility:s.technical.volatility,calculation,levels};
  sent.set(key,now+300000);if(sent.size>512)for(const k of sent.keys()){sent.delete(k);if(sent.size<=256)break;}
  setTimeout(()=>{if(firebase.auth().currentUser?.uid!==uid)return;request('/performance/record',body,user).then(()=>sent.set(key,Date.now()+86400000)).catch(()=>{});},0);
 }
 const visible=()=>el('engineWorkspace')&&!el('engineWorkspace').hidden&&!!firebase.auth().currentUser;
 const clear=()=>{epoch++;owner=null;view=null;el('dpPerfStatus').textContent='';el('dpPerfBody').replaceChildren();};
 function render(){
  const host=el('dpPerfBody');host.replaceChildren();const summary=view?.summary,h=el('dpPerfHorizon').value,data=summary?.horizons?.[h];
  if(!data){host.append(node('p','Collecting data for '+(view?.active||'the active policy')+' — no indexed observations yet.')); }
  else{
   const table=node('table'),head=node('tr');['Outcome','Support','Resistance'].forEach(x=>head.append(node('th',x)));table.append(head);
   const pair=(label,a,b)=>{const r=node('tr');[label,a,b].forEach(v=>r.append(node('td',v)));table.append(r);};
   const sides=['support','resistance'].map(s=>data[s]);
   pair('Hold rate',...sides.map(x=>x.rate==null?'Insufficient sample ('+x.tested+' tested)':(100*x.rate).toFixed(1)+'% ('+x.tested+' tested)'));
   for(const k of ['held','broken','untested','pending','inconclusive','roleReversal'])pair(k==='roleReversal'?'Role reversals':k[0].toUpperCase()+k.slice(1),...sides.map(x=>x[k]||0));
   host.append(node('p',`${view.active} · ${summary.recorded} indexed analysis snapshots · ${data.evaluated} evaluated levels · ${summary.distinctTickers} tickers · trailing ${summary.windowDays} calendar days.`),table);
   host.append(node('p','Rates are held ÷ (held + broken). Excluded outcomes are shown separately. Browser-reported outputs are not independently authenticated as exact calculations. Observations can be correlated; this is descriptive performance, not a probability or profitability forecast.'));
   const history=node('div');history.append(node('h4','Weekly hold-rate trend'));
   for(const w of data.weeks||[]){const p=node('div',w.week+' · S '+(w.support.rate==null?'—':(100*w.support.rate).toFixed(1)+'%')+' ('+w.support.tested+') · R '+(w.resistance.rate==null?'—':(100*w.resistance.rate).toFixed(1)+'%')+' ('+w.resistance.tested+')');
    for(const [s,color] of [['support','var(--green)'],['resistance','var(--accent)']]){if(w[s].rate==null)continue;const bar=node('div');bar.style.cssText='height:5px;margin:3px 0;border-radius:4px;background:'+color+';width:'+Math.max(1,100*w[s].rate)+'%';p.append(bar);}history.append(p);}
   host.append(history);
  }
  const c=view?.comparison;host.append(node('h4','Production vs candidate'));
  host.append(node('p',c?`Existing reserved forward trial (${c.encounters} encounters, ${c.stocks} stocks, ${c.days} sessions): ${c.active} ${c.baseline.toFixed(3)} vs ${c.candidate||'candidate'} ${c.candidateUtility.toFixed(3)} paired utility; difference ${c.delta>=0?'+':''}${c.delta.toFixed(3)}. ${c.status}. This is the existing trial metric, not a live hold-rate comparison.`:'Awaiting sufficient comparable reserved-trial evidence. No candidate is generated or promoted by this tracker.'));
 }
 async function refresh(){
  if(!visible())return;const user=firebase.auth().currentUser;owner=user.uid;const g=++epoch;view=null;el('dpPerfBody').replaceChildren();el('dpPerfStatus').textContent='Loading performance…';
  try{const data=await request('/performance',null,user);if(g!==epoch||!visible()||firebase.auth().currentUser?.uid!==owner)return;view=data;render();el('dpPerfStatus').textContent=data.asOf?'Indexed '+new Date(data.asOf).toLocaleString()+' · '+data.allRecorded+' snapshots across policies'+(data.scanComplete?'':' · Index scan in progress'):'Waiting for the scheduled evaluator.';}
  catch(e){if(g===epoch&&visible())el('dpPerfStatus').textContent='Performance unavailable. Existing engine is unaffected.';}
 }
 window.dpPerformance={capture};
 document.addEventListener('DOMContentLoaded',()=>{
  const workspace=el('engineWorkspace');if(!workspace||!el('dpPerfBody'))return;
  el('dpPerfRefresh').addEventListener('click',refresh);el('dpPerfHorizon').addEventListener('change',()=>{if(view&&visible())render();});
  new MutationObserver(()=>{if(visible()){if(owner!==firebase.auth().currentUser.uid)void refresh();}else clear();}).observe(workspace,{attributes:true,attributeFilter:['hidden']});
  firebase.auth().onAuthStateChanged(user=>{if(user?.uid!==owner)clear();if(visible())void refresh();});
 });
})();
