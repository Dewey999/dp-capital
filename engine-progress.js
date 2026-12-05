/* Owner workspace. The service independently authorizes every private operation. */
window.engineProgress = (() => {
  let serviceUid=null;
  const base='https://us-central1-tracker-807d7.cloudfunctions.net/engineProgress';
  const byId=id=>document.getElementById(id);
  let generation=0, report=null, cursor=null, policy=null, owner=null;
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
    generation++;owner=null;report=null;cursor=null;policy=null;
    for(const id of ['epCards','epRows','epCompare','epDetail','epStatus','epStamp'])byId(id).replaceChildren();
    byId('epFilter').value='';byId('epMore').hidden=true;
    byId('epReview').disabled=true;byId('epConfirm').hidden=true;
  }
  function comparison(){
    const host=byId('epCompare');host.replaceChildren();
    const h=report?.cohorts?.holdout;
    const body=element('tbody'),table=element('table'),head=element('tr');
    ['Reserved stocks and dates','Original','Candidate'].forEach(v=>head.append(element('th',v)));
    table.createTHead().append(head);table.append(body);
    const metrics=[['Distinct encounters',x=>Object.entries(x.outcomes).reduce((n,[k,v])=>n+(k==='untested'?0:v),0)],
      ['Bounces',x=>x.outcomes.bounce||0],['Bounce rate',x=>x.bouncePerEncounter==null?'—':(100*x.bouncePerEncounter).toFixed(1)+'%']];
    for(const [label,format] of metrics){const tr=element('tr');tr.append(element('th',label));
      for(const model of ['baseline','challenger'])tr.append(element('td',h?.[model]?format(h[model]):'—'));
      body.append(tr);}
    host.append(table);
    byId('epReview').disabled=policy==='confirmed-retest-v1'||h?.baseline?.bouncePerEncounter==null||h?.challenger?.bouncePerEncounter==null;
    status(policy==='confirmed-retest-v1'?'Confirmed-retest rule published.':report?'Collecting evidence. Original ranking active.':'Waiting for the first completed evaluation.');
  }
  async function more(g){
    byId('epMore').disabled=true;
    try{
      const data=await request('/observations'+(cursor?'?cursor='+encodeURIComponent(cursor):''));
      if(!current(g))return;
      for(const {run,score} of data.rows){
        if(!run)continue;
        const detail=element('details'),summary=element('summary');
        detail.dataset.ticker=run.ticker;
        summary.textContent=[run.ticker,new Date(run.receivedAt).toLocaleString(),score?.excluded|| (score?'Evaluated':'Awaiting evaluation')].join(' · ');
        detail.append(summary);
        const table=element('table'),head=element('tr');
        ['Source','Side','Tier','Zone','Outcome'].forEach(v=>head.append(element('th',v)));table.append(head);
        for(const [field,model] of [['ranked','baseline'],['alternative','challenger'],['research',run.ranked.length?'research':'researchOnly'],['nearby','nearby']]){
          for(const z of run[field]||[]){
            const outcome=score?.levels?.find(v=>v.model===model&&v.side===z.side&&v.tier===z.tier&&v.center===(z.low+z.high)/2);
            const row=element('tr');[model,z.side,z.tier,z.low===z.high?z.low:z.low+' – '+z.high,
              outcome?[outcome.result,outcome.event].filter(Boolean).join(' · '):'—'].forEach(v=>row.append(element('td',v)));table.append(row);
          }
        }
        detail.append(table);byId('epRows').append(detail);
      }
      cursor=data.cursor;byId('epMore').hidden=!cursor;filter();
      if(!byId('epRows').children.length)byId('epDetail').textContent='No contributions yet.';
    }catch(e){if(current(g)){byId('epDetail').textContent=e.message;byId('epMore').hidden=false;}}
    finally{if(current(g))byId('epMore').disabled=false;}
  }
  function filter(){
    const q=byId('epFilter').value.trim().toUpperCase();
    for(const row of byId('epRows').children)row.hidden=!row.dataset.ticker.includes(q);
  }
  async function open(uid){
    reset();owner=uid;const g=generation;status('Loading evaluation…');
    try{
      const data=await request('/summary');if(!current(g))return;
      report=data.report;policy=data.policy;
      const cards=byId('epCards');
      for(const [name,value] of [['Runs received',report?.received],['Evaluated',report?.scoredRuns],
        ['Awaiting evaluation',report?.awaiting],['Holdout encounters',report?.cohorts?.holdout?.uniqueEncounters]]){
        const card=element('div');card.append(element('small',name),element('strong',value??'—'));cards.append(card);}
      byId('epStamp').textContent=report?'Evaluated '+new Date(report.evaluatedAt).toLocaleString()+' · '+report.tickers+' evaluated tickers · '+report.excluded+' excluded runs':'';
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
      try{const data=await request('/publish',{policy:'confirmed-retest-v1',reviewedAt:report.evaluatedAt});
        if(current(g)){policy=data.policy;DPV9.applyLevelPolicy(policy);byId('epConfirm').hidden=true;comparison();}}
      catch(e){if(current(g))status(e.message);}
      finally{byId('epPublish').disabled=false;}
    };
  });
  return {open,reset,available:uid=>uid===serviceUid,loadPolicy:async uid=>{
    serviceUid=null;
    try{const data=await request('/policy');if(firebase.auth().currentUser?.uid===uid){DPV9.applyLevelPolicy(data.policy);serviceUid=uid;}}
    catch{/* The bundled market-only policy is available offline. */}
  }};
})();
