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
 const visible=()=>el('engineWorkspace')&&!el('engineWorkspace').hidden&&!el('dpPerfPanel').hidden&&!!firebase.auth().currentUser;
 const displayPolicy=id=>id==='distance-v1'?'Distance-V1':id;
 const detailState=new Map();
 const clear=()=>{epoch++;owner=null;view=null;detailState.clear();el('dpPerfActive').textContent='';el('dpPerfStatus').textContent='';el('dpPerfBody').replaceChildren();};
 const tone=rate=>rate==null?'dpPerfUnknown':rate>=.75?'dpPerfGood':rate>=.5?'dpPerfModerate':'dpPerfWeak';
 function detail(id,title,open=false){
  const d=node('details'),s=node('summary',title);d.className='dpPerfDetails';d.dataset.section=id;d.open=detailState.get(id)??open;d.append(s);
  d.addEventListener('toggle',()=>{detailState.set(id,d.open);});return d;
 }
 function remember(){for(const d of el('dpPerfBody').querySelectorAll('details[data-section]'))detailState.set(d.dataset.section,d.open);}
 function render(){
  remember();const host=el('dpPerfBody');host.replaceChildren();const summary=view?.summary,h=el('dpPerfHorizon').value,data=summary?.horizons?.[h];
  el('dpPerfActive').textContent=displayPolicy(view?.active)||'';
  if(!data){
   const empty=node('div');empty.className='dpPerfEmpty';
   const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path');
   for(const [k,val] of Object.entries({viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'1.7','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'}))svg.setAttribute(k,val);
   path.setAttribute('d','M3 3v18h18M7 15l5-5 4 3 5-7');svg.append(path);
   empty.append(svg,node('strong','Collecting performance data'),node('p','Awaiting market evaluation'));host.append(empty);
  }else{
   const groups=data.tiers?['Immediate','Intermediate','Major Structural'].map(name=>[name,data.tiers[name]]).filter(([,d])=>d):[['All levels · awaiting tier indexing',data]];
   const pct=n=>n==null?'—':(100*n).toFixed(1)+'%';
   const meta=node('div');meta.className='dpPerfMeta';meta.append(node('span',summary.recorded+' snapshots · '+data.evaluated+' evaluated levels · '+summary.distinctTickers+' tickers'),node('span','Last '+summary.windowDays+' days'));
   for(const [name,group] of groups){
    const panel=node('section');panel.className='dpPerfTier';
    const title=node('h4',name);panel.append(title);
    const kpis=node('div');kpis.className='dpPerfKpis';
    const sides=['support','resistance'].map(s=>group[s]);
    for(const [i,x] of sides.entries()){
     const card=node('div');card.className='dpPerfKpi';const value=node('strong',pct(x.rate));value.className=tone(x.rate);
     card.append(node('small',i===0?'Support hold rate':'Resistance hold rate'),value,node('small',x.tested+' tested'+(x.rate==null?' · Insufficient sample':'')));
     if(x.eligible!=null){const coverage=node('small','Encounter coverage: '+pct(x.coverage)+(x.eligible?' · '+x.encountered+'/'+x.eligible+' levels':''));coverage.title='Approached or crossed levels divided by completed levels with valid market data; includes unresolved encounters.';card.append(coverage);}
     kpis.append(card);
    }
    panel.append(kpis);
    const outcomes=detail('outcomes-'+name,'Outcome details'),table=node('table'),head=node('tr');['Outcome','Support','Resistance'].forEach(x=>head.append(node('th',x)));table.append(head);
    for(const k of ['held','broken','untested','pending','inconclusive','roleReversal']){
     const r=node('tr');r.append(node('td',k==='roleReversal'?'Role reversals':k[0].toUpperCase()+k.slice(1)));
     for(const x of sides){const cell=node('td',x[k]||0);if(k==='held')cell.className='dpPerfGood';else if(k==='broken')cell.className='dpPerfWeak';r.append(cell);}table.append(r);
    }
    outcomes.append(table);panel.append(outcomes);host.append(panel);
   }
   host.append(meta);
   if(summary.tierMetadataPending>0)host.append(node('small',summary.tierMetadataPending+' snapshots awaiting tier metadata; tier totals are partial.'));
   const history=detail('history','Weekly hold-rate trend'),legend=node('div');legend.className='dpPerfLegend dpPerfChartLegend';
   const sLabel=node('span','● Support'),rLabel=node('span','● Resistance');sLabel.className='dpPerfChartSupport';rLabel.className='dpPerfChartResistance';legend.append(sLabel,rLabel);history.append(legend);
   for(const [name,group] of groups){
    const section=node('section');section.className='dpPerfTrendTier';section.append(node('h4',name));
    const weeks=group.weeks||[];
    if(!weeks.some(w=>w.support.rate!=null||w.resistance.rate!=null)){
     section.append(node('p','Insufficient performance data'));history.append(section);continue;
    }
    for(const w of weeks){
     const wrap=node('div');wrap.className='dpPerfWeek';wrap.append(node('small','Week of '+w.week));
     for(const [s,barCls,labelCls,label] of [['support','dpPerfSupportBar','dpPerfChartSupport','Support'],['resistance','dpPerfResistanceBar','dpPerfChartResistance','Resistance']]){
      const row=node('div');row.className='dpPerfTrendRow';const track=node('div');track.className='dpPerfBarTrack';
      if(w[s].rate!=null){const bar=node('div');bar.className='dpPerfBar '+barCls;bar.style.width=Math.max(0,Math.min(100,100*w[s].rate))+'%';track.append(bar);}
      const value=node('span',pct(w[s].rate));value.className=labelCls;value.title=label+' · '+w[s].tested+' tested';row.append(track,value);wrap.append(row);
     }
     section.append(wrap);
    }
    history.append(section);
   }
   host.append(history);
  }
  const c=view?.comparison,compare=detail('comparison','Production vs. Candidate'+(c?'':' · Insufficient data'));
  compare.append(node('p',c?`Existing reserved forward trial (${c.encounters} encounters, ${c.stocks} stocks, ${c.days} sessions): ${displayPolicy(c.active)} ${c.baseline.toFixed(3)} vs ${displayPolicy(c.candidate)||'candidate'} ${c.candidateUtility.toFixed(3)} paired utility; difference ${c.delta>=0?'+':''}${c.delta.toFixed(3)}. ${c.status}. This is the existing trial metric, not a live hold-rate comparison.`:'Awaiting sufficient comparable reserved-trial evidence. No candidate is generated or promoted by this tracker.'));host.append(compare);
  if(data){const legend=node('div');legend.className='dpPerfLegend';for(const [t,cls] of [['● ≥75%','dpPerfGood'],['● 50–74.9%','dpPerfModerate'],['● Below 50%','dpPerfWeak'],['● Insufficient sample','dpPerfUnknown']]){const n=node('span',t);n.className=cls;legend.append(n);}host.append(legend);}
  const notes=detail('notes','About these statistics');notes.classList.add('dpPerfNotes');notes.append(node('p','Rates are held ÷ (held + broken). Excluded outcomes are shown separately. Browser-reported outputs are not independently authenticated as exact calculations. Observations can be correlated; this is descriptive performance, not a probability or profitability forecast. Intermediate combines both intermediate levels. Each tier and side requires its own minimum sample for a hold rate. Encounter coverage includes approached or crossed levels (including unresolved valid touches), and excludes pending or invalid market windows. Chart green means Support and blue means Resistance; rate-card colors are display-only thresholds, not validated benchmarks or promotion criteria.'));host.append(notes);
 }
 async function refresh(){
  if(!visible())return;const user=firebase.auth().currentUser;owner=user.uid;const g=++epoch;remember();view=null;el('dpPerfBody').replaceChildren();el('dpPerfStatus').textContent='Loading performance…';
  try{const data=await request('/performance',null,user);if(g!==epoch||!visible()||firebase.auth().currentUser?.uid!==owner)return;view=data;render();el('dpPerfStatus').textContent=data.asOf?'Updated '+new Date(data.asOf).toLocaleString()+' · '+data.allRecorded+' snapshots across policies'+(data.scanComplete?'':' · Indexing'):'Awaiting scheduled evaluation';}
  catch(e){if(g===epoch&&visible())el('dpPerfStatus').textContent='Performance unavailable. Existing engine is unaffected.';}
 }
 window.dpPerformance={capture};
 document.addEventListener('DOMContentLoaded',()=>{
  const workspace=el('engineWorkspace');if(!workspace||!el('dpPerfBody'))return;
  el('dpPerfRefresh').addEventListener('click',refresh);el('dpPerfHorizon').addEventListener('change',()=>{if(view&&visible())render();});
  for(const button of el('dpPerfSessions').querySelectorAll('button'))button.addEventListener('click',()=>{el('dpPerfHorizon').value=button.dataset.horizon;for(const b of el('dpPerfSessions').querySelectorAll('button'))b.setAttribute('aria-pressed',String(b===button));if(view&&visible())render();});
  const observer=new MutationObserver(()=>{if(visible()){if(owner!==firebase.auth().currentUser.uid)void refresh();}else clear();});
  for(const target of [workspace,el('dpPerfPanel')])observer.observe(target,{attributes:true,attributeFilter:['hidden']});
  firebase.auth().onAuthStateChanged(user=>{if(user?.uid!==owner)clear();if(visible())void refresh();});
 });
})();
