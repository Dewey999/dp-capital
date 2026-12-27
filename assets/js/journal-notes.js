// Loaded only on first opening Notes. No provider or analytical dependencies.
(() => {
  'use strict';
  const mount=document.getElementById('dpNotesMount');
  const pageSize=20;
  const monthFmt=new Intl.DateTimeFormat('en-US',{month:'long'});
  const created=n=>Number.isFinite(n.createdAt)?n.createdAt:n.updatedAt;
  const dateFmt=new Intl.DateTimeFormat('en-US',{weekday:'short',month:'short',day:'numeric',year:'numeric'});
  const timeFmt=new Intl.DateTimeFormat('en-US',{hour:'numeric',minute:'2-digit'});
  let scope='',limit=pageSize,year='',month='',fingerprint='',expanded=new Set(),editor=null,timer=null,busy=false,addingYear=false;
  const addYearValue='add-year',removeYearValue='remove-year';
  const node=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e};
  const btn=(text,fn,cls='secondary')=>{const e=node('button',cls,text);e.type='button';e.onclick=fn;return e};
  const svg=(path)=>'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+path+'"/></svg>';
  const allowed=()=>authorized&&activeUid&&auth.currentUser?.uid===activeUid;
  const visible=()=>allowed()&&!mount.closest('[hidden]')&&document.documentElement.dataset.privacy!=='on';
  const identity=()=>JSON.stringify([activeUid,currentAccount]);
  const rows=()=>Object.entries(dpNotesByAccount[currentAccount]||{}).filter(([id,n])=>n&&typeof n.title==='string'&&typeof n.body==='string'&&Number.isFinite(n.updatedAt)).map(([id,n])=>({...n,id}));
  const toolbar=node('div','dp-notes-toolbar'), heading=node('h2','','Notes');
  const compose=btn('',()=>openEditor(null),'icon-btn');compose.innerHTML=svg('M12 5v14M5 12h14');compose.title='New Note';compose.setAttribute('aria-label','New Note');
  const months=node('select','dp-notes-month'),years=node('select','dp-notes-year');months.setAttribute('aria-label','Notes month');years.setAttribute('aria-label','Notes year');
  months.append(new Option('All months','all'));for(let m=1;m<=12;m++)months.append(new Option(monthFmt.format(new Date(2020,m-1,1)),String(m)));
  const list=node('div','dp-notes-list');list.tabIndex=0;list.setAttribute('aria-label','Notes list');
  toolbar.append(heading,months,years,compose);mount.removeAttribute('aria-live');mount.replaceChildren(toolbar,list);
  const changeFilter=()=>{year=years.value;month=months.value;limit=pageSize;expanded.clear();list.scrollTop=0;fingerprint='';refresh()};
  months.onchange=changeFilter;
  years.onchange=()=>{
    const action=years.value;
    if(action===addYearValue||action===removeYearValue){years.value=year;action===addYearValue?addNoteYear():removeNoteYear()}
    else changeFilter();
  };
  async function addNoteYear(){
    if(!visible()||addingYear)return;
    const uid=activeUid,ref=dataRef,origin=identity();
    const stillHere=()=>allowed()&&activeUid===uid&&dataRef===ref&&identity()===origin;
    addingYear=true;years.disabled=true;
    try{
      const input=await dpPrompt('Enter the year to add (2000–2100):');
      if(input==null||!stillHere())return;
      const value=String(input).trim();
      if(!/^\d{4}$/.test(value)||Number(value)<2000||Number(value)>2100){toast('Please enter a valid year (2000–2100).');return}
      // Reuse the existing synchronized journal year registry; the note filter
      // remains independent of the selected P&L year.
      const result=await mutateYears(set=>set.add(value));
      if(!stillHere())return;
      if(!result?.committed){toast('Unable to save year. Please try again.');return}
      manualYears.add(value);year=value;limit=pageSize;expanded.clear();list.scrollTop=0;fingerprint='';refresh();
    }finally{addingYear=false;years.disabled=false}
  }
  // The registry is shared across journal accounts. Never delete records;
  // protect any period used by notes, trades, expenses or positions.
  function yearHasRecords(value){
    const matches=v=>typeof v==='string'&&v.slice(0,4)===value;
    const hasTimestamp=v=>Number.isFinite(v)&&String(new Date(v).getFullYear())===value;
    return Object.values(dpNotesByAccount).some(notes=>Object.values(notes||{}).some(n=>n&&(hasTimestamp(n.updatedAt)||hasTimestamp(n.createdAt))))||
      Object.values(accounts).some(a=>(a.trades||[]).some(t=>matches(t.date)||matches(t.openDate)||matches(t.expiration))||
        (a.interest||[]).some(i=>matches(i.month))||(a.openJournal||[]).some(p=>matches(p.openDate)||matches(p.expiration)));
  }
  async function removeNoteYear(){
    if(!visible()||addingYear)return;
    const value=year,uid=activeUid,ref=dataRef,origin=identity(),current=String(new Date().getFullYear());
    const stillHere=()=>allowed()&&activeUid===uid&&dataRef===ref&&identity()===origin;
    const removable=()=>value!==current&&manualYears.has(value)&&!yearHasRecords(value);
    if(!removable()){toast('Only empty, manually added years other than the current year can be removed.');return}
    addingYear=true;years.disabled=true;
    try{
      if(!await dpDialog('Remove '+value+' from the year list? No notes or trading records will be deleted.')||!stillHere())return;
      if(!removable()){toast('This year is no longer empty or available to remove.');return}
      const result=await mutateYears(set=>set.delete(value));
      if(!stillHere())return;
      if(!result?.committed){toast('Unable to remove year. Please try again.');return}
      manualYears.delete(value);year=current;limit=pageSize;expanded.clear();list.scrollTop=0;fingerprint='';refresh();
    }finally{addingYear=false;years.disabled=false}
  }
  const reset=()=>{clearTimeout(timer);timer=null;editor=null;scope='';fingerprint='';list.replaceChildren();expanded.clear();if(dialog.open)dialog.close();title.value=body.value=category.value=ticker.value='';status.textContent=''};
  function refresh(){
    if(!allowed()){reset();return}
    if(!visible())return;
    if(scope!==identity()){reset();scope=identity();const now=new Date();year=String(now.getFullYear());month=String(now.getMonth()+1);limit=pageSize}
    const all=rows(),current=String(new Date().getFullYear()),ys=[...new Set([current,...manualYears,...all.map(n=>String(new Date(created(n)).getFullYear()))])].filter(y=>/^\d{4}$/.test(y)).sort((a,b)=>Number(b)-Number(a));
    if(!ys.includes(year)){year=current;limit=pageSize;expanded.clear();list.scrollTop=0}
    if([...years.options].map(o=>o.value).join(',')!==[...ys,addYearValue,removeYearValue].join(','))years.replaceChildren(...ys.map(y=>new Option(y,y)),new Option('Add year…',addYearValue),new Option('Remove year…',removeYearValue));
    years.value=year;months.value=month;
    const selected=all.filter(n=>{const d=new Date(created(n));return String(d.getFullYear())===year&&(month==='all'||String(d.getMonth()+1)===month)}).sort((a,b)=>Number(!!b.pinned)-Number(!!a.pinned)||created(b)-created(a)||a.id.localeCompare(b.id));
    const shown=selected.slice(0,limit), key=JSON.stringify([scope,year,month,limit,shown,selected.length,[...expanded]]);
    if(key===fingerprint)return;fingerprint=key;
    const scroll=list.scrollTop;
    list.replaceChildren(...shown.map(card));
    if(!shown.length)list.append(node('div','empty','No notes for this period.'));
    if(selected.length>limit)list.append(btn('Load more',()=>{limit+=pageSize;refresh()}));
    list.scrollTop=scroll;
  }
  list.addEventListener('scroll',()=>{if(list.scrollTop+list.clientHeight>=list.scrollHeight-70&&list.lastElementChild?.tagName==='BUTTON'){limit+=pageSize;refresh()}},{passive:true});
  function timestamp(stamp){
    const date=node('time','dp-note-date');
    date.dateTime=new Date(stamp).toISOString();
    date.append(node('span','',dateFmt.format(stamp)),node('span','dp-note-time',timeFmt.format(stamp)));
    return date;
  }
  function card(n){
    const c=node('article','dp-note'),top=node('div','dp-note-top'),h=node('strong','',n.title);
    const pin=btn('',()=>modify(n,'pin'),'icon-btn dp-note-pin');pin.innerHTML=svg('M12 17v5M5 17h14l-3-4V6l2-3H6l2 3v7z');pin.setAttribute('aria-pressed',String(!!n.pinned));pin.title=pin.ariaLabel=n.pinned?'Unpin note':'Pin note';top.append(timestamp(created(n)));c.append(top);if(n.title)c.append(h);
    if(n.category||n.ticker)c.append(node('div','dp-note-meta',[n.category,n.ticker].filter(Boolean).join(' · ')));
    const content=node('div','dp-note-body'+(expanded.has(n.id)?'':' clipped'),n.body);c.append(content);
    if(n.body.length>100||n.body.split('\n').length>3)c.append(btn(expanded.has(n.id)?'Show less':'Read more',()=>{expanded.has(n.id)?expanded.delete(n.id):expanded.add(n.id);refresh()},'secondary dp-note-expand'));
    const tools=node('div','dp-note-tools'),edit=btn('Edit',()=>openEditor(n)),del=btn('',()=>modify(n,'delete'),'icon-btn');del.innerHTML=svg('M4 7h16M9 7V4h6v3M7 7l1 14h8l1-14M10 11v6M14 11v6');del.title=del.ariaLabel='Delete note';tools.append(pin,edit,del);top.append(tools);return c;
  }
  // Use the existing account transaction boundary so account rename/delete and
  // simultaneous trades are atomic. Revision checks prevent stale note edits.
  async function write(ctx,kind,fields){
    if(!allowed()||ctx.uid!==activeUid||ctx.ref!==dataRef)throw Error('Session changed');
    const rev=crypto.randomUUID();
    const result=await ctx.ref.child('accounts').transaction(cur=>{
      if(!allowed()||activeUid!==ctx.uid||dataRef!==ctx.ref)return;
      const accs=cur||{};
      if(!Object.prototype.hasOwnProperty.call(accs,ctx.account)){
        if(kind!=='save'||ctx.previous||ctx.account!=='Main'||Object.keys(accs).length)return;
        accs.Main={created:Date.now()};
      }
      const a=accs[ctx.account],notes=a.notes||{},old=notes[ctx.id];
      if(ctx.previous ? !old||old.revision!==ctx.previous : old)return;
      if(kind==='delete')delete notes[ctx.id];
      else if(kind==='pin')notes[ctx.id]={...old,pinned:!old.pinned,revision:rev};
      else {
        const stamp=firebase.database.ServerValue.TIMESTAMP;
        notes[ctx.id]={...fields,pinned:!!old?.pinned,createdAt:old?.createdAt??old?.updatedAt??stamp,updatedAt:stamp,revision:rev};
      }
      a.notes=notes;return accs;
    },undefined,false);
    if(!result.committed)throw Error('Note changed on another device or account was removed. Reopen to try again.');
    return rev;
  }
  const context=n=>({uid:activeUid,ref:dataRef,account:currentAccount,id:n?.id||crypto.randomUUID(),previous:n?.revision||null});
  async function modify(n,kind){
    if(!visible()||busy)return;const ctx=context(n);
    if(kind==='delete'&&!await dpDialog('Permanently delete this note?'))return;
    if(!visible()||ctx.account!==currentAccount||ctx.uid!==activeUid)return;
    busy=true;try{await write(ctx,kind)}catch(e){toast(e.message||'Unable to save note')}finally{busy=false}
  }
  const dialog=node('dialog');dialog.id='dpNoteEditor';dialog.setAttribute('aria-label','Edit note');
  const title=node('input'),category=node('input'),ticker=node('input'),body=node('textarea');
  for(const [e,label,max] of [[title,'Title',160],[category,'Category',80],[ticker,'Ticker tags',100],[body,'Note',30000]]){e.placeholder=label;e.setAttribute('aria-label',label);e.maxLength=max;e.autocomplete='off'}
  body.placeholder='What’s on your mind?';
  const headingDate=node('div'),details=node('details');
  details.append(node('summary','','Note details'),title,category,ticker);
  const actions=node('div','dp-note-editor-actions'),status=node('span','');status.id='dpNoteEditorStatus';status.setAttribute('role','status');
  const discard=btn('Discard unsaved',()=>{if(editor?.flight)return;clearTimeout(timer);editor=null;dialog.close()});
  const done=btn('Done',()=>finish(),'btn-primary');actions.append(status,discard,done);dialog.append(headingDate,body,details,actions);document.body.append(dialog);
  function fields(){return {title:title.value.trim(),category:category.value.trim(),ticker:ticker.value.trim().toUpperCase(),body:body.value}}
  function openEditor(n){
    if(!visible()||editor||busy)return;
    editor={...context(n),isNew:!n,saved:n?JSON.stringify({title:n.title,category:n.category||'',ticker:n.ticker||'',body:n.body}):'',flight:null,failed:false};
    title.value=n?.title||'';category.value=n?.category||'';ticker.value=n?.ticker||'';body.value=n?.body||'';status.textContent=n?'Saved':'';
    headingDate.replaceChildren(timestamp(n?created(n):Date.now()));
    details.open=false;details.hidden=!(n?.title||n?.category||n?.ticker);
    dialog.showModal();body.focus();
  }
  async function save(){
    const ed=editor;if(!ed||!allowed())return false;
    if(ed.flight){await ed.flight;return editor===ed?save():false}
    const f=fields(),key=JSON.stringify(f);if(key===ed.saved)return true;
    if(!f.body.trim()){status.textContent='Write a note to save it.';return false}
    status.textContent='Saving…';
    ed.flight=write(ed,'save',f).then(rev=>{ed.previous=rev;ed.saved=key;ed.failed=false;if(editor===ed)status.textContent='Saved';return true}).catch(e=>{ed.failed=true;if(editor===ed)status.textContent=e.message||'Not saved. Retry.';return false}).finally(()=>ed.flight=null);
    return ed.flight;
  }
  for(const field of [title,category,ticker,body])field.addEventListener('input',()=>{clearTimeout(timer);status.textContent='Unsaved changes';timer=setTimeout(()=>save(),650)});
  async function finish(){
    const ed=editor;if(!ed)return;clearTimeout(timer);
    if(!ed.previous&&!ed.flight&&!body.value.trim()){editor=null;dialog.close();return}
    done.disabled=true;try{if(await save()&&editor===ed){editor=null;dialog.close();if(ed.isNew){const now=new Date();year=String(now.getFullYear());month=String(now.getMonth()+1);limit=pageSize}fingerprint='';refresh()}}finally{done.disabled=false}
  }
  dialog.addEventListener('close',()=>{if(!dialog.open){title.value=body.value=category.value=ticker.value='';status.textContent=''}});
  dialog.addEventListener('cancel',e=>{e.preventDefault();finish()});
  document.addEventListener('click',e=>{if(e.target.closest('#proNav [data-pro]'))refresh()});
  window.dpNotesRefresh=refresh;window.dpNotesReset=reset;
  refresh();
})();
