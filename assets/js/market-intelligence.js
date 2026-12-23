
(()=>{'use strict';const $=id=>document.getElementById(id), app=$('proApp'), nav=$('proNav'), shell=document.querySelector('.container>.shell');const val=id=>$(id).value.trim(), num=id=>val(id)===''?NaN:Number(val(id)), currencyFormat=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}), money=n=>Number.isFinite(n)?currencyFormat.format(n):'—', pct=n=>Number.isFinite(n)?(n*100).toFixed(2)+'%':'—', txt=(id,s)=>{const el=$(id);if(el.textContent!==String(s))el.textContent=s;}, validTicker=s=>/^[A-Z0-9.\-]{1,16}$/.test(s), symbol=id=>val(id).toUpperCase();let bars=[],dataLabel='',historyTicker='',quoteSeq=0;
// V5 research: one structural snapshot supplies the date-specific strike panel.
function dpRenderStrikeLevels(s){
 dpRenderLegacyStrikeLevels(s);
}

function page(p,remember=true){p=p==='journal'&&shell?'journal':'market';if(remember&&authorized&&activeUid){try{sessionStorage.setItem('dpWorkspace:'+activeUid,p)}catch{}}const watch=$('watchPanel');if(watch&&shell){const dest=p==='journal'?shell:$('v908MarketWatch');if(watch.parentElement!==dest)dest.append(watch);const open=p==='journal'?(typeof prefs.watchOpen==='boolean'?prefs.watchOpen:true):prefs.marketWatchOpen===true;document.documentElement.dataset.watch=open?'on':'off';syncEyes();}nav.querySelectorAll('button').forEach(b=>b.setAttribute('aria-selected',String(b.dataset.pro===p)));if(shell)shell.hidden=p!=='journal';app.hidden=p!=='market';app.querySelector('[data-page="market"]').hidden=p!=='market';syncWatchlistStream();renderWatchlist();if(p==='journal'){
  syncCalendar();
  if(!dpFlushJournalRender())paintVisibleJournalLists();
  requestAnimationFrame(()=>window.dispatchEvent(new Event('resize')));
}else{
  if(p==='market'&&!$('earnPanel').hidden)scheduleEarningsLayout();
  if(marketContext?.ticker)dpRenderValuation(marketContext.ticker);
  if(arReady&&v122Mode==='research')arRefresh();
  syncCalendar();
  window.scrollTo({top:0,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
}}
window.dpRestoreWorkspace=()=>{let p='market';try{p=sessionStorage.getItem('dpWorkspace:'+activeUid)||'market'}catch{}page(p,false)};nav.addEventListener('click',e=>{const b=e.target.closest('[data-pro]');if(b)page(b.dataset.pro)});if(!shell){nav.querySelector('[data-pro=journal]').hidden=true;}
function parseCSV(s){const lines=s.replace(/^\uFEFF/,'').trim().split(/\r?\n/).filter(l=>l.trim());if(lines.length<3)throw Error('At least two rows are required.');if(lines.length>15001)throw Error('Limit: 15,000 daily bars.');const split=l=>l.split(',').map(x=>x.trim().replace(/^"|"$/g,''));const head=split(lines.shift()).map(x=>x.toLowerCase()), keys=['date','open','high','low','close','volume'];if(keys.some(k=>!head.includes(k)))throw Error('Expected date,open,high,low,close,volume columns.');const out=lines.map((l,i)=>{const a=split(l),r={};for(const k of keys){const raw=a[head.indexOf(k)];r[k]=k==='date'?raw:raw==null||raw===''?NaN:Number(raw)}if(!/^\d{4}-\d{2}-\d{2}$/.test(r.date)||!Number.isFinite(Date.parse(r.date))||new Date(r.date).toISOString().slice(0,10)!==r.date||keys.slice(1).some(k=>!Number.isFinite(r[k]))||Math.min(r.open,r.high,r.low,r.close)<=0||r.volume<0||r.high<Math.max(r.open,r.close,r.low)||r.low>Math.min(r.open,r.close,r.high))throw Error('Invalid OHLCV row '+(i+2));return r}).sort((a,b)=>a.date.localeCompare(b.date));if(new Set(out.map(b=>b.date)).size!==out.length)throw Error('Duplicate dates.');return out}let indCacheRows=null,indCacheDay='',indCache=null;
// Historical arrays are replaced, never mutated. Preserve window identity for the engine's WeakMap caches.
const dpHistoryWindows=new WeakMap();
function dpHistoryWindow(source){let rows=dpHistoryWindows.get(source);if(!rows){rows=Object.freeze(source.slice(-750).map(b=>Object.freeze({...b})));dpHistoryWindows.set(source,rows);}return rows;}


let optionContext=null,optionKey='',optionTimer=0,optionSeq=0,optionError='',optionFlight=null,optionAt=0;let researchUid=typeof activeUid==='undefined'?null:activeUid,marketContext=null,marketBusy=false,lastTarget='';

const dpStockStamp=new Intl.DateTimeFormat(undefined,{year:'numeric',month:'numeric',day:'numeric',hour:'numeric',minute:'2-digit'}),dpStockTime=new Intl.DateTimeFormat(undefined,{hour:'numeric',minute:'2-digit'});
function quoteText(q){if(!q)return'No timestamped trade available';const age=Date.parse(q.asOf);const minutes=Number.isFinite(age)?Math.floor((Date.now()-age)/60000):NaN;return `${q.source} · ${(Number.isFinite(Date.parse(q.asOf))?dpStockStamp.format(new Date(q.asOf)):'Invalid Date')}${Number.isFinite(minutes)?' · '+Math.max(0,minutes)+' min old':''} · last reported trade/quote; may be delayed or closed market`}
// BEGIN structural history recovery
// Reuse the provider's existing split-basis history endpoint independently of DTE.
// Its caller-supplied provenance is checked by the same strict contract as the direct model.
function dpHistoryValidation(hist,ticker,now){
 if(hist?.ticker!==ticker||!Array.isArray(hist.bars))return 'Historical ticker or rows unavailable.';
 const feed=String(hist.historySource).match(/Alpaca (IEX|SIP)\b/i)?.[1]?.toUpperCase();
 return DPV9.historyProblem(dpHistoryWindow(hist.bars),now,ticker,feed,hist.provenance??null);
}
function dpVerifiedHistoryResponse(response,ticker,requestedFeed,now){
 const p=response?.shadowProvenance,rows=response?.bars,feed=String(p?.feed||'').toUpperCase();
 const last=dpExchange.expectedCompleted(now,1)?.[0],fetched=Date.parse(response?.historyRetrievedAt);
 if(response?.mode!=='shadow-history-v2'||response.ticker!==ticker||
    !['IEX','SIP'].includes(feed)||feed!==String(requestedFeed).toUpperCase()||
    !p||p.verified!==true||p.adjustmentBasis!=='split'||!Array.isArray(rows)||
    !last||!Number.isFinite(fetched)||fetched<dpExchange.closeTime(last)||fetched>now)return null;
 // Check the untouched response first. Only normalize casing after it passes.
 if(DPV9.historyProblem(rows,now,ticker,p.feed,p))return null;
 const bars=rows.map(b=>b.feed==null?{...b}:{...b,feed});
 const hist={ticker,bars,historySource:'Alpaca '+feed+' daily (split-basis history)',
   provenance:{...p,feed},fetchedAt:response.historyRetrievedAt,warnings:[]};
 return dpHistoryValidation(hist,ticker,now)?null:hist;
}
async function dpResolveStructuralHistory(ticker,signal,active,load,initial,requestedFeed,clock=Date.now,report=()=>{}){
 let hist=initial,originalError=null,problem=hist?dpHistoryValidation(hist,ticker,clock()):null;
 if(!active())throw Error('Selection changed.');
 // Only refresh cached ordinary history for a completed-session change.
 // Other integrity problems still go directly to the verified recovery path.
 const expected=hist&&problem?dpExchange.expectedCompleted(clock(),1)?.[0]:null;
 const refresh=!!expected&&hist?.bars?.at(-1)?.date!==expected;
 if(!hist||refresh){
  try{
   const ordinary=await load(false);
   if(!hist||(ordinary?.ticker===ticker&&Array.isArray(ordinary.bars)&&ordinary.mode!=='shadow-history-v2'))hist=ordinary;
  }catch(e){originalError=e;}
  if(!active())throw Error('Selection changed.');
  problem=dpHistoryValidation(hist,ticker,clock());
 }

 if(!problem){report({ordinary:'passed',retry:'not needed'});return hist;}
 let audit={ordinary:problem,retry:'unavailable',...(Number.isInteger(originalError?.httpStatus)?{ordinaryHttpStatus:originalError.httpStatus}:{})};
 try{
  const response=await load(true);
  if(!active())throw Error('Selection changed.');
  const now=clock(),recovered=dpVerifiedHistoryResponse(response,ticker,requestedFeed,now);
  if(recovered){report({ordinary:problem,retry:'passed'},response);return recovered;}
  const p=response?.shadowProvenance,rows=response?.bars,last=dpExchange.expectedCompleted(now,1)?.[0],stamp=Date.parse(response?.historyRetrievedAt);
  let strictProblem='Not checked';
  if(Array.isArray(rows)&&p){try{strictProblem=DPV9.historyProblem(rows,now,ticker,p.feed,p)||'passed';}catch{strictProblem='Invalid history response';}}
  audit={...audit,retry:'rejected',modeMatches:response?.mode==='shadow-history-v2',tickerMatches:response?.ticker===ticker,
   rows:Array.isArray(rows)?rows.length:0,proofVerified:p?.verified===true,feedMatches:String(p?.feed||'').toUpperCase()===String(requestedFeed).toUpperCase(),
   timestampValid:!!last&&Number.isFinite(stamp)&&stamp>=dpExchange.closeTime(last)&&stamp<=now,strictProblem};
 }catch(e){if(!active())throw e;if(Number.isInteger(e?.httpStatus))audit.retryHttpStatus=e.httpStatus;}
 report(audit);
 if(hist?.ticker===ticker&&Array.isArray(hist.bars))return hist;
 throw originalError||Error(problem);
}
// END structural history recovery

// Owner-only, read-only diagnostic. Never returns credentials, account IDs,
// tokens, raw provider responses, or full historical price arrays.
window.dpEngineHealth=function(){
 if(!authorized||activeUid!==ownerUid||!sameUser(activeUid)||researchUid!==activeUid)return {status:'unavailable'};
 const t=val('paTarget').toUpperCase(),ctx=marketContext;
 if(!t||ctx?.ticker!==t)return {status:'select a stock'};
 const rows=historyTicker===t?dpHistoryWindow(bars):[],p=ctx.provenance,now=Date.now();
 const feed=String(dataLabel).match(/Alpaca (IEX|SIP)\b/i)?.[1]?.toUpperCase();
 const events=[];
 for(let i=1;i<rows.length;i++){
  const b=rows[i],prev=rows[i-1].close;
  if(!(prev>0)||![b.open,b.close].some(x=>x>0&&Math.abs(Math.log(x/prev))>=Math.log(1.2)-1e-12))continue;
  const r=p?.corroboration?.[b.date];
  events.push({date:b.date,previousClose:prev,open:b.open,close:b.close,
   openPct:100*(b.open/prev-1),closePct:100*(b.close/prev-1),corroborated:!!r&&r.previousClose===prev&&r.open===b.open&&r.close===b.close});
 }
 const s=dpLastPainted?.uid===activeUid&&dpLastPainted.s?.ticker===t?dpLastPainted.s:null;
 return {version:'v5.1-shelf-coverage2',ticker:t,feed:feed||null,rows:rows.length,firstSession:rows[0]?.date??null,
  lastSession:rows.at(-1)?.date??null,expectedLast:dpExchange.expectedCompleted(now,1)?.[0]??null,
  lastClose:rows.at(-1)?.close??null,quotePreviousClose:ctx.quote?.previousClose??null,proofVerified:p?.verified===true,
  strictProblem:DPV9.historyProblem(rows,now,t,feed,p??null),historyAudit:ctx.historyAudit??null,
  events:events.slice(-20),eventCount:events.length,structuralStatus:s?.quality?.status??null,structuralReason:s?.reason??null,
  fallback:s?.historyFallback??null,strikeModel:s?.canEvaluate?'structural-historical-v1':s?.strikeRecovery?'strict-recent-structural-v1':null,strikeRecovery:s?.strikeRecovery?{sessions:s.strikeRecovery.sessions,firstSession:s.strikeRecovery.firstSession,lastUnverified:s.strikeRecovery.lastUnverified}:null};
};
// Stop waiting for a superseded selection without cancelling shared watchlist work.
async function waitForSelectionQuotes(refresh,signal){
 if(!signal)return refresh;
 if(signal.aborted)throw Error('Selection changed.');
 let stop;
 const interrupted=new Promise(resolve=>{stop=resolve;signal.addEventListener('abort',stop,{once:true});});
 try{await Promise.race([refresh,interrupted]);}
 finally{signal.removeEventListener('abort',stop);}
}
let marketQuoteAbort=null;
async function retrieveMarket(target,signal){
 if(marketBusy)throw Error('A market request is already running.');marketBusy=true;$('paFetch').disabled=true;const uid=researchUid,seq=++quoteSeq,gen=dpCredentialGeneration,alpacaGen=dpAlpacaGeneration;
 const active=()=>uid===researchUid&&uid===activeUid&&seq===quoteSeq&&gen===dpCredentialGeneration&&alpacaGen===dpAlpacaGeneration&&!signal?.aborted;
 txt('paMarketStatus','Loading stock and research data…');closeSuggestions();
 try{if(!dpHasFinn()){throw Error('Connect Finnhub for live prices using API settings.');}
 let t=String(target).trim().toUpperCase(),company=marketContext?.ticker===t?marketContext.company:null;
 // A valid symbol is already sufficient for both providers. Resolve its
 // optional company label in parallel, keeping company-name searches blocking.
 if(!company){
  const cached=v103CachedSearch(target),exact=cached.rows.find(r=>r.ticker===t);
  if(validTicker(t)){
   if(exact)company=exact.company;
   else if(!cached.exact)v103RemoteSearch(target,signal).then(rows=>{
    if(!active()||marketContext?.ticker!==t||val('paTarget').toUpperCase()!==t)return;
    const name=rows.find(r=>r.ticker===t)?.company;
    if(!name)return;
    company=name;
    marketContext.company=name;
    txt('dpStockTitle',t+' · '+name);
    if(earnStock?.ticker===t){earnStock.company=name;if(!earnPanel.hidden)earnIdentity();}
   },()=>{}); // A missing display label must not block price or history.
  }else{
   const rows=cached.exact?cached.rows:await v103RemoteSearch(target,signal);
   if(!active())throw Error('Selection changed.');
   if(rows.length!==1){renderSuggestions(rows);return {ticker:null};}
   t=rows[0].ticker;company=rows[0].company;
  }
 }
 if(!active())throw Error('Selection changed.');earnChoose(t,company);$('paTarget').value=t;$('paTarget').dataset.resolved=t;lastTarget=t;const old=marketContext?.ticker===t?marketContext:null;
 if(historyTicker!==t){bars=[];historyTicker='';dataLabel='';resetOptions();}
 marketContext={ticker:t,company,quote:dpSharedQuote(t),warnings:[],historySource:null,fetchedAt:null};syncWatchlistStream();renderWorkspace();
 // History and the quote refresh have different purposes. Let accepted
 // Alpaca history publish independently; a slow Finnhub refresh must not
 // keep a ready chart or the historical-reference engine behind the spinner.
 const loadHistory=shadow=>dpMarket('market',{target:t,historyOnly:true,...(shadow?{shadowHistory:true}:{})},signal);
 const hasHistoryAccess=dpHasKeys();
 const initial=hasHistoryAccess&&old&&historyTicker===t&&Date.now()-Date.parse(old.fetchedAt)<120000?{...old,bars,historySource:old.historySource}:null;
 let historyAudit=null,shadowHistoryResponse=initial?.shadowHistoryResponse??null;
 // Prioritize the history request when both routes share a backend.
 const historyRequest=hasHistoryAccess?dpResolveStructuralHistory(t,signal,active,loadHistory,initial,dpCredentials().feed,Date.now,(a,r)=>{historyAudit=a;if(r)shadowHistoryResponse=r;}):null;
 marketQuoteAbort?.abort();
 const quoteController=marketQuoteAbort=new AbortController(),quoteSignal=quoteController.signal;
 const cancelQuote=()=>quoteController.abort();
 signal?.addEventListener('abort',cancelQuote,{once:true});
 const quoteForSelection=async()=>{
  let q=dpSharedQuote(t);
  if((!q||!q.previousClose)&&quoteRefresh){
   await waitForSelectionQuotes(quoteRefresh,quoteSignal);
   if(!active()||quoteSignal.aborted)return;
   q=dpSharedQuote(t);
  }
  if(!q||Date.now()-Date.parse(q.asOf)>60000||!q.previousClose){
   try{
    const r=await dpMarket('finn-quotes',{symbols:[t]},quoteSignal);
    if(!active()||quoteSignal.aborted)return;
    dpPublishQuotes(r.quotes);
    q=dpSharedQuote(t)||(r.quotes?.[t]?{symbol:t,...r.quotes[t]}:null);
   }catch{if(!active()||quoteSignal.aborted)return;}
  }
  if(!active()||quoteSignal.aborted||marketContext?.ticker!==t)return;
  const latest=dpSharedQuote(t)||q;
  if(latest&&latest!==marketContext.quote){
   marketContext={...marketContext,quote:latest};
   renderWorkspace();
  }
 };
 void quoteForSelection().catch(()=>{}).finally(()=>{
  signal?.removeEventListener('abort',cancelQuote);
  if(marketQuoteAbort===quoteController)marketQuoteAbort=null;
 }); // Market history is never gated on a quote.
 if(historyRequest){try{const hist=await historyRequest;if(!active())throw Error('Selection changed.');if(hist.ticker!==t)throw Error('Historical ticker mismatch.');bars=Array.isArray(hist.bars)?hist.bars:[];historyTicker=bars.length?t:'';dataLabel=bars.length?t+' · '+hist.historySource:'';marketContext={...marketContext,company:company||null,quote:dpSharedQuote(t)||marketContext.quote,historySource:hist.historySource,provenance:hist.provenance??null,fetchedAt:hist.fetchedAt,warnings:hist.warnings||[],historyAudit,shadowHistoryResponse};setAlpaca(bars.length?'on':'error',bars.length?'Historical research data loaded':'No validated historical data');}catch(e){if(!active())throw e;bars=[];historyTicker='';dataLabel='';marketContext.historyAudit=historyAudit;marketContext.warnings=['Historical research unavailable.'+(Number.isInteger(e?.httpStatus)?' HTTP '+e.httpStatus+'.':'')];setAlpaca('error','Historical research unavailable');}}else{bars=[];historyTicker='';dataLabel='';marketContext.warnings=['Connect Alpaca for historical research.'];}
 txt('paMarketStatus',marketContext.warnings.join(' · '));return marketContext;
 }finally{marketBusy=false;$('paFetch').disabled=false;renderWorkspace();}
}

let selectionController=null, pendingSelection=null;
$('paTarget').addEventListener('input',()=>{pendingSelection=null;selectionController?.abort();marketQuoteAbort?.abort();delete $('paTarget').dataset.resolved;lastTarget='';++quoteSeq;marketContext=null;bars=[];historyTicker='';dataLabel='';txt('paMarketStatus','');resetOptions();renderWorkspace();});
$('paFetch').onclick=async()=>{if(marketBusy)return;const target=val('paTarget');if(!target){txt('paMarketStatus','Enter a ticker or company name first.');return;}const controller=selectionController=new AbortController();
 try{await retrieveMarket(target,controller.signal);}
 catch(e){if(!controller.signal.aborted)txt('paMarketStatus',e.message);}
 finally{
  if(selectionController===controller)selectionController=null;
  const next=pendingSelection;pendingSelection=null;
  if(next&&sameUser(next.uid)&&next.target===val('paTarget'))$('paFetch').click();
 }
};


const v909NYFormat=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'});
const v909NYDay=()=>{const p=Object.fromEntries(v909NYFormat.formatToParts(new Date()).map(x=>[x.type,x.value]));return p.year+'-'+p.month+'-'+p.day;};

var dpUpcomingCache,dpUpcomingReady;
function dpUpcomingKey(ticker){
 return JSON.stringify([activeUid,dpCredentialGeneration,v909NYDay(),ticker]);
}
function dpUpcomingFor(ticker){
 const key=dpUpcomingKey(ticker),cache=dpUpcomingCache||(dpUpcomingCache=new Map()),old=cache.get(key);
 if(old&&(old.status==='loading'||Date.now()-old.at<(old.status==='error'?300000:1800000)))return old;
 const today=v909NYDay(),until=new Date(Date.parse(today)+90*86400000).toISOString().slice(0,10),controller=new AbortController(),entry={status:'loading',at:Date.now(),controller};
 cache.set(key,entry);
 if(cache.size>32){for(const [k,v] of cache){if(k!==key&&v.status!=='loading'){cache.delete(k);break;}}}
 entry.promise=Promise.resolve().then(()=>dpMarket('finn-earnings',{target:ticker,from:today,to:until},controller.signal)).then(result=>{
  if(result.ticker!==ticker||result.from!==today||result.to!==until)throw Error('Mismatched earnings request.');
  const events=Array.isArray(result.events)?result.events:[];
  entry.events=Array.isArray(result.events)?events:null;
  entry.event=events.filter(e=>typeof e?.date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(e.date)&&Number.isFinite(Date.parse(e.date))&&e.date>=today&&e.date<=until).sort((a,b)=>a.date.localeCompare(b.date))[0];
  entry.status='ready';entry.at=Date.now();return entry.event;
 },err=>{throw err;}).catch(err=>{entry.status='error';entry.at=Date.now();throw err;});
 return entry;
}
function dpRenderHeaderEarnings(ticker){
 const host=$('dpHeaderEarnings');if(!host)return;
 host.hidden=!ticker;
 if(!ticker){host._earnKey='';return;}
 const show=(date,note)=>{txt('dpHeaderEarnDate',date);txt('dpHeaderEarnNote',note);};
 if(!authorized||!sameUser(activeUid)||!dpHasFinn()){host._earnKey='';show('Date unavailable','Connect Finnhub for dates');return;}
 if(!dpUpcomingReady){show('Date unavailable','');return;}
 const key=dpUpcomingKey(ticker),entry=dpUpcomingFor(ticker);
 const paint=()=>{
  if(!sameUser(activeUid)||dpUpcomingKey(ticker)!==key||val('paTarget').toUpperCase()!==ticker||host.hidden)return;
  const e=entry.event;
  if(entry.status==='loading')show('—','Checking date…');
  else if(entry.status==='error')show('Date unavailable','');
  else if(!e)show('Date unavailable','No date reported in next 90 days');
  else{const days=(Date.parse(e.date)-Date.parse(v909NYDay()))/86400000;show(earnDate(e.date),[days===0?'Today':days+' days',earnTiming[e.hour],'Finnhub estimate'].filter(Boolean).join(' · '));}
 };
 paint();
 if(host._earnEntry!==entry){host._earnEntry=entry;entry.promise.then(paint,paint);}
}
function dpHighlightSelectedTicker(ticker){
 const identity=document.getElementById('dpStockIdentity');if(!identity)return;
 if(identity.dataset.selected===ticker)return;identity.dataset.selected=ticker;
 const host=document.getElementById('watchList');if(!host)return;
 for(const row of host.querySelectorAll('.quote-row[data-symbol]')){const selected=String(!!ticker&&row.dataset.symbol===ticker);if(row.dataset.selected!==selected)row.dataset.selected=selected;}
}
// BEGIN display-only Finnhub valuation (no engine, history or chart dependencies).
const dpValNumbers={cap:new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',notation:'compact',maximumFractionDigits:2}),pe:new Intl.NumberFormat('en-US',{maximumFractionDigits:2})};
const dpValPositive=n=>Number.isFinite(n)&&n>0;
const dpValCache=new Map();
let dpValScope='',dpValFlight=null;
function dpValCancel(){
 if(dpValFlight){clearTimeout(dpValFlight.timer);dpValFlight.controller.abort();dpValFlight=null;}
}
function dpValPaint(data){
 const cap=dpValPositive(data?.marketCapUsd)?dpValNumbers.cap.format(data.marketCapUsd):'N/A';
 const basis={peTTM:'Trailing 12-month P/E',peExclExtraTTM:'Trailing P/E excluding extraordinary items',peBasicExclExtraTTM:'Basic trailing P/E excluding extraordinary items'}[data?.peBasis];
 const trailing=basis&&dpValPositive(data?.peTtm)?dpValNumbers.pe.format(data.peTtm)+'×':'N/A';
 txt('dpValCap',cap);txt('dpValTrailing',trailing);
 $('dpValCap').title=cap==='N/A'?'Finnhub market capitalization unavailable':'Finnhub USD market capitalization · cached provider snapshot';
 $('dpValTrailing').title=trailing==='N/A'?'Positive trailing P/E unavailable':'Finnhub · '+basis+' · cached provider snapshot';
 if(typeof fiReady!=='undefined'&&fiReady)fiPaintOverview();
}
function dpRenderValuation(ticker){
 const host=$('dpValuation');if(!host)return;
 const scope=authorized&&sameUser(activeUid)&&dpHasFinn()?JSON.stringify([activeUid,dpCredentialGeneration]):'';
 if(scope!==dpValScope){dpValCancel();dpValCache.clear();dpValScope=scope;}
 host.hidden=!ticker;
 if(!ticker||!scope||!validTicker(ticker)){
  dpValCancel();dpValPaint(null);return;
 }
 if(dpValFlight&&dpValFlight.ticker!==ticker)dpValCancel();
 const old=dpValCache.get(ticker),now=Date.now();
 if(old&&now-old.at<old.ttl){dpValPaint(old.data);return;}
 dpValPaint(null);
 if(dpValFlight||marketBusy||app.hidden)return;
 const controller=new AbortController(),flight={ticker,controller,timer:null};
 dpValFlight=flight;
 const active=()=>dpValFlight===flight&&!controller.signal.aborted&&authorized&&sameUser(activeUid)&&dpHasFinn()&&scope===JSON.stringify([activeUid,dpCredentialGeneration])&&marketContext?.ticker===ticker&&val('paTarget').toUpperCase()===ticker;
 // Selection completes first, so fundamentals never delay quote/history or chart loading.
 flight.timer=setTimeout(async()=>{
  if(!active()||app.hidden){if(dpValFlight===flight)dpValFlight=null;return;}
  let data=null,ttl=300000;
  try{
   const r=await dpMarket('finn-valuation',{target:ticker},controller.signal);
   if(r.ticker===ticker&&r.source==='Finnhub'){data=r;ttl=1800000;}
  }catch{}
  if(!active())return;
  dpValFlight=null;dpValCache.delete(ticker);dpValCache.set(ticker,{data,ttl,at:Date.now()});
  while(dpValCache.size>32)dpValCache.delete(dpValCache.keys().next().value);
  dpValPaint(data);
 },750);
}
 // END display-only Finnhub valuation.
function renderWorkspace(){const target=val('paTarget').toUpperCase(),matched=marketContext?.ticker===target?marketContext:null,hasBars=target&&historyTicker===target,q=matched?.quote,headerTarget=matched||hasBars?target:'';txt('dpStockTitle',headerTarget?(headerTarget+(matched?.company?' · '+matched.company:'')):'');dpSetUI($('dpStockIdentity'),'hidden',!headerTarget);dpHighlightSelectedTicker(headerTarget);dpRenderHeaderEarnings(headerTarget);dpRenderValuation(headerTarget);dpSetLogo($('dpStockIdentity'),headerTarget);$('dpSearchClear').hidden=!val('paTarget');const validPrice=Number.isFinite(q?.price)&&q.price>0&&Number.isFinite(Date.parse(q.asOf));const priceEl=$('dpStockPrice');priceEl.hidden=!headerTarget;priceEl.classList.toggle('v904-price-unavailable',!validPrice);txt('dpStockPrice',!headerTarget?'':validPrice?money(q.price):'Price unavailable');priceEl.title=validPrice?quoteText(q):'Finnhub price unavailable';txt('v104StockAge',validPrice?(Date.now()-Date.parse(q.asOf)>120000?'Last reported · ':'Finnhub · ')+(Number.isFinite(Date.parse(q.asOf))?dpStockTime.format(new Date(q.asOf)):'Invalid Date'):'');dpAnimateQuote(priceEl,headerTarget,validPrice?q.price:NaN,Date.parse(q?.asOf),Date.now()-Date.parse(q?.asOf)<60000);const ch=validPrice&&q.previousClose>0?(q.price/q.previousClose-1):NaN;txt('dpStockChange',Number.isFinite(ch)?(ch>=0?'+':'−')+money(Math.abs(q.price-q.previousClose))+' ('+(ch>=0?'+':'')+pct(ch)+')':'');$('dpStockChange').hidden=!Number.isFinite(ch);$('dpStockChange').className=Number.isFinite(ch)?ch>=0?'pro-pos':'pro-neg':'';dpSyncPriceChart();renderOptions();if(typeof fiReady!=='undefined'&&fiReady)fiPaintOverview();}
let overviewSymbols=dpOverviewSelection();let overviewGen=0,overviewLast=0,overviewFlight=false,overviewCredential=-1,overviewTimes={};
let overviewQuotes={};
function dpOverviewStamp(){
 const latest=Math.max(0,...Object.values(overviewQuotes).map(q=>Date.parse(q?.asOf)).filter(Number.isFinite));
 const date=latest?new Date(latest):null,now=new Date();
 const sameDay=date&&date.toDateString()===now.toDateString();
 txt('dpOverviewLatest',date?'Latest quote · '+(sameDay?dpStockTime:dpStockStamp).format(date):'Quotes unavailable');
 dpSetUI($('dpOverviewLatest'),'title',date?'Latest individual quote · '+dpStockStamp.format(date)+' · not a simultaneous refresh':'Quotes unavailable');
}
function clearOverview(){++overviewGen;overviewLast=0;overviewTimes={};overviewQuotes={};dpOverviewStamp();const host=$('dpOverview');host.replaceChildren();for(const [t,n] of overviewSymbols){const d=document.createElement('div');d.className='pro-stat v904-market-card v103-card';d.dataset.symbol=t;const label=document.createElement('div');label.className='v904-market-label';const name=document.createElement('b');name.textContent=t;const desc=document.createElement('small');desc.textContent=n;label.append(dpLogo(t),name,desc);const strong=document.createElement('strong');strong.textContent='—';const change=document.createElement('small');change.className='v902-change';change.textContent='—';const meta=document.createElement('small');meta.className='dp-quote-meta';d.append(label,strong,change,meta);host.append(d);}const cached=dpWatchCacheRead();for(const [t] of overviewSymbols){const c=cached[t];if(c)paintOverview(t,{price:c.price,previousClose:c.prevClose,asOf:new Date(c.updatedAt).toISOString(),source:c.source});}}
// Match the watchlist's display choice without sending backup prices to analysis.
window.dpSyncOverviewRow=t=>{
 if(!app.hidden&&overviewSymbols.some(x=>x[0]===t))paintOverview(t);
};
function paintOverview(t,q){
 const i=overviewSymbols.findIndex(x=>x[0]===t),d=$('dpOverview').children[i],old=overviewQuotes[t];
 const row=!t.includes('/')&&watchIsOn()&&getWatchSymbols().includes(t)?watchPrice(t):null;
 if(row){
  if(d&&old?.price===row.price&&old?.previousClose===row.prevClose&&old?.source===row.source&&
     Date.parse(old.asOf)===row.updatedAt&&old.watchRow&&d.dataset.stale===String(Date.now()-row.updatedAt>120000))return;
  q={price:row.price,previousClose:row.prevClose,source:row.source,asOf:new Date(row.updatedAt).toISOString(),watchRow:true};
 }
 const stamp=Date.parse(q?.asOf);
 if(!d||!q||!Number.isFinite(q.price)||q.price<=0||!Number.isFinite(stamp))return;if(row||stamp>=(overviewTimes[t]||0)){overviewTimes[t]=stamp;overviewQuotes[t]=row?q:{...q,previousClose:q.previousClose>0?q.previousClose:old?.previousClose};}else if(q.previousClose>0&&old){overviewQuotes[t]={...old,previousClose:q.previousClose};}q=overviewQuotes[t];if(!q)return;const price=d.querySelector('strong');dpSetUI(price,'textContent',row?fmtPrice(q.price):money(q.price));dpAnimateQuote(price,t,q.price,Date.parse(q.asOf),Date.now()-Date.parse(q.asOf)<60000);const sm=d.querySelector('.v902-change'),change=row?row.pct:q.previousClose>0?100*(q.price/q.previousClose-1):NaN;dpSetUI(sm,'textContent',Number.isFinite(change)?(change>=0?'+':'')+change.toFixed(2)+'%'+(t.endsWith('/USD')?' · ~24h':' · Day'):t.endsWith('/USD')?'':'Change unavailable');dpSetUI(sm,'hidden',t.endsWith('/USD')&&!Number.isFinite(change));dpSetUI(sm,'className','v902-change '+(Number.isFinite(change)?change>=0?'pro-pos':'pro-neg':''));const meta=d.querySelector('.dp-quote-meta');dpSetUI(meta,'textContent',(Number.isFinite(Date.parse(q.asOf))?dpStockStamp.format(new Date(q.asOf)):'Invalid Date')+(Date.now()-Date.parse(q.asOf)>120000?' · Last reported':''));dpSetUI(meta,'title',quoteText(q));dpSetUI(d,'title',quoteText(q));d.dataset.stale=String(Date.now()-Date.parse(q.asOf)>120000);dpOverviewStamp();}
async function refreshOverview(manual=false){if(!dpHasFinn()){if(manual)toast('Connect Finnhub in API settings.');return;}if(!authorized||document.hidden||app.hidden)return;if(overviewCredential!==dpCredentialGeneration){clearOverview();overviewCredential=dpCredentialGeneration;}if(manual)refreshQuotes(true);for(const [t] of overviewSymbols){const q=t.endsWith('/USD')?quotes[t]:dpSharedQuote(t);if(q||!t.includes('/'))paintOverview(t,q);}await finnCrypto(manual);}

document.addEventListener('dpTradeInvalidated',e=>{const t=e.detail;if(marketContext?.ticker===t){marketContext={...marketContext,quote:null};renderWorkspace();}const i=overviewSymbols.findIndex(x=>x[0]===t);if(i>=0){delete overviewQuotes[t];dpOverviewStamp();const d=$('dpOverview').children[i];if(d){d.querySelector('strong').textContent='—';d.querySelector('.v902-change').hidden=false;d.querySelector('.v902-change').textContent='Awaiting fresh trade';d.querySelector('.dp-quote-meta').textContent='';d.removeAttribute('title');d.dataset.stale='false';}}});
document.addEventListener('dpCryptoTrade',e=>{if(!app.hidden&&overviewCredential===dpCredentialGeneration)paintOverview(e.detail.pair,e.detail);});
// Four account-specific cards; this editor never changes the research target or engine.
const oe=$('dpOverviewEditor'),oeQuery=$('dpOverviewQuery'),oeResults=$('dpOverviewResults');
let oeDraft=[],oeActive=0,oeOwner=null,oeSeq=0,oeTimer=null,oeAbort=null,oeBusy=false,oeDrag=-1;
function oeCancelSearch(){++oeSeq;clearTimeout(oeTimer);oeAbort?.abort();oeAbort=null;oeResults.replaceChildren();}
function oeButton(text,label,action,cls=''){const b=document.createElement('button');b.type='button';b.textContent=text;b.title=label;b.setAttribute('aria-label',label);b.className=cls;b.onclick=action;return b;}
function oeLabel(t,n){const box=document.createElement('span');box.className='dp-oe-label';const b=document.createElement('strong'),sm=document.createElement('small');b.textContent=t;sm.textContent=n;sm.title=n;box.append(b,sm);return box;}
function oeMove(from,to){if(oeBusy||from<0||to<0||from>=4||to>=4||from===to)return;const selected=oeDraft[oeActive][0];oeDraft.splice(to,0,oeDraft.splice(from,1)[0]);oeActive=oeDraft.findIndex(x=>x[0]===selected);oeRender();oeSearch();}
function oeSelect(i){if(oeBusy)return;oeActive=i;oeQuery.value='';oeRender();oeSearch();oeQuery.focus();}
function oeRender(){const host=$('dpOverviewSlots');host.replaceChildren();for(const [i,[t,n]] of oeDraft.entries()){
 const row=document.createElement('div');row.className='dp-oe-row';row.dataset.active=String(i===oeActive);
 const grip=document.createElement('span');grip.className='dp-oe-grip';grip.textContent='⠿';grip.title='Drag to reorder';grip.draggable=!oeBusy;grip.addEventListener('dragstart',e=>{oeDrag=i;e.dataTransfer?.setData('text/plain',String(i));if(e.dataTransfer)e.dataTransfer.effectAllowed='move';});grip.addEventListener('dragend',()=>oeDrag=-1);
 row.addEventListener('dragover',e=>{if(oeDrag>=0)e.preventDefault();});row.addEventListener('drop',e=>{e.preventDefault();const from=oeDrag;oeDrag=-1;oeMove(from,i);});
 const pick=oeButton('','Replace '+t,()=>oeSelect(i),'dp-oe-select');pick.append(dpLogo(t),oeLabel(t,n));pick.setAttribute('aria-pressed',String(i===oeActive));pick.disabled=oeBusy;
 const up=oeButton('↑','Move '+t+' up',()=>oeMove(i,i-1),'dp-oe-move'),down=oeButton('↓','Move '+t+' down',()=>oeMove(i,i+1),'dp-oe-move');up.disabled=oeBusy||i===0;down.disabled=oeBusy||i===3;row.append(grip,pick,up,down);host.append(row);
 }$('dpOverviewQueryLabel').textContent='Replace card '+(oeActive+1)+' · '+(oeDraft[oeActive]?.[0]||'');}
function oeCandidates(q,rows){const key=q.trim().toLowerCase(),extras=[...dpOverviewDefaults,['DIA','Dow Jones Industrial Average ETF']].filter(([t,n])=>!key||t.toLowerCase().includes(key)||n.toLowerCase().includes(key)).map(([ticker,company])=>({ticker,company}));const merged=new Map();for(const row of [...extras,...rows]){const t=String(row.ticker||'').toUpperCase();if(!/^[A-Z][A-Z0-9.\-]{0,15}$/.test(t)&&!['BTC/USD','ETH/USD'].includes(t))continue;merged.set(t,{ticker:t,company:String(row.company||t).slice(0,100)});}const rank=x=>x.ticker.toLowerCase()===key?0:x.company.toLowerCase().startsWith(key)?1:x.ticker.toLowerCase().startsWith(key)?2:3;return [...merged.values()].sort((a,b)=>rank(a)-rank(b)).slice(0,12);}
function oeShowResults(rows){oeResults.replaceChildren();for(const row of rows){const used=oeDraft.some((x,i)=>i!==oeActive&&x[0]===row.ticker);const b=oeButton('',used?row.ticker+' already selected':'Select '+row.ticker,()=>{if(oeBusy||!sameUser(oeOwner)||used)return;oeDraft[oeActive]=[row.ticker,row.company];oeQuery.value='';oeRender();oeSearch();});b.append(dpLogo(row.ticker),oeLabel(row.ticker,row.company));b.disabled=used||oeBusy;if(used){const mark=document.createElement('small');mark.textContent='Added';b.append(mark);}oeResults.append(b);}}
function oeSearch(){oeCancelSearch();if(!oe.open||oeBusy||!sameUser(oeOwner))return;const q=oeQuery.value.trim(),seq=oeSeq;if(!q){$('dpOverviewStatus').textContent='Search stocks, ETFs, Bitcoin or Ethereum.';return;}const local=v103CachedSearch(q);const rows=oeCandidates(q,local.rows);oeShowResults(rows);$('dpOverviewStatus').textContent=rows.length?'':'No local matches.';
 if(local.exact)return;if(!dpHasFinn()){$('dpOverviewStatus').textContent='Connect Finnhub for more search results.';return;}oeTimer=setTimeout(async()=>{const controller=new AbortController();oeAbort=controller;try{const remote=await v103RemoteSearch(q,controller.signal);if(seq!==oeSeq||!oe.open||!sameUser(oeOwner)||controller.signal.aborted)return;const matches=oeCandidates(q,[...local.rows,...remote]);oeShowResults(matches);$('dpOverviewStatus').textContent=matches.length?'':'No matching symbols.';}catch(e){if(seq===oeSeq&&oe.open&&!controller.signal.aborted)$('dpOverviewStatus').textContent=rows.length?'Showing local results · provider unavailable':'Search unavailable. Try again.';}},250);}
window.dpApplyOverviewPrefs=()=>{const next=dpOverviewSelection();if(JSON.stringify(next)===JSON.stringify(overviewSymbols))return;overviewSymbols=next;clearOverview();for(const [t] of overviewSymbols){const q=t.includes('/')?quotes[t]:dpSharedQuote(t);if(q||!t.includes('/'))paintOverview(t,q);} };
$('dpOverviewEdit').onclick=()=>{if(!sameUser(activeUid)||!dataRef||oe.open)return;oeOwner=activeUid;oeDraft=dpOverviewSelection();oeActive=0;oeBusy=false;oeQuery.disabled=false;$('dpOverviewSave').disabled=false;$('dpOverviewReset').disabled=false;oeQuery.value='';oeRender();oe.showModal();oeSearch();oeQuery.focus();};
oeQuery.addEventListener('input',oeSearch);
oeQuery.addEventListener('keydown',e=>{if(e.key==='ArrowDown'){const first=oeResults.querySelector('button:not(:disabled)');if(first){e.preventDefault();first.focus();}}else if(e.key==='Enter'){const first=oeResults.querySelector('button:not(:disabled)');if(first){e.preventDefault();first.click();}}});
$('dpOverviewEditorClose').onclick=()=>{if(!oeBusy)oe.close();};
$('dpOverviewReset').onclick=()=>{if(!oeBusy){oeDraft=dpOverviewNormalize(null);oeActive=0;oeQuery.value='';oeRender();oeSearch();}};
oe.addEventListener('cancel',e=>{if(oeBusy)e.preventDefault();});
oe.addEventListener('close',()=>{oeCancelSearch();oeDraft=[];oeOwner=null;oeDrag=-1;});
$('dpOverviewSave').onclick=async()=>{if(oeBusy||!sameUser(oeOwner)||!dataRef)return;const uid=oeOwner,value=JSON.stringify(dpOverviewNormalize(oeDraft));oeBusy=true;oeCancelSearch();oeQuery.disabled=true;$('dpOverviewSave').disabled=true;$('dpOverviewReset').disabled=true;oeRender();$('dpOverviewStatus').textContent='Saving…';try{await dataRef.child('preferences').child('marketOverview').set(value);if(!sameUser(uid)||oeOwner!==uid)return;window.dpApplyOverviewPrefs();syncWatchlistStream();refreshOverview(true);oeBusy=false;oe.close();}catch{if(sameUser(uid)&&oeOwner===uid){oeBusy=false;oeQuery.disabled=false;$('dpOverviewSave').disabled=false;$('dpOverviewReset').disabled=false;oeRender();$('dpOverviewStatus').textContent='Unable to sync changes. Please retry.';}}};
document.addEventListener('dpDashboardVisibility',()=>{if(!authorized){if(oe.open){oeBusy=false;oe.close();}window.dpApplyOverviewPrefs();}});
$('dpOverviewRefresh').onclick=()=>refreshOverview(true);
setInterval(()=>{if(overviewCredential!==dpCredentialGeneration){clearOverview();overviewCredential=dpCredentialGeneration;}if(!app.hidden&&!app.querySelector('[data-page=market]').hidden)refreshOverview()},5000);
const v105Tabs=['Finn','Alpaca','Claude'];function v105SelectTab(name,focus=false){for(const n of v105Tabs){const tab=$('v105Tab'+n),active=n===name;tab.setAttribute('aria-selected',String(active));tab.tabIndex=active?0:-1;$('v105Panel'+n).hidden=!active;if(active&&focus)tab.focus();}}for(const [i,n] of v105Tabs.entries()){const tab=$('v105Tab'+n);tab.onclick=()=>v105SelectTab(n);tab.onkeydown=e=>{const next=e.key==='ArrowRight'?(i+1)%v105Tabs.length:e.key==='ArrowLeft'?(i+v105Tabs.length-1)%v105Tabs.length:e.key==='Home'?0:e.key==='End'?1:-1;if(next>=0){e.preventDefault();v105SelectTab(v105Tabs[next],true);}};}
$('dpSettingsOpen').onclick=()=>{document.getElementById('profileMenu').open=false;if(app.hidden)document.querySelector('[data-pro=market]').click();if(!$('dpSettings').open)$('dpSettings').showModal()};$('dpSettingsClose').onclick=()=>$('dpSettings').close();nav.addEventListener('click',()=>renderWorkspace());clearOverview();renderWorkspace();
if(shell){let priorAccount=typeof currentAccount==='undefined'?'':currentAccount;const syncResearchIdentity=()=>{const uid=typeof activeUid==='undefined'?null:activeUid,account=typeof currentAccount==='undefined'?'':currentAccount;if(uid!==researchUid||account!==priorAccount){const identityChanged=uid!==researchUid;researchUid=uid;priorAccount=account;if(identityChanged)setAlpaca('off','Alpaca disconnected');resetOptions();marketContext=null;lastTarget='';bars=[];historyTicker='';dataLabel='';++quoteSeq;txt('paMarketStatus','');clearOverview();renderWorkspace();if($('dpSettings').open)$('dpSettings').close()}};document.addEventListener('dpAuthAccountChanged',syncResearchIdentity);setInterval(syncResearchIdentity,300);}
if(shell){let previousUid=null;setInterval(()=>{const uid=typeof activeUid==='undefined'?null:activeUid;if(uid!==previousUid){if(previousUid!==null){bars=[];historyTicker='';dataLabel='';++quoteSeq;app.querySelectorAll('input:not([type=checkbox]),textarea').forEach(i=>i.value='');app.querySelectorAll('input[type=checkbox]').forEach(i=>i.checked=false);v109PrefsUid=undefined;optionInputs();renderWorkspace();if(authorized)window.dpRestoreWorkspace();else page('market',false)}previousUid=uid}},500)}
let v106OptionPaint=null;function v106ScheduleOptionPaint(){if(v106OptionPaint!==null)return;v106OptionPaint=setTimeout(()=>{v106OptionPaint=null;if(authorized&&!app.hidden&&!document.hidden)renderOptions();},750);}
document.addEventListener('dpMarketQuotes',e=>{if(app.hidden)return;const target=val('paTarget').toUpperCase(),q=e.detail[target];if(q&&marketContext?.ticker===target&&Date.parse(q.asOf)>=Date.parse(marketContext.quote?.asOf||'1970-01-01')){const old=marketContext.quote;marketContext={...marketContext,quote:q};if(!old||old.asOf!==q.asOf||old.price!==q.price||old.previousClose!==q.previousClose){const el=$('dpStockPrice');txt('dpStockPrice',money(q.price));el.hidden=false;el.classList.remove('v904-price-unavailable');el.title=quoteText(q);txt('v104StockAge','Finnhub · '+(Number.isFinite(Date.parse(q.asOf))?dpStockTime.format(new Date(q.asOf)):'Invalid Date'));dpAnimateQuote(el,target,q.price,Date.parse(q.asOf),Date.now()-Date.parse(q.asOf)<60000);const ch=q.previousClose>0?q.price/q.previousClose-1:NaN;txt('dpStockChange',Number.isFinite(ch)?(ch>=0?'+':'−')+money(Math.abs(q.price-q.previousClose))+' ('+(ch>=0?'+':'')+pct(ch)+')':'');$('dpStockChange').hidden=!Number.isFinite(ch);$('dpStockChange').className=Number.isFinite(ch)?ch>=0?'pro-pos':'pro-neg':'';dpSyncPriceChart();v106ScheduleOptionPaint();}}if(overviewCredential!==dpCredentialGeneration){clearOverview();overviewCredential=dpCredentialGeneration;}for(const [t] of overviewSymbols)if(e.detail[t])paintOverview(t,e.detail[t]);});
function v105InvalidateAlpaca(){v105AlpacaEnabled=false;++dpAlpacaGeneration;++quoteSeq;bars=[];historyTicker='';dataLabel='';if(marketContext)marketContext={...marketContext,historySource:null,fetchedAt:null,warnings:[],shadowHistoryResponse:null,historyAudit:null};resetOptions();setAlpaca('off','Credentials changed; connect Alpaca.');renderWorkspace();}
function v105InvalidateFinn(keepCache){if(keepCache!==true)dpWatchCacheClear();v105FinnEnabled=false;dpKeysChanged();++quoteSeq;marketContext=null;bars=[];historyTicker='';dataLabel='';resetOptions();clearOverview();renderWorkspace();}
$('paFinnKey').addEventListener('input',v105InvalidateFinn);
for(const id of ['paAlpacaKey','paAlpacaSecret'])$(id).addEventListener('input',v105InvalidateAlpaca);
for(const id of ['dpFeed','dpEnv'])$(id).addEventListener('change',v105InvalidateAlpaca);
$('v105FinnDisconnect').onclick=()=>{if(dpVaultEligible())return dpVaultDisconnect('Finn');$('paFinnKey').value='';v105InvalidateFinn();saveDevice('Finn');};
$('v105AlpacaDisconnect').onclick=()=>{if(dpVaultEligible())return dpVaultDisconnect('Alpaca');$('paAlpacaKey').value='';$('paAlpacaSecret').value='';v105InvalidateAlpaca();saveDevice('Alpaca');};
$('dpFinnTest').onclick=async()=>{const uid=activeUid,gen=dpCredentialGeneration;finnState('busy','Checking Finnhub…');try{const symbols=[...new Set(['SPY',...(watchIsOn()?getWatchSymbols():[]),...dpPollingSymbols()])].filter(t=>/^[A-Z][A-Z0-9.\-]{0,15}$/.test(t)).slice(0,30),batches=[];
 // For saved-account cold starts, isolate the mandatory SPY verification
 // from slower sibling tickers. Fetch every remaining symbol exactly once,
 // in parallel, with the existing twelve-symbol cap.
 const isolated=dpVaultUsing('finnhub')&&!v105FinnEnabled;
 if(isolated)batches.push(symbols.slice(0,1));
 for(let i=isolated?1:0;i<symbols.length;i+=12)batches.push(symbols.slice(i,i+12));const sent=Date.now(),[first,...rest]=batches.map(batch=>dpMarket('finn-quotes',{symbols:batch}));
 // Saved credentials stay server-side. Start the existing authenticated relay
 // concurrently with REST, without enabling quotes until the REST test passes.
 if(dpVaultUsing('finnhub')&&!v105FinnEnabled){finnVerifying=true;dpStreamTick();}
for(const r of rest)r.catch(()=>{});const d=await first;if(uid!==activeUid||gen!==dpCredentialGeneration)return;if(!d.quotes?.SPY)throw Error('No valid Finnhub quote returned.');v105FinnEnabled=true;finnVerifying=false;finnLastREST=Date.now();if(d.rateLimited)quoteRetryAt=Math.max(quoteRetryAt,Date.now()+30000);for(const t of symbols){finnPollAt.set(t,sent);v106PollSpend.push(sent);}dpPublishQuotes(d.quotes);dpWatchCacheSave();rest.forEach((r,i)=>r.then(x=>{if(uid!==activeUid||gen!==dpCredentialGeneration||!v105FinnEnabled)return;if(x.rateLimited)quoteRetryAt=Math.max(quoteRetryAt,Date.now()+30000);dpPublishQuotes(x.quotes);dpWatchCacheSave();},()=>{for(const t of batches[i+1])finnPollAt.delete(t);}));finnState('limited','Finnhub REST verified; connecting stream');syncWatchlistStream();saveDevice('Finn');if(val('paTarget')&&!marketBusy)$('paFetch').click();}catch(e){if(uid===activeUid&&gen===dpCredentialGeneration){if(finnVerifying)dpStopStreams();finnState('error',e.message);}}};
$('dpAlpacaTest').onclick=async()=>{const uid=activeUid,gen=dpAlpacaGeneration;setAlpaca('busy','Checking Alpaca…');try{const d=await dpMarket('market',{target:'SPY',historyOnly:true});if(uid!==activeUid||gen!==dpAlpacaGeneration)return;const ok=!!d.bars?.length;v105AlpacaEnabled=ok;setAlpaca(ok?'on':'error',ok?'Historical data verified':'No historical bars returned.');if(ok){
 // Finnhub already verified? Start the existing gated snapshot scheduler now,
 // rather than waiting up to one full three-second stream tick.
 if(dpHasFinn())dpStreamTick();
 saveDevice('Alpaca');if(val('paTarget')&&!marketBusy)$('paFetch').click();
}}catch(e){if(uid===activeUid&&gen===dpAlpacaGeneration)setAlpaca('error',e.message)}};
/* v902 local vault below */
// Options, autocomplete, connection indicators, and account-scoped automatic local vault.
var v109PrefsUid;
function optionInputs(){
 const uid=sameUser(activeUid)?activeUid:null,input=$('dpDte'),base=dpSLToday(),origin=dpSLModelOrigin();
 if(uid!==v109PrefsUid){v109PrefsUid=uid;dpSLPreset='this-week';dpSLSelectedDate=null;if(uid)try{localStorage.removeItem('dp-options-prefs:v1:'+uid);}catch{}}
 let d=dpSLSelectedDate?dpSLDateDays(dpSLSelectedDate,base):dpSLPresetDte(dpSLPreset||'this-week',base,origin);
 if(!dpSLValidDte(d,base,origin)){dpSLSelectedDate=null;dpSLPreset='this-week';d=dpSLDefaultDte(base,origin);}
 const value=d===null?'':String(d);if(input.value!==value)input.value=value;
 dpSLSyncCalendar(base,origin);
 return {dte:d,expiration:d===null?null:dpSLDateOffset(base,d)};
}
function resetOptions(){++optionSeq;clearTimeout(optionTimer);optionContext=null;optionKey='';optionError='';optionFlight=null;optionAt=0;}
// The watchlist can display extended-hours prints. Analysis requires
// a quote from this regular session and the latest completed daily close.
function dpRegularQuote(q,now){
 const session=globalThis.dpExchange?.state(now);
 if(!q||session?.market!=='regular')return null;
 const stamp=Date.parse(q.asOf);
 return stamp>=dpExchange.hours(session.day).open&&stamp<=now&&now-stamp<=120000?{...q}:null;
}
const dpSessionChecks=new WeakMap();
function dpCompletedHistory(history,now){
 const calendar=globalThis.dpExchange,last=calendar?.expectedCompleted(now,1)?.[0];
 if(!last||history.at(-1)?.date!==last)return false;
 const cached=dpSessionChecks.get(history);
 if(cached?.last===last)return cached.ok;
 // Preserve shorter listing histories. Verify every available session in
 // the structural lookback plus initialization and SMA200 window.
 const count=history.length;
 const ok=count>=60&&calendar.inspectRecent(history.slice(-count),now,count).ok;
 dpSessionChecks.set(history,{last,ok});
 return ok;
}
function dpAnalysisInput(t=val('paTarget').toUpperCase(),inputs=optionInputs()){
 const current=t&&marketContext?.ticker===t?marketContext:null,matched=!!current&&t===val('paTarget').toUpperCase()&&authorized&&researchUid===activeUid;
 const now=Date.now(),history=matched&&historyTicker===t?dpHistoryWindow(bars):[];
 const rows=dpCompletedHistory(history,now)?history:[];

 return {ticker:matched?t:'',company:current?.company,quote:matched?dpRegularQuote(current.quote,now):null,provenance:matched?current.provenance:null,inputs,historySource:matched&&historyTicker===t?dataLabel:'',warnings:matched?current.warnings||[]:[],includeBacktest:!!$('dpLocalAnalysis').open,bars:rows,fetchedAt:matched?current.fetchedAt:null};
}
function dpFinishSnapshot(snap,inputs){const d=snap.inputs.dte;snap.inputs.expiration=d?inputs.expiration:null;return snap;}
function analysisSnapshot(t=val('paTarget').toUpperCase(),now=Date.now(),inputs=optionInputs()){return dpFinishSnapshot(DPV9.technicalSnapshot(dpAnalysisInput(t,inputs),now),inputs);}
function dpIndicatorSummary(s){
 const m=s?.matched?s.technical?.metrics||{}:{},spot=s?.matched?s.spot:null;
 const finite=Number.isFinite,fmt=(v,n=1)=>finite(v)?v.toFixed(n):'—';
 const rsi=finite(m.rsi)?[fmt(m.rsi),m.rsi<=30?'Oversold':m.rsi>=70?'Overbought':'Neutral',m.rsi<=30||m.rsi>=70?'amber':'']:['—','Unavailable',''];
 const atr=finite(m.atr)&&m.atr>=0?[m.atr.toFixed(2),finite(m.price)&&m.price>0?(100*m.atr/m.price).toFixed(2)+'% of daily close':'Daily volatility','']:['—','Unavailable',''];
 const macd=finite(m.macd)?[fmt(m.macd,3),finite(m.signal)?m.macd>m.signal?'Above signal':m.macd<m.signal?'Below signal':'At signal':'Signal unavailable',finite(m.signal)?m.macd>m.signal?'up':m.macd<m.signal?'down':'':'']:['—','Unavailable',''];
 const sma=finite(m.sma20)&&finite(spot)&&spot>0?[spot>m.sma20?'Above SMA 20':spot<m.sma20?'Below SMA 20':'At SMA 20',m.sma20.toFixed(2),spot>m.sma20?'up':spot<m.sma20?'down':'']:['—','SMA 20 unavailable',''];
 const trend=m.trendContext||({up:'Bullish',down:'Bearish',flat:'Neutral'})[m.trend];
 return {RSI:rsi,ATR:atr,MACD:macd,SMA:sma,Trend:trend?[trend,'',/^bullish\b/i.test(trend)?'up':/^bearish\b/i.test(trend)?'down':'']:['—','Unavailable','']};
}
function dpRenderIndicatorSummary(s){
 for(const [name,[value,note,tone]] of Object.entries(dpIndicatorSummary(s))){
  const el=$('dpTI'+name),sub=$('dpTI'+name+'Note');if(!el||!sub)continue;
  dpSetUI(el,'textContent',(name==='ATR'&&value!=='—'?'$':'')+value);
  dpSetUI(sub,'textContent',(name==='SMA'&&value!=='—'?'$':'')+note);dpSetUI(sub,'hidden',!note);
  if(el.dataset.tone!==tone)el.dataset.tone=tone;
  const noteTone=name==='RSI'||name==='MACD'?tone:'';
  if(sub.dataset.tone!==noteTone)sub.dataset.tone=noteTone;
  const missing=value==='—';if(el.dataset.missing!==String(missing))el.dataset.missing=String(missing);
 }
}
function renderLocalAnalysis(s){
 dpRenderIndicatorSummary(s);
 const {technical:t,quality:q}=s,m=t.metrics,f=(n,fmt)=>Number.isFinite(n)?fmt(n):'—',trend=m.trendContext||({up:'Bullish',down:'Bearish',flat:'Neutral'})[m.trend]||'—';
 if($('dpLocalAnalysis').open){
 const putRows=(id,items)=>{const h=$(id),k=JSON.stringify(items);if(h._key===k)return;h._key=k;h.replaceChildren();for(const [a,b] of items){const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=a;dd.textContent=b;h.append(dt,dd);}};
 putRows('dpLocalMetrics',[['Trend',trend],['Weekly trend',({up:'Bullish',down:'Bearish',flat:'Neutral'})[m.weeklyTrend]||'—'],['RSI (14)',f(m.rsi,n=>n.toFixed(1))],['ATR (14)',f(m.atr,money)],['Annualized volatility',f(t.volatility,pct)],['Relative volume',f(t.relativeVolume,n=>n.toFixed(2)+'×')],['SMA 20',f(m.sma20,money)]]);
 putRows('dpAdvancedMetrics',[['MACD',f(m.macd,n=>n.toFixed(3))],...[10,20,30,60].map(n=>[n+'-session volatility',f(t.volatilityProfile?.windows[n],pct)]),['EWMA volatility',f(t.volatilityProfile?.ewma,pct)],['Volatility dispersion',f(t.volatilityRatio,n=>n.toFixed(2)+'×')]]);
 const d=s.inputs.expiration;txt('dpExpiry',d?'Target date: '+d+' · '+s.inputs.dte+' calendar days (not a verified listed expiration)':'Expiration analysis off');const quant=s.quantitative;txt('dpHorizonReason',!s.inputs.dte?'Off — enter DTE to enable':quant?'Historical ±1σ estimate':q.options.reasons[0]);putRows('dpQuantMetrics',quant?[['Expected move (1σ)',f(quant.expectedMove,money)],['Lower boundary',f(quant.lower,money)],['Upper boundary',f(quant.upper,money)],['Volatility used',f(quant.volatility,pct)]]:[]);$('dpRankDetails').hidden=!quant;putRows('dpRankMetrics',quant?['support','resistance'].flatMap(side=>(s.relevance?.[side]||[]).map(z=>['#'+z.rank+' '+z.tier+' '+side,f(z.distance,money)+' · '+(z.withinBoundary?'Inside':'Outside')+' band'])):[]);
 const back=t.backtest;txt('dpBacktestSummary',back?Object.entries(back.horizons).map(([h,v])=>h+'D: '+v.windows+' windows').join(' · ')+(Object.values(back.horizons).some(v=>v.windows<30)?' · Limited sample':' · Descriptive only'):'Insufficient validated history');const bt=$('dpBacktest'),bk=JSON.stringify(back);if(bt._key!==bk){bt._key=bk;bt.replaceChildren();const add=(str)=>{const el=document.createElement('p');el.textContent=str;bt.append(el);};if(!back)add('Insufficient validated history.');else{add(`${back.historyBars} completed sessions; 60-session initial warm-up. Nonoverlapping walk-forward windows per horizon; immediate zones are historical structural references; independent confirmation is not established. Samples across horizons are not independent.`);for(const [h,v] of Object.entries(back.horizons)){const c=v.coverage;add(`${h} sessions · ${v.windows} windows${v.windows<30?' · small sample, insufficient for calibration':''} · terminal coverage ${c.terminal}/${c.eligible} · full-path coverage ${c.path}/${c.eligible} (historical ±1σ band)`);for(const side of ['support','resistance']){const x=v[side];add(`${side}: ${x.eligible} eligible, ${x.touch} approached or crossed, ${x.hold} held, ${x.break} broke, ${x.reject}/${x.followup} rejected (0.5 ATR, full 4-bar follow-up), ${x.reclaim} reclaimed within 3 sessions.`);}}add('Descriptive counts only. No probability or profitability claims; same-series evaluation, gaps, missing sessions and limited listing history constrain inference.');for(const [h,v] of Object.entries(back?.horizons||{})){for(const [group,items] of [['Level type',v.byType],['Heuristic strength bucket',v.byTouches]]){add(h+' sessions · '+group+' (multiple levels per window; not independent)');for(const [k,x] of Object.entries(items||{}))add(k+': '+x.touch+'/'+x.eligible+' approaches; '+x.hold+' holds, '+x.break+' breaks, '+x.reclaim+' reclaims.');}}}}
 }
 renderCatalyst(s);
 const reason=[...q.technical.reasons,...(s.strikeRecovery?['Dated strike references use '+s.strikeRecovery.sessions+' strictly checked recent sessions since '+s.strikeRecovery.firstSession+'; earlier unverified history is excluded. Historical-volatility estimates, not calibrated probabilities.']:q.options.reasons)].join('\n');for(const id of ['dpQualityBadge','dpQualityQuick']){const badge=$(id);dpSetUI(badge,'textContent',q.status);if(badge.dataset.quality!==q.status)badge.dataset.quality=q.status;dpSetUI(badge,'title',reason);}txt('dpQualityReasons',reason);txt('dpQualitySummary',q.status==='Unavailable'?'Select a stock':q.status==='Poor'?s.reason:!s.quote?s.reason:/IEX/i.test(t.historySource)?'IEX single-exchange history':q.status==='Limited'?'See data limitations':'Basic data checks passed');
 if(!$('dpLocalAnalysis').open)return;
 const host=$('v112LevelEvidence'),key=JSON.stringify([dpPresentationLevels(s),t.historySource,t.volatilityMethod]);if(host._key!==key){host._key=key;host.replaceChildren();host.hidden=!s.matched;const add=(tag,text)=>{const el=document.createElement(tag);el.textContent=text;host.append(el);};if(s.matched){add('small',t.historySource||'Source unavailable');if(t.volatilityMethod)add('small',t.volatilityMethod+'; historical volatility, not implied volatility.');for(const side of ['support','resistance'])for(const [i,z] of ((dpPresentationLevels(s)?.[side]||[])).entries()){add('b',`${side} ${z.tier} · ${z.source}`);const ev=z.evidence;add('small',dpShelfEvidenceLabel(z));if((z.recovered||z.presentation?.anchorMatch)&&ev?.observations?.length)add('small','Observed anchors: '+ev.observations.map(p=>p.date).join(', '));if(z.gapSearch)add('small','Expanded nearby search triggered: initial gap exceeded 1 ATR.');}}}
}
var catalystKey='',catalystSeq=0,catalystResult='Not checked.',catalystHorizon='',autoEventTimer=0,autoEventKey='',autoEventUid=null,ipoDrafts=new Map(),autoEventSeen=new Set();
function renderCatalyst(s){if(autoEventUid!==activeUid){autoEventUid=activeUid;$('dpAutoEvents').checked=false;autoEventKey='';autoEventSeen?.clear();ipoDrafts?.clear();clearTimeout(autoEventTimer);}const k=s.matched?activeUid+'|'+s.ticker:'';if(k!==catalystKey){catalystKey=k;++catalystSeq;catalystResult='Not checked.';$('dpEventDate').value='';for(const id of ['dpIPODate','dpIPOPrice','dpIPOSource'])$(id).value=ipoDrafts?.get(k)?.[id]||'';$('dpCheckEvents').disabled=!k;}const d=s.inputs.expiration,event=$('dpEventDate').value,day=v909NYDay(),h=day+'|'+(d||'30-day');if(h!==catalystHorizon){catalystHorizon=h;++catalystSeq;catalystResult='Not checked for this horizon.';}txt('dpEventResult',catalystResult);queueAutoEvent();renderIPO(s);txt('dpEventManual',!event?'Enter a date you independently verified.':event<day?'Date has passed.':!d?'Enter DTE to compare with the target date.':event<=d?'Catalyst falls inside the selected horizon. Verify timing and potential gap risk.':'Catalyst is after the selected horizon.');}
function renderIPO(s){const date=$('dpIPODate').value,price=Number($('dpIPOPrice').value),source=$('dpIPOSource').value,day=v909NYDay();let validSource=false;try{validSource=new URL(source).protocol==='https:'}catch{}const age=(Date.parse(day)-Date.parse(date))/86400000;const valid=s.matched&&Number.isFinite(age)&&age>=0&&age<365&&price>0&&Number.isFinite(price)&&validSource;txt('dpIPOReference',valid?'Event reference: '+money(price)+' · '+date+' · user-supplied source; not independently verified.':'Optional: enter a recent listing date, positive offer price and HTTPS source.');}
for(const id of ['dpIPODate','dpIPOPrice','dpIPOSource'])$(id).addEventListener('input',()=>{if(catalystKey)ipoDrafts.set(catalystKey,Object.fromEntries(['dpIPODate','dpIPOPrice','dpIPOSource'].map(x=>[x,$(x).value])));renderIPO(analysisSnapshot());});
function queueAutoEvent(){const key=catalystKey+'|'+catalystHorizon;if(!$('dpAutoEvents').checked||!catalystKey||(autoEventKey===key||autoEventSeen?.has(key))||!catalystResult.startsWith('Not checked'))return;clearTimeout(autoEventTimer);autoEventTimer=setTimeout(()=>{if(!$('dpAutoEvents').checked||!catalystKey||key!==catalystKey+'|'+catalystHorizon||!catalystResult.startsWith('Not checked'))return;autoEventKey=key;if(autoEventSeen.size>=256)autoEventSeen.clear();autoEventSeen.add(key);$('dpCheckEvents').click();},1200);}
$('dpAutoEvents').addEventListener('change',()=>{clearTimeout(autoEventTimer);queueAutoEvent();});
$('dpEventDate').addEventListener('input',()=>renderCatalyst(analysisSnapshot()));
$('dpCheckEvents').onclick=async()=>{const s=analysisSnapshot();if(!s.matched)return;const key=catalystKey,seq=++catalystSeq,day=v909NYDay(),end=s.inputs.expiration||new Date(Date.parse(day+'T00:00:00Z')+30*86400000).toISOString().slice(0,10);catalystResult='Checking provider earnings calendar…';txt('dpEventResult',catalystResult);try{const r=await dpMarket('finn-earnings',{target:s.ticker,from:day,to:end});if(seq!==catalystSeq||key!==catalystKey)return;if(r.ticker!==s.ticker||r.from!==day||r.to!==end||!Array.isArray(r.events))throw Error('Mismatched calendar');catalystResult=r.events.length?`Finnhub earnings dates (${day}–${end}): `+r.events.map(e=>e.date+(e.hour?' ('+e.hour+')':'')).join(', ')+'. Dates may change; verify with issuer.':`No earnings returned for ${day}–${end}; coverage is not guaranteed.`;}catch{if(seq!==catalystSeq||key!==catalystKey)return;catalystResult='Calendar unavailable — verify manually.';}txt('dpEventResult',catalystResult);};
function dpStrikeCandidates(s){return s.strikes??DPV9.strikeCandidates(s);}
function dpStrikeView(s){return !s?.canEvaluate&&s?.strikeRecovery?{...s,...s.strikeRecovery,canEvaluate:true}:s;}
function dpRenderLegacyStrikeLevels(s){
 s=dpStrikeView(s);
 const host=$('dpStrikeLevels');if(!host)return;
 host.hidden=!s.matched;if(host.hidden){host._slKey='';return;}
 dpSLRenderDate(s.inputs.dte);
 const dte=s.inputs.dte,eligible=Number.isInteger(dte)&&dte>=1&&dte<=90&&!!s.inputs.expiration&&s.canEvaluate===true;
 const data=eligible?dpStrikeCandidates(s):{put:[null,null,null],call:[null,null,null]},key=JSON.stringify([s.ticker,dte,s.inputs.expiration,eligible,s.strikeBasis,s.horizon?.issueSession,s.horizon?.modelDays,s.spot,data,s.quality?.options?.reasons,s.strikeRecovery?.sessions]);
 if(host._slKey===key)return;host._slKey=key;

 const summary=$('dpSLQuant');summary.parentElement.hidden=!dte;summary.hidden=!dte;summary.textContent=!dte?'':eligible?'Structural strike references · '+dte+'D · '+(s.strikeBasis==='completed-close'?'completed '+s.horizon.issueSession+' close '+money(s.spot)+' · '+s.horizon.modelDays+'D from close · ':'live reference '+money(s.spot)+' · ')+'historical volatility · not calibrated probabilities'+(s.strikeRecovery?' · '+s.strikeRecovery.sessions+' strictly checked recent sessions; earlier discontinuity excluded':''):(s.quality?.options?.reasons?.[0]||'Historical strike references unavailable');
 summary.title='Shared support/resistance zones and ATR buffer, with expiration-adjusted historical expected move. Estimated levels are labeled separately. Not listed strikes or OTM probabilities.';
 for(const side of ['put','call'])for(let i=0;i<3;i++){
  const x=data[side][i],cell=$('dpSL-'+side+'-'+i);
  const otm=cell.querySelector('.dp-sl-otm');otm.hidden=true;otm.textContent='';otm.title='';
  dpSetUI(cell.querySelector('strong'),'textContent',x?money(x.price):'—');
  dpSetUI(cell.querySelector('.dp-sl-pct'),'textContent',x?(x.pct>0?'+':'')+x.pct.toFixed(2)+'%':'—');
  dpSetUI(cell.querySelector('.dp-sl-ref'),'textContent',x?(x.stage===4?'Estimated · historical volatility':x.stage===3?'Estimated · structural midpoint':(side==='put'?'Below ':'Above ')+money(x.edge)+(' · historical reference')+(x.insideHalfMove?' · inside ½ move':'')):'Insufficient level');
  cell.title=x?(x.stage===4?'Historical volatility estimate: '+x.multiplier+'× expected move · not observed support/resistance, implied volatility or a verified option strike':x.stage===3?'Estimated midpoint between '+x.anchors.map(money).join(' and ')+' · not observed support/resistance or verified option strike':x.tier+' · '+'historical structural reference · confirmation unverified'+(x.insideHalfMove?' · within half the historical expected move; closer strike exposure':'')+' · structural target, not verified option strike'):'No distinct eligible level';
 }
}
// The same pinned intelligence engine runs off the UI thread. At most one job
// is in flight and one latest job is queued. No API keys or account IDs go to it.
var dpAnalysisWorkerState,dpAnalysisWorkerDisabled,dpLastPainted;
function dpAnalysisStop(){const w=dpAnalysisWorkerState;if(!w)return;clearTimeout(w.timer);w.worker.terminate();dpAnalysisWorkerState=null;}
function dpWorkerQuoteCurrent(snapshot,submitted,current,now){
 snapshot=dpStrikeView(snapshot);
 if(snapshot.ticker!==submitted.ticker||submitted.bars.at(-1)?.date!==globalThis.dpExchange?.expectedCompleted(now,1)?.[0])return false;
 const used=snapshot.quote;
 if(!used){
  if(!snapshot.canEvaluate)return true;
  const origin=submitted.bars.at(-1),h=DPV9.completedStrikeHorizon(now,submitted.inputs.dte,origin?.date);
  return snapshot.strikeBasis==='completed-close'&&snapshot.spot===origin?.close&&!!h&&h.expirationDate===submitted.inputs.expiration&&h.expirationDate===snapshot.horizon?.expirationDate&&h.modelDays===snapshot.horizon.modelDays;
 }
 if(used.symbol!==submitted.ticker||!dpRegularQuote(used,now)||(snapshot.canEvaluate&&snapshot.horizon?.expirationDate!==submitted.inputs.expiration))return false;
 const age=now-Date.parse(used.asOf);
 return age>=0&&age<=120000&&snapshot.spot===used.price&&
  ['symbol','asOf','price','previousClose','source'].every(k=>used[k]===submitted.quote?.[k]&&used[k]===current?.[k]);
}
function dpAnalysisJobCurrent(job){
 return sameUser(job.uid)&&job.uid===researchUid&&job.gen===dpCredentialGeneration&&job.alpacaGen===dpAlpacaGeneration&&
  marketContext?.ticker===job.input.ticker&&val('paTarget').toUpperCase()===job.input.ticker&&historyTicker===job.input.ticker&&
  dpHistoryWindow(bars)===job.input.bars&&optionInputs().expiration===job.input.inputs.expiration&&!!$('dpLocalAnalysis').open===job.input.includeBacktest&&
  JSON.stringify([DPV9.levelPolicy,DPV9.levelParameters])===job.policyKey;
}
function dpStrikePending(dte,resetTechnical=true){
 if(resetTechnical){dpRenderIndicatorSummary(null);dpSyncPriceChart();}dpSLRenderDate(dte);
 const host=$('dpStrikeLevels');host.hidden=false;host._slKey='';

 $('dpSLQuant').parentElement.hidden=true;$('dpSLQuant').hidden=true;$('dpSLQuant').textContent='';
 for(const side of ['put','call'])for(let i=0;i<3;i++){const cell=$('dpSL-'+side+'-'+i);dpSetUI(cell.querySelector('strong'),'textContent','—');dpSetUI(cell.querySelector('.dp-sl-pct'),'textContent','—');dpSetUI(cell.querySelector('.dp-sl-ref'),'textContent','Calculating…');cell.querySelector('.dp-sl-otm').hidden=true;cell.querySelector('.dp-sl-otm').textContent='';dpSetUI(cell,'title','Waiting for current validated analysis');}
}
function dpAnalysisFallback(w){if(dpAnalysisWorkerState!==w)return;dpAnalysisStop();dpAnalysisWorkerDisabled=true;renderOptions();}
function dpAnalysisSend(w,job){
 w.busy=job;w.queued=null;
 const {bars:rows,...input}=job.input,changed=w.rows!==rows;
 const message={id:++w.seq,now:job.now,input,policy:job.policy,...(changed?{dataset:{bars:rows}}:{})};
 job.id=message.id;
 try{w.worker.postMessage(message);w.rows=rows;w.timer=setTimeout(()=>dpAnalysisFallback(w),25000);}catch{dpAnalysisFallback(w);}
}
function dpAnalysisSubmit(job){
 let w=dpAnalysisWorkerState;
 if(w&&(w.uid!==job.uid||w.gen!==job.gen||w.alpacaGen!==job.alpacaGen||w.ticker!==job.input.ticker||w.history!==job.input.bars)){dpAnalysisStop();w=null;}
 if(!w){
  try{
   const worker=new Worker('analysis-worker-refactor.js?v=v5.1.1-history3');
   w={worker,uid:job.uid,gen:job.gen,alpacaGen:job.alpacaGen,ticker:job.input.ticker,history:job.input.bars,seq:0};dpAnalysisWorkerState=w;
   worker.onmessage=e=>{
    if(dpAnalysisWorkerState!==w)return;
    const j=w.busy,m=e.data;if(!j||m?.id!==j.id)return;
    clearTimeout(w.timer);w.busy=null;
    if(!m.ok||!m.snapshot){dpAnalysisFallback(w);return;}
    if(w.latest===j&&dpAnalysisJobCurrent(j)){
     // A formerly valid quote must not survive invalidation or age expiry.
     if(dpWorkerQuoteCurrent(m.snapshot,j.input,marketContext?.quote,Date.now())){
      dpPaintOptions(dpFinishSnapshot(m.snapshot,j.input.inputs));
     }else{renderOptions();return;}
    }
    if(w.queued)dpAnalysisSend(w,w.queued);
   };
   worker.onerror=()=>dpAnalysisFallback(w);worker.onmessageerror=()=>dpAnalysisFallback(w);
  }catch{dpAnalysisWorkerDisabled=true;dpPaintSynchronous(job.input,job.now);return;}
 }
 w.latest=job;
 if(w.busy){w.queued=job;return;}
 dpAnalysisSend(w,job);
}
function dpPaintSynchronous(input,now){
 const result=DPV9.technicalSnapshot(input,now);
 if((result.quote||dpStrikeView(result).strikeBasis==='completed-close')&&!dpWorkerQuoteCurrent(result,input,marketContext?.quote,Date.now())){
  dpStrikePending(input.inputs.dte);
  setTimeout(renderOptions,0);
  return;
 }
 dpPaintOptions(dpFinishSnapshot(result,input.inputs));
}
function renderOptions(){

 const input=dpAnalysisInput(),now=Date.now();
 if(!input.ticker||!input.bars.length||!sameUser(activeUid)||typeof Worker!=='function'||dpAnalysisWorkerDisabled){
  dpAnalysisStop();dpPaintSynchronous(input,now);return;
 }
 const previous=dpLastPainted;
 if(!previous||previous.uid!==activeUid||previous.s.ticker!==input.ticker||previous.s.inputs.expiration!==input.inputs.expiration||!Number.isFinite(previous.s.spot)||(!input.quote&&previous.s.quote)||(dpStrikeView(previous.s).strikeBasis==='completed-close'&&dpExchange.state(now).market==='regular')||((now-Date.parse(input.quote?.asOf)>120000)&&previous.s.quote))dpStrikePending(input.inputs.dte,!previous||previous.uid!==activeUid||previous.s.ticker!==input.ticker||!Number.isFinite(previous.s.spot)||(!input.quote&&previous.s.quote));
 const policy={schema:1,id:DPV9.levelPolicy,params:DPV9.levelParameters};
 dpAnalysisSubmit({input,now,uid:activeUid,gen:dpCredentialGeneration,alpacaGen:dpAlpacaGeneration,policy,policyKey:JSON.stringify([policy.id,policy.params])});
}
function dpRangeModel(s){
 const levels=s?.technical?.rankedLevels;
 const support=levels?.support?.find(z=>z.tier==='Immediate');
 const resistance=levels?.resistance?.find(z=>z.tier==='Immediate');
 const spot=s?.spot,low=s?.ranges?.immediate?.low??support?.high,high=s?.ranges?.immediate?.high??resistance?.low;
 if(!s?.matched||!support||!resistance||![spot,low,high].every(v=>Number.isFinite(v)&&v>0)||high<=low)return null;
 const position=(spot-low)/(high-low)*100;
 return {spot,low,high,position,below:(low/spot-1)*100,above:(high/spot-1)*100,dynamic:support.kind==='dynamic'||resistance.kind==='dynamic',supportDynamic:support.kind==='dynamic',resistanceDynamic:resistance.kind==='dynamic',provisional:[support,resistance].some(z=>z.presentation?.confirmationVerified!==true),live:!!s.quote,label:position<0?'Below support':position>100?'Above resistance':position<=25?'Very close to support':position<40?'Near support':position<=60?'Middle of range':position<75?'Near resistance':'Very close to resistance'};
}
function dpSyncPriceChart(s){
 if(!window.DPPriceChart)return;
 const ticker=authorized&&researchUid===activeUid&&marketContext?.ticker===val('paTarget').toUpperCase()?marketContext.ticker:'';
 const snapshot=s||((dpLastPainted?.uid===activeUid&&dpLastPainted?.s?.ticker===ticker)?dpLastPainted.s:null);
 window.DPPriceChart.sync({ticker,scope:ticker?[activeUid,dpCredentialGeneration,dpAlpacaGeneration,ticker].join('|'):'',history:ticker&&historyTicker===ticker?bars:null,quote:ticker?marketContext.quote:null,levels:snapshot?.ticker===ticker?dpPresentationLevels(snapshot):null,canLoad:!!ticker&&dpHasKeys(),feed:dpCredentials().feed,load:signal=>dpMarket('intraday',{target:ticker},signal),loadWeek:signal=>dpMarket('intraday',{target:ticker,chartVersion:'week-v1'},signal)});
}
var dpQuoteDeadline;
function dpPresentationLevels(s){
 const historical=s?.expandedDisplayLevels??s?.displayLevels??s?.technical?.rankedLevels;
 if(!s?.estimatedReferences)return historical;
 const levels={};for(const side of ['support','resistance'])levels[side]=[...(historical?.[side]||[]),...(s.estimatedReferences[side]||[])];
 return levels;
}
function dpShelfEvidenceLabel(z){if(z?.estimated)return 'Estimated price reference · '+(z.method==='interpolated-log-gap'?'spacing between observed tiers':'ATR-based spacing')+' · not observed structure or a forecast · excluded from strike calculations';if(z?.recovered)return 'Historical reference only · '+(z.kind==='confirmed'?'multiple mature events':'tentative single-event evidence')+' · predictive confirmation unverified · excluded from strike calculations';const p=z?.presentation;return p?(p.anchorMatch?'Source anchors match':'Source anchor match unavailable')+' · '+p.origin+(p.provisionalPivot?' · latest pivot provisional':'')+' · confirmation unverified':'Historical reference · confirmation unverified';}
function dpPaintOptions(s){
 clearTimeout(dpQuoteDeadline);
 if(s.quote){
  const close=dpExchange.closeTime(dpExchange.state(Date.now()).day);
  const end=Math.min(close,Date.parse(s.quote.asOf)+120001);
  dpQuoteDeadline=setTimeout(()=>{if(authorized&&!app.hidden&&dpLastPainted?.s===s)renderOptions();},Math.max(0,end-Date.now()));
 }
 dpLastPainted={s,uid:activeUid,historyRows:bars};dpRenderStrikeLevels(s);dpSyncPriceChart(s);txt('dpLevelBasis',s.historyFallback?s.reason+(s.strikeRecovery?' · Strikes: '+s.strikeRecovery.sessions+' checked recent sessions':''):s.matched&&Number.isFinite(s.spot)?'Reference price: '+money(s.spot)+(s.quote?' · validated quote':' · historical reference'):s.reason);$('dpLevelBasis').hidden=!s.historyFallback&&!!(s.matched&&Number.isFinite(s.spot)&&/^Live Finnhub price/i.test(s.priceBasis));for(const side of ['support','resistance']){const name=side==='support'?'Support':'Resistance',zones=dpPresentationLevels(s)?.[side]||[];for(const [tier,id] of [['Immediate','v113'+name],['Intermediate','v114'+name+'Secondary'],['Intermediate 2','v116'+name+'Mid'],['Major structural','v115'+name+'Major']]){const z=zones.find(x=>x.tier===tier);if(tier==='Intermediate 2')$('v116'+name+'MidRow').hidden=false;const label=$(id)?.closest?.('.dp-struct-tier')?.querySelector('small.pro-note');if(label)dpSetUI(label,'textContent',z?.estimated?(tier==='Major structural'?'Major reference (est.)':tier+' (est.)'):tier);txt(id,z?money(z.low)+(z.high===z.low?'':' – '+money(z.high)):'—');txt(id+'Status',z?dpShelfEvidenceLabel(z)+' · '+money(z.distance)+' away':s.matched?(tier==='Major structural'?'Insufficient distinct major structure':'No separate eligible zone'):'');}const ref=s.technical.dynamicReferences?.[side];$('v116'+name+'RefRow').hidden=!ref;txt('v116'+name+'Ref',ref?money(ref.value):'');txt('v116'+name+'RefStatus',ref?ref.source+' · not confirmed':'');}renderLocalAnalysis(s);if(arReady){arRefresh(s);arLevelTips();}}
setInterval(()=>{if(authorized&&!app.hidden&&!document.hidden&&marketContext?.ticker===val('paTarget').toUpperCase()&&!marketBusy)renderWorkspace();},15000);
$('dpLocalAnalysis').addEventListener('toggle',()=>{
 if($('dpLocalAnalysis').open){
  txt('dpBacktestSummary','Calculating historical validation…');
  const bt=$('dpBacktest');bt.replaceChildren();
  // The next result must repaint the cleared body even when its data is unchanged.
  bt._key=null;
 }
 renderOptions();
});
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&authorized&&!app.hidden)renderWorkspace();});
// Calendar targets are session-validated. No date-free strike calculation is rendered.
var dpSLSelectedDate=null,dpSLPreset='this-week',dpSLMonth=null;
function dpSLMarketDate(now=new Date(Date.now())){return (dpSLMarketDate.formatter??=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'})).formatToParts(now).filter(p=>p.type!=='literal').reduce((a,p)=>(a[p.type]=p.value,a),{});}
function dpSLToday(){const p=dpSLMarketDate();return p.year+'-'+p.month+'-'+p.day;}
function dpSLDateOffset(base,n){return new Date(Date.parse(base+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);}
function dpSLDateDays(value,base=dpSLToday()){if(!/^\d{4}-\d{2}-\d{2}$/.test(value||''))return null;const t=Date.parse(value+'T00:00:00Z');if(!Number.isFinite(t)||new Date(t).toISOString().slice(0,10)!==value)return null;const n=(t-Date.parse(base+'T00:00:00Z'))/86400000;return Number.isInteger(n)&&n>=1&&n<=90?n:null;}
function dpSLModelOrigin(){return dpExchange.expectedCompleted(Date.now(),1)?.[0]??null;}
function dpSLValidDte(d,base=dpSLToday(),origin=dpSLModelOrigin()){
 if(!Number.isInteger(d)||d<1||d>90)return false;
 const target=dpSLDateOffset(base,d);
 return dpExchange.session(target)===true&&(!origin||dpSLDateDays(target,origin)!==null);
}
function dpSLPresetDte(preset,base=dpSLToday(),origin=dpSLModelOrigin()){
 const day=Date.parse(base+'T00:00:00Z');if(!Number.isFinite(day)||dpExchange.session(base)===null)return null;
 const weekday=new Date(day).getUTCDay(),friday=(5-weekday+7)%7;
 const thisFriday=weekday===6?6:friday;
 const preceding=(end,min)=>{for(let d=end;d>=min;d--)if(dpSLValidDte(d,base,origin))return d;return null;};
 const week=preceding(thisFriday,1)??preceding(thisFriday+7,thisFriday+3);
 if(preset==='next-day'){for(let d=1;d<=90;d++)if(dpSLValidDte(d,base,origin))return d;return null;}
 if(preset==='this-week')return week;
 if(preset==='next-week')return preceding(thisFriday+7,thisFriday+3);
 if(preset==='monthly'){
  for(let m=0;m<4;m++){const first=new Date(day);first.setUTCDate(1);first.setUTCMonth(first.getUTCMonth()+m);const third=15+(5-first.getUTCDay()+7)%7;first.setUTCDate(third);const d=(first.getTime()-day)/86400000;const target=preceding(d,d-4);if(target!==null&&target>(week??0))return target;}
 }
 return null;
}
function dpSLDefaultDte(base=dpSLToday(),origin=dpSLModelOrigin()){
 return dpSLPresetDte('this-week',base,origin);
}
function dpSLRenderDate(dte){
 const b=$('dpSLCalendar'),label=$('dpSLCalendarLabel'),nlabel=$('dpSLCalendarDte');if(!b||!label)return;
 const n=Number(dte),base=dpSLToday(),valid=dpSLValidDte(n,base),date=valid?dpSLDateOffset(base,n):null;
 const display=date?(dpSLRenderDate.formatter??=new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'})).format(new Date(date+'T00:00:00Z')):null;
 dpSetUI(label,'textContent',display||'Choose date');
 if(nlabel){dpSetUI(nlabel,'textContent',display?n+' DTE':'');dpSetUI(nlabel,'hidden',!display);}
 dpSetUI(b,'title',display?'Target date '+date+' · calendar days, not a verified listed expiration':'Choose a valid expiration date');
}
function dpSLSyncCalendar(base=dpSLToday(),origin=dpSLModelOrigin()){
 const b=$('dpSLCalendar'),label=$('dpSLCalendarLabel'),input=$('dpDte');if(!b||!label)return;
 const key=JSON.stringify([base,origin,dpSLSelectedDate,dpSLPreset,input.value]);
 if(dpSLSyncCalendar.last===key)return;
 dpSLSyncCalendar.last=key;
 for(const preset of $('dpStrikeLevels').querySelectorAll('[data-sl-preset]')){
  const d=dpSLPresetDte(preset.dataset.slPreset,base,origin),enabled=d!==null;
  if(preset.disabled===enabled)preset.disabled=!enabled;
  const pressed=String(enabled&&!dpSLSelectedDate&&preset.dataset.slPreset===(dpSLPreset||'this-week'));
  if(preset.getAttribute('aria-pressed')!==pressed)preset.setAttribute('aria-pressed',pressed);
  const title=enabled?'Target '+dpSLDateOffset(base,d)+' · '+d+' calendar days; not a verified listed expiration':'Unavailable: closed market or outside model horizon';if(preset.title!==title)preset.title=title;
 }
 const custom=!!dpSLSelectedDate;
 if(b.getAttribute('aria-pressed')!==String(custom))b.setAttribute('aria-pressed',String(custom));label.hidden=false;dpSLRenderDate(input.value);
}
function dpSLDatePreview(){const value=$('dpSLDate').value,n=dpSLDateDays(value),valid=dpSLValidDte(n);$('dpSLDateValue').textContent=value?value.slice(5,7)+'/'+value.slice(8,10)+'/'+value.slice(0,4):'mm/dd/yyyy';$('dpSLDateHint').textContent=n===null?'Choose a future date within 90 calendar days.':!valid?'Choose an open exchange session within the model horizon.':n+' calendar day'+(n===1?'':'s')+' to target expiration';$('dpSLDateApply').disabled=!valid;}
function dpSLMonthKey(date){return date.slice(0,7);}
function dpSLMonthMove(month,n){const d=new Date(month+'-01T00:00:00Z');d.setUTCMonth(d.getUTCMonth()+n);return d.toISOString().slice(0,7);}
function dpSLPickerOpen(open){const picker=$('dpSLDatePicker'),toggle=$('dpSLDateToggle');picker.hidden=!open;toggle.setAttribute('aria-expanded',String(open));if(open){dpSLRenderPicker();const day=$('dpSLDateGrid').querySelector('[aria-pressed="true"]:not(:disabled),button:not(:disabled)');day?.focus();}}
function dpSLRenderPicker(){
 const base=dpSLToday(),origin=dpSLModelOrigin(),min=dpSLMonthKey(base),max=dpSLMonthKey(dpSLDateOffset(base,90));
 if(!dpSLMonth||dpSLMonth<min||dpSLMonth>max)dpSLMonth=min;
 const first=new Date(dpSLMonth+'-01T00:00:00Z'),grid=$('dpSLDateGrid'),selected=$('dpSLDate').value;
 $('dpSLMonthLabel').textContent=(dpSLRenderPicker.formatter??=new Intl.DateTimeFormat('en-US',{month:'long',year:'numeric',timeZone:'UTC'})).format(first);
 $('dpSLMonthPrev').disabled=dpSLMonth<=min;$('dpSLMonthNext').disabled=dpSLMonth>=max;
 const cells=[];for(let i=0;i<first.getUTCDay();i++){const span=document.createElement('span');span.setAttribute('aria-hidden','true');cells.push(span);}
 const count=new Date(Date.UTC(first.getUTCFullYear(),first.getUTCMonth()+1,0)).getUTCDate();
 for(let i=1;i<=count;i++){const date=dpSLMonth+'-'+String(i).padStart(2,'0'),button=document.createElement('button'),n=dpSLDateDays(date,base);button.type='button';button.textContent=String(i);button.dataset.slDate=date;button.disabled=!dpSLValidDte(n,base,origin);button.setAttribute('aria-label',date+(button.disabled?' unavailable':' · '+n+' DTE'));button.setAttribute('aria-pressed',String(date===selected));if(date===base)button.setAttribute('aria-current','date');cells.push(button);}
 grid.replaceChildren(...cells);
}
$('dpSLCalendar').addEventListener('click',()=>{const today=dpSLToday(),date=$('dpSLDate');date.value=dpSLSelectedDate&&dpSLValidDte(dpSLDateDays(dpSLSelectedDate,today))?dpSLSelectedDate:'';dpSLMonth=dpSLMonthKey(date.value||today);dpSLPickerOpen(false);dpSLDatePreview();$('dpSLDateDialog').returnValue='cancel';$('dpSLDateDialog').showModal();});
$('dpSLDateToggle').addEventListener('click',()=>dpSLPickerOpen($('dpSLDatePicker').hidden));
for(const [id,n] of [['dpSLMonthPrev',-1],['dpSLMonthNext',1]])$(id).addEventListener('click',()=>{if($(id).disabled)return;dpSLMonth=dpSLMonthMove(dpSLMonth,n);dpSLRenderPicker();});
$('dpSLDateGrid').addEventListener('click',e=>{const button=e.target.closest('button[data-sl-date]');if(!button||button.disabled||!dpSLValidDte(dpSLDateDays(button.dataset.slDate)))return;$('dpSLDate').value=button.dataset.slDate;dpSLDatePreview();dpSLPickerOpen(false);$('dpSLDateToggle').focus();});
$('dpSLDateDialog').addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('dpSLDatePicker').hidden){e.preventDefault();e.stopPropagation();dpSLPickerOpen(false);$('dpSLDateToggle').focus();}});
$('dpSLDateDialog').addEventListener('close',()=>{const dialog=$('dpSLDateDialog');dpSLPickerOpen(false);if(dialog.returnValue!=='apply')return;const date=$('dpSLDate').value,n=dpSLDateDays(date);if(!dpSLValidDte(n))return;dpSLSelectedDate=date;dpSLPreset=null;$('dpDte').value=String(n);$('dpDte').dispatchEvent(new Event('input',{bubbles:true}));});
$('dpDte').addEventListener('input',()=>{dpSLSyncCalendar();renderOptions();});
$('dpStrikeLevels').addEventListener('click',e=>{const b=e.target.closest('button[data-sl-preset]');if(!b||b.disabled)return;const d=dpSLPresetDte(b.dataset.slPreset);if(d===null)return;dpSLSelectedDate=null;dpSLPreset=b.dataset.slPreset;const input=$('dpDte');input.value=String(d);input.dispatchEvent(new Event('input',{bubbles:true}));});
// Search requests are debounced and isolated from stale results.
let suggestSeq=0,suggestTimer=0,suggestAbort=null,suggestRows=[],suggestIndex=-1;
function closeSuggestions(){++suggestSeq;clearTimeout(suggestTimer);suggestAbort?.abort();suggestRows=[];suggestIndex=-1;$('paCandidates').replaceChildren();$('paTarget').setAttribute('aria-expanded','false');$('paTarget').removeAttribute('aria-activedescendant')}
$('dpResearchWatchToggle').onclick=()=>toggleWatch();
window.dpResearchSelect=ticker=>{if(validTicker(ticker)&&authorized)chooseSuggestion({ticker});};
function chooseSuggestion(row){closeSuggestions();$('paTarget').value=row.ticker;$('paTarget').dispatchEvent(new Event('input'));closeSuggestions();earnChoose(row.ticker,row.company);requestSelectedStock()}
function requestSelectedStock(){
 if(marketBusy){pendingSelection={target:val('paTarget'),uid:activeUid};return;}
 $('paFetch').click();
}
const suggestions = $('paCandidates');
suggestions.addEventListener('click', event => {
  const option = event.target.closest('[data-suggestion]');
  const row = option && suggestRows[Number(option.dataset.suggestion)];
  if (row) chooseSuggestion(row);
});
function renderSuggestions(rows) {
  const fragment = document.createDocumentFragment();
  suggestRows = rows;
  suggestIndex = -1;
  for (const [i,row] of rows.entries()) {
    const button = document.createElement('button');
    button.type = 'button';
    button.id = 'dpSuggestion'+i;
    button.dataset.suggestion = i;
    button.setAttribute('role','option');
    button.setAttribute('aria-selected','false');
    const strong = document.createElement('strong'), small = document.createElement('small');
    strong.textContent = row.ticker;
    small.textContent = row.company;
    button.append(dpLogo(row.ticker),strong,small);
    fragment.append(button);
  }
  suggestions.replaceChildren(fragment);
  $('paTarget').setAttribute('aria-expanded',String(rows.length>0));
}
$('paTarget').addEventListener('input',()=>{closeSuggestions();const q=val('paTarget');if(!q||!dpHasFinn()||!authorized)return;const local=v103CachedSearch(q);if(local.rows.length)renderSuggestions(local.rows);if(local.exact){if(!local.rows.length)txt('paMarketStatus','No matching stocks.');return;}const seq=suggestSeq;suggestTimer=setTimeout(async()=>{const controller=new AbortController();suggestAbort=controller;try{const rows=await v103RemoteSearch(q,controller.signal);if(seq!==suggestSeq||q!==val('paTarget'))return;renderSuggestions(rows);if(!rows.length)txt('paMarketStatus','No matching stocks.')}catch(e){if(seq===suggestSeq&&!controller.signal.aborted)txt('paMarketStatus',local.rows.length?'Local search results · provider unavailable':e.message)}},150);});
$('paTarget').addEventListener('keydown',e=>{if(e.key==='Escape'){closeSuggestions();return}if((e.key==='ArrowDown'||e.key==='ArrowUp')&&suggestRows.length){e.preventDefault();suggestions.children[suggestIndex]?.setAttribute('aria-selected','false');suggestIndex=(suggestIndex+(e.key==='ArrowDown'?1:-1)+suggestRows.length)%suggestRows.length;suggestions.children[suggestIndex].setAttribute('aria-selected','true');$('paTarget').setAttribute('aria-activedescendant','dpSuggestion'+suggestIndex);$('dpSuggestion'+suggestIndex).scrollIntoView({block:'nearest'});}if(e.key==='Enter'){e.preventDefault();if(suggestIndex>=0)chooseSuggestion(suggestRows[suggestIndex]);else if(suggestRows.length&&suggestRows[0].ticker===val('paTarget').toUpperCase())chooseSuggestion(suggestRows[0]);else{closeSuggestions();requestSelectedStock()}}});$('dpSearchClear').onclick=()=>{$('paTarget').value='';delete $('paTarget').dataset.resolved;$('paTarget').dispatchEvent(new Event('input'));$('paTarget').focus()};document.addEventListener('pointerdown',e=>{if(!e.target.closest('.v902-search,#paCandidates'))closeSuggestions()});

document.addEventListener('dpDashboardVisibility',()=>{if(!authorized){++vaultEpoch;resetOptions();closeSuggestions();marketContext=null;bars=[];historyTicker='';dataLabel='';++quoteSeq;$('paTarget').value='';delete $('paTarget').dataset.resolved;$('dpRemember').checked=false;setAlpaca('off','Alpaca disconnected');renderWorkspace();}});
document.addEventListener('dpMarketError',e=>finnState('error',e.detail||'Market data unavailable'));
function setAlpaca(state,message){$('dpAlpacaTop').dataset.state=state;$('dpAlpacaTop').title=message;txt('dpAlpacaStatus',message)}

let vaultQueue=Promise.resolve(),vaultEpoch=0,vaultUid=null;
function sameUser(uid){return !!uid&&authorized&&activeUid===uid&&auth.currentUser?.uid===uid}
let v105VaultSession=0;
function saveLocalDevice(provider){if(!sameUser(activeUid)||!v105Tabs.includes(provider))return Promise.resolve();const uid=activeUid,session=v105VaultSession,raw=dpCredentials(),remember=$('v105Remember'+provider).checked;let patch={};if(provider==='Finn')patch.finnhubKey=remember?raw.finnhubKey:'';if(provider==='Claude')patch.claudeKey=remember?arKey:'';if(provider==='Alpaca'){if(remember&&!!raw.alpacaKey!==!!raw.alpacaSecret){txt('dpVaultStatus','Enter both Alpaca keys before saving.');return Promise.resolve();}patch={alpacaKey:remember?raw.alpacaKey:'',alpacaSecret:remember?raw.alpacaSecret:'',feed:raw.feed,environment:raw.environment};}++vaultEpoch;const guard=()=>sameUser(uid)&&session===v105VaultSession;vaultQueue=vaultQueue.catch(()=>{}).then(async()=>{if(!guard())return;try{const previous=await DPV9.deviceLoad(uid)||{};if(!guard())return;const c={finnhubKey:previous.finnhubKey||'',claudeKey:previous.claudeKey||'',alpacaKey:previous.alpacaKey||'',alpacaSecret:previous.alpacaSecret||'',feed:previous.feed,environment:previous.environment,...patch},any=c.finnhubKey||c.alpacaKey||c.claudeKey;if(any)await DPV9.deviceSave(uid,c,guard);else await DPV9.deviceForget(uid);if(guard()){localStorage.removeItem('dp9-vault:'+uid);txt('dpVaultStatus',any?'Selected provider keys encrypted on this browser.':'No provider keys saved on this browser.');}}catch{if(guard())txt('dpVaultStatus','Local storage unavailable; verify saved keys or clear site data.');}});return vaultQueue;}
function forgetLocalDevice(){const uid=activeUid,session=v105VaultSession;for(const n of v105Tabs)$('v105Remember'+n).checked=false;++vaultEpoch;vaultQueue=vaultQueue.catch(()=>{}).then(async()=>{if(!sameUser(uid)||session!==v105VaultSession)return;try{await DPV9.deviceForget(uid);localStorage.removeItem('dp9-vault:'+uid);if(sameUser(uid))txt('dpVaultStatus','All saved provider keys removed. Current connections remain active.');}catch{if(sameUser(uid))txt('dpVaultStatus','Could not remove keys; retry or clear site data.');}});return vaultQueue;}

async function restoreLocalDevice(uid){const epoch=++vaultEpoch;try{const c=await DPV9.deviceLoad(uid);if(!sameUser(uid)||epoch!==vaultEpoch)return;if(!c){if(localStorage.getItem('dp9-vault:'+uid))txt('dpVaultStatus','Old passphrase vault detected. Re-enter keys and enable Remember to replace it.');return;}$('dpRemember').checked=true;$('v105RememberFinn').checked=!!c.finnhubKey;$('v105RememberAlpaca').checked=!!(c.alpacaKey&&c.alpacaSecret);arSyncOwner();arKey=c.claudeKey||'';$('paClaudeKey').value=arKey;$('v105RememberClaude').checked=!!arKey;arKeyStatus();$('paFinnKey').value=c.finnhubKey||'';$('paAlpacaKey').value=c.alpacaKey||'';$('paAlpacaSecret').value=c.alpacaSecret||'';$('dpFeed').value=c.feed==='sip'?'sip':'iex';$('dpEnv').value=c.environment==='live'?'live':'paper';txt('dpVaultStatus','Saved keys restored.');dpKeysChanged();if(c.finnhubKey)$('dpFinnTest').click();if(c.alpacaKey&&c.alpacaSecret)$('dpAlpacaTest').click();if(arKey&&sameUser(uid))void arConnect(true);if(Object.keys(c).some(k=>!['finnhubKey','alpacaKey','alpacaSecret','feed','environment','claudeKey'].includes(k))&&sameUser(uid)){await saveDevice('Finn');}}catch{if(sameUser(uid))txt('dpVaultStatus','Saved credentials unavailable. Re-enter keys.')}}
// Account vault: distinguish saved server credentials from the selected session connection.
const dpVaultNames={Finn:'finnhub',Alpaca:'alpaca',Claude:'claude'};
const dpVaultInputs={Finn:['paFinnKey'],Alpaca:['paAlpacaKey','paAlpacaSecret'],Claude:['paClaudeKey']};
const dpVaultTests={Finn:'dpFinnTest',Alpaca:'dpAlpacaTest',Claude:'dpClaudeConnect'};
let dpVaultMode='checking',dpVaultBusy=false;
function dpVaultLabel(n,value){const last=$('v105Remember'+n).parentElement.lastChild;if(last?.nodeType===3)last.nodeValue=' '+value;}
function dpVaultNote(message){txt('dpVaultStatus',message);}
function dpVaultRender(){
 const account=dpVaultEligible(),checking=dpVaultMode==='checking',locked=checking||dpVaultBusy;
 for(const n of v105Tabs){
  const p=dpVaultNames[n],saved=account&&dpVaultState.providers[p].saved,selected=dpVaultUsing(p);
  dpVaultLabel(n,account?'Save to my account':dpVaultMode==='device'?'Remember this device':'Save to my account');
  for(const id of dpVaultInputs[n]){const el=$(id);el.disabled=locked;el.placeholder=selected?'Saved on server':saved?'Enter replacement key (optional)':'';}
  $('v105Remember'+n).disabled=locked||(!account&&dpVaultMode!=='device');
  $('v105Forget'+n).disabled=locked||(account?!saved:dpVaultMode!=='device');
  $('v105'+n+'Disconnect').disabled=locked;
  $(dpVaultTests[n]).disabled=locked||(n==='Claude'&&arChecking);
 }
 $('dpFeed').disabled=locked||dpVaultUsing('alpaca');$('dpEnv').disabled=locked||dpVaultUsing('alpaca');
 $('dpForget').disabled=locked||(account?!Object.values(dpVaultState.providers).some(p=>p.saved):dpVaultMode!=='device');
 $('dpVaultRetry').hidden=dpVaultMode!=='unavailable';
}
function dpVaultClearConnection(n,keepCache){
 for(const id of dpVaultInputs[n])$(id).value='';
 if(n==='Finn')v105InvalidateFinn(keepCache);
 if(n==='Alpaca')v105InvalidateAlpaca();
 if(n==='Claude'){++arCheckEpoch;arChecking=false;arKey='';arVerifiedKey='';arVerifiedModel='';arKeyStatus();arRefresh();}
}
function dpVaultDisconnect(n){
 if(!dpVaultEligible()||dpVaultBusy)return;
 const p=dpVaultNames[n];
 dpVaultState.selected[p]=false;$('v105Remember'+n).checked=false;
 dpVaultClearConnection(n);dpVaultRender();
 dpVaultNote(dpVaultState.providers[p].saved?'Disconnected for this session. Saved account key retained.':'Disconnected.');
}
function dpVaultActivate(n,alreadyCleared=false){
 if(!dpVaultEligible()||!dpVaultState.providers[dpVaultNames[n]].saved)return;
 const p=dpVaultNames[n];dpVaultState.selected[p]=true;
 if(!alreadyCleared)dpVaultClearConnection(n,true);
 if(n==='Alpaca'){$('dpFeed').value=dpVaultState.providers[p].feed;$('dpEnv').value=dpVaultState.providers[p].environment;}
 $('v105Remember'+n).checked=true;dpVaultRender();
 $(dpVaultTests[n]).click();
}
function dpVaultPayload(n){
 const c=dpCredentials();
 if(n==='Finn')return {finnhubKey:c.finnhubKey};
 if(n==='Alpaca')return {alpacaKey:c.alpacaKey,alpacaSecret:c.alpacaSecret,feed:c.feed,environment:c.environment};
 return {claudeKey:$('paClaudeKey').value.trim()};
}
function dpVaultVerified(n){
 if(n==='Finn')return v105FinnEnabled&&!!dpCredentials().finnhubKey;
 if(n==='Alpaca')return v105AlpacaEnabled&&!!(dpCredentials().alpacaKey&&dpCredentials().alpacaSecret);
 return !!arKey&&arKey!==dpVaultMarker&&arKey===$('paClaudeKey').value.trim()&&arVerifiedKey===arKey&&arVerifiedModel===arModel();
}
async function dpVaultCall(path,body){
 const r=await dpApi(path,{method:'POST',body:JSON.stringify(body)});
 const d=await r.json().catch(()=>null);
 if(!r.ok||!d)throw Error('Account storage request failed.');
 return d;
}
function saveDevice(n){
 if(dpVaultMode==='device')return saveLocalDevice(n);
 if(!dpVaultEligible()||dpVaultBusy||!v105Tabs.includes(n)||dpVaultUsing(dpVaultNames[n])||!$('v105Remember'+n).checked||!dpVaultVerified(n))return Promise.resolve();
 const uid=activeUid,state=dpVaultState,provider=dpVaultNames[n],credentials=dpVaultPayload(n);
 if(Object.values(credentials).some(v=>!v))return Promise.resolve();
 const guard=()=>sameUser(uid)&&dpVaultState===state;
 dpVaultBusy=true;dpVaultRender();
 return (async()=>{
  try{
   if(state.providers[provider].saved&&!await dpDialog('Replace the saved '+n+' API credentials on your account?')){if(guard())$('v105Remember'+n).checked=false;return;}
   if(!guard()||!dpVaultVerified(n)||JSON.stringify(dpVaultPayload(n))!==JSON.stringify(credentials))return;
   const result=await dpVaultCall('vault-save',{provider,credentials});
   if(!guard())return;
   if(result.saved!==true)throw Error('Save not confirmed.');
   state.providers[provider]=n==='Alpaca'?{saved:true,feed:credentials.feed,environment:credentials.environment}:{saved:true};
   // No raw key is retained in the DOM after a confirmed account save.
   dpVaultBusy=false;dpVaultActivate(n);
   dpVaultNote('API credentials saved to your account. Available on your other devices after sign-in.');
  }catch{if(guard()){ $('v105Remember'+n).checked=false;dpVaultNote('Account save not confirmed. Your current session key was retained; refresh status before retrying.');}}
  finally{if(guard()){dpVaultBusy=false;dpVaultRender();}}
 })();
}
async function dpVaultForget(names){
 if(!dpVaultEligible()||dpVaultBusy)return;
 const uid=activeUid,state=dpVaultState,targets=names.filter(n=>state.providers[dpVaultNames[n]].saved);
 if(!targets.length)return;
 const guard=()=>sameUser(uid)&&dpVaultState===state;
 dpVaultBusy=true;dpVaultRender();
 try{
  if(!await dpDialog(targets.length>1?'Remove all saved account API keys? Other devices may disconnect.':'Remove the saved '+targets[0]+' API credentials from your account?'))return;
  if(!guard())return;
  let failed=0;
  for(const n of targets){
   if(!guard())return;
   const provider=dpVaultNames[n];
   try{
    const result=await dpVaultCall('vault-forget',{provider});
    if(!guard())return;
    if(result.saved!==false)throw Error('Removal not confirmed.');
    state.providers[provider]={saved:false};state.selected[provider]=false;
    $('v105Remember'+n).checked=false;dpVaultClearConnection(n);
   }catch{if(!guard())return;failed++;}
  }
  if(guard())dpVaultNote(failed?'Some removals were not confirmed. Reload to verify saved status.':'Selected account keys removed. Other devices may take a short time to disconnect. Old device-local backups are separate.');
 }finally{if(guard()){dpVaultBusy=false;dpVaultRender();}}
}
for(const n of v105Tabs){
 const provider=dpVaultNames[n];
 for(const id of dpVaultInputs[n])$(id).addEventListener('input',()=>{
  if(!dpVaultEligible()||dpVaultBusy||!dpVaultUsing(provider))return;
  dpVaultState.selected[provider]=false;$('v105Remember'+n).checked=false;dpVaultRender();
  dpVaultNote('Editing a session key. Select Save to my account and test connection to replace the saved key.');
 },true);
 $('v105Remember'+n).onchange=()=>{
  if(dpVaultMode==='device')return saveLocalDevice(n);
  if(!dpVaultEligible()||dpVaultBusy)return;
  if(!$('v105Remember'+n).checked){if(dpVaultUsing(provider))dpVaultDisconnect(n);return;}
  if(dpVaultState.providers[provider].saved&&dpVaultInputs[n].every(id=>!$(id).value.trim()))return dpVaultActivate(n);
  if(dpVaultVerified(n))return saveDevice(n);
  dpVaultNote('Enter the provider credentials and test the connection to save to your account.');
 };
 $('v105Forget'+n).onclick=()=>{if(dpVaultMode==='device'){$('v105Remember'+n).checked=false;return saveLocalDevice(n);}return dpVaultForget([n]);};
}
$('dpForget').onclick=()=>dpVaultMode==='device'?forgetLocalDevice():dpVaultForget(v105Tabs);
function dpVaultNormalize(p){
 if(!p||typeof p!=='object')throw Error('Invalid account storage status.');
 const out={};
 for(const name of Object.values(dpVaultNames)){
  const row=p[name];if(!row||typeof row.saved!=='boolean')throw Error('Invalid account storage status.');
  out[name]={saved:row.saved};
  if(name==='alpaca'&&row.saved){
   if(!['iex','sip'].includes(row.feed)||!['paper','live'].includes(row.environment))throw Error('Invalid account settings.');
   Object.assign(out[name],{feed:row.feed,environment:row.environment});
  }
 }return out;
}
async function restoreDevice(uid){
 if(!dpVaultPreview){dpVaultMode='device';dpVaultRender();return restoreLocalDevice(uid);}
 const epoch=++vaultEpoch,guard=()=>sameUser(uid)&&epoch===vaultEpoch;
 dpVaultMode='checking';dpVaultState=null;dpVaultRender();dpVaultNote('Checking account API storage…');
 try{
  const r=await dpApi('vault-status',{method:'POST',body:'{}'});
  const data=await r.json().catch(()=>null);
  if(!guard())return;
  if(r.status===503&&data?.error==='Account credential storage is not enabled for this account.'){
   // Only explicit ineligibility enables the existing device vault.
   dpVaultMode='device';dpVaultRender();dpVaultNote('Account storage not enabled for this account. Device storage remains available.');return restoreLocalDevice(uid);
  }
  if(!r.ok)throw Error('Account storage unavailable.');
  const providers=dpVaultNormalize(data?.providers);
  dpVaultState={uid,providers,selected:{finnhub:false,alpaca:false,claude:false}};dpVaultMode='account';dpVaultBusy=false;
  arSyncOwner();
  for(const n of v105Tabs){dpVaultClearConnection(n,providers.finnhub.saved===true);$('v105Remember'+n).checked=false;}
  dpVaultRender();
  for(const n of v105Tabs)if(providers[dpVaultNames[n]].saved)dpVaultActivate(n,true);
  dpVaultNote('Saved API keys remain on the server. Sign in on any device to reconnect. Unchecked keys are session-only.');
 }catch{
  if(guard()){dpVaultState=null;dpVaultMode='unavailable';dpVaultRender();dpVaultNote('Account storage could not be checked. Retry, or use session-only connections. No saved credentials were deleted.');}
 }
}
$('dpVaultRetry').onclick=()=>{if(sameUser(activeUid)&&dpVaultMode==='unavailable')void restoreDevice(activeUid);};
function dpSyncVaultAccount(){const uid=authorized?activeUid:null;if(uid===vaultUid)return;vaultUid=uid;dpVaultState=null;dpVaultBusy=false;dpVaultMode='checking';++vaultEpoch;++v105VaultSession;$('dpRemember').checked=false;for(const n of v105Tabs)$('v105Remember'+n).checked=false;if(uid)void restoreDevice(uid);else dpVaultRender();}
document.addEventListener('dpAuthAccountChanged',dpSyncVaultAccount);
document.addEventListener('dpAuthAccountChanged',()=>{dpValCancel();dpValCache.clear();dpValScope='';dpValPaint(null);});
document.addEventListener('dpDashboardVisibility',dpSyncVaultAccount);
for(const id of ['dpFeed','dpEnv'])$(id).addEventListener('change',()=>{if(dpVaultMode==='device')saveLocalDevice('Alpaca');});
// Independent V1.0.20 on-demand research layer. No calls except explicit button activation.
let arChecking=false,arCheckEpoch=0;
let arVerifiedModel="";
 // Retain old IDs only for saved-report attribution and preference migration.
 const arModels={"claude-haiku-5-5":["Haiku 5.5",.1,.5],"claude-sonnet-5-5":["Sonnet 5.5",2,10],"claude-opus-5-5":["Opus 5.5",4,20],"claude-sonnet-5-6":["Sonnet 5.6",2,10],"claude-opus-5-6":["Opus 5.6",4,20]};
 const arCurrentModels=Object.freeze(['claude-haiku-5-5','claude-sonnet-5-6','claude-opus-5-6']);
 const arModelUpgrades=Object.freeze({'claude-sonnet-5-5':'claude-sonnet-5-6','claude-opus-5-5':'claude-opus-5-6'});
 const arModel=()=>$("v122Model").value;
 const arModelName=m=>arModels[m]?.[0]||m;
 const arOpusRetention='Anthropic requires 30-day data retention for Opus 5.6 unless your organization qualifies for zero data retention. Choose Haiku or Sonnet if this requirement is unsuitable.';
 function arLoadModel(uid){
  const fallback=arCurrentModels[0];if(!uid)return fallback;
  let saved;try{saved=localStorage.getItem('dp-research-model:'+uid);}catch{return fallback;}
  if(arCurrentModels.includes(saved))return saved;
  if(!Object.hasOwn(arModelUpgrades,saved))return fallback;
  const model=arModelUpgrades[saved];
  // The current session still uses the correct replacement if storage is unavailable.
  try{localStorage.setItem('dp-research-model:'+uid,model);}catch{}
  return model;
 }
 function arModelCost(){const [name,i,o]=arModels[arModel()];txt("v122ModelCost",`Standard rates: $${i} input / $${o} output per million tokens + web search${name.startsWith("Haiku")?"; higher rates above 100k input":""}.${name==="Opus 5.6"?" "+arOpusRetention:""}${name==="Sonnet 5.6"||name==="Opus 5.6"?" Saved 5.5 selections upgrade to 5.6 at the same standard token rates.":""}`);}
let v122Mode="tech";
const v122ResearchTabs=[["v122TechTab","tech","v122Tech"],["v122ArTab","research","arPanel"],["v122CalendarTab","calendar","dpMarketCalendar"]];
// Calendar assets and watchlist earnings are loaded only on opening this tab.
let calendarView=null,calendarFlight=null;
function calendarContext(){
 const active=authorized&&sameUser(activeUid)&&!app.hidden&&v122Mode==='calendar'&&!document.hidden;
 return {active,connected:active&&dpHasFinn(),scope:JSON.stringify([activeUid,dpCredentialGeneration]),symbols:active?getWatchSymbols().filter(t=>/^[A-Z][A-Z0-9.\-]{0,14}$/.test(t)):[]};
}
function syncCalendar(){
 if(!calendarContext().active){calendarView?.hide();return;}
 if(calendarView){calendarView.show();return;}
 if(calendarFlight)return;
 const host=$('dpMarketCalendar');
 host.textContent='Loading Market Calendar…';
 calendarFlight=Promise.all([
  import('./market-calendar.mjs?v=1'),
  new Promise((resolve,reject)=>{const link=document.createElement('link');link.rel='stylesheet';link.href='assets/css/market-calendar.css?v=1';link.onload=resolve;link.onerror=()=>{link.remove();reject(Error('Styles unavailable'));};document.head.append(link);})
 ]).then(([mod])=>{
  calendarView=mod.mount(host,{exchange:dpExchange,today:v909NYDay,context:calendarContext,upcoming:dpUpcomingFor});
  if(calendarContext().active)calendarView.show();
 }).catch(()=>{host.textContent='Market Calendar unavailable. Switch tabs and retry.';}).finally(()=>{calendarFlight=null;});
}
document.addEventListener('dpAuthAccountChanged',()=>{calendarView?.hide();syncCalendar();});
document.addEventListener('dpDashboardVisibility',syncCalendar);
document.addEventListener('visibilitychange',syncCalendar);
function v122Tab(mode,focus=false){
 v122Mode=mode;
 for(const [id,m,panel] of v122ResearchTabs){const b=$(id),on=m===mode;b.setAttribute("aria-selected",String(on));b.tabIndex=on?0:-1;$(panel).hidden=!on;if(on&&focus)b.focus();}
 if(arReady&&mode==='research')arRefresh();
 syncCalendar();
}
for(const [i,[id,mode]] of v122ResearchTabs.entries()){$(id).onclick=()=>v122Tab(mode);$(id).onkeydown=e=>{const n=v122ResearchTabs.length,next=e.key==="Home"?0:e.key==="End"?n-1:e.key==="ArrowRight"?(i+1)%n:e.key==="ArrowLeft"?(i+n-1)%n:-1;if(next>=0){e.preventDefault();v122Tab(v122ResearchTabs[next][1],true);}};}
 $("v122Model").onchange=()=>{if(arOwner)try{localStorage.setItem("dp-research-model:"+arOwner,arModel());}catch{}++arCheckEpoch;arChecking=false;arVerifiedKey="";arVerifiedModel="";arModelCost();arKeyStatus();if(arKey)void arConnect(true);arRefresh();};arModelCost();
let arOwner=null,arKey='',arVerifiedKey='',arBusy=false,arGeneration=0,arReport=null,arRequest=null;
let arCache=new Map(),arRenderedTicker=null,arHistoryRows=[],arHistoryRef=null,arHistoryListener=null,arHistoryEpoch=0,arHistorySelection=null,arHistoryReady=false,arHistoryBusy=false,arLegacy=new Map(),arHistoryTicker=null,arHistoryRenderKey=null;
const arCacheKey=uid=>`dp-research-v21:${uid}`;window.dpSavedResearchInfo=t=>{const p=arOwner===activeUid&&authorized?arCache.get(t):null;return p?'Saved research · '+new Date(p.result.asOf).toLocaleString():'';};
const arHistoryKey=t=>t.replace(/\./g,'%2E');
function arValidSaved(p,t){const r=p?.result?.report;return /^[A-Z][A-Z0-9.\-]{0,14}$/.test(t)&&p?.snapshot?.ticker===t&&r&&typeof r==='object'&&!Array.isArray(r)&&Number.isFinite(Date.parse(p.result.asOf))&&['levels','news','catalysts','sources'].every(k=>r[k]==null||(Array.isArray(r[k])&&r[k].every(x=>x&&typeof x==='object'&&!Array.isArray(x))))&&(!r.news||r.news.every(n=>n.headline==null||typeof n.headline==='string'));}
function arRememberReport(t,p){arCache.delete(t);if(p)arCache.set(t,p);while(arCache.size>50)arCache.delete(arCache.keys().next().value);}
function arHistoryEntries(node,t){return Object.entries(node?.reports||{}).filter(([id,p])=>arValidSaved(p,t)).sort((a,b)=>Date.parse(b[1].result.asOf)-Date.parse(a[1].result.asOf)||b[0].localeCompare(a[0])).slice(0,20);}
function arLoadCache(uid){arCache=new Map();arLegacy=new Map();if(!uid)return;try{const rows=JSON.parse(localStorage.getItem(arCacheKey(uid))||'[]');for(const p of Array.isArray(rows)?rows.slice(0,20):[]){const t=p?.snapshot?.ticker;if(typeof t==='string'&&arValidSaved(p,t)){arLegacy.set(t,p);}}}catch{}}
function arForgetLegacy(t){if(!arLegacy.has(t))return;arLegacy.delete(t);try{localStorage.setItem(arCacheKey(arOwner),JSON.stringify([...arLegacy.values()]));}catch{}}
function arHistoryStop(){++arHistoryEpoch;if(arHistoryRef&&arHistoryListener)arHistoryRef.off('value',arHistoryListener);arHistoryRef=null;arHistoryListener=null;arHistoryTicker=null;arHistoryRenderKey=null;arHistoryRows=[];arHistoryReady=false;arHistoryBusy=false;arHistorySelection=null;txt('arHistoryStatus','');$('arHistory').hidden=true;}
function dpSetUI(el,prop,value){if(el[prop]!==value)el[prop]=value;}
function arHistoryUI(){const h=$('arHistory'),sel=$('arHistorySelect');dpSetUI(h,'hidden',!arHistoryRows.length);const key=JSON.stringify(arHistoryRows.map(([id,p])=>[id,p.result.asOf]));if(sel._key!==key){sel._key=key;sel.replaceChildren();const placeholder=document.createElement('option');placeholder.value='';placeholder.textContent='Select saved research';placeholder.disabled=true;sel.append(placeholder);for(const [id,p] of arHistoryRows){const o=document.createElement('option');o.value=id;o.textContent=new Date(p.result.asOf).toLocaleString();sel.append(o);}}const selectedValue=arHistorySelection||'';if(sel.value!==selectedValue||sel.selectedIndex<0)sel.value=selectedValue;dpSetUI($('arHistoryClose'),'hidden',!arHistorySelection||!arReport);dpSetUI($('arHistoryClose'),'disabled',arBusy||arHistoryBusy);for(const id of ['arHistoryDelete','arHistoryClear'])dpSetUI($(id),'disabled',!arHistoryReady||arHistoryBusy||arBusy||!arHistoryRows.length||(id==='arHistoryDelete'&&!arHistorySelection));}
function arHistoryApply(node,t){arHistoryRows=arHistoryEntries(node,t);const newest=arHistoryRows[0];arRememberReport(t,newest?.[1]);const selected=arHistoryRows.find(([id])=>id===arHistorySelection);arHistorySelection=selected?.[0]||null;const next=selected?.[1]||null;const renderKey=JSON.stringify([arHistorySelection,next]);const changed=renderKey!==arHistoryRenderKey;arHistoryRenderKey=renderKey;arReport=next;if(changed){$('arContent').replaceChildren();txt('arStamp','');txt('arUsage','');$('arSummary').hidden=true;if(arReport)arDraw();}if(changed)arRefresh();else arHistoryUI();if(changed){document.dispatchEvent(new CustomEvent('dpResearchSaved'));renderWatchlist();}}
function arHistoryWatch(uid,t){if(t===arHistoryTicker)return;arHistoryStop();arHistoryTicker=t;if(!sameUser(uid)||!dataRef||!/^[A-Z][A-Z0-9.\-]{0,14}$/.test(t))return;const epoch=arHistoryEpoch,ref=dataRef.child('researchHistory').child(arHistoryKey(t));arHistoryRef=ref;const valid=()=>sameUser(uid)&&epoch===arHistoryEpoch;txt('arHistoryStatus','Loading saved research…');let migrating=false;arHistoryListener=snap=>{if(!valid())return;const node=snap.val();if(!node?.initialized&&arLegacy.has(t)&&!migrating){migrating=true;const p=arLegacy.get(t);ref.transaction(cur=>!valid()?undefined:cur?.initialized?cur:{initialized:true,reports:{legacy:p}},undefined,false).then(write=>{if(valid()){migrating=false;if(write.committed&&write.snapshot.val()?.initialized)arForgetLegacy(t);txt('arHistoryStatus','');}}).catch(()=>{if(valid()){migrating=false;txt('arHistoryStatus','Unable to sync older saved report.');}});return;}arHistoryReady=true;if(node?.initialized&&!migrating)arForgetLegacy(t);txt('arHistoryStatus','');arHistoryApply(node,t);};ref.on('value',arHistoryListener,()=>{if(valid()){arHistoryReady=false;txt('arHistoryStatus','Research history unavailable — check database access.');arHistoryUI();}});}
async function arStore(uid,p){if(!sameUser(uid)||!dataRef)return false;const t=p.snapshot.ticker,ref=dataRef.child('researchHistory').child(arHistoryKey(t)),id='r'+Date.now()+'_'+Math.random().toString(36).slice(2),legacy=arLegacy.get(t);if(arHistoryTicker===t)arHistorySelection=id;try{const write=await ref.transaction(cur=>{if(!sameUser(uid))return undefined;const reports={...(cur?.reports||{})};if(!cur?.initialized&&legacy)reports.legacy=legacy;reports[id]=p;return {initialized:true,reports:Object.fromEntries(arHistoryEntries({reports},t))};},undefined,false);return write.committed===true;}catch{if(sameUser(uid)&&arHistoryTicker===t){txt('arHistoryStatus','Report generated but history could not be saved.');}return false;}}
$('arHistoryClose').onclick=()=>{if(arBusy||arHistoryBusy)return;arHistorySelection=null;arReport=null;arHistoryRenderKey=JSON.stringify([null,null]);$('arContent').replaceChildren();txt('arStamp','');txt('arUsage','');$('arSummary').hidden=true;txt('arMessage','');arRefresh();$('arHistorySelect').focus();};
$('arHistorySelect').onchange=()=>{const entry=arHistoryRows.find(([id])=>id===$('arHistorySelect').value);if(!entry)return;arHistorySelection=entry[0];arReport=entry[1];arHistoryRenderKey=JSON.stringify(entry);arDraw();arRefresh();};
async function arHistoryRemove(all){const uid=arOwner,t=arHistoryTicker,ref=arHistoryRef,id=arHistorySelection,epoch=arHistoryEpoch;if(!sameUser(uid)||!ref||!arHistoryReady||arHistoryBusy||arBusy)return;if(!await dpDialog(all?'Clear all saved research for '+t+'?':'Delete this saved research report?'))return;if(!sameUser(uid)||epoch!==arHistoryEpoch||arBusy||arHistoryBusy||(!all&&id!==arHistorySelection))return;arHistoryBusy=true;arHistoryUI();try{await ref.transaction(cur=>{if(!sameUser(uid))return undefined;const reports=all?{}:{...(cur?.reports||{})};if(!all)delete reports[id];return {initialized:true,reports};},undefined,false);}catch{if(sameUser(uid)&&epoch===arHistoryEpoch)txt('arHistoryStatus','Unable to delete saved research.');}finally{if(sameUser(uid)&&epoch===arHistoryEpoch){arHistoryBusy=false;arHistoryUI();arRefresh();}}}
$('arHistoryDelete').onclick=()=>arHistoryRemove(false);$('arHistoryClear').onclick=()=>arHistoryRemove(true);
function arEstimate(result){const u=result.usage||{},i=u.input_tokens,o=u.output_tokens,w=u.web_search_requests;if(!Object.hasOwn(arModels,result.model)||![i,o,w].every(x=>Number.isInteger(x)&&x>=0)||u.cache_creation_input_tokens||u.cache_read_input_tokens)return null;const [,a,b]=arModels[result.model],factor=result.model==='claude-haiku-5-5'&&i>100000?5:1;return (i*a+o*b)*factor/1e6+w*.01;}
const arE=(tag,text,cls)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e;};
const arLink=(url,label)=>{try{const u=new URL(url);if(u.protocol!=='https:'||u.username||u.password)return arE('span','Source unavailable','pro-note');const a=arE('a',label||u.hostname);a.href=u.href;a.target='_blank';a.rel='noopener noreferrer';return a;}catch{return arE('span','Source unavailable','pro-note');}};
function arSyncOwner(){const uid=authorized?activeUid:null;if(uid!==arOwner){arOwner=uid;$('v122Model').value=arLoadModel(uid);arVerifiedModel='';arModelCost();v122Tab('tech');arHistoryStop();arLoadCache(uid);arRenderedTicker=null;arChecking=false;++arCheckEpoch;arKey='';arVerifiedKey='';arBusy=false;arGeneration++;arReport=null;arRequest=null;$('paClaudeKey').value='';$('v105RememberClaude').checked=false;arKeyStatus();$('arPanel').hidden=true;$('arContent').replaceChildren();txt('arMessage','');txt('arStamp','');txt('arUsage','');$('arSummary').hidden=true;$('arRun').disabled=false;$('arRun').removeAttribute('aria-busy');}return uid;}
window.dpResearchReset=arSyncOwner;
function arKeyStatus(){const verified=!!arKey&&arVerifiedKey===arKey&&arVerifiedModel===arModel();const message=arChecking?'Checking Claude model access…':verified?'Connected · '+arModelName(arModel())+' verified.':arKey?'Key configured · connect to verify model access.':'Not configured.';txt('dpClaudeStatus',message);const top=$('dpClaudeTop');top.dataset.state=arChecking?'busy':verified?'on':arKey?'configured':'off';$('dpClaudeConnect').disabled=arChecking||dpVaultBusy||dpVaultMode==='checking';$('v122Model').disabled=arBusy;top.title='Claude: '+message;top.setAttribute('aria-label',top.title);}
function arContext(){const ticker=val('paTarget').trim().toUpperCase(),{dte,expiration}=optionInputs();return {ticker,dte,expiration};}
function arRange(z){return z?money(z.low)+(z.low===z.high?'':' – '+money(z.high)):'—';}
function arNewsTime(value,asOf){if(!value)return 'Publication time unavailable';if(!/T.*(?:Z|[+-]\d{2}:?\d{2})$/.test(value))return 'Published '+value;const delta=Date.parse(asOf)-Date.parse(value);if(!Number.isFinite(delta)||delta<0)return 'Published '+value;const minutes=Math.floor(delta/60000);return (minutes<60?minutes+' min ago':minutes<1440?Math.floor(minutes/60)+' hr ago':Math.floor(minutes/1440)+' days ago')+' at research time · '+new Date(value).toLocaleString();}
// The research layout mirrors Market Intelligence, but never reads Shelf Lean prices.
function arLevelCards(levels,modelDisplay,quote){
 const cards=arE('div',null,'arIndependentGrid'),spot=quote?.price;
 for(const side of ['support','resistance']){
  const card=arE('div',null,'arIndependentCard arLevelsCard');
  card.append(arE('strong',side==='support'?'Support':'Resistance',side==='support'?'arBad':'arGood'));
  for(const tier of ['Immediate','Intermediate','Intermediate 2','Major structural']){
   const row=arE('div',null,'arLevelRow'+(tier==='Immediate'?' arLevelImmediate':''));
   row.append(arE('small',tier,'pro-note'));
   const matches=levels.filter(z=>z.side===side&&z.tier===tier);
   if(!matches.length)row.append(arE('strong','—','arIndependentPrice'));
   for(const z of matches){
    const group=arE('div',null,'arLevelValue');
    group.append(arE('strong',arRange(z),'arIndependentPrice'));
    const edge=side==='support'?z.high:z.low;
    if(Number.isFinite(spot)&&spot>0&&Number.isFinite(edge)&&(side==='support'?edge<spot:edge>spot)){
     const pct=(edge/spot-1)*100;group.append(arE('small',(pct>0?'+':'')+pct.toFixed(2)+'%',side==='support'?'arBad':'arGood'));
    }
    // Full source URLs, dates and evidence remain in the Price Evidence section below.
    if(modelDisplay&&z.sourceLinked!==true)group.append(arE('small','No verified source','pro-note'));
    row.append(group);
   }
   card.append(row);
  }
  cards.append(card);
 }
 return cards;
}
// Display only independent Claude estimates. Always make missing results explicit.
function arStrikeCard(snapshot,report){
 const strikes=report.strikeLevels,tiers=['conservative','balanced','aggressive'];
 if(!Number.isInteger(snapshot.dte)||snapshot.dte<1||snapshot.dte>90||!/^\d{4}-\d{2}-\d{2}$/.test(snapshot.expiration||''))return null;
 const matched=!!strikes&&strikes.dte===snapshot.dte&&strikes.expiration===snapshot.expiration&&!report.partial;
 const v2=strikes?.version===2,spot=v2?strikes.referencePrice:report.quote?.price;
 const validSpot=matched&&Number.isFinite(spot)&&spot>0&&spot<1e9;
 const section=arE('section',null,'arStrikeLevels'),header=arE('div',null,'arStrikeHeader');header.append(arE('h3','Strike Levels — Wheel Strategy','dp-sl-title'),arE('small',snapshot.expiration+' · '+snapshot.dte+' DTE','pro-note'));section.append(header);
 const grid=arE('div',null,'dp-sl-grid');
 for(const side of ['put','call']){
  const card=arE('div',null,'dp-sl-card'+(side==='call'?' dp-sl-call':''));
  card.append(arE('h4',side==='put'?'Put Selling (Cash-Secured)':'Call Selling (Covered Call)'));
  const choices=arE('div',null,'dp-sl-choices'),prices=tiers.map(t=>{const x=matched?strikes[side]?.[t]:null;return Number.isFinite(x)&&x>0&&x<1e9&&Math.round(x*100)/100===x&&(validSpot?(side==='put'?x<spot:x>spot):v2)?x:null;});
  const invalid=new Set();
  for(let i=0;i<3;i++)for(let j=i+1;j<3;j++)if(prices[i]!==null&&prices[j]!==null&&(side==='put'?prices[i]>=prices[j]:prices[i]<=prices[j])){invalid.add(i);invalid.add(j);}
  for(const [i,t] of tiers.entries()){
   const x=invalid.has(i)?null:prices[i],cell=arE('div',null,'dp-sl-choice');
   cell.append(arE('span',t[0].toUpperCase()+t.slice(1),'dp-sl-tag'),arE('strong',x===null?'—':money(x)));
   if(x!==null&&validSpot){const pct=(x/spot-1)*100;cell.append(arE('small',(pct>0?'+':'')+pct.toFixed(2)+'%','dp-sl-pct'));}
   else if(x===null)cell.append(arE('small','Unavailable','dp-sl-ref'));
   choices.append(cell);
  }
  card.append(choices);grid.append(card);
 }
 const note=!strikes?'No strike prices were saved with this report.':report.partial?'Partial research report.':!matched||strikes.status==='horizon-mismatch'?'Expiration could not be matched.':strikes.status==='not-returned'?'Claude did not return strike prices.':strikes.status==='unavailable'||strikes.status==='invalid-geometry'?'Claude returned no usable strike prices.':(validSpot?'Claude estimates; not verified listed strikes or probabilities.':'Claude estimates · no reference price verified; not verified listed strikes or probabilities.');
 section.append(grid,arE('small',(validSpot?(strikes.referenceSource==='claude-estimate'?'Claude reference ':'Reference ')+money(spot)+' · ':'')+note,'dp-sl-foot'));
 return section;
}
// Presentation only: metadata always uses the selected saved report, not live controls.
function arHeaderRender(p){
 const {snapshot:s,result}=p,r=result.report,estimate=arEstimate(result);
 txt('arIdentity',s.ticker+(s.dte?' · '+s.dte+' DTE':''));
 txt('arStamp','Researched '+new Date(result.asOf).toLocaleString()+' · '+arModelName(result.model));
 txt('arUsage',[Number.isFinite(p.durationMs)?(p.durationMs/1000).toFixed(1)+' s':'',estimate!==null?'Est. $'+estimate.toFixed(4):'Cost unavailable'].filter(Boolean).join(' · '));
 txt('arOutlook',r.outlook||'Unclear');
 $('arOutlook').dataset.tone=/Bullish/.test(r.outlook)?'positive':/Bearish/.test(r.outlook)?'negative':'neutral';
 txt('arRisk','Risk: '+(r.risk||'Unknown'));
 $('arRisk').dataset.tone=['Elevated','High'].includes(r.risk)?'warning':r.risk==='Low'?'positive':'neutral';
 const price=r.quote?.price;
 txt('arReference',Number.isFinite(price)&&price>0?'Claude reference price: '+money(price)+' · Claude estimates':'Claude estimates · reference price unavailable');
 $('arSummary').hidden=false;
}
function arDraw(){const host=$('arContent');host.replaceChildren();const p=arReport;if(!p){$('arSummary').hidden=true;return;}arHeaderRender(p);const {snapshot:s,result}=p,r=result.report;const modelDisplay=Array.isArray(r.displayLevels);const levels=modelDisplay?r.displayLevels.filter(z=>z&&typeof z==='object'&&Number.isFinite(z.low)&&Number.isFinite(z.high)&&0<z.low&&z.low<=z.high&&z.high<1e9&&['support','resistance'].includes(z.side)&&['Immediate','Intermediate','Intermediate 2','Major structural'].includes(z.tier)):Array.isArray(r.levels)?r.levels:[];const modelLabel=z=>'Claude estimate · '+(z.sourceLinked===true?'Source linked':'No verified source');const levelLink=(z,label)=>{if(!modelDisplay)return arLink(z.url,label);if(z.sourceLinked===true){const a=arLink(z.url,label);if(a.tagName==='A')return a;}return arE('span',label);};
 const evidence=arE('details',null,'arFold arEvidence');
 evidence.append(arE('summary','Data & Sources'));
 const meta=arE('div',null,'arPriceMeta');const q=r.quote;if(q){meta.append(arE('strong','Reference price: '+money(q.price)),arE('span','Market data time · '+(q.asOf||'Unavailable')+(q.description?' · '+q.description:''),'pro-note'),arLink(q.url,'Price source'));}else meta.append(arE('span','Independent quote unavailable','pro-note'));evidence.append(meta);
 const usage=result.usage&&typeof result.usage==='object'?result.usage:{},config=result.researchConfig&&typeof result.researchConfig==='object'?result.researchConfig:{};
 const usageCount=v=>Number.isSafeInteger(v)&&v>=0?v:null,usageFmt=v=>usageCount(v)===null?'Unavailable':v.toLocaleString(),usageWithCap=(v,cap)=>usageFmt(v)+(usageCount(v)!==null&&usageCount(cap)>0?' / '+usageFmt(cap):''),usagePanel=arE('div',null,'arPriceMeta');
 usagePanel.append(arE('strong','Research usage'));
 const usageFields=[['Input tokens',usageFmt(usage.input_tokens)],['Output tokens',usageWithCap(usage.output_tokens,config.maxOutputTokens)],['Web searches',usageWithCap(usage.web_search_requests,config.maxWebSearches)],['Reasoning effort',['low','medium','high','max'].includes(config.reasoningEffort)?config.reasoningEffort[0].toUpperCase()+config.reasoningEffort.slice(1):'Not recorded'],['Search target',usageCount(config.targetWebSearches)>0?usageFmt(config.targetWebSearches):'Not recorded'],['Source links listed',Array.isArray(r.sources)?usageFmt(r.sources.length):'Unavailable']];
 for(const [key,label] of [['cache_read_input_tokens','Cached input read tokens'],['cache_creation_input_tokens','Cache creation tokens']])if(usageCount(usage[key])>0)usageFields.splice(1,0,[label,usageFmt(usage[key])]);
 const usageTable=arE('table',null,'arIndependentTable'),usageBody=usageTable.createTBody();for(const [label,value] of usageFields){const row=usageBody.insertRow();row.insertCell().textContent=label;row.insertCell().textContent=value;}
 usagePanel.append(usageTable,arE('small','Actual reported API usage. Source links are not a count of searches. Older saved reports may not record their original limits.','pro-note'));evidence.append(usagePanel);
 const diag=r.levelDiagnostics;if(modelDisplay)evidence.append(arE('p',`${levels.length} Claude levels displayed${diag?' · '+diag.accepted+' passed the existing learning screen':''}${diag?.quoteConflict?' · Conflicting reference quotes':''} · Model estimates, not independently verified prices.`,'pro-note'));else if(diag)evidence.append(arE('p',`${diag.accepted} accepted · ${diag.rejected} rejected${diag.quoteConflict?' · Conflicting reference quotes':''} · Source-linked estimates, not independently verified prices.`,'pro-note'));else evidence.append(arE('p','Sourced estimates, not guaranteed outcomes.','pro-note'));
 host.append(arLevelCards(levels,modelDisplay,q));
 const priceEvidence=arE('details',null,'arFold arEvidence');
 priceEvidence.append(arE('summary','Price Evidence'));
 const evidenceList=arE('ul');
 for(const level of levels){
   const item=arE('li');
   item.append(levelLink(level,[level.tier,level.side,arRange(level)].filter(Boolean).join(' · ')));if(modelDisplay){item.append(arE('small',modelLabel(level),'pro-note'));if(level.classification)item.append(arE('p',level.classification));}
   if(level.asOf)item.append(arE('small','Evidence through '+level.asOf,'pro-note'));
   if(level.evidence)item.append(arE('p',level.evidence));
   evidenceList.append(item);
 }
 priceEvidence.append(levels.length?evidenceList:arE('p',modelDisplay?'Claude returned no price levels.':'Insufficient sourced price evidence.','pro-note'));
 const sourceList=arE('ul'),sourceUrls=new Set();
 for(const source of r.sources||[]){
   if(!source.url||sourceUrls.has(source.url))continue;
   sourceUrls.add(source.url);
   const item=arE('li');
   item.append(arLink(source.url,source.title));
   if(source.asOf)item.append(arE('small',source.asOf,'pro-note'));
   sourceList.append(item);
 }
 if(sourceList.childElementCount)evidence.append(sourceList);
 const strikeCard=arStrikeCard(s,r);if(strikeCard)host.append(strikeCard);
 const digest=arE('section',null,'arDigest');digest.append(arE('h3','Market Digest'),arE('strong',r.headline||'Research summary','arHeadline'),arE('p',r.summary||'External summary unavailable.'));const news=arE('div',null,'arSection');news.append(arE('h3','Latest developments'));const unique=new Set();const dated=(r.news||[]).filter(n=>{const k=(n.headline||'').toLowerCase().replace(/\W/g,'');if(!k||unique.has(k))return false;unique.add(k);return true;}).sort((a,b)=>(Date.parse(b.publishedAt)||0)-(Date.parse(a.publishedAt)||0));for(const n of dated){const item=arE('div',null,'arNews');const dot=arE('span','●',n.impact==='Negative'?'arBad':n.impact==='Positive'?'arGood':'arWarn');const content=arE('div');content.append(arE('strong',n.headline),arE('small',arNewsTime(n.publishedAt,result.asOf)+(n.eventAt?' · Event '+n.eventAt:''),'pro-note'),arE('p',n.summary),arLink(n.url,(r.sources||[]).find(q=>q.url===n.url)?.title||undefined));item.append(dot,content);news.append(item);}if(!dated.length)news.append(arE('p',r.newsStatus==='None identified'?'No material recent news found in the returned research.':'Recent news unavailable.','pro-note'));digest.append(news);for(const [label,val,cls,icon] of [['Bullish factors',r.bullish,'arGood','↗'],['Bearish factors',r.bearish,'arBad','↘'],['What to watch',modelDisplay?(r.displayWatch??r.watch):r.watch,'','◎']])if(val){const item=arE('div',null,'arNews');const c=arE('div');c.append(arE('strong',label,cls),arE('p',val));item.append(arE('span',icon,cls),c);digest.append(item);}const ev=arE('div',null,'arSection');ev.append(arE('h3','Upcoming catalysts'));const today=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(result.asOf));const events=(r.catalysts||[]).filter(c=>/^\d{4}-\d{2}-\d{2}$/.test(c.date)&&c.date>=today).sort((a,b)=>a.date.localeCompare(b.date));for(const c of events){const x=arE('div',null,'arNews'),b=arE('div');b.append(arE('strong',c.headline),arE('small',c.date||'Date unverified','pro-note'),arE('p',c.summary),arLink(c.url));if(s.expiration&&/^\d{4}-\d{2}-\d{2}$/.test(c.date)&&c.date>=today&&c.date<=s.expiration)b.append(arE('small','Within selected DTE window','arWarn'));x.append(arE('span','◷'),b);ev.append(x);}if(!events.length)ev.append(arE('p','No sourced upcoming catalysts returned; not proof of no risk.','pro-note'));digest.append(ev);if(s.dte)digest.append(arE('h3','Expiration outlook · '+s.dte+' DTE'),arE('p',r.expiration||'External expiration risks unavailable.'));host.append(digest,evidence,priceEvidence);}
function arRefresh(){arSyncOwner();const c=arContext(),ticker=c.ticker,working=arBusy&&arRequest?.ticker===ticker;if(arRenderedTicker!==ticker){arRenderedTicker=ticker;arReport=null;$('arContent').replaceChildren();txt('arMessage','');txt('arStamp','');txt('arUsage','');$('arSummary').hidden=true;if(arReport)arDraw();if(working)txt('arMessage','Research in progress…');arHistoryWatch(arOwner,ticker);}arHistoryUI();const show=!!arReport||working;dpSetUI($('arPanel'),'hidden',v122Mode!=='research');dpSetUI($('v122Empty'),'hidden',show);dpSetUI($('v122ArHead'),'hidden',!show);const run=$('arRun'),host=$(arReport?'arSummaryTop':working?'v122ArHead':'v122Empty');if(run.parentElement!==host)host.append(run);const valid=/^[A-Z][A-Z0-9.\-]{0,14}$/.test(ticker);dpSetUI(run,'disabled',arBusy||arChecking||!valid);const hint=valid?'Research '+ticker+'.':'Select a stock to begin.';if($('v122EmptyHint').textContent!==hint)txt('v122EmptyHint',hint);dpSetUI($('v122EmptyHint'),'hidden',valid);const label=valid?'Research '+ticker:'Start Research';if($('arRunLabel').textContent!==label)txt('arRunLabel',label);dpSetUI($('arRun'),'title',arCache.has(ticker)?'Request updated research (paid); the saved report is available in Research History.':'Run one paid independent research request');const old=arReport?.snapshot;if(old&&show){const mins=Math.max(0,Math.floor((Date.now()-Date.parse(arReport.result.asOf))/60000)),changed=old.dte!==c.dte||old.expiration!==c.expiration,age=mins<60?mins+'m':mins<1440?Math.floor(mins/60)+'h':Math.floor(mins/1440)+'d';txt('arFresh','Saved · '+age+' old'+(changed?' · Expiration changed':'')+(mins>=15?' · May be outdated':'')+' · No automatic refresh.');}else txt('arFresh','');}
function arWarningOff(uid){try{return !!uid&&localStorage.getItem('dp-research-warning-off:'+uid)==='1'}catch{return false}}
function arWarningSet(uid,off){if(!uid||!sameUser(uid))return;try{localStorage.setItem('dp-research-warning-off:'+uid,off?'1':'0')}catch{}}
function arOpusAcknowledged(uid){try{return !!uid&&localStorage.getItem('dp-research-opus56-ack:'+uid)==='1';}catch{return false;}}
let arConfirmPending=false;
async function arConfirmPaid(uid,context){
 if(arConfirmPending)return false;
 const key=arKey,model=arModel(),opus=model==='claude-opus-5-6',needsAck=opus&&!arOpusAcknowledged(uid);
 if(!arCurrentModels.includes(model))return false;
 if(arWarningOff(uid)&&!needsAck)return true;
 const d=$('arConfirmDialog');arConfirmPending=true;
 try{
  txt('arConfirmTitle','Research '+context.ticker);
  txt('arConfirmModelNotice',arModelName(model)+(opus?'. '+arOpusRetention:'.'));
  $('arConfirmModelNotice').hidden=false;
  $('arConfirmSkip').checked=false;d.returnValue='cancel';
  const accepted=await new Promise(resolve=>{d.addEventListener('close',()=>resolve(d.returnValue==='confirm'),{once:true});d.showModal()});
  if(!accepted||!sameUser(uid)||arBusy||arChecking||arKey!==key||arModel()!==model||JSON.stringify(arContext())!==JSON.stringify(context))return false;
  if(needsAck)try{localStorage.setItem('dp-research-opus56-ack:'+uid,'1');}catch{}
  if($('arConfirmSkip').checked)arWarningSet(uid,true);
  return true;
 }finally{arConfirmPending=false}
}
$('arRun').onclick=async()=>{const uid=arSyncOwner();if(!sameUser(uid)||arBusy||arChecking)return;if(!arKey||arVerifiedKey!==arKey||arVerifiedModel!==arModel()){v105SelectTab('Claude');if(!$('dpSettings').open)$('dpSettings').showModal();return;}const context=arContext();if(!/^[A-Z][A-Z0-9.\-]{0,14}$/.test(context.ticker)){toast('Select or enter a valid ticker.');return;}if(!await arConfirmPaid(uid,context)||!sameUser(uid)||arBusy||arChecking)return;const snapshot={...context},generation=++arGeneration,requestKey=arKey,requestModel=arModel(),started=performance.now();arBusy=true;arRequest=snapshot;arRenderedTicker=snapshot.ticker;v122Tab('research');$('v122Empty').hidden=true;$('v122ArHead').hidden=false;$('v122Model').disabled=true;if(!arReport){$('arContent').replaceChildren();txt('arStamp','');txt('arUsage','');$('arSummary').hidden=true;}txt('arFresh','');txt('arMessage','Researching news and market evidence · one request…');$('arRun').disabled=true;$('arRun').setAttribute('aria-busy','true');
try{const response=await dpApi('advanced-research',{method:'POST',body:JSON.stringify({...(requestKey===dpVaultMarker?{useSavedCredentials:true}:{claudeKey:requestKey}),model:requestModel,explicitResearch:true,context})});const result=await response.json().catch(()=>null);if(!response.ok||!result?.report||result.model!==requestModel)throw Error(result?.error||'Research backend unavailable. Deploy matching backend.');if(!sameUser(uid)||generation!==arGeneration)return;if(arKey===requestKey&&arModel()===requestModel){arVerifiedKey=requestKey;arVerifiedModel=requestModel;arKeyStatus();}const p={snapshot,result,durationMs:performance.now()-started};const saved=await arStore(uid,p);if(!sameUser(uid)||generation!==arGeneration)return;if(arContext().ticker===snapshot.ticker){arReport=p;arDraw();txt('arMessage',(saved?'':'Report not saved to history. ')+(result.report.partial?'Partial report — sources preserved. No automatic retry.':''));}}catch(e){if(sameUser(uid)&&generation===arGeneration){if(arContext().ticker===snapshot.ticker)txt('arMessage',String(e.message||'Research unavailable').slice(0,240));}}finally{if(sameUser(uid)&&generation===arGeneration){arBusy=false;arRequest=null;$('v122Model').disabled=false;$('arRun').removeAttribute('aria-busy');arRefresh();}}};
async function arConnect(restored=false){const uid=arSyncOwner();if(!sameUser(uid)||arChecking)return;const saved=dpVaultUsing('claude'),k=saved?dpVaultMarker:$('paClaudeKey').value.trim();if(!/^[!-~]{12,512}$/.test(k)){txt('dpClaudeStatus','Enter a valid Claude API key.');return;}let arConnectError='';const epoch=++arCheckEpoch,model=arModel();arChecking=true;arKey=k;arVerifiedKey='';arKeyStatus();try{const res=await dpApi('claude-connect',{method:'POST',body:JSON.stringify({...(saved?{useSavedCredentials:true}:{claudeKey:k}),model})});const result=await res.json().catch(()=>null);if(!res.ok||!result?.connected||result.model!==model)throw Error(result?.error||'Claude connection unavailable. Deploy matching backend.');if(!sameUser(uid)||epoch!==arCheckEpoch||arKey!==k)return;arVerifiedKey=k;arVerifiedModel=model;arChecking=false;arKeyStatus();if(!restored)await saveDevice('Claude');}catch(e){if(sameUser(uid)&&epoch===arCheckEpoch){arChecking=false;arVerifiedKey='';arKeyStatus();arConnectError=String(e.message||'Connection unavailable').slice(0,240);txt('dpClaudeStatus',arConnectError);}}finally{if(sameUser(uid)&&epoch===arCheckEpoch){arChecking=false;arKeyStatus();if(!arVerifiedKey)txt('dpClaudeStatus',arConnectError||'Connection not verified. Check API key, model access and backend.');}arRefresh();}}
$('dpClaudeConnect').onclick=()=>arConnect(false);
$('v105ClaudeDisconnect').onclick=()=>{if(dpVaultEligible())return dpVaultDisconnect('Claude');++arCheckEpoch;arChecking=false;arKey='';arVerifiedKey='';$('paClaudeKey').value='';$('v105RememberClaude').checked=false;arKeyStatus();saveDevice('Claude');};
$('paClaudeKey').oninput=()=>{++arCheckEpoch;arChecking=false;arKey='';arVerifiedKey='';arKeyStatus();};
// Saved-report age is minute-granular; avoid rebuilding hidden research UI twice per second.
setInterval(()=>{if(authorized&&!document.hidden&&!app.hidden&&v122Mode==='research')arRefresh();},5000);

function arLevelTips(){for(const side of ['Support','Resistance'])for(const id of ['v113'+side,'v114'+side+'Secondary','v116'+side+'Mid','v115'+side+'Major','v116'+side+'Ref']){const el=$(id),st=$(id+'Status');if(!el||!st)continue;const tip=st.textContent;if(el.dataset.arTip===tip)continue;el.dataset.arTip=tip;el.title=tip;el.tabIndex=tip?0:-1;el.setAttribute('aria-label',el.textContent+(tip?' · '+tip:''));el.onclick=()=>{el.classList.toggle('arPriceOpen');};el.onblur=()=>el.classList.remove('arPriceOpen');}}
let v121IntraTicker='',v121IntraSeq=0;function v121IntraReset(){const t=arContext().ticker;if(t!==v121IntraTicker){v121IntraTicker=t;++v121IntraSeq;txt('v121IntradayResult','');$('v121LoadIntraday').disabled=false;}}$('v121LoadIntraday').onclick=async()=>{v121IntraReset();const t=v121IntraTicker,uid=activeUid,seq=++v121IntraSeq;if(!sameUser(uid)||!validTicker(t)||!dpHasKeys()){txt('v121IntradayResult','Select a stock and connect Alpaca.');return;}$('v121LoadIntraday').disabled=true;txt('v121IntradayResult','Loading completed bars…');try{const r=await dpMarket('intraday',{target:t});if(!sameUser(uid)||seq!==v121IntraSeq||arContext().ticker!==t)return;const rows=Array.isArray(r.bars)?r.bars.filter(x=>Number.isFinite(x.high)&&Number.isFinite(x.low)&&x.high>=x.low&&x.low>0):[];if(r.ticker!==t||rows.length<3){txt('v121IntradayResult','Insufficient intraday history.');return;}const last=rows.at(-1),high=Math.max(...rows.map(x=>x.high)),low=Math.min(...rows.map(x=>x.low));txt('v121IntradayResult',`${r.source||'Alpaca'} · ${r.day||''} · ${rows.length} completed bars · High ${money(high)} · Low ${money(low)} · Last close ${money(last.close)} · These are observed session references, not confirmed support or resistance.`);}catch{if(sameUser(uid)&&seq===v121IntraSeq)txt('v121IntradayResult','Intraday data unavailable. Daily analysis unchanged.');}finally{if(sameUser(uid)&&seq===v121IntraSeq)$('v121LoadIntraday').disabled=false;}};$('paTarget').addEventListener('input',v121IntraReset);document.addEventListener('dpDashboardVisibility',()=>{if(!authorized){++v121IntraSeq;v121IntraTicker='';txt('v121IntradayResult','');$('v121LoadIntraday').disabled=false;}});
var arReady=true;arSyncOwner();arRefresh();arLevelTips();$('paTarget').addEventListener('input',arRefresh);
const earnPanel = $('earnPanel');
const earnFields = {revenue:'Revenue',dilutedEps:'EPS',netIncome:'Net income'};
const earnTiming = {bmo:'Before market open',amc:'After market close',dmh:'During market hours'};
const earnDateFormat = new Intl.DateTimeFormat(undefined,{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});
const earnMoney = new Intl.NumberFormat(undefined,{style:'currency',currency:'USD',notation:'compact',maximumFractionDigits:2});
let earnStock, earnDismissed = false, earnFlight, earnData, earnDataKey='', earnMetric = 'dilutedEps', earnDrag, earnManualPosition = false;
const earnCache = new Map();dpUpcomingReady=true;

// DISPLAY ONLY. This panel never supplies values to Market Intelligence / Shelf Lean.
const fiCache=new Map();
let fiFlight=null,fiData=null,fiDataKey='',fiEnabled=false,fiScope='',fiPeriod='quarterly',fiSeries='income',fiStatus='',fiParts={};
let fiReactionSeq=0,fiReactionKey='',fiReactionController=null,fiQuarterMemo=null;
let fiForeignFlight=null,fiForeignEvidence=null,fiForeignStatus='';
const fiKeys={revenue:'Revenue',netIncome:'Net income',dilutedEps:'EPS (diluted)',fcf:'Free cash flow'};
const fiMoney=new Intl.NumberFormat(undefined,{style:'currency',currency:'USD',notation:'compact',maximumFractionDigits:2});
const fiExact=new Intl.NumberFormat(undefined,{style:'currency',currency:'USD',maximumFractionDigits:2});
const fiExactEps=new Intl.NumberFormat(undefined,{style:'currency',currency:'USD',minimumFractionDigits:2,maximumFractionDigits:6});
const fiExactFor=(k,value)=>(k==='dilutedEps'?fiExactEps:fiExact).format(value);
const fiNum=v=>typeof v==='number'&&Number.isFinite(v);
const fiFmt=(v,kind='money')=>!fiNum(v)?'N/A':kind==='pct'?v.toFixed(1)+'%':kind==='ratio'?v.toFixed(2)+'×':fiMoney.format(v);
const fiNode=(tag,text,cls)=>arE(tag,text,cls);
function fiSameRender(host,parts){
 const old=host._fiRenderParts;
 if(old&&old.length===parts.length&&old.every((v,i)=>Object.is(v,parts[i])))return true;
 host._fiRenderParts=parts;return false;
}
function fiClear(reset=false){
 fiForeignFlight?.controller.abort();fiForeignFlight=null;fiForeignEvidence=null;fiForeignStatus='';
 fiFlight?.controller.abort();fiFlight=null;fiData=null;fiDataKey='';fiStatus='';fiParts={};fiQuarterMemo=null;
 fiReactionController?.abort();fiReactionController=null;++fiReactionSeq;fiReactionKey='';
 if(reset){fiEnabled=false;fiCache.clear();fiScope='';}
}
function fiCurrent(){return JSON.stringify([activeUid,dpCredentialGeneration,earnStock?.ticker]);}
function fiFresh(entry,now=Date.now(),ttl=900000){return !!entry&&Number.isFinite(entry.at)&&now-entry.at>=0&&now-entry.at<ttl;}
function fiSourcePin(core){
 if(core?.identityVerified!==true||core.partial!==false||typeof core.ticker!=='string')return null;
 const s=core.statementFreshness,l=s?.latestPeriodicFiling,a=s?.latestAnnualFiling;
 const read=r=>{
  if(!/^(?:10-[KQ]|20-F|40-F)(?:\/A)?$/.test(r?.form||'')||!fiDateKey(r.end)||!fiDateKey(r.filed)||r.end>r.filed||typeof r.url!=='string')return null;
  const link=fiSecLink(r.url),cik=link?Number(new URL(link).pathname.match(/^\/Archives\/edgar\/data\/(\d+)\//)?.[1]):NaN;
  return fiSourceInAccession(r.url,cik,r.accession)?[r.form,r.end,r.filed,r.accession,r.url,cik]:null;
 };
 const periodic=read(l),annual=a==null?null:read(a),v=core.sourceRevision??null;
 if(!periodic||a!=null&&(!annual||annual[5]!==periodic[5])||v!==null&&(typeof v!=='string'||!/^[A-Za-z0-9_.:-]{1,128}$/.test(v)))return null;
 return JSON.stringify([core.ticker,core.source||null,periodic,annual,v]);
}
function fiFilingWitness(core,filings){
 const s=core?.statementFreshness,p=s?.latestPeriodicFiling,a=s?.latestAnnualFiling;
 const forms=['10-K','10-Q','20-F','40-F'];
 if(!p||core?.identityVerified!==true||filings?.identityVerified!==true||filings.ticker!==core.ticker||filings.source!==core.source||!Array.isArray(filings.filings)||filings.filings.length>64)return false;
 const ref=(form,end,filed,url)=>{
  const z=typeof url==='string'?fiSecLink(url):null;
  const m=z?new URL(z).pathname.match(/^\/Archives\/edgar\/data\/(\d+)\/(\d{10})(\d{2})(\d{6})\//):null;
  const accession=m?m.slice(2).join('-'):null,cik=m?Number(m[1]):NaN;
  if(!forms.includes(form)||!fiDateKey(end)||!fiDateKey(filed)||end>filed||!fiSourceInAccession(url,cik,accession))return null;
  return {form,end,filed,accession,cik};
 };
 const ordinary=filings.filings.filter(r=>forms.includes(r?.form));
 const rows=ordinary.map(r=>ref(r.form,r.reportDate,r.date,r.url));
 const key=r=>r.end+'|'+r.filed+'|'+r.accession+'|'+r.form;
 const expected=ref(p.form,p.end,p.filed,p.url);
 if(!expected||expected.accession!==p.accession||rows.some(r=>r?.cik!==expected.cik))return false;
 const latest=items=>items.reduce((best,r)=>best===null||key(r)>key(best)?r:best,null);
 const exact=(r,w)=>r&&w&&key(r)===key(w)&&r.cik===w.cik;
 if(!exact(latest(rows),expected))return false;
 const annual=latest(rows.filter(r=>r.form!=='10-Q'));
 if(a==null)return annual===null;
 const expectedAnnual=ref(a.form,a.end,a.filed,a.url);
 return expectedAnnual?.accession===a.accession&&!!exact(annual,expectedAnnual);
}
function fiFilingFresh(entry,core){
 if(!fiFresh(entry)||entry.q4End!==fiQ4Missing(core))return false;
 const pin=fiSourcePin(core);return !!pin&&entry.sourcePin===pin;
}
async function fiBoundedSection(parent,ms,run){
 if(parent.aborted)throw Error('Cancelled');
 const controller=new AbortController();
 let timer,cancel;
 const stopped=new Promise((_,reject)=>{
  const stop=text=>{controller.abort();reject(Error(text));};
  cancel=()=>stop('Cancelled');
  parent.addEventListener('abort',cancel,{once:true});
  timer=setTimeout(()=>stop('Timed out'),ms);
 });
 try{
  const value=await Promise.race([stopped,(async()=>run(controller.signal))()]);
  if(controller.signal.aborted)throw Error('Cancelled');
  return value;
 }finally{clearTimeout(timer);parent.removeEventListener('abort',cancel);}
}
function fiWarmCore(){return fiFresh(fiCache.get(fiCurrent())?.core);}
function earnCurrent(){return JSON.stringify([activeUid,dpCredentialGeneration,dpHasFinn(),earnStock?.ticker]);}
function earnScopedData(){return earnDataKey===earnCurrent()?earnData||{}:{};}
function fiLiveOK(){return !earnPanel.hidden&&!app.hidden&&sameUser(activeUid)&&earnStock&&validTicker(earnStock.ticker);}
function fiKpi(label,value,source){
 const cell=fiNode('div',null,'fi-kpi');cell.append(fiNode('small',label),fiNode('strong',value));
 if(source)cell.title=source;return cell;
}
function fiEvidence(host,evidence){
 const urls=new Set();
 function visit(x,depth=0){
  if(depth>8||!x||typeof x!=='object'||urls.size>=8)return;
  if(typeof x.url==='string'){const url=fiSecLink(x.url);if(url)urls.add(url);}
  if(Array.isArray(x))for(const item of x.slice(0,32))visit(item,depth+1);
  else for(const item of Object.values(x).slice(0,40))visit(item,depth+1);
 }
 visit(evidence);
 const sig=JSON.stringify([...urls]);if(host._fiSignature===sig)return;host._fiSignature=sig;
 host.replaceChildren(...[...urls].map((url,i)=>arLink(url,'SEC source '+(i+1))));
}
function fiPeriodNote(section){
 const e=fiData?.statementFreshness?.sections?.[section];
 return e?.status==='older_than_latest_periodic_filing'&&/^\d{4}-\d{2}-\d{2}$/.test(e.latestFilingPeriodEnd)?' · older than filing period '+e.latestFilingPeriodEnd:'';
}
function fiPaintOverview(){
 if(!fiReady||!fiLiveOK())return;
 if(fiData&&fiDataKey!==fiCurrent()){fiClear();fiRender();return;}
 const t=earnStock.ticker,q=marketContext?.ticker===t?marketContext.quote:null;
 const stamp=Date.parse(q?.asOf),age=Date.now()-stamp;
 const qok=fiNum(q?.price)&&q.price>0&&Number.isFinite(stamp)&&age>=-60000;
 const valuationQuoteOK=qok&&age<=7*86400000;
 txt('fiPrice',qok?money(q.price):'N/A');
 const ch=qok&&q.previousClose>0?(q.price/q.previousClose-1)*100:null;
 txt('fiChange',fiNum(ch)?(ch>=0?'+':'')+ch.toFixed(2)+'%':'');
 $('fiChange').className=fiNum(ch)?ch>=0?'pro-pos':'pro-neg':'';
 txt('fiQuoteStamp',qok?'Last reported quote · '+new Date(q.asOf).toLocaleString()+(age>7*86400000?' · stale for valuation':''):'Price unavailable');
 const cache=dpValCache.get(t);
 const v=dpHasFinn()&&dpValScope===JSON.stringify([activeUid,dpCredentialGeneration])&&cache&&Date.now()-cache.at>=0&&Date.now()-cache.at<cache.ttl&&cache.data?.ticker===t&&cache.data?.source==='Finnhub'?cache.data:null;
 const cap=fiNum(v?.marketCapUsd)&&v.marketCapUsd>0?v.marketCapUsd:null;
 const peBasis={peTTM:'P/E (TTM)',peExclExtraTTM:'P/E (TTM, excl. extra.)',peBasicExclExtraTTM:'Basic P/E (TTM, excl. extra.)'}[v?.peBasis];
 const pe=fiNum(v?.peTtm)&&v.peTtm>0&&peBasis?v.peTtm:null;
 const fwdRaw=valuationQuoteOK&&fiNum(v?.forwardEps)&&v.forwardEps>0?q.price/v.forwardEps:null;
 const fwd=fiNum(fwdRaw)&&fwdRaw>0?fwdRaw:null;
 const ttm=fiData?.ttm||{};
 txt('fiTtmPeriod',ttm.end?'TTM reporting period ending '+ttm.end+fiPeriodNote('ttm'):'TTM reporting period unavailable');
 const freshness=fiData?.statementFreshness,latest=freshness?.latestPeriodicFiling;
 const older=Object.values(freshness?.sections||{}).some(e=>e?.status==='older_than_latest_periodic_filing');
 txt('fiFreshness',older&&latest?.end?'Older structured financial data · latest filed period '+latest.end+(latest.filed?' · filed '+latest.filed:''):'');
 fiEvidence($('fiFreshnessSources'),older?latest:null);
 txt('fiSector',fiData?.identityVerified===false?'SEC issuer identity not verified':fiData?.profile?.accountingStandard==='IFRS'?'IFRS filing · verified native values shown separately':fiData?.profile?.sector||(fiData?.profile?.industry?'SEC industry · '+fiData.profile.industry:'Sector: N/A'));
 const host=$('fiOverview');
 const netRevenue=fiData?.profile?.revenueBasis==='Net interest + noninterest income';
 const cells=[['Market Cap',fiFmt(cap),'Finnhub · USD'],[peBasis||'P/E (TTM)',fiFmt(pe,'ratio'),'Finnhub · '+(peBasis||'Unavailable')],['Forward P/E',fiFmt(fwd,'ratio'),'Calculated · matching quote ÷ four future Finnhub EPS periods; fiscal labels, split basis and analyst update time not independently verified; stale or future quote withheld'],[netRevenue?'Net revenue (TTM)':'Revenue (TTM)',fiFmt(ttm.revenue),'SEC · '+(fiData?.profile?.revenueBasis||'reported revenue')+' · '+(ttm.end||'period unavailable')],['Net income (TTM)',fiFmt(ttm.netIncome),'SEC · '+(ttm.end||'period unavailable')],['Free cash flow (TTM)',fiFmt(ttm.fcf),'SEC · calculated operating cash flow less reported capex · '+(ttm.end||'period unavailable')]];
 const signature=JSON.stringify(cells);if(host._fiSignature!==signature){host._fiSignature=signature;host.replaceChildren(...cells.map(x=>fiKpi(...x)));}fiEvidence($('fiTtmSources'),ttm.provenance);
}
function fiQ4Missing(core){
 const annual=Array.isArray(core?.annual)?core.annual.filter(r=>r&&/^\d{4}-\d{2}-\d{2}$/.test(r.end)).slice().sort((a,b)=>b.end.localeCompare(a.end)):[];
 const end=annual[0]?.end;
 return end&&Array.isArray(core?.quarterly)&&core.quarterly.some(r=>r?.end===end&&!fiNum(r.dilutedEps))?end:null;
}
function fiSourceInAccession(url,cik,accession){
 if(!Number.isSafeInteger(cik)||cik<=0||!/^\d{10}-\d{2}-\d{6}$/.test(accession||'')||!fiSecLink(url))return false;
 const u=new URL(url),path='/Archives/edgar/data/'+cik+'/'+accession.replaceAll('-','')+'/';
 return u.pathname.startsWith(path)&&/^[A-Za-z0-9_.-]+$/.test(u.pathname.slice(path.length))&&!u.search&&!u.hash&&!u.username&&!u.password&&!u.port;
}
function fiDirectQ4(core,rows){
 if(core?.identityVerified!==true||core.profile?.accountingStandard==='IFRS'||!Array.isArray(core.annual))return rows;
 const proofs=Array.isArray(core.reportedQuarterlyFinancials)?core.reportedQuarterlyFinancials:[];
 if(proofs.length!==1)return rows;
 const f=proofs[0],end=f?.end,keys=['revenue','netIncome'];
 const annual=core.annual.filter(a=>a?.end===end);
 if(!f||f.method!=='reported_earnings_exhibit'||f.requires_annual_corroboration!==true||f.currencyBasis!=='dollar_statement_scale_confirm_against_USD_annual'||f.annualEnd!==end||annual.length!==1||!fiSourceInAccession(f.url,f.issuerCik,f.accession)||!fiSourceInAccession(f.primaryUrl,f.issuerCik,f.accession))return rows;
 const a=annual[0];
 if(a.accession!==f.annualAccession||!keys.every(k=>{
  const proof=a.provenance?.[k],fact=proof?.facts?.[0];
  return Number.isSafeInteger(f[k])&&Number.isSafeInteger(f.annualReported?.[k])&&a[k]===f.annualReported[k]&&proof?.method==='reported'&&Array.isArray(proof.facts)&&proof.facts.length===1&&fact?.accession===f.annualAccession&&fact.end===end&&fact.start===a.start&&fiSourceInAccession(fact.url,f.issuerCik,f.annualAccession);
 }))return rows;
 return rows.map(row=>{
  if(row.end!==end||row.accession!==f.annualAccession)return row;
  const derived=keys.filter(k=>{
   const proof=row.provenance?.[k],facts=proof?.facts;
   if(!Number.isSafeInteger(row[k])||proof?.method!=='cumulative_difference'||!Array.isArray(facts)||facts.length!==2)return false;
   const [fy,ytd]=facts,prevEnd=Date.parse(ytd?.end),start=Date.parse(row.start);
   return fy?.accession===a.accession&&fy.start===a.start&&fy.end===a.end&&ytd?.start===a.start&&Number.isFinite(start)&&start-prevEnd===86400000&&fiSourceInAccession(fy.url,f.issuerCik,fy.accession)&&fiSourceInAccession(ytd.url,f.issuerCik,ytd.accession);
  });
  if(!derived.length)return row;
  const next={...row,provenance:{...row.provenance},yoy:{...row.yoy},yoyComparisons:{...row.yoyComparisons}};
  for(const k of derived){
   const old=row[k];next[k]=f[k];
   next.provenance[k]={method:'reported_earnings_exhibit',facts:[{url:f.url,accession:f.accession,filed:f.filed,end:f.end}],annualEvidence:a.provenance[k],originalCalculated:old,calculatedProvenance:row.provenance[k]};
   if(old!==f[k]){next.yoy[k]=null;delete next.yoyComparisons[k];}
  }
  return next;
 });
}
function fiQuarterRows(){
 const args=[fiCurrent(),fiData?.identityVerified,fiData?.profile?.accountingStandard,fiData?.quarterly,fiData?.annual,fiData?.reportedQuarterlyEps,fiData?.reportedQuarterlyFinancials];
 if(fiQuarterMemo&&args.every((x,i)=>Object.is(x,fiQuarterMemo.args[i])))return fiQuarterMemo.rows;
 const rows=fiDirectQ4(fiData,fiComputeQuarterRows());
 fiQuarterMemo={args,rows};return rows;
}
const fiQ4CommonScope='Issuer-reported common-stock diluted EPS; selected security class not independently established. Same-exhibit comparative may reflect recast.';
function fiQ4CommonReceipt(core,f){
 const check=f?.annualCrossCheck,prior=f?.priorComparable,latest=core?.statementFreshness?.latestAnnualFiling;
 if(core?.identityVerified!==true||core?.profile?.accountingStandard==='IFRS'||f?.ticker!==core.ticker||f.method!=='reported_earnings_exhibit_common_basis'||f.currency!=='USD/share'||f.reviewOnlyNoValuation!==true||f.displayScope!==fiQ4CommonScope||
    !fiDateKey(f.end)||!fiDateKey(f.filed)||f.end>=f.filed||f.filed>v909NYDay()||!fiSourceInAccession(f.url,f.issuerCik,f.accession)||!fiSourceInAccession(f.primaryUrl,f.issuerCik,f.accession)||f.primaryUrl===f.url||!fiNum(f.value)||
    !fiDateKey(prior?.end)||prior.end>=f.end||prior.accession!==f.accession||prior.url!==f.url||prior.filed!==f.filed||prior.method!=='same_reported_earnings_exhibit'||prior.basis!=='same-release historical comparative; may be recast'||!fiNum(prior.value)||
    !check||check.annualAccession!==f.annualAccession||latest?.form!=='10-K'||latest.end!==f.end||latest.accession!==f.annualAccession||!fiSourceInAccession(latest.url,f.issuerCik,f.annualAccession))return false;
 if(!Array.isArray(core.quarterly)||[f.end,prior.end].some(end=>{
  const rows=core.quarterly.filter(r=>r?.end===end);
  return rows.length!==1||rows[0].dilutedEps!==null;
 }))return false;
 const annual=Array.isArray(core.annual)?core.annual.filter(r=>fiDateKey(r?.end)).slice().sort((a,b)=>b.end.localeCompare(a.end)):[];
 const matches=(r,end,eps)=>{
  const p=r?.provenance?.dilutedEps,v=p?.facts?.[0];
  return r?.end===end&&fiNum(eps)&&r.dilutedEps===eps&&r.accession===f.annualAccession&&p?.method==='reported'&&Array.isArray(p.facts)&&p.facts.length===1&&
   v?.tag==='EarningsPerShareDiluted'&&v.form==='10-K'&&v.accession===f.annualAccession&&v.start===r.start&&v.end===r.end&&v.filed===latest.filed&&v.url===latest.url;
 };
 return matches(annual[0],f.end,check.current)&&matches(annual[1],prior.end,check.prior);
}
function fiComputeQuarterRows(){
 if(fiData?.identityVerified===false)return [];
 const rows=Array.isArray(fiData?.quarterly)?fiData.quarterly:[];
 const end=fiQ4Missing(fiData),reported=(Array.isArray(fiData?.reportedQuarterlyEps)?fiData.reportedQuarterlyEps:[]).filter(r=>r&&r.end===end&&fiNum(r.value)&&fiSecLink(r.url)&&(r.method==='reported_earnings_exhibit'||fiQ4CommonReceipt(fiData,r)));
 if(!end||reported.length!==1)return rows;
 const fact=reported[0],prior=fact.priorComparable;
 const annualEnds=Array.isArray(fiData?.annual)?fiData.annual.map(r=>r?.end).filter(d=>/^\d{4}-\d{2}-\d{2}$/.test(d)).sort((a,b)=>b.localeCompare(a)):[];
 const priorOK=prior&&prior.end===annualEnds[1]&&prior.end<end&&prior.method==='same_reported_earnings_exhibit'&&prior.accession===fact.accession&&prior.url===fact.url&&fiNum(prior.value)&&fiSecLink(prior.url);
 // Direct same-exhibit comparative is split-basis coherent as reported. Never
 // overwrite a direct CompanyFacts value, or infer missing EPS by subtraction.
 const common=fact.method==='reported_earnings_exhibit_common_basis';
 const proof=x=>({method:'reported_earnings_exhibit',facts:[x],...(common?{displayScope:fiQ4CommonScope}:{})});
 return rows.map(r=>{
  if(r.end===end&&!fiNum(r.dilutedEps)){
   const result={...r,dilutedEps:fact.value,provenance:{...r.provenance,dilutedEps:proof(fact)}};
   if(priorOK){
    const change=fact.value-prior.value,percent=prior.value>0?change/prior.value*100:null;
    result.yoy={...r.yoy,dilutedEps:fiNum(percent)?percent:null};
    result.yoyComparisons={...r.yoyComparisons,dilutedEps:{status:prior.value>0?'comparable':'nonpositive_prior',current:fact.value,prior:prior.value,changeAbsolute:change,percent:fiNum(percent)?percent:null,priorEnd:prior.end,priorProvenance:proof(prior),sourceBasis:'same reported earnings exhibit'}};
   }
   return result;
  }
  if(priorOK&&r.end===prior.end&&!fiNum(r.dilutedEps))return {...r,dilutedEps:prior.value,provenance:{...r.provenance,dilutedEps:proof(prior)}};
  return r;
 });
}
function fiRows(){
 if(fiData?.identityVerified===false)return [];
 const expanded=fiPeriod==='quarterly'?(Array.isArray(fiData?.quarterly)?fiQuarterRows():undefined):fiData?.annual;
 if(Array.isArray(expanded))return expanded.filter(x=>x&&/^\d{4}-\d{2}-\d{2}$/.test(x.end)).slice().sort((a,b)=>a.end.localeCompare(b.end)).slice(fiPeriod==='annual'?-5:-8);
 if(fiPeriod==='annual')return [];
 const m=new Map();
 for(const key of ['revenue','netIncome','dilutedEps'])for(const row of (earnScopedData().sec?.quarterly?.[key]||[])) {
  if(!fiNum(row.value)||!/^\d{4}-\d{2}-\d{2}$/.test(row.end))continue;
  if(!m.has(row.end))m.set(row.end,{end:row.end}); m.get(row.end)[key]=row.value;
 }
 return [...m.values()].sort((a,b)=>a.end.localeCompare(b.end)).slice(-8);
}
const fiSVG=(tag,attrs={},label)=>{const n=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,String(v));if(label)n.textContent=label;return n;};
function fiSelectButtons(){for(const b of earnPanel.querySelectorAll('[data-fi-period]'))b.setAttribute('aria-pressed',String(b.dataset.fiPeriod===fiPeriod));for(const b of earnPanel.querySelectorAll('[data-fi-series]'))b.setAttribute('aria-pressed',String(b.dataset.fiSeries===fiSeries));}
function fiYoyText(r,k){
 const c=r.yoyComparisons?.[k];
 if(c?.status==='nonpositive_prior'&&fiNum(c.changeAbsolute)&&fiNum(c.prior)&&c.prior<=0){
  return ' · YoY absolute '+(c.changeAbsolute>0?'+':'')+fiExactFor(k,c.changeAbsolute)+' (prior ≤0; percentage N/A)';
 }
 return fiNum(r.yoy?.[k])?' (comparable reported YoY '+fiFmt(r.yoy[k],'pct')+(c?.sourceBasis==='same reported earnings exhibit'?' · same earnings exhibit':'')+')':'';
}
// Preserve exact bars and hover values. Prevent the zero tick and a very small
// positive/negative extremum from rendering overlapping axis labels.
function fiAxisTicks(hi,lo,y){
 const ticks=[];
 for(const v of new Set([0,hi,lo,(hi+lo)/2]))if(ticks.every(q=>Math.abs(y(q)-y(v))>=12))ticks.push(v);
 return ticks.sort((a,b)=>y(a)-y(b));
}
function fiDraw(){
 fiSelectButtons();txt('fiRevenueBasis',(fiData?.profile?.revenueBasis||(Array.isArray(fiData?.quarterly)?'Reported fiscal periods · USD':earnScopedData().sec?.quarterly?'Legacy SEC summary · period normalization not verified':'Reported financial periods · USD'))+fiPeriodNote(fiPeriod));const host=$('fiChart');
 if(fiSameRender(host,[fiCurrent(),fiPeriod,fiSeries,fiData?.quarterly,fiData?.annual,fiData?.reportedQuarterlyEps?.length?fiData.reportedQuarterlyEps:null,fiData?.reportedQuarterlyFinancials,earnScopedData().sec?.quarterly]))return;
 const rows=fiRows(),series=fiSeries==='income'?['revenue','netIncome']:fiSeries==='eps'?['dilutedEps']:['fcf'];
 const common=fiSeries==='eps'&&rows.some(r=>r.provenance?.dilutedEps?.displayScope===fiQ4CommonScope);
 host.replaceChildren();txt('fiChartDetail','');fiEvidence($('fiChartSources'),null);
 if(!rows.some(r=>series.some(k=>fiNum(r[k])))){host.append(fiNode('p','No verified '+fiPeriod+' values available.','fi-muted'));return;}
 const colors=['#5696d8','#36b99d'],values=rows.flatMap(r=>series.map(k=>r[k])).filter(fiNum);
 const hi=Math.max(0,...values),lo=Math.min(0,...values),span=hi-lo||1,left=56,top=30,bottom=170,w=548-left;
 const y=v=>top+(hi-v)*(bottom-top)/span;
 const svg=fiSVG('svg',{viewBox:'0 0 560 200',role:'group','aria-label':'Financial Performance · '+fiPeriod+' · USD'});
 series.forEach((k,i)=>{svg.append(fiSVG('circle',{cx:60+i*150,cy:12,r:4,fill:colors[i]}),fiSVG('text',{x:69+i*150,y:16},fiKeys[k]));});
 const ticks=fiAxisTicks(hi,lo,y);
 for(const v of ticks){svg.append(fiSVG('line',{x1:left,x2:548,y1:y(v),y2:y(v),class:'fi-gridline'}),fiSVG('text',{x:left-5,y:y(v)+3,'text-anchor':'end'},fiFmt(v)));}
 const step=w/rows.length,bw=Math.min(23,step/(series.length+1));
 rows.forEach((r,i)=>{const cx=left+step*(i+.5),g=fiSVG('g',{tabindex:0,role:'button','aria-label':r.end+' · '+series.map(k=>fiKeys[k]+' '+(fiNum(r[k])?fiExactFor(k,r[k]):'N/A')+(r.provenance?.[k]?.displayScope===fiQ4CommonScope?' · issuer common-stock basis; selected class not verified':'')).join(' · ')});
 const detail=()=>{txt('fiChartDetail',(r.start?r.start+' – ':'')+r.end+(r.filed?' · statement filed '+r.filed:'')+(typeof r.historicalBasis==='string'&&r.historicalBasis.trim()?' · '+r.historicalBasis.trim().slice(0,240):'')+' · '+series.map(k=>fiKeys[k]+': '+(fiNum(r[k])?fiExactFor(k,r[k]):'N/A')+(r.provenance?.[k]?.method==='reported_earnings_exhibit'?' · reported earnings exhibit'+(r.provenance[k].facts?.[0]?.filed?' filed '+r.provenance[k].facts[0].filed:'')+' (as reported)'+(fiNum(r.provenance[k].originalCalculated)&&r.provenance[k].originalCalculated!==r[k]?' · original derived '+fiExactFor(k,r.provenance[k].originalCalculated):''):r.provenance?.[k]?.method&&r.provenance[k].method!=='reported'?' · calculated':'')+(r.provenance?.[k]?.displayScope===fiQ4CommonScope?' · '+fiQ4CommonScope:'')+fiYoyText(r,k)).join(' · '));fiEvidence($('fiChartSources'),series.flatMap(k=>[r.provenance?.[k],r.yoyComparisons?.[k]?.priorProvenance]));};
 g.append(fiSVG('title',{},g.getAttribute('aria-label')));
 series.forEach((k,j)=>{if(!fiNum(r[k]))return;g.append(fiSVG('rect',{x:cx+(j-series.length/2)*bw+1,y:Math.min(y(0),y(r[k])),width:bw-2,height:Math.max(1,Math.abs(y(r[k])-y(0))),rx:2,fill:colors[j]}));});
 g.append(fiSVG('text',{x:cx,y:188,'text-anchor':'middle'},fiPeriod==='annual'?r.end.slice(0,4):r.end.slice(2,7)));
 g.addEventListener('pointerenter',detail);g.addEventListener('focus',detail);g.addEventListener('click',detail);g.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();detail();}});
 svg.append(g);});
 host.append(svg);txt('fiChartDetail',common?'Reported issuer common-stock EPS where noted. Selected share class not verified. Select a bar for source.':rows.some(r=>Object.values(r.provenance||{}).some(p=>fiNum(p?.originalCalculated)))?'SEC reported Q4 values used where annual basis corroborates · Select a bar for source and original derived amount.':'SEC reported period end · Select a bar for precise amounts.');
}
function fiStatList(host,items){
 host.replaceChildren();for(const [label,value] of items){const row=fiNode('div',null,'fi-stat');row.append(fiNode('dt',label),fiNode('dd',value));host.append(row);}
}
function fiHealthOverlay(h,e){
 if(!h||!e||fiNum(h.debt)||h.end!==e.end||h.filed!==e.filed||e.currency!=='USD'||e.method!=='sum_of_exact_reported_consolidated_balance_sheet_components'||!/^\d{10}-\d{2}-\d{6}$/.test(e.accession)||!fiNum(e.debt)||e.debt<0||e.reportedDebt!==e.debt||typeof e.debtBasis!=='string'||!Array.isArray(e.components)||e.components.length!==2)return h;
 const instance=fiSecLink(e.source?.instanceUrl),labels=fiSecLink(e.source?.labelsUrl),digits=e.accession.replaceAll('-','');
 if(!instance||!labels||![instance,labels].every(url=>new URL(url).pathname.startsWith('/Archives/edgar/data/')&&new URL(url).pathname.includes('/'+digits+'/')))return h;
 const match=(p,r)=>p&&r&&p.accession===e.accession&&p.end===e.end&&r.accession===e.accession&&r.end===e.end&&p.tag===r.tag&&r.unit==='USD'&&fiNum(r.value);
 const cashOK=match(h.provenance?.cash,e.reportedCash)&&h.cash===e.reportedCash.value&&h.cash>=0;
 const equityOK=match(h.provenance?.equity,e.reportedEquity)&&e.reportedEquity.value>0;
 if(!cashOK&&!equityOK)return h;
 if(e.components.some(c=>!c||!fiNum(c.value)||c.value<0||!['current','noncurrent'].includes(c.kind))||new Set(e.components.map(c=>c.kind)).size!==2||Math.abs(e.components.reduce((a,c)=>a+c.value,0)-e.debt)>Math.max(1e-7,Number.EPSILON*Math.abs(e.debt)*16))return h;
 const proof={method:'reported_filing_balance_sheet_debt',basis:e.debtBasis,accession:e.accession,end:e.end,facts:[{url:instance},{url:labels}],components:e.components};
 return {...h,debt:e.debt,debtBasis:e.debtBasis,netCash:cashOK?h.cash-e.debt:null,debtEquity:equityOK?e.debt/e.reportedEquity.value:null,provenance:{...h.provenance,debt:proof}};
}
function fiReportedBorrowing(h){
 const b=h?.reportedBorrowingComponents,p=h?.provenance,term=b?.termDebtCorroboration;
 const keys=['commercialPaper','longTermDebtCurrent','debtNoncurrent','longTermDebtTotal'];
 const tags=['CommercialPaper','LongTermDebtCurrent','LongTermDebtNoncurrent','LongTermDebt'];
 if(fiData?.identityVerified!==true||fiNum(h?.debt)||b?.method!=='commercial_paper_plus_reported_long_term_maturities'||b.currency!=='USD'||b.end!==h?.end||!Array.isArray(b.components)||b.components.length!==3||!Number.isSafeInteger(b.value)||b.value<0)return null;
 const link=fiSecLink(term?.url),cik=link?Number(new URL(link).pathname.match(/^\/Archives\/edgar\/data\/(\d+)\//)?.[1]):NaN;
 if(![...b.components,term].every((f,i)=>{
  const source=p?.[keys[i]];
  if(!f||!source||f.tag!==tags[i]||source.tag!==f.tag)return false;
  return f.start===null&&f.end===h.end&&f.filed===h.filed&&f.accession===b.accession&&source.start===null&&source.end===f.end&&source.filed===f.filed&&source.accession===f.accession&&source.url===f.url&&fiSourceInAccession(f.url,cik,b.accession)&&Number.isSafeInteger(f.value)&&f.value>=0;
 }))return null;
 const [cp,current,noncurrent]=b.components;
 return Number.isSafeInteger(current.value+noncurrent.value)&&current.value+noncurrent.value===term.value&&cp.value+term.value===b.value?b:null;
}
function fiLeaseDebt(h){
 const components=h?.debtComponents,p=h?.provenance;
 if(fiData?.identityVerified!==true||!Array.isArray(components)||components.length!==2||!Number.isSafeInteger(h.debt)||h.debt<0)return null;
 const a=components[0],b=components[1],url=fiSecLink(a?.url);
 const cik=url?Number(new URL(url).pathname.match(/^\/Archives\/edgar\/data\/(\d+)\//)?.[1]):NaN;
 const same=f=>f?.start===null&&f.end===h.end&&f.filed===h.filed&&f.accession===a?.accession&&fiSourceInAccession(f.url,cik,a.accession);
 const match=(f,src,tag)=>f?.tag===tag&&src?.tag===tag&&same(f)&&same(src)&&f.url===src.url&&f.unit==='USD'&&Number.isSafeInteger(f.value)&&f.value>=0;
 if(!match(a,p?.debtCurrent,'DebtCurrent')||!match(b,p?.debtAndLeaseNoncurrent,'LongTermDebtAndCapitalLeaseObligations')||a.value+b.value!==h.debt)return null;
 const cash=fiNum(h.netCash)&&Number.isSafeInteger(h.cash)&&h.cash>=0&&h.cash-h.debt===h.netCash&&p?.cash?.tag==='CashAndCashEquivalentsAtCarryingValue'&&same(p.cash);
 const equity=fiNum(h.debtEquity)&&h.debtEquity>=0&&p?.equity?.tag==='StockholdersEquity'&&same(p.equity);
 const notes=['Current debt plus noncurrent debt and capital lease obligations; other obligations excluded.'];
 if(cash)notes.push('Net cash uses cash and equivalents only.');
 if(equity)notes.push('D/E uses parent stockholders’ equity; not debt-to-capital.');
 return {components,cash,equity,note:notes.join(' ')};
}
function fiRecognizedBorrowing(h,e){
 const d=fiData,s=d?.statementFreshness,l=s?.latestPeriodicFiling,q=s?.sections?.health,p=h?.provenance;
 if(!h||!e||h.debt!==null||h.debtComponents!==undefined||h.reportedBorrowingComponents||fiNum(h.reportedLongTermDebt)||fiDataKey!==fiCurrent()||d?.identityVerified!==true||d.partial!==false||d.ticker!==earnStock?.ticker||e.ticker!==d.ticker||e.method!=='same_filing_reported_borrowing_carrying_amounts'||e.status!=='supplemental_not_merged'||e.currency!=='USD'||typeof e.sourceSHA256!=='string'||!/^[a-f0-9]{64}$/.test(e.sourceSHA256))return null;
 const {end,filed,accession,issuerCik,source,debt,components,carryingDisclosure:w}=e;
 const sameSource=u=>typeof u==='string'&&fiSourceInAccession(u,issuerCik,accession);
 if(!fiDateKey(end)||!fiDateKey(filed)||end>filed||filed>v909NYDay()||end!==h.end||filed!==h.filed||l?.form!=='10-Q'||l.end!==end||l.filed!==filed||l.accession!==accession||q?.status!=='period_matches'||q.periodEnd!==end||q.latestFilingPeriodEnd!==end||!sameSource(l.url)||!sameSource(source)||!source.endsWith('_htm.xml'))return null;
 const amount=v=>Number.isSafeInteger(v)&&v>=0;
 const id=v=>typeof v==='string'&&/^[A-Za-z_][A-Za-z0-9_.-]{0,127}$/.test(v);
 const ids=f=>id(f?.contextRef)&&id(f?.factId);
 const match=(f,key,tag)=>{const z=p?.[key];return f?.tag===tag&&f.unit==='USD'&&amount(f.value)&&ids(f)&&z?.tag===tag&&z.unit==='USD'&&z.value===f.value&&z.start===null&&z.form==='10-Q'&&z.end===end&&z.filed===filed&&z.accession===accession&&sameSource(z.url);};
 if(!Array.isArray(components)||components.length!==2)return null;
 const [a,b]=components;
 if(a?.kind!=='current'||b?.kind!=='noncurrent'||!match(a,'shortTermBorrowings','ShortTermBorrowings')||!match(b,'debtNoncurrent','LongTermDebtNoncurrent')||a.contextRef!==b.contextRef||a.factId===b.factId||!amount(debt)||debt!==a.value+b.value||w?.tag!=='FairValueDisclosuresTextBlock'||w.unit!=='USD'||w.carryingNotFairValue!==true||w.current!==a.value||w.noncurrent!==b.value||!ids(w)||[a.factId,b.factId].includes(w.factId))return null;
 const tied=f=>f?.contextRef===a.contextRef&&![a.factId,b.factId,w.factId].includes(f.factId);
 const net=h.netCash===null&&match(e.cash,'cash','CashAndCashEquivalentsAtCarryingValue')&&tied(e.cash)&&e.cash.value===h.cash&&e.netCash===h.cash-debt?e.netCash:null;
 const ratio=h.debtEquity===null&&match(e.equity,'equity','StockholdersEquity')&&tied(e.equity)&&e.equity.value>0&&e.equity.factId!==e.cash?.factId&&e.debtEquity===debt/e.equity.value?e.debtEquity:null;
 return {debt,net,ratio,source,note:'Current loans and notes payable (including commercial paper) plus noncurrent long-term debt, at reported carrying amounts. Other obligations are excluded.'+(net!==null?' Net cash uses cash and equivalents only.':'')+(ratio!==null?' D/E uses parent stockholders’ equity.':'')};
}
function fiScopedCost(){
 const d=fiData,t=d?.ttm,e=d?.reportedRevenueLessCostEvidence,p=t?.provenance?.revenue,latest=d?.statementFreshness?.latestPeriodicFiling,annual=d?.statementFreshness?.latestAnnualFiling;
 if(fiDataKey!==fiCurrent()||d?.identityVerified!==true||d.partial!==false||d.ticker!==earnStock?.ticker||t?.grossProfit!=null||t?.grossMargin!=null||e?.method!=='source_verified_reported_revenue_less_cost'||e.status!=='supplemental_not_merged'||e.currency!=='USD'||p?.method!=='source_verified_cumulative_ttm'||!Array.isArray(e.operands)||e.operands.length!==3||!Array.isArray(p.facts)||p.facts.length!==3||e.end!==t.end||e.start!==t.start||e.end!==latest?.end||e.revenue!==t.revenue||e.end>v909NYDay()||!fiDateKey(e.start)||!fiDateKey(e.end))return null;
 const amount=x=>Number.isSafeInteger(x),source=u=>fiSecLink(u),cik=source(latest.url)?Number(new URL(latest.url).pathname.match(/^\/Archives\/edgar\/data\/(\d+)\//)?.[1]):NaN;
 if(!Number.isSafeInteger(cik)||annual?.form!=='10-K'||latest?.form!=='10-Q'||!fiSourceInAccession(annual.url,cik,annual.accession)||!fiSourceInAccession(latest.url,cik,latest.accession))return null;
 const dec=x=>x==='INF'||/^-?\d{1,2}$/.test(x||'')&&Number(x)>=-12&&Number(x)<=8;
 const bound=x=>x==='INF'?0:0.5*10**(-Number(x));
 const tags=['CostOfRevenue','CostOfGoodsAndServicesSold'],revs=['Revenues','SalesRevenueNet','RevenueFromContractWithCustomerExcludingAssessedTax'];
 if(!e.operands.every((q,i)=>{
  const r=p.facts[i],target=i===0?annual:latest;
  return q&&r&&q.unit==='USD'&&r.unit==='USD'&&tags.includes(q.tag)&&revs.includes(q.revenueTag)&&q.tag===e.operands[0].tag&&q.revenueTag===r.tag&&q.revenueTag===e.operands[0].revenueTag&&q.start===r.start&&q.end===r.end&&q.accession===r.accession&&q.accession===target.accession&&q.source===r.precisionSource?.url&&q.sourceSHA256===r.precisionSource?.sha256&&/^[a-f0-9]{64}$/.test(q.sourceSHA256||'')&&fiSourceInAccession(q.source,cik,q.accession)&&q.source.endsWith('_htm.xml')&&amount(q.value)&&q.value>=0&&amount(q.revenue)&&q.revenue>0&&q.revenue===r.value&&dec(q.decimals)&&dec(r.decimals);
 }))return null;
 const [fy,now,prior]=e.operands,span=(a,b)=>fiDateKey(a)&&fiDateKey(b)?(Date.parse(b)-Date.parse(a))/86400000+1:NaN;
 if(fy.end!==annual.end||now.end!==latest.end||fy.start!==prior.start||span(fy.end,now.start)!==2||span(prior.end,e.start)!==2||span(fy.start,fy.end)<350||span(fy.start,fy.end)>380||span(e.start,e.end)<350||span(e.start,e.end)>380||!amount(e.revenue)||!amount(e.cost)||e.cost<0||!amount(e.value)||fy.revenue+now.revenue-prior.revenue!==e.revenue||fy.value+now.value-prior.value!==e.cost||e.revenue-e.cost!==e.value||!fiNum(e.margin)||Math.abs(e.margin-(e.value/e.revenue*100))>1e-9)return null;
 const cb=e.operands.reduce((n,r)=>n+bound(r.decimals),0),rb=p.facts.reduce((n,r)=>n+bound(r.decimals),0);
 if(!fiNum(e.costRoundingBound)||!fiNum(e.revenueRoundingBound)||Math.abs(e.costRoundingBound-cb)>Math.max(1e-9,cb*1e-12)||Math.abs(e.revenueRoundingBound-rb)>Math.max(1e-9,rb*1e-12))return null;
 return {value:e.value,margin:e.margin,source:e.operands.map(q=>({url:q.source})),label:fy.tag==='CostOfGoodsAndServicesSold'?'Revenue less reported cost of sales only':'Revenue less reported cost of revenue only'};
}
function fiCurrentHealthProof(h,e){
 const d=fiData,m=d?.statementFreshness,p=m?.latestPeriodicFiling,q=m?.sections?.health,security=d?.issuerSecurity;
 if(!h||!e||fiDataKey!==fiCurrent()||d?.identityVerified!==true||d.partial!==false||d.ticker!==earnStock?.ticker||e.ticker!==d.ticker||e.status!=='supplemental_not_merged'||e.currency!=='USD'||typeof e.sourceSHA256!=='string'||!/^[a-f0-9]{64}$/.test(e.sourceSHA256))return false;
 const {end,filed,accession,issuerCik,source}=e;
 const link=u=>typeof u==='string'&&fiSourceInAccession(u,issuerCik,accession);
 return fiDateKey(end)&&fiDateKey(filed)&&end<=filed&&filed<=v909NYDay()&&h.end===end&&h.filed===filed&&p?.form==='10-Q'&&p.end===end&&p.filed===filed&&p.accession===accession&&q?.status==='period_matches'&&q.periodEnd===end&&q.latestFilingPeriodEnd===end&&link(p.url)&&link(source)&&source.endsWith('_htm.xml')&&security?.selectedTicker===e.ticker&&security.sourceUrl===source&&security.reportDate===end&&security.filed===filed;
}
function fiLongTermCarrying(h,e){
 if(!fiCurrentHealthProof(h,e)||h.debt!==null||h.reportedLongTermDebt!==null||h.debtComponents!==undefined||h.reportedBorrowingComponents||e.method!=='reported_longterm_debt_carrying_schedule'||e.notTotalDebt!==true||typeof e.includesReportedCurrentMaturities!=='boolean')return null;
 const direct=fiData?.latestHealthEvidence,ct=direct?.fields?.cash?.contextRef,next=e.includesReportedCurrentMaturities,d=e.disclosure,r=e.noteRows;
 if(!direct||direct.status!=='supplemental_not_merged'||direct.method!=='exact_latest_filing_balance_sheet'||direct.form!=='10-Q'||!['ticker','issuerCik','end','filed','accession','source','sourceSHA256'].every(k=>direct[k]===e[k])||
   direct.fields?.cash?.tag!=='CashAndCashEquivalentsAtCarryingValue'||direct.fields.cash.unit!=='USD'||!Number.isSafeInteger(h.cash)||h.cash<0||direct.fields.cash.value!==h.cash)return null;
 const id=v=>typeof v==='string'&&/^[A-Za-z_][A-Za-z0-9_.-]{0,200}$/.test(v);
 const amount=v=>Number.isSafeInteger(v)&&v>=0;
 if(d?.tag!=='ScheduleOfDebtInstrumentsTextBlock'||!id(d.contextRef)||!id(d.factId)||d.contextRef===ct||!id(ct)||!Array.isArray(e.facts)||e.facts.length<3||e.facts.length>4||!amount(e.longTermCarrying))return null;
 const allowed=['LongTermDebt','DebtInstrumentCarryingAmount','LongTermDebtCurrent','LongTermDebtNoncurrent','DebtInstrumentUnamortizedDiscountPremiumAndDebtIssuanceCostsNet'];
 if(!e.facts.every(x=>allowed.includes(x?.tag)&&x.unit==='USD'&&amount(x.value)&&x.contextRef===ct&&id(x.factId)&&typeof x.decimals==='string'&&/^(?:INF|-?[0-9]{1,2})$/.test(x.decimals))||new Set(e.facts.map(x=>x.decimals)).size!==1||new Set([d.factId,direct.fields.cash.factId,...e.facts.map(x=>x.factId)]).size!==e.facts.length+2)return null;
 const k=Object.fromEntries(e.facts.map(x=>[x.tag,x.value]));
 if(Object.keys(k).length!==e.facts.length||amount(k.LongTermDebt)===amount(k.DebtInstrumentCarryingAmount)||!amount(k.LongTermDebtNoncurrent)||next!==amount(k.LongTermDebtCurrent))return null;
 const f=k.LongTermDebt??k.DebtInstrumentCarryingAmount,n=k.LongTermDebtNoncurrent,c=k.LongTermDebtCurrent??0,tagDiscount=k.DebtInstrumentUnamortizedDiscountPremiumAndDebtIssuanceCostsNet;
 if(next?e.basis!=='Reported long-term debt carrying balance, current maturities plus noncurrent portion':e.basis!=='Reported noncurrent long-term debt carrying balance only; current maturities not independently established')return null;
 if(!r||!Number.isSafeInteger(r.discount?.value)||r.discount.value>0||f+r.discount.value!==c+n||c+n!==e.longTermCarrying||r.face?.value!==f||r.noncurrent?.value!==n||Object.keys(r).length!==(next?4:3)||
  !/^Total(?: face value of)? long-term debt$/i.test(r.face?.label||'')||next&&!/^Total face value of long-term debt$/i.test(r.face?.label||'')||
  !/^(?:Unamortized discount and issuance costs, net|Less unamortized discount and debt issuance costs)$/i.test(r.discount?.label||'')||
  !/^Long-term debt(?:, non-current|, less unamortized discount and debt issuance costs)?$/i.test(r.noncurrent?.label||'')||
  next&&(!/^Less:\s*(?:Long-term debt, current|current portion of long-term debt)$/i.test(r.current?.label||'')||r.current.value!==-c)||!next&&r.current!==undefined)return null;
 if(tagDiscount!==undefined?r.discount.value!==-tagDiscount||e.discountSource!=='consolidated note row plus exact parent tag':!next||e.discountSource!=='consolidated note row, independently reconciled to tagged parent face and current/noncurrent carrying maturities')return null;
 return {amount:e.longTermCarrying,label:next?'Reported long-term debt (carrying amount)':'Reported noncurrent long-term debt',note:next?'Carrying amount includes reported current maturities and the noncurrent portion. Not total debt; net cash and debt/equity are not inferred.':'Noncurrent carrying amount only. Current maturities were not independently established. Not total debt; net cash and debt/equity are not inferred.',source:e.source};
}
function fiCashReconciliation(h,e){
 if(!fiCurrentHealthProof(h,e)||h.cash!==null||e.method!=='parent_cash_less_restricted_corroborated_by_reported_carrying_cash_components'||e.basis!=='Calculated from reported parent cash including restricted cash, less separately reported restricted cash; exact independently matching reported operating-group carrying cash sum; as reported, not unrounded or bank reserve cash.')return null;
 const {source,aggregate,restricted,components,cash}=e;
 const amount=v=>Number.isSafeInteger(v)&&v>=0;
 const id=v=>typeof v==='string'&&/^[A-Za-z_][A-Za-z0-9_.-]{0,200}$/.test(v);
 const fact=(f,tag)=>f?.tag===tag&&f.unit==='USD'&&amount(f.value)&&id(f.contextRef)&&id(f.factId)&&typeof f.decimals==='string'&&/^(?:INF|-?[0-9]{1,2})$/.test(f.decimals);
 if(!fact(aggregate,'CashCashEquivalentsRestrictedCashAndRestrictedCashEquivalents')||!fact(restricted,'RestrictedCashAndCashEquivalents')||aggregate.contextRef!==restricted.contextRef||aggregate.decimals!==restricted.decimals||!amount(cash)||aggregate.value-restricted.value!==cash||!Array.isArray(components)||components.length<2||components.length>12)return null;
 const axis=components[0]?.axis?.namespace;
 if(typeof axis!=='string'||!/^https?:\/\/fasb\.org\/srt\/[0-9]{4}$/.test(axis)||!components.every(c=>fact(c,'CashAndCashEquivalentsAtCarryingValue')&&c.decimals===aggregate.decimals&&c.axis?.namespace===axis&&c.axis.name==='ProductOrServiceAxis'&&typeof c.member?.namespace==='string'&&c.member.namespace.length>0&&c.member.namespace.length<=256&&c.member.namespace!==axis&&id(c.member.name)&&c.member.name.endsWith('Member')))return null;
 if(new Set(components.map(c=>JSON.stringify([c.member.namespace,c.member.name]))).size!==components.length||new Set([aggregate.contextRef,...components.map(c=>c.contextRef)]).size!==components.length+1||new Set([aggregate.factId,restricted.factId,...components.map(c=>c.factId)]).size!==components.length+2||components.reduce((sum,c)=>sum+c.value,0)!==cash)return null;
 return {cash,source};
}
function fiSupplementFacts(e,tags,witnesses,blocks){
 const id=v=>typeof v==='string'&&/^[A-Za-z_][A-Za-z0-9_.-]{0,200}$/.test(v);
 const amount=v=>Number.isSafeInteger(v)&&v>=0;
 const f=e?.facts,t=witnesses,ctx=f?.[0]?.contextRef;
 if(!Array.isArray(f)||f.length!==tags.length||!id(ctx)||!f.every(v=>tags.includes(v?.tag)&&v.unit==='USD'&&amount(v.value)&&v.contextRef===ctx&&id(v.factId)&&typeof v.decimals==='string'&&/^(?:INF|-?[0-9]{1,2})$/.test(v.decimals))||
  new Set(f.map(v=>v.tag)).size!==tags.length||new Set(f.map(v=>v.decimals)).size!==1||!Array.isArray(t)||t.length!==blocks.length||
  !blocks.every(k=>t.some(v=>v?.tag===k&&id(v.factId)&&id(v.contextRef)&&v.contextRef!==ctx)))return null;
 const ids=new Set([...f,...t].map(v=>v.factId));
 return ids.size===f.length+t.length?{values:Object.fromEntries(f.map(v=>[v.tag,v.value])),ctx,ids,decimals:f[0].decimals}:null;
}
function fiSectorBalance(e){
 const d=fiData,h=d?.health,m=d?.statementFreshness,l=m?.latestPeriodicFiling,o=m?.sections?.health,security=d?.issuerSecurity;
 if(!e||fiDataKey!==fiCurrent()||d?.identityVerified!==true||d.partial!==false||d.ticker!==earnStock?.ticker||e.ticker!==d.ticker||e.status!=='supplemental_not_merged'||e.currency!=='USD'||typeof e.sourceSHA256!=='string'||!/^[a-f0-9]{64}$/.test(e.sourceSHA256))return null;
 const {end,filed,accession,issuerCik,source,noteRows:r}=e, link=u=>typeof u==='string'&&fiSourceInAccession(u,issuerCik,accession);
 if(!fiDateKey(end)||!fiDateKey(filed)||end>filed||filed>v909NYDay()||l?.form!=='10-Q'||l.end!==end||l.filed!==filed||l.accession!==accession||
  o?.status!=='older_than_latest_periodic_filing'||o.periodEnd!==h?.end||!fiDateKey(o.periodEnd)||o.periodEnd>=end||o.latestFilingPeriodEnd!==end||!link(l.url)||!link(source)||!source.endsWith('_htm.xml')||
  security?.selectedTicker!==e.ticker||security.sourceUrl!==source||security.reportDate!==end||security.filed!==filed)return null;
 const direct=d.latestHealthEvidence;
 const same=direct&&['ticker','issuerCik','end','filed','accession','source','sourceSHA256'].every(k=>direct[k]===e[k]);
 if(direct?.end===end&&!same)return null;
 const row=x=>Array.isArray(x)&&x.length===2&&typeof x[0]==='string'&&x[0].length>0&&x[0].length<=140&&Number.isSafeInteger(x[1])&&x[1]>=0;
 const ab='CashCashEquivalentsRestrictedCashAndRestrictedCashEquivalents';
 if(e.method==='reported_bank_balance_components'){
  if(e.basis!=='Reported bank balance components; includes segregated/restricted balances. Reported short- and long-term borrowing balances exclude customer deposits, repo and other liabilities; not generic corporate cash, total debt or leverage.')return null;
  const f=fiSupplementFacts(e,['CashAndDueFromBanks',ab,'CommercialPaper','LongTermDebt','OtherShortTermBorrowings','ShortTermBorrowings'],e.textblockWitnesses,['ScheduleOfShortTermDebtTextBlock','ScheduleOfDebtInstrumentsTextBlock']);
  if(!f)return null;
  const v=f.values,a=r?.shortTerm,b=r?.longTerm;
  if(e.cashAndDueFromBanks!==v.CashAndDueFromBanks||e.cashIncludingRestricted!==v[ab]||v.CashAndDueFromBanks>v[ab]||e.shortTermBorrowings!==v.ShortTermBorrowings||e.longTermDebt!==v.LongTermDebt||
   !Array.isArray(a)||a.length!==5||!a.every(row)||a[0][1]+a[1][1]!==v.CommercialPaper||a[2][0]!=='Total commercial paper'||a[2][1]!==v.CommercialPaper||
   !/^Other borrowings(?:\([0-9]+\))?$/i.test(a[3][0])||a[3][1]!==v.OtherShortTermBorrowings||a[2][1]+a[3][1]!==v.ShortTermBorrowings||a[4][0]!=='Total'||a[4][1]!==v.ShortTermBorrowings||
   !Array.isArray(b)||b.length<3||b.length>16||!b.every(row)||b.at(-1)[0]!=='Total'||b.at(-1)[1]!==v.LongTermDebt||b.slice(0,-1).reduce((sum,x)=>sum+x[1],0)!==v.LongTermDebt)return null;
  const rows=[['Cash and due from banks',e.cashAndDueFromBanks],['Cash incl. restricted balances',e.cashIncludingRestricted],['Reported short-term borrowings',e.shortTermBorrowings],['Reported long-term debt',e.longTermDebt]];
  let labelsSource=null;
  const u=e.depositsLabelEvidence;
  if(u&&u.method==='same_parent_reported_extension_label_and_cash_balance_reconciliation'&&u.officialLabel==='Deposits with banks, net of allowance'&&u.tag==='DepositsWithBanksAndOtherFinancialInstitutionsNetOfAllowance'&&u.unit==='USD'&&u.contextRef===f.ctx&&u.decimals===f.decimals&&
    typeof u.factId==='string'&&/^[A-Za-z_][A-Za-z0-9_.-]{0,200}$/.test(u.factId)&&!f.ids.has(u.factId)&&typeof u.namespace==='string'&&/^https?:\/\/[A-Za-z0-9.-]+\/[0-9]{8}$/.test(u.namespace)&&typeof u.labelsSha256==='string'&&/^[a-f0-9]{64}$/.test(u.labelsSha256)&&
    link(u.labelsUrl)&&u.labelsUrl===source.slice(0,-8)+'_lab.xml'&&u.value===e.depositsWithBanksNet&&u.value===e.cashIncludingRestricted-e.cashAndDueFromBanks){rows.splice(2,0,['Deposits with banks, net of allowance',u.value]);labelsSource=u.labelsUrl;}
  return {end,filed,source,labelsSource,heading:'Latest reported bank balance components',note:'Cash includes restricted balances where indicated. Borrowings exclude customer deposits, repos and other liabilities. Not total debt, leverage, or historical core.',rows};
 }
 if(e.method!=='reported_utility_borrowing_components'||e.basis!=='Reported short-term borrowings plus current/noncurrent long-term debt carrying balances; not comprehensive debt, excludes other obligations. Latest cash/current ratio separate from stale core.')return null;
 const f=fiSupplementFacts(e,['AssetsCurrent','LiabilitiesCurrent','CashAndCashEquivalentsAtCarryingValue','LongTermDebtCurrent','LongTermDebtNoncurrent','ShortTermBorrowings','StockholdersEquity'],e.textblockWitnesses,['ScheduleOfMaturitiesOfLongTermDebtTableTextBlock','ScheduleOfCarryingValuesAndEstimatedFairValuesOfDebtInstrumentsTableTextBlock']);
 if(!f)return null;
 const v=f.values,c=v.LongTermDebtCurrent,n=v.LongTermDebtNoncurrent,s=v.ShortTermBorrowings;
 if(e.cash!==v.CashAndCashEquivalentsAtCarryingValue||!(v.LiabilitiesCurrent>0)||e.currentRatio!==v.AssetsCurrent/v.LiabilitiesCurrent||e.shortTermBorrowings!==s||e.longTermDebtCurrent!==c||e.longTermDebtNoncurrent!==n||e.longTermDebtBook!==c+n||e.reportedBorrowingComponents!==s+c+n||
  !row(r?.parentBookValue)||r.parentBookValue[1]!==c+n||!row(r?.currentMaturities)||r.currentMaturities[1]!==c||!/^Current maturities of long-term debt$/i.test(r.currentMaturities[0]))return null;
 if(same&&direct.fields?.cash?.value!==undefined&&direct.fields.cash.value!==e.cash||same&&direct.fields?.currentRatio?.value!==undefined&&direct.fields.currentRatio.value!==e.currentRatio)return null;
 const rows=[['Reported short-term borrowings',s],['Long-term carrying balance',c+n],['Reported borrowing components',s+c+n]];
 if(!same||direct.fields?.cash?.value===undefined)rows.push(['Cash and cash equivalents',e.cash]);
 if(!same||direct.fields?.currentRatio?.value===undefined)rows.push(['Current ratio',e.currentRatio,'ratio']);
 return {end,filed,source,heading:'Latest reported utility borrowings',note:'Long-term carrying balance includes '+fiFmt(c)+' current maturities and '+fiFmt(n)+' noncurrent. Borrowing components are not total debt or leverage.',rows};
}
function fiCashNote(h,e){
 if(!fiCurrentHealthProof(h,e)||h.cash!==null||e.method!=='cash_restricted_reconciliation_note'||e.basis!=='As-reported cash and cash equivalents in cash reconciliation note, independently equal to consolidated cash including restricted less current/noncurrent restricted cash. Not bank balances, securities or net cash.')return null;
 const a=fiData?.latestHealthEvidence;
 if(!a||a.method!=='exact_latest_filing_balance_sheet'||!['ticker','issuerCik','end','filed','accession','source','sourceSHA256'].every(k=>a[k]===e[k]))return null;
 const ab='CashCashEquivalentsRestrictedCashAndRestrictedCashEquivalents',f=fiSupplementFacts(e,[ab,'RestrictedCashCurrent','RestrictedCashNoncurrent'],[e.disclosure],['ScheduleOfCashAndCashEquivalentsTableTextBlock']);
 if(!f)return null;
 const v=f.values,r=e.noteRows,c=e.cash;
 if(!Number.isSafeInteger(c)||c<0||v[ab]-v.RestrictedCashCurrent-v.RestrictedCashNoncurrent!==c||r?.cash?.label!=='Cash and cash equivalents'||r.cash.value!==c||r.total?.label!=='Total cash, cash equivalents and restricted cash'||r.total.value!==v[ab]||
  !/^Restricted cash included in .{1,100}other current assets.?$/i.test(r.current?.label||'')||r.current.value!==v.RestrictedCashCurrent||
  !/^Restricted cash included in .{1,100}other assets.?$/i.test(r.noncurrent?.label||'')||/current/i.test(r.noncurrent.label)||r.noncurrent.value!==v.RestrictedCashNoncurrent)return null;
 return {cash:c,source:e.source,note:'Cash and equivalents reported in the cash reconciliation note, excluding current and noncurrent restricted cash. Not net cash.'};
}
function fiBalanceScope(e){
 const d=fiData,h=d?.health,a=d?.latestHealthEvidence;
 if(!fiCurrentHealthProof(h,e)||e.method!=='same_filing_label_and_balance_calculation_scope'||typeof e.embeddedCalculation!=='boolean'||a?.method!=='exact_latest_filing_balance_sheet'||a.status!=='supplemental_not_merged'||a.form!=='10-Q'||!['ticker','issuerCik','end','filed','accession','source','sourceSHA256'].every(k=>a[k]===e[k]))return null;
 const stem=e.source.slice(0,-8),lab=e.labelsUrl,calc=e.calculationUrl,emb=e.embeddedCalculation;
 const sha=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
 const link=u=>typeof u==='string'&&fiSourceInAccession(u,e.issuerCik,e.accession);
 if(lab!==stem+(emb?'.xsd':'_lab.xml')||calc!==stem+(emb?'.xsd':'_cal.xml')||!link(lab)||!link(calc)||!sha(e.labelsSHA256)||!sha(e.calculationSHA256)||emb&&e.labelsSHA256!==e.calculationSHA256||typeof e.calculationRole!=='string'||e.calculationRole.length>256||!/^https?:\/\/[A-Za-z0-9.-]+\/(?:[A-Za-z0-9_.-]+\/)*(?:Role_Statement)?(?:Consolidated|CondensedConsolidated)(?:BalanceSheets?|Statements?ofFinancialPosition)$/i.test(e.calculationRole))return null;
 const id=v=>typeof v==='string'&&/^[A-Za-z_][A-Za-z0-9_.-]{0,200}$/.test(v), amount=v=>Number.isSafeInteger(v)&&v>=0;
 const facts=[],witnesses=[],actual=e.calculationWitnesses,domain=v=>v.match(/^https?:\/\/([A-Za-z0-9.-]+)\//i)?.[1]?.toLowerCase();
 if(!Array.isArray(actual)||actual.length<1||actual.length>5)return null;
 const fact=(v,tag,kind='standard',record=true)=>{
  if(!v||v.tag!==tag||v.unit!=='USD'||!amount(v.value)||!id(v.contextRef)||!id(v.factId)||typeof v.decimals!=='string'||!/^(?:INF|-?[0-9]{1,2})$/.test(v.decimals))return false;
  if(kind==='standard'&&(typeof v.namespace!=='string'||!/^https?:\/\/fasb\.org\/us-gaap\/[0-9]{4}$/.test(v.namespace)))return false;
  if(kind==='extension'&&(typeof v.namespace!=='string'||!/^https?:\/\/[A-Za-z0-9.-]+\/[0-9]{8}$/.test(v.namespace)||domain(v.namespace)!==domain(e.calculationRole)))return false;
  if(record)facts.push(v);return true;
 };
 const sameBound=(v,w,tag)=>fact(v,tag,'standard',false)&&['value','tag','unit','contextRef','factId','decimals'].every(k=>v[k]===w?.[k]);
 const fields=e.fields;
 if(!fields||typeof fields!=='object'||Array.isArray(fields)||!Object.keys(fields).length||Object.keys(fields).some(k=>!['cash','borrowings','reitBorrowings'].includes(k)))return null;
 const cash=fields.cash,bor=fields.borrowings,reit=fields.reitBorrowings,rows=[],notes=[];
 const debtUnavailable=h.debt===null&&h.reportedLongTermDebt===null&&!h.reportedBorrowingComponents&&h.debtComponents===undefined&&!d.recognizedBorrowingEvidence&&!d.longTermCarryingEvidence;
 if(reit!==undefined&&(cash!==undefined||bor!==undefined))return null;
 const arc=(parent,child)=>witnesses.push({parent,child,weight:1});
 const assets=a.fields?.currentAssets,liab=a.fields?.currentLiabilities,ratio=a.fields?.currentRatio;
 if(reit===undefined&&(!fact(assets,'AssetsCurrent','direct')||!fact(liab,'LiabilitiesCurrent','direct')||liab.value<=0||ratio?.unit!=='ratio'||ratio.method!=='reported_current_assets_divided_by_current_liabilities'||ratio.value!==assets.value/liab.value||h.currentRatio!==ratio.value))return null;
 if(cash!==undefined){
  if(!cash||h.cash!==null||d.cashReconciliationEvidence||d.cashNoteEvidence||cash.basis!=='As-reported balance sheet label; not standardized cash-equivalent expansion; no securities or bank funding inferred')return null;
  const comp=cash.method==='as_reported_cash_equivalents_composite';
  if(!comp&&cash.method!=='as_reported_cash_only')return null;
  if(typeof cash.label!=='string'||cash.label.toLowerCase()!==(comp?'cash and cash equivalents':'cash')||!fact(cash.fact,comp?'CashCashEquivalentsAndShortTermInvestments':'Cash')||!fact(cash.aggregate,comp?'CashCashEquivalentsRestrictedCashAndRestrictedCashEquivalents':'CashCashEquivalentsRestrictedCashAndRestrictedCashEquivalentsIncludingDisposalGroupAndDiscontinuedOperations')||cash.fact.decimals!==cash.aggregate.decimals||cash.value!==cash.fact.value||cash.value!==cash.aggregate.value||cash.value>assets.value||!sameBound(cash.assetsCurrent,assets,'AssetsCurrent'))return null;
  arc('AssetsCurrent',cash.fact.tag);rows.push([cash.label+' (as reported)',cash.value]);
  notes.push('As-reported cash label only; no generic cash-equivalent expansion or net cash inferred.');
 }
 if(bor!==undefined){
  if(!bor||!debtUnavailable||bor.basis!=='Sum of explicitly reported current and noncurrent borrowing lines; not comprehensive debt; excludes other obligations')return null;
  const lease=bor.method==='reported_borrowing_and_lease_obligation_lines';
  if(!lease&&bor.method!=='reported_short_and_long_term_borrowing_lines')return null;
  if(typeof bor.currentLabel!=='string'||typeof bor.noncurrentLabel!=='string'||bor.currentLabel.toLowerCase()!==(lease?'current portion of long-term debt and other borrowings':'short-term borrowings and current portion of long-term debt')||bor.noncurrentLabel.toLowerCase()!==(lease?'long-term debt and other borrowings':'long-term debt'))return null;
  if(!fact(bor.current,lease?'LongTermDebtAndCapitalLeaseObligationsCurrent':'ShortTermBorrowingsAndLongTermDebtCurrent',lease?'standard':'extension')||!fact(bor.noncurrent,lease?'LongTermDebtAndCapitalLeaseObligations':'LongTermDebtNoncurrent')||bor.current.decimals!==bor.noncurrent.decimals||bor.current.value>liab.value||!amount(bor.value)||bor.value!==bor.current.value+bor.noncurrent.value)return null;
  const nonParent=actual.find(x=>x?.child===bor.noncurrent.tag)?.parent;
  if(!['LiabilitiesNoncurrent','Liabilities'].includes(nonParent)||!sameBound(bor.liabilitiesCurrent,liab,'LiabilitiesCurrent')||!fact(bor.noncurrentParentFact,nonParent)||bor.noncurrentParentFact.decimals!==bor.noncurrent.decimals||bor.noncurrent.value>bor.noncurrentParentFact.value-(nonParent==='Liabilities'?liab.value:0))return null;
  arc('LiabilitiesCurrent',bor.current.tag);arc(nonParent,bor.noncurrent.tag);if(nonParent==='Liabilities')arc('Liabilities','LiabilitiesCurrent');
  rows.push([bor.currentLabel,bor.current.value],[bor.noncurrentLabel,bor.noncurrent.value],['Borrowing subtotal (calculated)',bor.value]);
  notes.push('Borrowing subtotal is the sum of these reported balance-sheet lines only, excludes other obligations, and is not total debt, net cash or leverage.');
 }
 if(reit!==undefined){
  if(!reit||!debtUnavailable||h.currentRatio!==null||(typeof d.profile?.industry!=='string'||d.profile.industry.toLowerCase()!=='real estate investment trusts')||reit.method!=='reported_reit_borrowing_sibling_lines'||reit.basis!=='Four disjoint reported REIT liability lines (revolving facilities and commercial paper already combined, term loans, mortgages, notes payable net); not comprehensive debt; excludes other obligations')return null;
  if(!fact(a.fields?.cash,'CashAndCashEquivalentsAtCarryingValue','direct')||h.cash!==a.fields.cash.value||!Array.isArray(reit.components)||reit.components.length!==4||!amount(reit.value))return null;
  const schemas=[['RevolvingCreditFacilityAndCommercialPaper','revolving credit facilities and commercial paper','extension'],['LoansPayable','term loans, net','standard'],['SecuredDebt','mortgages payable, net','standard'],['NotesPayable','notes payable, net','standard']];
  for(const [tag,label,kind] of schemas){
   const components=reit.components.filter(x=>x?.fact?.tag===tag);if(components.length!==1)return null;
   const v=components[0];if(typeof v.label!=='string'||v.label.toLowerCase()!==label||!fact(v.fact,tag,kind))return null;
   arc('Liabilities',tag);rows.push([v.label,v.fact.value]);
  }
  if(!fact(reit.liabilities,'Liabilities')||reit.liabilities.decimals!==reit.components[0].fact.decimals||reit.value>reit.liabilities.value||reit.components.some(x=>x.fact.decimals!==reit.components[0].fact.decimals)||reit.components.reduce((s,x)=>s+x.fact.value,0)!==reit.value)return null;
  rows.push(['Borrowing subtotal (calculated)',reit.value]);
  notes.push('Four separately reported REIT liability lines only. Revolving facilities and commercial paper are already combined; no double count. This is not total debt, net cash or leverage.');
 }
 if(!rows.length||!facts.every(v=>v.contextRef===facts[0].contextRef)||new Set(facts.map(v=>v.factId)).size!==facts.length||actual.length!==witnesses.length||!witnesses.every(x=>actual.filter(y=>y?.parent===x.parent&&y.child===x.child&&y.weight===1).length===1))return null;
 return {heading:reit===undefined?'Separately verified balance-sheet scope':'Reported REIT borrowing lines',end:e.end,filed:e.filed,source:e.source,labelsSource:lab,calculationSource:calc,scope:'not merged with generic health or TTM.',rows,note:notes.join(' ')};
}
function fiSectorHealth(){
 const host=$('fiSectorHealth'),d=fiData,e=d?.sectorBalanceEvidence,b=d?.balanceScopeEvidence;if(!host)return;
 const keys=[fiCurrent(),e,d?.identityVerified,d?.partial,d?.health?.end,d?.statementFreshness,d?.issuerSecurity,d?.latestHealthEvidence];
 if(b)keys.push(b,d.health,d.profile,d.cashReconciliationEvidence,d.cashNoteEvidence,d.recognizedBorrowingEvidence,d.longTermCarryingEvidence);
 if(fiSameRender(host,keys))return;
 host.replaceChildren();host.hidden=true;
 const proof=fiSectorBalance(e)||fiBalanceScope(b);if(!proof)return;
 host.hidden=false;
 const rows=fiNode('dl');fiStatList(rows,proof.rows.map(([label,value,kind])=>[label,fiFmt(value,kind)]));
 host.append(fiNode('strong',proof.heading+' · '+proof.end),fiNode('small','10-Q filed '+proof.filed+' · USD · '+(proof.scope||'not merged with historical health or TTM.')),rows,fiNode('small',proof.note),arLink(proof.source,'Official SEC filing'));
 if(proof.labelsSource)host.append(arLink(proof.labelsSource,proof.labelsSource===proof.calculationSource?'Official SEC label/calculation schema':'Official SEC label linkbase'));
 if(proof.calculationSource&&proof.calculationSource!==proof.labelsSource)host.append(arLink(proof.calculationSource,'Official SEC calculation linkbase'));
}
function fiProfit(){
 const t=fiData?.ttm||{},h=fiData?.health||{},host=$('fiMargins');
 if(fiSameRender(host,[fiCurrent(),fiData?.ttm,fiData?.health,fiData?.statementFreshness,fiData?.identityVerified,fiData?.recognizedBorrowingEvidence,fiData?.reportedRevenueLessCostEvidence,fiData?.cashReconciliationEvidence,fiData?.cashNoteEvidence,fiData?.issuerSecurity,fiData?.longTermCarryingEvidence,fiData?.latestHealthEvidence]))return;host.replaceChildren();
 const recognized=fiRecognizedBorrowing(h,fiData?.recognizedBorrowingEvidence),borrowing=fiReportedBorrowing(h),requiresBasis=h.debtComponents!==undefined,lease=requiresBasis?fiLeaseDebt(h):null;
 const scopedDebt=fiLongTermCarrying(h,fiData?.longTermCarryingEvidence);
 const priorCash=fiCashReconciliation(h,fiData?.cashReconciliationEvidence),noteCash=fiCashNote(h,fiData?.cashNoteEvidence);
 const reconciledCash=priorCash&&noteCash&&priorCash.cash!==noteCash.cash?null:priorCash||noteCash;
 const debt=recognized?.debt??(requiresBasis&&!lease?null:h.debt),net=recognized?.net??(borrowing||requiresBasis&&!lease?.cash?null:h.netCash),ratio=recognized?.ratio??(borrowing||requiresBasis&&!lease?.equity?null:h.debtEquity);
 txt('fiMarginPeriod',t.end?'Trailing 12 months · '+t.end+fiPeriodNote('ttm'):'TTM · N/A');txt('fiHealthPeriod',h.end?'As of '+h.end+fiPeriodNote('health'):'Balance sheet · N/A');txt('fiDebtBasis',recognized?.note??lease?.note??(fiNum(debt)&&h.debtBasis?h.debtBasis:''));
 for(const [k,label] of [['grossMargin','Gross margin'],['operatingMargin','Operating margin'],['netMargin','Net margin'],['fcfMargin','FCF margin']]){
  const row=fiNode('div',null,'fi-margin'),head=fiNode('div',null,'fi-margin-head'),track=fiNode('div',null,'fi-track');head.append(fiNode('span',label),fiNode('strong',fiFmt(t[k],'pct')));row.append(head,track);
  if(fiNum(t[k])){const bar=fiNode('i');bar.className=t[k]<0?'negative':'';bar.style.width=Math.min(100,Math.abs(t[k]))+'%';if(t[k]<0)bar.style.right='0';else bar.style.left='0';track.append(bar);} host.append(row);
 }
 const scoped=fiScopedCost();
 if(scoped){
  const card=fiNode('div',null,'fi-latest-statement'),sources=fiNode('div',null,'fi-source-links');
  card.append(fiNode('strong',scoped.label),fiNode('small','TTM · '+t.end+' · '+fiFmt(scoped.value)+' ('+fiFmt(scoped.margin,'pct')+' of reported revenue)'),fiNode('small','Calculated from rounded reported amounts. Separate costs, including amortization or fulfillment where applicable, may be excluded. Not reported gross profit or gross margin.'),sources);
  fiEvidence(sources,scoped.source);host.append(card);
 }
 fiStatList($('fiHealth'),[['Cash & equivalents',fiFmt(h.cash)],[recognized?'Reported debt (carrying amount)':lease?'Debt incl. capital leases':typeof h.debtBasis==='string'&&/financ(e|ing) leases/i.test(h.debtBasis)?'Debt incl. finance leases':'Total debt',fiFmt(debt)],['Net cash / (debt)',fiFmt(net)],['Current ratio',fiFmt(h.currentRatio,'ratio')],['Debt / equity',fiFmt(ratio,'ratio')],...(borrowing?[['Reported borrowing components',fiFmt(borrowing.value)]]:!fiNum(h.debt)&&fiNum(h.reportedLongTermDebt)?[['Reported long-term debt (as tagged)',fiFmt(h.reportedLongTermDebt)]]:[]),...(scopedDebt?[[scopedDebt.label,fiFmt(scopedDebt.amount)]]:[]),...(reconciledCash?[[reconciledCash.note?'Cash excl. restricted (reported note)':'Cash excl. restricted (reconciled)',fiFmt(reconciledCash.cash)]]:[])]);
 if(reconciledCash)$('fiHealth').lastChild.title=reconciledCash.note||'Calculated from reported cash less restricted cash and independently matched to the sum of reported operating groups. Not a net cash or debt measure.';
 if(borrowing)txt('fiDebtBasis','Commercial paper plus reported current and noncurrent term debt. Not a comprehensive debt total; other borrowing and separately reported leases excluded.');
 else if(!recognized&&!fiNum(h.debt)&&fiNum(h.reportedLongTermDebt))txt('fiDebtBasis','Carrying basis and inclusion of current maturities not independently verified. Total debt, net cash and debt/equity remain N/A.');
 if(scopedDebt)txt('fiDebtBasis',scopedDebt.note);
 if(reconciledCash)txt('fiDebtBasis',[$('fiDebtBasis').textContent,reconciledCash.note||'Cash was reconciled from reported amounts less restricted cash and independently matched to the reported operating-group sum.'].filter(Boolean).join(' '));
 fiEvidence($('fiHealthSources'),[scopedDebt?{url:scopedDebt.source}:null,reconciledCash?{url:reconciledCash.source}:null,recognized?{url:recognized.source}:null,lease?.components,borrowing?.components,borrowing?.termDebtCorroboration,h.provenance,!borrowing&&!fiNum(h.debt)?h.reportedLongTermDebtProvenance:null]);
}
function fiLatestPeriodDebt(health,cash,d){
 if(!d||!cash||d.currency!=='USD'||d.status!=='supplemental_not_merged'||d.basis!=='Consolidated reported borrowing carrying balance; excludes other obligations and securities; ratio uses parent equity only.'||
  !['ticker','issuerCik','end','filed','accession','source','sourceSHA256'].every(k=>d[k]===health[k]))return null;
 const sh='reported_short_and_long_term_borrowing_components',ss='reported_debt_carrying_schedule',kind=d.method,w=d.disclosure;
 if(![sh,ss].includes(kind)||w?.carryingNotFairValue!==true||!Array.isArray(d.components)||d.components.length!==4||!Array.isArray(d.textblockWitnesses))return null;
 const ct=cash.contextRef,validId=v=>typeof v==='string'&&/^[A-Za-z_][A-Za-z0-9_.-]{0,127}$/.test(v),ids=x=>validId(x?.contextRef)&&validId(x?.factId);
 const amount=x=>Number.isSafeInteger(x)&&x>=0;
 const fact=(x,tag)=>x?.tag===tag&&x.unit==='USD'&&amount(x.value)&&ids(x)&&x.contextRef===ct;
 const required=kind===sh?['CommercialPaper','OtherShortTermBorrowings','LongTermDebtCurrent','LongTermDebtNoncurrent']:['DebtInstrumentCarryingAmount','DebtInstrumentUnamortizedDiscountPremiumNet','UnamortizedDebtIssuanceExpense','LongTermDebt'];
 const parts=Object.fromEntries(d.components.filter(x=>required.includes(x?.tag)).map(x=>[x.tag,x]));
 if(!required.every(k=>fact(parts[k],k))||!amount(d.debt)||!fact(d.cash,'CashAndCashEquivalentsAtCarryingValue')||!['tag','unit','value','decimals','contextRef','factId'].every(k=>d.cash[k]===cash[k]))return null;
 const witnesses=['FairValueByBalanceSheetGroupingTextBlock',...(kind===ss?['ScheduleOfDebtTableTextBlock','ScheduleOfMaturitiesOfLongTermDebtTableTextBlock']:[])];
 if(d.textblockWitnesses.length!==witnesses.length||!witnesses.every(k=>d.textblockWitnesses.some(x=>x?.tag===k&&ids(x))))return null;
 const used=[...d.components,...d.textblockWitnesses,d.cash].map(x=>x.factId);
 if(new Set(used).size!==used.length)return null;
 const v=k=>parts[k].value;
 if(kind===sh){
  if(w.shortTermComponentsSeparatelyReported!==true||w.longTermCarryingBalance!==v('LongTermDebtCurrent')+v('LongTermDebtNoncurrent')||d.debt!==required.reduce((sum,k)=>sum+v(k),0))return null;
 }else{
  const rows=w.scheduleCategories;
  if(w.principalSubtotalLessReportedDiscountAndIssuanceCosts!==true||d.debt!==v('LongTermDebt')||d.debt!==v('DebtInstrumentCarryingAmount')-v('DebtInstrumentUnamortizedDiscountPremiumNet')-v('UnamortizedDebtIssuanceExpense')||
   !Array.isArray(rows)||rows.length<3||rows.length>16||rows.some(x=>!Array.isArray(x)||x.length!==2||typeof x[0]!=='string'||!x[0]||x[0].length>128||!amount(x[1]))||
   new Set(rows.map(x=>x[0])).size!==rows.length||rows.at(-1)[0]!=='Total'||rows.at(-1)[1]!==d.debt||rows.slice(0,-1).reduce((n,x)=>n+x[1],0)!==d.debt)return null;
 }
 const net=d.netCash===cash.value-d.debt?d.netCash:null;
 const eq=fact(d.equity,'StockholdersEquity')&&d.equity.value>0&&!used.includes(d.equity.factId)?d.equity.value:null;
 const ratio=eq!==null&&d.debtEquity===d.debt/eq?d.debtEquity:null;
 return {debt:d.debt,label:kind===sh?'Reported borrowing components':'Reported debt (carrying amount)',net,ratio};
}
function fiLatestHealth(){
 const host=$('fiLatestHealth'),e=fiData?.latestHealthEvidence,latest=fiData?.statementFreshness?.latestPeriodicFiling,old=fiData?.statementFreshness?.sections?.health;
 const scope=[fiCurrent(),fiData?.identityVerified,fiData?.health?.end,e,latest,old,fiData?.periodDebtEvidence];
 if(fiSameRender(host,scope))return;
 host.replaceChildren();host.hidden=true;
 if(fiDataKey!==scope[0]||fiData?.identityVerified!==true||e?.ticker!==earnStock?.ticker||e?.method!=='exact_latest_filing_balance_sheet'||e.status!=='supplemental_not_merged'||e.form!=='10-Q'||e.form!==latest?.form||!/^[a-f0-9]{64}$/.test(e.sourceSHA256||''))return;
 if(old?.status!=='older_than_latest_periodic_filing'||old.periodEnd!==fiData?.health?.end||!fiDateKey(old.periodEnd)||!fiDateKey(e.end)||!fiDateKey(e.filed)||old.periodEnd>=e.end||e.end>e.filed||e.filed>v909NYDay()||e.end!==latest.end||e.end!==old.latestFilingPeriodEnd||e.filed!==latest.filed||e.accession!==latest.accession||!fiSourceInAccession(e.source,e.issuerCik,e.accession)||!fiSourceInAccession(latest.url,e.issuerCik,e.accession)||!e.source.endsWith('_htm.xml'))return;
 const f=e.fields;
 const fact=(k,tag)=>{
  const r=f?.[k];
  return r?.tag===tag&&r.unit==='USD'&&Number.isSafeInteger(r.value)&&r.value>=0&&typeof r.contextRef==='string'&&typeof r.factId==='string'&&r.contextRef.length>0&&r.factId.length>0?r:null;
 };
 const cash=fact('cash','CashAndCashEquivalentsAtCarryingValue'),assets=fact('currentAssets','AssetsCurrent'),liabilities=fact('currentLiabilities','LiabilitiesCurrent'),ratio=f?.currentRatio;
 const current=ratio?.method==='reported_current_assets_divided_by_current_liabilities'&&ratio.unit==='ratio'&&fiNum(ratio.value)&&assets&&liabilities?.value>0&&assets.contextRef===liabilities.contextRef&&assets.factId!==liabilities.factId&&Math.abs(ratio.value-assets.value/liabilities.value)<=Math.max(1e-12,Number.EPSILON*ratio.value*8)?ratio.value:null;
 if(!cash&&!fiNum(current))return;
 host.hidden=false;
 host.append(fiNode('strong','Latest separately verified balance sheet · '+e.end),fiNode('small','10-Q filed '+e.filed+' · USD · not merged with historical health or TTM.'));
 const rows=fiNode('dl');
 const debt=fiLatestPeriodDebt(e,cash,fiData?.periodDebtEvidence);
 fiStatList(rows,[['Cash & equivalents',fiFmt(cash?.value)],['Current ratio',fiFmt(current,'ratio')],...(debt?[[debt.label,fiFmt(debt.debt)],['Cash less reported borrowing',fiFmt(debt.net)],['Reported borrowing / parent equity',fiFmt(debt.ratio,'ratio')]]:[])]);
 if(fiNum(current))rows.children[1].title='Reported current assets ÷ reported current liabilities for this same filing date.';
 host.append(rows);
 if(debt)host.append(fiNode('small','Borrowing uses separately verified carrying amounts; other obligations are excluded. Cash excludes securities; the equity denominator is parent equity.'));
 host.append(arLink(e.source,'Official SEC filing ↗'));
}
function fiBreakdown(){
 const host=$('fiSegments'),period=fiData?.segmentPeriod||{},structure=fiData?.segmentStructure;
 if(fiSameRender(host,[fiCurrent(),fiData?.segments,fiData?.segmentReconciliation,fiData?.segmentPeriod,structure,['queued','loading'].includes(fiParts.filings)]))return;host.replaceChildren();host.classList.remove('fi-segments-table');
 txt('fiSegmentPeriod',typeof period==='string'?period:period.end?'Reported business segments · '+(period.periodType==='annual'?'Fiscal year · ':period.periodType==='quarterly'?'Quarter · ':'')+period.end+(period.basis?' · '+period.basis:''):'Reported business segments');
 txt('fiSegmentDetail','');fiEvidence($('fiSegmentSources'),period);
 const seg=Array.isArray(fiData?.segments)?fiData.segments:[],rec=Array.isArray(fiData?.segmentReconciliation)?fiData.segmentReconciliation:[];
 const valid=r=>r&&typeof r.name==='string'&&r.name.trim()&&fiNum(r.value);
 if(!seg.length&&structure?.reportableCount===1&&/^\d{4}-\d{2}-\d{2}$/.test(structure.end)&&fiSecLink(structure.url)){
  host.classList.add('fi-segments-table');host.append(fiNode('p','The issuer reports one reportable segment. No separately verified segment revenue allocation is available.','fi-muted'));
  txt('fiSegmentPeriod','Reported structure · '+structure.end);fiEvidence($('fiSegmentSources'),structure);return;
 }
 if(!seg.length||seg.length>50||rec.length>20||[...seg,...rec].some(r=>!valid(r))){
  host.classList.add('fi-segments-table');host.append(fiNode('p',['queued','loading'].includes(fiParts.filings)?'Checking reported segment disclosures…':'N/A · No reconciled company-reported segment breakdown available.','fi-muted'));return;
 }
 const total=seg.reduce((a,r)=>a+r.value,0),recTotal=rec.reduce((a,r)=>a+r.value,0);
 const declared=fiNum(period.reportedSegmentTotal)?period.reportedSegmentTotal:null,consolidated=fiNum(period.consolidatedTotal)?period.consolidatedTotal:null;
 // Never render a percentage from contradictory totals or invent reconciliation.
 const equal=(a,b)=>Math.abs(a-b)<=Math.max(1e-6,Math.abs(a)*Number.EPSILON*32,Math.abs(b)*Number.EPSILON*32);
 if(!fiNum(total)||!fiNum(recTotal)||(declared!==null&&!equal(declared,total))||(consolidated!==null&&!equal(consolidated,total+recTotal))||(rec.length&&(declared===null||consolidated===null))){
  host.classList.add('fi-segments-table');host.append(fiNode('p','N/A · Segment source totals are not reconciled.','fi-muted'));return;
 }
 const useDonut=period.chartType!=='table'&&total>0&&seg.every(r=>r.value>=0);
 const list=fiNode('div',null,'fi-segment-list'),palette=['#5696d8','#36b99d','#d6ac54','#a39adf','#8b99a7','#D07D77'];
 const row=(r,color,pct=null,cls='')=>{
  const node=fiNode('div',null,'fi-segment-label '+cls),dot=fiNode('i');dot.style.background=color;
  node.append(dot,fiNode('span',r.name),fiNode('b',fiFmt(r.value)+(pct===null?'':' · '+pct.toFixed(1)+'%')));
  node.title=fiExact.format(r.value);return node;
 };
 if(useDonut){
  const svg=fiSVG('svg',{viewBox:'0 0 120 120',role:'group','aria-label':'Revenue share of reportable segment subtotal'}),center=fiSVG('text',{x:60,y:60,'text-anchor':'middle',fill:'currentColor','font-size':12},'Revenue'),label=fiSVG('text',{x:60,y:75,'text-anchor':'middle',fill:'currentColor','font-size':9},'USD');
  const circumference=2*Math.PI*43;let offset=0;
  seg.forEach((r,i)=>{
   const ratio=r.value/total,color=palette[i%palette.length],arc=fiSVG('circle',{cx:60,cy:60,r:43,fill:'none',stroke:color,'stroke-width':18,'stroke-dasharray':ratio*circumference+' '+circumference,'stroke-dashoffset':-offset,transform:'rotate(-90 60 60)',tabindex:0,'aria-label':r.name+' '+fiFmt(r.value)+' '+(100*ratio).toFixed(1)+'%'});
   const display=()=>{center.textContent=(100*ratio).toFixed(1)+'%';label.textContent='of segments';txt('fiSegmentDetail',r.name+' · '+fiExact.format(r.value)+' · share of reportable subtotal');};offset+=ratio*circumference;
   arc.addEventListener('pointerenter',display);arc.addEventListener('focus',display);arc.addEventListener('click',display);svg.append(arc);list.append(row(r,color,100*ratio));
  });svg.append(center,label);host.append(svg,list);
 }else{
  host.classList.add('fi-segments-table');seg.forEach((r,i)=>list.append(row(r,palette[i%palette.length],null,r.value<0?'fi-segment-negative':'')));host.append(list);
 }
 if(rec.length){
  const box=fiNode('div',null,'fi-segment-reconciliation');
  box.append(fiNode('small','Reported reconciliation · not business segments'),row({name:'Reportable segment subtotal',value:total},'transparent',null,'fi-segment-total'));
  rec.forEach(r=>box.append(row(r,'var(--muted)',null,r.value<0?'fi-segment-negative':'')));
  box.append(row({name:'Consolidated total',value:consolidated},'transparent',null,'fi-segment-total'));host.append(box);
 }
 txt('fiSegmentDetail',useDonut?'Percentages of reported segment subtotal, not necessarily consolidated revenue.':'Signed amounts shown as reported; percentages withheld.');
}
function fiSecLink(url){try{const u=new URL(url);return u.protocol==='https:'&&u.hostname==='www.sec.gov'?u.href:null;}catch{return null;}}
function fiList(host,rows,type){
 if(fiSameRender(host,[fiCurrent(),rows,type]))return;host.replaceChildren();if(!Array.isArray(rows)||!rows.length){host.append(fiNode('p',type==='filing'?'SEC filings unavailable.':type==='insider'?'Verified insider transactions unavailable.':type==='beneficial'?'Verified beneficial ownership disclosures unavailable.':'Verified institutional positions unavailable.','fi-muted'));return;}
 let ordered=rows.filter(r=>r&&typeof r==='object');
 if(type==='filing'){
  const required=['10-K','10-Q','8-K','20-F','40-F','6-K','4','4/A','SCHEDULE 13D','SCHEDULE 13G','SC 13D','SC 13G'];
  const pinned=required.map(form=>ordered.find(r=>r.form===form)).filter(Boolean);
  ordered=[...pinned,...ordered.filter(r=>!pinned.includes(r))];
 }
 const limited=ordered.slice(0,30),visible=type==='insider'?6:8;
 const more=limited.length>visible?fiNode('details',null,'fi-more'):null,extra=more?fiNode('div'):null;
 if(more){more.append(fiNode('summary','Show '+(limited.length-visible)+' more records'+(rows.length>limited.length?' (bounded sample)':'')),extra);}
 for(const [index,r] of limited.entries()){
 const row=fiNode('div',null,'fi-row'),left=fiNode('div'),url=fiSecLink(r.url);
 const filingDescriptions={'10-K':'Annual report','10-Q':'Quarterly report','8-K':'Current report','20-F':'Foreign issuer annual report','40-F':'Canadian issuer annual report','6-K':'Foreign issuer report','4':'Insider ownership change','4/A':'Amended insider ownership change'};
 const label=type==='filing'?[r.form,filingDescriptions[r.form]||(r.description!==r.form?r.description:'')].filter(Boolean).join(' · '):type==='insider'?[r.name,r.description||r.type|| (r.code?'Code '+r.code:'Transaction type unavailable'),r.security||'',r.acquiredDisposed==='A'?'Acquired':r.acquiredDisposed==='D'?'Disposed':'',fiNum(r.shares)?r.shares.toLocaleString()+(r.securityType==='derivative'?' derivative units':' shares'):'',fiNum(r.value)?fiFmt(r.value)+' reported shares × price':'',(r.amended||r.amendment)?'Amended filing':''].filter(Boolean).join(' · '):[r.name,r.securityClass||r.classTitle||r.security||'',type==='beneficial'&&r.cusip?'CUSIP '+r.cusip:'',r.period,fiNum(r.shares)?r.shares.toLocaleString()+' shares':'',fiNum(r.percentOfClass)&&r.percentOfClass>=0&&r.percentOfClass<=100?r.percentOfClass.toLocaleString(undefined,{minimumFractionDigits:1,maximumFractionDigits:4})+'% of class':fiNum(r.percent)?fiFmt(r.percent,'pct'):'',(r.amended||r.amendment)?'Amended filing':'',r.change||''].filter(Boolean).join(' · ');
 if(url&&type==='filing')left.append(arLink(url,label||'Official SEC filing'));
 else{
  left.append(fiNode('span',label||'N/A'));
  if(url){const source=arLink(url,'SEC ↗');source.classList.add('fi-inline-source');source.setAttribute('aria-label','Official SEC source for '+(r.name||'record'));left.append(source);}
 }
 if(['beneficial','insider'].includes(type)&&r.registeredTitleRelation){
  const note={'selected-registered-title':'Registered title matches selected ticker (not CUSIP verification)','other-registered-title':'Other registered title; not selected ticker class','unresolved':'Selected ticker share class unresolved'}[r.registeredTitleRelation];
  if(note){const underlying=r.underlyingTitleRelation==='selected-registered-title'?' · Underlying title matches selected ticker (not CUSIP verification)':r.underlyingTitleRelation==='other-registered-title'?' · Underlying title is another registered security':'';const line=fiNode('div',note+underlying,'fi-muted');if(fiSecLink(r.registeredTitleSourceUrl)){line.append(document.createTextNode(' '),arLink(r.registeredTitleSourceUrl,'Title source ↗'));}left.append(line);}
 }
 if(type==='insider'){
  const meta=[r.ownershipNatureDescription||'',r.amendment&&r.originalFiled?'Amends original filing '+r.originalFiled+'; corrections not combined':'',r.filingPlan10b5?'10b5-1 indicated at filing level':'',fiNum(r.pricePerShare)?'Reported unit price '+fiExactEps.format(r.pricePerShare):'',r.underlyingSecurity?'Underlying: '+r.underlyingSecurity:''].filter(Boolean);
  if(meta.length)left.append(fiNode('div',meta.join(' · '),'fi-muted'));
 }
 if(type==='insider'&&Array.isArray(r.footnotes)&&r.footnotes.length)left.title=r.footnotes.map(x=>x.text).filter(Boolean).slice(0,8).join(' · ').slice(0,2000);
 const dates=fiNode('small',r.date||r.period||'');if(['insider','beneficial'].includes(type)&&r.filed&&r.filed!==r.date){dates.append(document.createElement('br'),document.createTextNode('Filed '+r.filed));}row.append(left,dates);(index<visible||!extra?host:extra).append(row);
 }
 if(more)host.append(more);
}
function fiReactionEvents(){
 return (Array.isArray(fiData?.earningsEvents)?fiData.earningsEvents:[]).filter(e=>e&&/^\d{4}-\d{2}-\d{2}$/.test(e.date)&&fiSecLink(e.url)&&e.date<v909NYDay()&&((e.timingVerified===true&&['amc','bmo'].includes(e.hour))||(e.timingVerified===false&&e.form==='8-K'&&typeof e.evidence==='string'&&e.evidence.length>0&&(Date.parse(v909NYDay())-Date.parse(e.date))/86400000<=105))).slice(0,12);
}
function fiReactionUI(){
 const events=fiReactionEvents(),select=$('fiReactionDate'),key=JSON.stringify([fiCurrent(),events]);
 if(key===fiReactionKey)return;fiReactionKey=key;++fiReactionSeq;fiReactionController?.abort();fiReactionController=null;
 select.replaceChildren();events.forEach((e,i)=>{const o=fiNode('option',e.date+' · '+(e.timingVerified?(e.hour==='amc'?'After close':'Before open'):'Timing needs check'));o.value=String(i);select.append(o);});
 $('fiReactionControl').hidden=!events.length;$('fiReactionRun').disabled=false;
 $('fiReactions').replaceChildren(...[1,3,5].map(n=>fiNode('span',n+' day · N/A')));
 txt('fiReactionStatus',events.length?'Select a SEC-corroborated release. If timing is unknown, check Finnhub on demand; provider-reported timing is not issuer-verified.':'Verified historical release date/timing unavailable; no price reactions inferred.');
}
$('fiReactionRun').onclick=async()=>{
 const e=fiReactionEvents()[Number($('fiReactionDate').value)];if(!e||!fiLiveOK()||!dpHasKeys()){txt('fiReactionStatus','Verified timing and Alpaca access required.');return;}
 fiReactionController?.abort();const controller=new AbortController();fiReactionController=controller;
 const seq=++fiReactionSeq,scope=fiCurrent(),button=$('fiReactionRun');button.disabled=true;$('fiReactions').replaceChildren(...[1,3,5].map(n=>fiNode('span',n+' day · N/A')));txt('fiReactionStatus','Checking completed sessions…');
 const active=()=>seq===fiReactionSeq&&scope===fiCurrent()&&fiLiveOK()&&!controller.signal.aborted;
 try{
  let hour=e.hour,basis='Issuer-verified timing';
  if(!e.timingVerified){
   if(!dpHasFinn()){txt('fiReactionStatus','Existing Finnhub access is required to check historical release timing.');return;}
   const ticker=earnStock.ticker,cal=await dpMarket('finn-calendar',{from:e.date,to:e.date},controller.signal);
   if(!active())return;
   const matches=(Array.isArray(cal.events)?cal.events:[]).filter(r=>r.ticker===ticker&&r.date===e.date&&fiNum(r.actual)&&['amc','bmo'].includes(r.hour));
   if(matches.length!==1){txt('fiReactionStatus','N/A · No matching provider-reported before-open/after-close timing.');return;}
   hour=matches[0].hour;basis='Finnhub-reported timing, SEC-corroborated date (not issuer-verified)';
  }
  const r=await dpMarket('earnings-reaction',{target:earnStock.ticker,date:e.date,hour},controller.signal);if(!active())return;
 $('fiReactions').replaceChildren(...[1,3,5].map(n=>fiNode('span',n+' day · '+fiFmt(fiNum(r.returns?.[n])?r.returns[n]*100:null,'pct'))));txt('fiReactionStatus',e.date+' · '+basis+' · '+(r.source||'No validated returns')+' · Close-to-close.');
 }catch{if(active())txt('fiReactionStatus','Completed-session reactions unavailable.');}
 finally{if(active())button.disabled=false;if(fiReactionController===controller)fiReactionController=null;}
};
function fiLatestStatement(){
 const host=$('fiLatestStatement'),e=fiData?.latestStatementEvidence,latest=fiData?.statementFreshness?.latestPeriodicFiling,old=fiData?.statementFreshness?.sections?.quarterly;
 const f=e?.fields;
 const valid=fiData?.identityVerified===true&&e?.method==='exact_consolidated_latest_filing_quarter'&&e.status==='supplemental_not_merged'&&e.ticker===earnStock?.ticker&&e.form==='10-Q'&&old?.status==='older_than_latest_periodic_filing'&&e.end===latest?.end&&e.filed===latest?.filed&&e.accession===latest?.accession&&fiSourceInAccession(e.source,e.issuerCik,e.accession)&&fiSourceInAccession(latest.url,e.issuerCik,e.accession)&&['revenue','netIncome','dilutedEps'].every(k=>fiNum(f?.[k]?.value)&&f[k].unit===(k==='dilutedEps'?'USD/shares':'USD'));
 if(!fiSameRender(host,[fiCurrent(),valid,e,latest,old])){
  host.replaceChildren();host.hidden=!valid;
  if(valid){
   host.append(fiNode('strong','Latest separately verified quarter · '+e.start+' – '+e.end),fiNode('small','SEC 10-Q direct consolidated figures in USD; not merged into older history or TTM.'));
   const row=fiNode('div',null,'fi-overview');
   row.append(fiKpi('Revenue',fiFmt(f.revenue.value)),fiKpi('Net income attributable to parent',fiFmt(f.netIncome.value)),fiKpi('Diluted EPS',fiExactFor('dilutedEps',f.dilutedEps.value)));
   host.append(row,arLink(e.source,'Official SEC filing ↗'));
  }
 }
}
function fiForeignCore(){
 if(!fiLiveOK()||fiDataKey!==fiCurrent()||fiData?.identityVerified!==true||!['ready','cached'].includes(fiParts.core))return null;
 const e=fiCache.get(fiCurrent())?.core,c=e?.data;
 const f=c?.statementFreshness?.latestAnnualFiling;
 return fiFresh(e)&&c?.ticker===earnStock.ticker&&c.identityVerified===true&&c.partial===false&&['20-F','40-F'].includes(f?.form)&&fiDateKey(f.end)&&fiDateKey(f.filed)&&f.end<=f.filed&&f.filed<=v909NYDay()&&/^\d{10}-\d{2}-\d{6}$/.test(f.accession||'')&&typeof f.url==='string'&&fiSecLink(f.url)?c:null;
}
function fiDateKey(d){return typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;}
function fiNativeCurrency(a){
 const code=a?.currency,lines=a?.presentationCurrencyEvidence;
 if(typeof code!=='string'||!/^[A-Z]{3}$/.test(code)||!Array.isArray(lines)||lines.length<1||lines.length>8||!lines.every(x=>typeof x==='string'&&x.length>10&&x.length<=240&&!/[\r\n<>]/.test(x)))return false;
 const w=a.normalizedPresentationCurrencyEvidence;
 if(w!==undefined)return w!=null&&!Array.isArray(w)&&typeof w==='object'&&w.scope==='explicit consolidated presentation currency'&&w.currency===code&&Array.isArray(w.sourceTexts)&&w.sourceTexts.length===lines.length&&w.sourceTexts.every((x,i)=>x===lines[i]);
 const aliases={TWD:'new taiwan dollars?',USD:'(?:united states|u\\.s\\.|us) dollars',CAD:'canadian dollars',EUR:'euros?',GBP:'(?:british )?pounds sterling',JPY:'japanese yen',CHF:'swiss francs',AUD:'australian dollars',HKD:'hong kong dollars',SGD:'singapore dollars',KRW:'south korean won',CNY:'(?:chinese )?renminbi',INR:'indian rupees',DKK:'danish kroner',SEK:'swedish kronor',NOK:'norwegian kroner',BRL:'brazilian reais',MXN:'mexican pesos'};
 const label=aliases[code];
 return !!label&&lines.every(x=>new RegExp('^presentation currency of the consolidated financial statements (?:are both|is|was) '+label+'$','i').test(x));
}
function fiNativeAnnualScope(s){
 return s!=null&&typeof s==='object'&&!Array.isArray(s)&&s.revenueBasis==='continuing operations unless explicitly otherwise reported'&&s.incomeEpsBasis==='issuer reported total parent income and ordinary diluted EPS'&&typeof s.continuingEqualsTotalIncome==='boolean'&&typeof s.sourceText==='string'&&/^all financial numbers in the consolidated financial statements are based on continuing operations \(unless otherwise noted\)$/i.test(s.sourceText);
}
function fiNativeAccounting(a,c){
 const basis=a?.accountingBasis,declared=c?.profile?.accountingStandard;
 if(declared!=null&&declared!==(basis==='issuer reported IFRS'?'IFRS':'US GAAP'))return null;
 if(basis==='issuer reported IFRS')return 'IFRS';
 const proof=a?.ordinaryPerShareEvidence;
 return basis==='issuer reported US GAAP'&&proof?.basis==='issuer-reported ordinary share EPS, not ADR/ADS conversion'&&typeof proof.sourceText==='string'&&proof.sourceText.length<=120&&/^(?:diluted (?:net )?(?:earnings|income)(?:\s*\(loss\))? per ordinary share|(?:net )?(?:earnings|income)(?:\s*\(loss\))? per ordinary share [—–-] diluted)$/i.test(proof.sourceText)?'US GAAP':null;
}
function fiForeignVerified(result,c){
 const e=result?.foreignAnnualEvidence,a=e?.annual,f=a?.filing,latest=c?.statementFreshness?.latestAnnualFiling;
 if(result?.ticker!==c?.ticker||e?.status!=='verified-review-only'||e.scope!=='native-currency annual review evidence only'||e.partial!==false||a?.status!=='review-only'||a.ticker!==c.ticker||!fiNativeAccounting(a,c)||!fiNativeCurrency(a)||!/^[a-f0-9]{64}$/.test(a.sha256||''))return null;
 if(!f||!fiDateKey(f.filed)||!fiDateKey(f.reportDate)||f.filed<f.reportDate||f.filed>v909NYDay()||f.form!==latest?.form||f.accession!==latest?.accession||f.reportDate!==latest?.end||f.filed!==latest?.filed||!fiSourceInAccession(latest.url,a.issuerCik,f.accession)||!fiSourceInAccession(f.url,a.issuerCik,f.accession)||!/[A-Za-z0-9_.-]+_htm\.xml$/.test(f.filename||'')||!f.url.endsWith('/'+f.filename))return null;
 if(!Array.isArray(a.annual)||a.annual.length<1||a.annual.length>3||a.annual[0]?.end!==f.reportDate)return null;
 let prior='9999-12-31';
 for(const row of a.annual){
  const span=(Date.parse(row?.end)-Date.parse(row?.start))/86400000+1;
  if(!fiDateKey(row?.start)||!fiDateKey(row.end)||row.end>=prior||span<345||span>385||!row.fields||typeof row.fields!=='object'||Array.isArray(row.fields)||row.reportingScope!==undefined&&!fiNativeAnnualScope(row.reportingScope))return null;
  if(!['revenue','netIncomeAttributableToParent','ordinaryDilutedEps'].some(k=>fiNum(row.fields[k]?.value)))return null;
  for(const k of ['revenue','netIncomeAttributableToParent','ordinaryDilutedEps','grossProfit','operatingIncome','ocf','capex']){
   const fact=row.fields[k],unit=a.currency+(k==='ordinaryDilutedEps'?'/share':'');
   if(fact!=null&&(!fiNum(fact.value)||!Array.isArray(fact.concepts)||fact.concepts.length<1||fact.concepts.length>12||!fact.concepts.every(x=>typeof x==='string'&&/^[A-Za-z][A-Za-z0-9_]{0,159}$/.test(x))||fact.unit!==unit))return null;
  }
  prior=row.start;
 }
 return a;
}
function fiForeignCalculated(a){
 const latest=a.annual[0],q=latest.fields,source=(k)=>q[k]?.unit===a.currency&&fiNum(q[k].value)?q[k].value:null;
 const extra=Array.isArray(a.supplementalAnnual)&&a.supplementalAnnual.length<=3?a.supplementalAnnual.filter(x=>x?.start===latest.start&&x?.end===latest.end):[];
 if(extra.length!==1)return [];
 const c=extra[0].calculated,r=source('revenue'),ocf=source('ocf'),capex=source('capex'),gross=source('grossProfit'),op=source('operatingIncome');
 const valid=(k,unit,inputs,expected)=>{
  const z=c?.[k];
  return z?.unit===unit&&z.value!==null&&fiNum(z.value)&&fiNum(expected)&&Array.isArray(z.components)&&z.components.length===inputs.length&&inputs.every((e,i)=>e===z.components[i])&&Math.abs(z.value-expected)<=Math.max(1e-8,Number.EPSILON*Math.abs(expected)*8)?z.value:null;
 };
 const mixed=latest.reportingScope?.continuingEqualsTotalIncome===false;
 const fcf=valid('freeCashFlow',a.currency,['ocf','capex'],!mixed&&ocf!==null&&capex!==null&&capex>=0?ocf-capex:null);
 const percent=(k,field,n)=>valid(k,'%',[field,'revenue'],n!==null&&r>0?n/r*100:null);
 return [[a.currency,'Free cash flow',fcf],['%','Gross margin',percent('grossMargin','grossProfit',gross)],['%','Operating margin',percent('operatingMargin','operatingIncome',op)],['%','Free cash flow margin',percent('freeCashFlowMargin','freeCashFlow',fcf)]];
}
function fiForeignRender(){
 const core=fiForeignCore(),host=$('fiForeignPanel'),output=$('fiForeignReport'),button=$('fiForeignLoad');
 host.hidden=!core;
 if(!core){if(output.childElementCount)output.replaceChildren();return;}
 const pending=fiForeignFlight?.key===fiCurrent(),a=fiForeignEvidence?.core===core?fiForeignEvidence.value:null;
 button.disabled=!!pending||!!a||['loading','queued'].includes(fiParts.filings);
 txt('fiForeignStatus',pending?'Checking official annual filing…':a?'Verified annual filing · '+a.currency:fiForeignStatus||'Not loaded. Checks run only when requested.');
 if(fiSameRender(output,[fiCurrent(),a]))return;
 output.replaceChildren();
 if(!a)return;
 const f=a.filing,standard=fiNativeAccounting(a,core);
 output.append(fiNode('small',f.form+' filed '+f.filed+' · '+standard+' · presentation currency '+a.currency),fiNode('div','Native statements only. No FX conversion or ADR valuation.','fi-muted'));
 for(const row of a.annual){
  output.append(fiNode('div',row.start+' to '+row.end,'fi-muted'));
  const scope=row.reportingScope;
  if(scope)output.append(fiNode('small',scope.continuingEqualsTotalIncome?'Revenue is from continuing operations. Income and diluted EPS use the issuer’s total scope.':'Revenue is from continuing operations. Total income and ordinary-share EPS include discontinued operations and are not comparable with continuing revenue.'));
  const cells=fiNode('div',null,'fi-overview');
  for(const [key,label] of [['revenue',scope?'Revenue · continuing operations':'Revenue'],['netIncomeAttributableToParent',scope?'Net income attributable to parent · total':'Net income attributable to parent'],['ordinaryDilutedEps','Diluted EPS · ordinary share']]){
   const value=row.fields[key]?.value,eps=key==='ordinaryDilutedEps';
   const shown=fiNum(value)?a.currency+' '+value.toLocaleString(undefined,eps?{minimumFractionDigits:2,maximumFractionDigits:6}:{notation:'compact',maximumFractionDigits:2}):'N/A';
   const title=fiNum(value)?a.currency+' '+value.toLocaleString(undefined,{maximumFractionDigits:8})+(eps?' per ordinary share':''):undefined;
   cells.append(fiKpi(label,shown,title));
  }
  output.append(cells);
 }
 const fields=a.annual[0].fields;
 const reported=fiNode('div',null,'fi-overview');
 for(const [name,label] of [['grossProfit','Reported gross profit'],['operatingIncome','Reported operating income'],['ocf','Reported operating cash flow'],['capex','Reported PP&E purchases']]){
  const value=fields[name]?.value;
  reported.append(fiKpi(label,fiNum(value)?a.currency+' '+value.toLocaleString(undefined,{notation:'compact',maximumFractionDigits:2}):'N/A',
   fiNum(value)?a.currency+' '+value.toLocaleString(undefined,{maximumFractionDigits:8}):undefined));
 }
 if(['grossProfit','operatingIncome','ocf','capex'].some(k=>fiNum(fields[k]?.value)))output.append(fiNode('div','Latest fiscal year · Reported amounts','fi-muted'),reported);
 const calculated=fiForeignCalculated(a);
 if(calculated.some(r=>fiNum(r[2]))){
  output.append(fiNode('div','Latest year · Calculated from the same filing','fi-muted'));
  const cells=fiNode('div',null,'fi-overview');
  for(const [unit,label,value] of calculated)cells.append(fiKpi(label,fiNum(value)?unit==='%'?fiFmt(value,'pct'):unit+' '+value.toLocaleString(undefined,{notation:'compact',maximumFractionDigits:2}):'N/A',unit==='%'?undefined:'Operating cash flow less PP&E purchases; not a standardized '+standard+' metric.'));
  output.append(cells,fiNode('small','Free cash flow is operating cash flow less PP&E purchases; not a standardized '+standard+' metric.'));
 }
 const link=fiNode('div',null,'fi-source-links');link.append(arLink(f.url,'Official SEC annual filing ↗'));output.append(link);
}
$('fiForeignLoad').onclick=async()=>{
 const core=fiForeignCore();
 if(!core||fiForeignFlight||fiForeignEvidence?.core===core||['loading','queued'].includes(fiParts.filings)){fiForeignRender();return;}
 const controller=new AbortController(),key=fiCurrent(),flight={key,controller};fiForeignFlight=flight;fiForeignStatus='';
 const active=()=>fiForeignFlight===flight&&!controller.signal.aborted&&key===fiCurrent()&&fiForeignCore()===core;
 const unavailable='N/A · Verified annual filing unavailable from this check. No automatic retry.';
 fiForeignRender();
 try{
  const j=await fiBoundedSection(controller.signal,35000,async signal=>{
   const r=await dpApi('sec-fundamental-filings',{method:'POST',body:JSON.stringify({target:core.ticker,foreignAnnual:true}),signal});
   if(!r.ok)throw Error('Foreign annual evidence unavailable');
   if(signal.aborted||!active())throw Error('Cancelled');
   return await r.json();
  });
  if(!active())return;
  const a=fiForeignVerified(j,core);
  if(a)fiForeignEvidence={core,value:a};else fiForeignStatus=unavailable;
 }catch{if(active())fiForeignStatus=unavailable;}
 finally{if(fiForeignFlight===flight){fiForeignFlight=null;fiForeignRender();}}
};
function fiRegisteredScope(){
 const host=$('fiRegisteredScope'),e=fiData?.issuerSecurity;
 const valid=e?.selectedTicker===earnStock?.ticker&&typeof e?.registeredTitle==='string'&&fiSecLink(e?.sourceUrl);
 if(fiSameRender(host,[fiCurrent(),e,valid]))return;host.replaceChildren();
 if(valid)host.append(fiNode('span','Registered title: '+e.registeredTitle+(e.filed?' · filed '+e.filed:'')+' · title match only; no CUSIP equivalence inferred. '),arLink(e.sourceUrl,'SEC ↗'));
}
function fiRender(){
 if(!fiLiveOK())return;fiPaintOverview();fiLatestStatement();fiForeignRender();fiDraw();fiProfit();fiLatestHealth();fiSectorHealth();fiBreakdown();fiReactionUI();fiRegisteredScope();
 const o=fiData?.ownership||{},owners=$('fiOwnership');
 if(!fiSameRender(owners,[fiCurrent(),o.institutionalPct,o.insiderPct])){owners.replaceChildren(fiKpi('Aggregate institutional ownership',fiFmt(o.institutionalPct,'pct')),fiKpi('Aggregate insider ownership',fiFmt(o.insiderPct,'pct')));owners.className='fi-overview';}
 txt('fiOwnershipStamp',o.period?'Reported period '+o.period+' · delayed filings':['queued','loading'].includes(fiParts.filings)?'Checking official filings…':'N/A · Aggregate ownership unavailable; not real-time.');
 fiList($('fiInsiders'),fiData?.insiders,'insider');fiList($('fiHolders'),o.holders,'holder');fiList($('fiBeneficial'),o.beneficialHolders,'beneficial');fiList($('fiFilings'),fiData?.identityVerified===false?[]:fiData?.filings?.length?fiData.filings:fiData?.filingsIdentityMismatch?[]:earnScopedData().sec?.filings,'filing');
 if(fiData?.identityVerified===false)earnSourcesRender();
 const limits=$('fiLimits'),notes=Array.isArray(fiData?.limitations)?fiData.limitations.filter(v=>typeof v==='string').slice(0,18):[];
 if(!fiSameRender(limits,[fiCurrent(),...(notes.length?notes:['default'])]))limits.replaceChildren(...(notes.length?notes:['N/A indicates data is unavailable or lacks a reliable comparable basis. Analyst estimates are not historical results.']).map(v=>fiNode('li',v)));
 txt('fiLoadStatus',fiStatus||'Existing sources shown. Load additional SEC fundamentals on demand.'); $('fiLoad').disabled=!!fiFlight;
}
// Independent public SEC sections. Never let a failed filing block core statements.
async function fiFetch(){
 if(!fiLiveOK()||!fiEnabled)return;
 const key=fiCurrent(),ticker=earnStock.ticker,scope=JSON.stringify([activeUid,dpCredentialGeneration]);
 if(scope!==fiScope){fiCache.clear();fiScope=scope;}
 if(fiFlight?.key===key&&!fiFlight.controller.signal.aborted)return;
 fiClear();
 const controller=new AbortController(),flight={key,controller};fiFlight=flight;fiDataKey=key;
 const sections=[['core','sec-fundamentals'],['filings','sec-fundamental-filings']];
 const hit=fiCache.get(key)||{};
 if(fiCache.has(key)){fiCache.delete(key);fiCache.set(key,hit);}
 const values={};
 const partMs={};
 const active=()=>fiFlight===flight&&!controller.signal.aborted&&fiLiveOK()&&key===fiCurrent();
 function paint(){
  // Core first, filings data may add only the enumerated enrichment fields.
  const f=values.filings||{},c=values.core||{};
  const combined={...c};
  if(c.identityVerified===undefined&&f.identityVerified===false)combined.identityVerified=false;
  const trustedF=combined.identityVerified===false||f.identityVerified===false?{}:f;
  if(f.identityVerified===false)combined.filingsIdentityMismatch=true;
  combined.health=fiHealthOverlay(c.health,trustedF.financialHealthEvidence);
  for(const field of ['segments','segmentReconciliation','segmentPeriod','segmentStructure','insiders','ownership','earningsEvents','reportedQuarterlyEps','reportedQuarterlyFinancials','reportedQuarterlyIssuerFcf','latestStatementEvidence','latestHealthEvidence','recognizedBorrowingEvidence','periodDebtEvidence','cashReconciliationEvidence','longTermCarryingEvidence','sectorBalanceEvidence','cashNoteEvidence','balanceScopeEvidence','selectedClassAnnualEps','issuerSecurity','filingFramework'])if(Object.prototype.hasOwnProperty.call(trustedF,field))combined[field]=trustedF[field];
  if(Array.isArray(trustedF.filings)&&trustedF.filings.length)combined.filings=trustedF.filings;combined.limitations=[...(Array.isArray(c.limitations)?c.limitations:[]),...(Array.isArray(f.limitations)?f.limitations:[])];
  fiData=combined;
  const label=part=>({queued:'waiting',loading:'loading…',cached:'cached',ready:'loaded',partial:'partial',failed:'unavailable',identity:'identity mismatch',skipped:'withheld',scope:'withheld (reporting source differs or unverified)'})[fiParts[part]];
  fiStatus='SEC statements: '+label('core')+' · Filing details: '+label('filings')+(c.asOf?' · '+c.asOf:'');
  if(Object.values(fiParts).includes('failed'))fiStatus+=' · No automatic retry.';
  if(Object.keys(partMs).length)$('fiLoadStatus').title=Object.entries(partMs).map(([part,ms])=>(part==='core'?'Statement':'Filing')+' request '+(ms/1000).toFixed(2)+'s').join(' · ');else $('fiLoadStatus').removeAttribute('title');
  fiRender();earnDraw();earnSourcesRender();
 }
 fiParts={core:'queued',filings:'queued'};
 if(fiFresh(hit.core)){
  values.core=hit.core.data;fiParts.core='cached';
  if(values.core?.identityVerified!==false&&fiFilingFresh(hit.filings,values.core)){
   values.filings=hit.filings.data;fiParts.filings='cached';
  }
 }
 paint();
 // One SEC section at a time avoids self-contention against the shared governor.
 // Render completed statements before filing work; a failed core does not cancel filings.
 for(const [part,path] of sections){
  if(!active())return;
  if(fiParts[part]==='cached')continue;
  if(part==='filings'&&values.core?.identityVerified===false){fiParts.filings='skipped';paint();continue;}
  const q4End=part==='filings'?fiQ4Missing(values.core):null;
  if(part==='filings'&&fiFilingFresh(hit.filings,values.core)){
   values.filings=hit.filings.data;fiParts.filings='cached';paint();continue;
  }
  fiParts[part]='loading';paint();
  const started=performance.now(),sourcePin=part==='filings'?fiSourcePin(values.core):null;
  try{
   const j=await fiBoundedSection(controller.signal,part==='core'?40000:100000,async signal=>{
    const r=await dpApi(path,{method:'POST',body:JSON.stringify({target:ticker,...(q4End?{q4End}:{})}),signal});
    if(!r.ok)throw Error('Unavailable');return await r.json();
   });
   if(!j||typeof j!=='object'||j.ticker!==ticker)throw Error('Invalid response');
   if(!active())return;
   const scopedFiling=part==='filings'&&sourcePin&&j.identityVerified!==false&&!j.partial;
   const witnessed=scopedFiling&&fiFilingWitness(values.core,j);
   if(scopedFiling&&!witnessed){fiParts.filings='scope';continue;}
   values[part]=j;fiParts[part]=j.identityVerified===false?'identity':j.partial?'partial':'ready';
   if(!j.partial&&j.identityVerified!==false&&(part!=='filings'||witnessed)){
    const entries=fiCache.get(key)||{};entries[part]={data:j,at:Date.now(),q4End,sourcePin};fiCache.delete(key);fiCache.set(key,entries);
    while(fiCache.size>24)fiCache.delete(fiCache.keys().next().value);
   }
  }catch{if(active())fiParts[part]='failed';}
  finally{partMs[part]=performance.now()-started;if(active())paint();}
 }
 if(active()){fiFlight=null;$('fiLoad').disabled=false;}
}
$('fiLoad').onclick=()=>{fiEnabled=true;void fiFetch();};
for(const b of earnPanel.querySelectorAll('[data-fi-period],[data-fi-series]'))b.onclick=()=>{if(b.dataset.fiPeriod)fiPeriod=b.dataset.fiPeriod;else fiSeries=b.dataset.fiSeries;fiDraw();};
var fiReady=true;

function earnDate(value) {
  const time = Date.parse(value);
  return Number.isFinite(time) ? earnDateFormat.format(time) : '—';
}
function earnValue(value,key) {
  return Number.isFinite(value) ? key === 'dilutedEps' ? '$'+value.toFixed(2) : earnMoney.format(value) : '—';
}
function earnPreference(value) { try { const key="dp-earn-visibility:"+activeUid; if(value!==undefined) localStorage.setItem(key,value?"closed":"open"); return localStorage.getItem(key)==="closed"; } catch { return earnDismissed; } }
function earnChoose(ticker,company) {
  if (!sameUser(activeUid) || !validTicker(ticker) || ticker === 'BTC') return;
  const prior = earnStock;
  if(prior?.ticker!==ticker)fiClear();
  earnDismissed = earnPreference();
  earnStock = {ticker,company:company || (prior?.ticker === ticker ? prior.company : '')};
  $('earnOpen').hidden = false;
  if (!earnDismissed && (earnPanel.hidden || prior?.ticker !== ticker)) earnOpen();
  else if (!earnPanel.hidden && prior?.company !== earnStock.company) earnIdentity();
}
function earnIdentity() {
  const {ticker,company} = earnStock;
  $('earnIdentity').replaceChildren(dpLogo(ticker),arE('strong',company ? company+' · '+ticker : ticker));
}
function earnClose(focus) {
  earnDismissed = true;
  earnPreference(true);
  earnFlight?.abort();
  fiClear();fiEnabled=false;
  earnPanel.hidden = true;
  $('earnOpen').setAttribute('aria-expanded','false');
  if (focus && !$('earnOpen').hidden) $('earnOpen').focus();
}
async function earnOpen() {
  if (!earnStock || !sameUser(activeUid)) return;
  earnDismissed = false;
  earnPreference(false);
  if (earnPanel.hidden) earnManualPosition = false;
  earnPanel.hidden = false;
  if (!earnManualPosition) earnDefaultPosition();
  else if (earnPanel.style.left && earnDesktop.matches) earnPosition(parseFloat(earnPanel.style.left),parseFloat(earnPanel.style.top));
  $('earnOpen').setAttribute('aria-expanded','true');
  const {ticker} = earnStock;
  const key = earnCurrent();
  if (earnFlight?.key === key && !earnFlight.signal.aborted) return;
  earnFlight?.abort();
  const request = new AbortController();
  request.key = key;
  earnFlight = request;
  earnIdentity();
  $('earnSources').open = false;
  $('earnBody').scrollTop = 0;
  const hit = earnCache.get(key);
  if (hit && Date.now()-hit.at >= 0 && Date.now()-hit.at < 300000) {
    earnCache.delete(key);earnCache.set(key,hit);
    earnData = hit.data;earnDataKey=key;
    const hasWarmCore=fiEnabled&&fiWarmCore();
    if(hasWarmCore)void fiFetch();
    earnRender();
    if(fiEnabled&&!hasWarmCore)void fiFetch();
    if (earnFlight === request) earnFlight = null;
    return;
  }
  earnData = {};earnDataKey=key;
  const hasWarmCore=fiEnabled&&fiWarmCore();
  if(hasWarmCore)void fiFetch();
  earnRender(true);
  if(fiEnabled&&!hasWarmCore)void fiFetch();
  const {signal} = request, target = {target:ticker}, today = v909NYDay();
  const until = new Date(Date.parse(today)+90*86400000).toISOString().slice(0,10);
  const sec = dpApi('sec-financials',{method:'POST',body:JSON.stringify(target),signal}).then(async response => {
    if (!response.ok) throw Error('SEC request failed.');
    const result = await response.json();
    if (result.ticker !== ticker) throw Error('Mismatched ticker.');
    return result;
  });
  const jobs = [['sec',sec]];
  if (dpHasFinn()) jobs.push(
    ['upcoming',dpUpcomingFor(ticker).promise],
    ['history',dpMarket('finn-eps-history',target,signal).then(result => result.periods)]
  );
  let failures = 0, pending = jobs.length;
  const active=()=>earnFlight===request&&!signal.aborted&&fiLiveOK()&&earnCurrent()===key;
  await Promise.all(jobs.map(async ([name,job]) => {
    try {
      const value = await job;
      if (active()) earnData[name] = value;
    } catch {
      failures++;
    } finally {
      pending--;
      if (active()) earnRender(pending > 0,failures > 0);
    }
  }));
  if (!active()) {if(earnFlight===request)earnFlight=null;return;}
  if (!failures) {
    earnCache.delete(key);
    earnCache.set(key,{at:Date.now(),data:earnData});
    if (earnCache.size>24) earnCache.delete(earnCache.keys().next().value);
  }
  if (earnFlight === request) earnFlight = null;
}
function fiConsensusSource(){
 const host=$('fiConsensusSource'),ticker=earnStock?.ticker;
 if(fiSameRender(host,[fiCurrent(),ticker]))return;host.replaceChildren();
 if(ticker==='TSLA'){const a=arLink('https://ir.tesla.com/','Issuer consensus and quarterly disclosures ↗');a.title='Historical issuer-compiled consensus archive; not an estimate for the next quarter. Check period and accounting basis independently.';host.append(a,fiNode('small',' · external archive, no values imported'));}
}
function earnRender(loading=false,partial=false) {
  const scoped=earnScopedData();
  const event = scoped.upcoming;
  txt('earnQuarter',event?.quarter && event?.year ? 'Q'+event.quarter+' FY'+event.year : '');
  txt('earnRelease',event ? earnDate(event.date) : '—');
  txt('earnTiming',event ? [earnTiming[event.hour],'Finnhub estimate'].filter(Boolean).join(' · ') :
    loading ? 'Checking available dates…' : dpHasFinn() ? 'No date available' : 'Connect Finnhub for dates');
  const days = event && (Date.parse(event.date)-Date.parse(v909NYDay()))/86400000;
  txt('earnCountdown',Number.isFinite(days) && days >= 0 ? days === 0 ? 'Today' : days+' days' : '—');
  fiConsensusSource();
  const table = $('earnPreview').tBodies[0];
  table.replaceChildren();
  for (const [key,label] of Object.entries(earnFields)) {
    const row = table.insertRow();
    const header = arE('th',label);
    header.scope = 'row';
    row.append(header);
    row.insertCell().textContent = Number.isFinite(event?.estimates?.[key])?earnValue(event.estimates[key],key):'N/A';
    const sameBasis = event?.comparisons?.[key];
    row.insertCell().textContent = Number.isFinite(sameBasis) ? pct(sameBasis) : 'N/A';
  }
  earnSourcesRender(scoped,loading);
  txt('earnLoadStatus',loading ? 'Loading earnings data…' : partial ? 'Some provider data is unavailable.' : '');
  earnDraw();
  fiRender();
}
function fiSelectedClassEps(){
 const c=fiData,a=c?.selectedClassAnnualEps,s=c?.issuerSecurity,l=c?.statementFreshness?.latestAnnualFiling,r=c?.reportedQuarterlyEps;
 if(!a||!s||fiDataKey!==fiCurrent()||c.identityVerified!==true||c.partial!==false||c.profile?.accountingStandard==='IFRS'||c.ticker!==earnStock?.ticker||s.selectedTicker!==c.ticker||a.ticker!==c.ticker||a.currency!=='USD/share'||a.basis!=='Reported US-GAAP diluted EPS exact StatementClassOfStockAxis/CommonClass member, same original annual filing.'||!Array.isArray(r)||r.length!==1)return null;
 const [f]=r,p=f?.priorComparable,x=f?.annualCrossCheck;
 const letter=a.classLetter,t=a.selectedTitle,acc=a.annualAccession,source=a.source,cik=a.issuerCik;
 const link=(u,n)=>typeof u==='string'&&fiSourceInAccession(u,cik,n);
 const span=(start,end,min,max)=>fiDateKey(start)&&fiDateKey(end)&&(Date.parse(end)-Date.parse(start))/86400000+1>=min&&(Date.parse(end)-Date.parse(start))/86400000+1<=max;
 if(!f||!p||!x||f.method!=='reported_earnings_exhibit_selected_class'||f.reviewOnlyNoValuation!==true||f.displayScope!=='Historical issuer-reported selected common-share class diluted EPS, not valuation or TTM input.'||f.currency!==a.currency||f.ticker!==a.ticker||f.issuerCik!==cik||f.classLetter!==letter||typeof letter!=='string'||!/^[A-Z]$/.test(letter)||typeof t!=='string'||!new RegExp('^class '+letter+' common stock(?:$|[ ,;])','i').test(t)||f.selectedTitle!==t||s.registeredTitle!==t||!Array.isArray(s.listedTitles)||s.listedTitles.filter(z=>z?.title===t).length!==1||!s.listedTitles.some(z=>z?.symbol===c.ticker&&z.title===t))return null;
 if(l?.form!=='10-K'||a.filed!==l.filed||s.filed!==l.filed||s.reportDate!==l.end||f.end!==l.end||a.current?.end!==f.end||a.prior?.end!==p.end||a.annualAccession!==l.accession||f.annualAccession!==acc||x.annualAccession!==acc||x.source!==source||s.sourceUrl!==source||!link(l.url,acc)||!link(source,acc)||!source.endsWith('_htm.xml')||!fiDateKey(l.filed)||f.end>=l.filed||l.filed>v909NYDay())return null;
 if(f.accession===acc||!link(f.url,f.accession)||!link(f.primaryUrl,f.accession)||f.url===f.primaryUrl||!fiDateKey(f.filed)||f.end>=f.filed||f.filed>v909NYDay()||p.accession!==f.accession||p.filed!==f.filed||p.url!==f.url||p.method!=='same_reported_earnings_exhibit'||p.basis!=='same selected class and release'||!span(p.end,f.end,350,381)||![f.value,p.value,x.current,x.prior].every(fiNum)||a.current.eps!==x.current||a.prior.eps!==x.prior)return null;
 if(!Array.isArray(c.annual)||!Array.isArray(c.quarterly)||![a.current,a.prior].every(v=>{
   const ar=c.annual.filter(z=>z?.end===v.end),qr=c.quarterly.filter(z=>z?.end===v.end);
   return ar.length===1&&qr.length===1&&ar[0].dilutedEps===null&&qr[0].dilutedEps===null&&ar[0].accession===acc&&qr[0].accession===acc&&ar[0].start===v.start&&span(v.start,v.end,350,380)&&span(qr[0].start,v.end,70,110);
 }))return null;
 return {letter,end:f.end,value:f.value,priorEnd:p.end,priorValue:p.value,exhibit:f.url,annual:source,annualValue:x.current,priorAnnualValue:x.prior};
}
function fiIssuerFcfProof(){
 const c=fiData,list=c?.reportedQuarterlyIssuerFcf,l=c?.statementFreshness?.latestAnnualFiling;
 if(fiDataKey!==fiCurrent()||c?.identityVerified!==true||c.partial!==false||c.ticker!==earnStock?.ticker||c.profile?.accountingStandard==='IFRS'||!Array.isArray(list)||list.length!==1||!Array.isArray(c.annual)||!Array.isArray(c.quarterly))return null;
 const [e]=list;
 if(e?.ticker!==c.ticker||e.method!=='reported_earnings_exhibit_issuer_fcf_basis'||e.currency!=='USD'||e.reviewOnlyNoValuation!==true||
  e.scope!=='Issuer-consolidated non-GAAP free cash flow; no selected class or ADR conversion.'||e.basis!=='Issuer subtracts purchases of property/equipment and finance lease principal; generic standard core subtracts PP&E only. Both measures shown separately.')return null;
 const {issuerCik,annualAccession,annualSource,source,primarySource,accession,filed,end,current,prior}=e;
 const link=(u,a)=>typeof u==='string'&&fiSourceInAccession(u,issuerCik,a);
 const span=(start,finish,min,max)=>fiDateKey(start)&&fiDateKey(finish)&&(Date.parse(finish)-Date.parse(start))/86400000+1>=min&&(Date.parse(finish)-Date.parse(start))/86400000+1<=max;
 if(l?.form!=='10-K'||end!==l.end||annualAccession!==l.accession||annualSource!==l.url||!link(annualSource,annualAccession)||!link(source,accession)||!link(primarySource,accession)||source===primarySource||accession===annualAccession||
  !fiDateKey(filed)||!fiDateKey(l.filed)||end>=filed||filed>l.filed||l.filed>v909NYDay()||end!==current?.end||!span(prior?.end,end,350,381))return null;
 const annual=c.annual.filter(r=>fiDateKey(r?.end)).map(r=>r.end).sort((a,b)=>b.localeCompare(a));
 if(annual[0]!==end||annual[1]!==prior.end)return null;
 const fields={ocf:'NetCashProvidedByUsedInOperatingActivities',capex:'PaymentsToAcquirePropertyPlantAndEquipment'};
 const rowProof=(row,a,q)=>{
  if(row?.accession!==annualAccession||row.filed!==l.filed||row.end!==a.end||row.start!==(q?q.start:a.start)||row.provenance?.fcf?.method!=='operating_cash_flow_minus_capex')return false;
  return Object.entries(fields).every(([key,tag])=>{
   const p=row.provenance?.[key],f=p?.facts;
   if(p?.method!==(q?'cumulative_difference':'reported')||!Array.isArray(f)||f.length!==(q?2:1))return false;
   const [x,y]=f;
   return x?.tag===tag&&x.form==='10-K'&&x.start===a.start&&x.end===a.end&&x.filed===l.filed&&x.accession===annualAccession&&x.url===annualSource&&(!q||y?.tag===tag&&y.form==='10-Q'&&y.start===a.start&&fiDateKey(y.end)&&Date.parse(q.start)-Date.parse(y.end)===86400000&&link(y.url,y.accession));
  });
 };
 const direct=(f,row,n)=>{
  const million=v=>Number.isSafeInteger(v)&&v%1000000===0;
  return n&&f&&f.printedUnit==='USD millions'&&f.printedRoundingHalfWidth===500000&&f.issuerBridgeDifference===0&&
   [f.ocf,f.ppe,f.leasePrincipal,f.issuerFcf,f.standardFromReportedOperands].every(million)&&f.ppe>=0&&f.leasePrincipal>=0&&f.ocf-f.ppe===f.standardFromReportedOperands&&f.ocf-f.ppe-f.leasePrincipal===f.issuerFcf&&
   n.ocf===row.ocf&&n.capex===row.capex&&n.fcf===row.fcf&&row.ocf===f.ocf&&row.capex===f.ppe&&row.fcf===f.standardFromReportedOperands;
 };
 if(![current,prior].every(x=>{
  const y=c.annual.filter(r=>r?.end===x.end),z=c.quarterly.filter(r=>r?.end===x.end),n=x.standardCore;
  if(y.length!==1||z.length!==1||!n)return false;
  const [a]=y,[q]=z;
  return span(a.start,a.end,350,380)&&span(q.start,q.end,70,110)&&a.start===n.annualStart&&q.start===n.quarterStart&&rowProof(a,a,null)&&rowProof(q,a,q)&&direct(x.annual,a,n.annual)&&direct(x.quarter,q,n.quarter);
 }))return null;
 return {current,prior,source,annualSource};
}
function earnSourcesRender(scoped=earnScopedData(),loading=!!earnFlight){
  const sources = $('earnSourceRows');
  const fullCore=fiDataKey===fiCurrent()&&Array.isArray(fiData?.quarterly);
  if(fiSameRender(sources,[earnCurrent(),fiData?.identityVerified,fullCore,fiData?.quarterly,fiData?.annual,fiData?.reportedQuarterlyEps,fiData?.reportedQuarterlyFinancials,fiData?.selectedClassAnnualEps,fiData?.reportedQuarterlyIssuerFcf,fiData?.issuerSecurity,fiData?.statementFreshness?.latestAnnualFiling,scoped.sec?.metrics,scoped.sec?.earningsReports,scoped.sec?.filings,loading]))return;
  sources.replaceChildren();
  if(fiData?.identityVerified===false){sources.append(fiNode('p','SEC issuer identity mismatch: older issuer values withheld.','fi-muted'));return;}
  const cls=fiSelectedClassEps();
  if(cls){
   const fmt=v=>fiExactFor('dilutedEps',v);
   const note=arE('p','Class '+cls.letter+' common stock · reported diluted EPS. Quarters ended '+cls.end+' and '+cls.priorEnd+': '+fmt(cls.value)+' and '+fmt(cls.priorValue)+' per share. Full years ended on those dates: '+fmt(cls.annualValue)+' and '+fmt(cls.priorAnnualValue)+' per share. Selected share class only; not used in valuation or TTM. ');
   note.append(arLink(cls.exhibit,'SEC earnings exhibit ↗'),document.createTextNode(' · '),arLink(cls.annual,'SEC annual corroboration ↗'));sources.append(note);
  }
  const alt=fiIssuerFcfProof();
  if(alt){
   const m=v=>(v<0?'−':'')+'$'+(Math.abs(v)>=1e9?(Math.abs(v)/1e9).toFixed(3)+'B':(Math.abs(v)/1e6)+'M');
   const text=x=>x.end+': Q4 '+m(x.quarter.issuerFcf)+' issuer vs '+m(x.standardCore.quarter.fcf)+' standard; full year '+m(x.annual.issuerFcf)+' issuer vs '+m(x.standardCore.annual.fcf)+' standard';
   const note=arE('p','Historical issuer non-GAAP free cash flow additionally deducts finance lease principal. '+text(alt.current)+'. '+text(alt.prior)+'. Kept separate from valuation and TTM. ');
   note.append(arLink(alt.source,'SEC earnings exhibit'),document.createTextNode(' · '),arLink(alt.annualSource,'SEC annual filing'));sources.append(note);
  }
  const current=fullCore?fiQuarterRows().reduce((a,b)=>!a||String(b.end)>String(a.end)?b:a,null):null;
  for (const [key,label] of Object.entries(earnFields)) {
    if(fullCore){
      const latest=current,value=latest?.[key],proof=latest?.provenance?.[key]?.facts;
      if(!fiNum(value)||!latest?.end)continue;
      const line=arE('p',label+' · '+earnValue(value,key)+' · '+earnDate(latest.end)+(latest.provenance?.[key]?.displayScope===fiQ4CommonScope?' · '+fiQ4CommonScope:'')+' ');
      const urls=(Array.isArray(proof)?proof:[]).map(x=>fiSecLink(x?.url)).filter(Boolean);
      if(urls.length)line.append(arLink(urls[0],'SEC'));
      sources.append(line);continue;
    }
    const metric = scoped.sec?.metrics?.[key];
    if (!metric) continue;
    const line = arE('p',label+' · '+earnValue(metric.value,key)+' · '+earnDate(metric.end)+' ');
    line.append(arLink(metric.url,'SEC'));
    sources.append(line);
  }
  for (const filing of (scoped.sec?.earningsReports?.length ? scoped.sec.earningsReports : scoped.sec?.filings || []).slice(0,4)) {
    const line = arE('p');
    line.append(arLink(filing.url,filing.form+' · '+earnDate(filing.date)));
    sources.append(line);
  }
  if (earnStock?.ticker === 'SPCX') sources.append(arLink('https://www.sec.gov/edgar/browse/?CIK=1181412','SpaceX filings on SEC EDGAR'));
  if (!sources.childElementCount) sources.append(arE('p',loading ? 'Loading filings…' : 'No filings available.','pro-note'));
}
function earnSeries() {
  const scoped=earnScopedData();
  const metric = scoped.sec?.metrics?.[earnMetric];
  const expanded=fiDataKey===fiCurrent()?fiQuarterRows().filter(r=>fiNum(r[earnMetric])).map(r=>({end:r.end,value:r[earnMetric]})):[];
  const hasCore=fiDataKey===fiCurrent()&&Array.isArray(fiData?.quarterly);
  const history = fiData?.identityVerified===false?[]:hasCore?expanded:scoped.sec?.quarterly?.[earnMetric];
  let points = (history?.length ? history : !hasCore&&metric&&fiData?.identityVerified!==false ? [metric] : [])
    .filter(row => Number.isFinite(row.value)).map(row => ({date:row.end,actual:row.value}));
  if (earnMetric === 'dilutedEps' && scoped.history?.length) {
    points = scoped.history.filter(row => Number.isFinite(row.actual))
      .map(row => ({date:row.period,actual:row.actual,estimate:row.estimate}));
  }
  return points.sort((a,b)=>a.date.localeCompare(b.date)).slice(-6);
}
function earnDraw() {
  if (earnPanel.hidden) return;
  const chart = $('earnChart'), points = earnSeries(),comparison=points.some(point=>Number.isFinite(point.estimate));
  txt('fiEpsBasis',comparison?'Finnhub actual and consensus · provider accounting basis':'SEC reported diluted EPS (GAAP) is in Financial Performance above; no consensus substituted.');
  chart.hidden = !comparison;
  $('earnLegend').hidden = !comparison;
  $('earnLegend').children[1].hidden = !comparison;
  txt('earnChartStatus',comparison?'':'N/A · Comparable historical consensus unavailable.');
  for (const button of $('earnMetrics').children) button.setAttribute('aria-pressed',String(button.dataset.metric===earnMetric));
  if (!comparison) {chart._fiRenderParts=null;return;}
  chart.setAttribute('aria-label',earnFields[earnMetric]+': '+points.map(p=>earnDate(p.date)+' reported '+earnValue(p.actual,earnMetric)+(Number.isFinite(p.estimate)?', estimate '+earnValue(p.estimate,earnMetric):'')).join('; '));
  const rect = chart.getBoundingClientRect(), scale = window.devicePixelRatio || 1;
  const w = rect.width, h = rect.height;
  if (!w || !h) return;
  const style=getComputedStyle(earnPanel),border=style.getPropertyValue('--border').trim()||'#555',ink=style.color;
  if(fiSameRender(chart,[earnCurrent(),earnMetric,JSON.stringify(points),w,h,scale,border,ink]))return;
  chart.width = Math.round(w*scale);
  chart.height = Math.round(h*scale);
  const ctx = chart.getContext('2d');
  ctx.scale(scale,scale);
  const values = points.flatMap(p=>[p.actual,p.estimate]).filter(Number.isFinite);
  const min = Math.min(...values), max = Math.max(...values), pad = (max-min)*0.13 || Math.abs(max)*0.1 || 1;
  const first=Date.parse(points[0].date),last=Date.parse(points.at(-1).date);
  const x = i => points.length===1||first===last ? w/2 : 23+(Date.parse(points[i].date)-first)*(w-46)/(last-first);
  const y = v => 13+(max+pad-v)*(h-38)/(max-min+2*pad);
  ctx.strokeStyle = border;
  for (const line of [22,60,98]) {
    ctx.beginPath();ctx.moveTo(8,line);ctx.lineTo(w-8,line);ctx.stroke();
  }
  ctx.font = '10px system-ui';
  ctx.textAlign = 'center';
  ctx.fillStyle = ink;
  points.forEach((point,i)=>ctx.fillText(point.date.slice(2,7),x(i),h-5));
  for (const [key,color,dash] of [['actual','#5688d5',[]],['estimate','#c99143',[4,4]]]) {
    ctx.strokeStyle = color;ctx.fillStyle = color;ctx.lineWidth = 2;ctx.setLineDash(dash);
    ctx.beginPath();
    let adjacent = false;
    points.forEach((point,i)=>{
      if (!Number.isFinite(point[key])) {adjacent=false;return;}
      if (adjacent&&i>0&&(Date.parse(point.date)-Date.parse(points[i-1].date))/86400000<=110) ctx.lineTo(x(i),y(point[key]));else ctx.moveTo(x(i),y(point[key]));
      adjacent=true;
    });
    ctx.stroke();ctx.setLineDash([]);
    points.forEach((point,i)=>{
      if (!Number.isFinite(point[key])) return;
      ctx.beginPath();ctx.arc(x(i),y(point[key]),3,0,Math.PI*2);ctx.fill();
      if (key==='actual') ctx.fillText(earnValue(point[key],earnMetric),x(i),Math.max(10,y(point[key])-7));
    });
  }
}
for (const [key,label] of Object.entries(earnFields).filter(([key])=>key==='dilutedEps')) {
  const button = arE('button',label);
  button.type = 'button';
  button.dataset.metric = key;
  button.onclick = () => {earnMetric=key;earnDraw();};
  $('earnMetrics').append(button);
}
$('earnOpen').onclick = () => {
  if (earnPanel.hidden) {fiEnabled=true;earnOpen();$('earnClose').focus();}
  else earnClose(true);
};
$('earnClose').onclick = () => earnClose(true);
document.addEventListener('keydown',event=>{
  if (event.key==='Escape' && !earnPanel.hidden && $('paCandidates').childElementCount===0 && !document.querySelector('dialog[open]')) earnClose(earnPanel.contains(document.activeElement));
});
const earnDesktop = matchMedia('(min-width:601px)');
function earnPosition(left,top,box=earnPanel.getBoundingClientRect()) {
  if (!earnDesktop.matches) return;
  earnPanel.style.left = Math.max(6,Math.min(left,innerWidth-box.width-6))+'px';
  earnPanel.style.top = Math.max(6,Math.min(top,innerHeight-box.height-6))+'px';
}
function earnDefaultPosition() {
  earnPanel.style.removeProperty('--earn-dock-height');
  if (innerWidth <= 700) {
    earnPanel.style.left='';earnPanel.style.top='';
    return;
  }
  const search = document.querySelector('#proApp .v909-research-content > .v902-search');
  if (!search || !search.getClientRects().length) return;
  const anchor=search.getBoundingClientRect();
  const top=Math.max(6,Math.min(anchor.bottom+6,innerHeight-260));
  earnPanel.style.setProperty('--earn-dock-height',Math.max(0,innerHeight-top-8)+'px');
  const box=earnPanel.getBoundingClientRect();
  earnPosition(anchor.right-box.width,top,box);
}
let dragFrame = 0;
function paintEarningsDrag() {
  dragFrame = 0;
  if (earnDrag && !earnPanel.hidden && !app.hidden) earnPosition(earnDrag.left,earnDrag.top);
}
$('earnDrag').onpointerdown = event => {
  if (!earnDesktop.matches || !event.isPrimary || event.button!==0 || event.target.closest('button')) return;
  const box = earnPanel.getBoundingClientRect();
  earnDrag = {id:event.pointerId,x:event.clientX-box.left,y:event.clientY-box.top,left:box.left,top:box.top};
  $('earnDrag').setPointerCapture(event.pointerId);
};
$('earnDrag').onpointermove = event => {
  if (earnDrag?.id!==event.pointerId) return;
  if (!earnManualPosition) {
    earnManualPosition=true;
    earnPanel.style.removeProperty('--earn-dock-height');
  }
  earnDrag.left = event.clientX-earnDrag.x;
  earnDrag.top = event.clientY-earnDrag.y;
  if (!dragFrame) dragFrame = requestAnimationFrame(paintEarningsDrag);
};
$('earnDrag').onlostpointercapture = event => {
  if (earnDrag?.id!==event.pointerId) return;
  if (dragFrame) {cancelAnimationFrame(dragFrame);paintEarningsDrag();}
  earnDrag=undefined;
};
let earningsResizeFrame = 0;
function scheduleEarningsLayout() {
  if (earnPanel.hidden || app.hidden || earningsResizeFrame) return;
  earningsResizeFrame = requestAnimationFrame(() => {
    earningsResizeFrame = 0;
    if (earnPanel.hidden || app.hidden) return;
    if (!earnManualPosition) earnDefaultPosition();
    else if (earnPanel.style.left && earnDesktop.matches) {
      const box = earnPanel.getBoundingClientRect();
      earnPosition(box.left,box.top,box);
    }
    earnDraw();
  });
}
window.addEventListener('resize',scheduleEarningsLayout);
const earnResearchContent=document.querySelector('#proApp .v909-research-content');
if (earnResearchContent && typeof ResizeObserver==='function') {
  const earnAnchorObserver=new ResizeObserver(()=>{if(!earnManualPosition)scheduleEarningsLayout();});
  earnAnchorObserver.observe(earnResearchContent);
}
document.addEventListener('dpWatchPositionChanged',()=>{if(!earnManualPosition)scheduleEarningsLayout();});
document.addEventListener('dpAppearanceChanged',scheduleEarningsLayout);
$('paTarget').addEventListener('input',()=>{
  if ($('paTarget').value.trim()) return;
  earnFlight?.abort();
  fiClear(true);
  earnStock=undefined;
  earnPanel.hidden=true;
  $('earnOpen').hidden=true;
  $('earnOpen').setAttribute('aria-expanded','false');
});
document.addEventListener('dpDashboardVisibility',()=>{
  if (authorized) return;
  earnFlight?.abort();
  fiClear(true);
  earnStock=undefined;
  earnData=undefined;earnDataKey='';
  earnDismissed=false;
  earnManualPosition=false;
  earnPanel.style.left=""; earnPanel.style.top=""; earnPanel.style.removeProperty("--earn-dock-height");
  earnCache.clear();
  if(dpUpcomingCache){for(const e of dpUpcomingCache.values())e.controller.abort();dpUpcomingCache.clear();}
  dpRenderHeaderEarnings('');
  earnPanel.hidden=true;
  $('earnOpen').hidden=true;
  $('earnOpen').setAttribute('aria-expanded','false');
});

window.DPProTest={parseCSV,indicators:DPV9.indicators};})();

