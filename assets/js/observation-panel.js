(()=>{'use strict';
 const button=document.createElement('button');
 button.type='button';button.id='dpObservationOpen';button.className='dp-profile-settings';button.hidden=true;
 button.innerHTML='<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11z"/><path d="m9 12 2 2 4-4"/></svg><span>Engine Validation</span>';
 document.getElementById('signOutBtn').before(button);
 const isOwner=()=>!!auth.currentUser&&authorized&&activeUid===ownerUid&&auth.currentUser.uid===ownerUid;
 let instance=null;
 function createPanel(){
 const panel=document.createElement('dialog');panel.id='dpObservationPanel';panel.setAttribute('aria-labelledby','dpObservationTitle');
 panel.innerHTML='<div class="dp-ob-head"><div><h2 id="dpObservationTitle">Engine Validation</h2><p>V5.1 Shelf Lean · Observational only</p></div><button type="button" data-close aria-label="Close engine validation">✕</button></div><div class="dp-ob-status" data-status role="status">Awaiting archive status</div><div class="dp-ob-grid"><div><small>Monitored securities</small><strong data-field="universe">—</strong></div><div><small>Archived sessions</small><strong data-field="sessions">—</strong></div><div><small>Latest session</small><strong data-field="latest">—</strong></div><div><small>Captured securities</small><strong data-field="captured">—</strong></div></div><p data-field="schedule">Configured collection: 9:10 AM Eastern, weekdays. Live scheduler state not queried.</p><details data-exceptions hidden><summary>Unavailable securities <span data-field="exceptionCount"></span></summary><p data-field="exceptions"></p></details><h3>Support &amp; Resistance</h3><table><thead><tr><th>Range</th><th>Verified accuracy</th></tr></thead><tbody>'+['Immediate','Intermediate','Intermediate 2','Major Structural'].map(x=>'<tr><td>'+x+'</td><td>—</td></tr>').join('')+'</tbody></table><h3>Structural Strike Levels</h3><table><thead><tr><th>DTE</th><th>Puts OTM</th><th>Calls OTM</th></tr></thead><tbody>'+[1,4,7,14,30].map(x=>'<tr><td>'+x+'D</td><td>—</td><td>—</td></tr>').join('')+'</tbody></table><p>Accuracy pending independent outcome verification. Structural references are not listed option contracts or calibrated probabilities.</p><div class="dp-ob-foot"><small data-field="checked"></small><button type="button" data-refresh>Refresh</button></div>';
 document.body.append(panel);
 const field=(name,value)=>{panel.querySelector('[data-field="'+name+'"]').textContent=String(value);};
 const status=value=>{panel.querySelector('[data-status]').textContent=value;};
 const exceptionBox=panel.querySelector('[data-exceptions]'),refresh=panel.querySelector('[data-refresh]');
 let generation=0,controller=null;
 function cancel(){generation++;controller?.abort();controller=null;refresh.disabled=false;}
 function clear(){
  for(const name of ['universe','sessions','latest','captured'])field(name,'—');
  field('checked','');field('exceptions','');field('exceptionCount','');exceptionBox.hidden=true;exceptionBox.open=false;
 }
 async function load(){
  if(!isOwner()||!panel.open)return;
  cancel();clear();status('Checking private archive…');refresh.disabled=true;
  const id=generation,uid=auth.currentUser.uid,signal=(controller=new AbortController()).signal;
  const current=()=>id===generation&&panel.open&&isOwner()&&auth.currentUser.uid===uid;
  try{
   const token=await auth.currentUser.getIdToken();
   if(!current())return;
   const r=await fetch('https://dp-observation-status-565288743974.us-central1.run.app/status',{method:'GET',headers:{Authorization:'Bearer '+token},cache:'no-store',credentials:'omit',signal,redirect:'error'});
   if(!r.ok)throw Error('unavailable');
   const x=await r.json();
   if(!current())return;
   if(x.schema!==1||x.engineCommit!=='a1bff77417fc6c7ad23a7ab7c5f2a877cd402891'||x.universe!==127||!Number.isSafeInteger(x.archivedSessions)||x.archivedSessions<0||typeof x.checkedAt!=='string'||!Number.isFinite(Date.parse(x.checkedAt)))throw Error('invalid status');
   const last=x.latest;
   if((x.archivedSessions===0)!==(last===null))throw Error('invalid status');
   if(last!==null){
    const c=last?.counts?.captured;
    if(!Number.isInteger(c)||c<0||c>127||!/^\d{4}-\d{2}-\d{2}$/.test(last.session)||!Array.isArray(last.unavailable)||last.unavailable.length!==127-c||last.unavailable.some(v=>!v||typeof v.ticker!=='string'||typeof v.status!=='string'))throw Error('invalid status');
    field('latest',last.session);field('captured',c+' / 127');
    field('exceptionCount',last.unavailable.length);
    field('exceptions',last.unavailable.map(v=>v.ticker+' ('+v.status+')').join(', '));exceptionBox.hidden=last.unavailable.length===0;
   }
   field('universe',x.universe);field('sessions',x.archivedSessions);field('checked','Checked '+new Date(x.checkedAt).toLocaleString());
   status(last?'Latest archive verified · scoring pending':'No observations archived yet');
  }catch{if(current()){clear();status('Private archive unavailable. Try again.');}}
  finally{if(current()){refresh.disabled=false;controller=null;}}
 }
 panel.querySelector('[data-close]').addEventListener('click',()=>panel.close());
 refresh.addEventListener('click',load);
 panel.addEventListener('close',()=>{cancel();clear();status('Awaiting archive status');});
 return {open(){panel.showModal();void load();},reset(){cancel();clear();if(panel.open)panel.close();}};
 }
 function synchronize(user){
  const allowed=user?.uid===ownerUid;button.hidden=!allowed;
  if(!allowed)instance?.reset();
 }
 button.addEventListener('click',()=>{if(!isOwner())return;const menu=button.closest('details');if(menu)menu.open=false;instance??=createPanel();instance.open();});
 auth.onAuthStateChanged(synchronize,()=>synchronize(null));
})();
