
let authMode='signin';
const authPasswordToggle=document.getElementById('authPasswordToggle');
function setPasswordVisible(visible){authPassword.type=visible?'text':'password';authPasswordToggle.setAttribute('aria-pressed',String(visible));authPasswordToggle.setAttribute('aria-label',visible?'Hide password':'Show password');authPasswordToggle.innerHTML=eye(visible);}
authPasswordToggle.addEventListener('click',()=>setPasswordVisible(authPassword.type==='password'));
function setAuthMode(mode){authMode=mode;const reset=mode==='reset',reg=mode==='register',signin=mode==='signin';document.getElementById('authTitle').textContent=reset?'Reset password':reg?'Create account':'Log in';document.getElementById('authIntro').textContent=reset?'Enter your email to receive a reset link.':reg?'Create your personal account.':'Sign in to your personal account.';authSubmit.textContent=reset?'Send reset link':reg?'Create account':'Sign in';document.getElementById('authPasswordField').hidden=reset;authPassword.required=!reset;authPassword.autocomplete=reg?'new-password':'current-password';setPasswordVisible(false);document.getElementById('authExtra').hidden=!reg;document.getElementById('authOptions').hidden=!signin;document.getElementById('googleLogin').hidden=!signin;document.getElementById('authDivider').hidden=!signin;document.getElementById('authRegisterPrompt').hidden=!signin;authRegister.textContent=signin?'Create account':'Back to login';authMessage.textContent='';}
document.getElementById('googleLogin').hidden=true;
function toast(msg){const el=document.createElement('div');el.textContent=msg;document.getElementById('dpToast').append(el);setTimeout(()=>el.remove(),5000)}
function dpDialogPresentation(msg, input) {
 const m=String(msg); let title='Confirm action', action='Confirm', icon='check', danger=false;
 if(/^Remove \d{4} from the year list/i.test(m)){title='Remove year?';action='Remove';icon='calendar';}
 else if(/^Permanently delete/i.test(m)){title='Delete account?';action='Delete account';icon='trash';danger=true;}
 else if(/^Delete this saved research/i.test(m)){title='Delete report?';action='Delete';icon='trash';danger=true;}
 else if(/^Clear all saved research/i.test(m)){title='Clear research history?';action='Clear history';icon='trash';danger=true;}
 else if(/^Delete this trade/i.test(m)){title='Delete trade?';action='Delete';icon='trash';danger=true;}
 else if(/^Remove this open position/i.test(m)){title='Remove position record?';action='Remove';icon='trash';danger=true;}
 else if(/^Delete this interest/i.test(m)){title='Delete interest payment?';action='Delete';icon='trash';danger=true;}
 else if(/^Replace your watchlist/i.test(m)){title='Replace watchlist?';action='Replace';icon='refresh';}
 else if(/^Enter the year/i.test(m)){title='Add year';action='Add year';icon='calendar';}
 else if(/^New account name/i.test(m)){title='Create account';action='Create';icon='user';}
 else if(/^Rename account/i.test(m)){title='Rename account';action='Save';icon='edit';}
 else if(input){title='Enter details';action='Save';icon='edit';}
 const paths={check:'<path d="m5 12 4 4L19 6"/>',calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18m-12 5h6"/>',trash:'<path d="M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2M19 6v14a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V6M10 10v7M14 10v7"/>',refresh:'<path d="M20 11a8 8 0 1 0-2 6M20 4v7h-7"/>',user:'<circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>',edit:'<path d="m14 5 5 5M4 20l5-1L20 8l-5-5L4 14z"/>'};
 return {title,action,danger,svg:'<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+paths[icon]+'</svg>'};
}
function dialog(msg,initial){return new Promise(resolve=>{const d=document.getElementById('dpDialog'),i=document.getElementById('dpDialogInput'),ok=document.getElementById('dpDialogOK');const p=dpDialogPresentation(msg,initial!==undefined);document.getElementById('dpDialogTitle').textContent=p.title;document.getElementById('dpDialogText').textContent=msg;document.getElementById('dpDialogIcon').innerHTML=p.svg;ok.textContent=p.action;d.dataset.danger=String(p.danger);i.hidden=initial===undefined;i.value=initial||'';d.returnValue='cancel';d.addEventListener('close',()=>resolve(d.returnValue==='ok'?(initial===undefined?true:i.value):null),{once:true});d.showModal();if(initial!==undefined)i.focus();else d.querySelector('.dp-dialog-cancel').focus();});}function dpDialog(msg){return dialog(msg)}function dpPrompt(msg,initial=''){return dialog(msg,initial)}
const eye=(open)=>`<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>${open?'':'<path d="M3 3l18 18"/>'}</svg>`;
const dpSidebarIcons={
 chart:'<path d="M3 3v18h18M7 15l4-5 4 3 6-7"/>',
 calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18M8 14h2m4 0h2m-8 4h2"/>',
 list:'<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>'
};
function dpSidebarIcon(kind){return `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${dpSidebarIcons[kind]}</svg>`;}
function syncEyes(){
 const open=document.documentElement.dataset.watch==='on',btn=document.getElementById('watchBtn'),pnl=document.getElementById('pnlEye'),pnlOpen=document.getElementById('pnlAnalytics').open;
 for(const [el,state,kind] of [[btn,open,'list'],[pnl,pnlOpen,'chart']]){
   const value=state?'eye':kind;
   if(el.dataset.eyeState!==value||!el.firstElementChild){el.innerHTML=state?eye(true):dpSidebarIcon(kind);el.dataset.eyeState=value;}
 }
 btn.setAttribute('aria-expanded',String(open));btn.setAttribute('aria-label',open?'Collapse watchlist':'Expand watchlist');btn.title=btn.getAttribute('aria-label');
 const sidebar=document.getElementById('v908MarketWatch'),toggle=document.getElementById('dpResearchWatchToggle');if(sidebar&&toggle){const marketExpanded=open&&sidebar.contains(document.getElementById('watchPanel'));sidebar.inert=!marketExpanded;sidebar.setAttribute('aria-hidden',String(!marketExpanded));toggle.setAttribute('aria-expanded',String(open));toggle.setAttribute('aria-label',open?'Hide watchlist':'Show watchlist');toggle.title=toggle.getAttribute('aria-label');}
}
function syncPanelChevron(button,body){button.setAttribute('aria-expanded',String(!body.hidden));const name=button.closest('.dp-panel-title')?.querySelector('h2')?.textContent.trim()||'section';button.setAttribute('aria-label',(body.hidden?'Expand ':'Collapse ')+name);}
const panels=[...document.querySelectorAll('#addTradePanel,#tradesPanel,#positionEntry,#positionRecords,.expense-entry,.expense-history')];panels.forEach((p,i)=>{const h=p.querySelector('h2');if(!h)return;const body=document.createElement('div');body.className='dp-panel-body';body.hidden=true;const header=document.createElement('div');header.className='dp-panel-title';const oldHead=h.closest('.dp-trades-head');if(oldHead){oldHead.before(header);header.append(h);const actions=oldHead.querySelector('.dp-trades-actions');if(actions)header.append(actions);oldHead.remove();}else{h.before(header);header.append(h);}const b=document.createElement('button');b.type='button';b.className='icon-btn dp-section-toggle';b.innerHTML='<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';body.id='dp-panel-body-'+i;b.setAttribute('aria-controls',body.id);syncPanelChevron(b,body);header.append(b);while(header.nextSibling)body.append(header.nextSibling);p.append(body);b.onclick=()=>{body.hidden=!body.hidden;syncPanelChevron(b,body);if(!body.hidden)paintVisibleJournalLists();if(authorized)savePref('journalPanel'+i,!body.hidden)};header.addEventListener('click',e=>{if(e.target.closest('button,a,input,select,textarea,summary,[role=button],.dp-trades-actions'))return;b.click();});header.classList.add('v903-click-header');b.setAttribute('aria-label','Expand '+h.textContent.trim());});
function resetDashboardPanels(){applyWatchPosition();watchPreferenceInitialized=false;document.documentElement.dataset.watch='off';document.querySelectorAll('.container details[open]').forEach(d=>d.open=false);panels.forEach(p=>{const b=p.querySelector('.dp-panel-body');if(b){b.hidden=true;syncPanelChevron(p.querySelector('.dp-section-toggle'),b)}});document.querySelectorAll('#watchEdit,#watchKeyPanel').forEach(p=>p.classList.remove('open'));syncEyes();}
function applyPrefs(){
 applyMode(prefs.mode);
 applyWatchPosition();
 // Initialize before dashboard reveal and the existing quote-stream sync.
 // Never reopen a panel on routine database snapshots.
 if(authorized&&!watchPreferenceInitialized){
   const open=typeof prefs.watchOpen==='boolean'?prefs.watchOpen:true;
   document.documentElement.dataset.watch=open?'on':'off';
   document.getElementById('pnlAnalytics').open=typeof prefs.pnlOpen==='boolean'?prefs.pnlOpen:true;
   document.getElementById('dpTradingCalendar').open=prefs.calendarOpen===true;
   panels.forEach((p,i)=>{const body=p.querySelector('.dp-panel-body');if(body){body.hidden=prefs['journalPanel'+i]!==true;syncPanelChevron(p.querySelector('.dp-section-toggle'),body)}});
   document.querySelector('.hero-details').open=prefs.statsOpen===true;
   window.dpSelectJournalTab?.(prefs.journalTab);
   window.dpRestoreWorkspace?.();
   watchPreferenceInitialized=true;
 }
 syncEyes();
}
document.querySelector('.hero-details>summary').addEventListener('click',e=>{e.preventDefault();const d=e.currentTarget.parentElement;d.open=!d.open;if(authorized)savePref('statsOpen',d.open)});
document.getElementById('pnlAnalytics').addEventListener('toggle',syncEyes);
document.getElementById('pnlAnalytics').querySelector('summary').addEventListener('click',e=>{e.preventDefault();const p=document.getElementById('pnlAnalytics');p.open=!p.open;if(authorized)savePref('pnlOpen',p.open);syncEyes();if(p.open)requestAnimationFrame(updateCharts)});syncEyes();
// Search by company or ticker; the entire result is an add button.
const watchCompanies={AAPL:'Apple Inc.',AMZN:'Amazon.com Inc.',GOOG:'Alphabet Inc. Class C',GOOGL:'Alphabet Inc. Class A',META:'Meta Platforms Inc.',MSTR:'Strategy Inc. (MicroStrategy)',MSFT:'Microsoft Corporation',NFLX:'Netflix Inc.',NVDA:'NVIDIA Corporation',TSLA:'Tesla Inc.'};
const aliases={google:['GOOG','GOOGL'],alphabet:['GOOG','GOOGL'],facebook:['META'],meta:['META'],microstrategy:['MSTR'],strategy:['MSTR'],apple:['AAPL'],amazon:['AMZN'],nvidia:['NVDA'],tesla:['TSLA'],microsoft:['MSFT'],netflix:['NFLX']};
let searchSeq=0,symbolSearchTimer,symbolSearchController=null;
const search=document.getElementById('symbolSearch'),results=document.getElementById('symbolResults');
function v103SearchScope(){return String(activeUid||'')+'|'+dpCredentialGeneration;}
const v103SearchCache=new Map();let v103SearchOwner='';
 window.dpObservationCompanyName=ticker=>{const known=watchCompanies[ticker];if(known)return known;if(v103SearchOwner===v103SearchScope())for(const entry of v103SearchCache.values())for(const row of entry.rows||[])if(row.ticker===ticker&&row.company)return row.company;return '';};
function v103CachedSearch(q){const owner=v103SearchScope();if(owner!==v103SearchOwner){v103SearchCache.clear();v103SearchOwner=owner;}const key=q.trim().toLowerCase(),exact=v103SearchCache.get(key),known=new Map();for(const [ticker,company] of Object.entries(watchCompanies))if(ticker.toLowerCase().startsWith(key)||company.toLowerCase().includes(key)||(aliases[key]||[]).includes(ticker))known.set(ticker,{ticker,company});for(const row of v103SearchCache.values())if(Date.now()-row.at<300000)for(const r of row.rows)if(r.ticker.toLowerCase().startsWith(key)||r.company.toLowerCase().includes(key))known.set(r.ticker,r);if(exact&&Date.now()-exact.at<300000)return{rows:exact.rows,exact:true};return{rows:v103RankSearch([...known.values()],q),exact:false};}
function v103RankSearch(rows,q){const key=q.toLowerCase(),rank=r=>r.ticker.toLowerCase()===key?0:r.company.toLowerCase().startsWith(key)?1:r.ticker.toLowerCase().startsWith(key)?2:3;return [...new Map(rows.filter(r=>r&&typeof r.ticker==='string'&&typeof r.company==='string'&&/^[A-Z][A-Z0-9.\-]{0,15}$/.test(r.ticker)).map(r=>[r.ticker,r])).values()].sort((a,b)=>rank(a)-rank(b)).slice(0,12);}
async function v103RemoteSearch(q,signal){const owner=v103SearchScope(),r=await dpMarket('finn-search',{target:q},signal);if(owner!==v103SearchScope()||signal?.aborted)throw Error('Search changed.');const rows=v103RankSearch(r.candidates||[],q);if(v103SearchOwner!==owner){v103SearchCache.clear();v103SearchOwner=owner;}v103SearchCache.set(q.trim().toLowerCase(),{at:Date.now(),rows});while(v103SearchCache.size>80)v103SearchCache.delete(v103SearchCache.keys().next().value);return rows;}
function watchSearchMessage(text){const el=document.createElement('div');el.className='watch-search-status';el.textContent=text;return el;}
function renderSymbolResults(rows,q,error=''){
  const query=q.toUpperCase(), unique=new Map();
  for(const row of rows){
    const sym=String(row.symbol||'').trim().toUpperCase();
    if(!/^[A-Z0-9.\-]{1,16}$/.test(sym))continue;
    if(!unique.has(sym))unique.set(sym,{symbol:sym,description:String(row.description||watchCompanies[sym]||'')});
  }
  const rank=row=>row.symbol===query?0:row.description.toUpperCase().startsWith(query)?1:row.symbol.startsWith(query)?2:3;
  const sorted=[...unique.values()].sort((a,b)=>rank(a)-rank(b)).slice(0,12);
  const fragment=document.createDocumentFragment();
  for(const row of sorted){
    const sym=row.symbol,button=document.createElement('button');
    button.type='button';button.className='secondary watch-result';
    const label=document.createElement('span');label.className='watch-result-label';
    const ticker=document.createElement('strong');ticker.textContent=sym;
    const name=document.createElement('small');name.textContent=row.description;name.title=row.description;
    label.append(ticker,name);
    const mark=document.createElement('span');mark.className='watch-result-add';mark.setAttribute('aria-hidden','true');
    function sync(){const added=getWatchSymbols().includes(sym);button.disabled=added;mark.innerHTML=added?'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12 4 4L19 6"/></svg>':'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';button.setAttribute('aria-label',added?sym+' already in watchlist':'Add '+sym+' to watchlist');}
    sync();button.append(dpLogo(sym),label,mark);
    button.onclick=()=>{if(addWatchSymbol(sym)){sync();const rowEl=document.getElementById('watchList');requestAnimationFrame(()=>{const added=[...rowEl.children].find(el=>el.dataset.symbol===sym);if(added)rowEl.scrollTop=added.offsetTop-rowEl.firstElementChild.offsetTop;});}};
    fragment.append(button);
  }
  if(!sorted.length){const msg=watchSearchMessage(error?'Search unavailable':'No matching symbols');msg.title=error||'';fragment.append(msg);}else if(error){const msg=watchSearchMessage('Local / partial results');msg.title=error;fragment.append(msg);}
  results.replaceChildren(fragment);
}
search.oninput=()=>{clearTimeout(symbolSearchTimer);symbolSearchController?.abort();const seq=++searchSeq,q=search.value.trim();if(!q){results.replaceChildren();return;}const local=v103CachedSearch(q),map=r=>({symbol:r.ticker,description:r.company});if(local.rows.length)renderSymbolResults(local.rows.map(map),q);else results.replaceChildren(watchSearchMessage('Searching…'));if(local.exact)return;
 symbolSearchTimer=setTimeout(async()=>{if(seq!==searchSeq)return;let rows=local.rows,error='';if(dpHasFinn()){const ctl=symbolSearchController=new AbortController();try{rows=await v103RemoteSearch(q,ctl.signal);}catch(e){if(ctl.signal.aborted)return;error=e.message;}finally{if(symbolSearchController===ctl)symbolSearchController=null;}}else error='Configure Finnhub for verified results.';if(seq===searchSeq)renderSymbolResults(rows.map(map),q,error);},150);};
search.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();results.querySelector('button:not(:disabled)')?.click();}});
