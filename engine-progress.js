/* Owner workspace. The service independently authorizes every private operation. */
window.engineProgress = (() => {
  let serviceUid=null, policyEpoch=0, protocol=0;
  const cacheKey='dp-approved-structural-policy-v1';
  const base='https://us-central1-tracker-807d7.cloudfunctions.net/engineProgress';
  const byId=id=>document.getElementById(id);
  let generation=0, report=null, cursor=null, policy=null, owner=null;
  let indexed=null, liveCounts=null, stampText='', legacyPolicy=null;
  const emptyCounts=()=>({total:0,historical:0,automatic:0,evaluated:0,awaiting:0,excluded:0});
  function countObservation(counts,run,score){
    counts.total++;
    counts[run.origin==='historical'?'historical':'automatic']++;
    counts[score?.excluded?'excluded':score?'evaluated':'awaiting']++;
  }
  function element(tag,value){
    const node=document.createElement(tag);
    if(value!=null)node.textContent=String(value);
    return node;
  }
  async function request(path,body){
    const user=firebase.auth().currentUser;
    if(!user)throw Error('Sign in to continue.');
    const token=await user.getIdToken();
    if(firebase.auth().currentUser?.uid!==user.uid)throw Error('Account changed.');
    const response=await fetch(base+path,{method:body?'POST':'GET',cache:'no-store',
      headers:{Authorization:'Bearer '+token,...(body?{'Content-Type':'application/json'}:{})},
      body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(20000)});
    if(response.status===409)throw Error('The evaluation changed. Refresh and review the latest results.');
    if(!response.ok)throw Error('Engine Progress service unavailable. Try Refresh after backend setup.');
    return response.json();
  }
  const current=g=>g===generation&&firebase.auth().currentUser?.uid===owner;
  const status=text=>{byId('epStatus').textContent=text;};
  function reset(){
    generation++;owner=null;report=null;cursor=null;policy=null;indexed=null;liveCounts=null;stampText='';legacyPolicy=null;
    byId('epHistory').open=false;byId('epRollback').disabled=true;byId('epRollbackConfirm').hidden=true;
    for(const id of ['epCriteria','epVersions','epCards','epRows','epCompare','epDetail','epStatus','epStamp'])byId(id).replaceChildren();
    byId('epFilter').value='';byId('epMore').hidden=true;
    byId('epReview').disabled=true;byId('epConfirm').hidden=true;
  }
  function comparison(){
    const host=byId('epCompare');host.replaceChildren();
    const h=report?.comparison;
    const table=element('table'),head=element('tr');
    ['Reserved market trial','Active','Candidate'].forEach(v=>head.append(element('th',v)));
    table.createTHead().append(head);
    const metrics=[['Bounces per opportunity','bounce'],['Encounter coverage','coverage'],['Failed levels','failures'],
      ['False breaks','falseBreak'],['Adverse close (ATR)','severity'],['Paired utility','utility']];
    for(const [label,key] of metrics){
      const tr=element('tr');tr.append(element('th',label));
      for(const model of ['baseline','candidate']){
        const n=h?.[model]?.[key];tr.append(element('td',Number.isFinite(n)?
          (['utility','severity'].includes(key)?n.toFixed(3):(100*n).toFixed(1)+'%'):'—'));
      }
      table.append(tr);
    }
    host.append(table);
    const ready=report?.status==='Ready for Approval'&&!!report?.evidenceHash&&policy?.revision===report.baseline;
    byId('epReview').disabled=!ready;
    const state=report?.status||'Keep Collecting';
    status(state+' · '+(report?.reason||'Waiting for the next scheduled market evaluation.'));
    const criteria=byId('epCriteria');criteria.replaceChildren();
    const currentParams=policy?.policy?.params,nextParams=report?.candidate?.params;
    if(currentParams&&nextParams){
      const labels={cluster:'ATR clustering width',retestPreference:'Confirmed retest distance (ATR)',recency:'Recency decay (sessions)',
        reactionWeight:'Reaction weight',volumeWeight:'Volume weight',breakMargin:'Break margin (ATR)',retestWidth:'Retest width (ATR)',
        reactionATR:'Retest reaction (ATR)',volumeRatio:'Volume confirmation ratio',weeklyBonus:'Weekly pivot bonus',rankReach:'Immediate ranking distance (ATR)'};
      for(const [k,v] of Object.entries(nextParams))if(v!==currentParams[k])criteria.append(element('p',(labels[k]||k)+' '+currentParams[k]+' → '+v));
    }
    for(const check of Object.values(report?.checks||{})){
      const line=element('div',(check.pass?'✓ ':'○ ')+check.label);
      criteria.append(line);
    }
    if(Number.isFinite(report?.lowerBound))criteria.append(element('small','Paired utility lower bound '+report.lowerBound.toFixed(3)+' · one-sided α '+Number(report.alpha).toPrecision(2)));
  }
  async function more(g){
    byId('epMore').disabled=true;
    try{
      const data=await request('/observations'+(cursor?'?cursor='+encodeURIComponent(cursor):''));
      if(!current(g))return;
      if(!liveCounts)liveCounts=emptyCounts();
      for(const {run,score} of data.rows){
        if(!run)continue;
        const detail=element('details'),summary=element('summary');
        detail.dataset.ticker=run.ticker;
        summary.textContent=[run.ticker,run.origin==='historical'?'Historical import':'Automatic',new Date(run.reportAt||run.receivedAt).toLocaleString(),score?.excluded|| (score?'Evaluated':'Awaiting evaluation')].join(' · ');
        detail.append(summary);
        const table=element('table'),head=element('tr');
        ['Source','Side','Tier','Zone','Outcome'].forEach(v=>head.append(element('th',v)));table.append(head);
        for(const [field,model] of [['ranked','baseline'],['alternative','challenger'],['research',run.ranked?.length?'research':'researchOnly'],['nearby','nearby']]){
          for(const z of run[field]||[]){
            const outcome=score?.levels?.find(v=>v.model===model&&v.side===z.side&&v.tier===z.tier&&v.center===(z.low+z.high)/2);
            const row=element('tr');[model==='challenger'?'Legacy retest reference':model==='baseline'?'Captured engine':model,z.side,z.tier,z.low===z.high?z.low:z.low+' – '+z.high,
              outcome?[outcome.result,outcome.event].filter(Boolean).join(' · '):'—'].forEach(v=>row.append(element('td',v)));table.append(row);
          }
        }
        detail.append(table);byId('epRows').append(detail);countObservation(liveCounts,run,score);
      }
      cursor=data.cursor;byId('epMore').hidden=!cursor;filter();renderCards();
      byId('epDetail').textContent='';
      if(!byId('epRows').children.length)byId('epDetail').textContent='No contributions yet.';
    }catch(e){if(current(g)){byId('epDetail').textContent=e.message;byId('epMore').hidden=false;}}
    finally{if(current(g))byId('epMore').disabled=false;}
  }
  function filter(){
    const q=byId('epFilter').value.trim().toUpperCase();
    for(const row of byId('epRows').children)row.hidden=!row.dataset.ticker.includes(q);
  }
  function renderCards(){
    const r=liveCounts||indexed,cards=byId('epCards');cards.replaceChildren();
    const observationLabel=liveCounts?(cursor?'Loaded observations':'Collected observations'):'Indexed observations';
    const ready=report?.status==='Ready for Approval'&&!!report?.evidenceHash&&policy?.revision===report.baseline;
    const failed=report?.status==='Validation Failed';
    const candidate=report?.candidate?.id;
    const amount=k=>r?(r[k]||0):null;
    const stage=(number,title,state,tone,description,metrics)=>{
      const panel=element('div');panel.className='epStage';panel.dataset.tone=tone;
      const top=element('div');top.className='epStageHeader';
      const badge=element('span',number);badge.className='epStageNumber';
      const heading=element('h3',title);top.append(badge,heading);
      const label=element('span',state);label.className='epStageState';
      const list=element('dl');list.className='epStageMetrics';
      for(const [name,value] of metrics){
        const row=element('div');row.append(element('dt',name),element('dd',value??'—'));list.append(row);
      }
      const note=element('p',description);note.className='epStageNote';
      panel.append(top,label,list,note);cards.append(panel);
    };
    stage(1,'Collect',r?'Ongoing':'Waiting for data',r?'active':'idle',
      'Research observations accumulate as you use Advanced Research or import saved reports.',
      [[observationLabel,r?.total],['Historical imports',amount('historical')],['Auto-collected',amount('automatic')]]);
    stage(2,'Evaluate',!r?'Waiting for data':r.awaiting>0?'Awaiting evaluation':r.evaluated>0?'Evaluated records':r.excluded>0?'Excluded records':'No observations yet',
      r?.awaiting>0?'waiting':r?.evaluated>0?'complete':'idle',
      'The scheduled evaluator checks research against subsequent market prices. Excluded records are not usable for reliable scoring.',
      [['Awaiting',amount('awaiting')],['Evaluated',amount('evaluated')],['Excluded',amount('excluded')]]);
    stage(3,'Candidate',failed?'Validation failed':ready?'Validation passed':candidate?'Under validation':report?'Searching for improvement':'Waiting for evaluation',
      failed?'failed':ready?'complete':candidate||report?'active':'idle',
      'An independent market study tests better calculation parameters. Research scoring is not a prerequisite for this study.',
      [['Candidate engine',candidate],['Market encounters',report?.encounters],['Stocks',report?.stocks],['Validation sessions',report?.days]]);
    stage(4,'Approve & Publish',ready?'Ready for approval':'Publish locked',ready?'complete':'idle',
      'Only you can publish a validated candidate. The approved version becomes the next baseline.',
      [['Active engine',policy?.policy?.id||legacyPolicy],['Published upgrades',policy?.publications],['Decision',ready?'Ready for Approval':report?.status==='Ready for Approval'?'Awaiting verification':report?.status||'Keep Collecting']]);
    const notes=[stampText];
    if(liveCounts){
      if(cursor)notes.push('Observation cards count loaded records only; load more for complete totals.');
      if(Number.isFinite(indexed?.total))notes.push('Last evaluator index: '+indexed.total+' observations'+(!cursor&&indexed.total!==liveCounts.total?' (stored records and the index differ)':''));
    }else if(indexed)notes.push('Observation counts are from the last evaluator index.');
    byId('epStamp').textContent=notes.filter(Boolean).join(' · ');
  }
  async function open(uid){
    reset();owner=uid;const g=generation;status('Loading evaluation…');
    try{
      const data=await request('/summary');if(!current(g))return;
      report=data.state?data.report:null;policy=data.state;indexed=data.research;legacyPolicy=data.policy||null;
      const stamp=report?.evaluatedAt?'Evaluated '+new Date(report.evaluatedAt).toLocaleString():'';
      stampText=[stamp,indexed?.backlogScanComplete===false?'Research queue scan in progress':null,policy?.lastApproved?'Last approval '+(policy.lastApprovedPolicy?policy.lastApprovedPolicy+' · ':'')+new Date(policy.lastApproved).toLocaleString():null].filter(Boolean).join(' · ');
      renderCards();
      comparison();await more(g);
    }catch(e){if(current(g))status(e.message.includes('Refresh')?e.message:'Evaluation service unavailable. Refresh after backend setup.');}
  }
  document.addEventListener('DOMContentLoaded',()=>{
    byId('epRefresh').onclick=()=>owner&&open(owner);
    byId('epMore').onclick=()=>more(generation);byId('epFilter').oninput=filter;
    byId('epKeep').onclick=()=>{byId('epConfirm').hidden=true;status('Collection continues with the active rule.');};
    byId('epReview').onclick=()=>{byId('epConfirm').hidden=false;byId('epPublish').focus();};
    byId('epPublish').onclick=async()=>{
      const g=generation;if(!report||byId('epReview').disabled)return;
      byId('epPublish').disabled=true;
      try{const data=await request('/publish',{revision:policy.revision,target:report.attempt,evidenceHash:report.evidenceHash});
        if(current(g)){apply(data.state.policy);await open(owner);}}
      catch(e){if(current(g))status(e.message);}
      finally{byId('epPublish').disabled=false;}
    };
    byId('epHistory').ontoggle=async()=>{
      const g=generation;if(!current(g)||!byId('epHistory').open)return;
      try{const {versions}=await request('/versions');if(!current(g))return;
        const field=byId('epVersions');field.replaceChildren();
        for(const item of versions){const option=element('option',item.policy);option.value=item.revision;field.append(option);}
        if(!versions.length)field.append(element('option','No previous approved version'));
        byId('epRollback').disabled=!versions.length;
      }catch(e){if(current(g))status(e.message);}
    };
    byId('epVersions').onchange=()=>{byId('epRollbackConfirm').hidden=true;};
    byId('epRollback').onclick=()=>{byId('epRollbackConfirm').hidden=false;};
    byId('epRollbackConfirm').onclick=async()=>{
      const g=generation,target=byId('epVersions').value;if(!current(g)||!target)return;
      byId('epRollbackConfirm').disabled=true;
      try{const data=await request('/rollback',{revision:policy.revision,target});
        if(current(g)){apply(data.state.policy);await open(owner);}}
      catch(e){if(current(g))status(e.message);}
      finally{byId('epRollbackConfirm').disabled=false;}
    };
  });
  function apply(value){
    if(!DPV9.applyLevelPolicy(value))throw Error('Unsupported calculation policy');
    try{localStorage.setItem(cacheKey,JSON.stringify(value));}catch{}
    window.dispatchEvent(new Event('dpLevelPolicy'));
  }
  async function loadPolicy(uid){
    const epoch=++policyEpoch;serviceUid=null;
    if(firebase.auth().currentUser?.uid!==uid||!uid)return;
    try{const cached=JSON.parse(localStorage.getItem(cacheKey));if(cached)DPV9.applyLevelPolicy(cached);}catch{}
    try{
      const data=await request('/policy');
      if(epoch===policyEpoch&&firebase.auth().currentUser?.uid===uid){
        apply(data.calculation||data.policy);serviceUid=uid;protocol=data.protocol||1;
      }
    }catch{/* Retain the last compatible approved policy or the bundled initial baseline. */}
  }
  function refresh(){const uid=firebase.auth().currentUser?.uid;if(uid)loadPolicy(uid);}
  window.addEventListener('online',refresh);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh();});
  setInterval(()=>{if(!document.hidden)refresh();},300000);
  return {open,reset,available:uid=>uid===serviceUid,imports:uid=>uid===serviceUid&&protocol>=2,loadPolicy};
})();
