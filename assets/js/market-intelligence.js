
(()=>{'use strict';const $=id=>document.getElementById(id), app=$('proApp'), nav=$('proNav'), shell=document.querySelector('.container>.shell');const val=id=>$(id).value.trim(), num=id=>val(id)===''?NaN:Number(val(id)), currencyFormat=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}), money=n=>Number.isFinite(n)?currencyFormat.format(n):'—', pct=n=>Number.isFinite(n)?(n*100).toFixed(2)+'%':'—', txt=(id,s)=>{const el=$(id);if(el.textContent!==String(s))el.textContent=s;}, validTicker=s=>/^[A-Z0-9.\-]{1,16}$/.test(s), symbol=id=>val(id).toUpperCase();let bars=[],dataLabel='',historyTicker='',quoteSeq=0;
// V5 research: one structural snapshot supplies the date-specific strike panel.
function dpRenderStrikeLevels(s){
 dpRenderLegacyStrikeLevels(s);
}

function page(p,remember=true){p=p==='journal'&&shell?'journal':'market';if(remember&&authorized&&activeUid){try{sessionStorage.setItem('dpWorkspace:'+activeUid,p)}catch{}}const watch=$('watchPanel');if(watch&&shell){const dest=p==='journal'?shell:$('v908MarketWatch');if(watch.parentElement!==dest)dest.append(watch);const open=p==='journal'?(typeof prefs.watchOpen==='boolean'?prefs.watchOpen:true):prefs.marketWatchOpen===true;document.documentElement.dataset.watch=open?'on':'off';syncEyes();}nav.querySelectorAll('button').forEach(b=>b.setAttribute('aria-selected',String(b.dataset.pro===p)));if(shell)shell.hidden=p!=='journal';app.hidden=p!=='market';app.querySelector('[data-page="market"]').hidden=p!=='market';syncWatchlistStream();renderWatchlist();if(p==='journal'){
  if(fiReady)earnStopAutoRefresh();
  syncCalendar();
  if(!dpFlushJournalRender())paintVisibleJournalLists();
  requestAnimationFrame(()=>window.dispatchEvent(new Event('resize')));
}else{
  if(p==='market'&&!$('earnPanel').hidden){scheduleEarningsLayout();if(fiReady){earnAutoRefresh();earnScheduleAutoRefresh();}}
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
// Daily candles only. Never reuse quotes, failed integrity checks, shadow
// recovery responses or a different account/feed. Lookups do not renew TTL.
const dpRecentDaily=new Map();
let dpRecentScope='';
function dpDailyEntry(scope,ticker,now){
 if(dpRecentScope!==scope){dpRecentDaily.clear();dpRecentScope=scope;}
 const entry=dpRecentDaily.get(ticker);
 if(!entry)return null;
 dpRecentDaily.delete(ticker);
 if(now<entry.at||now>=entry.until)return null;
 dpRecentDaily.set(ticker,entry);
 return entry.data;
}
function dpRememberDaily(scope,hist,feed,now){
 const at=Date.parse(hist.fetchedAt),source=String(hist.historySource).match(/^Alpaca (IEX|SIP)\b/i)?.[1];
 if(scope!==dpRecentScope||!Number.isFinite(at)||at>now||now-at>=120000||
    !source||source.toLowerCase()!==String(feed).toLowerCase()||
    !hist.bars?.length||hist.bars.length>1500||hist.mode==='shadow-history-v2')return;
 const {ticker,bars,historySource,provenance,fetchedAt,warnings}=hist;
 dpRecentDaily.delete(ticker);
 dpRecentDaily.set(ticker,{at:now,until:at+120000,data:{ticker,bars,historySource,provenance,fetchedAt,warnings}});
 if(dpRecentDaily.size>12)dpRecentDaily.delete(dpRecentDaily.keys().next().value);
}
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
 const feed=hasHistoryAccess?dpCredentials().feed:null;
 const scope=JSON.stringify([uid,gen,alpacaGen,feed]);
 const recent=dpDailyEntry(scope,t,Date.now());
 const initial=hasHistoryAccess&&old&&historyTicker===t&&Date.now()-Date.parse(old.fetchedAt)<120000?{...old,bars,historySource:old.historySource}:hasHistoryAccess?recent:null;
 let historyAudit=null,shadowHistoryResponse=initial?.shadowHistoryResponse??null;
 // Prioritize the history request when both routes share a backend.
 const historyRequest=hasHistoryAccess?dpResolveStructuralHistory(t,signal,active,loadHistory,initial,dpCredentials().feed,Date.now,(a,r)=>{historyAudit=a;if(r)shadowHistoryResponse=r;}):null;
 marketQuoteAbort?.abort();
 const quoteController=marketQuoteAbort=new AbortController(),quoteSignal=quoteController.signal;
 const cancelQuote=()=>quoteController.abort();
 signal?.addEventListener('abort',cancelQuote,{once:true});
 const quoteForSelection=async()=>{
  let q=dpSharedQuote(t);
  if(quoteRefresh&&(!q||!q.previousClose||(Date.now()-Date.parse(q.asOf)>60000&&dpQuoteRefreshSymbols?.has(t)))){
   await waitForSelectionQuotes(quoteRefresh,quoteSignal);
   if(!active()||quoteSignal.aborted)return;
   q=dpSharedQuote(t);
  }
  if(!q||Date.now()-Date.parse(q.asOf)>60000||!q.previousClose){
   const sent=Date.now(),epoch=finnEpoch;
   const flight={symbol:t,active:()=>epoch===finnEpoch&&active()&&!quoteSignal.aborted};
   dpSelectionFinnFlight=flight;
   try{
    const r=await dpMarket('finn-quotes',{symbols:[t]},quoteSignal);
    if(!active()||quoteSignal.aborted)return;
    dpPublishQuotes(r.quotes);
    const shared=dpSharedQuote(t),received=r.quotes?.[t],stamp=Date.parse(received?.asOf);
    q=shared||(received?{symbol:t,...received}:null);
    // Account/selection changes, invalid responses and failed requests must
    // not extend fallback cooldown. The accepted current quote needs its baseline.
    if(flight.active()&&received?.source==='Finnhub stock quote'&&
       (received.symbol==null||received.symbol===t)&&Number.isFinite(stamp)&&stamp<=Date.now()+1000&&
       Number.isFinite(received.price)&&received.price>0&&shared?.previousClose>0&&Date.parse(shared.asOf)>=stamp)
     finnPollAt.set(t,Math.max(finnPollAt.get(t)||0,sent));
   }catch{if(!active()||quoteSignal.aborted)return;}
   finally{if(dpSelectionFinnFlight===flight)dpSelectionFinnFlight=null;}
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
 if(historyRequest){try{const hist=await historyRequest;if(!active())throw Error('Selection changed.');if(hist.ticker!==t)throw Error('Historical ticker mismatch.');
 if(historyAudit?.ordinary==='passed'&&hist!==initial)dpRememberDaily(scope,hist,feed,Date.now());
 bars=Array.isArray(hist.bars)?hist.bars:[];historyTicker=bars.length?t:'';dataLabel=bars.length?t+' · '+hist.historySource:'';marketContext={...marketContext,company:company||null,quote:dpSharedQuote(t)||marketContext.quote,historySource:hist.historySource,provenance:hist.provenance??null,fetchedAt:hist.fetchedAt,warnings:hist.warnings||[],historyAudit,shadowHistoryResponse};setAlpaca(bars.length?'on':'error',bars.length?'Historical research data loaded':'No validated historical data');}catch(e){if(!active())throw e;bars=[];historyTicker='';dataLabel='';marketContext.historyAudit=historyAudit;marketContext.warnings=['Historical research unavailable.'+(Number.isInteger(e?.httpStatus)?' HTTP '+e.httpStatus+'.':'')];setAlpaca('error','Historical research unavailable');}}else{bars=[];historyTicker='';dataLabel='';marketContext.warnings=['Connect Alpaca for historical research.'];}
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
 if(old&&(old.status==='loading'||(Date.now()>=old.at&&Date.now()-old.at<(old.status==='error'?300000:1800000))))return old;
 const today=v909NYDay(),until=new Date(Date.parse(today)+90*86400000).toISOString().slice(0,10),controller=new AbortController(),entry={status:'loading',at:Date.now(),controller};
 cache.set(key,entry);
 if(cache.size>32){for(const [k,v] of cache){if(k!==key&&v.status!=='loading'){cache.delete(k);break;}}}
 entry.promise=Promise.resolve().then(()=>dpMarket('finn-earnings',{target:ticker,from:today,to:until},controller.signal)).then(result=>{
  if(result.ticker!==ticker||result.from!==today||result.to!==until)throw Error('Mismatched earnings request.');
  if(!Array.isArray(result.events))throw Error('Invalid earnings response.');
  const events=result.events;
  entry.events=events;
  entry.event=events.filter(e=>typeof e?.date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(e.date)&&Number.isFinite(Date.parse(e.date))&&e.date>=today&&e.date<=until).sort((a,b)=>a.date.localeCompare(b.date))[0];
  entry.status='ready';entry.at=Date.now();return entry.event;
 },err=>{throw err;}).catch(err=>{entry.status='error';entry.at=Date.now();throw err;});
 return entry;
}
function dpRenderHeaderEarnings(ticker){
 const host=$('dpHeaderEarnings');if(!host)return;
 host.hidden=!ticker;
 if(!ticker){host._earnKey='';return;}
 const show=(date,note,reserve=note)=>{txt('dpHeaderEarnDate',date);txt('dpHeaderEarnNoteText',note);const el=$('dpHeaderEarnNote');if(el.dataset.reserve!==reserve)el.dataset.reserve=reserve;};
 if(!authorized||!sameUser(activeUid)||!dpHasFinn()){host._earnKey='';show('Date unavailable','Connect Finnhub for dates');return;}
 if(!dpUpcomingReady){show('Date unavailable','');return;}
 const key=dpUpcomingKey(ticker),entry=dpUpcomingFor(ticker);
 const paint=()=>{
  if(!sameUser(activeUid)||dpUpcomingKey(ticker)!==key||val('paTarget').toUpperCase()!==ticker||host.hidden)return;
  const e=entry.event;
  if(entry.status==='loading')show('—','Checking date…');
  else if(entry.status==='error')show('Date unavailable','');
  else if(!e)show('Date unavailable','No date reported in next 90 days');
  else{const days=(Date.parse(e.date)-Date.parse(v909NYDay()))/86400000,parts=[days===0?'Today':days+' days',earnTiming[e.hour]].filter(Boolean);show(earnDate(e.date),[...parts,'Estimated'].join(' · '),[...parts,'Finnhub estimate'].join(' · '));}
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
 if(old&&now>=old.at&&now-old.at<old.ttl){dpValPaint(old.data);return;}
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
 if(w&&(w.uid!==job.uid||w.gen!==job.gen||w.alpacaGen!==job.alpacaGen||(w.busy&&(w.ticker!==job.input.ticker||w.history!==job.input.bars)))){dpAnalysisStop();w=null;}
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
 // Idle workers accept a replacement frozen dataset. Never carry a
 // pending job, or reuse a worker across account/credential generations.
 if(w.ticker!==job.input.ticker||w.history!==job.input.bars){
  w.rows=null;w.ticker=job.input.ticker;w.history=job.input.bars;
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
  const idle=dpAnalysisWorkerState;
  if(!idle||idle.busy||!sameUser(idle.uid)||idle.gen!==dpCredentialGeneration||
     idle.alpacaGen!==dpAlpacaGeneration||dpAnalysisWorkerDisabled)dpAnalysisStop();
  dpPaintSynchronous(input,now);return;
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

document.addEventListener('dpDashboardVisibility',()=>{if(!authorized){dpRecentDaily.clear();dpRecentScope='';dpAnalysisStop();++vaultEpoch;resetOptions();closeSuggestions();marketContext=null;bars=[];historyTicker='';dataLabel='';++quoteSeq;$('paTarget').value='';delete $('paTarget').dataset.resolved;$('dpRemember').checked=false;setAlpaca('off','Alpaca disconnected');renderWorkspace();}});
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
let arReferenceReady=false;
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
function arSyncOwner(){const uid=authorized?activeUid:null;if(uid!==arOwner){arOwner=uid;arReferenceReady=false;$('v122Model').value=arLoadModel(uid);arVerifiedModel='';arModelCost();v122Tab('tech');arHistoryStop();arLoadCache(uid);arRenderedTicker=null;arChecking=false;++arCheckEpoch;arKey='';arVerifiedKey='';arBusy=false;arGeneration++;arReport=null;arRequest=null;$('paClaudeKey').value='';$('v105RememberClaude').checked=false;arKeyStatus();$('arPanel').hidden=true;$('arContent').replaceChildren();txt('arMessage','');txt('arStamp','');txt('arUsage','');$('arSummary').hidden=true;$('arRun').disabled=false;$('arRun').removeAttribute('aria-busy');}return uid;}
window.dpResearchReset=arSyncOwner;
function arKeyStatus(){const verified=!!arKey&&arVerifiedKey===arKey&&arVerifiedModel===arModel();const message=arChecking?'Checking Claude model access…':verified?'Connected · '+arModelName(arModel())+' verified.':arKey?'Key configured · connect to verify model access.':'Not configured.';txt('dpClaudeStatus',message);const top=$('dpClaudeTop');top.dataset.state=arChecking?'busy':verified?'on':arKey?'configured':'off';$('dpClaudeConnect').disabled=arChecking||dpVaultBusy||dpVaultMode==='checking';$('v122Model').disabled=arBusy;top.title='Claude: '+message;top.setAttribute('aria-label',top.title);}
function arContext(){const ticker=val('paTarget').trim().toUpperCase(),{dte,expiration}=optionInputs();return {ticker,dte,expiration};}
// Research-only quote policy; never feed this into Shelf Lean or change stored levels.
function arValidatedQuote(q,ticker,now,feed=null){
 if(!q||q.cached||q.symbol!==ticker||!Number.isFinite(q.price)||q.price<=0||q.price>=1e9)return null;
 const source=q.source,stamp=Date.parse(q.asOf),age=now-stamp;
 if(!(feed?['iex','sip'].includes(feed)&&source===(feed==='sip'?'Alpaca SIP':'Alpaca IEX (single exchange)'):/^Finnhub stock (quote|trade)$/.test(source||''))||
    !Number.isFinite(stamp)||age<0)return null;
 const session=dpExchange.state(now);
 if(session.market==='unknown')return null;
 if(session.market==='regular'){
  if(age>120000||stamp<dpExchange.hours(session.day).open)return null;
 }else if(age>120000){
  const last=dpExchange.expectedCompleted(now,1)?.[0],close=last&&dpExchange.closeTime(last);
  // A recent last-session print may be used outside regular hours, not called live.
  if(!close||stamp<close-15*60000)return null;
 }
 return {symbol:ticker,price:q.price,asOf:new Date(stamp).toISOString(),source,session:session.market==='regular'?'regular':'last-reported'};
}
function arFinnQuote(ticker,now=Date.now()){
 return dpHasFinn()?arValidatedQuote(dpSharedQuote(ticker),ticker,now):null;
}
async function arAcquireReference(ticker,active){
 // Reuse the shared polling budget/backoff; no independent Finnhub request loop.
 if(dpHasFinn()){
  let timer;
  try{await Promise.race([refreshQuotes(true),new Promise(resolve=>{timer=setTimeout(resolve,8000);})]);}
  finally{clearTimeout(timer);}
 }
 if(!active())throw Error('Research selection or credentials changed.');
 const finn=arFinnQuote(ticker);if(finn)return finn;
 if(dpHasKeys()){
  const feed=dpCredentials().feed,controller=new AbortController(),timer=setTimeout(()=>controller.abort(),8000);
  try{
   const response=await dpMarket('quotes',{symbols:[ticker]},controller.signal);
   if(!active())throw Error('Research selection or credentials changed.');
   const newer=arFinnQuote(ticker);if(newer)return newer;
   const q=response.quotes?.[ticker];
   const fallback=arValidatedQuote(q&&{...q,symbol:q.symbol??ticker},ticker,Date.now(),feed);
   if(fallback)return fallback;
  }catch{}finally{clearTimeout(timer);}
 }
 if(!active())throw Error('Research selection or credentials changed.');
 throw Error('No recent timestamped Finnhub or Alpaca price. Research not started; try again when market data is available.');
}
function arReferenceMatches(result,quote){
 const echo=result?.referenceQuote;
 return result?.referenceStatus==='verified'&&echo?.symbol===quote.symbol&&echo.price===quote.price&&echo.asOf===quote.asOf&&echo.source===quote.source&&echo.session===quote.session&&
  result.report?.quote?.price===quote.price&&result.report.quote.asOf===quote.asOf&&(result.report.strikeLevels?.referencePrice==null||result.report.strikeLevels.referencePrice===quote.price);
}
function arDistanceText(edge,spot,side){
 if(!Number.isFinite(edge)||!Number.isFinite(spot)||spot<=0)return '—';
 const delta=(edge/spot-1)*100,wrong=(side==='support'||side==='put')?delta>=0:delta<=0;
 return (delta>0?'+':'')+delta.toFixed(2)+'%'+(wrong?(side==='put'||side==='call'?(delta===0?' · ATM':' · ITM'):' · crossed'):'');
}
function arDistanceNode(edge,spot,side,cls){
 const el=arE('small',arDistanceText(edge,spot,side),cls+' ar-live-distance');
 el._arDistance={edge,spot,side};return el;
}
function arUpdateLiveDistances(p){
 const ticker=p.snapshot.ticker,now=Date.now(),ref=p.result.referenceQuote??p.result.report.quote;
 let live=arFinnQuote(ticker,now);
 if(!live&&dpHasKeys()){
  const row=alpacaRows.get(ticker);
  if(row)live=arValidatedQuote({symbol:ticker,price:row.price,asOf:new Date(row.updatedAt).toISOString(),source:row.source},ticker,now,dpCredentials().feed);
 }
 // No new passive calls; if neither provider has an acceptable current quote,
 // retain original distances and clearly state that the current price is unavailable.
 const stale=live&&Number.isFinite(ref?.price)&&ref.price>0&&Math.abs(live.price/ref.price-1)>=.01;
 txt('arLive',live?(live.session==='regular'?'Current ':'Last reported ')+money(live.price)+' · '+live.source+' · '+dpStockTime.format(new Date(live.asOf))+(stale?' · Price moved ≥1%':'')+' · distances vs '+(live.session==='regular'?'current':'last reported'):'Current price unavailable · distances vs original reference');
 for(const el of $('arContent').querySelectorAll('.ar-live-distance')){
  const d=el._arDistance;if(!d)continue;
  const next=arDistanceText(d.edge,live?.price??d.spot,d.side);
  if(el.textContent!==next)el.textContent=next;
  // Crossing a saved level must never display the old favorable color.
  const wrong=live&&(d.side==='support'||d.side==='put'?d.edge>=live.price:d.edge<=live.price);
  el.classList.toggle('arWarn',!!wrong);
  if(d.side==='support'||d.side==='resistance'){
   el.classList.toggle('arBad',!wrong&&d.side==='support');
   el.classList.toggle('arGood',!wrong&&d.side==='resistance');
  }
 }
}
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
     group.append(arDistanceNode(edge,spot,side,side==='support'?'arBad':'arGood'));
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
   if(x!==null&&validSpot){cell.append(arDistanceNode(x,spot,side,'dp-sl-pct'));}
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
 const ref=result.referenceStatus==='verified'?result.referenceQuote:null,price=r.quote?.price;
 txt('arReference',ref?'Research-time price: '+money(ref.price)+' · '+ref.source+' · '+new Date(ref.asOf).toLocaleString()+(ref.session==='last-reported'?' · Last reported':''):Number.isFinite(price)&&price>0?'Claude reference price: '+money(price)+' · legacy estimate':'Claude estimates · reference price unavailable');
 $('arSummary').hidden=false;
}
function arDraw(){const host=$('arContent');host.replaceChildren();const p=arReport;if(!p){$('arSummary').hidden=true;return;}arHeaderRender(p);const {snapshot:s,result}=p,r=result.report;const modelDisplay=Array.isArray(r.displayLevels);const levels=modelDisplay?r.displayLevels.filter(z=>z&&typeof z==='object'&&Number.isFinite(z.low)&&Number.isFinite(z.high)&&0<z.low&&z.low<=z.high&&z.high<1e9&&['support','resistance'].includes(z.side)&&['Immediate','Intermediate','Intermediate 2','Major structural'].includes(z.tier)):Array.isArray(r.levels)?r.levels:[];const modelLabel=z=>'Claude estimate · '+(z.sourceLinked===true?'Source linked':'No verified source');const levelLink=(z,label)=>{if(!modelDisplay)return arLink(z.url,label);if(z.sourceLinked===true){const a=arLink(z.url,label);if(a.tagName==='A')return a;}return arE('span',label);};
 const evidence=arE('details',null,'arFold arEvidence');
 evidence.append(arE('summary','Data & Sources'));
 const meta=arE('div',null,'arPriceMeta');const q=r.quote;if(q){meta.append(arE('strong','Reference price: '+money(q.price)),arE('span','Market data time · '+(q.asOf||'Unavailable')+(q.description?' · '+q.description:''),'pro-note'),q.source?arE('span',q.source+' · provider reference','pro-note'):arLink(q.url,'Price source'));}else meta.append(arE('span','Independent quote unavailable','pro-note'));evidence.append(meta);
 if(Array.isArray(r.webQuoteEvidence)&&r.webQuoteEvidence.length){const web=arE('div',null,'arPriceMeta');web.append(arE('strong','Web quote evidence (not the research reference)'));for(const item of r.webQuoteEvidence)if(Number.isFinite(item?.price)&&item.price>0)web.append(arE('span',money(item.price)+' · '+(item.asOf||'Time unavailable'),'pro-note'),arLink(item.url,'Evidence'));evidence.append(web);}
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
 const digest=arE('section',null,'arDigest');digest.append(arE('h3','Market Digest'),arE('strong',r.headline||'Research summary','arHeadline'),arE('p',r.summary||'External summary unavailable.'));const news=arE('div',null,'arSection');news.append(arE('h3','Latest developments'));const unique=new Set();const dated=(r.news||[]).filter(n=>{const k=(n.headline||'').toLowerCase().replace(/\W/g,'');if(!k||unique.has(k))return false;unique.add(k);return true;}).sort((a,b)=>(Date.parse(b.publishedAt)||0)-(Date.parse(a.publishedAt)||0));for(const n of dated){const item=arE('div',null,'arNews');const dot=arE('span','●',n.impact==='Negative'?'arBad':n.impact==='Positive'?'arGood':'arWarn');const content=arE('div');content.append(arE('strong',n.headline),arE('small',arNewsTime(n.publishedAt,result.asOf)+(n.eventAt?' · Event '+n.eventAt:''),'pro-note'),arE('p',n.summary),arLink(n.url,(r.sources||[]).find(q=>q.url===n.url)?.title||undefined));item.append(dot,content);news.append(item);}if(!dated.length)news.append(arE('p',r.newsStatus==='None identified'?'No material recent news found in the returned research.':'Recent news unavailable.','pro-note'));digest.append(news);for(const [label,val,cls,icon] of [['Bullish factors',r.bullish,'arGood','↗'],['Bearish factors',r.bearish,'arBad','↘'],['What to watch',modelDisplay?(r.displayWatch??r.watch):r.watch,'','◎']])if(val){const item=arE('div',null,'arNews');const c=arE('div');c.append(arE('strong',label,cls),arE('p',val));item.append(arE('span',icon,cls),c);digest.append(item);}const ev=arE('div',null,'arSection');ev.append(arE('h3','Upcoming catalysts'));const today=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(result.asOf));const events=(r.catalysts||[]).filter(c=>/^\d{4}-\d{2}-\d{2}$/.test(c.date)&&c.date>=today).sort((a,b)=>a.date.localeCompare(b.date));for(const c of events){const x=arE('div',null,'arNews'),b=arE('div');b.append(arE('strong',c.headline),arE('small',c.date||'Date unverified','pro-note'),arE('p',c.summary),arLink(c.url));if(s.expiration&&/^\d{4}-\d{2}-\d{2}$/.test(c.date)&&c.date>=today&&c.date<=s.expiration)b.append(arE('small','Within selected DTE window','arWarn'));x.append(arE('span','◷'),b);ev.append(x);}if(!events.length)ev.append(arE('p','No sourced upcoming catalysts returned; not proof of no risk.','pro-note'));digest.append(ev);if(s.dte)digest.append(arE('h3','Expiration outlook · '+s.dte+' DTE'),arE('p',r.expiration||'External expiration risks unavailable.'));host.append(digest,evidence,priceEvidence);arUpdateLiveDistances(p);}
function arRefresh(){arSyncOwner();const c=arContext(),ticker=c.ticker,working=arBusy&&arRequest?.ticker===ticker;if(arRenderedTicker!==ticker){arRenderedTicker=ticker;arReport=null;$('arContent').replaceChildren();txt('arMessage','');txt('arStamp','');txt('arUsage','');$('arSummary').hidden=true;if(arReport)arDraw();if(working)txt('arMessage','Research in progress…');arHistoryWatch(arOwner,ticker);}arHistoryUI();const show=!!arReport||working;dpSetUI($('arPanel'),'hidden',v122Mode!=='research');dpSetUI($('v122Empty'),'hidden',show);dpSetUI($('v122ArHead'),'hidden',!show);const run=$('arRun'),host=$(arReport?'arSummaryTop':working?'v122ArHead':'v122Empty');if(run.parentElement!==host)host.append(run);const valid=/^[A-Z][A-Z0-9.\-]{0,14}$/.test(ticker);dpSetUI(run,'disabled',arBusy||arChecking||!valid);const hint=valid?'Research '+ticker+'.':'Select a stock to begin.';if($('v122EmptyHint').textContent!==hint)txt('v122EmptyHint',hint);dpSetUI($('v122EmptyHint'),'hidden',valid);const label=valid?'Research '+ticker:'Start Research';if($('arRunLabel').textContent!==label)txt('arRunLabel',label);dpSetUI($('arRun'),'title',arCache.has(ticker)?'Request updated research (paid); the saved report is available in Research History.':'Run one paid independent research request');const old=arReport?.snapshot;if(old&&show){const mins=Math.max(0,Math.floor((Date.now()-Date.parse(arReport.result.asOf))/60000)),changed=old.dte!==c.dte||old.expiration!==c.expiration,age=mins<60?mins+'m':mins<1440?Math.floor(mins/60)+'h':Math.floor(mins/1440)+'d';txt('arFresh','Saved · '+age+' old'+(changed?' · Expiration changed':'')+(mins>=15?' · May be outdated':'')+' · No automatic refresh.');}else txt('arFresh','');if(arReport&&v122Mode==='research')arUpdateLiveDistances(arReport);}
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
$('arRun').onclick=async()=>{const uid=arSyncOwner();if(!sameUser(uid)||arBusy||arChecking)return;if(!arKey||arVerifiedKey!==arKey||arVerifiedModel!==arModel()){v105SelectTab('Claude');if(!$('dpSettings').open)$('dpSettings').showModal();return;}if(!arReferenceReady){txt('arMessage','Reference synchronization backend unavailable. Reconnect Claude after the matching backend upgrade. No paid request sent.');return;}const context=arContext();if(!/^[A-Z][A-Z0-9.\-]{0,14}$/.test(context.ticker)){toast('Select or enter a valid ticker.');return;}if(!await arConfirmPaid(uid,context)||!sameUser(uid)||arBusy||arChecking)return;const snapshot={...context},generation=++arGeneration,requestKey=arKey,requestModel=arModel(),started=performance.now();arBusy=true;arRequest=snapshot;arRenderedTicker=snapshot.ticker;v122Tab('research');$('v122Empty').hidden=true;$('v122ArHead').hidden=false;$('v122Model').disabled=true;if(!arReport){$('arContent').replaceChildren();txt('arStamp','');txt('arUsage','');$('arSummary').hidden=true;}txt('arFresh','');txt('arMessage','Researching news and market evidence · one request…');$('arRun').disabled=true;$('arRun').setAttribute('aria-busy','true');
try{const fgen=dpCredentialGeneration,agen=dpAlpacaGeneration,active=()=>sameUser(uid)&&generation===arGeneration&&arKey===requestKey&&arModel()===requestModel&&fgen===dpCredentialGeneration&&agen===dpAlpacaGeneration&&JSON.stringify(arContext())===JSON.stringify(context);
 txt('arMessage','Checking latest market price…');const referenceQuote=await arAcquireReference(snapshot.ticker,active);
 if(!active())throw Error('Research selection or credentials changed.');
 txt('arMessage','Researching news and market evidence · one request…');const response=await dpApi('advanced-research',{method:'POST',body:JSON.stringify({...(requestKey===dpVaultMarker?{useSavedCredentials:true}:{claudeKey:requestKey}),model:requestModel,explicitResearch:true,context,referenceQuote})});const result=await response.json().catch(()=>null);if(!response.ok||!result?.report||result.model!==requestModel)throw Error(result?.error||'Research backend unavailable. Deploy matching backend.');if(!sameUser(uid)||generation!==arGeneration)return;if(!arReferenceMatches(result,referenceQuote))throw Error('Research returned an inconsistent reference price. Report not saved; no automatic retry.');if(arKey===requestKey&&arModel()===requestModel){arVerifiedKey=requestKey;arVerifiedModel=requestModel;arKeyStatus();}const p={snapshot,result,durationMs:performance.now()-started};const saved=await arStore(uid,p);if(!sameUser(uid)||generation!==arGeneration)return;if(arContext().ticker===snapshot.ticker){arReport=p;arDraw();txt('arMessage',(saved?'':'Report not saved to history. ')+(result.report.partial?'Partial report — sources preserved. No automatic retry.':''));}}catch(e){if(sameUser(uid)&&generation===arGeneration){if(arContext().ticker===snapshot.ticker)txt('arMessage',String(e.message||'Research unavailable').slice(0,240));}}finally{if(sameUser(uid)&&generation===arGeneration){arBusy=false;arRequest=null;$('v122Model').disabled=false;$('arRun').removeAttribute('aria-busy');arRefresh();}}};
async function arConnect(restored=false){const uid=arSyncOwner();if(!sameUser(uid)||arChecking)return;const saved=dpVaultUsing('claude'),k=saved?dpVaultMarker:$('paClaudeKey').value.trim();if(!/^[!-~]{12,512}$/.test(k)){txt('dpClaudeStatus','Enter a valid Claude API key.');return;}let arConnectError='';const epoch=++arCheckEpoch,model=arModel();arChecking=true;arReferenceReady=false;arKey=k;arVerifiedKey='';arKeyStatus();try{const res=await dpApi('claude-connect',{method:'POST',body:JSON.stringify({...(saved?{useSavedCredentials:true}:{claudeKey:k}),model})});const result=await res.json().catch(()=>null);if(!res.ok||!result?.connected||result.model!==model)throw Error(result?.error||'Claude connection unavailable. Deploy matching backend.');if(!sameUser(uid)||epoch!==arCheckEpoch||arKey!==k)return;arVerifiedKey=k;arVerifiedModel=model;arReferenceReady=result.referenceQuoteVersion===1;arChecking=false;arKeyStatus();if(!restored)await saveDevice('Claude');}catch(e){if(sameUser(uid)&&epoch===arCheckEpoch){arChecking=false;arVerifiedKey='';arKeyStatus();arConnectError=String(e.message||'Connection unavailable').slice(0,240);txt('dpClaudeStatus',arConnectError);}}finally{if(sameUser(uid)&&epoch===arCheckEpoch){arChecking=false;arKeyStatus();if(!arVerifiedKey)txt('dpClaudeStatus',arConnectError||'Connection not verified. Check API key, model access and backend.');}arRefresh();}}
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
const FI_AUTO_SUCCESS_MS=1800000,FI_AUTO_RECOVERY_MS=300000;
let earnRefreshTimer=null,earnLastAttempt=null,fiLastAttempt=null;

// DISPLAY ONLY. This panel never supplies values to Market Intelligence / Shelf Lean.
const fiCache=new Map();
let fiAutoAnnual=false,fiPeriodChoiceKey=null;
let fiFlight=null,fiData=null,fiDataKey='',fiEnabled=false,fiScope='',fiPeriod='quarterly',fiSeries='revenue',fiStatus='',fiParts={};
let fiReactionSeq=0,fiReactionKey='',fiReactionController=null,fiQuarterMemo=null;
let fiClassQuarterFlight=null;
let fiForeignFlight=null,fiForeignEvidence=null,fiForeignStatus='';
let fiForeignQuarterFlight=null,fiForeignQuarterEvidence=null,fiForeignQuarterStatus='';
const fiKeys={revenue:'Revenue',netIncome:'Net income',dilutedEps:'Diluted EPS',netMargin:'Net margin',pe:'P/E TTM',cash:'Cash',debt:'Total debt',fcf:'Free cash flow'};
let fiMetricNodes,fiHealthSnapshot=null,fiHealthMemo=null,fiChartSelection='';
function fiMetricNode(k){
 if(!fiMetricNodes)fiMetricNodes=new Map([...earnPanel.querySelectorAll('[data-fi-series]')].map(b=>[b.dataset.fiSeries,[b,b.querySelector('[data-fi-value]'),b.querySelector('[data-fi-basis]')]]));
 return fiMetricNodes.get(k);
}
function fiMetricSet(k,value,basis,source=''){
 const [,v,b]=fiMetricNode(k);if(v.textContent!==value)v.textContent=value;if(b.textContent!==basis)b.textContent=basis;
 if(v.title!==source)v.title=source;
}
function fiMetricKind(k){return k==='netMargin'?'pct':k==='pe'?'ratio':'money';}
function fiMetricExact(k,v){return !fiNum(v)?'N/A':k==='netMargin'?v.toFixed(4)+'%':k==='pe'?v.toFixed(2)+'×':fiExactFor(k,v);}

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
 fiClassQuarterFlight?.controller.abort();fiClassQuarterFlight=null;
 // The source table's optional EPS controls close over the current combined
 // data object. Rebuild those controls after teardown, even on a warm cache.
 if($('fiClassQuarterSelect'))$('earnSourceRows')._fiRenderParts=null;
 fiForeignFlight?.controller.abort();fiForeignFlight=null;fiForeignEvidence=null;fiForeignStatus='';fiForeignQuarterFlight?.controller.abort();fiForeignQuarterFlight=null;fiForeignQuarterEvidence=null;fiForeignQuarterStatus='';
 fiFlight?.controller.abort();fiFlight=null;fiData=null;fiDataKey='';fiStatus='';fiParts={};fiQuarterMemo=null;
 fiReactionController?.abort();fiReactionController=null;++fiReactionSeq;fiReactionKey='';
 if(reset){fiEnabled=false;fiCache.clear();fiScope='';fiHealthMemo=null;}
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
function earnRefreshKey(key=earnCurrent()){return key+'@'+v909NYDay();}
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
 fiMetricSet('pe',fiFmt(pe,'ratio'),peBasis?'Latest provider · '+peBasis:'Latest provider · N/A',peBasis?'Finnhub · '+peBasis:'No verified provider valuation');
 txt('fiTtmPeriod',ttm.end?'TTM reporting period ending '+ttm.end+fiPeriodNote('ttm'):'TTM reporting period unavailable');
 const freshness=fiData?.statementFreshness,latest=freshness?.latestPeriodicFiling;
 const older=Object.values(freshness?.sections||{}).some(e=>e?.status==='older_than_latest_periodic_filing');
 txt('fiFreshness',older&&latest?.end?'Older structured financial data · latest filed period '+latest.end+(latest.filed?' · filed '+latest.filed:''):'');
 fiEvidence($('fiFreshnessSources'),older?latest:null);
 const warning=['SPY','QQQ'].includes(t)&&!fiHasHistory(fiData)?'ETF · Corporate statements do not apply':fiData?.historySnapshot?'Saved SEC statements as of '+fiData.asOf+' · Newer filings may be missing':fiData?.identityVerified===false?'SEC issuer identity mismatch · financial values withheld':[$('fiFreshness').textContent,fiParts.core==='failed'?'Statements unavailable':fiParts.core==='partial'?'Statements partial':'',fiParts.filings==='scope'||fiData?.filingsIdentityMismatch?'Filing scope mismatch · affected data withheld':fiParts.filings==='failed'?'Filing details unavailable':''].filter(Boolean).join(' · ');
 const warn=$('fiMetricFreshness');if(warn.textContent!==warning)warn.textContent=warning;warn.hidden=!warning;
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
// Public filing supplements are bound to the reviewed issuer and filing set.
// They never replace a reported value or become inputs to valuation.
const fiReviewPins={
 ANT:'sha256-oGJ7Gmgxs3pcFWFdPvbdoL/5RmUQZTWaqQ8c84a38qE=',
 SPCX:'sha256-e9zj4EFK+dpXgyDuxLaPbNRHEayMH108ErkXIH52fJc=',
};
function fiReviewedCore(c,p){
 if(c?.source!=='SEC EDGAR'||c.identityVerified!==true||c.partial!==false||c.ticker!==p.ticker||
    !fiDateKey(c.asOf)||c.asOf<p.asOf||!Array.isArray(c.quarterly)||!Array.isArray(c.annual))return c;
 for(const key of ['latestPeriodicFiling','latestAnnualFiling']){
  const live=c.statementFreshness?.[key],review=p.freshness?.[key];
  if(['url','form','accession','filed','end'].some(k=>live?.[k]!==review?.[k]))return c;
 }
 if(!p.prospectus||c.annual.length||!c.filings?.some(f=>fiSecLink(f.url)&&new URL(f.url).pathname.startsWith('/Archives/edgar/data/'+p.cik+'/'))||
    (c.ticker==='ANT'&&(c.quarterly.length||c.statementFreshness))||
    c.quarterly.some(row=>p.quarterly.some(x=>x.end===row.end)))return c;
 return {...c,reviewHistory:{annual:p.annual,quarterly:p.quarterly},
   limitations:['IPO prospectus periods are presented as originally reported. Missing periods remain unavailable. No prospectus figures enter valuation or trailing totals.',...(c.limitations||[])]};
}
async function fiSupplement(c,signal){
 const integrity=fiReviewPins[c.ticker];
 if(typeof integrity!=='string'||c.partial!==false||c.identityVerified!==true||c.annual?.length)return c;
 try{
  return await fiBoundedSection(signal,4500,async child=>{
   const r=await fetch('assets/sec/'+c.ticker+'.json?v=20261224-1',{signal:child,credentials:'omit',integrity});
   if(!r.ok)return c;
   return fiReviewedCore(c,await r.json());
  });
 }catch{return c;}
}
function fiRows(){
 if(fiData?.identityVerified===false)return [];
 const expanded=fiPeriod==='quarterly'?(Array.isArray(fiData?.quarterly)?fiQuarterRows():undefined):fiData?.annual;
 if(Array.isArray(expanded))return expanded.concat(fiData?.reviewHistory?.[fiPeriod]||[]).filter(x=>x&&/^\d{4}-\d{2}-\d{2}$/.test(x.end)).slice().sort((a,b)=>a.end.localeCompare(b.end)).slice(fiPeriod==='annual'?-5:-8);
 if(fiPeriod==='annual')return [];
 const m=new Map();
 for(const key of ['revenue','netIncome','dilutedEps'])for(const row of (earnScopedData().sec?.quarterly?.[key]||[])) {
  if(!fiNum(row.value)||!/^\d{4}-\d{2}-\d{2}$/.test(row.end))continue;
  if(!m.has(row.end))m.set(row.end,{end:row.end}); m.get(row.end)[key]=row.value;
 }
 return [...m.values()].sort((a,b)=>a.end.localeCompare(b.end)).slice(-8);
}
const fiSVG=(tag,attrs={},label)=>{const n=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,String(v));if(label)n.textContent=label;return n;};
function fiPressed(b,pressed){const value=String(pressed);if(b.getAttribute('aria-pressed')!==value)b.setAttribute('aria-pressed',value);}
function fiSelectButtons(){for(const b of earnPanel.querySelectorAll('[data-fi-period]'))fiPressed(b,b.dataset.fiPeriod===fiPeriod);for(const b of earnPanel.querySelectorAll('[data-fi-series]'))fiPressed(b,b.dataset.fiSeries===fiSeries);}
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
// Presentation only. No new source selection, generic financial slots, or valuation history.
function fiPeriodMargin(r){
 if(fiData?.identityVerified!==true||!r?.provenance?.revenue||!r?.provenance?.netIncome||!fiNum(r.revenue)||r.revenue<=0||!fiNum(r.netIncome))return null;
 const value=r.netIncome/r.revenue*100;
 return fiNum(value)?value:null;
}
function fiPeriodMarginGrowth(r){
 const a=r.yoyComparisons?.revenue,b=r.yoyComparisons?.netIncome;
 if(!a||!b||!fiDateKey(a.priorEnd)||a.priorEnd!==b.priorEnd||a.current!==r.revenue||b.current!==r.netIncome||!fiNum(a.prior)||a.prior<=0||!fiNum(b.prior)||!['comparable','nonpositive_prior'].includes(b.status)||a.status!=='comparable')return '';
 const current=fiPeriodMargin(r),prior=b.prior/a.prior*100;
 if(!fiNum(current)||!fiNum(prior))return '';
 const change=current-prior;return ' · YoY margin '+(change>=0?'+':'')+change.toFixed(2)+' percentage points';
}
function fiBalanceView(){
 const h=fiHealthSnapshot;
 return fiData?.identityVerified===true&&h?.key===fiCurrent()&&h.health===fiData?.health&&fiDateKey(h.end)?h:null;
}
function fiHistoricalValue(r,k,h){
 if(k==='pe')return null; // Latest Finnhub P/E is not a historical period series.
 if(k==='cash'||k==='debt')return h?.end===r.end&&fiNum(h[k])?h[k]:null;
 if(k==='netMargin')return fiPeriodMargin(r);
 return fiNum(r[k])?r[k]:null;
}
function fiHistoricalEvidence(r,k,h){
 if(k==='cash'||k==='debt')return h?.end===r.end?h[k+'Source']:null;
 if(k==='netMargin')return [r.provenance?.revenue,r.provenance?.netIncome,r.yoyComparisons?.revenue?.priorProvenance,r.yoyComparisons?.netIncome?.priorProvenance];
 return [r.provenance?.[k],r.yoyComparisons?.[k]?.priorProvenance];
}
function fiHistoricalText(r,k,h){
 const v=fiHistoricalValue(r,k,h);
 const p=r.provenance?.[k],base=(r.start&&k!=='cash'&&k!=='debt'?r.start+' – ':'')+r.end+(r.filed?' · statement filed '+r.filed:'')+(typeof r.historicalBasis==='string'&&r.historicalBasis.trim()?' · '+r.historicalBasis.trim().slice(0,240):'');
 let note='';
 if(k==='pe')note=' · Historical valuation unavailable; the current provider ratio is not backdated.';
 else if(k==='cash'||k==='debt')note=h?.end===r.end&&fiNum(v)?' · '+(k==='cash'?h.cashBasis:h.debtBasis||'Reported debt'):' · Historical balance not present in verified data.';
 else if(k==='netMargin')note=fiNum(v)?' · Calculated from same-period reported net income and positive reported revenue'+fiPeriodMarginGrowth(r):' · Comparable revenue and net income unavailable.';
 else if(fiNum(v))note=(p?.method==='reported_earnings_exhibit'?' · reported earnings exhibit'+(p.facts?.[0]?.filed?' filed '+p.facts[0].filed:'')+' (as reported)'+(fiNum(p.originalCalculated)&&p.originalCalculated!==v?' · original derived '+fiExactFor(k,p.originalCalculated):''):p?.method&&p.method!=='reported'?' · calculated':'')+(p?.displayScope===fiQ4CommonScope?' · '+fiQ4CommonScope:'')+fiYoyText(r,k);
 return base+' · '+fiKeys[k]+': '+fiMetricExact(k,v)+note;
}
function fiDraw(){
 if(!fiLiveOK())return;
 fiSelectButtons();
 const rows=fiRows(),latest=rows.at(-1),h=fiBalanceView(),k=fiSeries,host=$('fiChart'),kind=fiMetricKind(k);
 const fiscal=fiPeriod==='annual'?'Fiscal year':'Quarter';
 for(const field of ['revenue','netIncome','dilutedEps','netMargin','fcf']){
  const value=latest?fiHistoricalValue(latest,field,h):null;
  const scope=field==='dilutedEps'&&latest?.provenance?.dilutedEps?.displayScope===fiQ4CommonScope?' · issuer common EPS':field==='revenue'&&fiData?.profile?.revenueBasis==='Net interest + noninterest income'?' · net revenue':'';
  const period=latest?fiscal+' · '+latest.end+scope:'No verified '+fiscal.toLowerCase();
  fiMetricSet(field,field==='dilutedEps'?fiMetricExact(field,value):fiFmt(value,fiMetricKind(field)),period,field==='netMargin'?'Same-period net income ÷ reported positive revenue':latest?.provenance?.[field]?.displayScope||'');
 }
 for(const field of ['cash','debt'])fiMetricSet(field,fiFmt(h?.[field]),h?'As of · '+h.end:'Balance unavailable',field==='cash'?h?.cashBasis||'':h?.debtBasis||'');
 txt('fiChartTitle',fiKeys[k]+' history');
 const basis=k==='pe'?'Latest provider valuation only · no verified historical series':k==='cash'||k==='debt'?'Latest verified balance only · gaps are N/A':k==='netMargin'?'Calculated from matched fiscal-period reported values · %':(fiData?.profile?.revenueBasis||(Array.isArray(fiData?.quarterly)?'Reported fiscal periods · USD':earnScopedData().sec?.quarterly?'Legacy SEC summary · period normalization not verified':'Reported financial periods · USD'))+fiPeriodNote(fiPeriod);
 txt('fiRevenueBasis',basis);
 if(fiSameRender(host,[fiCurrent(),fiPeriod,k,fiData?.identityVerified,fiData?.reviewHistory,fiData?.quarterly,fiData?.annual,fiData?.reportedQuarterlyEps?.length?fiData.reportedQuarterlyEps:null,fiData?.reportedQuarterlyFinancials,earnScopedData().sec?.quarterly,...(k==='cash'||k==='debt'?[h]:[])]))return;
 host.replaceChildren();fiChartSelection='';txt('fiChartDetail','');fiEvidence($('fiChartSources'),null);
 if(!rows.length){host.append(fiNode('p','N/A · No verified '+fiscal.toLowerCase()+' history available.','fi-muted'));return;}
 const values=rows.map(r=>fiHistoricalValue(r,k,h)),nums=values.filter(fiNum),hi=Math.max(0,...nums),lo=Math.min(0,...nums),span=hi-lo||1,left=57,top=17,bottom=122,w=548-left;
 const y=v=>top+(hi-v)*(bottom-top)/span;
 const svg=fiSVG('svg',{viewBox:'0 0 560 148',role:'group','aria-label':fiKeys[k]+' · '+fiPeriod+' · '+(kind==='pct'?'percentage':kind==='ratio'?'ratio':'USD')});
 if(nums.length)for(const v of fiAxisTicks(hi,lo,y))svg.append(fiSVG('line',{x1:left,x2:548,y1:y(v),y2:y(v),class:v===0?'fi-zero':'fi-gridline'}),fiSVG('text',{x:left-5,y:y(v)+3,'text-anchor':'end'},fiFmt(v,kind)));
 const step=w/rows.length,bw=Math.min(34,step*.58);
 rows.forEach((r,i)=>{
  const cx=left+step*(i+.5),v=values[i],detail=fiHistoricalText(r,k,h),g=fiSVG('g',{tabindex:0,role:'button','aria-pressed':'false','aria-label':detail});
  const show=()=>{if(fiChartSelection!==r.end){for(const b of svg.querySelectorAll('[aria-pressed=true]'))b.setAttribute('aria-pressed','false');g.setAttribute('aria-pressed','true');fiChartSelection=r.end;}txt('fiChartDetail',detail);fiEvidence($('fiChartSources'),fiHistoricalEvidence(r,k,h));};
  g.append(fiSVG('title',{},detail),fiSVG('rect',{x:cx-step/2+1,y:top,width:step-2,height:bottom-top+20,class:'fi-hit'}));
  if(fiNum(v)){
   g.append(fiSVG('rect',{x:cx-bw/2,y:Math.min(y(0),y(v)),width:bw,height:Math.max(1,Math.abs(y(v)-y(0))),rx:2,fill:v<0?'#cf6666':'#5696d8'}));
   g.append(fiSVG('text',{x:cx,y:v<0?Math.min(bottom+10,y(v)+10):Math.max(10,y(v)-4),'text-anchor':'middle',class:'fi-bar-value'},fiFmt(v,kind)));
  }
  else g.append(fiSVG('text',{x:cx,y:bottom-6,'text-anchor':'middle',class:'fi-missing'},'N/A'));
  g.append(fiSVG('text',{x:cx,y:142,'text-anchor':'middle'},fiPeriod==='annual'?r.end.slice(0,4):r.end.slice(2,7)));
  g.addEventListener('pointerenter',show);g.addEventListener('focus',show);g.addEventListener('click',show);g.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();show();}});
  svg.append(g);
 });
 host.append(svg);
 if(nums.length&&fiNum(values.at(-1))){
  const last=rows.at(-1);svg.querySelector('g[tabindex]:last-child')?.setAttribute('aria-pressed','true');fiChartSelection=last.end;
  txt('fiChartDetail',last.end+' · '+fiMetricExact(k,values.at(-1))+(k==='netMargin'?fiPeriodMarginGrowth(last):k==='cash'||k==='debt'||k==='pe'?'':fiYoyText(last,k))+' · Select a bar for sources.');
 }else txt('fiChartDetail',nums.length?'Latest period N/A · select a bar for exact value and source.':'N/A · No verified historical values for this metric; current or missing data are not projected backward.');
}
function fiStatementRows(){
 const host=$('fiStatementRows'),r=fiRows().at(-1);
 if(fiSameRender(host,[fiCurrent(),fiPeriod,r,fiData?.identityVerified]))return;
 const valid=fiData?.identityVerified===true&&r;
 const fields=[['revenue','Reported revenue'],['grossProfit','Gross profit'],['operatingIncome','Operating income'],['netIncome','Net income'],['dilutedEps','Diluted EPS'],['ocf','Operating cash flow'],['capex','Capital expenditure'],['fcf','Free cash flow']];
 const period=valid?(r.start?r.start+' – ':'')+r.end+(r.filed?' · filed '+r.filed:''):'N/A · No verified fiscal statement';
 // Derived Q4 rows may be new objects despite identical displayed values.
 // Source links retain their independent evidence update, even at equal amounts.
 const signature=JSON.stringify([fiCurrent(),fiPeriod,period,...fields.map(([key])=>valid&&fiNum(r[key])?r[key]:null)]);
 if(host._fiStatementSignature!==signature){
  host._fiStatementSignature=signature;
  txt('fiStatementPeriod',period);
  fiStatList(host,fields.map(([key,label])=>[label,valid&&fiNum(r[key])?fiMetricExact(key,r[key]):'N/A']));
 }
 fiEvidence($('fiStatementSources'),valid?fields.map(([key])=>r.provenance?.[key]):null);
}
function fiStatList(host,items){
 host.replaceChildren();for(const [label,value] of items){const row=fiNode('div',null,'fi-stat');row.append(fiNode('dt',label),fiNode('dd',value));host.append(row);}
}
// A filing-certified overlay returns a new object even for identical warm
// receipts. Keep only the latest receipt pair, scoped to this account/ticker.
function fiHealthOverlayCached(h,e){
 const key=fiCurrent(),m=fiHealthMemo;
 if(m?.key===key&&m.health===h&&m.evidence===e)return m.value;
 const value=fiHealthOverlay(h,e);
 fiHealthMemo={key,health:h,evidence:e,value};return value;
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
function fiParentEquity(h,e){
 if(!fiCurrentHealthProof(h,e)||h.debtEquity!==null||h.debtBasis!=='reported current debt + noncurrent long-term debt'||h.reportedBorrowingComponents||h.debtComponents!==undefined)return null;
 const redeemable=e.method==='same_filing_parent_permanent_equity_with_separate_redeemable_nci';
 if(redeemable?(e.accountingContext!=='permanent_equity_excluding_separately_reported_redeemable_nci'||e.basis!=="Parent permanent equity calculated as consolidated permanent stockholders' equity less corroborated permanent noncontrolling interest; separately reported redeemable noncontrolling interest reconciles total assets outside permanent equity. Debt ratio uses matching reported debt; not statutory capital."):(e.method!=='same_filing_parent_equity_minus_reported_nci'||e.basis!=="Parent equity calculated as consolidated stockholders' equity including noncontrolling interest minus the exact reported noncontrolling-interest component; rounded source amounts. Debt ratio uses matching reported current and noncurrent debt."||e.redeemableNci!==undefined||e.accountingContext!==undefined))return null;
 const a=fiData?.latestHealthEvidence;
 if(!a||a.status!=='supplemental_not_merged'||a.method!=='exact_latest_filing_balance_sheet'||!['ticker','issuerCik','end','filed','accession','source','sourceSHA256'].every(k=>a[k]===e[k]))return null;
 const tot='StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest',temp='RedeemableNoncontrollingInterestEquityCarryingAmount',tags=['Assets','Liabilities','LiabilitiesAndStockholdersEquity','DebtCurrent','LongTermDebtNoncurrent','MinorityInterest',tot,...(redeemable?[temp]:[])],f=e.facts;
 const id=v=>typeof v==='string'&&/^[A-Za-z_][A-Za-z0-9_.-]{0,200}$/.test(v),amount=v=>Number.isSafeInteger(v)&&v>=0;
 const proof=(x,k)=>x?.tag===k&&x.unit==='USD'&&amount(x.value)&&id(x.contextRef)&&id(x.factId)&&typeof x.decimals==='string'&&/^(?:INF|-?[0-9]{1,2})$/.test(x.decimals);
 if(!f||Object.keys(f).length!==tags.length+1||!tags.every(k=>proof(f[k],k))||!proof(f.nci,tot)||typeof e.axis?.namespace!=='string'||!/^https?:\/\/fasb\.org\/us-gaap\/[0-9]{4}$/.test(e.axis.namespace)||e.axis.name!=='StatementEquityComponentsAxis'||e.axis.member!=='NoncontrollingInterestMember')return null;
 const v=k=>f[k].value,ctx=f[tot].contextRef,d=f[tot].decimals;
 if(tags.some(k=>f[k].contextRef!==ctx||f[k].decimals!==d)||f.nci.contextRef===ctx||f.nci.decimals!==d||new Set(Object.values(f).map(x=>x.factId)).size!==tags.length+1||v('Assets')!==v('LiabilitiesAndStockholdersEquity')||v('Assets')!==v('Liabilities')+v(tot)+(redeemable?v(temp):0)||v('MinorityInterest')!==v('nci')||(redeemable&&(!(v(temp)>0)||e.redeemableNci!==v(temp))))return null;
 const p=h.provenance,match=(field,tag)=>p?.[field]?.tag===tag&&p[field].accession===e.accession&&p[field].end===e.end&&p[field].filed===e.filed&&fiSourceInAccession(p[field].url,e.issuerCik,e.accession);
 const parent=v(tot)-v('nci'),debt=v('DebtCurrent')+v('LongTermDebtNoncurrent');
 if(!match('debtCurrent','DebtCurrent')||!match('debtNoncurrent','LongTermDebtNoncurrent')||!(parent>0)||parent!==e.parentEquity||debt>v('Liabilities')||debt!==e.debt||h.debt!==debt||e.debtEquity!==debt/parent)return null;
 return {ratio:debt/parent,parent,source:e.source,note:redeemable?'Debt / permanent parent equity (book), excluding separately classified redeemable noncontrolling interest; not statutory capital. Parent equity '+fiFmt(parent)+'.':'Debt / equity calculated from same-filing total shareholders’ equity less corroborated noncontrolling interest. Parent equity '+fiFmt(parent)+'.'};
}
function fiCashNoteNet(h,note,e){
 if(!note||!fiCurrentHealthProof(h,e)||h.cash!==null||h.netCash!==null||e.method!=='cash_note_same_filing_total_debt'||e.basis!=='As-reported cash excluding restricted cash minus direct consolidated reported debt. Amounts as reported; not issuer-defined net debt or cash plus investments.')return null;
 const n=fiData?.cashNoteEvidence,a=fiData?.latestHealthEvidence;
 if(!n||!a||!['ticker','issuerCik','end','filed','accession','source','sourceSHA256'].every(k=>n[k]===e[k]&&a[k]===e[k]))return null;
 const p=h.provenance?.debtTotal,d=e.debt;
 const tags=['DebtCurrentAndNoncurrent','DebtLongtermAndShorttermCombinedAmount','LongTermDebtAndShortTermDebt','LongTermDebtAndCapitalLeaseObligationsIncludingCurrentMaturities'];
 const basis=d?.tag===tags[3]?'reported debt including finance leases':'reported total debt';
 if(!d||!tags.includes(d.tag)||d.unit!=='USD'||!Number.isSafeInteger(d.value)||d.value<0||d.value!==h.debt||h.debtBasis!==basis||h.debtComponents!==undefined||h.reportedBorrowingComponents||p?.tag!==d.tag||p.accession!==e.accession||p.end!==e.end||p.filed!==e.filed||!fiSourceInAccession(p.url,e.issuerCik,e.accession)||
   !n.facts?.length||n.facts.some(x=>x.contextRef!==d.contextRef||x.decimals!==d.decimals||x.factId===d.factId)||typeof d.factId!=='string'||!/^[A-Za-z_][A-Za-z0-9_.-]{0,200}$/.test(d.factId)||e.cash!==note.cash||!Number.isSafeInteger(e.netCash)||e.netCash!==note.cash-d.value)return null;
 return {cash:note.cash,net:e.netCash,source:e.source,note:'Cash and equivalents from reported reconciliation note, excluding restricted cash; net cash calculated by subtracting same-filing '+basis+'.'};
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
function fiSectorStatement(e){
 const d=fiData,h=d?.health;
 if(!fiCurrentHealthProof(h,e)||e.method!=='same_filing_sector_statement_balance_lines'||e.sectorScope!=='bank'||typeof e.embeddedCalculation!=='boolean'||typeof d.profile?.industry!=='string'||!/bank/i.test(d.profile.industry)||h.cash!==null||d.sectorBalanceEvidence)return null;
 if(e.basis!=='Direct sector-specific reported balance sheet lines, not generic corporate cash, comprehensive debt, net cash, current ratio, or leverage. Bank deposits at other banks are assets, not customer deposits; insurer cash is literal reported cash.')return null;
 const stem=e.source.slice(0,-8),lab=e.labelsUrl,calc=e.calculationUrl,emb=e.embeddedCalculation,sha=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v),link=u=>typeof u==='string'&&fiSourceInAccession(u,e.issuerCik,e.accession);
 if(lab!==stem+(emb?'.xsd':'_lab.xml')||calc!==stem+(emb?'.xsd':'_cal.xml')||!link(lab)||!link(calc)||!sha(e.labelsSHA256)||!sha(e.calculationSHA256)||emb&&e.labelsSHA256!==e.calculationSHA256||typeof e.calculationRole!=='string'||e.calculationRole.length>256||!/^https?:\/\/[A-Za-z0-9.-]+\/(?:[A-Za-z0-9_.-]+\/)*(?:Role_Statement)?(?:Consolidated|CondensedConsolidated)(?:BalanceSheets?|Statements?ofFinancialPosition|Statements?ofCondition)(?:Unaudited)?$/i.test(e.calculationRole))return null;
 const fields=e.fields,bounds=e.bounds,actual=e.calculationWitnesses,amount=v=>Number.isSafeInteger(v)&&v>=0,id=v=>typeof v==='string'&&/^[A-Za-z_][A-Za-z0-9_.-]{0,200}$/.test(v);
 const facts=[],expected=[],rows=[];
 const fact=(v,tag)=>v?.tag===tag&&v.unit==='USD'&&amount(v.value)&&id(v.contextRef)&&id(v.factId)&&typeof v.decimals==='string'&&/^(?:INF|-?[0-9]{1,2})$/.test(v.decimals)&&typeof v.namespace==='string'&&/^https?:\/\/fasb\.org\/us-gaap\/[0-9]{4}$/.test(v.namespace);
 if(!fields||typeof fields!=='object'||Array.isArray(fields)||!Object.keys(fields).length||Object.keys(fields).some(k=>!['liquidity','funding'].includes(k))||!fact(bounds?.Assets,'Assets')||!fact(bounds?.Liabilities,'Liabilities')||!Array.isArray(actual)||actual.length<2||actual.length>5)return null;
 facts.push(bounds.Assets,bounds.Liabilities);
 const arc=(parent,child)=>expected.push({parent,child,weight:1});
 const allowed={
  CashAndDueFromBanks:/^Cash and due from banks(?: \(including segregated cash and other deposits\))?$/i,
  InterestBearingDepositsInBanks:/^(?:Interest-bearing deposits with the Federal Reserve, non-U\.S\. central banks and other banks|Deposits with banks|Interest-bearing deposits in banks and other financial institutions)$/i,
  OtherShortTermBorrowings:/^Short-term borrowings(?: \(includes \$[0-9,]+ and \$[0-9,]+ (?:of non-recourse short-term borrowings|measured at fair value)\))?$/i,
  ShortTermBorrowings:/^Short-term borrowings(?: \(included \$[0-9,]+ and \$[0-9,]+ at fair value\))?$/i,
  LongTermDebt:/^Long-term debt(?: \(includes \$[0-9,]+ and \$[0-9,]+ measured at fair value\))?$/i,
  LongTermDebtAndCapitalLeaseObligationsIncludingCurrentMaturities:/^Long-term debt(?: \(included \$[0-9,]+ and \$[0-9,]+ at fair value\))?$/i
 };
 const item=(x,tags,parent)=>{
  const t=x?.fact?.tag;
  if(!tags.includes(t)||!fact(x.fact,t)||x.parent!==parent||typeof x.label!=='string'||!allowed[t].test(x.label)||x.fact.value>bounds[parent].value||x.fact.contextRef!==bounds[parent].contextRef||x.fact.decimals!==bounds[parent].decimals)return false;
  facts.push(x.fact);return true;
 };
 const a=fields.liquidity,g=fields.funding,aggTag='CashCashEquivalentsRestrictedCashAndRestrictedCashEquivalents';
 if(a!==undefined){
  if(a?.method!=='reported_bank_cash_and_bank_deposit_lines'||!Array.isArray(a.items)||a.items.length!==2||!item(a.items[0],['CashAndDueFromBanks'],'Assets')||!item(a.items[1],['InterestBearingDepositsInBanks'],'Assets')||!fact(a.aggregate,aggTag)||a.aggregate.contextRef!==bounds.Assets.contextRef||a.aggregate.decimals!==bounds.Assets.decimals||a.items[0].fact.value+a.items[1].fact.value!==a.aggregate.value)return null;
  facts.push(a.aggregate);
  const direct=a.items.every(x=>actual.some(v=>v?.parent==='Assets'&&v.child===x.fact.tag&&v.weight===1));
  if(direct){for(const x of a.items)arc('Assets',x.fact.tag);}
  else{for(const x of a.items)arc(aggTag,x.fact.tag);arc('Assets',aggTag);}
  rows.push(['Cash and due from banks',a.items[0].fact.value],['Deposits with banks (asset)',a.items[1].fact.value]);
 }
 if(g!==undefined){
  if(g?.method!=='reported_bank_short_and_long_borrowing_lines'||!Array.isArray(g.items)||g.items.length!==2||!item(g.items[0],['ShortTermBorrowings','OtherShortTermBorrowings'],'Liabilities')||!item(g.items[1],['LongTermDebt','LongTermDebtAndCapitalLeaseObligationsIncludingCurrentMaturities'],'Liabilities')||g.items[0].fact.value+g.items[1].fact.value>bounds.Liabilities.value)return null;
  for(const x of g.items)arc('Liabilities',x.fact.tag);
  rows.push(['Reported short-term borrowings',g.items[0].fact.value]);
  const lt=g.items[1].fact,p=h.provenance?.debtTotal||h.provenance?.longTermDebtTotal;
  const duplicate=(h.debt===lt.value||h.reportedLongTermDebt===lt.value)&&p?.tag===lt.tag&&p.end===e.end&&p.filed===e.filed&&p.accession===e.accession&&link(p.url);
  if(!duplicate)rows.push(['Reported long-term debt',lt.value]);
 }
 if(!rows.length||!facts.every(x=>x.contextRef===facts[0].contextRef&&x.decimals===facts[0].decimals)||new Set(facts.map(x=>x.factId)).size!==facts.length||actual.length!==expected.length||!expected.every(x=>actual.filter(y=>y?.parent===x.parent&&y.child===x.child&&y.weight===1).length===1))return null;
 return {heading:'Reported bank balance-sheet components',end:e.end,filed:e.filed,source:e.source,labelsSource:lab,calculationSource:calc,scope:'separate from generic health and TTM.',rows,note:'Due-from-banks and deposits with banks are reported banking assets; these reconcile to restricted-inclusive cash where provided. Borrowing lines exclude customer deposits, repos and other liabilities; no generic cash, total debt or leverage inference.'};
}
function fiSectorHealth(){
 const host=$('fiSectorHealth'),d=fiData,e=d?.sectorBalanceEvidence,b=d?.balanceScopeEvidence,s=d?.sectorStatementEvidence;if(!host)return;
 const keys=[fiCurrent(),e,d?.identityVerified,d?.partial,d?.health?.end,d?.statementFreshness,d?.issuerSecurity,d?.latestHealthEvidence];
 if(b)keys.push(b,d.health,d.profile,d.cashReconciliationEvidence,d.cashNoteEvidence,d.parentEquityEvidence,d.cashNoteDebtEvidence,d.recognizedBorrowingEvidence,d.longTermCarryingEvidence);
 if(s)keys.push(s,d.health,d.profile);
 if(fiSameRender(host,keys))return;
 host.replaceChildren();host.hidden=true;
 const proof=fiSectorBalance(e)||fiBalanceScope(b)||fiSectorStatement(s);if(!proof)return;
 host.hidden=false;
 const rows=fiNode('dl');fiStatList(rows,proof.rows.map(([label,value,kind])=>[label,fiFmt(value,kind)]));
 host.append(fiNode('strong',proof.heading+' · '+proof.end),fiNode('small','10-Q filed '+proof.filed+' · USD · '+(proof.scope||'not merged with historical health or TTM.')),rows,fiNode('small',proof.note),arLink(proof.source,'Official SEC filing'));
 if(proof.labelsSource)host.append(arLink(proof.labelsSource,proof.labelsSource===proof.calculationSource?'Official SEC label/calculation schema':'Official SEC label linkbase'));
 if(proof.calculationSource&&proof.calculationSource!==proof.labelsSource)host.append(arLink(proof.calculationSource,'Official SEC calculation linkbase'));
}
function fiProfit(){
 const t=fiData?.ttm||{},h=fiData?.health||{},host=$('fiMargins');
 if(fiSameRender(host,[fiCurrent(),fiData?.ttm,fiData?.health,fiData?.statementFreshness,fiData?.identityVerified,fiData?.recognizedBorrowingEvidence,fiData?.reportedRevenueLessCostEvidence,fiData?.cashReconciliationEvidence,fiData?.cashNoteEvidence,fiData?.parentEquityEvidence,fiData?.cashNoteDebtEvidence,fiData?.issuerSecurity,fiData?.longTermCarryingEvidence,fiData?.latestHealthEvidence]))return;host.replaceChildren();
 const recognized=fiRecognizedBorrowing(h,fiData?.recognizedBorrowingEvidence),borrowing=fiReportedBorrowing(h),requiresBasis=h.debtComponents!==undefined,lease=requiresBasis?fiLeaseDebt(h):null;
 const scopedDebt=fiLongTermCarrying(h,fiData?.longTermCarryingEvidence);
 const priorCash=fiCashReconciliation(h,fiData?.cashReconciliationEvidence),noteCash=fiCashNote(h,fiData?.cashNoteEvidence);
 const reconciledCash=priorCash&&noteCash&&priorCash.cash!==noteCash.cash?null:priorCash||noteCash;
 const parentEquity=fiParentEquity(h,fiData?.parentEquityEvidence),sourceNet=fiCashNoteNet(h,noteCash,fiData?.cashNoteDebtEvidence);
 const debt=recognized?.debt??(requiresBasis&&!lease?null:h.debt),net=recognized?.net??(sourceNet?.net??(borrowing||requiresBasis&&!lease?.cash?null:h.netCash)),ratio=recognized?.ratio??(parentEquity?.ratio??(borrowing||requiresBasis&&!lease?.equity?null:h.debtEquity));
 fiHealthSnapshot={key:fiCurrent(),health:fiData?.health,end:h.end,filed:h.filed,cash:sourceNet?.cash??h.cash,debt,cashSource:sourceNet?{url:sourceNet.source}:h.provenance?.cash,debtSource:[recognized?{url:recognized.source}:null,lease?.components,h.carryingDebtEvidence,h.provenance],debtBasis:recognized?.note??lease?.note??(fiNum(debt)&&h.debtBasis?h.debtBasis:''),cashBasis:sourceNet?'Reported cash note':'Reported cash and equivalents'};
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
 fiStatList($('fiHealth'),[[sourceNet?'Cash & equivalents (reported note)':'Cash & equivalents',fiFmt(sourceNet?.cash??h.cash)],[recognized||h.carryingDebtEvidence?.method==='same_filing_full_balance_identity_reported_carrying_debt'?'Reported debt (carrying amount)':lease?'Debt incl. capital leases':typeof h.debtBasis==='string'&&/financ(e|ing) leases/i.test(h.debtBasis)?'Debt incl. finance leases':'Total debt',fiFmt(debt)],[sourceNet?'Net cash / (debt) (calculated)':'Net cash / (debt)',fiFmt(net)],['Current ratio',fiFmt(h.currentRatio,'ratio')],[parentEquity?'Debt / equity (calculated)':'Debt / equity',fiFmt(ratio,'ratio')],...(borrowing?[['Reported borrowing components',fiFmt(borrowing.value)]]:!fiNum(h.debt)&&fiNum(h.reportedLongTermDebt)?[['Reported long-term debt (as tagged)',fiFmt(h.reportedLongTermDebt)]]:[]),...(scopedDebt?[[scopedDebt.label,fiFmt(scopedDebt.amount)]]:[]),...(reconciledCash&&!sourceNet?[[reconciledCash.note?'Cash excl. restricted (reported note)':'Cash excl. restricted (reconciled)',fiFmt(reconciledCash.cash)]]:[])]);
 if(reconciledCash&&!sourceNet)$('fiHealth').lastChild.title=reconciledCash.note||'Calculated from reported cash less restricted cash and independently matched to the sum of reported operating groups. Not a net cash or debt measure.';
 if(borrowing)txt('fiDebtBasis','Commercial paper plus reported current and noncurrent term debt. Not a comprehensive debt total; other borrowing and separately reported leases excluded.');
 else if(!recognized&&!fiNum(h.debt)&&fiNum(h.reportedLongTermDebt))txt('fiDebtBasis','Carrying basis and inclusion of current maturities not independently verified. Total debt, net cash and debt/equity remain N/A.');
 if(scopedDebt)txt('fiDebtBasis',scopedDebt.note);
 if(parentEquity||sourceNet)txt('fiDebtBasis',[$('fiDebtBasis').textContent,parentEquity?.note,sourceNet?.note].filter(Boolean).join(' '));
 if(reconciledCash&&!sourceNet)txt('fiDebtBasis',[$('fiDebtBasis').textContent,reconciledCash.note||'Cash was reconciled from reported amounts less restricted cash and independently matched to the reported operating-group sum.'].filter(Boolean).join(' '));
 fiEvidence($('fiHealthSources'),[parentEquity?{url:parentEquity.source}:null,sourceNet?{url:sourceNet.source}:null,scopedDebt?{url:scopedDebt.source}:null,reconciledCash?{url:reconciledCash.source}:null,recognized?{url:recognized.source}:null,lease?.components,borrowing?.components,borrowing?.termDebtCorroboration,h.carryingDebtEvidence,h.provenance,!borrowing&&!fiNum(h.debt)?h.reportedLongTermDebtProvenance:null]);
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
function fiNativeReportedShareProof(row,a){
 const p=row.reportedShareProof,f=row.fields,n=f.consolidatedNetIncome,e=f.issuerReportedDilutedEps;
 if(p===undefined)return n==null&&e==null;
 if(a.accountingBasis!=='issuer reported IFRS'||row.reportingScope!==undefined||f.netIncomeAttributableToParent!=null||f.ordinaryDilutedEps!=null||!p||p.scope!=='issuer reported consolidated IFRS profit and diluted EPS per reported share; no parent or ADR inference'||p.noteConcept!=='EarningsPerShareExplanatory'||typeof p.noteContext!=='string'||!/^[A-Za-z0-9_.:-]{1,100}$/.test(p.noteContext)||p.currency!==a.currency||p.year!==Number(row.end.slice(0,4))||row.start!==`${p.year}-01-01`||row.end!==`${p.year}-12-31`)return false;
 if(!n||!e||n.concepts?.length!==1||n.concepts[0]!=='ProfitLoss'||e.concepts?.length!==1||e.concepts[0]!=='DilutedEarningsLossPerShare'||n.value!==p.netProfit||e.value!==p.reportedDilutedEps||n.unit!==a.currency||e.unit!==a.currency+'/share')return false;
 if(![p.netProfit,p.basicShares,p.dilutiveShares,p.dilutedShares].every(Number.isSafeInteger)||p.basicShares<=0||p.dilutiveShares<0||p.dilutedShares!==p.basicShares+p.dilutiveShares||!Number.isSafeInteger(p.decimalPlaces)||p.decimalPlaces<2||p.decimalPlaces>6||!fiNum(p.reportedDilutedEps))return false;
 const num=x=>typeof x==='string'&&x.length<30&&/^-?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,6})?$/.test(x)?Number(x.replace(/,/g,'')):NaN;
 if(!p.raw||typeof p.raw.eps!=='string'||p.raw.eps.split('.')[1]?.length!==p.decimalPlaces||num(p.raw.eps)!==p.reportedDilutedEps)return false;
 const pairs=[['profit','netProfit'],['basic','basicShares'],['dilution','dilutiveShares'],['diluted','dilutedShares']];
 if(!pairs.every(([k,v])=>Math.abs(num(p.raw[k])*1e6-p[v])<1e-5))return false;
 return Math.abs(p.netProfit/p.dilutedShares-p.reportedDilutedEps)<=.5*10**(-p.decimalPlaces)+1e-9;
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
  if(!['revenue','netIncomeAttributableToParent','ordinaryDilutedEps','consolidatedNetIncome','issuerReportedDilutedEps'].some(k=>fiNum(row.fields[k]?.value))||!fiNativeReportedShareProof(row,a))return null;
  for(const k of ['revenue','netIncomeAttributableToParent','ordinaryDilutedEps','grossProfit','operatingIncome','ocf','capex','consolidatedNetIncome','issuerReportedDilutedEps']){
   const fact=row.fields[k],unit=a.currency+(['ordinaryDilutedEps','issuerReportedDilutedEps'].includes(k)?'/share':'');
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
 button.disabled=!!pending||!!fiForeignQuarterFlight||!!a||['loading','queued'].includes(fiParts.filings);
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
  const items=[['revenue',scope?'Revenue · continuing operations':'Revenue'],['netIncomeAttributableToParent',scope?'Net income attributable to parent · total':'Net income attributable to parent']];
  if(row.reportedShareProof)items.push(['consolidatedNetIncome','Consolidated net income · total'],['issuerReportedDilutedEps','Diluted EPS · issuer-reported share'],['grossProfit','Reported gross profit'],['operatingIncome','Reported operating income'],['ocf','Reported operating cash flow'],['capex','Reported PP&E purchases']);
  else items.push(['ordinaryDilutedEps','Diluted EPS · ordinary share']);
  for(const [key,label] of items){
   const value=row.fields[key]?.value,eps=['ordinaryDilutedEps','issuerReportedDilutedEps'].includes(key);
   const shown=fiNum(value)?a.currency+' '+value.toLocaleString(undefined,eps?{minimumFractionDigits:2,maximumFractionDigits:6}:{notation:'compact',maximumFractionDigits:2}):'N/A';
   const title=fiNum(value)?a.currency+' '+value.toLocaleString(undefined,{maximumFractionDigits:8})+(eps?(key==='issuerReportedDilutedEps'?' per reported share':' per ordinary share'):''):undefined;
   cells.append(fiKpi(label,shown,title));
  }
  output.append(cells);
  if(row.reportedShareProof)output.append(fiNode('small','Consolidated profit and reported diluted share count reconcile with the official EPS note. Parent allocation and ADR basis are not inferred.'));
 }
 const fields=a.annual[0].fields;
 const reported=fiNode('div',null,'fi-overview');
 for(const [name,label] of [['grossProfit','Reported gross profit'],['operatingIncome','Reported operating income'],['ocf','Reported operating cash flow'],['capex','Reported PP&E purchases']]){
  const value=fields[name]?.value;
  reported.append(fiKpi(label,fiNum(value)?a.currency+' '+value.toLocaleString(undefined,{notation:'compact',maximumFractionDigits:2}):'N/A',
   fiNum(value)?a.currency+' '+value.toLocaleString(undefined,{maximumFractionDigits:8}):undefined));
 }
 if(!a.annual[0].reportedShareProof&&['grossProfit','operatingIncome','ocf','capex'].some(k=>fiNum(fields[k]?.value)))output.append(fiNode('div','Latest fiscal year · Reported amounts','fi-muted'),reported);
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
 if(!core||fiForeignFlight||fiForeignQuarterFlight||fiForeignEvidence?.core===core||['loading','queued'].includes(fiParts.filings)){fiForeignRender();return;}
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
 finally{if(fiForeignFlight===flight){fiForeignFlight=null;fiForeignRender();fiForeignQuarterRender();}}
};

function fiForeignQuarterChoices(core){
 const l=core?.statementFreshness?.latestAnnualFiling,match=typeof l?.url==='string'&&l.url.match(/^https:\/\/www\.sec\.gov\/Archives\/edgar\/data\/(\d+)\/\d{18}\//);
 const source=Array.isArray(fiData?.foreignQuarterSelections)?fiData.foreignQuarterSelections:fiData?.filings;
 if(!match||!Array.isArray(source)||fiData?.ticker!==core.ticker||fiData?.identityVerified!==true)return [];
 const cik=Number(match[1]),choices=[];
 for(const f of source.slice(0,80)){
  if(f?.form!=='6-K'||!fiDateKey(f.reportDate)||!fiDateKey(f.date)||f.reportDate>f.date||f.date>v909NYDay()||!fiSecLink(f.url))continue;
  const a=f.url.match(/^https:\/\/www\.sec\.gov\/Archives\/edgar\/data\/(\d+)\/(\d{10})(\d{2})(\d{6})\/[A-Za-z0-9_.-]+\.(?:htm|html)$/i);
  if(!a||Number(a[1])!==cik)continue;
  const accession=a.slice(2,5).join('-');
  choices.push({accession,reportDate:f.reportDate,filed:f.date,url:f.url,cik,filename:f.url.split('/').at(-1)});
 }
 return choices.filter((x,_,all)=>all.filter(y=>y.accession===x.accession).length===1).slice(0,80);
}
function fiForeignQuarterVerified(j,core,choice){
 const e=j?.foreignQuarterEvidence,q=e?.quarter;
 if(j?.ticker!==core.ticker||e?.status!=='verified-review-only'||e.scope!=='native-currency quarterly review evidence only'||e.partial!==false||q?.ticker!==core.ticker||q.cik!==choice.cik||q.accession!==choice.accession||q.metadataReportDate!==choice.reportDate||q.filed!==choice.filed||q.scope!=='issuer-reported native quarter statement; no generic or ADR conversion'||!/^[a-f0-9]{64}$/.test(q.sha256||'')||!fiSourceInAccession(q.source,q.cik,q.accession)||!['primary','exhibit'].includes(q.sourceKind)||!/^[A-Z]{3}$/.test(q.currency||'')||typeof q.currencyEvidence!=='string'||q.currencyEvidence.length>180||!Array.isArray(e.paths)||e.paths.length!==(q.sourceKind==='primary'?1:2))return null;
 try{if(e.paths[0]!==new URL(choice.url).pathname||e.paths.at(-1)!==new URL(q.source).pathname||(q.sourceKind==='primary'&&q.source!==choice.url)||(q.sourceKind==='exhibit'&&q.source===choice.url))return null;}catch{return null;}
 if(!Array.isArray(q.periods)||q.periods.length!==2||q.periods[0]===q.periods[1]||!q.periods.every(v=>typeof v==='string'&&(/^(?:Q[1-4] 20\d\d|\d{1,2} [A-Z][a-z]{2} 20\d\d)$/).test(v))||!Number.isSafeInteger(q.tableIndex)||!Array.isArray(q.columnIndices)||q.columnIndices.length!==2||!q.columnIndices.every(x=>Number.isSafeInteger(x)&&x>0)||q.columnIndices[0]===q.columnIndices[1]||typeof q.title!=='string'||q.title.length>240||!q.fields||typeof q.fields!=='object'||Array.isArray(q.fields))return null;
 if(q.headerCellSpan!==undefined&&(![2,3,4].includes(q.headerCellSpan)||!q.columnIndices.every(x=>x%q.headerCellSpan===0)||!Number.isSafeInteger(q.blankTrailingCellCount)||q.blankTrailingCellCount<0||q.blankTrailingCellCount>32))return null;
 if(q.headingTableIndices!==undefined&&(!Array.isArray(q.headingTableIndices)||q.headingTableIndices.length!==2||q.headingTableIndices[0]!==q.tableIndex-2||q.headingTableIndices[1]!==q.tableIndex-1))return null;
 const allowed=['revenue','gross','operating','consolidatedProfit','parentProfit','netInterest','bankPreImpairmentRevenue','bankNetOperatingIncome','ordinaryParentHolderProfit','issuerDilutedEPS'];
 const fields=Object.entries(q.fields);
 if(fields.length<5||fields.length>8||!fields.every(([k,v])=>allowed.includes(k)&&typeof v?.label==='string'&&v.label.length<=180&&Array.isArray(v.values)&&v.values.length===2&&v.values.every(x=>fiNum(x)&&Math.abs(x)<1e16&&(k==='issuerDilutedEPS'||Number.isSafeInteger(x)))&&v.unit===q.currency+(k==='issuerDilutedEPS'?'/reported share':'')&&Array.isArray(v.raw)&&v.raw.length===2&&v.raw.every(x=>typeof x==='string'&&x.length<30)&&Array.isArray(v.rowIndices)&&v.rowIndices.length>=1&&v.rowIndices.length<=2&&v.rowIndices.every(x=>Number.isSafeInteger(x)&&x>=0)))return null;
 const required=q.fields.revenue?['revenue','gross','operating','consolidatedProfit','issuerDilutedEPS']:['netInterest','bankPreImpairmentRevenue','bankNetOperatingIncome','operating','consolidatedProfit','ordinaryParentHolderProfit','issuerDilutedEPS'];
 if(!required.every(k=>Object.prototype.hasOwnProperty.call(q.fields,k)))return null;
 return q;
}
function fiForeignQuarterRender(){
 const host=$('fiForeignQuarterPanel'),select=$('fiForeignQuarterSelect'),btn=$('fiForeignQuarterLoad'),output=$('fiForeignQuarterReport'),core=fiForeignCore();
 if(!host||!select||!btn||!output)return;
 const choices=core?fiForeignQuarterChoices(core):[];
 host.hidden=!core||!choices.length;
 if(host.hidden){if(output.childElementCount)output.replaceChildren();return;}
 const previous=select.value,signature=JSON.stringify(choices);
 if(select._fiQuarterChoices!==signature){
   select._fiQuarterChoices=signature;select.replaceChildren();
   for(const c of choices){const option=fiNode('option',c.filed+' · '+c.filename);option.value=c.accession;select.append(option);}
   if(choices.some(c=>c.accession===previous))select.value=previous;
 }
 const choice=choices.find(x=>x.accession===select.value);
 const pending=!!fiForeignQuarterFlight,a=fiForeignQuarterEvidence?.core===core&&fiForeignQuarterEvidence?.accession===choice?.accession?fiForeignQuarterEvidence.value:null;
 btn.disabled=!choice||pending||!!fiForeignFlight||!!a||['loading','queued'].includes(fiParts.filings);select.disabled=pending;
 txt('fiForeignQuarterStatus',pending?'Checking the selected official 6-K…':a?'Verified native statement · '+a.currency:fiForeignQuarterStatus||'Not loaded. No automatic requests.');
 if(fiSameRender(output,[fiCurrent(),choice?.accession,a]))return;
 output.replaceChildren();if(!a)return;
 output.append(fiNode('small','6-K filed '+a.filed+' · '+a.currency+' · issuer-reported periods; no conversion or valuation use.'));
 for(let i=0;i<2;i++){
   output.append(fiNode('div',a.periods[i],'fi-muted'));const cells=fiNode('div',null,'fi-overview');
   for(const [key,x] of Object.entries(a.fields)){
    const label=x.label+(key==='issuerDilutedEPS'?' · issuer-reported share':'');
    cells.append(fiKpi(label,a.currency+' '+x.values[i].toLocaleString(undefined,key==='issuerDilutedEPS'?{minimumFractionDigits:2,maximumFractionDigits:6}:{notation:'compact',maximumFractionDigits:2}),x.unit+' '+x.values[i].toLocaleString(undefined,{maximumFractionDigits:8})));
   }
   output.append(cells);
 }
 output.append(arLink(a.source,'Official SEC selected quarterly statement ↗'));
}
$('fiForeignQuarterSelect').onchange=()=>{fiForeignQuarterStatus='';fiForeignQuarterRender();};
$('fiForeignQuarterLoad').onclick=async()=>{
 const core=fiForeignCore(),choice=core&&fiForeignQuarterChoices(core).find(x=>x.accession===$('fiForeignQuarterSelect').value);
 if(!core||!choice||fiForeignFlight||fiForeignQuarterFlight||['loading','queued'].includes(fiParts.filings))return;
 const controller=new AbortController(),key=fiCurrent(),flight={controller,key};fiForeignQuarterFlight=flight;fiForeignQuarterStatus='';fiForeignQuarterRender();fiForeignRender();
 const active=()=>fiForeignQuarterFlight===flight&&!controller.signal.aborted&&key===fiCurrent()&&fiForeignCore()===core&&$('fiForeignQuarterSelect').value===choice.accession;
 const unavailable='N/A · Verified quarterly evidence unavailable for this selected filing. No automatic retry.';
 try{
   const j=await fiBoundedSection(controller.signal,35000,async signal=>{
      const r=await dpApi('sec-fundamental-filings',{method:'POST',body:JSON.stringify({target:core.ticker,foreignQuarter:{accession:choice.accession,reportDate:choice.reportDate}}),signal});
      if(!r.ok||signal.aborted||!active())throw Error('Selected evidence unavailable or cancelled');return r.json();
   });
   if(!active())return;const a=fiForeignQuarterVerified(j,core,choice);
   if(a)fiForeignQuarterEvidence={core,accession:choice.accession,value:a};else fiForeignQuarterStatus=unavailable;
 }catch{if(active())fiForeignQuarterStatus=unavailable;}
 finally{if(fiForeignQuarterFlight===flight){fiForeignQuarterFlight=null;fiForeignQuarterRender();fiForeignRender();}}
};
function fiRegisteredScope(){
 const host=$('fiRegisteredScope'),e=fiData?.issuerSecurity;
 const valid=e?.selectedTicker===earnStock?.ticker&&typeof e?.registeredTitle==='string'&&fiSecLink(e?.sourceUrl);
 if(fiSameRender(host,[fiCurrent(),e,valid]))return;host.replaceChildren();
 if(valid)host.append(fiNode('span','Registered title: '+e.registeredTitle+(e.filed?' · filed '+e.filed:'')+' · title match only; no CUSIP equivalence inferred. '),arLink(e.sourceUrl,'SEC ↗'));
}
function fiRender(scoped=earnScopedData(),loading=!!earnFlight){
 if(!fiLiveOK())return;
 fiPaintOverview();fiProfit();fiDraw();fiReactionUI();
 const hd=$('fiHistoryDisclosure'),st=$('fiStatementsDisclosure'),sd=$('fiSourcesDisclosure');
 if(hd.open){earnSourcesRender(scoped,loading);dpSetUI(hd.dataset,'fiPending','false');}else dpSetUI(hd.dataset,'fiPending','true');
 if(st.open){fiStatementRows();fiLatestStatement();fiForeignRender();fiForeignQuarterRender();fiLatestHealth();fiSectorHealth();fiBreakdown();dpSetUI(st.dataset,'fiPending','false');}else dpSetUI(st.dataset,'fiPending','true');
 if(sd.open){fiRegisteredScope();
 const o=fiData?.ownership||{},owners=$('fiOwnership');
 if(!fiSameRender(owners,[fiCurrent(),o.institutionalPct,o.insiderPct])){owners.replaceChildren(fiKpi('Aggregate institutional ownership',fiFmt(o.institutionalPct,'pct')),fiKpi('Aggregate insider ownership',fiFmt(o.insiderPct,'pct')));owners.className='fi-overview';}
 txt('fiOwnershipStamp',o.period?'Reported period '+o.period+' · delayed filings':['queued','loading'].includes(fiParts.filings)?'Checking official filings…':'N/A · Aggregate ownership unavailable; not real-time.');
 fiList($('fiInsiders'),fiData?.insiders,'insider');fiList($('fiHolders'),o.holders,'holder');fiList($('fiBeneficial'),o.beneficialHolders,'beneficial');fiList($('fiFilings'),fiData?.identityVerified===false?[]:fiData?.filings?.length?fiData.filings:fiData?.filingsIdentityMismatch?[]:earnScopedData().sec?.filings,'filing');
 const limits=$('fiLimits'),notes=Array.isArray(fiData?.limitations)?fiData.limitations.filter(v=>typeof v==='string').slice(0,18):[];
 if(!fiSameRender(limits,[fiCurrent(),...(notes.length?notes:['default'])]))limits.replaceChildren(...(notes.length?notes:['N/A indicates data is unavailable or lacks a reliable comparable basis. Analyst estimates are not historical results.']).map(v=>fiNode('li',v)));
 dpSetUI(sd.dataset,'fiPending','false');}else dpSetUI(sd.dataset,'fiPending','true');
 txt('fiLoadStatus',fiStatus||'Existing sources shown. Load additional SEC fundamentals on demand.'); $('fiLoad').disabled=!!fiFlight;
}
// Independent public SEC sections. Never let a failed filing block core statements.
// Display only. These public, dated statements never mark a live request complete.
const fiHistoryPins={
 'ACR-PC':'sha256-isWijDcOr0ZjsrZpv+8Dum6XYIVjxUdsKyzaSsZ1Spg=',
 'ACR-PD':'sha256-C8zSKH3VXjmXwVbv4Oo5o3kT8dz50lfOYwJ9wpXWS1U=',
 'ADC-PA':'sha256-m8ORopxT1+GX9Bmflg4juGvAfrTjVjHrvBBXjBy0krM=',
 'AGM-A':'sha256-6IKhgZ0mcBICmedcfoZmo5P6ejzrk+v3hEUqMIx6mRM=',
 'AGM-PD':'sha256-a8k5HRnAnr6PDWPSI7Dee3iZe05kODP6uP0jQF/ceko=',
 'AGM-PE':'sha256-oTH0pwMRtqk7I5nSFIF+0NgEd5Hi9P3mgYw4Z6eE520=',
 'AGM-PF':'sha256-+aObWQP/RX2iTGIuMyLbKR4UZC92aFKgfpNhM6Z8S/U=',
 'AGM-PG':'sha256-EZDqoaHYShghOXFbwkJgKB2wSDnunWqPRh2jQjSBN5k=',
 'AGM-PH':'sha256-NUbaXIBjz1f/x5on9hLpO3La/QOfHLZGtWwDaF742p4=',
 'AGM-PI':'sha256-MH/07hDpvnXZrKA0Yg11VO8ihUKlSXoCpyYVh9A5kIE=',
 'AHRT-PA':'sha256-2bKg+xcgW3BhDXGPj5KM2nNB3hiRNWRe4aXqCAJ8fSI=',
 'ALB-PA':'sha256-qfT+P0oVz3zRMyl4aKVaUfliRt6Br3ffKMtNiBo++vA=',
 'ALL-PB':'sha256-hiqTfbOsFdOrQx8TTI+nUWrLBN8/ucqQQSxvcu2v7Ew=',
 'ALL-PH':'sha256-qNz0f2oOggvNLwP9CMEsBxgnAIKzZgwqEQQqY3SmA28=',
 'ALL-PI':'sha256-iOCYzGLvinLNmOzbwt1DbP5kbEtyFaVdaZkm4xFUC2I=',
 'ALL-PJ':'sha256-f91QlSKSq4ia5KDAuzw6a4bH4h8+7Sm44WcuiflTUN8=',
 'ALTG-PA':'sha256-q2ZlA+8GkhZyZSt0n9AiQp5ebhwKuY0sqZ3c2tpQF+0=',
 'AMPX-WT':'sha256-9BHQ/zmdCeEchuMSI2WsbCWPDwNO6wW7EVV1bFkBoTc=',
 'ANG-PD':'sha256-8UOK/jR7DlSH9heDLGYotLPxaylhEwfnqkfPI/Hei08=',
 'ASB-PE':'sha256-ec+HdvI9w1v+cwUoNy4yPunnN+dqP9fsSw+Q6pb+3Pk=',
 'ASB-PF':'sha256-G+QSG73etLPAmsahGUDf93Cw3JHgH7gKJ2jfeMs6tf4=',
 'ATH-PA':'sha256-LoOvBS2zyzs5YcxcgjlFYXdqrro7uJ6g1ZxtH5g0wDc=',
 'ATH-PB':'sha256-8ZH5addQ3aEakjVPP7QhpBIyG/Hiw+Ff7AsckdTf/wo=',
 'ATH-PD':'sha256-XhjN3dznhdSTSIgo26BofJZw2peh0sRMVTktyWNpHl4=',
 'ATH-PE':'sha256-os2bhm3d2Vc65NtdDyEoW9kkudw1PxYVfjhYwYxRlPQ=',
 'AUB-PA':'sha256-16M7C3mSlpLV58z1VyciROt4d4GnMnPGftdOA3WT/ZI=',
 'AXS-PE':'sha256-UR1q3xgEMqx2Feq8ylDPzG07QHHfK3I3B1BTI/KVx1A=',
 'BA-PA':'sha256-9LqYj5oNwRQJvLp6WF/fHTVPelc8u7Qaz0S86/WrAuk=',
 'BAC-PB':'sha256-I9XZJkgp4WBb0BGq78fX2Coxz7Q1i91jwrFENhIWn4o=',
 'BAC-PE':'sha256-sj3Nu9wsSfYSvNZMWP+4fCOmxJcYq5a9uq7/gjC8i9k=',
 'BAC-PK':'sha256-Y3kXsRPFQaz+5g5m0uJc3wFLhWBNdi571SOMYiL9EEs=',
 'BAC-PL':'sha256-XkV+IfD0NiTFhG+CYPXsWxSeTzOGedjax7Mn66aaw/E=',
 'BAC-PM':'sha256-/KDxzPz6rG6nRZRxCuPvDs6NT6z+rVwdRuyh7/9jg2E=',
 'BAC-PN':'sha256-6n1cRwVpyer/Tic8oaIoWLQqbyWeIpgc1KjSXU465oA=',
 'BAC-PO':'sha256-0PWgf6ORIrgv/bcmsGpcz3MlMJe0co7eBGL29SeVKAg=',
 'BAC-PP':'sha256-pg1f95iosaAq8t1jIV3kpHVerB+gm4X0oO+OClPOle0=',
 'BAC-PQ':'sha256-D99IiL6Fa0fngWWx7tVDk4n9AXqqpZqgeTZFRKaulDc=',
 'BAC-PS':'sha256-BtzPd4SQS9aW5WO4ycReV774vM+DHVzZwBuMCXK14cE=',
 'BANC-PF':'sha256-bjoBFnYCcnEADRjiROowfLoqSULadX6JnZs4aiMyor4=',
 'BC-PC':'sha256-JbQp5dPRE5Yje35pOWZC9PdA86yytF9Na/xchrOPRQg=',
 'BF-A':'sha256-rG1Lrx4GXpYK7Crbt8qG722oyip/WgqzxY7B9lgvnbA=',
 'BF-B':'sha256-yAgWrCiCHT7Sp2H7Eva6WL1SRVlp4P3bsf2QQvUxee0=',
 'BFH-PA':'sha256-SkAQdsX5XXwqPSgsY1Eio0rqftq6yclEo+SC9GSMSZ4=',
 'BFH-PB':'sha256-Nci6rja09l5y5FYtOfnB0BcOSojV/X+YOxlWvlfDPk0=',
 'BFH-PC':'sha256-xGA5N2jnLHZ6Jhq3pLWX+EOmqkya40fEYBu6C0aKEyw=',
 'BFS-PD':'sha256-LhadwHArWl0Kp3kkT625QHOBwcN77UOGsyn0MjAD1Ak=',
 'BFS-PE':'sha256-/C9B6DUAfL1GUutMaQqIt35tqPJuZp0JuVrBrep8mp4=',
 'BH-A':'sha256-mC8ZLem1uvNJMteuOiYogCpobzrX4aOgEe0roFYdCKw=',
 'BHR-PB':'sha256-akAtNJqA6hFfs1ooaRMpeTTns58oNb1y5B8nLaIMEzY=',
 'BHR-PD':'sha256-+czdgMZHkssqv1Uho7+PiE7vPHbgyrsEu8Lq/T4YBEU=',
 'BML-PG':'sha256-U2AjEPXo9jqGMBYot62Sl1UBb/KXc1LaOgiQXG6BoQ8=',
 'BML-PH':'sha256-cQWe7wIY0NC0xdXp7xVHkkfPdfcB+VHf0rT12TrjNug=',
 'BML-PJ':'sha256-kNFPioc1775ktQ43kXccvLOsV3fBE6mrkmMQwYKasQ4=',
 'BML-PL':'sha256-spMwYm32baCgEQWmyXqWiqw2Iw4KRovHd70OmXSMTeA=',
 'BNY-PK':'sha256-g5dxE+nUA0GPggnxTjm6UzkyhPzfcNda1dEAC67MX5I=',
 'BOH-PA':'sha256-lttUBnSA3w1UpNDei/sRHVUyIHYPhkpofHHOIRWm1BI=',
 'BOH-PB':'sha256-r2NsfVNarlqVaOTn2kRGCM9iWDDOlq6KiZaQEdmM0jE=',
 'BRK-A':'sha256-i1lPM8DkNYqm8CZUypKax8L1KaHVbOk2h/u2eoW/bqk=',
 'BRK-B':'sha256-8gd//MFIMItXftL2mRwfPbUEWOwX/QBtMEcA1ktX06w=',
 'BW-PA':'sha256-BgSxBTDptsMVkb75p677F34RvmHMID9yjcNwNKPuB+g=',
 'CDR-PB':'sha256-9Nd0mjIGIcAQVOv51nVUj1N29ojRIvx7JwTOgbMn3Ic=',
 'CDR-PC':'sha256-0NAJQIkhZ+w6iyeoI9/hQuFGJgOMv27e0QZrAqDS6G0=',
 'CELG-RI':'sha256-mmvVOAkpT7HUFEFrEPAqptt6j0rZTcg2K1NdyYNMLH8=',
 'CFG-PE':'sha256-14lJhZ4Or7UVUOSoBhQayIrY/bEpda/uO+wJred4fHs=',
 'CFG-PH':'sha256-bOslHs/FGUu7vsCyEofidcx1etiLh5E8UrEXJslG/PE=',
 'CFG-PI':'sha256-N6m8RhTNh7MnWF9qr1F4SWhfv00QsUtcHuJQJmVYkqQ=',
 'CFR-PB':'sha256-fIEelONNwhd9jQRxqGO+GurTnKv5h+PSv/2xiG+JM3o=',
 'CFTR-PA':'sha256-2aVw9iVXxLg8lYfvPHq2Cpx6wobsRobfQFCGRBKqAOo=',
 'CLDT-PA':'sha256-Iclntkm8RgTkNagN2Y9vGGY3XsPsuB2Rg+Rv5c3Nguo=',
 'CMRE-PB':'sha256-amHBUZHhsf0C+kgkPP+vyqjzsR884g6WK3is46mGlWE=',
 'CMRE-PC':'sha256-aB0rFDbx4HQ3vHawiAp4N0FRPh+UMQHVsGp7BsMnUlw=',
 'CMRE-PD':'sha256-6qNeiZwb5+6wewzI7wUDmbf/oWC4DmQTtmnv/Pud4RU=',
 'CMS-PB':'sha256-kiHa52Nud5fG4dRwGV2Y7UffDZ/jFUHN3ze/zNWPNV8=',
 'CNO-PA':'sha256-2N0unht125HHrk6cjwtheJLUw1ng1yKq1slECE1pNL0=',
 'COF-PI':'sha256-Xvelto9J3DR9B5QszAN6lxsrrryvz2zeeXMBRugsIFM=',
 'COF-PJ':'sha256-DtrNuZ/kG4MWKEO1EnUp+PwJ6Pmc4Ec60MWKRzjZNko=',
 'COF-PK':'sha256-e7ELqZ/Y3rlm1W/JZPJqb3pt6H6HiPkPt4A85uwmEtY=',
 'COF-PL':'sha256-2qURDRIIhrrl5zrKLMGUfW4mx0oeKdX+YvGDQ9yT5WI=',
 'COF-PN':'sha256-v5Wkt3zdl79JoaOxgNqC4VT1lZGEfpw9XfSbRvOciR4=',
 'CRD-A':'sha256-L47SYzH6tl6Px0ulcCy2Bx2ieMTCp9/YH+TSaEku1N8=',
 'CRD-B':'sha256-hIeKBA5gobywLZAGDiFF2lKVIe+vZQab2xqIBgQpHEE=',
 'CTO-PA':'sha256-e/eQsEqYVr0QeUt99VMQ09/NwlGklOEW7fPua/0Aur8=',
 'DCOM-P':'sha256-B994Mdz2gLy+zjwk4ZqmzPDItqrj7xQhNGdCpA8+UmI=',
 'DSX-PB':'sha256-xF6FxSSQWZD/JFNm3gBwbZnzodXx3/oMm26jn/MBCT4=',
 'EONR-WT':'sha256-6yrnF/ww4XO45Cj/8qKzQmd2ktFt7SQvzl3WOKlAXsg=',
 'EP-PC':'sha256-TXW+7mg0zMXxhSiRvnBN8ebVj5GmaSFYs2s/CxXR1HM=',
 'EPR-PC':'sha256-zzBzljLPyuCD78JJ/c4UAbrWYpid7dnHm+njxHBmDCA=',
 'EPR-PE':'sha256-gKCrQmdUGmdMGBVWoJmfIRbVV9SScWNXeUtcODI8mjc=',
 'EPR-PG':'sha256-4UfSAKM96zIGa8Fz9fJlyytLgfYM+Imkpw4QWkOEsmA=',
 'EQH-PA':'sha256-fzAEo2OPgdieaLtadEUjQYj3N6F9We/Kda56dTUGqT0=',
 'EQH-PC':'sha256-TvR4yZegJJcgihPBcOtMUg/AJBg3XvKECDHT7YgfO1E=',
 'ET-PI':'sha256-SMRh0FlLClPFNFU+bPIymloNWiZoTKE7vjiol8OYot0=',
 'F-PB':'sha256-zKnq+b5+t7AYFQ/fgSBJTRWmTJBOfj2Zj0IdqyRl1AE=',
 'F-PC':'sha256-xfZR87Xg9zKI6Wn4CaMsJQBsL3MTy6Ds5MZfVPhFnBo=',
 'F-PD':'sha256-93WTYkPw031ggQdUQNbwRBhky1cCNNZ4ps4SSgJUS/g=',
 'FBRT-PE':'sha256-t4BpRsVtIgMKltadUChIT9aUHZeeR6SPbXvPmJ8qduY=',
 'FHN-PE':'sha256-Mjh/BJvVU6HutEWkGCMWlC2UGoRY6SgBp8btSleUPZ4=',
 'FHN-PF':'sha256-C5ILyaYegSz8HkADJbtBc4t/uB5LELGq8s951WE6TaA=',
 'FHN-PH':'sha256-xREwfFAVRERPljWfZVv627cZDvLLYSkPQ4e27pROfQo=',
 'FITB-PA':'sha256-b+kdqIILzHe0qQC/6RXbi0UQOwcJeOKhQWCYjwr8Wo8=',
 'FITB-PI':'sha256-1SMtrsIq/CgmuNoLMwc2cTJNQwHIzZyqsZcm4+LMdUE=',
 'FITB-PK':'sha256-cz3hNkMfSilAyx2qAQd9MTgD3Lx2CCGCnJptQDNVGqk=',
 'FITB-PM':'sha256-VZzafBKXst7GCAnuWfuNzMMMHfwAl95tXli3mLu63Gw=',
 'FLG-PA':'sha256-+XKc5TIIi7bMehKY4WQS7jyBn4F+thBZgXidpT+YoX0=',
 'FLG-PU':'sha256-U3gIsSnujjl7o5DsCfkeJk5AknOlY7ZBy/bH4itkgWE=',
 'FLYX-WT':'sha256-fWrXjnWu4DWPYOyHUUKb9NAjaxE3kfRqXzcahIMcoeY=',
 'FOUR-PA':'sha256-0HnlHxwCBizjRXGpH7gb1rProgwwqAtwQJs4JL5A51k=',
 'GCTS-WT':'sha256-lVcrVq3SNgXfKS5XIwzjj71MTlmEolLe+eMDWR9wltY=',
 'GL-PD':'sha256-mcZfeBHa3rTYJU0Pi1T20vUKfstoZ8rM4p3cFVMX1f8=',
 'GNL-PA':'sha256-Y3h5vxakVHpjRfNlzHCMDiocF5Ezr/qen0Q19Ta7ICE=',
 'GNL-PB':'sha256-Fwgjviwrdd2KVWkCVyKntsN85vGU6RByhb3dhiN4XHw=',
 'GNL-PD':'sha256-u0VIoYdfdBMnRjeW9gqVII5LwCcjQAbsAgE+peD3LDo=',
 'GNL-PE':'sha256-W4aBx7CejmOlkW9Zmpw97SjxUj+xenTJvIFepvDd758=',
 'GRBK-PA':'sha256-hkXeOZ0TL/CltHnkH3LVwhjTTmG2Ji3Urf/jLrn0/AU=',
 'GS-PA':'sha256-qawTcHoRiQZ4Qsg5KXVQGjNB/NeiXMYjgltl0M3jBGw=',
 'GS-PC':'sha256-ll56AsncWk07aOjWkJmryVM2PN5cRAHJ+DbRlTflD3g=',
 'GS-PD':'sha256-ZWvFDaeK6fBQgzjgZ2C37iE7Go89hrddH7/A6kffXOA=',
 'GSL-PB':'sha256-U89QXGrQ9M0sAVOAMw002Dsp/lbGrrTrFQjUgDVi9Sw=',
 'GTN-A':'sha256-BK9P0V1fT/dc4Snu38oCxOICJJogSwR/5f2fOFnmeqg=',
 'HEI-A':'sha256-EoOU3SoPoDNY/LWIcZIRFjJbQjPz/3Sy/mC7vY2N+34=',
 'HIG-PG':'sha256-FrL9lkBXyZpAfQK3Puq8lKSeV7oGAVAugJstOSxbexU=',
 'HPE-PC':'sha256-L3YYMgenyat45Z5hS0snp9Qpao7rDeL1c23rJJ9PcwA=',
 'HVT-A':'sha256-C3aYl8jfMCI+TtFyhgyOBZerIytn1gBxRFxvRb9m6Eo=',
 'IAUX-WT':'sha256-0/eP0ui8eMXQe35Om7zabj1hPT29RH8zlUNhuwYPVsM=',
 'ICR-PA':'sha256-g6ZIEDBsQf+qfce8PXfNpuzxS4YnMHCA+qsulnHcQ4g=',
 'IIPR-PA':'sha256-vnjQC2C0s2gETAEbsfABqxJiwJ4nF8nOxXzUSejCumU=',
 'IIPR-PB':'sha256-HyS3x0V/FBLEnNwo6BK9y5CGQZlLyByGciRoN91Nj3o=',
 'INN-PE':'sha256-yEjLHhv/Cr8K6Ni7D93truIjRe9QSgxNCN3dPQ98Iaw=',
 'INN-PF':'sha256-JHPaE8YYf9zwWwYeqhwk2gx17KciLApHUM0hmbjh17Y=',
 'JPM-PC':'sha256-QtvevNwEehN6PJigkZNug/0SC5/gwQe9BhO+7iMPJzY=',
 'JPM-PD':'sha256-lBqliuAJW8A2I2FlqzLhLgYLjihj0I0uiQijoIAOMUw=',
 'JPM-PJ':'sha256-jSdWkGlJ+GEzZ4xxAqYb4+xxxPo47vXDCGTK2DlkXlA=',
 'JPM-PK':'sha256-kndAaYA1ZSc0lWs/jW96i4lLMJoDRpRKe+cAQdrm+NA=',
 'JPM-PL':'sha256-2hZWm56u4kCNDsntG5OOyQAM+DFuhAxMO4ZSprHZYU4=',
 'JPM-PM':'sha256-xC6nUOwqFta/WAKuwWSdHZYEu45iPCWExYWPndD1svc=',
 'JXN-PA':'sha256-B1NN5JQ5LfytYMn/it/PkE93fp1Hz38jrHnMwNodgdo=',
 'KEY-PI':'sha256-m2KUlm5anLWM8wxknQZ9w1yx2vfNlSWy/DV/BM3hv38=',
 'KEY-PJ':'sha256-D6tQDiA6I8qGKtdZa3+uFLyXc7PrxwOaiAINAa10Xco=',
 'KEY-PK':'sha256-GWx6ZbWlGkna5OvdrYWhecqu0Qra3VkoE4VTbDx1aHY=',
 'KEY-PL':'sha256-kr4Y/1obnen9OcswhAmBnSKmmh5LmqMHkDW9JLz2W9E=',
 'LEN-B':'sha256-8eJ7o3yDy0dZhONMDud09XPFKTKz3XCfFqVAsYifiXY=',
 'LNC-PD':'sha256-3XMLNYi0YUDQPCsLouPCOfEbJBrl0SOJ4xH1c2g/OMo=',
 'LOB-PA':'sha256-FynU6aNnJQ1oH4pTA/3qVeYuBzv2dI0fNBSxLzE84zQ=',
 'LOB-PB':'sha256-kNt1JYmKuAgFHaR4dcFc6Y86Xd5I+FRu5mPzxPTSNDA=',
 'MER-PK':'sha256-hGA7dCrgt9Gy+XczUeleiQco7k+MGwnPkMNxh8jkWvU=',
 'MET-PA':'sha256-sBxLW45Ds6ZEAhMTfkwLBK8fRr5J4KM5ji4CirSLWxs=',
 'MET-PE':'sha256-92OHSoP6ggNP3tlWvDAbgTyt+g2l2s7QCFAx9HXrNZw=',
 'MET-PF':'sha256-hWr+zHRgZ2/qXNl9DZ58ZzqaNShpqLhBEY6TUVjLDms=',
 'MKC-V':'sha256-cMpviixovmI/P1w3TKXqiCZ/59cJkFZ3kuOZsu10AxI=',
 'MOG-A':'sha256-q0gDXxxuY3WT4SYU6Hjbj4HtPADIvHHQ1N2tRTOOUbA=',
 'MOG-B':'sha256-xSOgV5iSk1kBekx+gjjfGIZcVoZQFnqU0xqAtXZ5bMg=',
 'MS-PA':'sha256-W4B29r4L9ZHZ8A87WTjtk/Sae2uIrNJ2kM0JZ/3PM/0=',
 'MS-PE':'sha256-0wuTX/thVpHtV+lQU1VxNjtAEgBG5DUw0gIjMHfr6gQ=',
 'MS-PF':'sha256-Ii+Teba9j0gvkfke+CchPhLCilr1UhCJPmEy7acmips=',
 'MS-PI':'sha256-LhY23/I6kh9/I0oSPKfMnxw3Uqy9IlTs7w4VMA6hRcg=',
 'MS-PK':'sha256-RaKJt3c5q2LOFTjaCEItqFCvarXog7+Bg5uNUloxEpk=',
 'MS-PL':'sha256-tsm+79FNAwxrcl/dlQLCZVpZUnS/mb7EgmS1/VuZtuQ=',
 'MS-PO':'sha256-NIWXF9phQ286Wq7l8Bd9Pa7WVP4Et9M9AU8oVaT3lLY=',
 'MS-PP':'sha256-++E8k8IVeMxrzgp+CCUwQ5CLxRi7yuJJQsCWbktfao4=',
 'MS-PQ':'sha256-nsO0sl42c+civ0Xk1lL2DgVjQ1hHlOF46joNbP5PXd4=',
 'MTB-PH':'sha256-P5VEYyjywess1cVu9ee0IbZYUhsMb3292CPbZWwltuk=',
 'MTB-PJ':'sha256-G+y4RX9d8wOsYEWCd2e+5Y28U6GZ9kfo9e0cT0S3Tdw=',
 'MTB-PK':'sha256-GqI68c7731p5MH85XtTNU0s3LxmC3by6CTWVPCfovZE=',
 'MTB-PL':'sha256-d3myyAjdMRp7laHV4j5mRWyZrXi73cAAL+68mlFDT30=',
 'NE-WT':'sha256-yuHK484dHxiqKD0xmkT/XDQzY8YV4j9SkhVrMti0Kz8=',
 'NE-WTA':'sha256-imEOSz7FrnB6MMaDC1N0PQxhGeBtZqGn+P8s2vUoFsc=',
 'NGL-PB':'sha256-DC1rVHwpdY5xh3TjmuNEs9/RnZbW6t3iOvLI9vJ1lY0=',
 'NGL-PC':'sha256-HMk0Uo2cRGFuVqLzoFWPkTXn8azgwWymc0ruK4dO88o=',
 'NXDT-PA':'sha256-IpwbXZ/WngRFPnwZusaAsu7YVDIhCQw2OSiYEjeTPyw=',
 'ORCL-PD':'sha256-IIdvShC/fStu83odQOzakXwCmxMse3IZXMcHPfR/FTQ=',
 'OXY-WT':'sha256-9KCHpEegt2WlTFKB+b0scf4rMhJOc/uKTHt6kDvED1k=',
 'PBI-PB':'sha256-INsMi798M8R/YJiMN1pUbaseQu4WsVGHBmQ6TdBrmaI=',
 'PEB-PE':'sha256-4JrSpIZUZu9/0JjwHCtbG27uBFGHwGmfM8LAdfuAQoE=',
 'PEB-PF':'sha256-n1Vm7BtLKrQAFlBNrwfGz/9fF3SuX5PEiGFMoD2UfUg=',
 'PEB-PG':'sha256-LBzJFPwNMkby2bKXgjVQ6T537oYVv7YO3KvebyCFvyc=',
 'PEB-PH':'sha256-oBIWibbAuXYKDcy/owiM/QZKV6zfqlZSVYcG1+v0AY4=',
 'PEW-WT':'sha256-/8qic5mcpp5vXVKp8RtCzQB+vBGRRwdb13GRgrxGjPw=',
 'PHXE-P':'sha256-FIl5tVzNSt4aElaF2UZpWhJ6Mr4nL7bkdPBhywp+sdw=',
 'PINE-PA':'sha256-no3c6MWSXhcOuuuXokUeNQnudvMSWox+tm3TS/vN3aQ=',
 'PNFP-PA':'sha256-EX7/XyvRP/e3k5HlPzpGwfdgl3llYD4Aj1jEjDoAE3g=',
 'PNFP-PB':'sha256-vJrDPj5xhIsTGjiWMprzBCeFi+xby1kZ/o7zKQ1mHQE=',
 'PNFP-PC':'sha256-KqjUxiRVOsPBpJVoZ+rziEIJKEMHIrEWTjFTtAQizYY=',
 'PSA-PF':'sha256-ahA+MzoUCzM+xjW87dmpKjWz5znArsTNILR4A08QUpU=',
 'PSA-PG':'sha256-ToSJzQqiK4RG63Z/dTTdZlFurpTAkpcnW+lbw79ACXY=',
 'PSA-PH':'sha256-WOxx5y0wooKWaA3CJGBSwy/ffInySPBjD1YVDFwWLMc=',
 'PSA-PI':'sha256-n8yAWY36WNgXzCuA4YQu6JbJhMxBn4sd6vQlvo4iTCw=',
 'PSA-PJ':'sha256-DSjvPDg7ftyf1oyvz1sgFeb7lhD5sLH4CiY5Pw4vpPU=',
 'PSA-PK':'sha256-2TC/RxdoZA3LGxFoTHtOcK2UMEAZT+/faFafZbTJy2g=',
 'PSA-PL':'sha256-AP+DAHEQxYrapmbuwJsZVFDg5o0hE9fB0KDid6nigXw=',
 'PSA-PM':'sha256-MICapTsgBBWRjy9JoEifU5erGQL6Tc1NT4cpVv5c4f4=',
 'PSA-PN':'sha256-6EjcpFiCQ0s7esyE3h6VqykCfH85Sp4LEclVMU2ySfM=',
 'PSA-PO':'sha256-RhRLhtt4JlxxXmYD8arAg6j2OGV6AHrZvW0FqK08Ews=',
 'PSA-PP':'sha256-5rR21IvtquS93RqwOJaQhv6eO+bgQCxzWDmrGxAMVGs=',
 'PSA-PQ':'sha256-IPjnjnlJjLcMHVurUbFx16ytUVNxYACgCy1EQlvFt/g=',
 'PSA-PR':'sha256-T1wDDUZZ2D7a+E652C/WVgl8iSbL08EoJ/yOwADoQ5E=',
 'PSA-PS':'sha256-G13V75zevJEuL6FycbG+9fingQ5ntLs7V61bhcoP/AA=',
 'PSA-PT':'sha256-hdur6+GcEJHxe0uHg/9GAcEg7c2gXsV5gGWKml5P6eM=',
 'PSA-PU':'sha256-LPIeBTq7GQ86zFXuSAI0u/rg4Xwu7zc9DAMj058KyuA=',
 'PW-PA':'sha256-4+kK03B9nQSi8k0/Rs6/8qtoB//TO2Pwsg9UxmTbj7U=',
 'QXO-PB':'sha256-UIyttpxadbXWrIOEJUFWKviqq6+kLB7I+pR6TRZqb9E=',
 'REXR-PB':'sha256-s6TVBUJcpx8e4BekKr1ZmpJ5ZoL44XY77WeNODxVDY8=',
 'REXR-PC':'sha256-LtQiJ1luQSXaoaYVWMJCUM8E9OXK6HJxabHwRsLJet8=',
 'RF-PC':'sha256-6K4ySV+Bq0Y5GXu3NamUu6GcOszgislHSBRmvsn2hks=',
 'RF-PE':'sha256-udiBV1POw5HxhBT4x9tIdTpGHlDvDCpAJ7+KdHQhMWY=',
 'RF-PF':'sha256-BJOeiYlpKJZGjOG0YNextn4OfZQAuq5iEX00mkg8/uo=',
 'RITM-PA':'sha256-TAXg7VNk4iJODY5v4G4dSnPYjFvfOys3G2wFDc8ApCk=',
 'RITM-PB':'sha256-9PcP1K/6zyU83RSLujTYqywncE4I1qvsxvnI/8HXlSA=',
 'RITM-PC':'sha256-omFBMZO8s3ywfmjsMORX5X8N6NSJT/kOChpzh/h10qk=',
 'RITM-PD':'sha256-62vfXCK+yaBv/sA0uxwf6Nwmj2ek7Go1aRB0bg9XNBk=',
 'RITM-PE':'sha256-mmZimAg2965nBIU2UPXDJKQx5iOUS0qrq2jz2pd14y4=',
 'RITM-PF':'sha256-BS8VxdwSJslREglkJPeuoZNhwOGATzW0u+BpbGR9U8M=',
 'RLJ-PA':'sha256-SPpH3myOgkR3Xo2V+KnflWOXmm5PppERqag1ET7moWE=',
 'RNR-PF':'sha256-EAa7DIPJglHzMM+OGx4QA6fv09xQch0br7VaeoiKKH0=',
 'RNR-PG':'sha256-GqBHF7UG5dHOoSXte3xKugdreLpc4yP0WAho/YiXWds=',
 'SF-PB':'sha256-r2uCIQMG7zHyUZgjg/PMtwtDipwW/AHq9LUyyaLabiE=',
 'SF-PC':'sha256-V4xhQlNjoGeh7fHyumM4D21maBDgRJ/m46hC21I2tA4=',
 'SF-PD':'sha256-Bqp+crRaBs4ORr1vmXQwU02AeRkSfyarb35obSndQiw=',
 'SHO-PH':'sha256-LPm8QW6FIdjI81TbskZOs4FzI7wsrpXJeg2YSV078lo=',
 'SHO-PI':'sha256-R3sTAuAbK1G2+PH7WMVf76QLiEkeYGA2jwPCu32s57E=',
 'SKYD-WT':'sha256-DDUlU4cD8MeOplVFKU3jxGPPq6KI82FJBL1p2a2/ByI=',
 'SKYH-WT':'sha256-OWQn7OxN4NKEClg9xeoZUZ9oMRanROR+omGHM+w997Y=',
 'SLND-WT':'sha256-i5KFW6v+73dQ94ERE3YcCpnTUuvNOx6SIXAOIity9Jg=',
 'SNUS-PH':'sha256-NCBao01ljZcnevqlFt1t9ZDaU+lgZ/Wbb78V3BrIuHM=',
 'SPG-PJ':'sha256-xBfIZCwLOW4yTXIIsZHzq5ulGjp1NPvU4QKiesWE+ZE=',
 'SRG-PA':'sha256-kyver+c/IfgKIlGyX9BzAt60PvPpI1xtrn1Hp+cLoiU=',
 'STT-PG':'sha256-1NiJnlPY+pa3ik6OI6P2UHMpvpg2AbO2NgeLnj6B2lg=',
 'SYF-PA':'sha256-0viTSbgi4QClyIMz0ftVpeWoxjf5CT6dCRZ4/EYIVs4=',
 'SYF-PB':'sha256-Puml/PPf+0fNjY0qEvAnfFsxR0s+1VvgvADSnw6ivFc=',
 'T-PA':'sha256-dw2r3aktVZQDWFYK3dc0lrIz5Yjwpz4RS4QWBPydLac=',
 'T-PC':'sha256-6r1zlNZMptIrvP4xjRCtANxs0YJ6wICnnaU42AokKwY=',
 'TAP-A':'sha256-RV/lvJBC32ZLS8E3bwyMrbFF7b4oUaJWDL3v8RKuZE4=',
 'TDS-PU':'sha256-cpioR0iDixNSfMAbOgDMbZ6Bsf7KxuQ1aGjiPB99gm4=',
 'TDS-PV':'sha256-LnAowmvtvnG+uYKNUJhVW2gvLNosn/gAdAlK+Iw+8dw=',
 'TEN-PE':'sha256-bbHx2dh7xqqoQd1lSJzsWAu3oHDdtXUgP2JHKtgRIGA=',
 'TEN-PF':'sha256-CdyaL9HULk7lq3UBXTHhVLo0WrjvqomYTLVS7xXPwpM=',
 'TFC-PI':'sha256-Hoex0JJwbqmR4h9hLw+og5+n+HkP+PlRFvPLvwO9/wY=',
 'TFC-PO':'sha256-nFVBHf+ar0ZPMIAfWwS85KFqAWFJjNkax01LmnDPCOY=',
 'TFC-PR':'sha256-n1+8QIptaZmGGgnz81eMRswoxgAbNG787Lr3NFE1PDE=',
 'TFIN-P':'sha256-oxUaRtSVRp0M5AhD181vJDKjsnss5LQdov48ZJfBx10=',
 'TXCP-PB':'sha256-0IfkicgcMidXGUwDY7yj8ZW+bQZn4/fq/vy5D9Ohank=',
 'UHAL-B':'sha256-bB01rrp097A697A8B+DcpbfSG7SK8srpNhvSQwrAbkU=',
 'UMH-PD':'sha256-OxtWH8+EFdaJ9k3V8lcfpUKz5wkHAkPOpVkqb50pWiA=',
 'USB-PA':'sha256-d/DKdGpOsJCYl71F7XhrpLrgzk8A41wpdOYHS7vqtYs=',
 'USB-PH':'sha256-UjKQk1ZTL68+bT415kBlqWszpWuZgzkZR0lpPQq6Uww=',
 'USB-PP':'sha256-vx9T629r4bNo26UyI2g/uI/4w3Qgp7frwlHFH3ZKsHQ=',
 'USB-PQ':'sha256-cIlWj4GgClE2kE0J9Q/5XBZg0XxgZJQu32A3MMqYvCA=',
 'USB-PR':'sha256-RqpbLbKya9zvyvxAv6lJfaefSmR+MIf+JMq89luWjpo=',
 'USB-PS':'sha256-GFQtWUyL5kExbTTyKZAgSOnHlK5H49efW7rWrYiPbfk=',
 'VOYA-PB':'sha256-aj5+G3m87xE/NpaBJq5XwP4zM6jjfSG9d29ntntR68Q=',
 'WAL-PA':'sha256-NhHSz3TT1DeAtiAooDLWrbVZuijM5+KB6iasyb03Dc8=',
 'WFC-PA':'sha256-DxUAYYLyHqLSZVf+wTYmw3tlIoYvav43DYSa1aXgHFQ=',
 'WFC-PC':'sha256-E8MNlKtWuh0kBhynqDM9+4Insoayb/+BsxZFM20+l0U=',
 'WFC-PD':'sha256-2kdYMEd8vTmhWzBS3SUy2OCQ9EofeS+byT/OTnHsyhM=',
 'WFC-PL':'sha256-47FXKuH1ZKwdh1GOJbFJywcAD1BHfQo17t6Y+3agB0I=',
 'WFC-PY':'sha256-IZpa5fhjJwTgz9opZz+kd9vNXAuSDQZ10WWyE/nM5iA=',
 'WFC-PZ':'sha256-u3K8vcIUBM41rQPidc7Kj1tzSajHFPpq4uxd0QkqXuY=',
 'WHR-PA':'sha256-lm52C60yoz6BmHMbo7Plva7NccAlwHQWGgdlxotNUh8=',
 'WRB-PE':'sha256-JKXD3i1KTf1XDxLqRGCKDSjwHgiQ1O6tg/BYbE58TeE=',
 'WRB-PF':'sha256-geiTAXBHxeebHpOHK+7VW7q0t2AlwgtY1g6SwCcOAxI=',
 'WRB-PG':'sha256-aFrHx5g5n1vv4goVRq6nBGaHnwwjn5jA44xU0heyCVc=',
 'WRB-PH':'sha256-0Y87u2suF3DZGB00+IMteZNIg2KO1LCzEDjjqn1pWD4=',
 'WSO-B':'sha256-S9g0Eeh6iwNzJ2jwxkGZLpB6lO+iU3TNhS6ETuKQ2n0=',
 'XRN-PA':'sha256-M0wu8nyX62Slk8mzeXZn58u2Rzuh8yFx3kVX371k+QM=',
 'XRN-PB':'sha256-KMX+NisF+5VZIoF3KSSzKbcFwhz3m/lfJ7v4H4+y9ww=',
 A:'sha256-tJE2ab6pOWEYpg+ojqeyfszPEXtqw9Rj2kTb9K/GNeI=',
 AA:'sha256-nPGaiwSfnH/d1ZHsRffLqiQcDBlst6UwZfsBv1d9fMM=',
 AAL:'sha256-TKctoTXhnZzSBuidcwfv+UCkI5dgH3ppVgigHVZT/YM=',
 AAME:'sha256-UOTK0UyzgD+3k5FM0x89DgL0wc/+Sc6hJruOdUpnLaM=',
 AAOI:'sha256-suoSh3pg4MhqgDiTC58/WHi4SlxlrjwnJS0vYMYuJOY=',
 AAP:'sha256-6F/RkNUZbdP3Bzz8r1jR4+5xNohmEG/TlzVbl3iuKCA=',
 AAPL:'sha256-gRT+p9pLP9WN0lzwbOIadJn9szMaVcHFr48DELqbOlQ=',
 AAQL:'sha256-iGFSKmSlGPGUn1fT5QzUTXB5RgAV9I+TSm8kDcpvRL0=',
 AAT:'sha256-0SnAosgIDxyPUnNNiAFYOVcaZu7JfYNDvV244Wu7h8E=',
 AATC:'sha256-h0wEkRYFh4/h4fku8JfKqTNWWI1Vf2CzE8EPFAiF2Hs=',
 AAWH:'sha256-SoYNaJbAixWJkRRgyChKrWCTY28td+WhqbVBhevg7i4=',
 ABAT:'sha256-FkFHg3E8+RYkYknR/y3WD921ypFZD9QiEDajGOtm9A4=',
 ABBNY:'sha256-bGtH2w3bJjDkO2HXCTvC6IuGZTyRCFaPbqtsZRC70tE=',
 ABBV:'sha256-iCWBCJcrhWucR/wT3003epFMdcXpyPUNQY6B60hu4uc=',
 ABCB:'sha256-rH2dKNZj9f+g9nuyyCWbh7/G3x1P+hUsVioehXVfWhM=',
 ABCL:'sha256-dHKpElcqqBuk9OIPhVMzZAkUptF4/ufhTeUp5snbFSc=',
 ABG:'sha256-OsVHdAe6b1YjjL/AYPQ05xGebh7tKk/+HuaKu7kG94A=',
 ABLV:'sha256-/uKQ/SwxTUQQj9OGfiFNdl45yIKvIZdf1xUSImyFoF8=',
 ABLVW:'sha256-lwUrEk/J2k66gsCezTphdJgfoznYM340CuIIi3uz2PE=',
 ABLZF:'sha256-llUXIYo8OgMMPsOHgbXxPyURbM6Xq/84fv7FdkHyWKw=',
 ABM:'sha256-s1q6qXopFjYNkUN6vBq72nTC57HnZP6BNHJrKIVSzd4=',
 ABNB:'sha256-GuTMJp78q8T0TB5GMfRCZxrM44qSkc0SypfegsBjiA8=',
 ABT:'sha256-yVFANNZBiGqmEQ6XsXCycIWBrDyE+9MwUo62LRq1d3o=',
 ABUS:'sha256-1hpGGGyuA9SlsClxut3e580eNoKjZuCLsghlh++aa10=',
 ACAD:'sha256-OXFSlJlLPLI9VIQLrqivc7L3lgweAMIefJGU1tm9NXg=',
 ACCH:'sha256-cvd8lyORZPv1sIKDamRnXldaErcmKlXTqMmkysTD6h8=',
 ACCL:'sha256-56VaTTMkvQBWR6HQWrE8W6UDRcKa5ep7ukc863p4dLk=',
 ACCO:'sha256-NiTP16j687GbJhWq8YklvC5JnIOR06F62rNKj5GGl+c=',
 ACCS:'sha256-Qkl8QCcR8/7ISXKbRkRXhPYbZGc65XvTTTMAPjTeXrs=',
 ACDC:'sha256-7y0q5y7pQo4vkgW+wAHnECZgFW6yaLPpGgcrXPZVnTI=',
 ACFN:'sha256-7XT4VBvJFJ9OcNN4GrACy70kB08Q3A0zQErxVaPoYHo=',
 ACGL:'sha256-1lBzxK1w1bfRg+PMSGjTr876NCfXBMmGQ+A+Rk7dark=',
 ACGLN:'sha256-guZRivt8pJEx53enX5AKnGQto2OycHhtso6yLHLau9c=',
 ACGLO:'sha256-UaWAlGFalmP03P+xN0yshkGJgj+Paxhh30+nroDWQpk=',
 ACHC:'sha256-Dx6pxRDFDEh9+b9YoEi2xNi5o86szGPElAloNAp1fRA=',
 ACI:'sha256-K82SCjFx74amkdLNHTBoILl2c0bKT7R89/d2biUbi2I=',
 ACIC:'sha256-Sk6oOydL/ddoTvM4tOWL9DYRWsdK0HMj4NzIZFG9g1U=',
 ACIW:'sha256-1uw4akUMLxiuwF6oMMv2gHkTcnITfE8vlopQxOqUtMY=',
 ACLS:'sha256-7qNd2tKjvbMn7lj2wgrIQkkw3o/iU6/tJXe/brsrG8g=',
 ACMR:'sha256-XaOpKkx1msJB8V1U9VtAoo1X4tNav5mjk5Iuaa8ZiZY=',
 ACN:'sha256-QU+5Bi2x5xMoj9D95sH8VxXTftzzLiGkcWB3GrQrytQ=',
 ACNT:'sha256-anKVKC6xLpFn9s1w9n22MfA5BZ4CtwyQ7yTO+oKTtLQ=',
 ACON:'sha256-8HIBV0dLNN7xpUyQbSjNVojjbv7VhG01JQLOezdjVGs=',
 ACONW:'sha256-UBhYP/I0kXGl8cwIFC9ONVfWAkQRzDlZQtfgFBPn00o=',
 ACR:'sha256-UO/3Zjh2Q76AR2aVTpaEZ9GtY8m++vSiCyTnk3pwqCY=',
 ACRE:'sha256-z/e697hWkLcUtZa6avoSk676PySdoFoBOxyczdp0K/8=',
 ACRL:'sha256-3a6GyTHpsUEkLu7/8SbyPkl6ruJKunVaanAlj54BV9g=',
 ACRS:'sha256-Bn+qhKASPeSDrSGKOHcUNse1GOfUOqZCx7oHJ9b2I6k=',
 ACT:'sha256-ZvgTQ/ymQz3ap5pvx/UWe25R9gQGNvWqE4nznDLnq5Y=',
 ACTG:'sha256-ZcpVk1F9+ZTrt33otm7Q4ZBBIETmg5O4+0CME4TQ6Pg=',
 ACU:'sha256-4tqgZnQKTz4xwk8OgzacdEyLKv7W9Pyik74ZcUv/O7w=',
 AD:'sha256-ZFnL2XtTD6MZ9gFeR1uIrb7p7UiB1zayX7lKxUrz8zw=',
 ADAPY:'sha256-P/o7CpCV0m7YxHS39I05e7k7Rbltek0UZvhDJYNHz00=',
 ADBE:'sha256-uGoSu4HkDCdn12ZBKXMYM9OqsLjwpg4ognVgJlgniUI=',
 ADBT:'sha256-VATjDookmQphT53rz4qC0Vf/h4NvcjhUGLCtXM+m8jo=',
 ADC:'sha256-eOQvnLKdbHEeHdc+ydM5lc4/tEvLAtgv+vBlEePTPYI=',
 ADCT:'sha256-USgtyreWCJe6HLeZnznmoDmreUN2yh+oUAO9YD5MVQs=',
 ADEA:'sha256-Ilkp3G3n0QWz7GEmsXLchxJL+5fPQu0Z+F9pAxHtAt8=',
 ADGM:'sha256-ci2mn+rEnsiTZjIoz/eGpWyW5XfSemmGdT9NzUIm/e4=',
 ADI:'sha256-LXtOw2iQpaD5+xW22Qu5bhvxzi8B4gdMJLv8TcgZRa0=',
 ADIA:'sha256-44VjOF5FTuBHSL79NjdA3T/IkfNfpeoatjO+5sjrj7g=',
 ADIG:'sha256-6Xn/UGpCzMTjZMRTD5nYNrodvJw+Rj+feeDxRUoxs4g=',
 ADM:'sha256-kWzhUtnx/pZ8dxWv5Vfj0kh7W7spIDvBo+ph9RaYrWI=',
 ADMA:'sha256-aw7qdhLDcNaAuop3vqNhzFHfY1wc2uRWMmHk9QUjodI=',
 ADMQ:'sha256-+swyr7batl6JubwQWuuZUemVKu6PKmbA+uxEifwpFvQ=',
 ADNT:'sha256-rp5HKV5ProSWHDhLEk6lFbFQUfiPgEmCXUfxNddpW2M=',
 ADP:'sha256-mFniOIm9l+Gp64v8LZBpKPF9kxGpMlJCadi4ifimCec=',
 ADPT:'sha256-ny6UrdAMnFZabLNd6PMVa5AlA3xIdZJH19QulwQPXJk=',
 ADSK:'sha256-1yGn0+LiFHrfEn5LcARAZDZ8qFN2tH3XYsmg60MmL3k=',
 ADT:'sha256-xkD2vbOFS169JaAZhWHYabCKYDr/byIm6MP9AmD8mpw=',
 ADTN:'sha256-GJ8Wm2HOT3AecWCBdMZFYB08g4iPsTDd64V0QCjsswY=',
 ADUS:'sha256-aNuGiy0M+zyXBfUeBJi7AO891efCEBjQZ8p7lINMpIE=',
 ADV:'sha256-PkAGqw4QJpAPCzfFM3boRo8zhDih/jyFgBf5luBw1RI=',
 ADVI:'sha256-+Ss1MV6X2l4FA44O0IiJEZmW3yvhrazY1foHbJQKHiw=',
 AEBI:'sha256-498ucIod+JKmoi6f0eyP0Jh4nBa3BH3EKMXUk3SXAi8=',
 AEI:'sha256-TkJ2+2IUEecVwrweByO1HlxzoN8lxRhVwk2NhLxK9wU=',
 AEIS:'sha256-r5c8RslY5esHPfA/L7cYRt0vc/2fFNHH3tBS6kyzUjA=',
 AENT:'sha256-VzFVuX6pVD9vQhPkNwwwFK2wVh6lQeq1iok1Yy6IczM=',
 AENTW:'sha256-F/XKBM1yL71E0dbqVXf93fv3rAO3DI+sz7N6CUE9YPg=',
 AEO:'sha256-j9chi62fhGD9t2zHauh310m4aw/bofo8jF2GZCZ39oA=',
 AER:'sha256-7mubuCIt9kGBsqbK9Hcm1pEt8bRkzqER40jx9m0s5Sc=',
 AERA:'sha256-9nb3mH/01wqUCrzb0g7YwnIRf833NFmaGJM3cQ0YlmQ=',
 AERT:'sha256-LqgmRMbiMS3yF6UqtikNwn7Y5BZasSwqiYVU+FJtM0A=',
 AERTW:'sha256-xvwQN1dSvOXgNeUTu/qo4NZ0SlOfWaidh+dQUle51eg=',
 AESI:'sha256-H0lh2OdB7GLPgTIgtAUg6byjSCvzXEzZyJaNokmsFaU=',
 AEVA:'sha256-5iqdiev3Dq1EMfNlVieXGjjKBJYCh7yIC54jMqOWSWg=',
 AEYE:'sha256-FfvjMvjgIadFKoqbNMUVt1DnQW1m6JIUOYLccbQ8Ij4=',
 AFG:'sha256-+wJ5VJGNwpvUbA5luohnPg808Az5q2SQwmoqviccTyg=',
 AFGB:'sha256-8DU6IdocFbO+UxtZBvqpomfFAbnBSKBOA/pVUHj354s=',
 AFGC:'sha256-ZfwQtJqb/DpxC8pmyBGNVdPlRaAFNTux9F7Hs1SbCVU=',
 AFGD:'sha256-dOqQk2wy4TTa96cnH24gFv+eKv4lGnGFaSwoZfiTzkg=',
 AFGE:'sha256-kUM5TKgwyirYI6deEjfxL4i2F3Gl/rvX9QrDSLcDX+I=',
 AFL:'sha256-SOUx790/YzifqsHuNQI5oUNUn+jS5UmGbjG7eTZx8Ag=',
 AGCC:'sha256-IS6EkM/VYSmWhtF5BnlZKBxas4wbA7bWWFatVx9WddQ=',
 AGCO:'sha256-8nqS5XAxHc2Ng25Gq29sSagDWDNPm/yRiQRsqqpbkhE=',
 AGEN:'sha256-TIsOIV/nnemiq22oMm6oiCd2U1dOAnbFJeuvCvjkTSY=',
 AGIG:'sha256-L7WS4vO+o0Cu+xcC0QMwrSP9aleukrRL9LiFR6OIEHc=',
 AGIO:'sha256-8MuFVdBG9YuX18os8T+X/lOCSrVQdOoFYaFtJDqw3OM=',
 AGL:'sha256-uO1dI+TaRQAzdY60zZPeBOryLiUXvdINW1Nf9dgBa3w=',
 AGM:'sha256-jtb3EWlWe4uLHIJeO8juJ55/KN+9/hOcDz0EJnGQk5Y=',
 AGMH:'sha256-Yj2IRHsVIO6tx7gU0iYQui+Zny2dN/8UgHaRpzyXK+0=',
 AGNT:'sha256-nFGtaXparKNzemxFbvWf/z16EDHm8dNQl/8ZAa5mnIk=',
 AGO:'sha256-SgvwRfbI8CjXGfYaCNh7TNZJlWY2T/tc2q9BzW7FtK4=',
 AGQPF:'sha256-e41p0vEAhxT9LUhy2TWv4+xIN21lgtVR59U52pjbvfU=',
 AGX:'sha256-+ynpbL/a0vQGcYj+OMBPJkDp0WFoYH3GRGGWPn/s460=',
 AGXIW:'sha256-zoo0LIY1iq952RreGObb8gGlHchXWVcqCwpNfx4cQbM=',
 AGYS:'sha256-apIADpOTmk2bdG5BS47HNO5jjSEIgpwHQDTikAW6xiM=',
 AHCO:'sha256-odZZ5E7wiuHUtczuF+cWuwoUEYVIjTbjWjNi3HHRPvM=',
 AHG:'sha256-eSSFZJciVUO/Eo2kv3bSVCAvG+EKXz0sKiONeiTxMY0=',
 AHII:'sha256-WtqkDnNx6rL+cNCYFtCdiRtrJXdXNTj3yye1U9/hvWk=',
 AHMA:'sha256-CrErZfu+4c9fzo1swh2BRquNVD6W5v/4ZTE2mC1bvXI=',
 AHR:'sha256-JuocLz/M6EdXdmJ/2qs3ruvXaGddFwUIktvKJlPZndg=',
 AHRO:'sha256-ug8KS6uJFDPeVQbJ+ExzuJR7CxEroHd+L6B3qF/AVgs=',
 AHRT:'sha256-Gvv5rhA/DTc+VNDaVMFizFUusefM11T0QykwI6kGhF8=',
 AHTDP:'sha256-3Y0cVKplhK6Vbt+goBqSIm59bmjVbKI7WhurGsq0ajs=',
 AHTFP:'sha256-12ivwKqmiGQiVaNwcHIOBayPcXtD00Uz2aNMUaPfGQo=',
 AHTGP:'sha256-c+/WSPNb5wYEDsDI1f0IoGz7+0TuRpWGzMnt46016mQ=',
 AHTHP:'sha256-hKrOMqYGRsM7/pWHsFOLszJpHblBM7j5jkkFnKRhM28=',
 AHTIP:'sha256-W8rtkd45jr925osAGPhheCIS0JQo6GFqWmRCulY4xHs=',
 AHTR:'sha256-iV8PTQHkRs/jDqxBK3E8uo3STHVafk0fGTnGtfj7RHM=',
 AI:'sha256-4slxQeNdBLEi33Ic/BIaaIBDbrFKmO46bizk0IFD5Ow=',
 AIAI:'sha256-04u+jWxUiU2fTHgZ17P8iHEIyRjoBCJhMQPUTUp1PK4=',
 AIBT:'sha256-lh5qieLRe6SfdHFXQpY6d1lJfMwBs7F8DDqZYXvxA+8=',
 AIDX:'sha256-rBmTpx00Wj+F9fEuDldqH0JnVn0AQ60U/Pc3Nj+zc+Y=',
 AIFA:'sha256-CRKqNRwlwN8yy+8vX1F0OTTc0VkQ6stYhfV+Ty9c4ZQ=',
 AIFF:'sha256-qnyo4p2oY19LOUf0aM8OvHOGErw1jtig0eKKgK4ox9k=',
 AIFU:'sha256-y0hsU3R9F+c8EQ21a8/3B7+++tUnA09q4R9iV76ZyWc=',
 AIG:'sha256-bjesVsWeLjVhBuIcwNCzB0vv6lEOM/8rD5AVsTdBL/w=',
 AII:'sha256-2T3I5L5iUbWZ0bUTD5PUeu2Xq4/F2sxBm+C+T/0cYfg=',
 AIIO:'sha256-OtUoiNg8nxu74Zz3H8TdmCNRY0duk8EHZFzGtplljYw=',
 AIIOW:'sha256-UWzY7fwDM3aeTCc4sw1P7PL0FJzAdevTU91/b6uNEvY=',
 AIM:'sha256-2aycU7c/IhC2kjBg3gtvzQYFuUBAHsUH9mRDlrLnelQ=',
 AIMD:'sha256-SbTs2+iJIL0yO+ct/BQ7JapnsfvfsFnGQciwIwRgRLg=',
 AIMDW:'sha256-xQeGsaAjnf1c/VV5eZauknO27jR9cQRVupIByAT3/cw=',
 AIN:'sha256-SJNe7LxSfAYgyaTvo7ggIbNqrejsmHLI9hCL7LzMYN8=',
 AIOT:'sha256-ZwHB0y1wFv3Dhq0cix2CciE92mDBS61kynNBOHepw+M=',
 AIP:'sha256-WFQTB0h3FB0pbkbuMXZArMbhwNnPeqjgMg5tPIh/mNw=',
 AIRE:'sha256-52qD+pqSMbvlp29FTj5BjlQfqCK7eQo9mJZGEi9oxyM=',
 AIRG:'sha256-fAqAVmP+gVbE+FZFniYJAXefSTqoN/Ep9VvU/3/q5oQ=',
 AIRI:'sha256-K4OG/JrJS0bu68t8QXANpuU2uKUl4qtuhA9YiMuNZyI=',
 AIRO:'sha256-lPNzxeDQc4o9LeHcobMC4SazU5OQ6hz3xu68AdSESeM=',
 AIRS:'sha256-i0+O/7RwBYHDf5r/SG/kr4H7eNet1+MG6vkq8G0pK0I=',
 AIRT:'sha256-at6bAdShvyJ+KRh+3/MADS38HNt7FkLlozriPbHTlAI=',
 AIRTP:'sha256-Dau06kDY3WkhbVJB4OoGdzFOP8qDMtG5NeU+3zt0y/g=',
 AISP:'sha256-1qC3kGx/MsUb0ksw8YM7U+lvexn0inYybO19gXNTDbQ=',
 AISPW:'sha256-BatqdEG/o6sZ6sK4emZx8I9Fg37weH3e4Uh1S/G+rBA=',
 AIT:'sha256-ps2XiTdk7Bc3rb77aj8Obn5ozQQELiuPE3w4OptNCDo=',
 AITX:'sha256-MyEmk15BaxQXF8WTHZPljAFiZJcjUf5PWUxGIY3i1MM=',
 AIZ:'sha256-rZryle49bfZToPQT2E1LZTZohVAf2b4mvL0jNvYUm4g=',
 AIZN:'sha256-zLsri1fAfNPxe5PpZv62d8H7/6sE8mQFQgeLpoLSow0=',
 AJG:'sha256-OXWrHBcshGjmsmH3Z7FguKPS53tHQn0PX75o3PbSL7s=',
 AKA:'sha256-7TDHhzfNO7CMEcYXrDcgjYbIv51lpkXQrxnudzqdFkA=',
 AKBA:'sha256-NYMazDzehd8rUstmKZiLxxvXD9s2bmDBmczFOK+fKTQ=',
 AKR:'sha256-5N8P/KCWdmHZuR44PnF1sEKSS29ZtSFCuqBX/VHNcmI=',
 AKTS:'sha256-IjHGqfoST7eJyLQ9XcZpSpY9Q1j6RZ63aAoYW4oWco8=',
 ALAB:'sha256-4mQRB+TYsondSX8kqSJLJloB7ijrbOYtG8YNodXSN+A=',
 ALB:'sha256-FzCjQQx1SE7m2kXNxWTVrE0yRjGMjWTGvF+i6ZPCxjs=',
 ALDS:'sha256-YAFo94337WPJp1ZTBZKhbhizQTXoYv9OgXjLGZ0wfBQ=',
 ALEC:'sha256-lUDu70bNe0jEmasuzCXu2nq73g4c5yx0KXo529DAF5k=',
 ALG:'sha256-WWcYRLAq2Ar8zgZHIfRDpx4mxvb86ZQQ19sWVl63zpU=',
 ALGM:'sha256-YnaE+aE/GqNibC/VkW0yqMX9hYeGzROFZAJwK6TsQ74=',
 ALGN:'sha256-SGyDLsmvrH+Xws1f5kMPJqeCXddE4IliS0svnMa+WXY=',
 ALGS:'sha256-9T+7+ZA/IOw5frLJuXiB+Vk1Mj2oKbAW7Il7ndCI2aw=',
 ALGT:'sha256-pHjlSTkanfnwy4DoooNVIg9G9lDIfeDJ3gbvPNEmfIk=',
 ALH:'sha256-idIfk3kxGX/ZyCMJzrYuZz4nI2wnTj+O6CqPoPZG0MM=',
 ALHC:'sha256-SnMW++pwaGsoMTQWtNBtM9zI6qfobzpn5bh+6tLbbFs=',
 ALIT:'sha256-W3w93sProWO6ilj4N2p59RTx5qoiEPo8gvK7WRUoUtA=',
 ALK:'sha256-6zcTAzSnNQW8q8iFHG9KM2pOqMdPMEqnaO21amnAAxk=',
 ALKS:'sha256-w7lPzPAsT0U12cyFEipamXZc5QJP+Qh6TXrRFL8H92s=',
 ALKT:'sha256-8qAukvDhkvmVeS3XAx2uqCbltOuD9C2Ugx+rqXQ6Frc=',
 ALL:'sha256-cqkr7iGSuAMYKsrHbjKlha6A6zv1V0IMnpXW4WmiVbI=',
 ALLE:'sha256-M3QySboakjmDI1C+6/dLzVIR01yUuztnjaaxWibAxFc=',
 ALMR:'sha256-Q6wU0oAGqKh6D2SZNwgAfBNB4DL8Lx4qYfzOoiPtJFU=',
 ALMU:'sha256-GmAZskjFXKvKFM2fCcDtNAIf4OM4T+BCRuCWFWVSBJo=',
 ALNT:'sha256-uSEEf41342dOKsw4PU3aoixHStfChn9tdlxzxXX/TOQ=',
 ALRM:'sha256-ppiMMf3DIqaLsT5kzcnPe2Ej/iCrSK9kTIrmN6ipylA=',
 ALRS:'sha256-hlDNS4wVbNih/GL2HIHKu84kBkYsElVLNM0scIdhmf4=',
 ALSN:'sha256-H+sZJUr3gbtMCnvyA7Bxl+5HkrCxPJLLaax9Sm7YhPA=',
 ALTG:'sha256-9p6SQP8uoYaU9em5gN+x1cAHtCRnOVuS+CJwa/vdP+M=',
 ALTO:'sha256-pxjaN7zpioXBAFLbaoDI559ZahWXM0wtaHPCnBeD/KU=',
 ALTX:'sha256-hSNlCtfH7kSvfshJkhOGT0FVpCerfNabJPApjfVWPDM=',
 ALV:'sha256-u2Kdu0mbgwbpspYiwirIrnv9kFOBgl/FE4kskFKAEGA=',
 ALX:'sha256-+iQAM2l/SiDBQLsbIIujgBNugXK87ntTTuWDE3prD3c=',
 AM:'sha256-pBkUzrpBZjA3BK5NSlffQ9rCcO3x7N4d3aQfSvCYDV8=',
 AMAL:'sha256-0AoAQVQlN61XrKCgK6OwD1L4C3l1RhUj9HESMj9ot9g=',
 AMAT:'sha256-BfbzfWc0K73V4LOwjh7qEhgdhT3Bg6caOSmjjrMnjdc=',
 AMBA:'sha256-LvZIUfiM+tA5THjWSAfn/0O8g3jSrH+kk+m8X3BePuc=',
 AMBQ:'sha256-709jyvSCHRSaXbh0P1diM5tBAe7HpMBecouHJ7wHSv8=',
 AMC:'sha256-gESfMPSOVlfcjYaXpD2nI9tFYDDblt+Z2Dl7nr7LmVc=',
 AMCCF:'sha256-VEgbtBdTl3wnq8WOzHRfA2ddPFKLyoVkgiCH6FLVyGU=',
 AMCR:'sha256-d879MTfC7aejQ9Qg5zK8vKu3xKgbn0YT3r6muGVy0CA=',
 AMCX:'sha256-FD0dk3dUphyZag5HeYzDU5DsJEp++5iCIMLqF6cl6e4=',
 AMD:'sha256-IYro5dU6JvUKglA94ZB/k5aNlomSorqLPLK/SLJz6pU=',
 AME:'sha256-Cbv7xGQWL2LvCVtKIDqlIvSdTVX6GulM+SgEz8+qC98=',
 AMGN:'sha256-tAUaWVkrYvOYkseUiMlc/0uJvPWbB4GxTf9wiq/AUg8=',
 AMIX:'sha256-7G0t8fhzkFIaTqJQiUxqWdqayqZkTNHduPtpEgGOUpM=',
 AMJB:'sha256-7Cu0r/sUI9FQaqdp7qlGRTBFSkjjlBI8D9igD+62zYo=',
 AMKR:'sha256-WW6HfLVFx8hciDfmr2507Vf2Sb4TATu1FubhCEgUZGs=',
 AMN:'sha256-46zc5nOxlg+c960iX4wegmBt94nY25CYQihimSkAn3E=',
 AMP:'sha256-TdV7Cs/C23tLyxQznG+jNPhgmoQ5KRaFyaWGMCeQOYM=',
 AMPG:'sha256-VXL9gLwXw49OKdwyPbJKBDup+5t/R5vvHEZS6UYmXWs=',
 AMPH:'sha256-GcNDSaltMU728X0CLg70q/63YOOilj1zcFLPsGexsDc=',
 AMPL:'sha256-uKLng6T8qBbJrsNyNyoobzvQbBgyV27emQePotqY1cg=',
 AMPX:'sha256-/2xrXkHr8nvkilRuDO8LSUwMc5hkysHAPSiLilanEws=',
 AMPY:'sha256-sD5kRTdYKdxEmHRgvdZ88EWYX5YV+bKBrSfqDtKyNGc=',
 AMR:'sha256-oHv5Eo4NFukk1si42r/c94lC/piWCe2JXwloVAIL5fw=',
 AMRN:'sha256-JGT3p9u8QXGY5ue8rRvvOxYUXADm38x2EjoJ620NCI4=',
 AMRO:'sha256-F4waSsrJ4UTe/p4TFrWngP1dUyRe670xINGdxAQgh0I=',
 AMRX:'sha256-WaVtuY6klQmOMfdhDn0LxjuMzbl8k8y6UeNGfd6nZCQ=',
 AMRZ:'sha256-u2UnQVoOVDyqvDvYk6mmTQgMGnVZTo63DV+zzqJOOmM=',
 AMS:'sha256-BXomsARdzl4OmN/o1vtvg91uGZN+mqWEqN5vgJHFi0g=',
 AMSF:'sha256-16MDdcBWRuT6HJZ3lQdc1yXUpH5NXhUdbKL+3nCohVk=',
 AMSS:'sha256-7AZ0p+QNEyf9Xbip20g/5PHXjI1cz07dIgnl6lxTp/g=',
 AMST:'sha256-51G84+WvF3Igm/0haueTdy8v5XbpZ9aygPQ/gpZa/f4=',
 AMT:'sha256-JxcYckCgBhXixWEW4ECOoGL9vjYwW5c78mCaQOkgAjE=',
 AMTB:'sha256-Wgn0R1YeeYLArkIrpINbVmm2PFfkJUnOBFHpWA9W8mE=',
 AMTM:'sha256-Cbmo2Isu9ISLmaTuzqByWoJcNQ/grhjn+3fAVkqNZ0I=',
 AMWL:'sha256-Z9kfexh+R21lYeHtKU5S24KJELQ2B1FDyLFg09R8m3w=',
 AMZE:'sha256-mI1xZS1LjbdY3/TRJ9j5Y+VFEXWMPPWzWwgxsr4gGLM=',
 AMZED:'sha256-WwCeFn1OgSOW2R8i/zLeQDXc7lmG7BGhzWx4fWhHvFk=',
 AMZN:'sha256-e90NecvvICwLQqgfrZyvqYPAkd8SaOi19DKvp11itwo=',
 AN:'sha256-NdJbL0b5eMh/GuySovl5nRoLXRvtZ7QfuXK5gM8DnHU=',
 ANAB:'sha256-y+al62bFYussPE1mkX6TYzguApY1fDsBJboX/E3kCTs=',
 ANDE:'sha256-ULCf7efup1EaLYa/cLxBEQpDdFfenINgiPYiB+sFSoo=',
 ANDG:'sha256-e7gThY369NU0OeWghLZZstejUxQfzelM/Q1fbOasl7E=',
 ANET:'sha256-tS5euijsqLi1vk+hXNHSrs0zVPlQHHP4r/8Y9kNmnmE=',
 ANF:'sha256-MUtxsnWRc64F5ROzTm4NwWSrsjQqkGs+2x3zFU/8gMs=',
 ANGI:'sha256-QozbbKvRSRdzxuN0i3IN19f3PNpBOeMUI8D/hluIGcQ=',
 ANGO:'sha256-nUWhHAMa2ESjKeoyJwJqIx9XuTbCnDA8kzEZ27qaRH0=',
 ANGX:'sha256-gaTclEZ9IH8+dVLwBSnPUXQSDIdL0kfhVoeOCEXTI8Y=',
 ANIK:'sha256-MBkRqikN5EJGFHbBMChk1ZZDu19OMtRHAZuNz6mW9rw=',
 ANIP:'sha256-B8TeFC4htfkJeUF86R4y62PJgunGUiG9iKCLYhj8jPA=',
 ANNA:'sha256-SRg5cgScZbU/MFbAO50dHJZE6MbJeS6EFeolwulmei4=',
 ANNAW:'sha256-r4QcQTjeaq+INRCweI7t7tM+Hny4Q2LZIx+JFhFoGNM=',
 ANPA:'sha256-zOSTDsZ/AkmDBeAzDJ94bpF1h3GpJvOhR7h74Y6WozU=',
 ANT:'sha256-AnsncmyZSIdKiSpUEvcpwsgadDoPGpEwCEncn4Hl6Ck=',
 AON:'sha256-TBTrDnnNqN0Ii6ChBXgST26UtbaLF3+bPg7SD6D5Je8=',
 AORT:'sha256-ZEeM0wC+VEbEpbAWtWzHL1MDDqhL/1BPm5rOJ9Wcvxs=',
 AOS:'sha256-eUPUyoCQ7heuwUZWShB0hIf8kxQAPHZsAXnMWOBocQM=',
 AOSL:'sha256-n9nffRUmUArrrJbA74VsPBD9dSJWCh0qjMdiuaGT2jc=',
 AOUT:'sha256-yTVPb12yfqZgN881gSq2mHORkRpkYyiJKAH68KvG7UQ=',
 AOXY:'sha256-leWN4FEog6GZ1+vfpBzNqszUuAWCmlry/INfm7tpDpM=',
 AP:'sha256-v/kMBob9xKp8S+QPGJMdvDDU6bxt08w9MUUIT98hj2w=',
 APCX:'sha256-XSrm6vZ2OnG03ray5Rh/KCXNNIrZ7UW3j5Fi1Cn205Y=',
 APCXW:'sha256-0LuTkLKmATFbbFK+xNDP0ez7d69mv91QOO9l5bzQlhs=',
 APD:'sha256-r7LPLLZPK/8h9afjrWc5+y6grlbDXjD/BTVPLAyfo1Y=',
 APEI:'sha256-NPw5yVoJJRVnAajAVed9tO8ee1bCiBVy8BmoJt2aHiw=',
 APG:'sha256-PuBcuNic2IE9XDBmwdcq0o1cQcamuW0zxXMOXHdilUE=',
 APH:'sha256-aA0UVto6s5PmRStO4zxXchFuZSTbwtuiCh0LNWiDEpA=',
 APLD:'sha256-JhvKgaYCexkHsZvkYJqA4BZD4hbwQqjjr9TLkSvwy0s=',
 APLE:'sha256-hu6HiVKs8SudI8VCX1667L41716dfV7gvQpmASpxAjg=',
 APOG:'sha256-s3sl03nI9F4h8ciL59luEIIsQ2wU4GTqgBqnA8AMSSs=',
 APP:'sha256-WGfKZ7YJ/stWJxjXeNpb2zy7yfSeTaje1ykr+8e0XHg=',
 APPF:'sha256-rxboti5hNbdOb/6jabZoJu0RR69ZaWhRKWOmLzUkICU=',
 APPN:'sha256-xzTZ/dHpfLVePHZLl4hxnaILAgy5GNHIY3ke4C6JlAI=',
 APPS:'sha256-LJje7FJcxbIPlghI39d7mdDXjxGy/x3MFgvbUEuqC78=',
 APSI:'sha256-Pfj0j8ISYnloB6agclE8vmkJDkYahZfdwpxtfueFAqI=',
 APTV:'sha256-QsGAGTleeS9psB5G/85q+Mx16ajfSMrKh8LLyKrV72w=',
 APYX:'sha256-CAnhZlGN5xvDnk0dnAH4ML73CWB2v1eKmbTZPBf8ino=',
 AQN:'sha256-sOu392OXBM/DfGhCsFJxvsMcvpp+iPOzISP1LC2Uozg=',
 AQNB:'sha256-ucHZaq4hvbBYRQ0KHPMvpGkQq3p0jBT2LK+3N0nSV6E=',
 AQST:'sha256-FdUIN22vgKLtq+XUr9TewVckrlWzkYdum+W/Ls/LnPg=',
 AR:'sha256-HCz4qr1HAD5+fBUtyYRYWjaL1gH6KCjc2NqfaAvtXzo=',
 ARAY:'sha256-e9Uy7tB8RRxvBmW/1gWxdDlXqmq+9g7XxtqHXLjaC94=',
 ARBE:'sha256-Tf8FkIx9WZhFwME6aVbc1PfywRzn81tI4bD/qP3tz40=',
 ARCB:'sha256-GXelB2ZtclasrKJShzug0iy2pRWseFGpjgt51guMlZw=',
 ARCT:'sha256-ACamuhNCPvqggi+k8iA6V1jgZfyi6utFbPDG7g8xWtI=',
 ARDT:'sha256-0KMvEFP7xLZM5C1s3UU9hF0dFpSHcUalakVffMRMmmo=',
 ARDX:'sha256-1FVigcOaouI8I9QqlhbP9+W3S4X0L/J5ofzZ1svHAZ0=',
 AREB:'sha256-21UfEec2TdlulN+hx4mHFLALkSExnX2ejtxDzRNqPNM=',
 AREBW:'sha256-WkS4JNuQ2Wt/VrhIM4LrJj8wqQpDfLpodqwDW9nv2po=',
 AREC:'sha256-j36x5b9+x9DQefVM325hWlOh1WYnJNtD4LtXTUV0Zvg=',
 ARHS:'sha256-uEx5E52a83UenbzUw9hP8cKXxSrO71WtnXPjw2ZHW7k=',
 ARKR:'sha256-crpSjaaNFR4LJP9qKTNjdK+tX1ivS9Vu7dopkGXzEHQ=',
 ARL:'sha256-bcfhd3QfrJSegk9wdRCUVPGwbcb/uz+yOxmB3fYMcOs=',
 ARLP:'sha256-vayw87L+oYDJcY2HEPKXKfqSg+/8Hjy0YvFUDej84io=',
 AROC:'sha256-GyZqG3ClYcve/UL4ChKte3tXjofcxFaOD0pl3FR2K/0=',
 ARQT:'sha256-ION91ut9Fs6qkDItHjygz0Y5KxKR+MQWM4AQlz69aaw=',
 ARRY:'sha256-sNb48CjZg1pLs8US6eB5brZ18qtgQXR9Oj1eIzJaJbo=',
 ARTNA:'sha256-QGiEvOK9ccVLXTBBOdxEbG6iC7k18vWk2j6Psw3wLMY=',
 ARTNB:'sha256-UFPtGlZPTRCP79FOTTC7AQvJXky8wMDUnD0FlTjE7zU=',
 ARTW:'sha256-pQYn9BCYP0oDk8XI+u8hJTs6oQuDKMQEWFD4maSxRM8=',
 ARVN:'sha256-aLMpO0FWvqZrh7qq+4Kaf6n4G4b7MQE+BjMRx1J9jOw=',
 ARW:'sha256-Bnk84YDoZw6MSOk4ZxURS2y8cm/BRQ4tBG9CVW/lFPc=',
 ARWR:'sha256-i85ZF6tDnwe5n/HpUbJ81k2U6nGaKaEdf4WBgxZOc+k=',
 ARX:'sha256-qByYEfPUMCxTjf9GKlWCbe2RwoKSViz7pNUU6BFr898=',
 ARXS:'sha256-cp7ZZaVmCkvuzbgLHyrCWVgNJ84ST9ub4OZEHJsL1Ck=',
 ASAN:'sha256-okLlENYIqD3lbBxmOcMCR0dj8hxC8YCwDpCGN+3L/UA=',
 ASB:'sha256-0PTscVifuA6RogGY1Fv+kzWzl2UW/chHM227EIzrnvA=',
 ASBA:'sha256-lCDwyR/TphgYR3HPYVg/n5EP7T2Wh8J9OL6SKQuelMM=',
 ASC:'sha256-9TQtQfYpwghRxaFTrtslmSeqmDbMzXS35wlYqXMiei8=',
 ASFH:'sha256-Pxcc1vMcG0e0GUNo34frAsogG6ZYZF2FHpzcejxvNd8=',
 ASFT:'sha256-5wW9RkrckNJz7eQ/KaAtgw7i2fUl/N4rHCuP1NNjFco=',
 ASH:'sha256-AFqDOZS+9pC0Ct23thnwdjWUp2whXL9L/fkeSfU9U3A=',
 ASIC:'sha256-JcTF7tG1BzVoge414IhdBCquCebI9XljJjHcoiWSgM8=',
 ASII:'sha256-sQi5zdxmY280NBL+X4mR9B/jAOay8rrDnk0SPbXYDC4=',
 ASLE:'sha256-KX0WiQD1hBQYgK2GpDMHYM7FZb3hXqRzQOiYdfbEtFA=',
 ASNS:'sha256-PpXTyR7yIy6mMymzKMZnS4EF80TL9ibLoWzIPhmLbsA=',
 ASO:'sha256-zHVSTHcnyNq2AmZwApNdrIanEbJTbEvb34g3KeiUh4g=',
 ASPI:'sha256-bbLHtfG81KdgaPRP2wwMyPNMSKtJy0Nx0kI3E+S1360=',
 ASPN:'sha256-Nt4doe7NqDlKyIewyHGvrY6ioQjxNse/5CeH8owVMDs=',
 ASPS:'sha256-W4l5a48IYWj8SMtE76mYxQuc/8kRjiBC3b6rjb13G2c=',
 ASPSW:'sha256-KVY38j+bh1S6bTgmUfYU2iPr0EG1sAvv521MSgzSnEg=',
 ASPSZ:'sha256-U8VX5+qC+bxlu/ODPk7OIzahPnW0qfVxKtM4XSEuzgs=',
 ASTE:'sha256-uPpxa5LEXB07FcE8ixEkx+Cqco8vPK1E2xKjF86uud8=',
 ASTH:'sha256-rkqexFwqCYW8PNZYnYkazstXr+TanYmEDwOAV4hvDFM=',
 ASTI:'sha256-Q3so0pTq57lGV/yD1QOmP89N1unbPM+p1cZlJB9eT78=',
 ASUR:'sha256-yRP5302lXhxle1Ofvayf9AxWSJ8x9BBYsULr/717PC8=',
 ATDS:'sha256-FGtt5MvwF/obFBcfMNVLO9HAo+aJndKM2jEwFzQKDwk=',
 ATEN:'sha256-93MH4mFrJJlcixaXFL42WPnZJboF9idht43rWqlYZRo=',
 ATER:'sha256-84LVMTClLiqyTDvwOdnXxDMNqWHxIyPbkreDmBQtAnA=',
 ATEX:'sha256-ftwF49ph9OAtzXZRvJ7JwUpReQ1V82lV7fVnd4Mhkm8=',
 ATGL:'sha256-89ZyqbR9XOdjSY0iFzVy8TAYyLSYpWJbLG9TNhs5TAM=',
 ATHM:'sha256-9aia/SnGa9NUEbzzRuTo0FB9E97Mffg24vX/PjzAp6g=',
 ATHR:'sha256-AOgkgs2mLtU4mnJRXtEQ8qH9t1KXkQfITkWtq0W67b0=',
 ATHS:'sha256-WF8HLZszWoK+vSbfrR7TlkjI/42ilPjTYl+LsCtIEbU=',
 ATI:'sha256-Zl6iw8rrBmTIKowDkKyqkNtwMK+/vgSzTb+hAqKw6A8=',
 ATLC:'sha256-AxMHFEnt0CRYawF2oyX1ggAkdLUDmG6wsGFsPH6Mcmg=',
 ATLCP:'sha256-SzylWnSxcGlcDUBuZOSo6UpOHDWA+UucmdadUvvc7qM=',
 ATLCZ:'sha256-Bz2d4TU1avzcGoF4PWmTir2TwllVetmFOmGos5Mn3Jk=',
 ATLO:'sha256-6ucS0EVVFvG/RxVArqgQgD2fHdN+Pfslo/6P1RekKmQ=',
 ATMU:'sha256-5MSnVL/jBKcCEKN2Ob66FgUM4p7FgB+mcqGeH/GsXxc=',
 ATNI:'sha256-M9xzjDZ16591tIqpA/IcvarD7fxXFeNCeV+vWA7GYtI=',
 ATO:'sha256-8stjxz6wZNM7nkmRmoqUl0aHpCjNtUBDDV5yNOfl/oU=',
 ATOM:'sha256-/JZYhGdT/OOFYjl3BklNkPJcbETUptu6phEv2cFudTk=',
 ATPC:'sha256-wCTAJANN0ivcxHpU/EOCLz+cQ3COQHu/9jGNgiPz1WA=',
 ATR:'sha256-1u/AaadzXcwhotFECiBkVhnB2sULXNLVS7M7WShAOGk=',
 ATRA:'sha256-P02grCkNrqisXn48jlpQRGmdazENGioXIZPypCzYD/s=',
 ATRC:'sha256-4kwYJ9zcF44l6r3HuF4/GXZ2lN/rXou2Uui1kZjXV80=',
 ATRO:'sha256-koS5s5kjbeQi7iZqJ+3HYB317Wty9P91z//SQWP40DI=',
 ATROB:'sha256-fAkoDcAZrluM6fDGyTU92LPRwEPRymejYquYtlkCe30=',
 ATTT:'sha256-DOCH2hA87kfcSOqO4k+aR7Y+PY2oP/lym6VB4ygp89Y=',
 ATXG:'sha256-kcKv1W/tsptp1e5fQwROetjP2Vnbo0hCG0r7XhOeFqQ=',
 AUB:'sha256-6FHA06+/uMvGUJBuNofAlLp0G4R+R87Xq4rGLxTq1qI=',
 AUBN:'sha256-5oeZXMEPa+TT6N3Dhljj+VfLCzT7HXDNVZvvC+S/mxo=',
 AUDC:'sha256-kPwZW0iNBpmzs/vV0/2k4YIoLuMqhjv3MK31BiFwk/0=',
 AUID:'sha256-KyCfwguMoau7e5CdVklQ7qA3p6Bh07kpa1kqDuHinoI=',
 AUPH:'sha256-6/AfHezvUu06Vb/goL3IFrysZahEhUw64u9HztBye7c=',
 AUR:'sha256-oykLilDLF6Q0LGLdHqLsxQ3Pvd8j/rBfV2WIIs7p11c=',
 AUSI:'sha256-pywVzS4/3Ofyu7i614als4H4Sltd1rANjlZvT+lwNt0=',
 AUTL:'sha256-BaLMBaTnXXU3JANueTj1s1ZruWq08RnAdnlKlFL9AqQ=',
 AUUD:'sha256-e+baAruts/kSAYBcLwb9P2X65oiVHu1h6mNoFr5/e8Q=',
 AVA:'sha256-v/E8DjB5+ZXRVmG+bUxoOnh9XLjpCaIFHyj53ZkH6D8=',
 AVAH:'sha256-/lSfwVZ0jp0A87JC8sRg5/YBMUPjeV1Rc5Qg6bBDMqU=',
 AVAV:'sha256-S9bMNoUhxdrXphueZcZBkzduS1sCDdquzssRTj3ayQg=',
 AVBC:'sha256-r2TD7+Q3jSURG6Onw/hKQrF0v5jzBvMjLtHwH+rPDmA=',
 AVBH:'sha256-d8JUk4IVLHwWtOdlfdbdeaAvuQ+s/stVhQGFMtScK6Y=',
 AVD:'sha256-mKXgg5UaDKBC5W4uH/LoCwTumNAzkB2BuEuajGSI9jg=',
 AVEX:'sha256-1xO+lThQXkW4PIYaXE7BG41ZVyWsgTh045E1+kCga2I=',
 AVGO:'sha256-aQd7VxE8KNY1DudtZPFjKISeW/ZYuMxGO2wOlfwPej8=',
 AVHHL:'sha256-wycarnjnVx2efM0CKEspi6pLRl63yq0Sqdyz8iHIsTA=',
 AVNT:'sha256-8PzdjZDvY6i9ch1bwrYjAr137CcFrrbQUqsVb/d20Fw=',
 AVO:'sha256-9zuX0avB6wc7kvMxH/8KdzwxMve6OMlLzs6LejMj7vM=',
 AVPT:'sha256-5iTtbZ2snJ3Kd2Y5iWBIb3SxTghJUGzimoa2E/ZbWuM=',
 AVR:'sha256-Fp1a514d7lGciEfTpzTTodTUZtLegmgD5P2ydst77W0=',
 AVT:'sha256-BU/rrocX16fGSugpgYuDpBSL8BYlWIChIGqXi/42AYg=',
 AVTR:'sha256-mMQ5yioATvNYXcBye07tVEK1kPsPMqTRcd2DAIWAXFA=',
 AVY:'sha256-GQ0M/F/27gQl0PmrRc3fjdB2ZOX9CkGY3mjTehlI4Tk=',
 AVZO:'sha256-WEWmba/DKPM2DP1uwpXViyVrxpIy6+BRZSt/C/jTKlw=',
 AWCA:'sha256-fPZzKyE7lNINzOfY+x2wTEMvdkmcmOsO00HFHRhywNA=',
 AWHL:'sha256-ypXa+M6g7jiZ8ugfNddIXKZ3nXImPqnOd5vsBwnMUH4=',
 AWI:'sha256-FaRK34sM2oYiRl55FugpUa3qDnjwDummFDTJelsCJL8=',
 AWX:'sha256-vWgAI3pTwffvv0rlK87NLEo7tkKmUDJ/5HNLyYFLAHU=',
 AX:'sha256-JmSir0+/8Lf0BTU3ip7Q/4H64NJM2hafT0vZXOvPBCk=',
 AXGN:'sha256-o64Oc+5bJy+3z47Lr27XpQHnBEjAhksAbOWhhGZ+yxQ=',
 AXIL:'sha256-DROKAh9wYHk3luCYJ/udzGbTOBFiTGjL531Aj6U8eKY=',
 AXIM:'sha256-dTH/PdzX8FrcYwIzqLPtIgYQf2KIhncy7ygty9RF3U0=',
 AXON:'sha256-ytT3+Q4gNjK6ZUJVjSfABrwEvu5zLZswFBeOZEszJlg=',
 AXP:'sha256-1D7DVThzdIpqvNkzmUuBSdrMaYWgSVxVNeiHaH/UVus=',
 AXR:'sha256-lHDRnnV4lgmIm6YxNbvu4qz1w/j0Rk1Kbdrw3kreWSY=',
 AXS:'sha256-A4180DgnqvQn7JAA0ZyvlyIjseVb4OiwHyWjE2fTvgI=',
 AXSM:'sha256-BJwQOV1wMh/ebgnyoaXLQoaDj1gHz67fG7nT+FxG+zM=',
 AXTA:'sha256-zwvOQZx0R225lhSt5LQcXHV10vcGlA6F7awf9psxArg=',
 AXTI:'sha256-V82yT6YqGIv5KcseLgiGpibArB18TMJGBcdpyjqI8Aw=',
 AYI:'sha256-dBwNGbpmADj6Gt41fDspkJQmCLRPishgP8Cx5ExAQvQ=',
 AYTU:'sha256-6UU8qCEDTBjRMpGX95RBQ6F0isovsngfAXDgZfNoN+4=',
 AZO:'sha256-xuUgzAySxjEAi3x+ZjELhxyU5sM4hiaYi3GmRX4DZig=',
 AZTA:'sha256-irVJrdoKPN1yUSCN3yF0tBVphEcCXSuBj+Yu6M3nMJc=',
 AZZ:'sha256-hUYPSbU2bz44gCmF9VYY3ThzulT1GC2B7T9+dgECQC8=',
 BA:'sha256-b83yalrsKHwOVZJeIwZpAxTly6MFIKP/QYH2mFIxaAs=',
 BABA:'sha256-0EdJLca+IUV01MCEeo94Db20wCUkp70AlH8Ha82pfAo=',
 BABAF:'sha256-Fj15ByaBpkacC3T8WbBko/7/+bLnDO3RAfk7GQdVrII=',
 BAC:'sha256-ZpschVzBEn94gK6VZBdpn8yBWA1kebANgDAca5zcsdk=',
 BACRP:'sha256-MqtYSeNcsGi3G4VanPxW4lRnoLkrv3qiSP++19/6BxQ=',
 BAER:'sha256-3pMWlCymBzEjdrTamykAJezfjgBLNyj7No2YOwdQl/w=',
 BAERW:'sha256-cni8ReHY/Jc9bNB/mg5Ie0m7icrRAmdF708bU6Cvo+Y=',
 BAH:'sha256-4YEB6uJM2pdLRk5qhADL1RLTCio5p7T+u4Xq7k+HqX4=',
 BALY:'sha256-0f5Ib487KdQ98oqkMj/G6Un/h9ti+GMMlzNhklToXDs=',
 BANC:'sha256-PuwZsQ8+E2seYGja/CaWFIbX7BEPxNI8euob638tzH0=',
 BAND:'sha256-xe6eMM1dwleBqPGVJwLT2A8+TkKhCmty7071EDFVQ4Q=',
 BANF:'sha256-VtD6NVf8SoFEZlI5Qe8dJbP6zK8VimJrBSQI+UBq7bw=',
 BANFP:'sha256-lCCjF55tTzw5eCAvZYpjCGxz41grV1cRAn9yGaJoyao=',
 BARK:'sha256-RatDOhzWbWTjJ86qt0UL7qdFUkIfPAGZAbTgtJqvmP8=',
 BATL:'sha256-4eP01DLoF3rSmcJgcltynOvu6+ug4i2VlnllPaWNtPg=',
 BATRA:'sha256-hSvJzpco0BgVWxF8pTtfYo93oI8xVuQThWDcWN9UvDM=',
 BATRB:'sha256-P+MZ4iRYqFGmU4bYhitSNcpusv51Dtti9UIM0GxN/ic=',
 BATRK:'sha256-UJJ/oPGeulKXiDFzch1slInfgSqPmR96yeuX1tF4n4o=',
 BAX:'sha256-EW+llZ5AKfiLnpqhI2qEvz0BbswGFs+2HlZc1vaf3vc=',
 BB:'sha256-Ub7wsQn3wzyq29UB4zbhcXelDJsgyC420MGDKNyRfMg=',
 BBAAY:'sha256-+ziKtXUdHrw8Mo8kku1V7d4GX7JcvyrgVNHS+7nh+Kg=',
 BBAI:'sha256-AQ00J8y5RIrJkDTQ+vrM5YtbpvpPEFyPYsl1YCHPQUY=',
 BBCP:'sha256-zjJgTsr3zkRmDl4UGB3AEQHl6r3UDVSVAAKqHwmxxr0=',
 BBGI:'sha256-5mB9dCSOCS1pLg3iX6ED4jBgy7RRuGwafbTBKAe9pY0=',
 BBIO:'sha256-VnNBgDYqPyV8mNJF1gQApKser/fpL5OjQSYZdCx8Fq8=',
 BBLR:'sha256-Is/hxhgq5c3eXd9CduuS2VbeVtd9dddmzbhlhODtV2k=',
 BBNX:'sha256-s2OyhlQlmMuwwv2omVoTskIK5WQPbVnQbruqwGxhMds=',
 BBWI:'sha256-SsbH8d6V0LsHRGHSx4LJjw5G/oFSNWbnWoyqr8jxwvo=',
 BBXIA:'sha256-Z3lG91/5+bLwllNSMOvSq2UzU5kKvpKxxLndXt0A0FE=',
 BBXIB:'sha256-O/ghfqMlVJVdswcN5OslkKooJ+LSFoMkq3ZDwDP5hjo=',
 BC:'sha256-vijaRSioUy2DFTD4IvBJozf9DL9qiFtA3qU7IOklXUE=',
 BCAL:'sha256-P37987iLpPngcR+I3hXjQcfQ/7p3NHtkLP/s3pj/n6c=',
 BCBP:'sha256-x9agWj04eZ4Nyz53QWeC7TrgRqWYOz02I8JkOC6U8pc=',
 BCC:'sha256-UdQQwvIDTaVcAEyMf9vZNDUvEA1xiD2gMUNQ53B0/HE=',
 BCHT:'sha256-YDdDUa/AknSTQE7jHVzEoaiaGWs9FwuJ4d67y1bP7TY=',
 BCML:'sha256-/MAKCMrvSIRTZmd7neTy10A0EVg0/2S5QyLY5JoZvJc=',
 BCO:'sha256-TUh9OIUpNYKEzQkfuipMYGXeOc3iEVvX+PQMPR8Sqcw=',
 BCPC:'sha256-NhK2lWzoMVonrpwym/cgbKvvyhLelSuxfFlIxFoDAwY=',
 BCTF:'sha256-DtH1Fh++7A44Cc7I8dre8pySofuqM/0PYy4uwLmvIvQ=',
 BCYC:'sha256-qO+6JW1MNBWT438nvtuVM2iP1/3TxqNj65+cUIidGIg=',
 BDAI:'sha256-kmMNd8P3Y8Ckn8K7USIBW3SgLdsMVfEcix6uIli5Ez0=',
 BDC:'sha256-LKq52v36MjCCASNbuNzV0kiqDU2IH6mGsRKSO8HVgBE=',
 BDCO:'sha256-PuoVLGRME4e5LgcQDGXA3dHcnVSWqYDDhZkfUfYZA3I=',
 BDL:'sha256-VbfSHg+1dGADP5BAXLAh7JUOOftuglTKS2IGCPp2O+E=',
 BDN:'sha256-N0aJtF4kMI7P5qDNQTOmuItJQxxvrjJdqBK+inFjsrU=',
 BDPT:'sha256-Q40h9G/5+fi3p7QLO7PT9Bi5gVWER1+lhmw+NI0zixc=',
 BDSX:'sha256-MS6V9z96UOycOXU7HBsNGt3Xj208BbC1gnlTK9hFJCI=',
 BDTB:'sha256-6TJK+hHMIWRzgTFn7zjjYZV2Wq3HDR0DuFGdI3foNKI=',
 BDX:'sha256-4Yz3SLBcv8jYmE7/lVA8VWn/0zc4u6KSXutFJ2Tn6o8=',
 BE:'sha256-n+C2Z3iVVzlIg5Y/4wXbgz7r7l8dK+89VqbLOxBBi2s=',
 BEAM:'sha256-7W8+jeK5tiDuRZs2bikXXZiU2Rqp0le5jVt68gvaTLg=',
 BEEM:'sha256-+fU/JyclEFlu25UHHMGpfHZLr4cFEfkajXwla5C2aN8=',
 BEEP:'sha256-wtqApLbgdSu2gQXJhX+gSuedjKICq7UMrDmCq8JO3Bs=',
 BEIGF:'sha256-hiVNVnw6voI7/I2YRGZJUplUrFrtfYx7TYSQBUSlLOw=',
 BELFA:'sha256-m5WvmV0BPf2GpOB3loh4XDi4QvM8qsT+YlFzCE7esZs=',
 BELFB:'sha256-3k4x9xvn3U1FJKhNB2Pfy6tdS/D5xtWyNDvILCTnmYw=',
 BETA:'sha256-WwYDJ6WmRKCdib5e1GvoRh1yqdmY1eHULGdT8d+mmaI=',
 BETR:'sha256-J7pvn3Rb2gyVzt7o3NZSROhw2FdjK1suDSHougyzAqQ=',
 BETRW:'sha256-6RxsmWMjcut9efryK5BZA+0UgZOm2uB0UmJQg4U0L7U=',
 BFAM:'sha256-4w1wXEDIhvENU3gADW7cK7l0DIESIiZ0Kb/555Rcoyc=',
 BFC:'sha256-zPr0FnubxZUooxnobsDNrO1bqv/mrdaipAUMR1lMveU=',
 BFH:'sha256-vnDfB9WHGbhRhh+/KScsg/wruLiaWcws/CWbLa595lc=',
 BFLR:'sha256-HrSfJxhnLzIISVtDfeTIsloWyZX88WxepMsoTbOki0U=',
 BFLY:'sha256-BpwxI2P5cjSCL1su5VndWVLOPkYqmxiueonpq7PL2W8=',
 BFRI:'sha256-cMbDe1dwoH9Dw9XSSwDxsjPsRGNJuwHyVe1YzUkX1R0=',
 BFS:'sha256-ToxBfWxEy7j9AFRneV5AuGIuavjTHC4OHA2s3m/rpJA=',
 BFST:'sha256-AEGd3I1j7LRyhlExHHOJm5awbIXmMEs76JfP6cKB/Lg=',
 BG:'sha256-+wboRfikb3+QXOKSjyoEuqAe//a8rH0DpImCfkjw+x0=',
 BGFR:'sha256-NuNh4zmuOohY087XETlQSqfUvAMm6ftgKIne1p2RK5Y=',
 BGLC:'sha256-lb13SjT4nCcbvqDG/nSv1+RmCLWEvGuKfYIvvmToD7w=',
 BGS:'sha256-6BpXIb8ISCNGatjCgfgZs9B9Y7naoIVOwngV+xOIprc=',
 BGSF:'sha256-Dx6r/aDedHWXJJCZQMkvcRConavbp4BlWdFUYk3vH9A=',
 BH:'sha256-SzZjBhFez/uXpTqdFM0O1Ve1E9AXgVu2jzxWHHcUgz0=',
 BHATF:'sha256-5VYqZXYIYXer+f/NZbZPx7pHiOOteu3CPW0M7mO8RSA=',
 BHB:'sha256-72pG7qJwLoO/NSrvwvz1ex3poH7a/T+uYrC992o6HkA=',
 BHC:'sha256-tXzTJ+082M7Ghnhhlo8J15FUU7ucdrHCbwjxBRCg2ZA=',
 BHE:'sha256-iAnGc7Wz6QYzcY30bnGX1vhn9c0o3IOAYjBICx7UwrE=',
 BHF:'sha256-H65VpDgX9wRzEIstUblDSJyS93HC8kUOjV22/VBPCLo=',
 BHFAL:'sha256-Y9xz4Y0npagPFmO2TudnNSmO6qmwz8IERpEkNiGnpHo=',
 BHFAM:'sha256-IBGNZNzqkVPNqVBNsiR5v5AydCbNGvx3GXnO1D5zOFA=',
 BHFAN:'sha256-PvGeOFLiONCKyXaET9VY5rcbNxQo6Y7vWjYdB79svF8=',
 BHFAO:'sha256-17IoXcvujVzuoVa8JBxaJDUqS438UVzvLGEHRMbqxag=',
 BHFAP:'sha256-PpxT7Gb1PKJEUbZOdXpMO/NwP+tz7NEsabkoforQ4fA=',
 BHIC:'sha256-hKk2oB6yw1RssTWiN/CrTs2S0o3EJQNHZmRJ0evavfw=',
 BHM:'sha256-IPSr4Zd7h3S+XwoL+Q08T/pBs5IXamuYMWoWGuECPjA=',
 BHR:'sha256-Co6Q7MAZKqadtcpQA/BXL6qluny3+PZGXXVAEvov3Ns=',
 BHRB:'sha256-ufvdf7LNTegFZK3y92Q+6RyMDgRw3VH4QuytCajuI8I=',
 BIAF:'sha256-U4aCMjApqRtDC/27x+alji9PqCUv17TQdXi6qySCzJs=',
 BIAFW:'sha256-ym+7jlNvuQc5RASz8GK3bKS3IlClfKW/ELhpIM1j+9I=',
 BICX:'sha256-PlShaPSGqr2/msqlEktofw5ibDuyCSJkYpHIfqi99P4=',
 BIIB:'sha256-qjpavFKLzCCAm1CBx+ekykbpdkuTKDCNVtFDd/ipfq0=',
 BILL:'sha256-VZEzT0JPrH4P+w6+DmLj8V3T83iE0Lz76x7TSGg4ojo=',
 BIOA:'sha256-WitxknXq8xdbRjh3gVg8S3T47vjM+j9AQZIRT12Lrds=',
 BIOE:'sha256-CL4HqndzhX7TC59yaSzYqm5n53WMlQ53Zxpf75zfHlg=',
 BIYA:'sha256-eo9tOonMFrcrjbQ7gptdzVKqCBqWQ1MAdZn1P3LmPeg=',
 BJ:'sha256-HPoGtIj/hWQchmDUiViq93VysCSkqzHkvC/y2KkyQtw=',
 BJRI:'sha256-vhcj75NkBKOw9k0s+zUZt/wi7DnLjsU7eozWexebijE=',
 BKD:'sha256-soCEY0o2ICOih28EW9N8WJnh5INvSTN6hjtDO+FwQ/o=',
 BKE:'sha256-VgI3zV3CSOKbRe6tfr3yRpL2ZIhOEQID+mEOTDWiwJw=',
 BKNG:'sha256-wAUTj7bCg8SoUPHfjMIpw+IFavu+/JaUbuPzT7p8xmA=',
 BKR:'sha256-MFjRwLLvSHBdnWwH0HBFiH43PjuZulpT7irrhU/OsAk=',
 BKSY:'sha256-T0J5mBvR5ENx0tuoE+xLpwB8O/+q27iufvzHTvPK5Mw=',
 BKU:'sha256-LEreWxE7RjadfFL2sCpqdIfKJTDpWepOrAa0g+NFYI4=',
 BKV:'sha256-c36aq/B1Q/yrAC8JeyuaGcLtJc/929Bs6BXz142p9Vs=',
 BL:'sha256-4QDV3qlPfruTIVpfdMY8kgT3euB29w7MjLhnaxCLGCg=',
 BLCO:'sha256-CYzcAkEiRalV8GwD6Ys7RXblbYxxlLhHm//Yz0u1qP8=',
 BLDR:'sha256-PkUWyas6FkmBFSaZdywaF0z1Joi+yWuKBv9MWp9TWQI=',
 BLIN:'sha256-eUCHhSLfpQBHdTAaOM+OCLDIgtFzAz1bzRSrfhQcqJE=',
 BLKB:'sha256-bIu05wHDveW0suTADObrwx9mLNnuU+pfiOf0TCj7ogQ=',
 BLLN:'sha256-hEiZMVz7slyJg6Bk7uNAYbO0WQ+9oLYwhNYs95sTzYU=',
 BLMH:'sha256-S2LoPMFYtMpoQGZgQCvYKB/p737Hmet6nD4K5Cm2vX4=',
 BLMN:'sha256-kptpKA4A1ij+DWpVXvrXhP+tpv4MDYBe2+DGO0hs71o=',
 BLND:'sha256-Fj7M5uObF6gGmjklJEjwdPIaiesUgkvMYZwiznV6YC0=',
 BLNK:'sha256-xd8UeTAWwXqH69p6cbTeBOKQ+i8lKgzOJz5r6ErBDDE=',
 BLPG:'sha256-YaTm241SKEcIVXdQfBPPvaK4pP5f+B/yTOx62cv9nks=',
 BLZE:'sha256-929sEhXWIaTDwLFmIKIXGfI9fmm9sX80PcagaP1yeYI=',
 BMBL:'sha256-Inyxl0KCsHQt7fE/24Hbc1/GhtKRf+uoHJnA2LW+rUo=',
 BMI:'sha256-PILdoJonMQqKKoLpVUTLoiARMQvjgqdrNicL9YuyKB0=',
 BMNM:'sha256-vb/5WRQWxlIgyBkoCJKKhcpEduoeb+gUyVm/i6Y28T0=',
 BMPA:'sha256-r+ipRwOeyqA9xULSkeb1sqnb4I20PNRLoYNZXePLPTk=',
 BMR:'sha256-2gAsWAy2cdAN/NQuB0Mdelurw725F26WEiBPN84W4dg=',
 BMRA:'sha256-TQc/gQ8LmJG1CgWri037JaOmctpCMPCP8RXU6A7VBlM=',
 BMRC:'sha256-7dstde3iXBlRZ5Fhhb03FgHwKKRHZ1xRWJUcLZ4HDrs=',
 BMRN:'sha256-2wUvHAyuLPG9FTydUO7knu1nAUQv8+zReUwBuIolspQ=',
 BMTM:'sha256-qcqiKe+dhDhezGF2MLhlXxmq4hrZeyx/FPWiTuVjUW4=',
 BMY:'sha256-QD2imUfKBhi1qB4ElezB0b7yG0XgwM2RaAv/ge5L/xE=',
 BNAI:'sha256-hofLiDSHe2JROMhExjFuOgnriiMDq/6kZODoaXsoeD4=',
 BNAIW:'sha256-RH9sueAA5HPa/z7Kn7IUxOJbP5oOSlg/8ykLoyD/DW8=',
 BNED:'sha256-oUEmsMzT7LGSTOQfR0Wkk0wuMKKToq4CC+ZytgpTJSY=',
 BNGO:'sha256-Oa/ntM0QwP1NmwPOTurlYxCp60C75HOFs/av4N6KkKQ=',
 BNL:'sha256-4NqN9rERdWI0oNkHnN5+H4clQAB90fwRV9gWmnkOzbQ=',
 BNR:'sha256-VMJFXL3CMbwYbL37VdEuwSZ/aPhuKTWLYzQxWWuJYVA=',
 BNY:'sha256-gqo18YsA+Ac2fyTR1JGZijpUwFwwAHLQWra1AbYzMZQ=',
 BOBS:'sha256-5apqzvdQoY3NLV149rwr2jqToV8qzdldNXoekOeo04k=',
 BOC:'sha256-CIqisi5YU1354pvq7j5hqTP01jh0zih5iWtls54dIMs=',
 BODI:'sha256-uAqNcY3+MdXue/ona8RqlZM/1AfLJ41JRGXD5mgvLe0=',
 BODYW:'sha256-hGxxbPlSuLmQgsylzi+sn0bHXpOY1KJb6xRReaexnhI=',
 BOF:'sha256-jfLaqO/dMNspauE4cpf92Ya3InvDE8m0nv8hftCdKwY=',
 BOH:'sha256-UiK281BVyi/tpT0bA4C/ZWqrlrak8YDeUjGgqK4NsSw=',
 BOKF:'sha256-IGeSvNk2g3I8fkdQuZEZ4aglC0KtDbSSQSTh1MStTvM=',
 BOLT:'sha256-GhrvdgtyKLBk7Ad0deu9IZ2Ziei7VWrAL1rFqllmHyI=',
 BOOM:'sha256-PO3eWSz2wnPy9tuZqSh2Sc2XQdJh1Z4t2dRlz3Pwtcs=',
 BOOT:'sha256-WMXRdDxLsvcFiU834PyMiujtBgWCjMh5OP38OG7ViTQ=',
 BORR:'sha256-seFynmW4pU9oCvbvUkV42sU6OzkTz+1uQdY8E4Hk8Uc=',
 BOSC:'sha256-CxjP0iWkxOEp+nbOeKb+nfSaTPMeiz/yl6eUw1hXrnA=',
 BOTJ:'sha256-JMMbTh8G0SMj7U9jNL4JWY7fpvpcVtR+ClHEwCRb8Lw=',
 BOTY:'sha256-+BqXai7LG9cTd4yhmX8miuMIlpThS1NeudPDaEHdLsk=',
 BOX:'sha256-t9Aegap3nF/Zy3dcX+eLGyBA/FLeKLl0U18wrJyoJ7U=',
 BPOP:'sha256-cw5UE/G00Art1iabtdi3InCF1bwYqAI/oCi6YqFnQPI=',
 BPOPM:'sha256-T41r/+BFys5+1mQJ4Cr+vypM5bHuVW8Ky/oYrbwHEdw=',
 BPOPO:'sha256-F4mzYaSpZI/jzE3w6zYwn+bYZotpc8zrbPais8vvm78=',
 BPRN:'sha256-eoxrYqdcyo4dBPlBhghlHlHqMFHQL37jK0HNVOf5FQA=',
 BQ:'sha256-FByPBvIDrrAOpGRVNbZvV9foUu+57AnSpPlrui429Iw=',
 BR:'sha256-bRR7RXA87eMYSAsoIma34V0SwYoB5ETJRVwLZ87mD/s=',
 BRBS:'sha256-aIJLhGEfb8VCofYi9Qw+n5XcHcG1vGQKzWjU1PdL7kI=',
 BRCC:'sha256-TJbDIwrwF9UCGu86zGiQMitfLYoTlgHiPG5MeWKGsRI=',
 BRFH:'sha256-0ulK6k98rktBkAU+2IMitlHeW0Jortqpm1pX010WjHQ=',
 BRID:'sha256-PwoV2DMmqD3Kv5rE0I7j8ls+2rCFWKSOmIJ+MaWXn4M=',
 BRKR:'sha256-mR2dd3fRhEgAEbc5jHTvSDHzze9ZQkG2Bp/ruyL+6sI=',
 BRKRP:'sha256-WsznfKWwhwEgOswz6k8b5DjANcXqn/D1ky1EU2zj9Xc=',
 BRLS:'sha256-NKuANdNYLAxg3QXJ8f0rhq555H/ex/81//DhYY3C84A=',
 BRLSW:'sha256-UCEB/zJ2YGinAaGmpSZZ3ocAg+tfZJ10aK0+OgTcSRE=',
 BRLT:'sha256-OK/OXoUN7dUf0NaEWMQuAW6fTrLYJUg0RNI+aTo5pDU=',
 BRN:'sha256-kG24jUM4N03IYlJldcBrBJ9Egn4jAtDa4U1lLiAB5YA=',
 BRO:'sha256-usUWzCCjPlWb4JkHzXwhvx6lQjw8EM9Eyao9NXVVblg=',
 BROS:'sha256-4LmMdFpbfVOpLHHdaYTpTI1+024JHunXbSkgzNSxjXc=',
 BRSL:'sha256-8/Dn2Io2IFrV67LCTxHVqHdilU844yw6zc9IFFKGMOE=',
 BRSP:'sha256-SqLtHv73bleLOL1LemZ2EzlOW5402znLOGq+801kZHk=',
 BRT:'sha256-id7fp3oGFwgJcNLA2PVLvN9n2P4HakESYas1ZWaNYU4=',
 BRTX:'sha256-zv7uA5EzveK6Y+cvQqDf5wpmktI3Z3J51xgSaTWR4zg=',
 BRZE:'sha256-VjxPHkImgwJrPJAA2KVM4rl/8yydJji/Ts5MeUgRSkM=',
 BSBK:'sha256-C6aybKffMQQnKfBm+SWE7j1fyqThXfR1Uv4o09BBm0A=',
 BSCL:'sha256-nS74rUCPjqB13i6eybQ/t+0/mYYjeO1qcyEnoC1V3YA=',
 BSEM:'sha256-QfoXwoIQSYicJ98dWCTBBjpvDvDBsdv/0DjFzP8S9BM=',
 BSET:'sha256-25l17NYODuwqMYwIkD+8nfTaHikKkij9ROBNlfhlNmI=',
 BSFC:'sha256-ag7iMiCS8oqqo8o/ZUGQc7tSzWAt87XfMZOwRcB2jwY=',
 BSIN:'sha256-dEpRA+ISQiCcBkju2DRym8Smvc4OxEMBx63akXmIPPw=',
 BSM:'sha256-q5I+oksARfsg17ufDcYBYvZ9vna2ljqo41gEzMjnP0c=',
 BSPA:'sha256-2b2uUYpVmMZE9GcYKdID/HFS6VC56ggQpOMyU7ovQ/k=',
 BSQKZ:'sha256-OF3BOeGFubE2JgDPdcvsARJQRKZHkugmUf57Vx+9P/8=',
 BSRR:'sha256-xSSdLttnB6P14dON67j3kSHgsr2wgf9mrQGo/lpDqkQ=',
 BSTT:'sha256-VGspS1Uv02UfuMgIKbzAn0r34bYnma5vtyNtgZuUws8=',
 BSVN:'sha256-o+SA4oBSCnxEnCYH78V3MDKFe3XKelG55VpQikqprdY=',
 BSX:'sha256-I5PEJ4FwJ+VnVvUJcQLO+NV8pDTxFyKP/nFOBHFfT6k=',
 BSY:'sha256-B6dIFeTctYhBwBdMVB8IfayicqxHqY8qfaUo1LZXLT8=',
 BTAIQ:'sha256-USye5mc6ZLg0GR8lTKeSvQzDgR64fRdfTrYdL9Ni7lQ=',
 BTBD:'sha256-SkdNtR1I6yWbuwPohy3C1kQCnNT1Uso2Dlc3NAAIySk=',
 BTCY:'sha256-DKYGe+5eaSjrevyu34UHBtCaIGqI0OzQeuIBygdrZkM=',
 BTMD:'sha256-DgPBQNPpCzW0c0Tn0nDLMo7i9F0yHJbYEpOVHTuEIFU=',
 BTOC:'sha256-sr2LcX/aBEERSH48yIAUhjAEgdOlaxwxfpl0kqjeSLY=',
 BTSG:'sha256-SiM7lZVMxlb3RiLO4STZiwQsvW7uEvbG6rq0+aUAimg=',
 BTSGU:'sha256-+sTM5/uB5buCfPPJP27GAHN5NvUJDQvy6R+sFuIiPlI=',
 BTU:'sha256-OYOQW04Fo7zgNiIRRLdzS8rBuSBnJZhCUGJ3MLqRDc8=',
 BUDA:'sha256-TkbSU8aZfiZwMeJcmuVtPa5a4HbiYwk/VrzY6b+9VJ0=',
 BURL:'sha256-T/At9qYRntU39X0vhrCY6XO43OzRwq/hD63k0WNQbh4=',
 BURU:'sha256-lTEAJh8pZFid4KXAxU1M7NIBb9RaRoj3XJmjCKaT2vo=',
 BURUW:'sha256-8SLm32MkEZ4GVeL7m/fcvYYu9nBO4zA4MdTTsK5n0/k=',
 BUSE:'sha256-n6/APzb0uucRMHCgoTcRerYnRITf/KS/cKFI2fIXz3c=',
 BUSEP:'sha256-D7fGahyDBFRp8KoA70geJeDkuBvW/FcN1HJDdmqBhuk=',
 BUUU:'sha256-oTU6N6pqd8UFiTJfht+Uz/stTIcb/sQ4EWgNouzc2l8=',
 BVFL:'sha256-G9NZTkrDsUOkkPi4JPeJzI8kQCrxchlsQQn11oGDTPI=',
 BVS:'sha256-Cn+CaeLNRETZVT0q5UYwqtvIoiBnoG5kgNyW9eeNas8=',
 BW:'sha256-w67UPgaOnmRYPPU/1fFwnE5C/WiOv+cdy6Wom3VEzW0=',
 BWA:'sha256-fsr/FYNw0Ux2lpw0NOButPYLmSrXwdGm7VS1mDd4fyk=',
 BWB:'sha256-ForryUxOfZAd3v0zSGQRKxCEl29vbmHXgvfpPdtfnd0=',
 BWBBP:'sha256-2gt/+k8kh5Q7EA9qyCmnuj5TPeoG0ZJBn+rATeegQ5M=',
 BWFG:'sha256-/o6NG0r/qsfh9lU+Vwo0AKlbFAVSQlvWxZPsVXF+s3s=',
 BWIN:'sha256-qleZPYXEBALndsxXswDBg1KvvFdtLtU1ahNTup7hcvk=',
 BWMG:'sha256-4w3BDkkmp1hpWM4tW9FgJaJyMGYr8WyhWsYk3WDfQiI=',
 BWXT:'sha256-6Yp5I62aq7eSgfCvDGheLEioakisMp9gbROc+hoNiWw=',
 BXC:'sha256-LheX2imuF+LUguNJPGnrYTIJJtAnch0qJ8jB6tb4cpc=',
 BXCAP:'sha256-cDuNc+c+u57vQQNfrVOA2SCmZGlEZ8NYcXfMrxxOfRo=',
 BXDC:'sha256-vmFdgwN7mIMEkhqR2bVjtdQ5Uc2J9s+2VU1BLx6xX+s=',
 BY:'sha256-sVDna3iL58ClhU5/S/XK6wkzBt0z+yp+BguBO+L3U+k=',
 BYD:'sha256-xaaoTPg+b2xd8vB4vR1i61X+w+okXbix4BaBLALqk54=',
 BYFC:'sha256-dhNdvPmtvGVtzj2Cmypxqrscmq/9oAeQoPAJIDMG+Io=',
 BYND:'sha256-nPGNDWwFpQtiYvd/1ridvb7yIdznve10IrCLv2EtwZc=',
 BYRN:'sha256-NA/B98Fd/6WWgseo4CEz/fuTJr9ttQoKe7Fkt6cYAc4=',
 BZAI:'sha256-bAvZDjGVY5HSjGIvpIwfW5pgXzFwBuOcNP4ptPSydMM=',
 BZAIW:'sha256-AUYSHdtTfPcKuYUwHOnZv2G4v6Ynpj6ZRJslh1BPCeU=',
 BZFD:'sha256-AupecPsQ1eXnuEsqxY0pYU0G8b80pvZM47fiv6UgH/o=',
 CAAS:'sha256-cnlu/I34T5iSO5DOvHa/rdUuyAO0Zmtyt9tP6TCAckA=',
 CAC:'sha256-j343tfMBxWEwvMYuNtPg3vu4D7W6It5WS9uIYq2sxeA=',
 CACI:'sha256-z0LXKHsLxhWzMIFz8cRq2A9qyBH6SrBaNEjTbSAAqwA=',
 CAG:'sha256-ljrFEXSKvnCmSV3Hv+5bpGIyvyS9w1ebj2J5Lc2PXYE=',
 CAH:'sha256-m9aAY5yaI8102swb8dnQcSPHRqnGQ0QRutBYRJOh0f4=',
 CAHO:'sha256-/+wyYx3QgsWSEYSkMlyJ4wiW0H60CFcC211he1JVkac=',
 CAI:'sha256-//Qb4qdq2xImTjLcWOwZOWSrbgMAWLDWN2tBvJgk+Yw=',
 CAKE:'sha256-APAFAe0aicUkmsSvbT08rFgO8dscl0yviLolV8tVClY=',
 CALM:'sha256-2Nbg/PocrJE9i3YJWRTOWisssVXBnd7iwvPy5kuAs0E=',
 CALX:'sha256-PBY+8lPpsCG53klDbS0IDrZx5iwMixqqCzOGlhT+btE=',
 CALY:'sha256-HWEeQHNa42q68U9pIQEuvA23p4YWIorWvLnPx3/utns=',
 CAMP:'sha256-dMkd1bfim+ozD6HY8VVsWq8ZoqHdw93MVyVc7XCTmFk=',
 CAMT:'sha256-eFAOiJARoi8E8R0CIVg2r16msY8r7O7k090UfjFUVjg=',
 CAR:'sha256-mWHbEuGcRvq0rrXIheIlFQEvt3kYioSRkBNYAyzrCO8=',
 CARE:'sha256-hI6wuUvZAGkKBKctuqYkF9aBF/kyBbORfavLaEVt7vs=',
 CARG:'sha256-4j25lTGPbr4mKwUdrCvV/Tm7uvs8DHdE/S35DxcSab8=',
 CARR:'sha256-8d0iHsorZbgic4Gj7m/3VJjzFY587+ag2tQmnVowLDA=',
 CARS:'sha256-KVn3ll0tcq6gqBBVFzFHxEymDztSakJvlx0/emwsySY=',
 CART:'sha256-xt3vLoEi6Bey0Au3OyvLX3SPcfXROeWA3MRRgAfJR38=',
 CARV:'sha256-A+hAC7bu1mKAy+USAFYb+G8CV5dmkBzTt7mmg2ApaQE=',
 CASH:'sha256-Ag+R3m+PJjZhpyJrU+LYp8VzCADIpT2w1yygVTE0s5Q=',
 CASIF:'sha256-tZze03FvVUGya4KaJ0Gf2iBK5gl8CgsjBHUDobz29E0=',
 CASK:'sha256-CVmFjss+b7E5jQOcob+unUvPf1PHB7S43Vk8In14P/s=',
 CASS:'sha256-R+XIO7sDKtvvP6YT4VIMODbAMqh8V8wAwXhVftnFM2Y=',
 CAST:'sha256-vZyeY/gwmEhtNwNyDCDHlwvHAyrpps+2ouNDdmSTMTc=',
 CASY:'sha256-xlMunBOLJ73nZ4RkCJjSyfOyS2ZQlqM42F2gH8nTncU=',
 CAT:'sha256-FbBRaeiln1cRIwKXwigQbYQ6H1pKAs4aSfctmQMLFZg=',
 CATO:'sha256-9XZC+OVBcyZHFk+ISW6wsJhfV6pySak6aA1SaoL05FI=',
 CATY:'sha256-pfihiid4jIpHX2eWNprHP7qmT4jUDWcVk5pRcnyM890=',
 CAVA:'sha256-danW9epp3/V1HxJQhHz8O9gd77GeQJlgVXvewt+Fx58=',
 CB:'sha256-zXOJqpiXSLeKzYw7hvP0s9vScYAAGNqf3MN4LK3hRxs=',
 CBAN:'sha256-atoEZrFs48BHbX0k2w5BFxuHSkea3dFNmpOHvtuthjg=',
 CBC:'sha256-JFdjiUk/xCo6lVQquYRrPyENsRC9Nif7bZXyvAxWHBM=',
 CBDY:'sha256-EnpFIyn03ELaLVrpN0XcEvA5LWNHld0RFkucD80W8yw=',
 CBFV:'sha256-xGGROyPWlwWHqo8FNI+zVJBgLJ8FWNwO9G3Gu7IIrp4=',
 CBIH:'sha256-2Zs5ieO83ZK8fVnyj3oodalXEjWj4bPEgOaC7u8yPJA=',
 CBK:'sha256-bnrP6BkaHX9Q+wvNjnVJIgE0U++iLPoM0dvek1jFqFo=',
 CBKM:'sha256-LbpC1uApwFmUfrXgUg5lB6gamDi4MFtjpx98hDlE4Ss=',
 CBL:'sha256-dClPdcOTUgXnbtU3Fpqw+50tbwE4q+ZnpcY4YMF65Ok=',
 CBLL:'sha256-4UpU97D8+RVjZ8YUV2+Wgv3KPzxpGUQ7yMyh/9o9USE=',
 CBNA:'sha256-hu+rDW1KCVPf+yRrYwUZyBO40aUnve+lcWIvHHs/dD8=',
 CBNK:'sha256-IMhCKPZXwVODzk1NRW4eTULx1F0CdS0Gk6DJJ5GBt/o=',
 CBRE:'sha256-y2HvVBjB/higCXHpC9M5XsGn654uuTuVHNol90Vaz/E=',
 CBRL:'sha256-AsIzQJy+VpReT9OHD/idQ3fsqMCgfGFQi/uTuT/ENqs=',
 CBRS:'sha256-xdgiPkuhI6mLUwmx+gUwXdPyluaMJGXkMudLgKg676k=',
 CBSH:'sha256-P71XEdmt6UEiAyoATX4lerkSpi3Y9A/t9t+ynSdv5S8=',
 CBT:'sha256-vFV71+nsr47wq6+LlS6hiPmMAcp6dzWEZ2eRFRt+LGY=',
 CBU:'sha256-APnzGn15Vug1I4DU+bQvHxQtK+I/Twq/VFgz9JFdzjQ=',
 CBUS:'sha256-RcQxlC00G2J6lv6pM77cnvILgPInNyihXKTgTO89rzo=',
 CC:'sha256-e24RFkZ0wzD4NR1GPfEWK1R81zaCMozvsZ1ZwOTrvDk=',
 CCB:'sha256-4dCfWNU1rsyhxaDRWc7iOl2bYRwiz4Av97BX1rC+V+A=',
 CCBG:'sha256-RZxXRQo+TgVAnfvhQrI6lDyw9Q4JvDpU0AQm+DghR/I=',
 CCC:'sha256-/rrePEgd74qVx9uCQtl3bYb2eRF0wf0H+WZTpAqDMXE=',
 CCCC:'sha256-U+LAMH2kgcKUUfGhQ1/OFtzwqdtwoHGLssXTqk6ME7g=',
 CCCP:'sha256-2u2n9mKkdvG+8s1JA6ixigd3N6ET3D4lhdDgVYn8Upo=',
 CCFN:'sha256-zetvSlxoGXwTUTUUIJt9foaDbKJ1Ga6tvCxhfb9yjAE=',
 CCI:'sha256-YK+b2i93ywpoB2phi+Wq+6ACD/0MMHOAsmZ4zzslDFo=',
 CCK:'sha256-8DbO7lqoslG2a/yt3hjohCizgDkEE6Tewz8Ti8IAWGg=',
 CCL:'sha256-zop04mK30jkKRdUXlLO2kyW9uWLrUeWQFbjxaOrqeFw=',
 CCLD:'sha256-2Df7R1k7Vox1jL1yMeNG9+THzhkkcP4b3gMYutVsxbc=',
 CCNB:'sha256-sH1Ms4dILYVk8Iz0ck85Oy9XZVOBs86roYpSaSklgSU=',
 CCNE:'sha256-SJb9i3egsTZG3SYGK8dzg4PnCewVZU/A+J1QoM2ADCc=',
 CCNEP:'sha256-uLtZedapVc+4Odc4kq6WSkIcQVwG1bSCK/NGJ3WLwtM=',
 CCS:'sha256-kk6DGpSXHGYmy2ROfVH9KC5dnlspF3Psu29wA8RshfQ=',
 CCSI:'sha256-LhIYFC2tu5+4N6wZtNzfinVhm8mg4J/UPlKczfCSZrc=',
 CCTG:'sha256-5N+4RPlFGYbTvUjjVzCpAVTteupS3rVJ+5O0hv1EaUk=',
 CCZ:'sha256-FhQZX9IGlPsdXnnXfaWWT9W7+PwFkCnYsHuretP7Prs=',
 CDE:'sha256-EKnjWAuqaQBEXk5X8i/3uRoJX11e6a2JQawkTeCPhaU=',
 CDIO:'sha256-3mBNccuPlvJUPY8DOT/Mx5E+s6PFZoXe8Y5mZd0ScUs=',
 CDIOW:'sha256-7LJ6suCAjqp/4QtdKPR0nFfCMVcNUeSHpUqpPn2/ZFs=',
 CDIX:'sha256-fYPALfNWNG6VBoTkGm7OF+7MJmfd/radg/GvkZj2nPQ=',
 CDLX:'sha256-SUa0zEqo+zm7luHt7AdlskVC0DCfVbsjwUjcPmihdPg=',
 CDNA:'sha256-Vrpj0U6cr3PoO80CnKU1L6O5yozccIw8fczc+FuX7M4=',
 CDNS:'sha256-tdo6L7Mm9ce10Emgll0k8uJ0r8BZVHixz5YYMYiyahI=',
 CDP:'sha256-F+SM3oXG/MxmsGNR04B50JCdLL3wD5KqjNw25/ipBrE=',
 CDRE:'sha256-nlLuUS1ey04C6sdD5oj2ooZt2Zwp/PjwP/K8Ej8UMro=',
 CDTG:'sha256-s5ob5sww5298q4uiVsAkZUuT79T3DIYi0X36qq9JQeY=',
 CDW:'sha256-zoQraEGHBVmVXfe9gKuIdNQ7wlODnhSTURsU8UlrDho=',
 CDXS:'sha256-f0DX5VygJz5dALTDYX8fF4cNYkQBLO79r6oCasd4wjA=',
 CDZI:'sha256-0CNmZkozKYh0P7r8o/Avsbu8cf/g4rQR/+FfXbY+NGA=',
 CDZIP:'sha256-RCbFSs3ZfnRefs+Dqr+vN6bKN9j3HxyI6WHjKLSJP2c=',
 CE:'sha256-WAGuvfxnaTUlNCLQV1sQHCg/SO/roLmWsqnT9lQE5UA=',
 CECO:'sha256-Wb/uPZZ3wpKEI3IdHNwShbRno3TLiYCHZoO6VmR513o=',
 CELH:'sha256-/ibklicLgQuDmvpiH0yxvpFdg5+Poi9hZrbe7encNO0=',
 CELU:'sha256-wfdZOOluxqfsu+RBYe/QnSNm7aeLCBIeow6rnHTmajk=',
 CELZ:'sha256-+zPVkN/C75656jQJ6pAYwdx17YhClUhq8awoOz4JLkM=',
 CENN:'sha256-A6cX8WDKRlSg4sdlP7VX5QQeA57CxLBHgEpqE2E0EhQ=',
 CENX:'sha256-XDPaVB7P8I+ae+fq186DLutz5GfH+5QHFXjoTuOecsw=',
 CEPL:'sha256-ClrdAw6ZbTu7nWeP/4cNdtJN6FgtJM++A/hogykwXRE=',
 CERT:'sha256-Kg10LBbDW056meTQ3ahMYcaIZRv3s+V73s9inDv3rbQ=',
 CETX:'sha256-WP+OaSvIfhzQ3cv+OieETsHBzeLyGNo0JazhvPYzECw=',
 CETXP:'sha256-I22RYzfBABLFvEbXGXh7tbbZhiSpSu/Gij2vosjCWZw=',
 CETY:'sha256-xVnj1oQCWZvR/wwmu+jOWQLaFdvxYq2TomTe36G3VsU=',
 CF:'sha256-X0MWiloDobgAuZoB2X5g6xE+ne8yONe3hyi+XrSTEFs=',
 CFBK:'sha256-ba4oKrq7UJmOv4hGvGx5QPyJgA5jNfwwZtu5kHwrCIU=',
 CFFI:'sha256-Pu23raXl0xY2cdWWikstjkL1MAI/3+Iwx8mVNLpKASI=',
 CFFN:'sha256-U3WBeUm9qaOw7Fcv+wKj/Cf0of8nveJa2yXcGmwZDWs=',
 CFG:'sha256-tF6Z5zGkADtne+/0yB0IYRoEziWXE6l/edysKimmEKU=',
 CFNB:'sha256-2xpeI2Eomd47TkgIPg9qbsWsxNme/wKjQncf7ViXmuA=',
 CFOO:'sha256-ko6+ZfbP/vEINbW349ub8ABMcfLJHadMkR24uACM+ec=',
 CFOR:'sha256-IF1Pz7vpWracMEezcU1Yh8IoylvRQM2NJPkmZlAFFbA=',
 CFR:'sha256-9kIqhMSP9gboHO0XUxaV5dR4wlIKfQ2xvggYe802ljE=',
 CGEN:'sha256-Z8xeBpo6PMW9rnt9BVc9xchdjfr9Sao42HSUuf1tl4Y=',
 CGNX:'sha256-flhpnFXx2sl9+UDS4FQIv5hd/2Aw8rXRoLTTZoj7DSw=',
 CGTL:'sha256-P8Q0LkxmPhK2wtgHpeuWU0wC5vmBt/xdL/KqOVjEzKs=',
 CHCI:'sha256-+zmojG5rGbl0Hcnwx+eK+g6aw1D9Dy/VyGUM1QwiYNo=',
 CHCO:'sha256-hNJlvX5wZsJMtsmGTtxFINjWzbjxhbr8bfdOS0KiJVY=',
 CHCT:'sha256-kq24caK8Emziu6GA68/12DVN9iBZHMdjnApEfcklc+g=',
 CHD:'sha256-K698r2qpYbSk/jI6yFZiJJ25KhfU3iAgVm29vxIglto=',
 CHDN:'sha256-8J/HhDo0Ok7drV/MnHEVzRufGl8qFJ9hTfsnmAfXzic=',
 CHE:'sha256-QlswduAHX+NYWtteXRJ3UPdDuU+Bi9oD8Nf2MmygmY8=',
 CHEF:'sha256-nx6ZvlN4wcepKWTdImdC9e0/UeAFF5u2DHAR+i0JsfU=',
 CHGG:'sha256-iTLhoD4u8LK+yGEPpjcf0Vo1/IuxNspAb4XS76wdPqY=',
 CHH:'sha256-S07FvHAbex++Qqy+1N2hLszsOSKAz4Blbn2beHIAoLU=',
 CHKP:'sha256-Gl4CtNC8PUq/ygpHt+d8rpGGF0tK5snK+VYxEzvSfUA=',
 CHMG:'sha256-IHiaVXIFH7XEWHESVI+X//zRXH89uxQ7gzbMtajlMgU=',
 CHPT:'sha256-2hUfVEgOWYwbK6p2XpffezYx1f1J0fG+dQ5MiL9rwJc=',
 CHRD:'sha256-B0dCL8jB7ZUdHVUFhDC5fg3VJfa4PZnptwW2ceG4HfI=',
 CHRW:'sha256-bHpH4nY4cs5dF+HTYSxEBGUCS8TrjIwhhdgICH5H/I4=',
 CHSCL:'sha256-W5forEVN4lqUzkFFjrwhsAlIpGLoXm5qjxeozLR5Pg4=',
 CHSCM:'sha256-MPa9l/EgJfOMB7p5S2cJeqUHFdfbE8PBqQVW+TaPd5c=',
 CHSCN:'sha256-IQJqdSMobzVELxjwsSqDSvyzx6hS7mBzKDSkW+znDzA=',
 CHSCO:'sha256-p2JCMFY61K49sWvcyMEsVJYNdpJwSAPuH9nEPxYg45M=',
 CHSCP:'sha256-x8ilCTudvqj/O+oJcYkGB8zPqldJuY1C6wU4BtaBNzE=',
 CHSN:'sha256-/sMN0+f4FYr/dAuHuXnZoLrrDXqm2+MD0wpOO73UCrY=',
 CHTR:'sha256-WBahA3HxpgbB/0DSOhCFBOEPG33dKnnKAgOarSf11uQ=',
 CHTRP:'sha256-VcOwp7J310he5l5t1WMPZxtptjJD9Lmj7PzDl7gnBr4=',
 CHWY:'sha256-o1fqJTXzwX74UWleiPSqbNOPb9MUlVxnVbfabEifhFQ=',
 CI:'sha256-yxwl9LqUOOXcwQp0bH7texcvXqVEHWr7Pg50qDtBa6Q=',
 CIA:'sha256-mUWTKBxIIdYjzVyT71hSDSt1B3zcDCWzUpDK+5BIs2g=',
 CIEN:'sha256-U6ultegic5CI/p+DZYXqHBk2sJ1KS6nUFzH5rtLE3AA=',
 CIIT:'sha256-PJg6mY+qFB8mD04own+OtLjIbNqOQRH9TUuNNCbY5t4=',
 CIMG:'sha256-kF/I3a4WNPSe5oxxQCMUrnTMq2DCSO3MRW4DhnqqL+4=',
 CINF:'sha256-idrqi7uLUONYE4txXvDdlh8uR1Qo64SIc6dFLWYVpHg=',
 CIRC:'sha256-02oZzS1pUBN4toVpXhZglN9TdK0CPlMmu1O5QDebYfE=',
 CIRX:'sha256-dlZfeQ4YHh7zv3lQtPKW1VS3wTjU3mrkuL79TgIZqAU=',
 CISO:'sha256-IVSKtyW+nDkUHCl/JcQxPPgzl6kOekmow7K0zDxF5OY=',
 CISS:'sha256-tbg7kqgtjGH75OgNjfVX+cdYiIv4dwFsoaMHoUO8dMQ=',
 CITR:'sha256-eDSw+RBCeP6UY9b1UxfSbBTBIAi32FnZy2Nol1ZTRxk=',
 CIVB:'sha256-eBM9eNBqlJ6id8Coxxp0R15G8Q94Vuhq6caQ8uBCJho=',
 CIX:'sha256-O+WWa3Evrs/QgHMmp/KRwGLvCWEk6X0F6EDG6ih8EEs=',
 CIZN:'sha256-JapyL0ejiODy1Zf/rlNOvgoR1DH4n2REHN7bjMm7tm8=',
 CJAX:'sha256-dcQvmn92sU7zdpUdg+tTfZw1rdNYmro8vkdlGBGlxxg=',
 CJMB:'sha256-XD9FU2WKwSDIc0GtW6neu9nMA0RIwXyGMAk3XpOqQB8=',
 CKX:'sha256-6ti5qE4RaKCRu0sC0FUwau1Cqoa0AIztBi/za7Fd5/g=',
 CL:'sha256-RKwvetzpE7732JdvMxXHiXSdBcC+R/LJKIz7/zKFyoA=',
 CLAR:'sha256-pP3wHohthn+dW+x1PT1tTgEZfmHHcKCmG5a5Qen/r/c=',
 CLB:'sha256-XDOmr328hWcEBZtpgsvVb1vU7ifaNLpmDHfcS0WoHek=',
 CLBK:'sha256-FnYPn5Mj5w1wu0ygyov09dfifP0ean5AHCSqEc+HV8k=',
 CLDT:'sha256-T0GFngT6Wxw6+aWkKK+u4bFOUkk6P2n9FC6ynlZ7EF4=',
 CLDX:'sha256-xRqK7Mmima5RiW5uyUVMVCKpVDMcUzpr+ElgvBu2lpo=',
 CLEV:'sha256-/eIeH9ICliZBDg72oxUXHfTbc5SDuWS8OTBktuYB13k=',
 CLF:'sha256-4GIHZrvB9bLS6+yETBR/44ze8dbrnNVLEpKxxjvP7DM=',
 CLFD:'sha256-AnfV8QaTzkkOeooxhBCuMJdSp6XoLM5tiCdFiD6/BX4=',
 CLH:'sha256-MWP68jhfdp8qoYRq2kos3soOSUJ0yWzV0GBV31K7gsA=',
 CLMB:'sha256-Pwm1AvTIP4m0bnCcv7NyPNgWx29PS2YoqcSSeGvvWEE=',
 CLMT:'sha256-DBsR4iRVm8F7Mlqr00fel93XVwLztdwHg2ckEStyRPA=',
 CLNE:'sha256-r2NWLCTfMnpXK4RsNlHtWWVEL2NtUkIQyMWmj2Tryo4=',
 CLNN:'sha256-JZwRIc3H6bgW+GamAtGcrgTj7yaOsTYs6V0w3U7LjiA=',
 CLNV:'sha256-1xiLD/nnZguA0JDR4f9o91sLqH3Mqx3PrW1tZG3RDJY=',
 CLOV:'sha256-nRwobzDQOE7M3pTIvG5sSmAttexwwO8S2BZDAu7f7pU=',
 CLPT:'sha256-CCIAxZm6P0nuN5WaOV6HSbkRXJ/nv8D3j7QChEhF7a0=',
 CLRI:'sha256-6hCNzJjdXd4fxpVLIN72Gkf0yRnzcYDwqNX6nAMJvX0=',
 CLS:'sha256-sKPp/MvjCtDfH5aL1gyV54MAx8kGdOmywaLnFBWpvtI=',
 CLST:'sha256-1PJbvMKzO8Hir9GHpJTFWDSxK1lb58deH6iHKhvA+Dk=',
 CLVT:'sha256-yhQw/aJim6uM5AzObb0kyUob5WTuVREAEnxM8gzk5BI=',
 CLW:'sha256-TDV9InGEyxW4JxmDYoWru6YHBvMCETOFYIeNydu5zZE=',
 CLWT:'sha256-0/Hl0E+nORVNNjunDHrOVKsxxR3yDd+HKyViWKkidCA=',
 CLX:'sha256-H0R+CIsejE634pZSaonH995G7hP/cQvGOV7e2Ca134A=',
 CMBMF:'sha256-hNuJyJ0jIpvdakPmv9Jig0bC89fgU/ToGts2d5I2/1g=',
 CMCO:'sha256-VOFWk3BKC1x1C/s71shUDB1oIoG/Ny+lzNOEmdgX7h0=',
 CMCSA:'sha256-hZZcGv5VeaaDJfB+4+ptbVJ8Dpjba64VqEdxGWSDfrE=',
 CMCT:'sha256-D+OYpHmwbjiJQ/TYRIXd0UtJW+7iT5Cqh/vlfGzala0=',
 CMDB:'sha256-RND2o/PYUsLw08o0r/8+Zb6+LiJyezTYgzn5j4hINW0=',
 CMG:'sha256-NqfBC7sIkonSZ7kfe7ImYtBQAEbAhapce7TlgaoXtVI=',
 CMI:'sha256-fdfKv0hlqJMiFJPraz9OhdSV3uNEno0ALKAGtbt9dvM=',
 CMP:'sha256-HiS7/ljY5I6oi5/VTFBXrcv6tvAxAwu+Z1ock2Yo33w=',
 CMPR:'sha256-1qMY6UFCspm7Kbuzlr96U6wA3pBVpcZNWLSLeTbQal8=',
 CMRC:'sha256-Jfve+/zZZKgtYvcWcVWlYGdlIWE+NOzgkFAQzgF+TMo=',
 CMRE:'sha256-470GaDCk3M1fA/A7md8LOqkH8t0n1YCLSk6wLAN9Nr0=',
 CMRF:'sha256-g7UkgAskEW6gUYh4SVgKdg8OojnXOs15jpobgryB6no=',
 CMT:'sha256-++QC/j0lZvCmMtxvG9wt2g0YpgLwQeJebu2VQ8xjYTE=',
 CMTG:'sha256-jZ5Zv2YiTap9ri9iERXNK+7XEwGmYq2O5lnwUWkYfNk=',
 CMTL:'sha256-SkYHlA+mkTOuDD6WUoxL+czJoRKs0NWusy3+r75XhJc=',
 CMTV:'sha256-YGuLhn52V3yBB+OX7vO7dkVEuV8l5xrAkY7HBaIdPaI=',
 CNA:'sha256-XdhvDSQ8Aqo9f/e02jcXaYDKqlLO7iGZJs1JCfpsVpQ=',
 CNBX:'sha256-T90SIHXGzDNsDl3JsjfwLJktx6F/x2VasK0xI7DuUuE=',
 CNC:'sha256-gS4MBmPIF5Fz5CN1lJsPoI86fSq4cEc8AhbcOt7eT/E=',
 CNDT:'sha256-NHFf2xYbzZ12RwNi5R/ZSOJgc9Ohxx5OpuoN1cHj1C8=',
 CNET:'sha256-B2qENeE0hwyxkLnmdckK6Ay0s/i28XdbkBopQDFxXKs=',
 CNFN:'sha256-X45DWFLrbG7TGH1CSCfy6B8fQfytgLOoVnOVqR6rwbA=',
 CNH:'sha256-1i6hTtm8TwdbGwsW2HVd5+mMvMri4NlAUBDPD62IHn4=',
 CNMD:'sha256-X3FUXDApLphflTUE/onV/wnfG18+CBvEsgQkiEUaqTU=',
 CNNE:'sha256-I1Q7ep+5EhcT7PY1RzOcY987r7/2/6LNnR02jKUCE7A=',
 CNO:'sha256-6uUO0RHUUuIbXyd7zmRlBC+zKadqFl6VzfdaUTr1QoE=',
 CNOB:'sha256-Rptc1rqM4hVytbliPuLfUCRC9+NIYO6p5p/KqWe4MqQ=',
 CNOBP:'sha256-O24JQ30lHn6c+Hg81ppBhgYYDBjpKC8SUlnWwo7IQFY=',
 CNR:'sha256-waU+EC5024Lv/fnOX9ajOpenhKlnm1cwMiPbjjJcD3o=',
 CNSY:'sha256-dP5kj2vmwzp/tRsyEgxLUfzdBvH5xKXziIGXC90m+nk=',
 CNTB:'sha256-TST19VGYWgpha5NmIikkI/mTkLQFw/if2oNgRDBTjyU=',
 CNTM:'sha256-b8ODaASniI2vAXDfsU6xYcNGw5kJflj+4aX49HA5QGo=',
 CNTY:'sha256-GnqmlxGmEmtlK++babxpZA2xaUZs/jTldXrmF11FIyw=',
 CNVS:'sha256-3USPnTYgGCgbntxX/0G9j5fZNeUM0HzylSJftYLQjLU=',
 CNX:'sha256-W3uC/0mYm8s8D2GF49KZsBukeCMWmeco/n5Ou59Cg/k=',
 CNXC:'sha256-GVffMQQwqY26TjN27ChHzx0tJLT5D6nxIWHnp5ZrliM=',
 CNXN:'sha256-lhQRmnGNjfADlvF4LdpD1IvoE9rPnqmaJmkA5FhASQQ=',
 COBA:'sha256-MonNNAfnsS/PhVR5x1BkQw2qX5WcHPlbFD/SjECpayY=',
 COCH:'sha256-U4l135GgVu7EDtVKZZknSLDsQzgpFJpR7yoIHZJgCGU=',
 COCHW:'sha256-S9IWslfjcUUXWcrNlxT6LzxvsGfBT45h3UV7n72W3kY=',
 CODA:'sha256-57q2DXjtAGVq1bpmd2MFxOC9SzS8crFZSr74rvEhYDc=',
 CODQL:'sha256-vw0TY/uZPX0AOS98RHj3qINVAneihzvlH6cGc/P6y7c=',
 CODX:'sha256-mS9/fBUxl/41dY6UNt82fYifTv27nyx+95rhcZ6tMYA=',
 COF:'sha256-KFf40q379E437Pqzhf6FhDRb1/VmMOCvDVdd1kC1dho=',
 COFS:'sha256-yYC2Sf1W/XRa54IyNX0yBMAgWydGc2IqBb43u4mgasY=',
 COHR:'sha256-esAu7qBEqhk7FfRtPu5W6gudo5DBr/bQEWOFwLsXjx8=',
 COIN:'sha256-V62wr1paGrWbBeGs7W6hMIfgOznVdS+3irnTUE3EVLA=',
 COKE:'sha256-LQg5D4KgWKzUUpIpdXxdLMjcf5xPAs+G24PMiAzWcww=',
 COLD:'sha256-zpuUxKEUJaPCwzQo8CmLFpNn4uQE5P6JOLhiS3xhpGg=',
 COLL:'sha256-A6fSDdRWOCFt30dTaFlHUqS4yQRXWEfVvppAukl5yzU=',
 COLM:'sha256-C0uiLsHS60sPZdYfzki8BgDe8d+YyiA5Hlxm3ybhS+g=',
 COMP:'sha256-jRc+f/cmRjCM0hlsMyxQYYhXuzFkzN+lgnDnqxyzFOw=',
 CON:'sha256-28ZbE4y0+dhI6LA8ZQg9qR79PrX6OD/UEQ+JkWyWQ24=',
 COO:'sha256-c3tAhUPXj4FWpoLCsTMVbncUhkc3b2S+P+wTXSfMh2I=',
 COOK:'sha256-HDj4CV3y9R0iYaaXWfuor+q2L/2yJPh7uma3tsXFvw0=',
 COP:'sha256-YwpIhG4gDPXfj2czrRhDgfVoL7fFvVoQFMI4DAK9yMc=',
 COR:'sha256-6ZurzY68Kpvk//fq2I3/Ww6MGvmeYzOWX8NnM6Gbvt0=',
 CORT:'sha256-CXaiZ8L8IR8J54FiEPkitDzyafHgFPAvXl8JT88hVbg=',
 COSM:'sha256-g70TqKT+jcPxEgS5KZVI9q0cjqvrk1BqS/FLu6pMWxM=',
 COSO:'sha256-q9wcnWuV6INfkPAratqxCb+NnwG++UKnCPYM5axEA8c=',
 COST:'sha256-2V5Sewo9mOp05CxNCA5tsSR0RT39QUHiGa8ItYUKWOM=',
 COTY:'sha256-MYhCrputkySAUZhJI0HTMhnszMQZNy3Y+d4gOD1DqW4=',
 COUR:'sha256-j99EE1sx7aHvHVM66loVMLm8gFdRvPk41SaxjiJYcOM=',
 COYA:'sha256-/HQUvh2ELIS37PVtGTJTUBBnw7Qbbu8Y63JaYNi3pck=',
 CPAY:'sha256-EliL2UShM6gCPwWM2D2u9ha2/ikAuvhfl4yD4OtpFNc=',
 CPB:'sha256-LT14Z6TrLwi1bj+jJo0y1phRleNssryAA+w1dLMtQlw=',
 CPF:'sha256-u4N3mF957AiZK83fBTAooHVZe9RH3c8mOheKJJp19Is=',
 CPHI:'sha256-SS3orNDMm/rbHxDMrruuoF6PX+pxDgaCno0i+iR4hvQ=',
 CPIX:'sha256-UVFeR1paRdwcxxz55iZby6snXMk2L+/bC9LC6MSwWiw=',
 CPK:'sha256-LWaocSp1/zqFsERDWgD1F5QyCD6hBx1i3FWkqvxbyMY=',
 CPLX:'sha256-Yfpt2EdnDQSD0QbZiQG2R9apazP9rZDUVS8zAC6nN8I=',
 CPMD:'sha256-kDdIVPF5UUmfKvWolBlDe977FpweC4xZcOgHw/mGYV4=',
 CPNG:'sha256-V9SMLvyP5FuZzdzotT0iGejoA3i4JgiP+jlG6WZjpa0=',
 CPOP:'sha256-qSPNDmkRV5uOcSF4yHs8m25FN7WT6oXM3p/SzpYW8gc=',
 CPRI:'sha256-79hkE2q2lvTBcHXgYKuryTQQLgAtS+E+14dai2kGcOU=',
 CPSH:'sha256-dnS0dftDVKH2F1O+DPd+5JWJiFBIh7C83pDWJa1wEI8=',
 CPT:'sha256-9tAgVfNZaC/5tjuL/QkgOi8oBamB0zjWL7MZPsYRZ2w=',
 CPWR:'sha256-sFE5RqQb6hbYYTljdCD/lUBnQsHhfSRCALi0S03Oo3M=',
 CQP:'sha256-2P1HWCtiFlLPGWVJW/qHAFUGDS2ow+KxPaQFE4bZlgE=',
 CR:'sha256-MPWI3V4u6NUn+Vx7EYQsZYOJjmNzdOo1dNSzvglvcDk=',
 CRAI:'sha256-7b5FzTa1/WMKAQ3SYFfigoFS3lQHzp38xAN0o6JyHD0=',
 CRBD:'sha256-op9cJ+gQUoUGXwlkm9s3BAD14n3/tyAKpHvWSh2B6ho=',
 CRBG:'sha256-AU+nkJ0GOycVRy65zFjRvNoTo4RAcfYlfMAiwd7Oq80=',
 CRBU:'sha256-07iRM9M5/i42/PviD80caUJU2wmgQ34cK0/S++7sV7Q=',
 CRC:'sha256-dIF3qNYDnDVPG1MOT96/ORhhj9bhDtmnNbJ+Ph4Mr3o=',
 CRCE:'sha256-z0vrq9XVrpHFnCj/EpvgmQedq700mx0ZmsxjAzvWBAA=',
 CRCT:'sha256-8qxy0O624lv//YRryoG/Tfr6m/+T61iu3Sdpw6IP6R8=',
 CRCW:'sha256-C6mN2npm7sYckmrT/FOtYglWDYBgcARco/EUY0gnRWw=',
 CRDF:'sha256-rqjyOfkpnOqQVjTK5/AzdBZ1wXYc6QIjBzgdKhe1NtM=',
 CRDO:'sha256-wdDfpsFw2fgRGffnJ7+QxpcYOC5wu8FBzSzeDXCGYos=',
 CRE:'sha256-LPE7qGxKlF8zdUyKcIZpepD8G4aEit8oHhekBY6l7GA=',
 CRGY:'sha256-5thsrEYugKTrj/qwYSbar291OKXHYxAOezYcTLlzX9o=',
 CRH:'sha256-gRkByfaazz9bWb3rkHzzX7bd17oZDB4tF1N2WX69pSQ=',
 CRI:'sha256-nOFcMIlX9YtlO9BRfmQ2pk6tKbwfkBZKOImptfyZad8=',
 CRK:'sha256-T87fNaUMEQEKjvtjSMi/uWNngIF/q03VFkji/pEyTDQ=',
 CRL:'sha256-Z3qKlyACBWIVFnB1e8mVjxoCWNv9l63XH5pW0wyJdVU=',
 CRM:'sha256-wX9a6axFrsN8INi6qNIQvV00HUHkCfMr1O2pNCfsPcY=',
 CRMD:'sha256-4C+fKUqQJ9VQBgOrEurHTOrjBrtlLQ5i3WgObEKIGYM=',
 CRMTQ:'sha256-KYyl+TMJwv+wsl5kjlbLfV3WzGjOlfUngpJIRCcGThA=',
 CRMZ:'sha256-bwMiQ4YSjPm8iprL8/iE+D/vs+uuJJ14s8jKpjfCvjA=',
 CRNC:'sha256-QwoRXqL9ndhzfA2cwWAsF9CaTQ43l9a7ZdDfIy+Eay4=',
 CRNT:'sha256-QcJewhW8bS0BYyjl+KVBNZMu08saLXaB2EoV1It8YOw=',
 CRON:'sha256-tVURvthCiplExwFtwG7oVkIjpKtmG/EOub2asCjewYs=',
 CROX:'sha256-KWRH6nwtna0UDlwO6irqxfWVsTmf86XONTvSPTb0wLo=',
 CRS:'sha256-+Gr2KRe9lDis8Xcdc5Bpv/ykSaKFJwKcRQnMlFoRhfU=',
 CRSP:'sha256-WpZZW4GblN+VATvOCVlRMZ2z6kkc+TZzebEW8Aia6Wo=',
 CRSR:'sha256-W159kZQVrUu0yBy86pmL0ALROgtsWcTHI39NE1uqE6c=',
 CRTD:'sha256-F66cYRcZCB7exTiRwGguWc2rJCl2FB15ZOLpsY8cxwk=',
 CRTO:'sha256-NjHCA7gB0oJ6iHyB7cnFUSsDwn5OIEbk04S8AuH7T/8=',
 CRUS:'sha256-G+GUeg0ihnEnYfadf1QA06OXgQ87KPwXSSv6UsWQhTQ=',
 CRVL:'sha256-lMYBiMLFBZd0VymO/C4gI4oOQBWCCv59XJ3BRjMcomg=',
 CRVO:'sha256-9psAQQ0bVNxiCp744ayJOQ6XJki6iEjOeQ7H4zyW0F0=',
 CRVW:'sha256-h2/oNXObZwpq18wnJScxPrLtDTNAyGhst2e673xiaF8=',
 CRWE:'sha256-OYeYmLrR8V2Xo5XjNwDztQIud9B7RZD0Y/RtCw0Eki0=',
 CRWV:'sha256-9UfERe9MBkYwrPMWgHhwZl6i4YRJXW1E0Z140TTyRXw=',
 CSAI:'sha256-0VAlXcXtcxvjw8bM8QNAoE1EYBP50P74nbCKFzZNDmU=',
 CSBA:'sha256-5L3tb4t1llB9hs0ZlCQ6Lmuq+7/mxrsRi7kNg4wHSLA=',
 CSBB:'sha256-JOCm/yflV2MSRK0XtVvHsQF17iqXigRaFCQmZSwJ/mI=',
 CSBR:'sha256-oc5SCVtv2M6WxSbrV+2EsyQoOD5LaPag48pACjXDaVs=',
 CSCO:'sha256-C7xNKs9Okr2jdf14hL754r4NYefTXUM+1faK1prSZr0=',
 CSGP:'sha256-laG2I2yXSoOE6IntEHgsHfwq3cgExXpOOwadTxX1Rg8=',
 CSL:'sha256-kEw8pQwhPPiLH2oySyBbL7GvBpf867h/Xy8iHLbs654=',
 CSPI:'sha256-Vz3l1snckXrJoINnD8Jb8jC3ebahnbxAOny3YERyoSw=',
 CSR:'sha256-IRzJil1CWxpkxUSVE9/dVipkc/Cd7ABLUl9leisUuDc=',
 CSTE:'sha256-YAXLtmFnHku4JvqmR1FY/HooQ8DhOTsV64mes9SVeUQ=',
 CSTL:'sha256-uSRBEcw/WaN4BfmrV4qaQHh9ubJSFfAs63ZPCbb3yXI=',
 CSTM:'sha256-lHgO4mZAopxtx9MXTxhRNMBHTQRytxp4gbEGGUifYMw=',
 CSUI:'sha256-3B9cV8X36yKszAaXWOlwJURtXUDYGcFUhf0LnWnPkjI=',
 CSV:'sha256-GbTa83SlphkrRZW+O5xI+69PIazKyfaRtXl6I65YyHM=',
 CSW:'sha256-fVIw6Ve1GCfajDIs3oAuONyuiR6pWUeF4/7grwspR/g=',
 CSX:'sha256-J796DoviLTGkyR9i7grCFh7ZjnykMfmWLqiiaV6qftY=',
 CTAS:'sha256-BA33XVqEhzrCvgHeznzg0G51tPQlUGX3d9r3gwiUhHA=',
 CTBI:'sha256-Moi9ia0syWV7dyf6ZuQrXEAHi9fR+7s+1NIIqGmnaOY=',
 CTEV:'sha256-MXiJYhgpOAaZaokj8vJnUJ8Oq8HoRnErSoeCYKFbfcs=',
 CTGG:'sha256-ESZEHAEwrwnqnEgKN9pdD1pPXQPk0eeMRw2xYi8nAzU=',
 CTHH:'sha256-thhDJXcUpYB+oMtl/u8nfOhV8FQnISzOwP/Zrr7QHqo=',
 CTKB:'sha256-kOtAYw11273dz0ezsxQX+KlWiXw5rsz1G0qIoDWg9Ws=',
 CTM:'sha256-Uq/bFZdBXBQmJ7Jllih0NGGGrkvY4KfMkU/5jZdfQoU=',
 CTMX:'sha256-LG/pPHQWrzOoCfucEOqdMzp/wMXz7czHDMawXFOJEkQ=',
 CTNT:'sha256-mfa9NE4JSh9+6rqMK6T0nfpm4E6OUQ5lGDqRq0bMuyI=',
 CTO:'sha256-zWOikkzQrdxAIumWFVRPA1xiiV8bT2rfTPCoH2x3b6A=',
 CTOS:'sha256-BAjbmsSiG90ZqDm/lqZJqz1Naq5yzGqSvcu0eLjEwy0=',
 CTRE:'sha256-4xQdMm9fEAdMAvPC3ibcZBp0okLLWmLoa6k3t/j2wgM=',
 CTRI:'sha256-Wsvwn/nNuVdTJkV51BdqIi20/971+yyy60bsI02UfJw=',
 CTRM:'sha256-pmFvf88GamD16EOv98uI1cSryEtPRfGkb5nApQR1QSc=',
 CTRN:'sha256-IOX6VNF9FaXo1DhiyYAWBTuMEBh/Go6dw4AEcGiuTcc=',
 CTS:'sha256-r/JRb6ELSdy3FVR4LJeFMRMrmRle/Xpt/WR2T6C/PgU=',
 CTSH:'sha256-njwfYGkoZfaHccN5a7uBpgTw9JlLCX07baILvy3dxpA=',
 CTVA:'sha256-PBC6onr3aa4nzfISVzJEQuOxk0we1JeO7ZeZv4zDQkw=',
 CTW:'sha256-JlR+CNXKDCFfkFTOBmXKxu3OToCJaDQqqZmxOABOAB4=',
 CUBB:'sha256-/7N3zOKCXlvsb1NPjDnFu+PUXxb9OfEiS/45q7JukvA=',
 CUBI:'sha256-6u28NXXiYP6bYZmMRnpsRjySpuUWO3pBAa8qWW//sTE=',
 CUE:'sha256-aSLYZEjLdVu+i++hxFipo88aOo1ZuM/C6hpbp1WCZzA=',
 CULL:'sha256-hRzp3Wrqy9hwxkST8hLXM8+sHNe/7IoW0rR2P5jnUPw=',
 CULP:'sha256-q3r2O7u4ZebwlsCH87qmhmqqqnz8yTrOp+wUIC6+FMg=',
 CURB:'sha256-fdhdoiBWjUpQ6Xc6Pr+UAVyqcX6Oh/4hzZ3Il2E7Kd4=',
 CURI:'sha256-qV5+sdO/+RoDP1gYxLDbm7AwwHsISgyGfvEfStOi5/E=',
 CURV:'sha256-QyopwsRmVdyQYBl1zY7EVBMJ5DiKRAuiXbP3YHC1Hgk=',
 CUZ:'sha256-l2Sr07/Ffrk3DkXPDySp25LirAiJBCyZ64IT9iLuRnk=',
 CV:'sha256-X9Zh4gwosW1pPGqgEc6WunO4AW1aZo+SG3z2U0jlfDY=',
 CVAT:'sha256-qtryNKQuEDGcwHy9GAlqChpS2uS9FHZHbxbgEYFt1Gc=',
 CVBF:'sha256-MYE5OMmCQgLMHUqXPpN05VOMvFDJFjJuke1uN1CTIVU=',
 CVCO:'sha256-FFsGkNyCIQjWjrcIbVAKikk5nvKdqQqAf6HQIUF3P70=',
 CVEO:'sha256-f4j8pQwhFKkqci13PLa8Pro8m/CmI6wJuY2tCZkngu4=',
 CVGI:'sha256-0hwhFku9WeRUKyT2jfgptPr8frKT/1owNwK0JeIvdMA=',
 CVI:'sha256-N1NYe/cO+IWFwRV3f7Ib4LnSFc9wMhlWLuYfnxx8ugI=',
 CVLT:'sha256-lUSDz2FQubpX+H+7d5VSgWCMiabn0tZuH+DH6+S+ezo=',
 CVNA:'sha256-LjN5BVgWUySc3yLI+Q022LjeP36a3kcjHopix2IHwds=',
 CVR:'sha256-yfmzx+yY6YDtU9oArgPD/q9ODPlNhDhUxJ9dzGubtUg=',
 CVRX:'sha256-bRD7HZwr6ql/lP9Romhmh7PeFDvtxJ5AI5PRTqrrLDo=',
 CVS:'sha256-oNoKUQaPO5+wlorZDaVEt6b+6pURSWMjyfBZ88WV5LE=',
 CVSA:'sha256-C2CJihEGvdnIjepQQSE4Utll5jvCKs0hm1B788a4qVA=',
 CVSI:'sha256-F5VSlfhpZuSX+OgSQafxMkK2JyZjTeBKGxxEihbysrI=',
 CVU:'sha256-/zEifbYINuRHkTYRQH/vv8ovMte0Y3qicZpqg+kEDdI=',
 CVV:'sha256-mKZoSasMyLfewdw3I5O61OyEeYrj0bcozbMaqbVS8YQ=',
 CVX:'sha256-O8MiVhTnYsZQivK2lTNCzRpX6458cjh3+/qB/IY79GM=',
 CW:'sha256-dI46AOvA4vMcH8+XMtEVH4UZM1Rldxz8C4aDEXhkhpk=',
 CWBC:'sha256-huOZ48j2aFmkjexIBZeMuH5RRqS+KsjHkmqal8f5p/0=',
 CWBHF:'sha256-CWQVyXkOfKPxiNvyqcB0Au7vG/gTFD6QmR4viUPWejQ=',
 CWCO:'sha256-iFK6k1Ekd1eADa9r66ItzNyhKI610zI9WvZuOuGnb4Q=',
 CWD:'sha256-47PSkmTJC3xT0HbrYwC/LJg0zViuYjmOtqiQ6KdEht8=',
 CWEN:'sha256-BN7GSdulJlcpLQ8urTk0jQfMVFMblKmqwNYPmMHhqBA=',
 CWGL:'sha256-5iLgup4EZEB8oN9M8giQFeqvGBcOi/9rwYjRqHebF5Y=',
 CWH:'sha256-B8u8/Y21QIJ7dyoTn8K46nKsyiYcHwu/EnX51uGKHAw=',
 CWK:'sha256-4kYu0wjv4SQ/qGDZKYgABGZMPvtjbt7H6n0GsY9M2t4=',
 CWST:'sha256-7LhJVwytvCkZlxL2PrE26FxFQv2GnRawnuDVbnxX2jQ=',
 CWT:'sha256-jBXZJUb0Z1KXpeVW2ePhjfEKftygRvZwdP5ASV8KwSg=',
 CXAI:'sha256-rnNizQ1UHoOsfv9Bg0SpuuZDUnrtI5XsfpFDbEEBBTk=',
 CXAIW:'sha256-RrNajxZmh8UGIZhSBsUzyj4HKfsUBMyIlV6An2nCGj4=',
 CXDO:'sha256-tBwPq0Hf3Q2/C41KtgLWNdjmeqW+tRwGey6NyUqtpnw=',
 CXM:'sha256-ecWeqkSy84j0cJOOG8Iy/5s+aILAD270MXUDO+zTU0A=',
 CXT:'sha256-6yRHzAxFyFXu87H90t0Hg66yW22TUkVlb2cnbwZdEyM=',
 CXW:'sha256-PDP+bs6Bwf8B631ECLQxpz/AXvIzYGoCqC1thMDOE/U=',
 CYAB:'sha256-XaA+Q8Zyyp+IzU05ee75vmCKMU/uJoCPgdcYRwFF8+I=',
 CYAN:'sha256-ZK/Raq8WjZVtL+xbUI6hlgc+8U9qtesMJf5ep6vEuXo=',
 CYCU:'sha256-mNvyaC03y5pUWcAstYd867DCvzFC8dRzY2iHX+cuNsY=',
 CYCUW:'sha256-m7H8UUWSpQh1lUQZOKSZIpGMSD5X004+1V3Yl/afZq0=',
 CYH:'sha256-TSttMr8TSARemNIJuhfjddzh/jbCr0MiqJp6otuenjQ=',
 CYN:'sha256-M8LpeU/f3DEnK3QOjP4lcwWsVOI22o2UPSPgb1k4wx4=',
 CYPA:'sha256-04BwwPZMriQl4XkJ86Nl70ibwD5TjdNRNIRUOkH6Gek=',
 CYRX:'sha256-t5gEtt8aXa07Ct1yIAl/BNcrbjDb34GAxev+Da+Rnac=',
 CYTK:'sha256-AHb5HW1VZop/SE1vkiXmRi6gPVRcdWTrHfj7oo9CPqY=',
 CZFS:'sha256-HwdLy2lELxAWFTxQkkkUVq0jbo4pNlxhZEKBVblwoBI=',
 CZNC:'sha256-gF0d2SPd2twufDcFR2VAg5sQjWKlQmtXvV4BinqzwZA=',
 CZR:'sha256-hSUQRLpCEkr4M29NFlw8STRJdHylOwhQmpvBm7iHXIU=',
 DAC:'sha256-row8n/3qWIFz6b5tLI2k1/9UUl2UrHwaUQw0AygQzGc=',
 DAIC:'sha256-6sVbDEIvIPX5ldE4R0XMTlK5jG7DqE76wwgvgk5kFPk=',
 DAICW:'sha256-WAhf798PVbTkeOjZsoi80v30iYdF1pZLMm1vPWHusZs=',
 DAKT:'sha256-jUD3mnzrBBTyacWhRhl6Deg8ppTbodoaekXmBjJAXBo=',
 DAL:'sha256-k7GHoNp6W5p52wEc6WW6ImIJHotEJywf97x6JgKueTc=',
 DAN:'sha256-oV1wAJYwUtBWd8wyUsK0ud6QGAz3Fh+hQBDx7aS5tu4=',
 DAR:'sha256-Xqa23iTSsDa0d0/7DQ8Vbz+gm9eDQNvMjPxE8fGqrGI=',
 DASH:'sha256-A4jH9a6krp7yaib/u5NRzAHqF3cTYj68vl1drDOxwec=',
 DAZSF:'sha256-EwiynwH1TzaWf8iU56eOnbwKJ147Z016YWCXDwdKs9U=',
 DBD:'sha256-KUe1hr9LaA3BL/deZXDC35tEJnL3FWdN1+W8aWo4N6g=',
 DBGI:'sha256-Qp6UKpQNCQu8/8SY4UakzfK26fDKXDVAKTpzWfrMXHg=',
 DBHL:'sha256-g3e8Z//n3XjhS6K4t4YdtGyy9Rucb0K2DW4ztjH6Ec8=',
 DBI:'sha256-IebWOFs7ndSjF+JmsPDWAangICsv6ipxDYwDByJjNRI=',
 DBMM:'sha256-nb7kWoUUBaZgJT50K4GZUg1zgolrZrpKtqFyVqY77/U=',
 DBVT:'sha256-DmEQsuUnagYGw1b63NcZGv/NpkeKYWYEwbdxXXCvXqE=',
 DBVTF:'sha256-M6g5/yi7RoEJSA3hNQ1h3dizxcQXBFLEqAL8Q3ulYc0=',
 DBX:'sha256-Ud0FcWvdX6tVmNsXVDP/SQY1fbm8tTepSHaRAokxQuQ=',
 DCBG:'sha256-T1xihyidmtAeghLolXJxaLLSvhvZb0Bq7/YeL5zJin4=',
 DCGO:'sha256-XzQSXhwT5L76N2kdubwvhBCq/pHMm2xHi6OnoNjhNXI=',
 DCH:'sha256-LcAJzOULdxJIFJXkiRAel7dVtoTFdUrdutiIl7QxsK4=',
 DCM:'sha256-8tkRIAH4LQyz0WEaOdFcP3a0ADXOu/10VifLiHwRHqo=',
 DCO:'sha256-8tjFHrUOL9ZUVX+Ye1q1VyeqOJtQjSbaDisOxxiQx0I=',
 DCOM:'sha256-tS4aaU7xTbQXaltwBNaCUYAJrJhU9o/iLCYdLDu4XpU=',
 DCTH:'sha256-TZneNd0E/xI9/IA8m4hVHxiTNBxsyEfF14jF35Q21jY=',
 DD:'sha256-ZhTlbZvmI64rit38R7vIvrwbScvrHMjiEhp1jyisF18=',
 DDC:'sha256-fvevWd9gGbbutWj2Kf4cZNz4H+RrfxgIUjH1hlxo2R4=',
 DDD:'sha256-/19/chC1AA+UOXEPX1WRXCz63qxJ7q6FF3UCDKdxxtM=',
 DDL:'sha256-Am7wfjtQ4aWviLNc/5+jUPT3Rp+Q9Bn4GuZUP9/w01Q=',
 DDOG:'sha256-aBN4XRKvgoI8ejTug0fpKcZKC2gGwaC8knXmDmwamDo=',
 DDS:'sha256-3aJ3F1GGhICfrGy9ViVPL7KSXEE47eMR5UGBVgdUH+Q=',
 DDT:'sha256-+UM7LUIOT7Y8lFOPknjuPIUnev4U4xisNc3wFDuy5Oo=',
 DE:'sha256-MLLOP1BmbJxP+0TVHLH8zSzUiCSKgJa5QcN8UrLeqrM=',
 DEA:'sha256-Q2Bb3wxGpbnLR9Mdq04qVYgWJehBynaxdk9OtB0qKCk=',
 DEC:'sha256-+7tPO9zlwfuCChsU3monZOKddbNFD7hum6q6ktfxfws=',
 DECK:'sha256-3i2qTfb+7TSw/hKaWu9Bk0WUY1MYlHtDugjHG10KISw=',
 DEI:'sha256-VLM+sZGff8OJTUjgLdqseiD+3mRzUdiDA2Dah1HEeTA=',
 DELL:'sha256-cq+AxS963JC07Ahglhh/1MiF89MWVjpB/hxZKMsQ0Xo=',
 DERM:'sha256-bEf/n+FJDHTSHlRGZBoUYunIKkvdrKqb/W3oOuhdpks=',
 DFH:'sha256-kRXuxumKLxOFbULrQOF2cBgZ/oxlRPrt0x4CH++h+ow=',
 DFIN:'sha256-fFPqA4c7etXSe7eohr/VX3MaIhbJaef7SmlMpLfG2xQ=',
 DFLI:'sha256-L0NE945DLz7Gd9azYWV9ONw2xsQEPQc96Pdz1HNVOK8=',
 DFLIW:'sha256-phxnzQ9+ya3WUqfnDqxvdgdz6eOmF8MNYCEAu9Pj7hI=',
 DFPH:'sha256-lYwWXgiSI5M2kzgRPGRDQIVRWAyKyHjEOWkkKV6OI4E=',
 DG:'sha256-0j8c9MonXdvSNfRmPSKe2fiD7h0bDbrPKuBxxr6LGwU=',
 DGICA:'sha256-GKM6fVl/lrGF5tJWBsENVh5/38f6i8NYWvu0nC9vzgs=',
 DGICB:'sha256-J3TVyknBwMzTZa86T4ZxeJtuTcpXRtvXu5Cx8x2cWQ8=',
 DGII:'sha256-jQDYAaZwTw0sIBzACBBpkiEU5R1mDLTExmTCKzcU44A=',
 DGX:'sha256-53b3lsJqwiScJpFLN/dqU3qhLqGkC2dk0zDoex/Bv/E=',
 DH:'sha256-zbm9nKTCFMsFp5lRHRIXJ+09V9pTxp1pd4sO6R9iO9U=',
 DHC:'sha256-PKsFxWrcII+crKAk/0wfBLHqMTd4ep3IrKcyoHuX3jY=',
 DHCNI:'sha256-fHh7y0p1/+iBhkNYqEkITBM5H7c+ZviDghG+5q9idg8=',
 DHCNL:'sha256-xkbTiBmr/jIvA5GACDB0ox9+B+9DZ4+vMoDM6HmA7o0=',
 DHI:'sha256-ys0sCGH+O+7Z35a7+n7pYCaWcCiIZJM4S0XpulZqnCg=',
 DHR:'sha256-KJlC1J1ZcenmSKium1KankMrmLTgxHXWC5sqOPAzfng=',
 DHTI:'sha256-2krCHa2lvyuyGe6QRUhqI0ulexfwpkhKCifPwdFWgtw=',
 DHX:'sha256-1AhXDNY1nVMZhskQrVXBW6Vuxyzw0Y84ry4xvD/im58=',
 DIBS:'sha256-kW2RPJfiiMDFQ5ZnmJPWp67aExUm3Tummyw3kiw/XVo=',
 DIN:'sha256-cg7joFCjAlVo81U/GscVRGDBlVcgLEKkuvd2fd/C0n4=',
 DINO:'sha256-yq21DK5l8ofg/yqgCQwLBEP9R5WogDCbG17N+DyV1Uk=',
 DIOD:'sha256-Uw7g2+stRmX+e3N8JVLYbOW9vOU6QTV34jkMJdu/vjM=',
 DIS:'sha256-rx/KW0946JtFd3l/aDDDdtc8qTzS09OcbvAiAR7IM8k=',
 DJT:'sha256-mzR07qVmSn44gUOKTS9RupzU4kskonaDmkLJ40SYTos=',
 DJTWW:'sha256-/nqnsDp4uX/DdCsH4wcdMPql8APKCmGWztZgOUPySQM=',
 DK:'sha256-zihXPXgT6pmzavteL2++skzv3QlRbDnFrSd0056FiLY=',
 DKL:'sha256-SubLRP3FcLXynSqaamU92RaTS4DPNHYl9jGXClxSFJc=',
 DKNG:'sha256-6gUpKszMnJMIStpMUbrzcwn10i5kE/bRoRHTeay8vEU=',
 DKS:'sha256-GCgLBXFa2GSAcQhYHnnapPIAH8XfTAUh8mhPBXCI00k=',
 DLPN:'sha256-dL9DFMbYZzO/xBKFzl01P+EdRsZsGruXNynK6nQgFxc=',
 DLTH:'sha256-HzumR5GceLvCm5kjsKpcAE/YBnJmHLEW3BrSDBb9H/g=',
 DLTI:'sha256-KLC4FeUcOhFuwQJnx5ioP6u3pbqQQEsWhyAWvAbmom4=',
 DLTR:'sha256-1ltHyMkwfC+BjAAL6x8C2DWPBctuw/D3glV37qZhG9k=',
 DLX:'sha256-CrGtnCBaYXfGUpfMyvdRBB6rmACLmNOelQHFg17Ffs8=',
 DMC:'sha256-bmp+A5HWMDf8DrCn9aV5qa9t5V2daqLDqGZTFJELZ3c=',
 DMRC:'sha256-a29ym3dHv+ktk/4WlkEuLgmkzVAGdve+9bKpb/fNU+o=',
 DNA:'sha256-mxNyjPejNJWZDEQYGD07B2JFAOwY+8tfB9K3tQETVo4=',
 DNOW:'sha256-CUpVraOAwPer9sRkLQ8kFX7tlKdV9O/SgT916LQFILw=',
 DNUT:'sha256-0BEBYnCBgMU0L2WaR9QSTNbMkNp8GT6Jq684r6HEEuo=',
 DOC:'sha256-UX7OC5K/W3g8gUrF5FWZ5wT14izXncWnFMUyUvcfkLE=',
 DOCN:'sha256-++Tlz9YEvekA/TReeBb8ToC9697jYDTZBeWPHH+OxxM=',
 DOCS:'sha256-voTyOmLtvFa1fV3HeiFHjmzL/tVVHO8jZ6PFAObqAr0=',
 DOCU:'sha256-OcRv36jlg3nJLsQVkDJ5glzoSefFfONGpPd3C39EPX8=',
 DOGP:'sha256-HC0GFjydbOiUvOlpa91sK/aKLiyJS8VIHZbqODLQSw4=',
 DOLE:'sha256-mn1bUA/MX85LULSDxDziH+v0S9H9SzOi6bZS43qNmjE=',
 DORM:'sha256-eJazTX58N4dI5ZW9K3PfwM7x6h5tdc3JCh/abRP5hJc=',
 DOUG:'sha256-qNq09wr+Q485WaumYZIXFQp4jLay8p73HcVMPIl9Yuc=',
 DOV:'sha256-oZeXa7WzcrFzdVyvdSkDRdpLiaXLYm3rbgjLPufKTCk=',
 DOW:'sha256-JSkP9OZ5btem+N6nH39fuZymre4Fma1Lr8Vze04CQb8=',
 DOX:'sha256-H/zKmV583zkZ5vwVOiK2d+Igqh/IqN0GKofxc2HvLFk=',
 DPLS:'sha256-DYnstfRuG7MubdxDmvl5POS4bVXjgdDsDswLFm//n3M=',
 DPU:'sha256-r0HaGohxL2acDopa/HA3MF2oqIszm1M0/k5uSrN1DwY=',
 DPZ:'sha256-ohIeyw4ibQQSzio1VW9L/LRIHHRJY5AHmmNZMSNo3e4=',
 DQ:'sha256-TrGLqFZSSiOWPY4nWsNpyrPIlUbU/wHsdn5YKdOm+e8=',
 DQWS:'sha256-gKR0gJmuYcXCgZyTX9tT3CwDopjVEkufeDZCT16oEFw=',
 DRCT:'sha256-9wbxX+FuFeZqaT7TfwBqwv9QCSFK7j+YXyd0QMuO12w=',
 DREM:'sha256-EjjbFdifvR64BJCe42kFAAQAt1iUy+aGCMx1UPq00vg=',
 DRH:'sha256-qUBCdGaboH447NYbZLl9lj4xxCzEwar+tHqAOFpMTUY=',
 DRI:'sha256-Jv5Ilvz1RmWaa193KB0uh7eOvmPt9pVG1amJ/bYosEE=',
 DRS:'sha256-hqeQgeB3E/Cr+QsPF3zj53p/T5UWLquP4w/5fs7N+XA=',
 DRTTF:'sha256-jYK8LitzCW8QShQN01s3cKNzWyFS2f8GEs/o09pS398=',
 DRVN:'sha256-LfkgQMXY8oqA5rHhKhdyacWUSJ9NrmqjBiQqKw6SdxU=',
 DSFT:'sha256-Hu44ArLQH/H139mClfl4PVqjeWYfSpCw06VMhvvLY+Q=',
 DSNY:'sha256-LevQowLYqxUiAPY1rv+ate0t5imOczn6+wOuITRA7GM=',
 DSP:'sha256-yvmHc9+LBSPM5lZjJQTTNLw+Nq1dkS0Pj8jazYKmZu8=',
 DSS:'sha256-Crwxg4wc0utd/jNe0go8qhFSjFumC5ReBbjhzlFvUDE=',
 DSWL:'sha256-oDF66sV841CzA7SeSoTHTjr1FAZSQD3AqkssPVplklM=',
 DSX:'sha256-M1hXKhWymtCcxdbOgZoBUuB4mpnmwPiU9bBxTfTHQIM=',
 DSY:'sha256-AsaC1w4f5LKk/SXqugwCspnLGm4O8172PxFS7ztCtc4=',
 DSYWW:'sha256-QcAKWy4ygTrTNOxoY2RZfLnfscnRfWNBw9kVBNu0noI=',
 DT:'sha256-x9gRVmGLY9K1Hxt52/B77c3hMT04074X8gooKIOhvjw=',
 DTCKF:'sha256-EBZJ5SISZ9mU94atw6o4L+yHkGCRGtdDbsWl/iJZuVo=',
 DTCX:'sha256-AU5K5biJTuvdjtABatp/NNLdA+ldnUxoeFqEA2JMR4U=',
 DTGI:'sha256-2mWV9WN2rox3EoQOPe3WdrfwYmJsovEf+QjxXIRA6uM=',
 DTI:'sha256-h0169DfJJM9OAdFNr+8+ttDy4nLyOTYl6W36Skr+nIQ=',
 DTIL:'sha256-dVNWxSNJWRuJNf2i1bxDtjo6i2CeDWmU5DJLqpdQaUA=',
 DTM:'sha256-yROnuYng8cvIX3H/2TvLLT1q9ockGuNIT2Uzs7dmD4A=',
 DTSS:'sha256-2r4MNY/dcajqUrWH5TGll63sUizoLZEjD4FKsAjv6bE=',
 DTST:'sha256-57nLN8kUtpN/U4icgMcbnNf0XE+eHAjoXQQFw9okbuY=',
 DUO:'sha256-ObHeDwo2SWu46mNfHMsIUQ5RpbBfnO1oVpCfHjpXNMY=',
 DUOL:'sha256-rMPxT42+s3yDGxNwej7kuQCmywgC89E6qD/Gho9z35A=',
 DUOT:'sha256-819tL/e5vN56RAhYFO0OopQgfkHh08YOoA+muKAdZmw=',
 DVA:'sha256-lHm5cngxHW88N75ANV9l11nqt/jxo2pZEJkwlp7/JIA=',
 DVLT:'sha256-6i2ClwLCwymLq+KOmbwQ4G5WTq6kyTHDnXhCceG3JhM=',
 DVN:'sha256-u7gzDdV0KDiLhne4ME6VJWtjSneu74klceMG7qT2LSc=',
 DWAY:'sha256-YykpdC4a9cUZJLjmn37pXZwounPazZQB+z+RRV/b/fk=',
 DXC:'sha256-B0PbBk9ATcesILSjykUReChSb+5d+iX2DMb2wY41yS4=',
 DXCM:'sha256-+PAnS+8U5/MZK2OyZIHXySbzjO5mP05wu2T7uW87wNk=',
 DXLG:'sha256-XtBU5TmxnOugH7t6nuQYbzYUejRZM8c866Lq4oQtgog=',
 DXPE:'sha256-PSFwqfM5aV2gezUc4hwKJgsqESUSPqnECMe5zjCVuZc=',
 DXR:'sha256-+D0fE5FNGXTg+KuMX+6/74nf68vuKJvR2dmgjjShkIQ=',
 DXST:'sha256-3jpo7EKjBgxlF+qeQ5q68m/PpURpkVryku2eq8kW2WI=',
 DXYN:'sha256-MAbjtZGsKX6FGIgZcsGP2tZhnr/7WWE0AGyItdKkH5k=',
 DY:'sha256-uVmU7oW1paKLb+PE1ybiC0F7bQ4JrQsC8oc/bpVuevw=',
 DYAI:'sha256-6qbmi6sSdFN1JehI1kT4bfaegJhbwCq4i00Lw41mpuM=',
 DYNR:'sha256-v50UFRzwuAXs/ARYX4RdUkWgiSM1FUMVZEZxDx96Z+Q=',
 EACO:'sha256-YjqiHvhppN5yGKAer+XMtwVhrAsXrwsnOPCFwX+XXYc=',
 EAF:'sha256-TFB9D2Jdrr9DsGeNQ4iH0j8Q8ZTbwWafa04IO1UqkOg=',
 EAI:'sha256-ik9UM9ZwhNF9M5Iu9TamG6pHMWEfKkdaqP1kYJDJW7Q=',
 EAT:'sha256-Fw0MZkeaJMdzfFaSbHqFbvQDva9c59+ESAM/mo9rRg8=',
 EBAY:'sha256-aZAVQZKKS9IYuIs0NHhQ/2K0dagCU2G05wH/zdfAjzw=',
 EBC:'sha256-lhr0LYoaAuVqevbK2LIkZ/kyBtesVXJOvflbF12rNfo=',
 EBF:'sha256-T3AzCMv6Ji/z801I61j+Ya2RrGO8TO5dZluDoTDBPFk=',
 EBS:'sha256-G3uciiHWPi6SvxhaOW6DLB/GeduF6SIESQrR9KIR9/8=',
 EBZT:'sha256-N6zUO8FncxYcoqNgkT0mVSvwG45coTOqk+ybDkil5fw=',
 ECBK:'sha256-wGBPijSVPbsogGUpB03KnQt1Kr92f/tCbvs9IJD8A3M=',
 ECG:'sha256-LKLq1C/rSZhqP27BXvMF/C6RekoXta5fjJDaYEvy/Tc=',
 ECHO:'sha256-kpuyb6ySnYBJei9J9LS+H8TUev0UXzfZFH7vyn4Gg2w=',
 ECIA:'sha256-rFpRX4SCG+9TJFNRdxZHyHxUUg72Z/6UoHjH18yDMzM=',
 ECL:'sha256-KSMuoHn9YN5/q1sSmVbOtzG652TLNHH2wtXKyQyer4M=',
 ECOR:'sha256-UbvouE+T/zWwQaDMmcXvBnCi1Fc72NcG3LY0LxNJBM4=',
 ECVT:'sha256-PJFKP6QqINfQ6B2sTOOo9eRb3I47yxJ2k9FPCvsycKI=',
 ED:'sha256-n4HLgt275HCu0VXTv/c1DAKZE+2Zh/r8aZNQ5FTdN3E=',
 EDBL:'sha256-e6HJRMJUqT8D3fBNsGyzD6JVlxI6xuzvRvm3UD3w8ss=',
 EDBLW:'sha256-7y4s2SZuiDPm+EObcbNiE7C2HhkiuatqCh0yAmwDrDQ=',
 EDHL:'sha256-9H1eqCx4+d3TXKlcDrWtMRFPco7L9N0ElQbhAuO0wi0=',
 EDIT:'sha256-rNIuzM/z0xFri1NqFFqS1OpjdFuXBcJd4yNpjvrFx2k=',
 EDU:'sha256-K+9AtoPrB5b2JTZ5AN0w8Nwt3/rRGxMoxLEatYKHxq0=',
 EDUC:'sha256-ipZYZhL1+QxxaeQB1hKqqHkwboavLB3YT0tyoFWasQQ=',
 EE:'sha256-oDqz6uQJtef0LvDOJKF1xt83LHW/P/FP1kkk3shAaqw=',
 EEGI:'sha256-sHrbmzYOBcOr9XIRnLNIV16HF6mA8n+pAOLPJGStuzk=',
 EEIQ:'sha256-un686/UJnXHNea7+r21YWAQtidOp/ziYDWeaqf8xqlE=',
 EFOI:'sha256-cKIcpPg9BFOYJ1OkznVi27+djZ370zSEUUrRcSHdOLw=',
 EFOR:'sha256-eZxRa6/URb8GbxoQWMF/WlQS0v/qjsq62ZA5BbOVnyQ=',
 EFSC:'sha256-NwOI8I7b4NS0dXF4rgsrH/pukHLePKHT79LaUMkI9ic=',
 EFSCP:'sha256-mKeqKGKUVLkHQsH+nTmp/mBcTfpskSPooUiHceC+nNY=',
 EFSI:'sha256-kRlSF4VVvUJxTVy83efsvO9rPeBHKRQXDTVwzX5WitY=',
 EFTY:'sha256-wpbOQ0BsmXuW58fUFvRxW8YdUd1P4psuXPzPBrmSDmw=',
 EFX:'sha256-mq+A+vdu+YZeQrqzSbawGCyadX3a7/2rckdWFR16/FA=',
 EG:'sha256-cbWYmeOG+kR6NVETwvdz+kb/HmB6ub3OESmAEF2gZGg=',
 EGAN:'sha256-tPa4rRYAmxhbipdHoU7sn6YJfMfOvfxEkWFi8wwwywU=',
 EGBN:'sha256-L+rYKEV6oeg0pfzdlGKwh10hHrcCGfrfW1YmaTtZ+3M=',
 EGHT:'sha256-WpsnBWlSDpSvDFnsr1yu0+1HfulaqYpym49bI3HqLhE=',
 EGP:'sha256-YsQIJouGwvoKaUNj06FJ7wJxaueyIp2ya73QGZvGf8k=',
 EGY:'sha256-Mqx/rtZvOwrfXxS7kVv7pCWhg80fvpudeqd18TwwvxQ=',
 EH:'sha256-104kx6gR611qaY/xB/6QZH4yaI569Kn/jB2ejEjIlnA=',
 EHC:'sha256-PlHyIExolfJbJEXsUuXTee+1prXYwKNvn6ZRojKwjZY=',
 EHGO:'sha256-o1HViOVn4BHFdUknK1Y9YGHI2HhFdh+Hv1BBkGWQn2g=',
 EHLD:'sha256-RLkNn3QiqXjeQkcma+PAapTU/IVkcZZw7C/PwM9F7i4=',
 EHSI:'sha256-d/RmIjcuXt4IsuOcUoEa1Brk1rMaIv3kbfxOYc5oXSM=',
 EHTH:'sha256-bghdQOyTUTM3R+1NC2PhLvywpnDPEomtKrhrrLTA5rk=',
 EIG:'sha256-sQfeGuKLxcIRUFn1KKzxz5FxZHWunWJZGQdnsPQ7x0U=',
 EIX:'sha256-a8/eVThtUDc1buYrLNR1d4fL1aOpe0PdBZMZKZiz2/o=',
 EJH:'sha256-y+pfxxPXD8uhJ5sWymLpDdBKc61uxf1o/PYH8rSVqQA=',
 EL:'sha256-FBP/Hhc1ThQQJlwM0xX0URTuWM58zi3X6KBMcXx7p8Q=',
 ELA:'sha256-I/PomuuK+DGSmffvMc+jv8Q2SCaWj0v7x6Z8EaJF7Zw=',
 ELAN:'sha256-opMNCgWegOjz9YQH/ux3tTtUbC1mrq1w4ENP6a3JRRs=',
 ELF:'sha256-5aDCwh8F/h3BgWcZ1zGXIl0XFqNA0g7ofnUS9wAtNag=',
 ELMD:'sha256-TwivyK5+Xm78HuxYQLdhsSwo9lRTz9Ve68caBN82dxE=',
 ELMT:'sha256-BXNaP93sh27gwKu7qTtyViJuXXZ2o+fi0Lbwf0LmXmI=',
 ELOG:'sha256-LEqlUhdEprpq3RNIpM66nL/F7F3w5TLlP/hb6oQTTqQ=',
 ELRE:'sha256-T8evlH/kQ8KCZ2wTGnYK2wV4q66yHvR4ZGmlsJmKpoA=',
 ELS:'sha256-+Mdjm3+fZMOVUObmAF9bk2hIpeNZh+FtK54fJ2Ha1Rc=',
 ELTK:'sha256-iHST7S0JDL4HQ+2EMakAdPvYvAcYuEw19vkpMxCYhbA=',
 ELTP:'sha256-clHCTXvg/mAX+9Zw4PFLPLRJ9ccDiXUdRJa1IMe8JZU=',
 ELV:'sha256-NYvpJIjz7ioNfs9a2smgaibzUmArs0S8rmST/IYDdA4=',
 ELVG:'sha256-hHVXXraKqd0bAM4KW3rfdt+uxDA/TKw/b5H1mDLd3Lc=',
 ELWT:'sha256-2pFmR//y/9fle5YUt0UMzFcPznFIwiIrAGdCx0jesVI=',
 EMBC:'sha256-PsMUX6XtysoV5sPqrapfEYZSYQmEmLqn+LTtzEDryGg=',
 EME:'sha256-ioJzCvVIGjbP1sQQorlXDUb/tF4FkzbVLXm4WQmYZns=',
 EML:'sha256-KrwqNU6txDUg9YzMMStJZ0la5Qt/t2035QQ38iRUlLw=',
 EMMA:'sha256-sV2Ej5Hb5XvHN73DCwvbWEp++jMWa0iyjHHeSJW1LX4=',
 EMN:'sha256-sMcqI3BVBi6kri/SPJHKNrrnk9kEXUbXixkkPGQhpPk=',
 EMR:'sha256-x7GX9o63PGu3m5B9OhdGHXtKMLgtM9GJ4+/ALMMG47Y=',
 EMYB:'sha256-mHd//iFhr/+DR+Tdh8A14YkgkWRiYd3MRjwTacCDovo=',
 ENBP:'sha256-aEq9xr1GsJ8+bws9vhVhEjk7qBT2PqEx4LRZbYo3kwU=',
 ENDV:'sha256-grakPNWRBsMupkz2MufxFA7f9C0S6jNrUa7JYlLu6MI=',
 ENOV:'sha256-faty8gMG4oycuR/sLtZv54WVIgbYMos+8FTl89/xxOA=',
 ENPH:'sha256-SiCedZyh3P0yg5bHzJ9791Puz1vLwgmOyi279EQBSXo=',
 ENR:'sha256-XXAmRbx6SqL54QZ2notdMINZr1y/c1q67gPm8IWJYL0=',
 ENSC:'sha256-U/jgkubpYl991E3lpGyMjcFC/tZxibs1f5fsIl9AFWk=',
 ENSG:'sha256-9DGzyzRQNV2RuqEc/pd1FZqb2xQGO3Jbx609rRmg24A=',
 ENTA:'sha256-HHrDVBPoINMXEW12m4b088LTskTe2ki1Vg2aguIcXAA=',
 ENTG:'sha256-z3ITsCvf4IuiCS6J4GA5mCZNAZBZouKhGq+j2KvMQdk=',
 ENTX:'sha256-SfvcavegJzmDTIv6FNUe2Iq9+/7/UwPRrjZDjNBmPmQ=',
 ENVX:'sha256-XsQWnJXy1GHO/JcDyt9YvB72753+PS9cq24w5FPhmE4=',
 ENVXW:'sha256-Fw1+oDfy0+N0lak7Ge39EvnJXO3Vpt53TlGUEE6qiEg=',
 EOG:'sha256-wrqSknyYrp4PIt4AZUJxTxW0H1Fhb/r2gq9kbgv7cVU=',
 EOLS:'sha256-VEt22fpoMKKsLSqRjT2nCAGzmiU23YX0OCrl1lE9Q84=',
 EONR:'sha256-v/jDRIKP+FkSEewkGkFgPrCh/FRO3+Fv0BwFYTXYai8=',
 EOSE:'sha256-baNoVy5kYFm7O+rhkDxb0fgjwJY2Y85/N32kIDUnma4=',
 EOSEW:'sha256-xKsppeeTEBSK7n76XFezkJiWXsBeAADOy2Wu8FCMZp8=',
 EP:'sha256-I+vnjzhoig7AVUfm35NMZ/VWVVtRz5PeyEuHww0Tzcw=',
 EPAC:'sha256-aov3YBsfyPXGmW30cyKTehwgXFzaalrQwcmiUaclRKU=',
 EPAM:'sha256-AnkvNMJriWyZrImKApKt7jkZQz+BhQqkqg4+Bc0UyTM=',
 EPC:'sha256-V6YFNqKXqtijITzmw1mCgGy9zyG01rJPis/emZeELk0=',
 EPD:'sha256-l3OPzrlUb7BLhB/dc1KBFmq/bknhfGq+R9UhPvjf4I4=',
 EPDU:'sha256-KAgvdO3Uk396lJY4ERzmvbc4Qi2N4A2HY24OvQoomV8=',
 EPM:'sha256-69Arb/iFzSF06HWGl5XuLCMl8frAMmJixJKrv2Doeeo=',
 EPOW:'sha256-HcOljdv3z9lPEI3ruRkEdcUKjf0lbh2uwyVUxrdiVdU=',
 EPR:'sha256-/GUJzXuAfIWFjfAiHzCaX08sDOMEiKQ4lyRHqAqvt8A=',
 EPRT:'sha256-vdykRWdguggTKwRwuUg3FnOfCEYVOsmgFcMm2KZ3k+U=',
 EPSM:'sha256-qrAAAJamlhdXEB+DLrxAkf3HAM12ECP3V/27uju/lE8=',
 EQBK:'sha256-gNP7o/M9FLqniRx3kVOfQRQfCxKrD92bfpFM/Vwx4No=',
 EQH:'sha256-2GwYBtJJOT9uY5+sdafQQgb082/WY5hzAlnEV34qF2c=',
 EQIX:'sha256-X5xEMcvcZUOPLjjQ9EPBhJm+PLrXjiP8zx3qHrjozPU=',
 EQPT:'sha256-0gqQ9sd0KSi78eWSIt1qcX/U7G/vMKJQEcWyM1RZoq4=',
 EQT:'sha256-2JqN0leAShuVl6e+R/bRVqv+8LzuWU7P2Wb6dmZR0w4=',
 ERIE:'sha256-3vhYXl3VbLf0VOe3+OP9osHKW3FdyZ2FBah3kEGoPdY=',
 ERII:'sha256-1jH2PrV9tQ8carBmsGhVy7QqP9c38D4A6zPrb5EEPoM=',
 EROC:'sha256-RgYywGgim5k3Ti2pXGZuAgtjlUvMldo6DX6PN1lsYLI=',
 EROK:'sha256-/oFvUYdW3q9r4Vue8ZOdQd2bc+chv9ngNpdcMZT2bf4=',
 ESAB:'sha256-n64WGTqd/Ohnxy1AaiwfeCzaea1UG/PnD5uylEViuPE=',
 ESBA:'sha256-aTs7bR+Qx5BSXOHj/abX4kvt33EWtz24r2pIFiQuOu8=',
 ESCA:'sha256-ti7D66/VgI2AOYRqtcCbJU1ObbAJEfDnZF4gcDWeUdI=',
 ESE:'sha256-Av3JwKjC4JbFwrvnefyW9Qv3YZlSFQ9DryW5pvLzhQE=',
 ESEA:'sha256-aikVXYRIVcq6hLHkImr+WKvTsUccBjFTRgjg+34VJZ8=',
 ESI:'sha256-kN+wj2vfWv+FEXmohtepBATiuYj8+ApAUEgv3cP/vjg=',
 ESLT:'sha256-Zm3pVNJIzFXou+PF524XXCpCNpRDEhpUONmLS4kNqOs=',
 ESMR:'sha256-rpkolzttB86WqG3Hn+P+6WmaqgRGjuN9309Uah+9kUc=',
 ESNT:'sha256-d6eNH0B7EoAkL5gtO1Z9iZ50F5eFfFdboAp6K4IHZnw=',
 ESP:'sha256-RgeI91W/qxBqQPa2AZs3/IL//PYEeHBSLlpArLYhJWw=',
 ESQ:'sha256-idTkA/GkJ2gUq1aC8OShWUzE8pP1I93Wl1TsQ13ShJw=',
 ESRT:'sha256-XDktGVHOHjGMNe+8honqGCwk4uWhTnlXuJFuiOSTgeA=',
 ESSI:'sha256-ru4czbvG2Ob3/NdZXrkOzb5Em73J1JaUoU15aQUYdKo=',
 ESTA:'sha256-NqppPCkOiOfDnTm6aRGr4bmX/FmgZMwhBQeT7aBNo9I=',
 ESTC:'sha256-lXmzxiEU04/Fzfifh/wYdEa0pJY3TdegThOI4+KhJ/o=',
 ESYN:'sha256-TKEVGYE+sxAVyo/y4ETGDAtdulzoJUPSZAaXoe9lkxg=',
 ET:'sha256-NboL+3tzLNm5xfGnqkBbBdbzlNRg2aqa8r49donz4ns=',
 ETD:'sha256-/YpSig7pis0P44lWgQ9ZRyWhG/NSdu/cNUskWZVz64E=',
 ETN:'sha256-PYOCYKoGz0v7oWluBzV7GANnU/z9pOFeGOQ8s9acmKI=',
 ETON:'sha256-OJYeTYFe/iJo1ysrohbzcU/3Hk4UWZk32FVEhLbNkyM=',
 ETS:'sha256-LfP2CQjUTxX6m5BWzPK9VeN0Q7hhC2oR7hvejhCtmVI=',
 ETST:'sha256-l8v+lRoh3R+uT7SjivpZ8zG9yzUpTodqefPoBVKl7+U=',
 ETSY:'sha256-8tWPRl5vU6D5cp3C8/zKCTvKw2yQjhBB64MiOntGzxw=',
 EU:'sha256-0e86fW6ybSXuQpbaumBp5wn/PSZG80XWrVrr9etlCz8=',
 EUBG:'sha256-ggXJR9vjs1gN6bBFyP45iSJj/cbHnZkXOjvX5KGS67E=',
 EVC:'sha256-B1jB+IAqRLASaMzNvlx+hBOseFoBYb+5zvn++HY+AMc=',
 EVCM:'sha256-vbN0bpQ8MMDC2TcqRO2CLpf7WTvoUWYRNRKYSHYaQGE=',
 EVER:'sha256-iuk7XEgXdPAt0Y8+3uoR6W3yjhDOe5W7k83BVeofar0=',
 EVFM:'sha256-Uj6t/M4MbFymos3rOm7TKv/oxtyYbpaknpSGA5BMtJM=',
 EVFMD:'sha256-qe6SVdqbhM7dDDxOFCjze/riZRfE4rdrog0bc6mg+s0=',
 EVGO:'sha256-gAuKe5kZBb2eWIyPy8cYGQa2NQC0JWc+eFaAtLPev4I=',
 EVH:'sha256-Shw71bamrcbCMDOrHS435aKGUCH2TDYHQL6Iz+QJzNo=',
 EVLV:'sha256-VHTwvW6qtEvycHFD8gjDJRM2I86Z3NcJIIVf55oWrbw=',
 EVMN:'sha256-rAoShbB4lhl/B2PBn04+ZE1+NlOBP4d9iyUoJ4JO4GA=',
 EVR:'sha256-PUbAVb9cOn0ciDzEhFGTRW6fBTrQMpo/NbT3Q8fYBls=',
 EVTC:'sha256-XnzN6m/1ZSVZbJG5p5+w9uIDOHNXmkmNZ9bdXhWZgF0=',
 EW:'sha256-MSDeGLg+YcBmHxJE09TTLO/i5foXtFP32ctC3QhY/H4=',
 EWBC:'sha256-+LDrbkxPKelHhYU6bHVeHg2h9X1N1FqVdMivark9IrE=',
 EWSB:'sha256-qSzAjIHPixseUzFmhTGiNhwevyAp/ofKuqkY/A5EG80=',
 EXE:'sha256-3PHGdhOjDRCXx35KKBQfV+xAe+f7hdqXqKrsV6zI3No=',
 EXEL:'sha256-FQvjRi4W/g0D4euwktYI6IUPViB9om2MGRN6BSlPnhk=',
 EXFY:'sha256-Eb6NH4LMwAKnLil/qX8PPGzk7Qx5G3lukUWbagklf8M=',
 EXLS:'sha256-zLlcv8pvI0mOsIlBoJR31aLvMqDNUUjqHsUrXa6uPtc=',
 EXP:'sha256-1QQ+Mx06egKxrDdMJhvG5ay52lSQ5OEZdOjSd6aasbc=',
 EXPD:'sha256-cRSy58KcryNfw2fdXuDOAgTDUXcvCX7bFnFht1xSDnA=',
 EXPE:'sha256-iY37N7bhiuKZ4u9R6uqY4FfA2YfbQl+MY0WOG5iira0=',
 EXPO:'sha256-R5mkbGZqqbOdRD1I98de6q3Tu7Mo68gn6mTxF+jmU48=',
 EXR:'sha256-Ydz4pf6WXICEBtM6+Pk7pposJWTlPvnTZotqvFK4AQk=',
 EXTR:'sha256-6GQVYjk1Y1wf2Uxk5N8ksHYXadyQ6BMTkwo5RnUJIUI=',
 EXYN:'sha256-4EV7fVvf/QQaf/0WK1IGh/XSrFCbrQPW/tllBZYJ3yw=',
 EXYNW:'sha256-H8NVkfP5YUo6L2lofrKKe9RHaRVh5J9u/836QUzHJM4=',
 EYE:'sha256-CejRsijkLoANRoavqUHi7yFmTc6En+CllHn/5pRWWyk=',
 EYPT:'sha256-s5Zp7Uh8ScARSAtKGM23vqxfOetrZMCU7BNDcishaqc=',
 EZPW:'sha256-QJmagldRKR3Q8XvhxDTApzPlEs4dE/f1OglGMn6Rl88=',
 F:'sha256-/VTyqoR+2UOt7ug7x/x8Zu1NGCa3Jtl/LFNvUAWNP7M=',
 FA:'sha256-oYTPrX9qbuZMQ/POmOXv4ifqKdC+0kN2KwybW3yIeUg=',
 FAF:'sha256-t4lwEQdJsN/tfpiRalY5H3YSlBvrLRGPuiIbF1xJd00=',
 FAMI:'sha256-T86wUcQRLY/Es7zz1IJfjYz2qcTbxtM6ExlE6IHsw9g=',
 FANG:'sha256-wnovXu4CC/BomfdauGsAyO1OAEo3N3ReD+CPCds+K4A=',
 FAST:'sha256-1SWa5Mx13S6H1bezkE4muDFpEiG3TrsYeZH3Qg5vs4c=',
 FATE:'sha256-gD5kaEIjlSl86q0iagn6TO1YvHGgbuTnKJOd9R8/8OA=',
 FATN:'sha256-RX7bqfIuRhwHz50pqoW+ZrTtGeghmkdZ3LnMowt7eGo=',
 FBIN:'sha256-gCUEjYm1/o30rDSOl9MMT6RCmY0m64OFq4HeOOU0C3o=',
 FBIO:'sha256-sVOS8X/YPUSaGBvxoGsoHacumFnH7ip9RBu4DHMqCgg=',
 FBIOP:'sha256-khF+n9XueTXpfsc4Nc5t0Vu+wQqeMGtxjNDWPVhlvXA=',
 FBIZ:'sha256-52Pf6+7+lAgqO1YlP6G/f8BN3X/27b4Qb8V0dH5zD8w=',
 FBK:'sha256-G33S0/5NrQ8fz6TD+beHr+PnwpDPQjpPC7qukbCiITg=',
 FBLA:'sha256-hhVcwuVtIKngmWQbH0Nk/oEwynXt4iNlPrrxhVaURMQ=',
 FBNC:'sha256-wBQGZGBHhi+CWMXY3CLa1euhvsrb5cwF6hTH0yWbS9M=',
 FBP:'sha256-QS13ipBORrIn4r7E4gZ4oc68qyWxuINVKprRAm9OHl0=',
 FBRT:'sha256-CmkXfv4VZM7UQPK/93zxEFoM1VQ1HSEwRUMmZAf9O6k=',
 FBSI:'sha256-FaIHbtUZp10Xw69tWD3IrMauWfeMTpcGVUQ82iajlK8=',
 FBYD:'sha256-dfB4UYpj8kSFlNMPyORyMJysoU5NcKIq6U4r5BE5OH4=',
 FBYDP:'sha256-kMIUI0gc5GswnMqk7uTfBm1RVT3QIPWhHNOA6s7HK2E=',
 FBYDW:'sha256-QthxqlF+HduVfWPoqBklpPkxWy59c26sNuL/vGk5SmQ=',
 FC:'sha256-FDhB/aoyRSc5/WEgOlM+cjFarnl6qyD0PRWGSdeGd9c=',
 FCAP:'sha256-UI7CwTcaUles+ridyQKQiqxiksmd7sc7pEA612RoPX0=',
 FCBC:'sha256-lrj1/WYCre7WWeRKZiBLEs/MPWOFUxsKcZBPjX2uuyg=',
 FCBM:'sha256-ECUCiT/zS8t9/Ho8/O/ICV6zqyKLWlyq/LHDPiIM0Bw=',
 FCCN:'sha256-G54fpe8vEprFyLBaY2SuWozLtXmpzL1OnsmtKTU4xbw=',
 FCCO:'sha256-t9XT+DVLNu9QVqUYXrkQODPuGMAdkeQEpBDovucCVPQ=',
 FCEL:'sha256-uk8zkVYZjqL9t5qbk1cF/aRf9vOVpEU3TeZCgC3/+w4=',
 FCELB:'sha256-Zvp9Q7ZptflO2IQpAEVH2nkiIxBVETacCKxHY60pFuY=',
 FCF:'sha256-3LxRNdFV/vVAMHD+0LoZfwswx070e0R5TEr7kwXJraY=',
 FCFS:'sha256-q4fwDYE3moSiIXT+cm2F7VRDmCOclGSpqmtY+rDs6tI=',
 FCN:'sha256-lY9rmbVLYUBpHfqJFVy0kDtCesq7z2AqwlXHg2SP09c=',
 FCNCA:'sha256-Jrhbt1H0KlRy8MLR52j5N7iFDoKhGe75FdP/jz20bnM=',
 FCNCB:'sha256-yfzxle4OE6dDug1LidlghsZkrEnY60LTY2PHLbm9qKQ=',
 FCNCN:'sha256-0kXz+t9nMgyBGhYcLLg4JNilb4JfQ3nOnOvmkcU5SXU=',
 FCNCO:'sha256-40ymQNh4RVIXTgVCst6WOy2sMShkQeqAFzhCJ9wQz2g=',
 FCNCP:'sha256-NsNCHb8tRylrskPXzvTSEaSVvzopGirsCeeBlTJRBmo=',
 FCPT:'sha256-4YpKwPcU988bBD78QbB70Q54FoSOCWh1K/bFGr+MkbY=',
 FCUV:'sha256-TLo8jY63GID0r02TbEKu1V6cwkCpFsbIa19752iKngQ=',
 FCX:'sha256-WkeEqa6Uam9+GS7ELW7ZFikefAasqxgPSH2zT8sYqBA=',
 FDBC:'sha256-rG1rFqJhGYeDGoCI9FZG9hozyzRuH0A9ed6f4aJ2Fq0=',
 FDCT:'sha256-31iDqrNMCux8KXIEOYlM59C63RHOum5cAT0pCz3j1DE=',
 FDMT:'sha256-zBaI/bG22pb1hr5Jp39bLKCtHUEWcQhZvzEPsypdZSk=',
 FDS:'sha256-4dc8qcGGdUhkpm/Xnia3+Rwo3S6E+upf8KA95kWA8GM=',
 FDSB:'sha256-nmn2IBcEDtye1PuNa0t5DGhqRkhT2EDtZNYQ5YoL5iU=',
 FDVS:'sha256-l3o0cjczHn/FMSfaQ40YSK4bnLwF2fO6gt+ZHeOium8=',
 FDX:'sha256-cFdXc7E4b35eP9vXGnaogrImBfd8aDl/0/z5HISSOjY=',
 FDXF:'sha256-3IvoMqQwBamRBo/6o61HH5mh/GjaMDPFmvoecLQfKWs=',
 FEED:'sha256-u55P5fgk1cuuMXyfMG+cjrlh/e0eZdpL6l6hhasRcKg=',
 FEIM:'sha256-c7zbfUs50Tovy+d1IHPoMBvjK/fiUjxmmdSWKIVC8gc=',
 FELE:'sha256-n3dWn91BVslb1fVq6ShfDJzDs7i012XOyY47RlEF2vk=',
 FEMY:'sha256-Zuy+/TBDNfOj8Ql6A/yrgG9vF+fSArXGZuDv+T+D3JE=',
 FENC:'sha256-WtAEDKssOx0DnPKVVtKuqO5haGwx5fNXnX37i55aoM4=',
 FERG:'sha256-I4UuybuCcRBqgwA8bwgNhuKfRpQ8DDJmrogciiqeXmY=',
 FET:'sha256-z3RGk50RyTFalWvwRIvJqxzhmbQyqidsp4Is0m6atbQ=',
 FF:'sha256-9h3x1XT5n6Iqgq5U0rTESQnG3EvNWig5+YEJk+XvIr0=',
 FFAI:'sha256-bWPsi57pSIzGrYLDYBmYDlz+wYLP//+M5KWqFVXcA8I=',
 FFBC:'sha256-0HOHPI6Ruxxyp9FSvCoSSRJkRouu5NxRpX8j9sjbQ5g=',
 FFIN:'sha256-hCiC+/+wKGSPgtcm0MYHIPrj+/3tP1GKedIVsLGryWU=',
 FFIV:'sha256-hRH/DlmrAH10XqS/nQjH6FOma4Sos7zBskeL1nummwE=',
 FFLO:'sha256-ZGfMrXN3zgIy0PYacTs09tJa+PKZeVaRw9MO3OzrwdA=',
 FFTT:'sha256-3t0ov0/ah+4kpV4REjtc9B2zqbrjdld5iBgivyoKONg=',
 FG:'sha256-G6snJD3AM0E/wxHoDNYQ530UBZYR3ngfVOuXSyal+F8=',
 FGBI:'sha256-q8waZoENqjleZJGn8ResbLzKa7872UpuLIJhmalhgj0=',
 FGBIP:'sha256-MTWdOhly8R7S+EwVfDnY1oWJmQ3N1GHxSLERjF3yQUM=',
 FGI:'sha256-EX6nQSLQSdHUuK3AMaM4hpUvSklsTZxGWqO2hiP96xM=',
 FGIWW:'sha256-tENnKlFkBHbU716rtYnQGx99xHOInJa1oatQ9NEt7Fc=',
 FGN:'sha256-ORjgcuBpM1d1sJXRUK1q6vGu0S06KO3WMI6uDA752Qk=',
 FGPR:'sha256-f+aeH0FWNNooNobwOF07O2R2pXhm7V09TiYLzlBjO3o=',
 FGSN:'sha256-ePUQQDfD7SIRh2MSQWnPN11nvE+I2bEfA+PQerdW0q8=',
 FHB:'sha256-H+cB42itV0JWgyAZIE89kUCVX7Hv3OcplntLnXs+JYw=',
 FHN:'sha256-Zl++TPtV2qzr3W1ddugHjdR9Ekcck9+qJEUmTSXkNCg=',
 FHTX:'sha256-a5dtKZ10Wx2VpuP9Xfeqdh9dr20mb4FvH8QIvMvySKA=',
 FIBK:'sha256-a8HuUat2ce5Fkt3Y3fU/3t2CCXCF1nasQgGWw1IRnak=',
 FICO:'sha256-9Wdzhz4D2LKNUf7Ju8Z2BBAwUk77eXg8ikQv4BuGSSM=',
 FIEE:'sha256-kjktXkdbeHUIbnSf1kexOD8rMnN4UjOsm1HO45FrLro=',
 FIG:'sha256-x0580YxlQ+TibMG9gHx+HsS1JuXWwZkTYBJJAa4wV8A=',
 FIGS:'sha256-nt3UWKrzLiG9jgaZEmxGMMyw/snyoASdumuQX1uJNqA=',
 FIISO:'sha256-yaJ2d/V81kAV54rgqQT5v3qjtiI+6oe2K3qUtxbw3PY=',
 FIISP:'sha256-cktVkhID+r/pXY285MHfn4evpumhxK61/FBBrVM5wQI=',
 FINW:'sha256-Ka1N2tnhO17oCJ9JgP6uhIU1/VqNEzlXzUDIPMF3Aio=',
 FIP:'sha256-TxWUOs/nvgezBWJ3zMG9ExrFRDLD0huVDfJ0JJyFek8=',
 FIRY:'sha256-l94jnDkYFa4Rst/mXB8mDZdoRBx59NsuzjrM9NSuy34=',
 FIS:'sha256-/2+Pbj7E3SfPeotFTzcJesgctK0cuu4gpR3MT149ggc=',
 FISI:'sha256-6QeA6kfzL3x+YG12L3DEU1qF2CRqQzkH0eiqXCSb+lc=',
 FISK:'sha256-7JNIEL9YCo5TI3EzvRlhu6gmLpJ0I//2MoOribrWXZ4=',
 FISV:'sha256-lqiXhVt1AR7Lnf8Rp/rJgkUG1eph7iCoeuM7xarXjpc=',
 FITB:'sha256-ziJAe2chALo9jyUkYQPEZCwJ05sHcamzNz3ildi35og=',
 FIVE:'sha256-Nlo/djsjrZf2kpCN7+g20pBcSa2eGiC7n8kpiQM8SWs=',
 FIVN:'sha256-/AhhjSCX1acSjixXq8N/N0t2Y1lTiNr37bT9tbvtb9A=',
 FIX:'sha256-CxxLKL0AoOeczI5/fYY0YwAGAzBVMU/9+CbwqlpAc6U=',
 FIZZ:'sha256-/buSnvGe71NV+77hGBx+u5bo/lqouoOVWKBJ9LRB4ZE=',
 FKWL:'sha256-M99MZIUNwrw4FN/FUka0hyKLvee3/WHspuGgoFofCro=',
 FKYS:'sha256-N4niz4o4PYTfSDJG4vMtDJ3+DdAVrLqTK70CRgmi57A=',
 FLEX:'sha256-MiShJOULdZOWKZUepYJ5Z707Jt9hKqZrkTkPvv19Yy8=',
 FLG:'sha256-YPFlNg5Fal8KPb8n6G9cQINAsvK1gklJKMvtCJqynuA=',
 FLGT:'sha256-Js7v4bKEeBW3MYK7VSFcIkvNo7baIJPvtLK/WeVQ4Rw=',
 FLL:'sha256-vvj09o08R1uzsfkushjlINimMhlAu73cwWhQLjGWKRg=',
 FLNC:'sha256-iwUvYzCiIkamJIiTZi4Pd42VJugj5FK5Dx919mQ4qtk=',
 FLNT:'sha256-kjbUfCCQYrwPh0vHdLgcAjRLdIomLFwxJ7AHuTsHAQE=',
 FLO:'sha256-RVaZ8q+xd3Pno/IHSMoBTMboXE5yXfdh1aY96i3gyUs=',
 FLOC:'sha256-dWBgwjXkrR+GRtTztjQbdYqWyvQZSHSbzqbrKs8eFHg=',
 FLR:'sha256-Zr1RMqIdhcr+a9NKEuXiYyhL6qZCaoAqj/r+miJjhFE=',
 FLS:'sha256-H0xxvg2KvAahMnLNMjhgbH6J9xyJHqnmhsDDlPGJrmo=',
 FLUX:'sha256-UZBoBUM5v3nzbU1mvqaTc9cOxj/TYppp5O9rj/oatHc=',
 FLWS:'sha256-CWDKGwybL553UwOxUocvM7+oHOrElUWIMK6f8ziIOH4=',
 FLXS:'sha256-CkF5WqbXbExadAzxkscw8/Qwoi16liuwtXnyWIiDl48=',
 FLY:'sha256-HI3tGqSNA9Qd6+P9xoZ5H1UtXbGgrAtlmWmuFYGWrQo=',
 FLYE:'sha256-OuMq8j6A/qBkF/jx+oe41WsNEF5VqAlxQXxHJw3iwfc=',
 FLYW:'sha256-usbfedbrGPzFqBUOegGoMsqeroERGKy1qIM2qAhE/y4=',
 FLYX:'sha256-514NjbI2bNe483dlCToVNO7KdVkFFnqL9NJrc+Wj/1E=',
 FMBH:'sha256-5tBMX59PFRebDlGYYsGDqCHbfhmAettgGdTFlp14j9o=',
 FMBM:'sha256-Ry9LQR75VIVNR09iRSBRzbHKvzCUIncLI5CishpoWyk=',
 FMC:'sha256-0fx3fOhpuqXZzfuJkZD9mGt7vFSdTik0Zp2XaCxLVD0=',
 FMCB:'sha256-Egq8VGJaTjOAwBLxC12iJaWIp62raSKUdx8QLvWVCF4=',
 FMCC:'sha256-Rf3lHbd/UIpYzn8LteFXhjd6K22MiJ0Pt4EMwmVKM7c=',
 FMCCG:'sha256-pBVMNKjDcGErcisxGkIw+ehLL6feX8wjH7QYvLBPIwU=',
 FMCCH:'sha256-CmFlPcssCHQRDj4SdtGv7zMWTMlV0Zx1gOGLlD928W8=',
 FMCCI:'sha256-ntfr6mxEh4m2rd66jgWJ6wHMb9SESKYFoeA/rd78mLo=',
 FMCCJ:'sha256-jFcfxPHYtn+yy7CR9OiT4F8+Ub/FOUCvLwejL+KAft4=',
 FMCCK:'sha256-Uib2y3YYtdlekh+RENLOjnnibydyUdRcWx5juT4laW0=',
 FMCCL:'sha256-fQrIg6I0h3yrdQEX9tBibXUmldTabNLKMnV0VY0MWBo=',
 FMCCM:'sha256-k0qyVy+WvEEIlKBtdr23mQqhSdUzBGhchuDOxlqWtPg=',
 FMCCN:'sha256-Ba3rnimcgG373egtpPyasdV9MCQTFQQyzGbgQ+Qqtig=',
 FMCCO:'sha256-TBAkr8L1UHYjQ/gUFD55wiwLQokf7NWSLRTz6kcdoso=',
 FMCCP:'sha256-xs8c/ExrW1DS/3obepRWsPdISng0Su/0NlrhXd3KXXQ=',
 FMCCS:'sha256-2Y2BBmWtHkpYius/KLBzRW4cldBaEMHkFkDd6TSw2fM=',
 FMCCT:'sha256-BdVQb8d7CddbvEDow6/2ofMOYcsPEGklvsPDhP4VURU=',
 FMCKI:'sha256-ZULzwEqrmmX3ZK/989N2Iv1xiz9LBgckP1WTM0sQjJk=',
 FMCKJ:'sha256-9JK5Qe4XRGHfoXQZmE7P2U4FrJdzTR/IU/AmMk6E0K0=',
 FMCKK:'sha256-woYGzXUBg6lWJp13Q1k2iw+1e+Kxm77blUgf3Yl/EAE=',
 FMCKL:'sha256-nshAsi+1pQC+GdBs2wV77eD+GncCM5IaxHDLcOHKhJI=',
 FMCKM:'sha256-fOnnzr4dMW9Yhb3Kp4QHxy2hXtybkz4CUjqfE0fVa7w=',
 FMCKN:'sha256-fm0uu3zj8tH1Jr3jcfr7msjTfnoDEGBQO6e9Jp/GkgA=',
 FMCKO:'sha256-EYVSbedJ5CRXIeCINkagjE0TT/Me9yzDqsfT07L9XdY=',
 FMCKP:'sha256-MqD8j+wTJyDgvjm/ikfEO0FMMbE9vMA7TMiHZzXez4w=',
 FMFG:'sha256-T8CJTLsxg4zP8j3AXcxA6dPHXHm+ADKaB9jF/KoAKdo=',
 FMHS:'sha256-qw7qCgJGLDvBuwFjh6IATpPVwPM/0FlQqQ+isMnldyk=',
 FMNB:'sha256-oSZscPxRnAnpjx3iTCKIO2zifhDVICnuinYw56uEWCk=',
 FN:'sha256-FvPQ2tK7mOssdF92S0iEd7BQkquhRralc1pG0R5pfv8=',
 FNB:'sha256-vEa6BEh9iiElVw6yHYaiaj4BK/h0GqjshxjCc0a/l7g=',
 FND:'sha256-LpeygdFxDMmo6cqWQtoxg/KCQQkyyupPBuNMkFFSh6M=',
 FNF:'sha256-xPQ+SBKf82bmP2rgLRsR+SGjT6MxQ+oN+7uLVReMsNo=',
 FNKO:'sha256-wxuPkVEaph9MNOjpra6UfHNWitMIcTq9FlCm+pyUPS8=',
 FNLC:'sha256-DKXZsuDl8Z86/D/7hfpOV5oxm5BiWt5BlCMNeUvts4w=',
 FNMA:'sha256-P71dg2tiefwLkcEJEv6+tS2Icjtt1S/IHGgDG/GiGIM=',
 FNMAG:'sha256-oZ+xt119t5rjgeznVBxhsRg313qAwN+UTEnazk2yLzg=',
 FNMAH:'sha256-Ss9bng+/ermTTOdJ4BQhtBPfH/1NJdjsLZi34OpH3zU=',
 FNMAI:'sha256-/Fa+LPRRXUCQh4xz12yVXxAf/KDc/KmhGP0Qld6NutE=',
 FNMAJ:'sha256-10LG5gva+n1l00oLy/noCm9GwG4HGTbbSgp6O3PCBH8=',
 FNMAK:'sha256-CAqwXcdHeeDczpTCR7SlopDcuRTvT0kHpKY56Zzne+A=',
 FNMAL:'sha256-D+HoWJy3SsaJ2paQbo1DHKz467BB7m4Tgf4fByLpQoY=',
 FNMAM:'sha256-Rk/rX3KNckPNSEmtoCaVtcovp6nC5d123XXkBCA9oyw=',
 FNMAN:'sha256-p+eSCFQ1O3ZJ8RXuccm9JjcfFF/WGMD8XlgxGL8kJsA=',
 FNMAO:'sha256-b7kKU2ZLCsNwjeiefxBmAjJf6PzL10ACa05Oo9pEvAM=',
 FNMAP:'sha256-D93JQ/KUo86H6GgpCqiz/OS6XaTHKHsN9WIOSpDNdyQ=',
 FNMAS:'sha256-ZL59RE38m3oCybC2vxGgv0Bj6zJdOOpLU83nG6F6AoE=',
 FNMAT:'sha256-gFUvAXI/+zFPW13f/8xbHMauLWumVdVEtfaetkBtJK0=',
 FNMFM:'sha256-SQDDzMzkKgk15pYZ+qTIRQP99Qqaa39/Hhi4QnMV+ts=',
 FNMFN:'sha256-x2V2MfWLIX4P1S6HQSsGv47gIhwyx72MTXYnoSTiUEw=',
 FNMFO:'sha256-0mJv8ygO25hrxY7HvDSencKFFA89rYCWDWlx+GE0kUE=',
 FNRN:'sha256-AzP/1XJCMNfhSnVM0sXeHea3irQNvp7sTfSrAUf3ld0=',
 FNWB:'sha256-q3RhSdYU6ZPsT1k8g8MYn315fm/6lxoj4H+gCXY3X6s=',
 FNWD:'sha256-zKyqjxl1EM4VQHeE9YITYFjra5xGqH3cqTBV65BCnaA=',
 FOCL:'sha256-/TErK6VFjspP5N/iR4cgnlYAFXzXP9rJkRh+hnOqimg=',
 FOFO:'sha256-/Xx93aVCNw2vpNWbfJsDGSoBAKoleVZYbBHlPI7QS4I=',
 FOR:'sha256-nbfQ/Zq8zQyGjESKHWd+17TB36oqhVvfDHmabMo0LaE=',
 FORM:'sha256-3fFRPctQYfOQ5wZRoM0oUYrQqWxi+AmCFIDoR3pa//M=',
 FORR:'sha256-LGRJ8pJFwN1MdG3qQ8vct1QqoK2JyjURLlBjT/X0a6M=',
 FOSL:'sha256-y7thFe9rtM95D5Ssi/hczvW25JCAxxbwrT3i7TBI6+o=',
 FOUR:'sha256-LQU6c59jsXtu57LhyyrY4EarBkdNupXtQp7dkLw0eU8=',
 FOX:'sha256-ZXmbuLcdkiHHRfXMa8cMZBJU71KVGwPMgXarN/WCbi8=',
 FOXA:'sha256-S0UQpM/3+IWySbntf1xUrkLa4UqW1DQW14zJWleA5Os=',
 FOXF:'sha256-2JSSkhy+URHJSH9zFf6UHTlD9h+CPZhE/0nEUixz6AI=',
 FOXO:'sha256-n1N1sRrQ3Bmcof28tGZJfR33J7t1ROjAa49glHIrJwM=',
 FOXOW:'sha256-fSOpMPPe0Crju0OnzpYiEN3CNbXLL3NKXp+W/3sXAKk=',
 FOXX:'sha256-hGnLQRvcRqs3VRuZojEh5PtJmX7nI/9Vz9wt0C38XJc=',
 FOXXW:'sha256-e/komVnCgTuun4vqoe/8iGv8sC9FglDdiZx55KvUVHg=',
 FPH:'sha256-Q4XEQVFLzXODsCmtjExh5x84y1c2FSp1V5If8JfGFWI=',
 FPI:'sha256-qhznUuQBip26vdtKSyV2sCMMcV28tFHA1mjblNZOhfg=',
 FPS:'sha256-l8qiexFZsjuIpHULqnsIHGCPh6OzfSZqsmBvtro1o9g=',
 FRAF:'sha256-1JjfVLLMfj0ikbLYtIPvvon3N+OhrfGaXjXLzvlJtAo=',
 FRBT:'sha256-NttxrgtuqOIffBzydj+ZU82awTE/EKFkhiqfRfmW5TM=',
 FREGP:'sha256-1psNlxHGDWVpzBYEwrcx6oro1aLGCvR4ZkEmDN/mAkc=',
 FREJN:'sha256-yRydhHnMi9s/tqoSAWo5ELXvZ92IeiUp6L/JsWG/FEQ=',
 FREJO:'sha256-a1wrDAjyEPbwXi4Hv53gzKCYHkhF1xf7zGqbvHQ9Vuc=',
 FREJP:'sha256-EY/6MSbECITs1XXExl8HfNy+WU+F+J2Tp5E1Kcebp+Y=',
 FREVS:'sha256-Aj25iLs+nbeHgi17NpBfJKbL879UAXtIwWC/Fw50xWc=',
 FRME:'sha256-V+a1lXxrleqPv83/kD3JfrCgLvkhKoSYDYeHF8doezg=',
 FRMEP:'sha256-6DDY0QsYown8s5bYTf6k50rVbIGdWVtdGQ7kyP48gPY=',
 FROG:'sha256-LHdoS9EM0q2YV59Y3zTPORFBqGsfdOBIwS5sRoF1WnA=',
 FRPH:'sha256-3XyVMBaIWHwaosj9m7lLJTiHiDoXHAKSfK4Q391vPvg=',
 FRPT:'sha256-6fOe+flm9mwh6xhE9cXFe/+4tyJAHYaW+PsxXtfzDdw=',
 FRQN:'sha256-x0Bgj/xOJaKMoHInZ4JBjymseki82njW/j9eslc5DzI=',
 FRSH:'sha256-aibSDE1E8iMLkVKR1Uc/Ag3WTFA9vcOyTNHzFoMnHzs=',
 FRST:'sha256-xBx9JPKvvE6V3vQ73l6qdMAstewZkU1VK48MdKVXQMc=',
 FRVO:'sha256-TPWIZYdSD3gcKZlscGzPW++Ohei6Z4EUmnDFwbKRBEQ=',
 FSBC:'sha256-HAsC/AOp/lkLwkdoUZgeRFa2kDGdIB1RgU7Km9VJLhM=',
 FSBW:'sha256-HETYVSHC7o7ZV4stcFslbqOp9EwzWTIV0scm3wHnYRY=',
 FSI:'sha256-PN38PTLtxw02YUnlvKZFk9dZmv6L6INKLTCSrtAI+kI=',
 FSLR:'sha256-aW3WXMBV63xVDtlrNFpDbVMikq45croZd9RjzO8Ah9U=',
 FSP:'sha256-qt2seqJtBGec7uP7PXY/m0wFdtzEF8jekR8shd782yM=',
 FSS:'sha256-E8Dn/1lvXo/+jH5JiMKdVsjxqyirk+i2lTdWS8vIh64=',
 FSTWF:'sha256-z+WOv5dURN5sTeg75c3sxEs5jeAG6R/Yky3MlWW3HX8=',
 FSUN:'sha256-Lype30Gk2XqS2xxClE8RIY6jdZFidBHoJ+/p4kmw80A=',
 FTAI:'sha256-D+HHp58uGDDgJ8kiPa4E+UkNCHB3/sQ313L6oNR6Z6g=',
 FTAIM:'sha256-H9CyjtgJtwOpPOcLuUr6Fzim6IYA0nlKvxtddozHyUY=',
 FTCI:'sha256-h5YUHBg7A0BjwJpgDShRZjHwDnatftjIi1NgNGpsLmY=',
 FTCO:'sha256-d0Fkz9x1UyxZJD6/rB7DJzcSNoLbhwf5ipQcOHNP9SY=',
 FTDR:'sha256-0Ss57sOESiHiEXib7ti2lUWRgEVuECu7NOcyMfK5PPA=',
 FTEK:'sha256-gRw1x7u+f7LpnzuAaPOps/bZwBWBt6uGsYghEKpyoSE=',
 FTFT:'sha256-V2Dg2uIAB4w1j4QzSKLJp1ffnVVl/gKqPo/TWrC2p2w=',
 FTHM:'sha256-NEMFntLd5xuDGBRq/0A1Sd785T3FgHIhB3xsB9RxroM=',
 FTI:'sha256-475fvEJgcM7ejlW4S4Eaipc5nhVsxYvqgHF6T8j0q4w=',
 FTK:'sha256-MwKjfABJ9OOzaS+zC0mQcQO0/LWZBahoqbIdcjnM6RU=',
 FTNT:'sha256-15Lf+qipBQsDHuFG6BfhV1yZZeYyZgT37LX+HTNw40s=',
 FTRE:'sha256-ZuuJLDDNAH8LMea5WjR/J632lxBCtVS8cUsnptRixsg=',
 FTV:'sha256-KeQCUx4OvbRomCbZBhtkfGD1tfJ/6a0WaEyL/uHpFjw=',
 FULT:'sha256-gDNOQT5lU+APCIf9Hxzoc2RmkVeliLvuvMjaW/YGalo=',
 FULTP:'sha256-eslwgFcKB2wSOsDNpTP6J0dnkk/0R6T3elTIcWOXhLc=',
 FUN:'sha256-UqU2Bn02a8GucE3PC7gbwHzAoLu/ZiXnDbgCva8NWzc=',
 FUNC:'sha256-bVFyWBjYKMIWoo1a2MJTW196wpnTQ346qi94JLkINEk=',
 FUSB:'sha256-pCqRe3dzLEvnhUdQjf/aBMuQIPjb0YZgBzi8FxP9yOA=',
 FUST:'sha256-2LpOuzhK2DT5qurC6nVQRc+ZqwKv1iiHwPIJh5+kUsE=',
 FVR:'sha256-fjlWSkOnSNBtoemvLYteQLjNoT3HF5QGU8yjdQROsjI=',
 FVRR:'sha256-FbUW4ChCrlsZbWxYaMPfrZZfngK/W/71GSPQVQm5lKo=',
 FVTI:'sha256-wwQr8Dao4yC0EF6K5m3Gs7E9qr7zcmqAcWSzOPT/lvc=',
 FWONA:'sha256-b4ipQtD4cJT0qkyye1X+19F9bXuEigqddKgI22heQ5g=',
 FWONB:'sha256-Z7qjH6ChFitbdCMSoaRGxoPzSqPWXS5+cP3L4vPOJVo=',
 FWONK:'sha256-pVuhs8sHuzQvcRBtU62SM4Kwlnes69Y4SLbfwEME2Vk=',
 FWRD:'sha256-uRpU4T99bFf2ww26FRrGMoIB1YrNsJJJiJJ9xru715g=',
 FWRG:'sha256-bP7Qkm1Qnz+ZFagc7RO5aqLX5b/spBCzikjC2PyLsmA=',
 FXHO:'sha256-4ItH+Q59yK4Rf0WJfIXWfM/n2PJbkJo63kTdwKQuI4g=',
 FXNC:'sha256-V7tJUvNwShtk7wVEVqbP3zNJTDSrAfQwylMAY+wFZfg=',
 G:'sha256-wMLJbJV+UVKGUiBVu0MMUv3eXbvjQFT7Q35BpKfyp8A=',
 GABC:'sha256-hDKj4xFAWOHcXDpoMipeXjSg9jGMXE1AkWuQ8NNHayk=',
 GAFC:'sha256-EPjq4k5RsMqBIE0IbVQKb1pb0nltcpu+8gsER3fzfVo=',
 GAIA:'sha256-tPImjn71CEVfwPDIKSOQZTtK8/KuYzkfSelk2aDCHO0=',
 GAME:'sha256-NolB9LsFrz248tU2IJfeEOmw0mTD3Pij7mRXl+y2v0I=',
 GAMG:'sha256-PY5cmdkPGpaUGGTbb1XAI8O700NMvK/QXVdAA4KM9vU=',
 GAP:'sha256-mgmhvDgL7BiNzJkdXP/aDeOwffBv3IP1Iyh3FNoykpI=',
 GASS:'sha256-N8772TWFLsbuedpJYT0b/3HuP8/mzzUNMNjho2uk3mE=',
 GATX:'sha256-fZMSZCqb89pXPe+OvOsYPUa+fjAEzmC99ZuGfImCNMs=',
 GAUZ:'sha256-ctIZYLKFrTw0YRuA7++e/eDdVT+NiHh0rpR0L+Hn8d8=',
 GBC:'sha256-NQIOMP1fpiqBV/FHttLDnX8Z1foLZRFd6S22ScoQFkI=',
 GBCI:'sha256-C+rSOLSXTxkkfwlJ9/qSE2srwnRPpuqXTx7qKJxw2D4=',
 GBFH:'sha256-gsOgfUtpio3R6YtZX92L5qzYaV646aB95OCQXqA19Gg=',
 GBLI:'sha256-59rqZLN+GA2KkG/4eXK2jrP6qapHNWscbNdOkYK1gmQ=',
 GBR:'sha256-ZQ0CTGIpKy3qWrXQGzuiQLAUSfvCVpAq0LE//yAybLU=',
 GBUX:'sha256-Db5nF0IyWiZhE8dcVtg1CvgC8zgs/pOuSsV41BFJ/DQ=',
 GBX:'sha256-OlG3TZGjUL3g91FAJ/bkmJlhXmVnVdLlAA8PrTUNw7g=',
 GCBC:'sha256-4G0s59EN35NmSa+wXIjbf0PWiw6cn2A899TnA5zcs1U=',
 GCL:'sha256-GoqPStXYDWBivPE4WhcHRkcZDKOKtNhVQH/JIx0M7qk=',
 GCLWW:'sha256-W3fZeWMWNF7impBsCU7RN06GdYbXASXMpUI3SAa5BKA=',
 GCO:'sha256-mwIA03bRII82u3PjuqD299Ol7Ubvm7GKavcVfSt25kI=',
 GCT:'sha256-KMlkJ1mI2mIf8X+JflCtKUek5r17jjU1jafr84n8gck=',
 GCTS:'sha256-/yL5UrMaMlHMVkeYfDFM2W4qu2jRIxFcC5Oc5PEny3w=',
 GD:'sha256-Zdebg904xsBFjE/frbutYCeyUaCbr2dRP0ISMDIa9m0=',
 GDDY:'sha256-1RMQv5O6LpUmjxkh/UvCCGP4XmJCwOr1a23xosYJ7bI=',
 GDHG:'sha256-QN0owDhfZlP8xyVfMlXZ6Ys7KhaFN5qyq0rKo+eoFHs=',
 GDLG:'sha256-TV5l446VVS3MaJ67FlENgv1ShtiXU6lRgWvSxGCROko=',
 GDRX:'sha256-MzFCWSCmbfivEmeQVVxGIDVUsMHEuVllv/UXAQRC9gg=',
 GDYN:'sha256-O4SL9wVJHhnYQ2DQEcZZ4OCXnik8kYXTbKItpl/FooE=',
 GE:'sha256-2aGg4sO/6ej7jVgiJQBLaJpxpkjBgJImc7thTgAPDvE=',
 GEG:'sha256-Bw6cICvdnnh87q+0QMKJlLzVJsotrxlhcjyxW4FHVQA=',
 GEGGL:'sha256-5dOP+y0XjS2DkEoJMv/bH+m5gwdYyT/BdsUcH73o/x0=',
 GEHC:'sha256-KwjzMnXWwaOYnDDsRIsNwyMz3p2aAjCC0GXFUaIA2qE=',
 GEL:'sha256-Q5yflwmcJ848O8wIdRXHefQ84KxGXZQkR+AtrGNfIlk=',
 GEN:'sha256-mfILLiiV5GMKyE1qbI1J9oANcLNmVKdZ0KOM5kVZ8jY=',
 GENB:'sha256-VF+SeRA+lL2tHqTEKeb1iibVQu23hMJ2XaISh+b9M+w=',
 GENI:'sha256-NAbtqz1Te7pWXeKoE7OwZy2tsJqjOpzZg8SUDEFir7I=',
 GENK:'sha256-YAUav7y/bG1xXzPmr4f4npWQyV8VQoggFWOo3kYUndE=',
 GENVR:'sha256-Dk1DEzvF1NOWu6D8gLDhsiVpUi/fuGDPYStG6hFHxX8=',
 GEO:'sha256-/DzJuG2BFDaSIuY01QMXMFp0UF/G6flBPEuVPt2yTUw=',
 GERN:'sha256-rRy5/4MU7PiAUT9T70nCQcoeXsfbY83Psf+S2SNeFi8=',
 GETYQ:'sha256-ZTXR1u66HnO5nr2GRAW1idmy2S66scRjUxxb4ePA/EU=',
 GEV:'sha256-nGfYzt240IaSi6hAwH9IYH4DO+izfzKs4Y2kyK2fGuI=',
 GEVO:'sha256-DsjglM+nlfG091KFnj/tc7xE5F6slSFQAEpu6VvDkd4=',
 GFF:'sha256-iDty3Cc6jXOlFJ53gsmhws9kGbTTn+Bkq0ZvWT6F5+8=',
 GFLT:'sha256-xZfeGU/7hei1/vP5VxtuAwcJYlWVisFYqTvYKnnuE/c=',
 GGG:'sha256-4CM1Oia+zl/7whXf2hqVAJqAcerHQohZM/IbpFy/Rm0=',
 GGROU:'sha256-GHjBjJXiqpzS2zioqeWHXSMeeL3jFZE+RASDyGHbS0w=',
 GH:'sha256-T4GuzBOqlIQ0uuDHBGtC3wrXVUnMeMRTfmgX2zpsjC4=',
 GHC:'sha256-ObO13CcQURxwRqNdxtRWnetjX0uRmoVzmnmW/e9BVLI=',
 GHG:'sha256-Y87Vp+51IwsoKx/htHVgc29zgWyIIZRfTDJwe6C1J0o=',
 GHM:'sha256-hNfV6+vYbijELcI5CTMn4X4VhNK72O9inP3nMbe80Eo=',
 GHST:'sha256-BaFuwyMhF7HRjE/MNBB2VgS0PROTs3Gtl1ZkJaQBcgo=',
 GIC:'sha256-VxVML2XcJAzp1GVRy39ohpXG/alR6k+kEgGZjQgm10g=',
 GIFT:'sha256-ao5e0PryGbQ9/KSWGmQ17mq3ll6hNM5Agz3fliikgRA=',
 GILD:'sha256-/WaiQDpsIOy57aKnFwS0FyCLhnqGOHjwkGvOexeXEbk=',
 GILT:'sha256-MtES+cIC3QBK9KyXG8TDj7lvzAYnrpzzw8pbF54BbKQ=',
 GIPR:'sha256-JBE7qJCH+zlwHAMOsrpcYnDaNK/TkT/k/nlTs4NP+bo=',
 GIS:'sha256-oJzFN3KnDFwV7NTfcYXR9kwm8cJUsulFNhWaSJmG2VM=',
 GIW:'sha256-jUiZQ5rgkqTCW1vDw5BIckLke+tD7n84hDOdKdhTvdQ=',
 GIWWR:'sha256-QHqSDTTuy9mpCrPFXa1LH5R7p5d86HmFdpMzT43r9Vk=',
 GIWWU:'sha256-CHMW0UuwokxBeG8Y4SZP1rpfOsYSiAlmM2l6bxhldtY=',
 GIX:'sha256-bBKcKxelsm7SmpZlhvcKVXn1PIX1XLVlCjc9MK6wcWE=',
 GIXXR:'sha256-ZkBQ77wiPEdMt+5GXHtl6FezNs5Q0PICaTuiStTm3ps=',
 GIXXU:'sha256-qlEIVsDWkHwymGVN4bX2hARk8HdtcTYh67VvTkiwqfQ=',
 GKOS:'sha256-WU+mSBG21I7pMHJQJB1JWinC+9/ai+gmN2AAhcpjPT8=',
 GL:'sha256-Bj+kdXPG/EajE3S6z2JCupvVP8/4G5ZkejjvMdPHYsA=',
 GLAS:'sha256-ej7JX55cOk4lHKZCilqyrve66zM4oyucwh/kjr2pNRY=',
 GLBE:'sha256-oUBrPD8Re5sPAz7+9zZ6Z5mi0WcT8sLxIz2bbf1kRgU=',
 GLBZ:'sha256-HfyQEESMYHPZLqq4TpA9458OFOK6rQfY62hFSJCDf8E=',
 GLE:'sha256-YbL6vLcQ7T4OSX5yIW3Hf4E/bdJrCaCSPy9I/WbBQz0=',
 GLGI:'sha256-N7KQ+XdWOQ5BsY6Qkil70XBX+G1dczBWGW/64J9ethc=',
 GLIBA:'sha256-BqaiUqnHguZDjDRVdIVlfEMt7g+dr/aWbaHyrZKdoxA=',
 GLIBB:'sha256-VZCwTuEccTWPAxKiwDEWh4iEH6DBoai/9z/bWPQNPJY=',
 GLIBK:'sha256-AyyOVf0j3gRhZLq89nwibsTNwEVFNT8giZXLUKmwHvw=',
 GLOO:'sha256-km8yFo751/2aoJOGgpNByP9WAO2VntSj16Bcng/gCcI=',
 GLP:'sha256-nCsoNoOmd16nCjA1Ptx5VfLQJn97Lrpd82j9/9kVzaE=',
 GLPI:'sha256-QnwX4hk4033NLKN4+nosZXY2Xhn8693Kb5Mwy9LUkNc=',
 GLRE:'sha256-glerBlD2pw+h39GDyrZAPERG0XV74kw2v0Dc4ATNTSQ=',
 GLTK:'sha256-ZHSYZAfJnVain2+CmNF6Ly+7CB6DJ/atLWkANf1ckuA=',
 GLW:'sha256-Hm3TbzxjY22kt2St/WJGSVxT149Mmt5CNwkvzGpGWIM=',
 GLXG:'sha256-dMwdm4MLi4pRg9LPsMunYICobGx+SoYUxzw/ZjAU5eo=',
 GLXZ:'sha256-BwC08kgq7uSBCW0yvGnaIXuTFCiAZPJupsQJ9mRTrbw=',
 GM:'sha256-UkoIQeB1AUd3kamw5NueMEsvF2P0pCQDUGQcipTBvoE=',
 GMBL:'sha256-/aaECUA9w71iIsQdDMdiBEvS6fZQEEpmmgxCKNXER80=',
 GMBLP:'sha256-FPWjSdCxrYYNoep0b0Fi1Y04jpMWrtiTZRh/kzdlhDY=',
 GMBLZ:'sha256-koNIduIN824RSZmB+Avv8TuRPgF/lnrUFHLaNRKs9hw=',
 GME:'sha256-Zttk/SvE0pBlu5kHXj76ras6rxjXOwtRx0xJAyvVgPE=',
 GMED:'sha256-0BnLFy5M74r1mxVKFXyIgL3hE9iayMcXhuA2PrFldWk=',
 GMEX:'sha256-xDRP2x+RVT+OYEsvZ1WORkYlYn7kXFV59dmHgUaW6gI=',
 GMHS:'sha256-DWbhs9ffdSpU66UWhQkPP1dyWuViTrmQElj3tQ2jds0=',
 GMM:'sha256-Jye52jejCXMQfMxgH/sIKfeFippVNjXvBW5C9wdtv5k=',
 GMRS:'sha256-vUvhKD05XYYOxP+6WMICzbBZsefkNcHSZma9Zr3TztA=',
 GNE:'sha256-7JYJmUHXTCu/P6R/mP2I78V+ANCu0yibh0AOmASZ6Yk=',
 GNK:'sha256-9IlcIjsnBr74W3Zpkphx05Mcl38bUkI0v36vD3KqO6c=',
 GNL:'sha256-QYFGu6cfzXm9LCL/uVnOjQkiE7GQ8appEi6IES9vpII=',
 GNLN:'sha256-Git5bW7r8mElOgFYlwhOr7R3jAmAleQzkRbw/pLumwc=',
 GNRC:'sha256-7zixpmuMoR4we95SOrOyPn8VthQTRcYXitUSiCfs1qI=',
 GNTX:'sha256-/iIEeKOhVfbE+8PlotQGT3Msug+ajlmS49pDWPR2Iz8=',
 GNW:'sha256-UGbH2ed2tnTJlVfiASKZdHWE72z6LLUJvs//JXcsPAU=',
 GO:'sha256-3bS+D/2H9d2E5TqztG74ZBgVEChZGrijoM0Hx3zFDpI=',
 GOAI:'sha256-vBQq0BAcwPsGMk8p7TJCXTD2Xkd/aXRIR0VGDt35ZNA=',
 GOGO:'sha256-NkZPoH8OzQOvyx2N1LuPSyVZNxojZC0oqEhSGWm6Jd0=',
 GOLD:'sha256-8AZ6LqLY2Ih3bZhhURwOrwNMSNJxeCscl0QSYD9WoH8=',
 GOLF:'sha256-aCrb7k6en2mZH4nkTLmB7yGfsSFRNOnoZn4l7Qm5Bzg=',
 GOOD:'sha256-24u4/Dr06z4jA1fKua7xJfPMHIy5oOeIHtrmcKzIiAg=',
 GOODN:'sha256-5DQR2kna/COXQcpdj2k6I5ueQg5z8bX1u0CcXcQ99Mo=',
 GOODO:'sha256-iQBRaCMpGuA01WlGewOQSWu48K05u1ehbZVADbSLL+M=',
 GOOG:'sha256-7zCIb6Hpc374Axarpfp6/EQhvWxmM7kuQtk9PpAIfaU=',
 GOOGL:'sha256-RE7CfRmQUy6yOvDznG/qI6fGuhJZEH6CMP8jlee2RPQ=',
 GOOGM:'sha256-UZ6Rz6Ja8YEDJlz/5bQjGdGE/RvVWYD0oUJA5SQHV0s=',
 GOOGN:'sha256-ivIFs51CGbWluinOzIBJMm4tkL6LWdKqtIUnD1qBHbY=',
 GOSS:'sha256-/BP40uLpAJBzkEZizdC7kZ6k+8sOMDcF/tJvLE52KRE=',
 GOTU:'sha256-jqC4jfozQMLT5heeiRicgPOqU1NHTpn07ml7IRI4iqg=',
 GOVB:'sha256-enuBVDVgZAoACOtLNsgRnrFWk8WRVDqgDlf4P7ZXTvo=',
 GPC:'sha256-EFT3M+/PZR9SgDkLJWZBY2sWQkIjHfM6Fg1BdoO/mLc=',
 GPI:'sha256-MZpBkFR7txGE90s7eY2vzUYXraAbbc8ceZ7ID9Yzeek=',
 GPK:'sha256-feb0yKjcvwVFaYJe4b1pJ7cIA0D0b2ymadtUcaMU9/0=',
 GPN:'sha256-E0jxDLMD5u93P0SYANS7nq6g4DmH1LOitpUbDyhTyeA=',
 GPOR:'sha256-UzY5FafSovsPO1kHdvLTelbGKM9vxMqiYXNyhL2T8fc=',
 GPOX:'sha256-iW5v04gsXS5w67tErAPgfLOTieBd5zwznYgKzary5nQ=',
 GPRE:'sha256-RWONNcS90LbcAH14FUbBOVqHZHUEzerN/VIRX19gLfk=',
 GPRO:'sha256-QxhuBQhVU7ydk4D8NvvtMclV4N+L7LZssR5BNJLrNsQ=',
 GRAL:'sha256-9jQ5XohCCF+SLcKb8Jj/mRgC2ClROzFbzVjHfH5y5bI=',
 GRBK:'sha256-Xh4//pY7px2UDf4O+GO/jgeXBHD4TSR8aI6qXPnuvB4=',
 GRDN:'sha256-7J6wtfIXuB4XLcZw/Kioz6eVnxnUxZSLhgxtpoi2PVk=',
 GRMN:'sha256-xxPo7lI50RWMCmLsY4Q4NkLiFcdoT02MiUw8r/LxB00=',
 GRND:'sha256-Wp38shODxH56uxRJi+dDHe27PRbELcSWCNzQz9CxoJY=',
 GRNL:'sha256-iArWnr0S0vk0rF029if/G0eO5CSi6X/qcWUZsYyxy7U=',
 GRNQ:'sha256-roJ5sUxvJYe5CRl9EVJMoWyU43iMzmH0+7MpBpw+/yY=',
 GRNT:'sha256-QtRZ1w1dtIupIPGl1yE33RnxJIbuTDfOJ0E68yqPchU=',
 GROV:'sha256-JkRekThoMmGmW1sP01RQ3SXuIxJKTclqkdCxjostPz0=',
 GROVW:'sha256-CMpfFMyE1st2X8HxC2mR3632M21+ioW46TGjf8siNf4=',
 GRPN:'sha256-N0wR96KzGMfxhWVxL1ROhGKlTeX1QTcezWlSmexiLU4=',
 GRWG:'sha256-FCyvnW74sMIJfqyQlmjEPvM/cVNzcej52/+wHqCZLyo=',
 GS:'sha256-qyyKyW+nA2TLqEPJeEcCIcB2KMmq1n6kSJ9XR7hEFEY=',
 GSAT:'sha256-jdWI36gfxFmLj/jR7xtRXC8Jh/kj9aEViS3V/8sss1c=',
 GSBC:'sha256-AtNiMj5AeffxH5iJSJAt2wVMV/F66fQckf+ZyJTBNNQ=',
 GSCE:'sha256-UeHz/+13glPflb2tZfrZeujg7t7rTvP96DiMWEBO3Gc=',
 GSHD:'sha256-kxP04ovxsAQvZKt8ptWzEmIciipoPWRPKPVqC56iHHs=',
 GSIT:'sha256-+RtdOE7PY3/6Vn5blhQqVoiIAYWZmuU5LtU7fcOZaoA=',
 GSL:'sha256-+YFTe9xE1BP1cYgjYvKruUSacWgy2Ew+jxBQfOqR9jU=',
 GSUN:'sha256-mg2+ntIThZfJL8JRF8Zm2ta1f7bE1NkdX3InFLaepu4=',
 GT:'sha256-/wiXT2xPBVs7NkJAsASQ1zIu7IKqO5DUWLT3/hKKC0M=',
 GTBIF:'sha256-LbTv27LwBfMV3LHCaEhHM96EZu7LAGQZBPdOAcq5CcQ=',
 GTE:'sha256-CeDagFmD7pTWIHKNY+Nj7yJlOoeAe0RRpxZXKcRaO5A=',
 GTEC:'sha256-rf8/seeufTm40J+sgZpP0e6ZjlfZYZqx5HWiD4LXIKo=',
 GTES:'sha256-JiUR5QDfu7N7vzD/GMo66VdwXAYKTmcannRiNvzPlic=',
 GTHP:'sha256-KFB7CAHKVIjzd/j5jhY7lm1zd4KdtLw/P2QVXFTswGU=',
 GTLB:'sha256-9JLOeyvr9um4lRFX++7kQsyIptKL+rJDoEQWPTzVuYM=',
 GTM:'sha256-DNPb4s/wSWFaSCAnmCLBUHaDupC5gYSLRYKTtJkLRDw=',
 GTN:'sha256-OiWRlfkISRFcY9m74x9pLXpWt4HbgNkMLuzzVGHp1UA=',
 GTX:'sha256-1DT6K4YkijHYAXJpQPkz3xMMiHUazzQAEpKBWORgMGo=',
 GTY:'sha256-AEVrWetyJ98B1Q0Ur42A3JniFbqrPs7urY7YSRXtFaE=',
 GURE:'sha256-j/1trwLbe+Rnvi6LFyxQ+L4zuY/m0h4Tqkt6NsnXUc0=',
 GVA:'sha256-IN1RjuF9QytN1/bIJBgPdZ1gTj0z0zm3MsV38Bi03GQ=',
 GVH:'sha256-p2GNfLhBdPPwyOI9AOtK3qiesUoqLGkrchfKEofDHws=',
 GWAV:'sha256-n0KoubIHdH4pAZIQaZB5UN0AGY2beVw0W+U7WwEYD6w=',
 GWLL:'sha256-69JqUtNWEdYUWC39yhAuGzFBAHs+swt5wWLHiOUUgMM=',
 GWRE:'sha256-HrvcJCOiXa8XU0zc6k+u5veVwrx3Pz6aeIEq1kqLiTk=',
 GWRS:'sha256-DtC3cRxuf1SYVvBIJHAUCK4s3ABgyrd5zsEDaDHcplI=',
 GWSO:'sha256-lcp7KZhLZ8R2iSYoTrO+dKw1H7g+y78N56FPZIvy6IQ=',
 GWW:'sha256-UvBenkb45S6blzaIn3jNOd0CSiRnewZy7Sm1H1Ztu5g=',
 GXAI:'sha256-k0dI/ahPN4riX+zpLQAuahsh3rd/0+tsBjWmCoWE11s=',
 GXO:'sha256-rFFF6jwl/4NyMIbY4beVPh0wiLH8wWm7jP0wOB35+G0=',
 GYRE:'sha256-mAh4QXX85n9I1tRk6cZl2LQmUfYmy+MqIWEEn1N9isQ=',
 H:'sha256-s51NCL4QcIxnop5MVNLm9EiF0MwpFaXj+0SzUDiTDrY=',
 HAE:'sha256-F3/aUQhNB/fMLzI2M0CjHBmUOFshRYFWXJt/POlWLgQ=',
 HAFC:'sha256-BCnmlIzhLfzCvTZy68kLXRRn2C8qbN2RwZ4Zp1BqyhQ=',
 HAFG:'sha256-vXDtnXXvvg+MvujYO42QSDDr+QKmQxoCBwVp4g2teUY=',
 HAIN:'sha256-ZB9Ponxopcyg7ZcbfhB0B//N3GCAneRWTuHVhWtOPn4=',
 HALO:'sha256-7+Sr5uf4fWozMhgFNcsWym2nrbwVL8azK2t+LLGp0IQ=',
 HAO:'sha256-18vV/Wr5QArJyqLBPdPZX1v2ECZusN1pLa+/3cJCxD0=',
 HAPN:'sha256-AH9iNcAoUxX8cMGVOMyePz0ce928BtT6/X50VpMYrjg=',
 HAS:'sha256-C+8mJlkddURXoQP0q6xdTWhrlGEGhDyZHGHC5z1teUA=',
 HASI:'sha256-tGIomQnJex/QX79Y2wbMb3jEai4rzPCN2PKyfrhj3zA=',
 HAWK:'sha256-lVXc4s9//ndkRmDFK5ORb3AUHRY0DwptsaWPfUuAnTQ=',
 HAYW:'sha256-1q+foV09eQO9mwaAyeK3KY/0cSihpTjDFbbq94TxK8I=',
 HBAN:'sha256-tOa2MuxSwGeXgnHqCiSO/ZTfG0b1/FhI1lEEzdGElrU=',
 HBANL:'sha256-+1KPM7htpm0wXSc853tJUSKM7xhOB7RE03KLQ2cx4PA=',
 HBANM:'sha256-Jm2SdYvZePyCcw+8NI9xUAgc1V5fFmFknSHH2cR0BWQ=',
 HBANP:'sha256-9xYOo6IPcAzAYUztmKFMi1bAaee5pjCxmw8/c+xQ6jo=',
 HBANZ:'sha256-P2FvDGla3l02hICMy4rmpwCby8eKJMz7A7TLX9xf/bU=',
 HBB:'sha256-di8QB3S9JV0ZGAue/prum6+DT7e28M9R6sFEQ73xZNM=',
 HBCP:'sha256-nuD50GAoHT0TutYFDqkfh8uk8ULsT4ITLquYwCJanWY=',
 HBIA:'sha256-oBns5H3QQbrCsVy9x8IKSWMMwwXo8qJkT3lIrcRy4kg=',
 HBIO:'sha256-vL82i1qBPEBFPCTbdBQiLqU23QA+Q5/B6VzXL0NNG/g=',
 HBNC:'sha256-j4GQEn2Z1Lcny7bN7AptzA0Otfr2W/5GcQGL4cJRlpc=',
 HBT:'sha256-DYQZ++J4IjGNn3ZlMnCXSsWtLDbboNS+2WhOgY3NRB4=',
 HBUV:'sha256-RcOMvY7KvyRGOONRG1PBpORiyKeThG5EdQHU9bC2nQ0=',
 HCA:'sha256-pAj9CUeFwZCg+b5Z8uDPXidAORUTKlfWjsngPgEa8lY=',
 HCAT:'sha256-6MJGZT145//+fAvy9AynO17F0b6sDoegwMCjhrxeJpY=',
 HCHL:'sha256-uu0w/D6vfWGKzt0ssuuCXvN1dtzVyy0wZ/zTTope50Q=',
 HCI:'sha256-PPg4+sJQtBXTN8BJLSHD5H7uaitsAyX0BeF5XGHcZOE=',
 HCIIP:'sha256-ulNPbFT11Ur/YOFfQUSAapCRqgWMyMZuXUQq8wV7OUc=',
 HCKT:'sha256-emGg4abC6UWB2MYjUuD/q1IOH37mbdHBayKpyNCWJpI=',
 HCSG:'sha256-TatUTApSkSulQgH6iB8WGL6A0XCxTO4F/sb/Nf9s6Vc=',
 HCTI:'sha256-YojzXsIriujTpNplrV6MPcT1Qrz4IuNpnNXeD6PRf0A=',
 HD:'sha256-kSeBtQXxAm3pQv0pWHG/KKdj0Trmvzdj09k1r2uY7M8=',
 HE:'sha256-3dDPHRgwPRZK1H6vjTKWniDrwpAJhPmiKdevRXEGP24=',
 HEI:'sha256-76+keDlrPvP5OGLqTibQ0pF92AmbQ4ss9nZMdIRnoXk=',
 HELE:'sha256-XKbD10yXyfSTogqvgQMx0/YtqH9c1avLhpy1GyUT3S8=',
 HERE:'sha256-WpRx9Ao/DoVtS1SPxN8Zv0xjKqflpnapjiOzVPSi4So=',
 HESM:'sha256-ADG+QCFv/IaxxCjGPT50y70v+lOOWFFBZplUW7ZTFQ8=',
 HFBL:'sha256-OcB45aKqq20B0lctKOvPEJVCj58qpzGaaA6qIiFujpo=',
 HFFG:'sha256-UMQOCzKASpfH1H3soamjGPbBASVRb2ZOpF2EOxh1MyA=',
 HFG:'sha256-o6KygN7+5IVAneuNwB7r4QVxdKTWIwfCO1wSUi0EshQ=',
 HFWA:'sha256-0tqjjTVRSw4WloP5asXVO4fnLwCEuG19J0uDVsrU+2k=',
 HG:'sha256-UH0WA7qiodJI0b/FgZfmI8G0Zl6v5pee9MZH/vHYZMA=',
 HGBL:'sha256-rv2Q8gunECYj7HE7aL2UFK8UcCNFL/b5uBGCc7Uc5Sc=',
 HGIT:'sha256-cXvhtBfjxF1laONHPszOAcWpJhIje25WrRUir3jGC2o=',
 HGTY:'sha256-wNwiHvWsJKoM2xCgFV6/ZfEhNzviRevzuzN12MmOvkc=',
 HGV:'sha256-Ri8uSufoClh9Rrp1FKajkCC2hrH5fpoAOsIONnuhg40=',
 HGYN:'sha256-hcYSu+0mcvgL718Mm+rZ0Jj5fSbL/PREfNSfiLfouSs=',
 HHH:'sha256-f3sBMnractH/EqLa7/KHyaLJCb9fpbs3ZJln59j8ku8=',
 HHS:'sha256-xQSJZiD8Vd7+txny94Jo7oIA4WoCqhR+FBxRcItT54k=',
 HIG:'sha256-e884ButvLaS6q8Kcraz1WoR+X39YjgkIsfpSAz4Lry8=',
 HIGR:'sha256-7ttGI5/kC+2rqjWueZXCe07E8byC07HQ6hf84yzTsLo=',
 HIHO:'sha256-oTLgsO9MWUYTbYm2y7KJS+A6jGReSq7olmCHDHGdCQY=',
 HII:'sha256-4Fj5vWz9jSkqkbOyNhuWfm59Mp53LsUaKz6raBd9BUg=',
 HIMS:'sha256-ibk3Nc+INvV1bUhra8Ndb2pHbAO8XiIfJ29n6MOR9dQ=',
 HIND:'sha256-2JwUYGaNBvyeQjtZ5GdzGVT7ehClur+lk/+mdYR3/lo=',
 HIPO:'sha256-iWcMQcrJtw5ayrZclZ1EBR1UPvqYYjPpMFckFnxJm2s=',
 HIT:'sha256-9djPNMBi0cykwHPigbzB43R8EBdC7NEUYe8alC1h2mc=',
 HLEO:'sha256-sa/Mo6JFt9tIvtoT43hA0YN4AEymw5I5x2ekc07N6vQ=',
 HLF:'sha256-AIjSLiOdWmSp5GSwTpsynv1SoC8mRTtxfPJ9XZr7/ss=',
 HLIO:'sha256-toK3/uT4mVZBK2P27EJDYpeMo36RcnygF+1GWfV3snQ=',
 HLIT:'sha256-LrAokXcfyfZgjieqXL/9peOYDMWJ/HovCkpQbnv2F3E=',
 HLLY:'sha256-cJJQnHCql+HDB/m5JtxdiEwPaXOYVsZ6YxsXk5HAWKg=',
 HLMN:'sha256-mwqzCvJJMDmID+rPheU+xQUqJIy3HUsESgY9Jn7Jq+Y=',
 HLP:'sha256-lypfxS/756DM/ZcGDTnS9tUwkpYHJhuikYPthtGYWrQ=',
 HLT:'sha256-Ar5zonwCS8pkTUY3qKJg1z751w53sB14drrcaJbNxRM=',
 HMMR:'sha256-RGID5I7gr0SCKMwIjKeoVMFnT4j2yHYdxUI4XHjdS7E=',
 HMN:'sha256-xP83eSoiiFJqUoFOWUObPAwEog4DeMxG3Ts9qpbVI6A=',
 HMR:'sha256-IADOj2oXnvOcj9I4KxPNnruaq5+lSVaGfgzEue4tf98=',
 HNGE:'sha256-Hp93B6aD1mN8GAchpxf7ejfrsnOg/8O9aQoyH2ZCbEs=',
 HNI:'sha256-cIEF5CmLNADfZFWU16iuhOtoe7v01DnSA5q2dn8NLKk=',
 HNIT:'sha256-G/QX/qMBwXhgOtF6d00t4jbzWMkj7UUbbi3XZ7DAYCk=',
 HNOI:'sha256-qKR2TwgpBvNiTiz/sY5uN3F85aDo/lSfCpH5e+dvVeU=',
 HNRG:'sha256-e3hfYHRleCUC0Vru9Bm+ExPnptvWLb1WnP6+ZMbxpTo=',
 HNST:'sha256-44lS41+Fx2ZJWlJzLjFrIKXZM/dteb86ZdkVlw57EaY=',
 HNVR:'sha256-+thUu0t7R5aXgeKymwF6GHCaLnGfvfqEbmG+3k7wHNg=',
 HOG:'sha256-ZcIndcrinwivvaS11F9atxv6cWsy/e3AHQADM+/Ue/E=',
 HOMB:'sha256-1hq3UDwaAhJ6pUZSk5t75vJ1cpozE3bN+Ooo8B9nvaY=',
 HON:'sha256-Bxi15W2L9fSWm2fRYk53ugMgbWiJJWZZ7SBNBq+3UTA=',
 HONA:'sha256-gNnDYWSl/yhb4U40ZZkPtA6I9uf9rm+RIy9sIrpFxsU=',
 HOOD:'sha256-g8oBkHuX4/dV00L57DH7HjkhbJ0kIYC9WI1eosBG1QI=',
 HOPE:'sha256-GdakYYntFNBM8VQwVyNpqbEovxOYzgTBbEbQqU2EWvs=',
 HOS:'sha256-dj+83uO15t9mW+6k+soZZkFYI40gVjadt4rnME3h/xQ=',
 HOST:'sha256-s7iiDdRt+8SquGlDqzS5qEazG/9nNeMCUNtIOgFmxww=',
 HOUR:'sha256-2mkSl+mRHy6kZKXToasjzX9jS8IvWAjQp0qsaCtt2+c=',
 HOV:'sha256-RamqyLBCNrk09uVDNl8Y000Qc/+g4GTrL7S+OQpADgs=',
 HOVNP:'sha256-84uhwnL2dQJb3myrRLxVg6kz7nrRbCSvRTHhUlOCGcI=',
 HOVVB:'sha256-3st7G6qSlDblm7zhe1UApsfhIJn3H46uUSzJODURa2A=',
 HP:'sha256-zN5V6hRRULOkHrbGxSE+9quHhShgEAGuOk5hw/20WNI=',
 HPAI:'sha256-Qco1zh5F60oFTl133baJv6o3RaOmaobOCnoMDZxOqA4=',
 HPAIW:'sha256-t1fLJzwNAGr/KrIlFomJvfh/7zCVvduRRLqmvBQ7TqY=',
 HPE:'sha256-fMzb8Y4BTWSAMHYom9ZItFIfg5h/zkhsCh4Hu3UTYIo=',
 HPK:'sha256-FOYf1+jWFeX9owaBfhCgbpLaEUdiPykUrM4i12Hma6s=',
 HPQ:'sha256-/sJ1xOUPNql5BU9m8sqUjCR5zkcPtIAa0pW56ynMNx4=',
 HQI:'sha256-MfayholOi4rHF58mqliPdOOrOiuDhXNlMgC8YopHo8Y=',
 HQY:'sha256-AygVkaAkqd7s896uusrRSMYksZa6SpAg0GM6l4l7CRE=',
 HR:'sha256-FUhA3phAI3GvX4qgc3Uy6goDqU35p3a4TujTb+Sa+SA=',
 HRB:'sha256-MRZHb6yQLyMtmgA9k1swjRxOvTgkb0thXvA42puJLYY=',
 HRGN:'sha256-k40Bkn4Ui8l1BolasdjZ5tjruxkcyoWragwhZdkREe4=',
 HRI:'sha256-YY/Bh9cCbL3zydDhiWUhzriMnt6uvIYHcR6m0sw1wBg=',
 HRMY:'sha256-+ZxXwPToZiEhvNPtMHQPCYZL2/Ntqio9WxqQpz5JATg=',
 HROW:'sha256-sqG2twiBGXxM10vnImeFg+TfOz4LM0xFI2toFWYA1Is=',
 HRTG:'sha256-NB7UrgDNsNbhCevTsYrjYgJYJbeTUkI05ltrVp2KrJ8=',
 HSHP:'sha256-794NoXCV2CxhQxhZwHyc0SjWqlFjUi3LpcfoQAnlHz4=',
 HSIC:'sha256-poCF44fVzafUqzWRw0PsyWzwXax67SFSBLnv61pg1dY=',
 HST:'sha256-D73IcKV3x/sU192WiYzWKDMd3yEqEcTQejj8Oxu1x0U=',
 HSTA:'sha256-f/ixd7O1BHHkeYlPgJttQR1wkFl8vAY1c48iVn7F9T8=',
 HSTM:'sha256-IDVHbIrVAu3Fm7WGM4cLat2N+v9xsR2xRqxvMt1Sukg=',
 HSY:'sha256-oAK6FO7yjJzw2FqjDj8i79oeXBfz6bsZ/wj3bDclpTM=',
 HTB:'sha256-kyLKcUwVtsM7adh4riHtFwvfNF52OnuYcuZdFkJqrRo=',
 HTCR:'sha256-gS63rdQ/yJmNrWCbhwehWj0X3YQZa1UUHoKw57zDYF8=',
 HTFL:'sha256-Pjchrmp0nMvHiO72x3qUI/5QHIysAzaPeVIG56bBYlI=',
 HTH:'sha256-yMAtkz/ajNE/e8ANgTXBDXFSC/Odls8NRhMuEJFa4UU=',
 HTHT:'sha256-AlKdoykW+nq/HuqMhZXIQPP8jIOA6UmOGEdoXWVa0Po=',
 HTLD:'sha256-VdwgELQ7y2r/50wLzGrlqMeSLcUn3pi8dCx4wSlztPQ=',
 HTO:'sha256-Fr2Fvf935T5z2TdDd5eDu7MKP7QxQD2jSkGf8roYvp8=',
 HTOEU:'sha256-7Bge1la9PQvUC91Z2G14sp+fOiqNkKnsQZdePeEqNwA=',
 HUBB:'sha256-lJDrxDV/99IzJEsTJg6chGejgx2qKYeSq2GekG/Eppc=',
 HUBG:'sha256-fuSAJXdRto1d7n0g20twjSE6k3jkLwrUNHzTr0UA5Hc=',
 HUBS:'sha256-UXu/L4CjfHjbiQPBE/TIOj4u8yiDn+5xS91kKhJZVec=',
 HUCK:'sha256-9l91JOT7PpNP1/WxfQN7gbCiLzoD7NQyuJ6ikaoDv5w=',
 HUHU:'sha256-Xals6BbriARyX1VxiopmL/cbWrBanTm5mBvLyuGD85I=',
 HUIZ:'sha256-1N+OnmO7tETbpeyZCPC+MpPxJiIzViS/f2q99z/WudM=',
 HUM:'sha256-rP3zd7mXKvXfsGeexikl2X+qoqR/QMKSU0Y5QxANc3U=',
 HUMA:'sha256-7BqkV/DJ4dgDtKH1ZJbx+EGL2B6ELAb0lQOPiI/KWr4=',
 HURC:'sha256-kY/nmU2DH36tCGjkwkEqslORgCdqYL19taIYOZx9Qxs=',
 HURN:'sha256-Q+/dkDAmTNW2JzMlXJifFUD1QYo+BM7oB6atlj1v3Nc=',
 HVT:'sha256-im2/xjyGSToXZzaXCMGrwaYLXJZKJkgJBYL/uCXCJ+k=',
 HWBK:'sha256-MNYedCxY3UQyvYnZztYxGWPfaBvvKukhMx+Y/IfT7ic=',
 HWC:'sha256-u4nfB4dIZ+OwWoj8WJ9s/hFEN0jlBAnJqf6q/fH+J7E=',
 HWCPZ:'sha256-pkGJL8+okDuURybLO69racJjr4XQCb7sElVw1VM16n4=',
 HWKN:'sha256-q3jC671ExqtVMsooSUAQvodfgc4/diKW6jHy/S/yea8=',
 HWLDF:'sha256-sQjSbLo4iswfnvZwaxezy7xLjjUxNhLcmNyk5TrXmh8=',
 HWM:'sha256-YA3eauKp9HHHNVM23LX5BsVXePgD+fMd8jr+Pb9KlCo=',
 HXHX:'sha256-4nmb0tOYIEqwHOfNNnCCokAipVfGdFvSL+G4aiy7mJs=',
 HXL:'sha256-MzqiaqEq1jv4BHzj5pMmKvPrhQ0/xubwK7Tfoj5ZTAw=',
 HY:'sha256-YzxfK8NturXiA+FunQilbU2f8Kff/z53Cg7t9wj7baY=',
 HYEX:'sha256-9r8yuH6hAy+oBwXmnBxwHpDj4chUG44oCTF9vCYfkKI=',
 HYLN:'sha256-+d3sXGixWXhIjUYMGdgwavWDj5xosbpul+L40ObJ1YE=',
 HYNE:'sha256-odXPb1x6ADNaD99Y/TNlLR2wZONijQ9DDcezwVDC5UQ=',
 HYPR:'sha256-am0Ur7ssy+kCfA7iaj44a67kbyzcAoZORZlS+sPJopM=',
 HZN:'sha256-wQUYiE4m7xQhwO4VhJrlAp2yniyGGCHUm+3UZ61+V7g=',
 IAM:'sha256-xapxug8tgx4owKgrEW5XD/tyDFSbgfDJAVzDs+R8pOw=',
 IART:'sha256-8ip7494IhaYmnmvro8+cyhbvS8GRZe3xlrd4DXVx1zU=',
 IAUX:'sha256-zCfq7yChjn3mR3cClcMMRCNgnS8Hja8eOn25VjCfpuo=',
 IBCP:'sha256-qClgvvU8IL/DKyqO0vmTkFU6HHDTK2Uhp0+0f5b4RdM=',
 IBEX:'sha256-ChrgKYXWsSaxXMGzHHZQKaY50+xWv5dESOgsV+wR6O0=',
 IBG:'sha256-lKhQvvfdfg7E4M0MI+YT6VvzVTNYVBtbvL4vqpRCruM=',
 IBIO:'sha256-lOEBTuPdbb1Gz3V/n4ypVcI7CkWC8KcJ5e392fIsogs=',
 IBKR:'sha256-iHmGjcY1EY+sXjNTaljvbqqSNRzswHQazf4kvdSUuFY=',
 IBM:'sha256-DAi6mwvlBfCFKe47vZI3l6qTwJUu9dcJTlzEk3K1QcA=',
 IBOC:'sha256-g/jDDaymuYufK9N5+EWQHHRxlhmfpwbkCJLzq1ov424=',
 IBP:'sha256-NlOCqUCiwhdWJbsxPGn4kQyhzA1FM7aWCYR+XsUTqQI=',
 IBRX:'sha256-oKMN5OY6lN/63FmfgpAWZrG0C1Pn1dnzvewHQja3tEY=',
 IBTA:'sha256-OUxhVeAZ2BWAUFgkaTl3GOr9H0YN3uGiOXluCdqcpqk=',
 ICCC:'sha256-W+mlyz2ycTlf2MwNy8qD1+0W+0aMl3nuRKW2CMpJjOU=',
 ICCM:'sha256-j9++IKkYGSxCrM+Q2sJzC+4Bh74bKR3wfsFogbp39E4=',
 ICFI:'sha256-6lPETprugqLiKF3JkP+tXOoehiMkDijz6NWoECgsdz0=',
 ICG:'sha256-84kVWSXcwJJ/XpEwrmrGZXWyY97+5Q2WgpMnBo6pfVo=',
 ICHR:'sha256-rNZogFAZHJUyykL3PvcKrpM0LZt03ByctN3yipV+Urs=',
 ICRL:'sha256-6FytEarxq++gg3XoveS9KQm6oAcaKDXhVsMfxYs6Wfc=',
 ICRP:'sha256-Wt4lPO1/9zsGEefJOcY6V6MMknW6qo2og66+JNcoiiU=',
 ICTSF:'sha256-K5AMSm7LElDXQdgCgjaABMa31cIb9luri/G98RaJr4k=',
 ICU:'sha256-MblfPHkfOHvADFQI8n2SZPwHWIrYNvAzEgZ9hQioEcM=',
 ICUCW:'sha256-OCl/GJbmOjvFR1DkZfzfdMdNrEoqoDf2WoPvzzJOkms=',
 ICUI:'sha256-Y3lTBnPUPZeTtvUFVJJzLwINCdYRuQM9WPqdwlVBKuM=',
 IDA:'sha256-fhc8XFYpY3r+GzG//ROtRkfnBGBy34bjBThOPTcFuhs=',
 IDAI:'sha256-4cZZJTFi955KQhESBtvJ7OInjPfJagpKwnBDz8V2028=',
 IDCC:'sha256-eO/F6kjfysD/XZB9laxEtkj7xO6KK1mwcgbY/H+FhCk=',
 IDN:'sha256-BU79pVwQ6tjlyhMbUilj4u+UHTcg+sZ69cjqwg+MgC0=',
 IDR:'sha256-pMAqbswiGl+pHLDE0OGAbuPIVXAIgv4umfrLiDmUuII=',
 IDXG:'sha256-546P5i6cuPE2iQbgQyPDniY9ciS3oYG53pzwXk/tIC8=',
 IDXX:'sha256-jQkiR/11JVvtTs8PRrGJCbp7J/YeOZwNiL1G0IdcZ2s=',
 IE:'sha256-E73kWU6NOcyZ3dTHrQcRQUyHP42s51buwdi/yBaXTEQ=',
 IEHC:'sha256-lr5Y4iSmuUokc8JCQUdQaqek+LNwFQDwSqhNnvjNABw=',
 IEP:'sha256-Aw/YJxBzFRPJ/FWHierFKCdSOIp0knihpe3AWBTEX2A=',
 IESC:'sha256-KbibDWF740uRFi1CcEAERT2AqBjy6hGR7Sq8yiEDZM8=',
 IEX:'sha256-8K2yGu0vCZr3xXKsiuozkkEQceGgKBwBIbRritPiUBE=',
 IFF:'sha256-AORONl3K8+EMGR/6B6uOMnc6e/nuj8G+yyNopA06rWY=',
 IGC:'sha256-yE1RZqbsRfuMYLn3YrZn4Ox5ymcwmHTgZXzU+CUtZ4s=',
 IHETW:'sha256-01ywOZgq/H11zoTJAzxG94NstMijuQnAkRb3RYev25k=',
 IHRT:'sha256-sHuMRLq3MZUSg1VOBwcKU3jkoWVypRihgA4ldURnslI=',
 IHRTB:'sha256-e0wXIa6bDxpm/T4/p4UtfWRqQtIlzznq+cIof0Tefi0=',
 IHT:'sha256-EPaDV4Fubgy9S9iusLqfke5AA9wvJOqejCXsUuaFqfg=',
 III:'sha256-+Io30+Ezlg7nf09lLjsDX+M4mR9bKfNrrKyI/DhoxTA=',
 IIIN:'sha256-Q6xdwDvhW3UZpw7AW/CbA2ZksI5bO8xAD/zbSqy8SQ8=',
 IIIV:'sha256-Pe268i1fVK9Ud+n172iv6eAdPtbUpJfWpBb6o4EACUM=',
 IIPR:'sha256-6z2r0BJiZBRDJ9QU4qiBjuEhOwrE7eEVmWbXORDoAAM=',
 ILAL:'sha256-xQ7rP6k7v2Q2oj6aj1O5J8n9zxNvpXYb8t1z8W8aXc8=',
 ILMN:'sha256-fp+pFifjgNaJ585G3CI+wccvR0cdhk9rDi+LB1NMIpA=',
 ILXP:'sha256-X5uqUauEH2w0ZLfmy3Jp+I1Z8D9H93A+yZXZ2YGQqZ0=',
 IMAX:'sha256-mGLvaRvhceK+FM5SZ8BS5fYaC4KYmQLRs7CfLTkVuvA=',
 IMCR:'sha256-nR8XuKxpd5xeIFOVBp1zX6mo5b4zZM00Ur61NVs1JYU=',
 IMDX:'sha256-dLJFHbQQ/cw+EPyZd4wGxyaDNb8IMx7kmCIYCQAbd8s=',
 IMKTA:'sha256-5eUB3ZGv2jV8zrL2VXytwxwxkZ5VNimRJFgX8Jnfum4=',
 IMMR:'sha256-QQcA1ZI6J7CcLe+SjEhXv2Ar38efr6FQi86r8QrlCHI=',
 IMNM:'sha256-UNgI/4yXtPrxIOi7zU6K4rAAGm6LdOY3cTToPIEQIt4=',
 INBK:'sha256-RhuaY5rBiCd2pCvNTagxX8j9mD4pZwGwOI1Iuc2ZXAc=',
 INBKZ:'sha256-iu7fgQCLD9BVzrufPH/FY7cMVby/rlAiS0poX9TzhDc=',
 INBS:'sha256-s82V2CCKrQbGthzaA7WsqdLLYd3BbNMYdfwnKxw+o1M=',
 INCY:'sha256-j6VFaf24Sur7fsbmRm2594QB5Qvo2cNxV6AkQkybRcw=',
 INDB:'sha256-y7We+nQMhkHxrjO0/6t7Sf3BXtzBBOoDpw48oPujiY0=',
 INDI:'sha256-b47N7q7DnMyGOKATO1ZoS3AMYz6e82dAXM8w2w/nkcI=',
 INFU:'sha256-MZY0Q9mYf4YlHUdbORiYgQcICwWi9VZgJVwYbPxwLgE=',
 INGM:'sha256-20jRyMQI8ag8/GfUAbeWRjESZn0zWwuU2AbOdSbBjEc=',
 INGN:'sha256-dYSZlK7CnTg9dayknpnWhWrWG4hQ2MPWHhaCrK8DUeQ=',
 INGR:'sha256-imFLqvlqqopiePJEXUzrccyQEJyqJttyI2XuAyQUKVQ=',
 INHD:'sha256-8lm/Aec5QVAUUJHcmNSz1lySkKVpNwIbbs34SXXoA+s=',
 INIO:'sha256-4JbrkMBKSUxHhTdTSCdV6NUHh8uC/y+B8W4BTz/Blrc=',
 INIS:'sha256-rgY3V896n/i+SIm66Xax9SAZ9ICWFE+719BtiZCuB2g=',
 INLF:'sha256-+UCTHWMD/K9QAooa+0ysh5wLPXVYnuxs214ZBATl08o=',
 INLX:'sha256-RxhfSQd6IBbMetSjQyAtd/3wMl62IVPYyrex/FiZ2n0=',
 INMD:'sha256-ssBnz/6JeTSd1bGZSUDrhByXszfR0xu8Z/vnhH8vsaA=',
 INN:'sha256-QggawbQewFFcZIHVC6wKdsfy4tKy6QLdZ34BSvMXijE=',
 INNI:'sha256-zYxupiZDGTHhjrpWzspi9XV6Jgi0RolKGayJYb+ZXBA=',
 INNV:'sha256-7l/o4aUMXBuCz5DvVzDW16UFssU/p5PDYyxxbiWvPUI=',
 INO:'sha256-/u3NmMRTYgfiZWBhxZgNk5bu6A+Yq/fXURZpHpGZr4w=',
 INOD:'sha256-dcRuAQX9kRB7H6DsRFTKb9drydy1+f1p7Ol8/SnEeqw=',
 INPAP:'sha256-/ZzV9imPPK1FwLryrrg8ojDNRJSKRelI8/t59rKnG+g=',
 INR:'sha256-qw/RCtylyuY+/OvtqUswUWMLWhzu4Gv7EqxEjT7Bv7k=',
 INRE:'sha256-TesL4giM5c4SvDW71yTWAmlMqoCLQ8CT3GmZCxFXTiM=',
 INSE:'sha256-+Vw7xHVOty0yA+EuWMnzCAejzRET82IeNbkwKTQtQXs=',
 INSG:'sha256-VsNmYj8v8OqiflZGbJEj1tKb8KzfOiuGMZ5KoByDmKw=',
 INSM:'sha256-UCcTMPILMPrTKS07y9+3baZR7L5mPsvTnLD6XokmIr4=',
 INSP:'sha256-5+Pf9aLftSCfIT6+eiHBTBmDSexblivCE2s3p+Kob68=',
 INSW:'sha256-ex9t6pDmQSYgCT1jizDy3sq3XpQ9WrXyZnZWHBmVBO8=',
 INTA:'sha256-E3XLA4lZVss7h5zxB4SCtIATnERPR/RrvZjq8SiJA6w=',
 INTC:'sha256-88VD1L1jUizhznjVRvG9HiJnmGAx0mxQdXzQ2IMjmEs=',
 INTG:'sha256-6Bwbyl/lgaNiJxHp6N0MBLsjPDbC/ZiEWm7qzT4Y9Zo=',
 INTU:'sha256-CaqrA8R6tv9gf+oreavwoDkrivyYFTBRI2UGqJ5wGRs=',
 INUV:'sha256-2BCU4eBJXXCXcXssGXlWBScmFbse6uS4xFm8PPTqGsE=',
 INVA:'sha256-MHdt/PB3jd3JVrWVrkynmByyR35HLthIwIBkSb/o/ck=',
 INVE:'sha256-Q0MKOHHcgW6uwMBiqno0imDDIjTGcws6Uf4wNObzID4=',
 INVH:'sha256-sCQPVV9VDGE4JbvT1i+6zODc6CKom/W4Dk/6RN1YDgQ=',
 INVLQ:'sha256-Y2ba7ySDDrOKK+4VfFpHGDZVcABMixK88y8+pnxf+c8=',
 INVU:'sha256-tLgGVYVheMx/CebptI8Ue4JoliHHih5WN8wuvvyYrlI=',
 INVUP:'sha256-LCYQ4LTh4G3O4MuTpVFuyzSGO2MHE13ALzSDDZp54Pc=',
 INVVQ:'sha256-hOuFuDZ+wR0dUkQBt9FVz45iSbFDKKOzznyd0KPGWLk=',
 INVX:'sha256-xonbwbqxAvZ4vuP5qPLQd71BGXRFc/UeyGxmJ/hkHZM=',
 INVZ:'sha256-zRONVMuxbzGv7Sire3aNd+o8QryqKOADIayASHaBymo=',
 IONQ:'sha256-rVoh9aq4nsq+naYsPfeiD+uEUp5GdPHVBBRZVWywiks=',
 IONS:'sha256-IpIZyvgcv1euXRdI/keBwHYj3pH6RzCXhYaP0wtX3/o=',
 IOSP:'sha256-2pXuQz/5Deh536EBVY6SC6zlL6nln99RpmR9fBZSr38=',
 IOT:'sha256-dWJvB6HwNEeoY7S0kBFvXWcd0wdmTQT/JUDQsG+vq54=',
 IOTR:'sha256-mhR3LjYP7fABt0t0XB/VfqYmdNKCinBpC0nEUSyr0vk=',
 IOVA:'sha256-URLBRDmlnby7jT/G6RWXBDMMjn0Nvi2M1gE2C1fojq4=',
 IP:'sha256-69HhYnMEfZbXil9ia3Muar0XDVpSHLakUOrbxDoxGS0=',
 IPDN:'sha256-daUqEylwCuIUVJ61NJltwJ+UPZIFYkVL7fcAzbR4TwI=',
 IPGP:'sha256-zL6E66cCLwOmyqaPAS1946wVrpw5sH0FR1M41hc2IVI=',
 IPM:'sha256-nSYvEfQP2eBAcYPiXpy2iRjgiv8DqrdmbH1zTXHR9Zg=',
 IPST:'sha256-J09x5xUk6V3G+Rg7H/DOlP7SEeU5e0G/3l4dWiXoLd8=',
 IPW:'sha256-X4MuGqNkz7xJZCsEPLJwLbWxnxn1e5WCtPGQmZikvww=',
 IQST:'sha256-u+tYuBMXPeTDKi+lmmTc3D4hNzxij5Eoajubqj9kje0=',
 IQV:'sha256-abw94MvUuQSz6VS6bFHwrlwghrFeoCNLzKtycmYWM9g=',
 IR:'sha256-REJBx8nqW0+M7uo4rCIWpzRq59QcDp5kzMouaBWPT7w=',
 IRD:'sha256-NOo3R2PDzuL2IZ9Z/QTQFLJ9MD8FSz9oOPGFneKzOHk=',
 IRDM:'sha256-7RYiJ6HvNyZK5c6HisNI1KlkiOMwYfhapsHBA9aFPK0=',
 IRIX:'sha256-Hth97E5DMbBfeUyeDs241YlHDCWoiUH2tr/JRqgivKI=',
 IRM:'sha256-7qO5/YOWxfdiOp7QPEn4TQ2EcBJ6mSsAJoy+/NwHjX0=',
 IRMD:'sha256-4FSabNrEyULoeluXz131+6R60dmtnSj3pUqPTVmeUFQ=',
 IRT:'sha256-w6/ocMsZl3O00fYR+9ZgJHLiqZ3A0pNV3jH6/c649CQ=',
 IRTC:'sha256-PH9sSnxkO/iWOGWZMIbI/nkZNzN0B2GmWsHbRYIMWUE=',
 IRWD:'sha256-bwZzHPIMnyXYq/RPNVJcbFU9b85EGnFjkg5oVZ9E98k=',
 ISBA:'sha256-XWnQm636wykxQb88G8bqOCcZOvGZqm7vgJotAlQvJvI=',
 ISCO:'sha256-YnqY5GdKgG7nB7UA+1UD8drm4dDU8180UnKkwwNIE+4=',
 ISPC:'sha256-J5xy30HgcZuJG4Iiezp11s6VU4FaCptdzptceszD34s=',
 ISPR:'sha256-4ScjiOicLCljILB43pyBHa8WXz/XlJvJfgO5KXNlEE8=',
 ISRG:'sha256-r591+g26dYZFn5RFm+yf9jemKpqqnabEo+78/rINGFw=',
 ISTR:'sha256-Rd4rcB15ntMQV66JlJ5UfqZCNuZC2AxxZXTdi9I5i/0=',
 IT:'sha256-OY8Kfa6nAl/QsCIMNqgE6eU51VWqmosHqzX+Zpc1NuA=',
 ITHUF:'sha256-F+1IjE8XgxM905HkdTbuyG6DNGukFRyZnd4OkSyvvMM=',
 ITIC:'sha256-oaW0jSnNUAFyLr50BpBCRFyMfWX2ZfrImIbbRobK7eI=',
 ITOX:'sha256-ctIS/1LlR2dk0rw0xd7DqJ0IngSvb1rKYEsvdWota68=',
 ITP:'sha256-Js/IQpx2g3o+ndNbBGRU6NG43oXMuHKlgI5Ae/v+RoY=',
 ITRI:'sha256-aAj3zcQ2dWdQ8LKiH+V9IKXZmPV6y4Z+9LKMBcGx9rQ=',
 ITRN:'sha256-EM1auMLjx/Fhf/G/PkAIfolc/DlPdZ6IbhilgeGY4EE=',
 ITT:'sha256-WxsQLrj5hg3zYeDrRgVD+mllrch1kxn7difxWOlhdpk=',
 ITW:'sha256-wX7IJWyS8jAoYH/DvMPsskvfytCBNuOsLYBvTj6Mxzc=',
 IVDA:'sha256-ZuwvkVel7JYfohnSeoThxzWSlIpkWVN4dcFSkHK1uiI=',
 IVDAW:'sha256-H3AN9bbTbIeELATl15MTSp0OY5J+fHpNSPQvpg542bg=',
 IVDN:'sha256-8+/jNkx//pY526whO2Osv8Wz9TbsJvoVU8Fd2TMsaJg=',
 IVF:'sha256-8g8gCSPjSdlmsIPGteBoHXG7Bs+YH41892uWViPz5r0=',
 IVFH:'sha256-gdVozCI+Ib5Q+WZ/g2HZS/CqEGLd04LHTo/ExIWnzi0=',
 IVHI:'sha256-+19P9z7KSGyPiK1mtYJ22TAa+WXvHQR2cmgY+t/c6os=',
 IVHID:'sha256-ekaU0rT+7LqUJY/H/y4GcCIVkzhH5ChexEYskd11QgA=',
 IVT:'sha256-98Kr2r+Z5S2C20sxm52XWZkygqby4OwgFMlJKDoGe2A=',
 IVVD:'sha256-mD6Ula1xZ4V9E3NsqNa8Col7+vVjJSrCIG9+6kIqJQM=',
 IZEA:'sha256-+66TxmJf/AOnWT7WR6KzBOBYtc9fhYbYBrPMHTxdGAM=',
 JACK:'sha256-2oV9MoGC58T2yZc18O8CnJbgbgjofHDy8MYaxDkinaA=',
 JAGX:'sha256-fuNofTXBIm88Kw5ZXxx0l4ifXd1OnNWMyF3yzrPl+J0=',
 JAKK:'sha256-IWdVME9xQUuwZHyKXgiuOo1vNNhJbLmMYE5WQN5U8ZE=',
 JAN:'sha256-bwj+NaxtOs4H8LdvuarquRqGrDiP736JSLlSCNV2PKI=',
 JANL:'sha256-/jVu+Dj9+gQEL7Gi8u+4xdzs9wI5++hq/5M6hhlIOng=',
 JAZZ:'sha256-SPNaWC8J1WwZ9r7c0yGuFahytGI4fIC5Hhu/RvPGGk8=',
 JBGS:'sha256-POBsZquL1nlV1EzXsNcho0y0ZQL82k72SZgPSNGUB+I=',
 JBI:'sha256-2mS0zEeWnmpP96WOG4QWKcThKlddm6G4HCmRw1Hq5r8=',
 JBL:'sha256-E7b5IG/Bx69Umh784f7qsRmv0IFBC9z+QMmmCTZayDI=',
 JBLU:'sha256-jREi8HD7hTp8uDxU1uXDMJyKt0ues47x6C8ZroIrgFE=',
 JBSS:'sha256-F/ikem05pVeD171AZtQJifi1VwfCTk7OPqqaHkcelMM=',
 JBTM:'sha256-vviKf6zo6EMGnseAOpn5VyQMUctbvtxYe9nIE7PfDgQ=',
 JCI:'sha256-g8o+GJVh+UgL9aO1HNOh5ttFRH7NBYvEojcsg0ppkzI=',
 JCTC:'sha256-3xm0pn+xLLVC1zfYY++dk8Koig+Qf5pvT4toTNpZ4g8=',
 JEF:'sha256-1Grdj5zXWaaPvhyHLbcjtz6KWJonC0RM0DO/0+NeyU4=',
 JELD:'sha256-k3tKVXS1J0Mz9xOe2HTYErg7eWd/mYkquId9zBZat+g=',
 JETBF:'sha256-vcnXr5Ta62rMcw2Avz+5aNKi0to/1fz+K2Z5L6q44nY=',
 JETMF:'sha256-tnEzZ5IRhwX19Tw4wvWSa63fv6OmsqOMQRM1AMJCtfE=',
 JFIL:'sha256-pdvsjOHkbJ9GrW8qnd5UZiU2VMpv+jqyswETpp0MCCg=',
 JHIUF:'sha256-0yKUgqA0KMuMI5HTvX5imHSiZYag69QbqxJT0T4dQdo=',
 JHX:'sha256-NV+NpaTFuT0FFevBQlzYADC/ObgqGa/rZVzp7qm9VnE=',
 JILL:'sha256-6URG/Vy01tP3T4X/3qAtXUNLKZFciRrICBP+gpeNmao=',
 JKHY:'sha256-iRR45lW3vMh7VFquj/yfJHgDp84lCS0mmZ8P/WkhqRw=',
 JL:'sha256-qjYRrFKx5+dpk/I3/fVGCeF8+ATSDoHE16O7P1LGcPI=',
 JLHL:'sha256-kZvtp4r33UMOeIIn8OE2ncSUk01t2xf7UJJiVllneNY=',
 JLL:'sha256-1Ub/asmX30pYJq3OgoJUPPzEGzPJLSDS2PFeEmtA8nI=',
 JMSB:'sha256-VpnM7X1zmA/1amXNWcQP3r2P5HJyK6pceAELLCRD/RQ=',
 JNJ:'sha256-QvJXDOkTV+bOtcfGkrKxhXm6TXv1SP997kmGeBwFrWk=',
 JOB:'sha256-945yKZbvz12Qpz9sCa09SlNpW19+SFdA/08wKH6t6fY=',
 JOBY:'sha256-PQ8/QoAwGVaAyivAexz3HuBNB/GbwFkl/KfuZpmjbsw=',
 JOE:'sha256-QVjSTvQhIfp6RTx+YGfSlJBkk2gPiqu+dBKTZKkht0U=',
 JPM:'sha256-ObnG9oUIiFYl2g2VDantrtNb2AvqhXJU9ItkoWRYYuk=',
 JRSH:'sha256-QJGoS1Y7z8nI8GdZck55gleXxk1M7VCPNaU4X0UzKig=',
 JRVR:'sha256-ivU7pNoYzImgWl/5Y8bcFLZ+e71nGKqIQ1IRV9zMjIg=',
 JSDA:'sha256-CROtBimk9d477/YL3NK1n4BjOPTmFhxov+xXXsgLawI=',
 JSM:'sha256-BMrMvZuY94UM0eMlKxaBI22+24qM1WynPIpmthhTdbc=',
 JTAI:'sha256-XnAxOy1fgH14vt1UdJTslBTxZ+h6n6Cou7FvLQLEunY=',
 JUSH:'sha256-5u4Hvzh6Bd//B48bGZCZhdMtoKUokM6cSDnNsuiidBA=',
 JUVF:'sha256-D9bici0TP51TVH4Sfr6kH13X58FUftPHQQeEA6o2xOs=',
 JVA:'sha256-PBLWPUeZ+XRo/pXAAYsGU6PYrrLKYXAJN2CiPjh2Lpc=',
 JWEL:'sha256-o0snTBqJqWvNrrbGcSgvHrg+wo+eL6Z6g1q00ZBao2M=',
 JXN:'sha256-y//1ukWHCpK3A2ZOzuK35Oyf6KsJp2aQCltVvpWcdsM=',
 JYD:'sha256-nYX8EhIC6VPjBTMYSBONJ0f7B7Y4fqU/cK+Be4HxWRc=',
 JZ:'sha256-oZVzmh8NRJex1gy+IkJe8qvAIaHUrY0TPoEeckQH6v0=',
 JZXN:'sha256-10+gooOS7glmPTZUPySCf+MTkO+FbKo2F5+1o4UtRSU=',
 KAI:'sha256-FuT6gRO+CKBIfJceUh7J5HJ/XcpUHUhc8lbb9N4vz8k=',
 KALU:'sha256-B8fWlC8dnvJND8lDBeX/Ey10hJrICtH8EOu/IIz7FeA=',
 KANP:'sha256-QLPZFmP9vOhhtuKdMJxOKIad3h+ZHHE9IaD+FrjaeOw=',
 KARX:'sha256-Urabet7QSCiqRkPWjJ69wXCA6IH7cIRdiCt2MrDjVeI=',
 KAVL:'sha256-ThOog7wx05IQRMEK1TETAxKTtkqB5jrX4fLJlllLiCQ=',
 KBH:'sha256-Q7v5WbHWvsRexG9LA2N5QBi+eDMYsgDAmnIczR5zQeQ=',
 KBR:'sha256-0jGRckh5Uytpc4tSCxdZUd7GWWq2l93IRr22BoTPqIo=',
 KBSR:'sha256-tvxxLTcD4rTkDEXAw6So8CJg+qc9XiWoL2FXEFj0OwA=',
 KBSX:'sha256-2TQuFyJ+KVF2OYLLU5J5DNGl8oQvh/7T+gVmdBYO4PY=',
 KC:'sha256-4r7IpU6TaHo2ZWCJn7DbvvlLEE7aRV/d3FyeIhhIr6s=',
 KCLHF:'sha256-ueBbvBwVfIxSzw/K5BtjzPUK0valEVCdbWzBnegWVB8=',
 KCRD:'sha256-JMKp2aowUZhl3pO2mNwt44AjT7s8z/EWmzLFXRizzeQ=',
 KD:'sha256-vs/6/zwOvH3BYZA0OSWk4LB0xxCpSxQ9D3P8F9qYI/E=',
 KDK:'sha256-vqa3/chcpMboPhA90fjuNbvlqlSGphyfFHIQA2XntJM=',
 KDKRW:'sha256-CHujBRQxG6ovNV8hPXH/l1jp/k1DkAnxMirfAp348hs=',
 KDP:'sha256-8I3PwAO1n9EKEoomd3qtL40SR/L8CWCjt+P/rz4Zn0I=',
 KE:'sha256-40HLBdln3Wi/XFXHnDKgD8vuSAem4ymojoZEYKJ2Xd0=',
 KELYA:'sha256-uj1sKnYmnH187OY5cPGH33RmeyrjD3Fq70MMf+5BXHA=',
 KELYB:'sha256-DevFAHMuUh8bF5uVELyIBpMzYT5L7CfOaMIqO+Kv4FM=',
 KEQU:'sha256-2+nny5FVbklveFWWXPJbuoN9vR/+JN0bpwrzqWu683w=',
 KEX:'sha256-iLunMdj5HKj8lzO+v7QLWOc51J9bSZUDr835u4r7qRk=',
 KEY:'sha256-Q5sIwgNks6x2hK2YGqZ0+L2NGS27coW90OERdAjk83E=',
 KEYS:'sha256-uAzCUsHJ5gvunOfvI3jTGHXAMa2ICmqB1QrKfV0ekys=',
 KFFB:'sha256-2ywHa8T9y83vpCgvnevzBEu1WYPdHHNW9o+WWwdq6AU=',
 KFRC:'sha256-SNQxv14OfU2QAbzNPjpRbBBu5TWdIvjlX0OYuyXPqas=',
 KFY:'sha256-Z6B2dVkYfaPMaO3JmjLT7C85TaWI2MqeiOxaGBnLevo=',
 KG:'sha256-PCKMj0M+NRezIaP2GnUrjtmyDiURrhrUUoDmqpoRTvQ=',
 KGS:'sha256-kIMMLHhyxy9S3ecz11FO4kDvGlVPOoJvQiDHjp8KLuY=',
 KHOBF:'sha256-+Cf/yr0d43v6+cIxZVeAF+qE4vMyWINIX4/q9f7hDw8=',
 KIDS:'sha256-k0GcN8jBOMF6kXIAflL5nHSGe0cHNLkbJlBEigF10s8=',
 KIDZ:'sha256-GVvrcptpvck1eJ5B2pObVOdri3A+puO07lfnZ28INk0=',
 KIDZW:'sha256-Tdt3pCRr6yjDYNMld4beZz7ABh0GHivhb0qndyDhvqM=',
 KINS:'sha256-uRn9tvZ9dj9LYPz9Yq5TfFxX6bNL4rFSZZGnHJkSNlk=',
 KITL:'sha256-PIDo/9qOsqQmOV0/N34xWnBBTTtTyNp/Q4yv8YCHi68=',
 KITT:'sha256-q54P3tYkePrQzFT8M5ESvlPHP5uYvWzVs1nIm7GKn50=',
 KITTW:'sha256-XIVZ797PaoN1D+MslBfthmRbT1rmWsDwqLe5+8MUDI8=',
 KLAC:'sha256-/WG80rDjMc6HEDyKMSDRLyZwHnCeUIMT4olyvU1Imf8=',
 KLC:'sha256-z0JhEELId0P3AgnadOOIBXLer+0994qIGr3N0i3/GIA=',
 KLIC:'sha256-t9fsOJxNNIbIhsDKjC3sRbP1XiGdoZv1ICGlTnBmg/U=',
 KLNG:'sha256-6tdSeAIEMiaiAisgt3ivDF8V8ADp4+/58N+r8aCvk+w=',
 KLTR:'sha256-J4zVujzwsd6OxBBwMCDc7usZ9Z21RsATwVGzILwKr20=',
 KLXE:'sha256-F02kdY7DSksvcjlBRKyUOHzVwG1omvTtTzB20KWDM2Q=',
 KMB:'sha256-FEAka3DfKlYCP+w1ax0FFTDihw3M+SQHVzPvLO/PCQM=',
 KMI:'sha256-InqcWK38V/TffDwynewZ7884OnXGCOUoKkpZWRlsj+A=',
 KMPB:'sha256-iIcbkmEubRyELmVLiDda76XQgPDabFAVa9MwBLsGhTA=',
 KMPR:'sha256-dunAl7sRaP0U6+iy5TiDGLoCkves0YbHqcHTaZB2uhw=',
 KMRK:'sha256-ybEDK1KBfNCiO5Syfxc3AU8IkZ78ibp+K2Mx2O/SsbY=',
 KMT:'sha256-pALMEB2B107aUxE/ppEN/YnRF4jPH0Q9vkvIjXzZXto=',
 KMTS:'sha256-uXCpL16Ty612Xbu09WTaRvorXKhGKpJMoFLpttUk5Mc=',
 KMX:'sha256-RLTMh7HlM6kTPGKCbfT/ACb4UfUoobfZZIlrv2NdtYI=',
 KN:'sha256-MYHo1g1+81QdBQB89y+NNmmFV7h02kEc4gvogSBNQeo=',
 KNDI:'sha256-bFgMWhBGFSOWoCmfm0MLnexqZ0YJ7isN5p1fLJVd3x4=',
 KNF:'sha256-QZ/5/E40xDbKga8457WtUvzxfuPuKkFKJtHEx48Uerg=',
 KNIH:'sha256-O1OOhBfGF8uz+AvwT4CA3U5WtdH4TRzH/UXz9+f8H6s=',
 KNOP:'sha256-GWqSwjAEkeFg0BjuOeVOTOm3t2RrbQ7eLwxAMNnv5KU=',
 KNSA:'sha256-EmtxwOzx3xeFcVmMVodG4MCboBM/uZ6W3myX8hqPS9k=',
 KNSL:'sha256-rOeNFB5dkhLL++qJfy1P2xKgK4fem0AYTCxTKTeIolY=',
 KNTK:'sha256-w75mdJI+2HuNEimYpJwZScFAVH/bH02QPWhLTHqQO+M=',
 KNX:'sha256-Hn649NNR7AD61aoNITcu1ILcLJflTR+sQ+GoyXb3YFg=',
 KO:'sha256-dzgdzt9fMcSIY9sJg1KIvoALADvYH/akxRWCVfs3Rt8=',
 KOAN:'sha256-oA6VCHtCL8l+dl0hpP+K6/x/TgI5aVZ/cPFdGWw2MU4=',
 KODK:'sha256-F0IVV4FaEpXNGMzYVBL4Mdp3fswnOLO0hhtOQ9jUdlw=',
 KOP:'sha256-0vFMz7Upo3348B4A7SiAeygOramJOdhUeFItj7N2dTY=',
 KOPN:'sha256-0HpvPwJZwT+l/LjVtD0rI1sDem6Jen/m+A2t8OUmJ+Q=',
 KOS:'sha256-TSmLmAxhmkP+CqW2QgZEuU537TO0oNMIIkyx6QYxN7A=',
 KPEA:'sha256-ehj38bDi2QUkwv0eWfwQ0U/u8b7BYBDml6ahqkfUOKs=',
 KPLT:'sha256-FD2LJlHmpHHmPx90PJ/mh2m6H76Lp5loS/Qn4Dw/lFE=',
 KPTIQ:'sha256-yb28Kzsxj/IvObcZsLBXqmuES9GsIEOTzGJjXGnv5F4=',
 KR:'sha256-uWXqm4puDp5I2feZL5oPE85/+aEmtcIYZR9hJK9xxQ8=',
 KRFG:'sha256-gVasg4O+AvEhKy2MJsO7ZGeg2M/ceZakiKpgeO6jnBI=',
 KRG:'sha256-x3s/+ZWIMZ6aEXLE+8OM7L/r9lPStDqebNBh5M2XQ0I=',
 KRMD:'sha256-by7XxA0DQzSZdc1efOlEBmGvRcP0NnKwRkKKI3xC+L0=',
 KRMN:'sha256-a4VIy7DNyjMbz5bN3Ur0yzSmHflJ59bg5hU8RtDyNHw=',
 KRNT:'sha256-PjvCopDuHX6IzBz2aVoIwUjnwnMqXoazU8pEMjG02qA=',
 KRNY:'sha256-ClP1Ls5nW4iFoz83D/6Kuq84SIVBLu0hv5MH30ru6rE=',
 KRO:'sha256-zMy+wqz/DFq9zK72V8bGPEpkkKZF/aONzu3Q8Tswndo=',
 KROS:'sha256-P83aZNbuxbA4bexae24cSBYq8Zn6pv/2+yLHAnRVAsg=',
 KRP:'sha256-QdracjwkzIlgWZ5s2y2VwO4UemMqB7A6Wh+F2B3Pi+k=',
 KRRO:'sha256-PxKT4nI5nebkXv9W/WscAK97laeFlwsvs9jKXeYSsDI=',
 KRT:'sha256-sIbLl3PdiRXyE11QeSEgVQt+8jjt05Cl+c5n+Vekdkk=',
 KRUS:'sha256-3Ct1+00sejqQPvoJ/9kDMudqLk/0Weg2g7kL6smH+9Q=',
 KRYS:'sha256-i2vsdANF4/vL9fvKF+ErD4LLn+up9dnrXMXbsMoPlm0=',
 KSCP:'sha256-JAVx78t+HUETK+j4h3xFouXtm7U6JI6dKqYUJ0kf1nQ=',
 KSS:'sha256-HCAy9AXrdEddCSETE9dioBYCyvd40ZLk2m4EYfgStQk=',
 KTB:'sha256-7A8nP024zwyu9yqwg07mrDHFHznX70tOgp2NCt8c1AM=',
 KTCC:'sha256-UwCqt3wqtZYCqbijio+28WOdS6/Qc1h+VS9AvQfx4Pw=',
 KTEL:'sha256-OOn7TOTF/QyI1r9XrGZGfOEmH5M4tN0f9qJPgsKnNPo=',
 KTOS:'sha256-J1rn2gbmjGp3aWU85UVr5NlLe0x6OeL49cHr/sC3Jnc=',
 KULR:'sha256-3/kq0Da76yoSTKZ1t5WPIux0uhAuyTx97jfk+XhOOPc=',
 KUST:'sha256-Ny33mAvEV6QImmCwEuGNqgFUInttgd4KojTyjSGN4Ow=',
 KVHI:'sha256-rTDcuIWBwEMST4uNrYe0yFR9q2dcIyY0oZ6eUqy7W7s=',
 KVYO:'sha256-QQ1yuW/uHQm2vn3zfPBypKthVhIaZbMD9klyLvyERPM=',
 KWIK:'sha256-yIuDQumwwAknedhABBCSTawhd1lMSNaKGwYXGaK887Q=',
 KWR:'sha256-A8wDYrn+/43bDBKLfeqK/2OMjh5jN26fnwly1ar+W5Q=',
 KWY:'sha256-hA+kSBQ2wRa/tlloGe7eHuNKHSjMatlg623lgZCFxlQ=',
 KYMR:'sha256-hFDE21b511q5seXUxDupp6z2MWp8w7JrgLJCIqSNhn0=',
 KYNB:'sha256-C1j78Fr08kfoOlslfn3IlyYMycmqbPyknhZwwqOHWqg=',
 L:'sha256-7btYFL7+3Ord32eOx53DVxiwuUmlV728Fy55OJQnS2o=',
 LAAI:'sha256-EFKmzMhFQbZTSoNZB+9CicFxRFtrCuVf3vW+hoJIk1U=',
 LAD:'sha256-eAMW+ukrL7xhKRitRunmz04kDyV8y4Ns+VTtussl58o=',
 LAES:'sha256-5cjS4gYn/2oj9IQ0kKMWeqSN8qArlA2GEQYWdKHDo2c=',
 LAKE:'sha256-wlTTzvLW0FmbeyKU+9j8hzYwJ0JdqHHMgvdhMIuGlxI=',
 LAND:'sha256-34whSox6g23tYXI139RnDP44ATiH+m/Ig/+aW2ke2wE=',
 LANDO:'sha256-8UlqBIT8GHjaFnPblpoAekK2/wjr02lrc6WXiG4Cmxs=',
 LANDP:'sha256-B5Vdme/LTwwlC/zIH9xXwsIUzWOYvjSwlk7IchfA/ks=',
 LARK:'sha256-bLMTvwXc1cYZS57A6UHw31BLFk52+eehBgYpEcSjXfM=',
 LASE:'sha256-WqLjAH8dMYSplSEzoBOPwGOcvaKeU4/YELIyOfJPb38=',
 LASR:'sha256-Hx/jNpSB64RycVSQNuGrDo15D4RLmeCLB3pgGWCu2jE=',
 LAUR:'sha256-+cQyRM8b2w/jUg02ZL/cMoVLnHLAp4fXM4rcJewdKd8=',
 LAW:'sha256-KOFce39pmHWS0MFb8q6sY6Aqow9DzkxUL2Ff5UcPNzA=',
 LAWIL:'sha256-12FqKyfFos5F4YYFdyVcKuJmT2OP4wg0RD8b+YF98FU=',
 LAZ:'sha256-JAvJoRtczX0yhufmvBTXT6dGo9PmBFeI64K7J2BRwKU=',
 LB:'sha256-pbsf1cObr8RHhVLhmWnWGjqDtU/h/QqW+a3O+PfEv9o=',
 LBGJ:'sha256-pJ9QqXpolIB1RtcWnMrG/mL1KD8fePEXUu/35ztB4Fs=',
 LBRA:'sha256-9ulyOKfBl5/5dY9TR93ePFvIL3krZswjJzgMi0yQXJg=',
 LBRT:'sha256-uf+ztlWij21Q6FaKNXKk6ogiFKvAtd/UjpB0ltpXMcI=',
 LCID:'sha256-mAWkefIM2QC+9ndWw2TjkxS8aaOe4z3cCK0YAXwhwH8=',
 LCII:'sha256-/1KtYMXYfDW4lO0GHPMqf0/rdJz8sNfoEcHwGBJAQpM=',
 LCNB:'sha256-dIsFzRaMTXTVQmfGiySYeQgrRvEvBpc9GhIfhvD2DyU=',
 LCTC:'sha256-rrtOzvHui4gS4Jvp+ast8TsfFbHYTeAkg/QqQSB/9zU=',
 LCTX:'sha256-B1xm3LE9C+syaIrbimV253lanlU+j2OYn/3apTIl/VM=',
 LCUT:'sha256-98853hbBlhebj5RRPone0cJvpqg5IPDN9biz5XUobCA=',
 LDDD:'sha256-2TW9fozxapB/ouCtphU71jwIhgcHjZbab+UVdXxSAhI=',
 LDI:'sha256-AS8UVR3WlipwIh8KwlKtVbzxxQDs9r4cvIwkNB9hb4Y=',
 LDOS:'sha256-WzYybz9j5esEC8HQa/BVwQqTC6BDRZ8B8dqdr5ojFLs=',
 LDSN:'sha256-iPjs5G4Fxs+m513SHnXJqKO9qQ1wd+vNXpLbjo4SHoc=',
 LE:'sha256-CwaVy16ctGchsjvYRq+1JkExjSGb96qt+lzml1U9pro=',
 LEA:'sha256-iir0GLQ5PvxbhS/bCEEGI3KG6sVogqEa0JNmyx6urgU=',
 LEAT:'sha256-YOJAd2q4yH256qeUFtyHoF7yFPajMPsPP//bKggKKGg=',
 LECO:'sha256-Jh+63aGxe5g4BabDuQV7+t1G2AHWaY86WB8q6TG+35o=',
 LEDS:'sha256-hSizzm+0sDVM1Jf3jKi6UTnsWDfJDwsGYJuJ7HEnJKQ=',
 LEEEF:'sha256-xIkCNDg5XOCci+Rt9253huBftGQkhq4DrVPBjAw9hpg=',
 LEEN:'sha256-25xJDs3lIkvv8uxN8KcUrybf23GUoxlXNeUV8jPT6J4=',
 LEGH:'sha256-KKN0KWXizw1g1+ZNeJ1lIKsVAQXK8mFsI4pPPhNTvqU=',
 LEN:'sha256-/yVgqTLHQnWJprEI0FpvtJC+VzuIFhEeBxwLpFrrKE4=',
 LESLQ:'sha256-scu8Q4NQcyyLz96b9zHXaIveNaqXVLiaDbChOxVhqNA=',
 LEU:'sha256-e6hz19X12m2W78N78KCfVBw174xAlmpvQHwPExdbsNg=',
 LEVI:'sha256-/od1l0eLCrUYK9VCpnhTHSVG9d1F9yPp/Mw1Lw5vFCs=',
 LEXX:'sha256-BAdD8Gb+ghrCFJywqlx6cPRKRdxJdoVAn3tkiF2Nnj4=',
 LFMD:'sha256-1qTeS/y7LDBNzPG3yfZ/x4Lc0MSrjqBBGgcr3UnRqvI=',
 LFMDP:'sha256-1GtnQju6t5Va+dOg38N3x4HDWsSKLSa86mVJk7vnPFE=',
 LFS:'sha256-zbAMPwItBtBBwvoMSRGA/pg+yxDsEogGQLetiCxGEcU=',
 LFST:'sha256-0PLTJuDIfUcnb+7po/e0hKjEaP9agQBiWnNEL1iT1/E=',
 LFVN:'sha256-FFkebmh5KuAamRJR7vweu4pwTARVur2RuiFGRCwHCn0=',
 LFWD:'sha256-ErEOTodAgZl5pnZ/Xiyvm2PzpkW2SE6Rtjo7PlZu3ds=',
 LGCL:'sha256-W6wwj+FKkCKHWvGlRTvY3xoxcbJDFDzjhx/j994h7BY=',
 LGCY:'sha256-p5yQCMNcoowdaXIhTFfmU6OuIcj15CrBC+6R6O/0+N4=',
 LGIH:'sha256-ZLXJ0NLPTVzwNtZov1gDPlaZ8Ai+dCzje3YsJxlO4YE=',
 LGL:'sha256-KR8Tf8zXJqf2I/jP+Mz2L5c8OrLf53F0N4ZifSLSPok=',
 LGN:'sha256-SPncDz+b9PEXYeCtXlcXNUPJI13ZlPD2EwFc1iIFMRM=',
 LGND:'sha256-jJld1QNeZmoS9p11U6DWat7v/qNbLzDqov02C1bh69o=',
 LGNDZ:'sha256-i4KLMj4c95fJiYb34jh8NNBeuZW3E0TTUmGv+w9YcMc=',
 LGNXZ:'sha256-Kinuc6Wdk4sA3IBvh0SxEyErNiJILjQZ4h5zL+NKMZA=',
 LGNYZ:'sha256-BDVUYtw3whG/7hQAbTTobRNEdsfrnYtK2jK2+L8BYMo=',
 LGNZZ:'sha256-qqqPK9WsCbrwZWN8RPZ1TNZ//ozM4Exw3zs1bDZ6sS0=',
 LGSP:'sha256-eEJeOiuhqBO4r3FD39LQrhrP95KzPCPt92IpdcYVyfs=',
 LGVN:'sha256-L0Ex5CYgemQR7WlXKYkkzs15mUbNaJLVflkDZwnMK9o=',
 LH:'sha256-OrnuoSHiGPvi9ltlF9fs2U3cD+dwCZdzdKiJKf9k77c=',
 LHAI:'sha256-Imqg7agQ5dBoNEzJXvJ4ZZ0cb1iCHtUgtsTxgtd+mgw=',
 LHSW:'sha256-06Vf11zXEcn57MJ257yRDgLSSfzWVr1jsvQGdsfCWVQ=',
 LHX:'sha256-Yf3qlXFL0G2KO5VxVvycjkavpv0UWJHkEbcNPfwhCpA=',
 LICN:'sha256-Q11dtfoD+eVnG47XM6LTWPvC/WoGJ1oX4vrli8NqcME=',
 LIDR:'sha256-Qe8+vfS1pL7+iO7Uf3iyeJ7i0BGKjyiZmBVDxahmcqU=',
 LIF:'sha256-tDpupJzcB02yltzSCxoeez0JWorNXuo4riQERqHDNgA=',
 LIFD:'sha256-13odJJs7Wgpf0oj1uNnZFfHtcM3N5W1oemaLygDnhNk=',
 LIFE:'sha256-YYIQI26QmXBKtCgU2K49J0V7hOBrE+pgKrpB1EN3J0E=',
 LIFX:'sha256-/TxPVzbOfa3BFNQDV5XeGtoe25OdM+l374/lvhHO3go=',
 LII:'sha256-nrPTdWFPzyTDkAbIEjuvzzaDod1WdOqmxBSrrRHGh8c=',
 LIMX:'sha256-3Yc1mc8s+FbIbErdPLuU57J7Re+Tvqac92OfEspEyGU=',
 LIN:'sha256-vcgqMv6fMk8D73ZPwNKQFTDeCC+wDfXebcaFnMxM9x8=',
 LINC:'sha256-DGr1vrjgx5HNmOcPL3YKI21OfG/6gx2PqjAHXhVJR0E=',
 LINE:'sha256-suRfwW4+skgHxeb6M4SHUmd5FjnYDrFIqb11LrrfU0E=',
 LINK:'sha256-We0gF2iLifgYuWDv+W4jouJW75FK+OTHMxD2+ZK4T/Q=',
 LION:'sha256-cwk/f3TuIishhbB6OoXLik7oAPC0PLJ8rk0hkI5XPYk=',
 LIVN:'sha256-brqvv4+xliEQ1TOOK5jbHZSijLT1XYKUVBeETm9d8bU=',
 LKFN:'sha256-eEzLhN45qpiWIRLN3W7TcVklyXArwemH8YtFwBV68qM=',
 LKQ:'sha256-StCaZaJJ7GKwF6oFFMeYOchZcudfua8iCdOpKBn2H/E=',
 LLPS:'sha256-k2i8wEHgCe6noqBLWsNDt5X6QOi9FggV42gl1hjbB50=',
 LLY:'sha256-Qqdn2c1G1MtJN9kLi0WiYJ1/z6sDDax8piZPvIXgq4I=',
 LLYVA:'sha256-x8ed2KJQ+rfB1GQRB9YU5KAbEU5M+zt8Wi/bWrRCwYk=',
 LLYVB:'sha256-61G+EvOYSr6HAFemZGlD9h05BzFFBDAhaQcC2rshT6c=',
 LLYVK:'sha256-eKPL/jRbCzIRqaOBB6+90jjif0U7/7aJqf8wUL6FUq8=',
 LMB:'sha256-zeKsNN0N98Z4ga2YO64pI15paEoCIscbK0mjCCtYMQU=',
 LMND:'sha256-iIAaFWgdAoFeMxcIiTZ8BStCogPgQHpJCgJIRZQUdGA=',
 LMNR:'sha256-el7FlSvK83f8di1N88gByyNJ2hxUvngcfp/DbYFdLd0=',
 LMRI:'sha256-D4YnM4NnkDFEdyU1S5wezsbb1zLnM+Ae8vz470cDYkg=',
 LMT:'sha256-LSYmfyESfJ5mcchKYKJb6WM9VgifU5k5OLY+qlJLDTA=',
 LNC:'sha256-obcOL2oqajFTkuq9kqi6AheR56Bwg201uO5DrDJsJ60=',
 LNG:'sha256-Tl6ZuMEw2RG8RI7KHgERwSxYDGusMXAK19OXylVrA5U=',
 LNN:'sha256-pf6fuixN48/10UKGyd63mDRbmDQzQYcNdUvmMYJTMfk=',
 LNSR:'sha256-FuNVxL8wyybEEL6xF6fdj8e8eeAzjdbUfhp0v5tXKdM=',
 LNTH:'sha256-lfSXMMWedK/yeAVQGcwuGolK+i4ihB8BZYkiXsO1JTY=',
 LNWO:'sha256-KhGDBTVMP50nhowku+Y0agxmoWn1WcEO/OB/ClhfmCU=',
 LNZA:'sha256-bqoJ7a5+o1qzn63HijKax7sLB8rWIrTfuTQ6jhDvpqg=',
 LNZAW:'sha256-SKxgVIBeQnRRH1j67pbSVC2mxY2zHORJrddYyHNlZhI=',
 LOAN:'sha256-clGX6JJ+/j3LOTNyDGSfQx0KGFb/CbrrmMjO6Yz4LYo=',
 LOAR:'sha256-X18UNE/u8Z/Cjmyj5zMYcazODutB4J9qu88/Mnm0MOo=',
 LOB:'sha256-N5DAZ65sERbEG+dRokA0nuN81MqvZU8UvgivDBW9hqc=',
 LOBO:'sha256-595Y3Sv4a1GvCCfCIPDrHjd1XTNFVe9hy4BiKqSgdWw=',
 LOCL:'sha256-QxCJ9hxInqPXZD3W+L56Nb9FR4LyHHW4HRh9qvtPAUc=',
 LODE:'sha256-b629ljpU2/6xhbQCeve28q7WVtSBPVCWVufO+HVuw6o=',
 LOGC:'sha256-mEAU1oVGE5z8uEhaWJdyMe/XCm6JjBPw9Oa2RCYNgf8=',
 LOGI:'sha256-cHub62KjfYFuU2RmEPN9mmRhQYMSab5zS6P8AUwdZgs=',
 LOPE:'sha256-OF7sY79ZZsAM4TD3WuJkIzHRRunkoZo/bJR3XnIwSBQ=',
 LOVE:'sha256-sVm3VXqycdVIuInUKA8GKfAnWR5hAdl1gUzojlkk/gA=',
 LOW:'sha256-p+C0MrY76jqzW+xHVMp+ZUNRx+Iqc0nVvA1If2oBMZg=',
 LPCN:'sha256-PDnPLA0e4SSuMFAACtthFHM5ALWLPbQcVvOwj2FFuio=',
 LPG:'sha256-9XSMtGS5zYzwZkAeICtVOkI9HPSIN8XSc4O2VMIYzl8=',
 LPX:'sha256-meTGkm+DuUR2o0ZDqQEBWNkYRSadtdp7EOao4AGPz6Q=',
 LQDA:'sha256-o88WUleyRJ4NvW4Zav9Yg54h0pCePi4FddMy80HKAHc=',
 LQDT:'sha256-Z6O+j6Yho66/IZi8szjglJzh+z/yWSnURJlZ+IqRIM0=',
 LRCX:'sha256-/b6eKGdStM1jSBNWeJpxRCsSSQSRa8DLHVSdKLbAnzA=',
 LRN:'sha256-/2bMGnDuXivb85g9XfypJYUpAt5M76OMjoRyH+9WrKo=',
 LSBK:'sha256-/z63nNBEKz+/yE3G8E9YYWxoPU3ITX+n1RUsly2a5OQ=',
 LSCC:'sha256-gxaEDIgAeX576feJu5+Os7hWdyHMV3zXN192J2EyzC0=',
 LSEB:'sha256-48gF0Q2B4KhDjIb8O3MC7yFffGJ41DalubQ/nwBpslY=',
 LSF:'sha256-lrgMj06o40d8shKl+il1pPWevcAKHBnfCfVickG3IAM=',
 LSTA:'sha256-PJu2sJzuU+A0v6ajJcAV9fFs6W92CpQxG0br4axQ8HY=',
 LSTR:'sha256-bMavohbrU013LGtJQ1oJDsXG7wV/nkLHu6b5Y0c8gP0=',
 LTBR:'sha256-5ml1X2967F4tyPJomguMnCE6IQ0dsJaMHRzfMnamZ1w=',
 LTC:'sha256-//v403zhG8bsM4ZpLRbrNUuTFzNepZJrg7CwRNx11eQ=',
 LTCH:'sha256-hCzG8hyGXEAXp6EURRYqurYoHx+SxXKGJVMudIA1v90=',
 LTESF:'sha256-5IE9GWuQI7wdTj12DIbLEZKuebMqcM/kYUfouJvaO1I=',
 LTH:'sha256-PkI4XzmHVYbHBl8FQZP6l2PgHU4iLUp/U3U/Bqeis7Y=',
 LTRX:'sha256-vphebJI/b3dnPVXjGJbOtqLgBLqF+8dqPIwWciryZ60=',
 LTSV:'sha256-rAzXfB7rK87YeeXKJTTBimT0/5xVGGNaWVy4xcndvxo=',
 LTUM:'sha256-g0Gwlo3UiPniseCWCqWrB7V+PhI3jCgOHkoUzkhVq7A=',
 LUCK:'sha256-7FKZgZwkZGmAEDlO+eWJkxc6uJENlCr1/DugZttzRh8=',
 LUCY:'sha256-PyJzkUrxswDuQ44wHfbWVktmWahJwXHQjwCuDU5hqJg=',
 LUCYW:'sha256-rT+FSuj1VRuC75Ou4LokIDJOuAcdmqGXLoD7maur4bc=',
 LULU:'sha256-dvPBQFrd839HnxksHtQFg15RGP/CCH7aoQqAShrEw2M=',
 LUMN:'sha256-SVnZDbJsxcCdhaUUda4ki+W4cylv51ZupcUTDP8y5Fc=',
 LUNG:'sha256-/lHIrPZexJPraX1JzyVrgcBx+MD4GLvt4v6Zzk0Rl/w=',
 LUNR:'sha256-f7b090i6x2xsN/M+606JvWRtUOpK5fHrQxMkFucJz1Y=',
 LUV:'sha256-Smn+wiG2DFA+G+D4+aMyXPQ2Z/mTRPPSCFRonIV85jE=',
 LUVU:'sha256-9+qBdXibN/VQUBEvxr5Pk71Zv/NzEH0A+euureRN5tM=',
 LVLU:'sha256-+AxOtXjSZmYMbc2T4Fe3Zo4hnuitqHoXok3iX40xmMI=',
 LVO:'sha256-wvfoZI97kop/XlDcLErULCN3H4Enh2+J9GtAuJJtZPw=',
 LVS:'sha256-ZHDaP3F6P1jQeewWf6KPpsnaXN/Gk+IBVjD7osWgbCU=',
 LVWR:'sha256-b82Xqyw2yrcSuksguVOEWiU30tpk06zPfQ+Yw9emKkY=',
 LVWWQ:'sha256-YBHUQ2KG82Lu3P0J+dEvzkSkpgxUFuREGfhJU9AElJQ=',
 LWAY:'sha256-t+/0AkmloC/1eLkq3pTz1f0W76NDm/vu7332aVh9vBA=',
 LWLG:'sha256-fvxiyDkDTENY4lXmrRC1pg+ZTSLKGNtH/1wunmCDdp8=',
 LXEH:'sha256-tUMMABI7l/8xuWi/Q8aBdwzSXMwBqmypgyAl6ymNCV0=',
 LXRX:'sha256-2GpqUh/Q9/GycVUqS5dfJ0lm9Urr4Tg2T5fo/YLwE+c=',
 LXU:'sha256-DQucoPbuK8GncuXpTCrS57/wUHbS4J1699r0KlZkJtU=',
 LYB:'sha256-LqnJcJbSQiIvEZEaSm+Gz9nn+Q4EVSRi6UK2vNOisMc=',
 LYEL:'sha256-/Lz27ZeOQ1DBSj3EyZrkWuAdk90huNtBpH7j43bJ2N0=',
 LYFT:'sha256-m5r5JBacol+oTJbXCZzGlZNIt/RpnDz+7U9akgTAd8A=',
 LYNX:'sha256-GapyVu9Gpne2G0mOQh4Pm+tebV6EJtTGL5n8dmPSPj0=',
 LYV:'sha256-+I5Ba96FlXqaoaINrEjP7knb0ckmCOtNrg45KxuHpCE=',
 LZ:'sha256-eqEOSMOHETwjBPsywhhty/pX+l8eb2ka/JyzlDCZaXo=',
 LZB:'sha256-VrzqCVmiD9ubK0VgoP89GZlPD5zr0bOkAzx6g9/4ecg=',
 LZMH:'sha256-oniwCQqK6C1XS/ar/mydzMKo75k91OlJXV3JtoR8RkU=',
 M:'sha256-LjYDNqzEFQQp1wSprPXR4sukupAcL9BcdTmOZqXikp8=',
 MA:'sha256-H8oO/QGIpGz8YMnILHqm9BUtwbf+tzk3VexvT1nDpRI=',
 MAC:'sha256-+4Qmtk1Q6Hh43HytQ76KJJ9/f8Sc/sohXUk5VJpnseE=',
 MAGN:'sha256-IoRD2Ugj3oQX67cpdE5PbdQi/tWbRxVYJhgL0WhPZe4=',
 MAIR:'sha256-KqucOUmmpsDGs8QdHSnXUmTeIUpLLqrz4aqNUuaEwj4=',
 MALG:'sha256-jMIceIOv/383O5GmprkmmQv8xPjA51aq3UJ08VBuGAk=',
 MAMA:'sha256-77S2tB6GunCAPK913WfF5i2OpjpbmIgp/oTasWBmm1E=',
 MAMO:'sha256-FoRzdmIJEK0yamoMuCsU8LM+gIQkLQQOBZVjHFe5v9k=',
 MAN:'sha256-MP/1p+iT7zcAdi9rgGVJRDUXcA5RiAnzQriiOWuKo2I=',
 MANH:'sha256-cyF0Z9gBf4PXW9fKqqKTe5bfFNkDgiBYA9aJtRWdcEU=',
 MAPS:'sha256-wDAu2aPxwN6PRTznXxylhz0G/ZxCn5qQkWvMGnwdzm4=',
 MAR:'sha256-HFqH4OaEvyAQn1UjpXSWLhq+EA0pYONksbYiP83tA4s=',
 MAS:'sha256-m0L3L+ONa9p9mRDohQSMt44jsSURGSUMNtUH5be2aTE=',
 MASS:'sha256-/XK40oFffpelcA77U9BgVd+KR9yVXxnOLgbqlMv7Ysk=',
 MAT:'sha256-FSs+9QTY5ykrtBOtC/QakHrXr/W0ipwpIJ8D0G0cmyM=',
 MATV:'sha256-+HPzh2BzLymM3CSW8bEy/qgAw4wsOkw7XcaMhD2UESU=',
 MATX:'sha256-JPLH0TMZj8EWpR4uEZ8/EbG9ra84yycE7r8lLh4fZno=',
 MAX:'sha256-6vDC5GdOpnXYVF32zU0IN0ZN/xuDguCnvr+EsFnoV4o=',
 MAYS:'sha256-kFU+R66jFQJUJ5wrj6nW514ygK6VuW1c0/Bv/UkTkrY=',
 MBBC:'sha256-BnsjeInVQbeLEG1HkXuutoDO/lnmkrzfZyww8hToHHg=',
 MBC:'sha256-CySvImaQyDnlsvlXxdkips1xHmqG/+WWoWfIPtpy6qw=',
 MBGL:'sha256-N8ptQRt4Gpig/ysXk3yq3cJk+ltpWLjJj7+k2B/auAM=',
 MBI:'sha256-W0TMZB7qctplRgIkARLy1LCNaw5AtMxH1roFWorzQAc=',
 MBIN:'sha256-5VajlpdEtCYd8cNwA4Jq5izYp2wBjVsnINUd7KuHJdQ=',
 MBINL:'sha256-0k+OzNCIalNogKU7q6lZ9jxtFRGKX8Qa5bQ5PisfxGA=',
 MBINM:'sha256-jC2Ul5Ht5p4S5NCzDKPr+a8s9SXLvM3N+qHhU6NuP80=',
 MBINN:'sha256-vP0/SngE2OeYqMG89F7VqvYo8GWsoI0jh1+r4O5A948=',
 MBLY:'sha256-cpukdajuurZ6Ao0/qqPh3FL5BO/gpcOGXajgoHQHqdI=',
 MBNKO:'sha256-G3bW2wZLeubAgG1HNRfrR0+X47yXMOqdALfUHKKOO4c=',
 MBRX:'sha256-gAjF12YG5G+3edNh4tukxySOMNBiJl3OjP5r+VpkyTw=',
 MBUU:'sha256-M7jEMcj08dJhfyr/hV2DLsZuRMz9cZK2LDeZb7MicAM=',
 MBWM:'sha256-PL/y3EmRNUDREY+K5hNxWYRTjq7+W62zGGdBnMOjltc=',
 MCB:'sha256-wwDHCgJIxUYH2PJwxGSL9fg/L2MuqOU+DDaQnMsIreQ=',
 MCBS:'sha256-38hZ+GnlN7bhDrrUK7YNaKz6Ih5+M3XxQDRqsbCN3PU=',
 MCD:'sha256-3iCWIlEnZEkmDurmUgDM93m54qWK4KAX5a8wBc8M1b0=',
 MCFT:'sha256-GssJ3rusC1xiKxof3XV5s51e7CDovYIkicMXyodskJY=',
 MCHB:'sha256-E4ruohpvEEBV7TNAYhZWgmcUVhN+2Z0gqljXAqM77do=',
 MCHP:'sha256-Co8rTgC9vKqAMv7cRH9tUk1F7nazFfqknlRtvCFol3c=',
 MCHPP:'sha256-9ifpLDa4qrq/U26sLLOd9KTw4mlVtek5fNFspVG3Asc=',
 MCHX:'sha256-5rZounhRW9BN7fwEDww5/7yH7XymJYUNfxWbaid3TMM=',
 MCK:'sha256-RQqLU+QxwjKqy0R+8PGgvcc5F+8m3IT1e1XPOYVJmWo=',
 MCO:'sha256-+DknWTdlbJ5e/Ufc30eEZCdgbc2XiexMWIdV9EKBKus=',
 MCRB:'sha256-dFtlLtWsloX/g6ZLv4Br2Q+hsvR6cVwOygzTXuAWmJA=',
 MCRI:'sha256-eZuSBbzbfXh47hOIxVFO3YOsEr3C5D9mlhDqUvf/Oc4=',
 MCS:'sha256-b9qxIHTqTEbqjyK75hbRfmc47lWXpK3sO3TXfcVhryM=',
 MCY:'sha256-XvvW+KDj8IyCMVpOZw/Wwpi0o99yfgLxa847ASWoJbE=',
 MDAI:'sha256-WYOSCFAqFUKZKqj5pqfAoIhq2IvdkL2Hpb8U9ub7xvo=',
 MDAIW:'sha256-rh8+5zhLdQMoZap/bFtFVNBLUh9J9FFLt2KHoeDtd1Y=',
 MDB:'sha256-B1XvmwOf/rm5Ob0xHDwU59ddtVnGtPrKWbL++OUTWeM=',
 MDGL:'sha256-wCbFQ9AZF2d2MU2fu6Gm/aYwCZDL+N2RmivRqj0lJdo=',
 MDIA:'sha256-xeGVzPgYbPZMZ7kFdnq1+Ku91CIm0I35tAMPONme+v0=',
 MDLK:'sha256-hiOOK2MkweSVANIf7+J1aBn0auZfCpa45yUV0vlcl64=',
 MDLN:'sha256-/t+P39r+RJ+BWfGwPn/O+XM1E56qW6y15WaqCHXaOXk=',
 MDLZ:'sha256-drUwmnfX+BElnjUAJzJ52NNWLt21kMrsA3CZ3eaO64o=',
 MDNC:'sha256-ao1+k032Y+252n7gnpHvTpsELQPaWiTL15n44n7EybE=',
 MDT:'sha256-7aeAmLZBQ/xz/5dxTZ0qYALpNJluVBRYW44P1kJvTj0=',
 MDU:'sha256-126x184qQdm/efpKQ8TVVbOcaqIBy/o7DJ038XYd4VE=',
 MDWK:'sha256-NM9vfZ1V+ewu1NiF4CuSe8FXfk6sRArIbsQhkVoH+SI=',
 MDXG:'sha256-CQHa59Q8I6CG93MVOGUuX17OrDEekc1Zd+aj8cJcyIE=',
 MEC:'sha256-Z4bH8sQgRUJrhovRP8kBA2eWmOjBejWCi1iL+wwaa3w=',
 MED:'sha256-L7TkXVdkkuFyaHjVOzegKX0Cdzdb04eCmM/tTzYvol0=',
 MEDP:'sha256-MpFIBRxyqNw5VNJu1sOGDla9EeN7ySl2YLgroRvDsmg=',
 MEDS:'sha256-7VhvA+xmrlUCglNZdotBicODIrqvobQqtVLkt7Synqo=',
 MEGR:'sha256-fpcPLwgzX6Ad1MSgeLD1OPXX/MGHkmuzCwF5PIf1+QM=',
 MEHA:'sha256-Sz50UDGw+6UK74U1Z9p3zGn4AFbHTxajdHfvz0fiBDI=',
 MEI:'sha256-2gIg10OvnbKnDt953liSGaJ+/pkoZpzNSTyWG1XaZvU=',
 MELI:'sha256-vTs52l7USg+UvO9DHSxdntD3LOf+Jm6NbVDXSTSFqHw=',
 MERCQ:'sha256-CIwWFWzuSONeC/pyA9wu+h10OHm8qWW5LEfptN7Q7Js=',
 MET:'sha256-oOXOSrI09gtMFzE6h4SJgDA1fd3svvhR47LbExV4sas=',
 META:'sha256-tLsf8PhwiYef/SHfnvnM/rmE/LR477gpATv2HPLcXa8=',
 METAM:'sha256-dwWCvt7Gnh796w1757rBZC62+j2n8NYSTfiIK7OPZQo=',
 MF:'sha256-hWJTy4o7eHd6Sdu+QQIb9HDPcvXg0W4H1cYHZtdLd88=',
 MFBI:'sha256-zGyNnm6ePgTwK8GUqeO+WlKVpK2daL3cQwpSMljIGBs=',
 MFDB:'sha256-rvHNlQtHz0SD3HiNRLu2WH68kkBhSpvL9CCFnRlxb/g=',
 MFIN:'sha256-RjoZDbhNOB6GJLwM/idogfol+Om0jyuBHydcplt6tzg=',
 MFP:'sha256-pV1a7krbNjK1ZRNKUbpIobcFsb1nuKxtASVRfIsvC34=',
 MG:'sha256-FzF1LuXfDYS/OPo3V6fTB5lwRBxrEljTLuwPiKOjlsA=',
 MGEE:'sha256-wEhndYrlzJ8/JrvZbzc6nx5Q6qjwGvvjhrOtqGG1JXI=',
 MGIH:'sha256-ZKLUjmmxg2E8pgPEDFr+hRz7KDC7Nv5wCUSwM/LHAcI=',
 MGM:'sha256-mwHM93TceF8h6yVWXX0njW7qAncI2y51jRwcroTeuBs=',
 MGN:'sha256-zMztqtalJ0iFH/cMjoFQZN7/kestGZWENiP73Or2VCk=',
 MGNC:'sha256-48P7ikDqdeBRrdpOmR7gFemIqYqCWSeKK9uKk+Fda+o=',
 MGNI:'sha256-5X3rgW87Ym8UL3IEZ0fLTYuz6+AalFJdhi/ehWSyNm8=',
 MGNO:'sha256-Dr7AaRdtUF2UFm0Z6nYvnRdQk35S14X/Q8IgeKXDdhY=',
 MGNX:'sha256-50XR74J+kgfKjiNxHVufCKYoBtdIVU/YHKdM0o0yQ0Q=',
 MGRC:'sha256-sQcXxu/bXGcuDcXAbkTXMY7Dp7QmLnccApvrLCIRliI=',
 MGRX:'sha256-pTu+BlsVqjaclU2//lJC1jLUr39eSxQiw2POEWuXh+o=',
 MGSD:'sha256-Ibi9dlCwxRBRFmvkEgwI7NbASW0Ln+hkoou/pO5cxp0=',
 MGTX:'sha256-tU0+LZnocaJU9kG/R6JhpcKQdetX+pdg6JPxYzFuEus=',
 MGY:'sha256-SvN4kDtuqvqwOFawZIC40idHFYdrysWMq2Ps6y928pI=',
 MH:'sha256-8VKAAxc9wj0Ln2LPS0WToDvEkBp4wHkraLk433R3AAE=',
 MHH:'sha256-IOu1XO5uUnda6Mtm1Yq4kANP5Db9khe93i6d0WriXuE=',
 MHK:'sha256-nnnAoezzj4GIxG3ELFlBxYZrwA03IMq9guAYXuzmODQ=',
 MHLA:'sha256-UwzuXZyV0JoE9346P4z9iGKzFLavhQfYmhg+19g5aSc=',
 MHNC:'sha256-ihJ2VEJ4pEQJQ0DwpLR7x2otB2VzU4tEB4hNlMrxMds=',
 MHO:'sha256-CZBg6onkIOQZE2x27XzvtJqk+KmkwIrkAYMNI817M+E=',
 MIBE:'sha256-EG8xal79I2AxmwsrJvHnKFArF7+CMd73MNHlFqowy2Q=',
 MIDD:'sha256-NtLlkKKnrcgTGm2xuurbnhcmKzAISV4hBNDna+6+2FY=',
 MIND:'sha256-Awl2EsnGSugsX3rB9muCA10FE/q5RE0FXquiaJhxSsI=',
 MINR:'sha256-jE07kmueiEkeHN4eTmGrSK4mXq8nHT8xuARrfB/HdWo=',
 MIR:'sha256-ogJ3C5I2JBa8BiandAsADk6Eg0tDkMm//UU4RoLTIKA=',
 MIRM:'sha256-XVcGBP8nhEBbH0FtxxZLSBbLTzjhjEmt14IGXYuLyTY=',
 MITI:'sha256-ne8Jmo8ACG+tQjDEuvZtDkpU9IUkOj6GlCBZH+oECWM=',
 MITK:'sha256-7YyY8SDOQUEkTUH5KRwdW2rLGS9vGsbFs2o8iORyXEA=',
 MKC:'sha256-zCKXDnK6AkKajRTQ0BLIPCXC1VnNyfch5CEReGIS4pQ=',
 MKL:'sha256-ErPsJTvTIPPvDqbIhPhaW8k+Qvee5cDUZQ7rHxrQOo0=',
 MKSI:'sha256-VP184uNYm7gbSqDZFEnZ037tTH/9lpfDXHhdEFjB1Xw=',
 MKTW:'sha256-SMtfmlCx0mdF+Ps2gbmjJUsSbxGTF8dg797sbG9cy4A=',
 MKZR:'sha256-+OEHCq2wsGCoS/knblRA2KbK1aYTZPKQjZi1M1G0lK8=',
 MLAB:'sha256-2p2oktv6AM6lnTW6wST8R/ItOVGkLO7W8jNl6vZ54pg=',
 MLCO:'sha256-KHV3s+CrNQFFcYXS60eZJloseHioCPvLcjjtvkvR9DM=',
 MLI:'sha256-0YjmjB3/16cm47s4hT1RrrbnBlureJIEGFTU305bo54=',
 MLKN:'sha256-KrHNtDzVegfYOo2tA4R2gGe6Q3itdbxaGAKEWxVDkyU=',
 MLM:'sha256-cTwP2dc9UbNYXrmSOV2G3GrGVY2cegSdeizH3gROP/4=',
 MLP:'sha256-0bdik+8feNv+KpKVclAv6hl5+WqWdfiLvXEY60socgA=',
 MMCP:'sha256-jjpUI2RjTSApdP8mmXlCBFdvcDxV6A/jWNNhjxWaw5k=',
 MMEX:'sha256-mL+/H51aND7pxjb3wmkO6+GQem6SS+aFYajPn70zLBE=',
 MMI:'sha256-7YLWXhLCX0oSNscYPa7H4gP22mDWWU+c7lCwhecHf8U=',
 MMLP:'sha256-Rdl1ppghNHoHYbtBtaYSIFxRM5Z6NilfGwbE/mEn6yE=',
 MMM:'sha256-jd79wTxIpLq/+9xdH65u8TLoBWVjT/ResCBN08bdtYQ=',
 MMS:'sha256-yhMgdhrx+q1NQRO71CMf5pEcmUX7+EcHeZRxqH71viY=',
 MMSI:'sha256-q2I0xB/zbcUfSlvvGDCMkNTZB/mVlLDmlRMma79ZLu0=',
 MNDO:'sha256-Y4zcUvYb+8CLvHchNYPbfHfvBJShKXCQ3tmrGRwOwGI=',
 MNDY:'sha256-ah73JrJ5p2bw2Qr30aEvtUuSTNeFs/ED5/BKtataD6Y=',
 MNESP:'sha256-n5lKbpbjZ2PfykunLSrUGXtJ/yBuuqkIMlCf/kNnOLg=',
 MNKD:'sha256-nDLfDFzmZun6HH6sZeRyQ3IbEKSblUKKE2nwzmtthms=',
 MNR:'sha256-f3NF2IqZ0I0BO6L+WJ3DMBghur4csG2sayx4pL5cLbk=',
 MNRO:'sha256-LXdFT2/mus5FeMtZUfAjLoqPQx1I2Ae3Gy+yFKw0fqY=',
 MNSB:'sha256-XnBqgXSGUkzzBq5j2AgeXz2J8Pr6cKFawiA4kyotyIk=',
 MNSBP:'sha256-EKwIknALvtzPqhHMgRK4WfMGr9emJGKuDPeqWQi/2wY=',
 MNST:'sha256-6gWLW+6fMpVb6DgH6mMsmpU/o0HYPTLXfTdcMCMLi1M=',
 MNTK:'sha256-UBxFiJGkYrmbC58azlNrLK/T60PQeJVnPRPoCAcs3+o=',
 MNTN:'sha256-sFON3amh1KjM6/lJl6Wl7GcjtoZiNLS8uYnkr3zcnDg=',
 MNTS:'sha256-SSmAKqqTyMHLvWCGCP97vdog2F9hpXUKpASKdE6aJAY=',
 MO:'sha256-PTQ+rO5qw22hethvKM4Fa4Pg2+NbAhdyrwwkwIAMXS4=',
 MOBI:'sha256-J9UcCcqOzo8RJ+WHdw9cZNKxVnxXPUNuc+sRDAm2ttE=',
 MOBQ:'sha256-0Ff6hPf8kvyEtXPjluom1Uu1YUQeGcDp5Mle12KCF0c=',
 MOBX:'sha256-GFs/GhUp7DU7Ghk0iOge805/v7aXliR3kcTvVLGTAmk=',
 MOBXW:'sha256-F2Ee0Qknw6/rUFIoUfZmeJ0cjhWo+pRyDRLRTE8m4HQ=',
 MOD:'sha256-o5Y7OBCVgsMY5QJ3Z3y4+KwUfwO0iJYjMdLHBA+LoxA=',
 MOH:'sha256-mzmntnoci1QUlHc9+sMdIKaLYuQerQ0suFGpzJaPdnA=',
 MOJO:'sha256-Ok7osdSqPxDsZ50ngSpFC0vHxAfQTk57p5z2Oe6OF1o=',
 MOS:'sha256-b3vSZi1C9cNxv1PFLKcKzsFmQGVYI/otTuR0BgWXmpA=',
 MOV:'sha256-ioSEO5XwHDl/4/7yeOQGqsM8cOxgjgEBRG3m+b8Gucg=',
 MOVAA:'sha256-G2e8olvkufZmI6PwRC670lSMqerlj7PpJlZfzmvUHNw=',
 MOVE:'sha256-Mp1V+QGt2OJIjTCUbweOBLX90v67JvZV7/fn5oAe4/A=',
 MP:'sha256-qqpe8Z51OFGsrOQuvtRWBWqM7zvwW6qXaTHfdMdQYvc=',
 MPAA:'sha256-u+zlGnM957n1dsmMfpFZYtnQMQNprfB9UV+zu3yWprg=',
 MPB:'sha256-WzU3+P8IBYDzom3qpKB94YHFkAxFFO49153toqP4gGA=',
 MPC:'sha256-kBOfEf6a7K1RKHWDvkwiwimeu4UT602oYZF9xRNJYQI=',
 MPLX:'sha256-uMQdvPv5+U5u4PDoNbf2bKzIhQ9Y6G/BMeYwKfY4c4Y=',
 MPTI:'sha256-U+s4yc7Yzs898cpiwZz1e04iFaRviyr4f+QpmipMMXg=',
 MPWR:'sha256-zcmYmE7f2VXfRPWWRppiC+++2DVItVp+MsFNQ3Oosnk=',
 MQ:'sha256-MkiW01wvxE8GnyCdgwpnp+GsPi0IiFh/9fQK/z50Yn4=',
 MRAI:'sha256-P0zsD4pzSfxScZ6gOsT4M1566HYU8I//R5KrjgF8Huc=',
 MRAM:'sha256-bsJnIG093fmgox9NaEEAVBQUQJMV0ucOO2QyN/ypnKE=',
 MRBK:'sha256-gvHmiYeIgBF04H2tquEb7XI1+JWxX9Nma6lSHl+M3z4=',
 MRCL:'sha256-ONSkXhdmCG1UMAqUyhfWMdpjNKsXY1NsWxR3W7T2oXk=',
 MRCY:'sha256-KWnjANIwrCn9ru2CGMABcMOZlcfjZTObc1Pt7A2Uxnc=',
 MRDN:'sha256-s/qm6H3dLXvik35i3EShYc/kvEE6WfUzrbVguXLJKDw=',
 MRK:'sha256-OvHzhCdIfDrBPr4Qh/A6KLGZSz/qHKPcxnQZVjm9/nY=',
 MRLN:'sha256-M1t71ZLLR7XU9aSrNge7RQmlTeBBfMK9jm9wfCK/1I4=',
 MRMD:'sha256-3FxsA/XxBMBmSC34CnhxKLFg91dJXtdcyVlAOQycdjY=',
 MRNA:'sha256-IQs8spmoQy/yewiDt+NmdHGLv7k9RZeWQEkE76Olic4=',
 MRPT:'sha256-IXW+6ea97im+SepBn5lZbSHxHLZBN+qbQ3qnmGn9kY0=',
 MRSH:'sha256-jhQOr+uXp8AwjRBGEJ1xLDNbADQjGJknQLNEFNK3CVM=',
 MRVI:'sha256-I6IACObexKaWptq5u7u4nsliJctF/5PALRZVWCL02yc=',
 MRVL:'sha256-mMb5DZJAqI/LzD/7SXYmRJS2Rp/S99mvs9NtjB37npw=',
 MS:'sha256-CK3tlkC5dLlW8ltd361+9lZONk4sQLhJSpRMTqA7k9w=',
 MSA:'sha256-W962yA6/1Y3lwxgHTiCsN7m2JlYSl2CoQ5eSSbzYSMc=',
 MSAI:'sha256-dhdz8oYDbK3AhOeR/dAuHby+6QHwfz3/mNVZkE5MvaA=',
 MSAIW:'sha256-qUO72s50hPm9jEusCpNuNzm6WUrHlTGHNeT7J+bFl14=',
 MSB:'sha256-Tg0+TTArIQ+g/3uzwbDzQoSRJSZbG2f5yZUt6+uBCx4=',
 MSBB:'sha256-5CtR6wojj0XwTtIE0EQ7aVo0yqBo4aBSqeNR5u497l8=',
 MSBI:'sha256-OwLBXa6OVS/5nsjB2N28uHTr3SMQpc+cGlfUUQptTSU=',
 MSBIP:'sha256-KpbrtD17tQYFSb8noBSOR7jsp5xtTaC5UW9UwNf4qqM=',
 MSC:'sha256-Vr4NOobkP/9Ecpqr+W1qr1C1itiXSWrQ0OJGkMd2jt8=',
 MSCI:'sha256-72z8ttYHfZEPkZJuc46jeyv/Pjc3FF+0nTTdaPugOd0=',
 MSEX:'sha256-TW28zlSrvYIze59R5pHhWhEYo5IXzjBYc4pfD09oUEs=',
 MSEXP:'sha256-uee0Ez0o/8x4fSy0JdLXvN4J7DJBBrj5s4tWtMuDPp0=',
 MSFT:'sha256-pZEyGNuBQl0kU1LlxxSWEsQ5oE1mZ/kyclsgm3B8k1I=',
 MSGE:'sha256-yK1l8hVolNGjsS7X/6LylrBlyeWqRNHCZKODSxnWKDk=',
 MSGK:'sha256-FPMr5W97tvGTK6eEbPxUJ0BUDX+ha4xN+X37sHCdizw=',
 MSGM:'sha256-ohxwrlNyFK+HUMcn/m5PAHEYJWgYWKyjh8jUIYuk3b4=',
 MSGR:'sha256-mc2fDZphg3R3+SskzY8p/DJ3Z3nb8l4QX9j91ZdyOnU=',
 MSI:'sha256-QCN9dh1Q58L71JiAmhhYvwRkJOGqsyXqRv8qT+7M2Zk=',
 MSM:'sha256-XTQbuwjGLWLzmcYAaKv7Q6jIe32+XnDlSQPLbI/jqGc=',
 MSN:'sha256-67OWLhaQviKIV9ECw0puPzZTAE8vaFa84l9E1UaAh8k=',
 MSS:'sha256-wd5yoZI99jy37xBcfdykLOm2xvEzL2gUzs1M3C2dO7k=',
 MSTR:'sha256-q2t4Re/+GNA4A+sJl78ywtc4scDx4qOtt7+cGv4n0kg=',
 MTB:'sha256-Kel5bhKXdCzSXidBu1C2e2EZ7Lp0Lc9GTXdKU9rFx2c=',
 MTCH:'sha256-aXv8zR/i8KiEnsgmoG3OqT5ZSp0RV1RefEiI8QHC4QI=',
 MTD:'sha256-jUtoHuqcplu6F277BUZZFPcR9lYyQA2QRm7kEO4hQJI=',
 MTDR:'sha256-iAfV3q1uDJFhf8YqwXhAF+6IfaZYuacl2qqfSz5SQD4=',
 MTEK:'sha256-+m1qFYFHJrUOcf8lMOCqMcu5h9iHZufDWFU8V+Ku9XI=',
 MTEKW:'sha256-cjJvcfUwxsl5bNAq7YoPIA9Cy5LpkOX3h6GJ0Xhottg=',
 MTEN:'sha256-t6yUqkjXwolSqYtMCNg6YuQRDtN7Uow99L7OR5Ebv8c=',
 MTEX:'sha256-fO/4FNc9sejrwsEWR8TnQBj0Ej9gK9n3MGBZ7XpoJ1c=',
 MTG:'sha256-uKGtJgHroHNNSN+oXX2FBuA9m8bqLhfYn9j3V4ctCJ4=',
 MTN:'sha256-gZGsGwaMpCqX1+z29NAVyQVizmjU7euJ0QYoWGpTrXo=',
 MTRN:'sha256-R5+8RF8x8T1d8n7NJLrQVyGMvyAyp+nbI8077Yo7R10=',
 MTRX:'sha256-CYImdsV4woOszVks0h7xIUVfFYJdb5ARFOitG0CYzPQ=',
 MTSI:'sha256-UISKgoxIMwwiy0FgptXDLQ2dfDTHdWmOWNG27OzCwEc=',
 MTUS:'sha256-wRWXzlVPKstMmx4pD2pdpY/VHR8ekq/XYIcRatg86sU=',
 MTW:'sha256-be6tLEmw37nal6TXBXA7kjaoSDqypGbE0pUvbGWmodw=',
 MTX:'sha256-aQIiTuIR49t0U0DRn8uY0Ku2en4FQgO/YxBaCX4bExE=',
 MTZ:'sha256-+IE2M/Ct1Ep94XG9b36VvaQ5nto2raH7pkkus36f3ss=',
 MU:'sha256-FHnuZst+2ICCekMe3rtVnYtnb/JsYcK2nPFWvDjVGjo=',
 MUR:'sha256-LkCmspsA8IbekkTWe9KPsPk8kHs2qfk+SLQYn1E235Q=',
 MUX:'sha256-1RxQI7YeT37+59cAlg57bkGyAerhYW9IQwMRELLeXck=',
 MVBF:'sha256-e6LIay783LBmKFHzxC2GdMPcc0QwtN6V2Oof5RDZIzw=',
 MVIS:'sha256-WdlwnMDsAVET/pig8UFikXx/DNuhC2wOrd2XD+JWtU0=',
 MVST:'sha256-hFi3yh9k2bxQvY+BRLwiCdQEWBQJIVbZSs2LsQPcc0E=',
 MWA:'sha256-G/nLSOOuXAHw2y4tPZDRM/00bmUBI6fHiJ9UhqboDQM=',
 MWC:'sha256-goiqnODc8S6vVPa/BWJLdkxVGBnBwiRaQrlKzLhgGW0=',
 MWH:'sha256-AYq5JNrwvgwj7Wfr1eavWHOvb4huEXdFw2TRv1WeNs8=',
 MWYN:'sha256-9auYmhquzT/6SJcE+lZYBq6JNZtI5cZ5wdR6QbrffMs=',
 MX:'sha256-LlrMamm0itAvajVInpjl0rAjFdUcgaT1fU/SwdrSFyU=',
 MXC:'sha256-mgYERsgAZv5FTGUjwpMNdCv/Syd88USy0MPQVEF4ftc=',
 MXCT:'sha256-VfjFT+tii49HonprNejYfRjgPYYMWA4mZU5k3BuGEpQ=',
 MXL:'sha256-KFobMCdJnteKxV2Gj+XDidgo3GFVwE9MNaQ4wOS5A0k=',
 MYE:'sha256-fIilYwPWngs7XbuEwjsaL14Rk69Fp35wFl+qnfg+ap4=',
 MYFW:'sha256-jPF50jcABOEboOazpUf1RtEtA781NMY7b+EWC301Q7I=',
 MYGN:'sha256-7kK+sS5tXIbuiJ8gFfeWae3uQzJ+lKKkJdP87O4Agz0=',
 MYO:'sha256-CYv4Vec4EmdZrpK8DIEKo4vrrpAvXgK7EaIJFayTFKY=',
 MYPS:'sha256-x+FC+mjzvtNgLNwzpfEVHXhUUyse7eqLsEm8+nLwh8c=',
 MYRG:'sha256-2Nw0UdaamOVgtyfAuS3+udypjQWpVaIlaELYfBZxaiY=',
 MYSE:'sha256-5eaTOxSAYnhCg5yi8g9yIf8X4N50na1Ogi6CC+vdQQg=',
 MYSZ:'sha256-zgcTumk8HVlC/c+G+sRu6XO59KmAeih0KLSbgJ2QP9o=',
 MZTI:'sha256-gmM/Dg572NIMlDVLpPBXCP3VTIJAvTysKvjBy+XLFgg=',
 NA:'sha256-42aDW1FZMsAPgAwS8Nu5FASxnYhIfIL+zigNmr5Rflc=',
 NABL:'sha256-Shtq94GtYsZSNmlQlHhaX8RpYJFE1/bOwl2696WhBOA=',
 NACB:'sha256-kCBM5csktofd57VG1qzwGTLscQiW346ZUWsnLRrSV1w=',
 NAGE:'sha256-ocOoFdEA24MIZzq6EiMj9EE8CwHYuHLRJ9XXCS9af5s=',
 NAMI:'sha256-QxrtWQA0Mzo02XyuxD/VCTfrt92jnJ8xaXE/D8LXvSw=',
 NAMS:'sha256-c/k9K/yRxaWccCg8AHvbXfR1dvXss7FBtR049JFIuMo=',
 NAMSW:'sha256-7KNPudYRpQG0e1RrwRjY7E6Otps1CnrVaOw9euplDKA=',
 NARA:'sha256-JzxviTTctLdKCjPR1PF7BjirS/84VNLGoPZuAAP5Cx4=',
 NASC:'sha256-Lscj5LdoCysIVYeWW/ar77G8tiHnDVyuS+04vb3K5XY=',
 NATL:'sha256-HaHHnVVknaMvrfBUD4iPsa7TUTPJqiT7tRU3qd4Pllc=',
 NATR:'sha256-/990uU2ycZlb1PwbqApvHjQhQx/Wnu1G+IJDrNPjXYM=',
 NAVI:'sha256-jEzLVHKv5peYc6oc8Vy/2CxC7H9nd3zbcGr5Zb4IxZU=',
 NAVN:'sha256-UWQW4i2s7DbI9/gf3x5uZJGvuuV+E2KpOtTWVYAybkQ=',
 NBBK:'sha256-EEBY3KiQIxfcJWmJAVBTpVVZlgJQZPv105MrUR2bQfU=',
 NBHC:'sha256-vHJZttaRgxBkL5h4whRr/qQWEZwH2Lt51Fndp6AGmUs=',
 NBIS:'sha256-oyM2Q4pZ+HLMvH+MMHwTBdiag82DauSMhBTQSK9WEZo=',
 NBIX:'sha256-Qnasp0nimesd0upw1FP1bVU2YF+7BhG5zRLoiKQDqTw=',
 NBR:'sha256-2SWGpbTA0XcDB1vqkaizQKgDNdaNzbt7H0XmE3l5fjE=',
 NBTB:'sha256-c1BF7BUkrFuj4IEWFh1xPfZNWOZzcbHi2vYJAZmG6X8=',
 NC:'sha256-YwOYY1Obl5+eIvlzQBXcbTQV0oaDEmT4LyjSR0Tk6xo=',
 NCI:'sha256-t/SIJnk8C/aC7VbCh6rPe5qt7Ny/9glYLrQ8vQm015g=',
 NCMI:'sha256-pUtbX0vC8fLD4Eb/wNZqENlk6IB0eW4xQYsCgVCvbLg=',
 NCNO:'sha256-n6KmyKrZ8zYZXB2psfvyoNXGqMBL3OiuLmJG5wmCQ00=',
 NCRA:'sha256-9EXFUfB/RR6UsP7nre7q2Hqs63RoZKcO0ANbFbHh+to=',
 NCRRP:'sha256-NDoaCggVXfNwPECJQIcGN602cpWivhgSzFk4CgH650s=',
 NCSYF:'sha256-fd+UP36gYviDxpmftjvUXqmfuZ1+MQ6Oj2p01/BuAj8=',
 NCT:'sha256-bZgUIc81VrohnIpbsas1uiDIEU9aCTM010KosXoNIJk=',
 NDLS:'sha256-4EksTfsb1jHHVw/kkdHVBptKEIcJneSyJ5Rdw5XJj3M=',
 NDSN:'sha256-OFTi4g4oqlPRcse5aKkXpW9+H2lUBfq8bDSQVdTPvco=',
 NE:'sha256-H3eStNca93ecGc7xRcPbtb6XlG/7uOauVNqcki6iqPk=',
 NEM:'sha256-034XXi8dGYy/4kxkw3Em6zG/sOHeceul7e7nlPLQ2cM=',
 NEMCL:'sha256-mG6/e+mKMM7AiKrDtBDN6FvLFomtUKj6FngamzsKtaQ=',
 NEN:'sha256-mV+pyX/HdRzNkRlgS9ix4Ybex4TGGQOhLaqC+YGTiz4=',
 NEOG:'sha256-H0hdUt6XIRcNHVuRh8CXGJKK+n5h6LNDsblGRc6aQkw=',
 NEOV:'sha256-1t9YmWDPX8WWbfRiyy+O9JziRQW2pm0c1Kf/OGuwsgI=',
 NEOVW:'sha256-vQo5IXPDl/hwp5yNLpJGea7UqqYOcXUdDCQoAvXFstA=',
 NEPH:'sha256-zdXz1Ub3qnUtTkX9sdIL8c3LFols2A70KIbaBF+1amI=',
 NET:'sha256-gAogTl1KT5UXvaAGWmU/1Tm8e+my3my46bHr6zPED7U=',
 NEU:'sha256-Pa4mZXnvs7jT1rV7p+9qJl/MiiDFWcHS+JJznFg1U8o=',
 NEWT:'sha256-QtLBBHOc8ArMGA6yVlQjXOBJ62x0TpCXIC5rHobc1O4=',
 NEWTG:'sha256-yvs/0dzLe/RU/xBmLGYnRWFa358+gDa8PpXNzggyBHg=',
 NEWTH:'sha256-zhueOuhQL98cR3m7brM/AKMc/pAC3gNQ1GIiApiUYOM=',
 NEWTI:'sha256-2S2/FelPWDzXS1t8ey0GAfFqF9pPEvVOqIVbk2a5CV4=',
 NEWTO:'sha256-4pSbMmBvD9sPB1ooe0NRHj+VCFRGaCDEcp7mPOy3Ah0=',
 NEWTP:'sha256-8Eg5NlE3LUJGQNmTuYfCY3lTyS8BjGctOzeGd1SgJng=',
 NEXT:'sha256-YRSz14OmWiBOOvbod1LQdt9t601V38qLwSjPHM9gN2E=',
 NFE:'sha256-d8bQKvkWq1OAKjG6NQHnXpciz6HVr36/BqhEVXbHcUs=',
 NFEGP:'sha256-z7izAF6B9tq+dRHkpbSRqSG1THN5HMWhUmeJ1t85Kk0=',
 NFG:'sha256-Rk+tqX+KOEPv3ALDo8zAFqot95O4QtfFPqU8+ACWaHw=',
 NFLX:'sha256-xt2jy94jtwl8Lnnu5Ixhj+/AQokWYw91M/fbTI+n/A4=',
 NGL:'sha256-1nU8kwOQvWgJyp+VJKqGAa0TbeE30U+z+Hk+cc0CHDw=',
 NGS:'sha256-Ggu2lOSNLKozZtNUqoAYc2IyhHFlVYkNaQzlW51lldg=',
 NGVC:'sha256-8FWCeF65A5F6+au0Ew8JG0ld6eiowmUuokYSZBBZfPw=',
 NGVT:'sha256-7dlKo4adWnkaY8fERRB9BP411yG358XxIoSU3l208SI=',
 NHC:'sha256-uYrmr5itZx+TTZmu2UxY1TI32WhjWSYqcmLJ2hUiHLU=',
 NHI:'sha256-X/pdSPALKwwJs3JDQvciODHwMnFOP6lMSdRRQ2AqfZI=',
 NHP:'sha256-SSC2vhPwyu3vTBDyP3JZ/4rZ94EZ7Yd5HNOLmBrS6vc=',
 NHTC:'sha256-d8+L7JTGQ0AYREPuXMEJf57jyn8KQbdkSqgLJWY0ev0=',
 NI:'sha256-2e70Zq7zyB2YOr9HvBv0bHb86rYt5ihbypnlkBFs5Zo=',
 NIC:'sha256-rRhhI0Ll6Wvx7ZUEEVV9gzaqKK781m1nyc44lWccDr8=',
 NICE:'sha256-2fNng8mnVAXKJa7STbUuILeTCAUV35bfkk8PT4JCQNQ=',
 NICH:'sha256-gHEaO/I7kTQxGhVHnu+lypxF/9pd5dpMJANHuWcFX7Y=',
 NINE:'sha256-Q4BTTYdIRejN6mscjh40+rQHD+PhZl9DUlURPWNAbWc=',
 NIQ:'sha256-ZN5rwfzWou14NREZ9gfun89gchabaG9ehSleYfIcWKE=',
 NIVF:'sha256-ivGTHAcNL91g5q5wcAzHzOY/Lp1hBTPlZtNz7CL/qNI=',
 NIVFW:'sha256-XS8kcdHK6qHlqS+dyQ9iMD2/UT5ATWlq8ocb9PuATPc=',
 NIXX:'sha256-W+zktkPfMLgmK1OLR0LT5zk5TGbQM48TX6xMqB1GAvU=',
 NJR:'sha256-AeiPOXisD2vPjEWjpvorzOn1cReEejARFdvjd6EzJSE=',
 NKE:'sha256-/feSCVB9/6coFhHN1TIPQ1w9umhg+crcTLbZxgEajhg=',
 NKSH:'sha256-yLBGGFWYFPywroJEss7NSk7bOhiUUsUcHZ6mhQ5rjLo=',
 NKTR:'sha256-Cb9CAhGG96Li2d0Kn7qGiIXDtk1seN+ihfD4XJD0DNI=',
 NL:'sha256-zJ6FwdJp2noXDfqOhEodOEFeZMcWnyHq/VB8WlzUCZU=',
 NLCP:'sha256-MUqXrGoBJiUsA4BDH+shy7xEU++yK4LjEhDUgCybzHE=',
 NLOP:'sha256-jUSVugSSdYRDDTyN1pjBxvMx9J6Ufs9WHzGew1HQICs=',
 NMAX:'sha256-7qrarY9J/zHqa9bSGranvGQfjADBg0O2xSySYday5pw=',
 NMIH:'sha256-WHfhekMcy4G+In7U6+gIiExlyc6/3LODeNfl/EuMuec=',
 NMM:'sha256-xYzaHTrABu5pOhaLSjs2DUUbuhKFGDR8P/DuMsnNyyA=',
 NMPGY:'sha256-KHJ73YiasmdTj9jy0vuO6r0rS4Haip/maqFVIsdTNZc=',
 NMPRY:'sha256-2wGnxSl9mW75aWCsmKEkcAk37wciNiYrj3beEqvXRgk=',
 NMRK:'sha256-MrMZquJF+G0V2v6GDiqUon++OwPnLxjMuUAj1Sskm5w=',
 NMTC:'sha256-SErJGfqf9TSre4CFMk/1YqSpSWdgaNWaQAYJUfeJe+4=',
 NN:'sha256-TS454EYMfw8pGyNjApLsGvCrqBD+iX/KkmQlDq/HpCs=',
 NNBR:'sha256-JK2vpJ2hebYnaFLBBCzFk6EVBE3ef290XbilV2fTG6A=',
 NNDM:'sha256-0HQ1afzW6JK2JZMrYe1VcTiku8kTTnpqg0POc7M8OfY=',
 NNN:'sha256-TT7OPkUBeyix+tHpu6Bmobk8WMjNx+GXtCrgWhR85m0=',
 NNOX:'sha256-QhVRxtww8RpAiiFvrmfBTkR4+jmN91iMbVkStvD9OOY=',
 NNUP:'sha256-okWWnfZ3MbirNm/vHH8iDx0H4/bP1DdnFPlU6SUspLM=',
 NOBH:'sha256-07SqYbch0cQvfzB8ExPHRllaVCxRuTpdTMWzb0KAg/I=',
 NOC:'sha256-EBca1GKNPJmlDPFWd0vT3IG0gYwR+LmeDah0c/hFJ8Q=',
 NODK:'sha256-eX0L/5LvvyDmQ+jMqU0fF1VfP17vcN6WB0RtLstZOaQ=',
 NOG:'sha256-r0leAxDanmcvCM2JZHrRUBp5KAycg5SEjir+O0UmpfI=',
 NOTE:'sha256-YW/uyecIcoxIOVb2T0Aiux4oJFKW/c/y58q3m7Q5lgI=',
 NOTEW:'sha256-bRnJAfxrYy4NVVHIh9ZlquuSRA4/yO3xwZntGW8Ua9o=',
 NOV:'sha256-NLoTxG9mMQmseBsklXaxhgUe7+MbJQVRPBDycisyF3Y=',
 NOVT:'sha256-TK8MrDpHXFLQU+Sd1hYxNbZzc2FKJfKNw/WOFZ1OoG8=',
 NOVTU:'sha256-wXMqTGAaAlOxT5Ie39xbj5OXtN4WpKjEblsyDw+317g=',
 NOW:'sha256-dAmbtyhLm1LbEfS8osZqq7DD644Ba+mK0iNdyCGkKlA=',
 NPB:'sha256-u5wmrOKE0kyi3WSEA/UmCeQFTXpDDdF0iXwvMaf8Bdk=',
 NPCE:'sha256-CuHmNcRoDGfKoTbZgdzUy5W/ZRuSkzA3YBpybjV7xA4=',
 NPHC:'sha256-M3k0Is5+7oYjXiHxKxFLz4jZod4VJrSLWMSDkEwIwXY=',
 NPK:'sha256-mstXXs4zQxbdViIdclTgJG6oUvB7nXJNA2YPjOAEqk4=',
 NPKI:'sha256-dP+PIiFG+UatRaS7GHAHE0wPN5mewpv2UU4HMLGspqI=',
 NPLY:'sha256-AMNwGQ5/xRc1SDS43pe+yKtpAidpNDOd1cLn2NDO+CI=',
 NPT:'sha256-2Ygf9XtNsJwDSxTpxRzpv41W1Ie8Ocnmu8k7/uTKUv8=',
 NRC:'sha256-apsOcQ7tnVi7UwKginAn7dymIJF1UvwMdlqPTB39ZT0=',
 NRDS:'sha256-0YISmCbsH1/RMHBprHUYc4uUN2a//l7AOw950mw+QGs=',
 NRDY:'sha256-miyxsI12k3Wm0KWGpsqILCzyhanp3R8Gguf3vXoKA6s=',
 NRG:'sha256-5Thx0r09A2IAEFBAXzMuR2JkTN1lOe6DLkeFaJY5oCo=',
 NRGV:'sha256-z0f7PBWm+Iiyo/fHLdTYMdnwf6dPv8tyJnGCjFPWaUo=',
 NRIS:'sha256-T3zfuBwZcElRdzgOYh39LJQoqJ2TQfiKBj6dGL0jr04=',
 NRIX:'sha256-bQYtXixgnBJ8dYE5aFM6gf3um24anVbBPyb0x5KNsek=',
 NROM:'sha256-Cgc9XJsdNkLKmn3tC9tvcqBgm7bH2XIvjs6jOJRCAn4=',
 NRT:'sha256-w41JILS9RUS8xKMEbfQ2pDT3UAv+puRf8c4Hf0op3yY=',
 NRUC:'sha256-frASOvyU+aeGxAJZbaXRLAcSUrIQ+H4jLy3AKcwl1o4=',
 NRXP:'sha256-iduRqDNUzMa/qP1YwvRWMUKVfdzTLbhcfItv9X8EVug=',
 NRXS:'sha256-0bMlQC8y6v8tk6Na9j0ixdlsPPIpRauYXAqnbEdByPs=',
 NSC:'sha256-WA0HLMK4vW86fSeidTSyT5Y6afoxAn+3IPv4vmDGTNI=',
 NSIT:'sha256-ugoaYON6U1Sh/2NUyjADc5J1uYa66EvGSfzlUhnzpCM=',
 NSP:'sha256-/Vgx5TLWLZULBsIfHvV49gN2hrE2yh9Q8u9B/5cbAvQ=',
 NSPR:'sha256-2u2kygeEmJhzyOvIDq28qlReK7Yo8VoyCKwT6YNhjso=',
 NSSC:'sha256-L286jXXalCrRvMGZzwYjAs2iJa3e4g+wr2f4vr/lEHA=',
 NSYS:'sha256-895j6gJkVk5oQviZgKa2JlB4SIWfr2588qskU4ZINzc=',
 NTAP:'sha256-pIE8P1csOLaOEW96MH2jP0cWqKaVmTmhtxO2Ay9YwoA=',
 NTCS:'sha256-UYThXtEgyOjj+nTY7W3RTfq6k2c2EFs7xAEUIl0uzqA=',
 NTCT:'sha256-q/Oc56B8ufpQlLwzt4s8XR38oB1rVPstUi1h+f0D39Q=',
 NTGR:'sha256-t2608AOX1oZP9YMw4e4ySBzEZhsroSC6DIZi7TxJBZg=',
 NTIC:'sha256-fqk2+qznaRwPJ6AaDPK+p9KwKSka5g3W8LRAu7wCxh0=',
 NTLA:'sha256-GnLNg1mbBaJxZSd2HJV32jo7Gfi7TV/pNsLJx/j/MG4=',
 NTNX:'sha256-ViyaHgWTaPjcb/utpPxbjb0P8eJDD1x8fchLMOYY7GU=',
 NTPIF:'sha256-BRegsvtW0zwgWkKZlfoIYJ6AYicYGunOk3+TciS7uGI=',
 NTRA:'sha256-IJshXc9R/3sMTlxXQiNFrH6EB5MT4d7eERyh+PYGKoI=',
 NTRB:'sha256-o7qJR0rNjGDEsqqBuTdJ4dhwFuVjmfDZzTsV2R+OQbQ=',
 NTRP:'sha256-Vfd28KVr03A6kd+CljPy/DnbmB6PAEmhXJtXcvbLCm0=',
 NTRS:'sha256-z2lIELkmu+RDAPomh5T7d0AaXfld3QnwTFQqx1SNKb0=',
 NTRSO:'sha256-T1UJT59M6R4jLUTwUee7agt4fYKxXpIiXJP4dyKCGSY=',
 NTSK:'sha256-u9DxCGrLPa20ue1I2V8nsSQZPXy1F3yOjYheacNolv0=',
 NTST:'sha256-7WFF0Es6wvf5QOQl2AbO4YAfNt0f+dE8Rl6dLyjtxHs=',
 NTWK:'sha256-l0uBv4iUWgfa/kmamH43oJMF2MJgVOiPVIEb7zAMOqs=',
 NUAI:'sha256-sVZEN3sUhivAVa8V5dm+tHMXL/kqcN7WWuhzBXmj4l8=',
 NUAIW:'sha256-XkY1naRln7QuctFFDyhmm4MsXeW6QeChMLiXYM6/328=',
 NUE:'sha256-GHnwwvf7BC0C5wO55bdJYpu9KDX8PtYAx0UynlNcQtk=',
 NUS:'sha256-HZAZIa46dHeeLXWw+Quvn0ObP9npoHN4lfl/WilNNR0=',
 NUTX:'sha256-A6blE/R3dfwptSNWc6uxJ5kctn6kWrHEHRQB/N4dEao=',
 NUVB:'sha256-yvj69PV134AmDrLMfGzATbFO2YeN1U7yb7IMf8j2cRE=',
 NUVR:'sha256-14bv0SLl+OKsFoubp9mYvWO112MaYqMSwu2E/ojrHYM=',
 NUWE:'sha256-rlNxjYTUQCpXwLs2ZLBVBqsKnQ9n95yVuX27h//mXBM=',
 NVAX:'sha256-XkF2R2Tfg9MF9dY7a2Nowvn9pApgECzW3w4d1tZdddE=',
 NVCR:'sha256-gz37ecFUdAGlBEss3WouPk66ZvtuJFCBtZz4cfdHxrY=',
 NVDA:'sha256-Js/G90/oGkqkuIVSJ+WhSOiVH1HQD0XkBcjkOFboBiE=',
 NVEC:'sha256-yUTLo3Pn8K4ZgNmzwnOwLT6dk8ZEBTxf9p/I+wRcKsg=',
 NVMI:'sha256-5TyBWlbngE/c+9QVx/NVUmKlc32UNF/IqrEpTdF7MN0=',
 NVR:'sha256-LBGNqL+PoQwxlMlG3vYyT187OCku5wa7bxwOo6t12ug=',
 NVRI:'sha256-u7zl/b5RC3uaY0QQIVJdtROBXO8YdPIYJj4TIiUpVNk=',
 NVST:'sha256-LMXsxv2w2AdUQ06DtJhU9EbrNYWnQ4RpqYxoAqWMv4M=',
 NVT:'sha256-pW3P5B8BNFnsFppG/aUuqXVGywN0XQXLuVTC+2DpTPw=',
 NVTS:'sha256-MQ3AoKPthNKHl4f+D7BpqYhu1lszQe+AkETFYm+HMGs=',
 NVVE:'sha256-ED/LDOt+UTZejlyDIbQqngYDlLayMYJd4IZzRIXNxOs=',
 NWBI:'sha256-gNAshtMkzxY/bQ5hthdSWROSibjt6otuJhMhZo2EU1I=',
 NWBO:'sha256-Db6tqtf9xOJq8E+J/KSFaBGNwxF6e5JTe0jufk72/Uk=',
 NWFL:'sha256-EgutOAjQHQJTG/Vy1hvT+kb+9n8R2n45G7dFJxbdrxs=',
 NWL:'sha256-aOChuMtnjM/wL8aRDlJKMquoTMOU11TC67g5aBCHEn8=',
 NWOEF:'sha256-izr0W3QjlliwoTwXu6x9bbbB4UoiAN7xkETxnLeKxUQ=',
 NWS:'sha256-uxWaxuuVSQdQdTluf5HZWA4U4yxulweXVjwCWROIvTI=',
 NWSA:'sha256-+9ltNKNEhLWaMjLu//lFNSoHSPyqIISclenSN7v8m8M=',
 NWSLL:'sha256-TPVOMhM3hCeDS4p60C/EFPpOIQbHJpt1BbIO0LJ40Ro=',
 NWTG:'sha256-Jy3EdRhPaq4CCPOPSECERs6WRxjTJcraqiUKxshrE9Y=',
 NXB:'sha256-fzSSnDyfZOyFvylvhHAcG7QsL2ZqaniHGFn63QEoXbg=',
 NXDR:'sha256-KtuIr+ZPejmLJ5XN69EHQ425cXi+kyDbEjC/IfsNmmo=',
 NXDT:'sha256-ubvhxUU2Vl0VljrUvjrbhf3yqZSayDyfgACCD8EMlIk=',
 NXGL:'sha256-FaBErznX1+dglGwO6akZFO9DHrd11g3FEj9S0Tblb1c=',
 NXGLW:'sha256-krIby7zIgoVQJuyxWABCTgIjGXS8O2d/YSxlnI3HXT8=',
 NXH:'sha256-By4pYecgqOd+XhCnSdg3ixrTUSUoby7NkwsyJUjOvzM=',
 NXL:'sha256-BS8KzQ7iFzosdIoiIvwEpQm3ea334Iz9n80J3f2UGcY=',
 NXMH:'sha256-xqG7EFKltQ5t1zXZigQ3946jfbbFpvgUf33ajzhjgXg=',
 NXNT:'sha256-uzjVEb3bUPV9WdjI42ap3qvE1MzaIztZWZsaF7UpG90=',
 NXNVW:'sha256-21XO91omvpGMPzopbsz2RQt/LGqgYBnUY1SLVA7GdA8=',
 NXPI:'sha256-luBd3G+gO0KUB34zH/hOdBa0cZ8R6/2jjy58rkuN/2w=',
 NXRT:'sha256-ao7QkbZGwebP7c+/Va4ctY01lvYErSCmTr/WAABvVtU=',
 NXST:'sha256-ILMkmWF9HzRsAfCIgBIP881PYULe0il+HH5BPjiWiPg=',
 NXT:'sha256-2AhnWBjymbFE+QTlEO/3Nut8G12ojv2nB+CUo1nbuls=',
 NXXT:'sha256-stI8VeLfclpImix+aQBwuqZ93E1BmiB7kKxLlwvm6Qg=',
 NYT:'sha256-swQTj8B/7YdThZHhWM7tcezvgAxz3m/zMeHf+VkY85E=',
 O:'sha256-eF82s5ZAa+Lgkn7cSSMsIWBPAeJ0YfR8rb5WbSe5pqg=',
 OABI:'sha256-TPsDj3wI6+C98BTx/p8bJu3i8eIj2hTaFhKrUkS781E=',
 OABIW:'sha256-0kXDNpnSQGB4U8iyvXvsoGDfdjR4hzId+l0bYiJIocI=',
 OBAI:'sha256-htSn+uW0JrePAwUyi5hVesagOjYX02L6B1PVPzaOdEM=',
 OBIO:'sha256-SjDK+IdJnCu0sClNTN+JvEfQvDg59b6s7xbQW7PlKho=',
 OBK:'sha256-cGPJpNfZSoNWmV+UZOS6EIkxfm3tD3Sk141HzQQYxMM=',
 OBMT:'sha256-rg56GTrpoGFi7owOZkGEKoV4A2UCjr86GLbo6haQ6A4=',
 OBT:'sha256-KQXvLyrbwsfmH4BmB43BnW8jYZZoXfRxEx7mBBtjyhI=',
 OC:'sha256-Nmlga8TzcE1SBlp2jL+FF+GYzzAvH5mVCndTfRwvhIM=',
 OCFC:'sha256-+rr+UcAj+PgdfxmHEOugwPxlYZ9kZQoQ6/F8iYIgGHs=',
 OCG:'sha256-FHPR/tls/RsJ3/gT7qDfKLSrNHifDBjBcLTywKz/mwg=',
 OCGN:'sha256-kzVzE2F6jJuE4pGei2hRghuG2OwDEGLpQqMAkueyxLM=',
 OCTLF:'sha256-64qEzLMERdZNubOwuXjYZmH/NY6y00QMMYwLzLMGuTM=',
 OCTV:'sha256-RnYJdQ9CGAL9FPiPTzZW6vpmgB0nsl7CT/5TLa7jVEM=',
 OCUL:'sha256-eYF6Cq3VJPr2TnEhUltapCRotXWHtdkREWGBhGdlVUM=',
 ODRS:'sha256-HqhdGMI9JqrPQbKTKsO7zlsdd8bnL749eUnBq3epGSQ=',
 ODTX:'sha256-e9WRIJmlmz0zqjSMOmWtkJ+RicEucdoXAVkzMf30F4s=',
 ODYS:'sha256-NQN1ghPDZ35asHdafZ8Tmpq2JQ6jW1b3KPBXEaq62Hc=',
 OEC:'sha256-NoGgvCT54DK5yrKF4zNR24Rfhehf1YAtqdGJRa67k9k=',
 OESX:'sha256-b4sQDya+IPl3xS2yZhyq+eir2dsJZ+0taH2lCtD+kPw=',
 OFAL:'sha256-tjtqWAB2wwtUqNr/KpRlX4/Rjl06XN0Rq+5r+dc0XLo=',
 OFG:'sha256-qeRWKCvY88Reu4nxZdi+A5xV3+JhaElLzQMJZ+1NWX4=',
 OFIX:'sha256-/4ostEbmK+qBNgJNI2SdjKaVR4CraYyq3OqBK52qrpE=',
 OFLX:'sha256-WzETRPPh1oyzDUEQvMyTiir3vmz/WKbnF0fWWmyrdqM=',
 OFRM:'sha256-fMLWkmr2bO6CcZytbsR8S1YWs3HeWXp2N5mtwY/wUi0=',
 OGCP:'sha256-ADvVBvdp54m/uwAzsMRqj3BTceH9psAiJbeuwNOdn+Q=',
 OGN:'sha256-7Cs/Oqm6DSfoHu7Sbmfdhlq/RJBhYo2nxFFnRuOeUUA=',
 OHI:'sha256-vEvHlCyTPXyOAUDxgSf/lBuw1d8kbsWZPKVdAJyc8Ss=',
 OI:'sha256-xooOA/lbZiBfu7rk1fia5Llo7R/jOisi6r+WCUoK+ZE=',
 OII:'sha256-C09IuGzuOmXGJ42e9fcxNlMbFKFMKpCq4ckQjVfON9I=',
 OIS:'sha256-jdZsci1w3rFhMMTsdmexFcYj+TCSfblNxQspKfZOY5Q=',
 OKE:'sha256-F4oMPnumFh9Y746SfTYvedEfWe3acj0UqSSz1f4/0u0=',
 OKMN:'sha256-vGTudgBg0PunMbGikJLJcFvHBaB4Bg09z6pcdD/Rhkc=',
 OKTA:'sha256-VS608G7noW/SQ63VAoAwVw0L9EmyQnrHNKiAkzdmxk8=',
 OLB:'sha256-5G/yDLwVee8HxSPvcuxC+ljeWlx4ZUqcs0+q9+PGXzc=',
 OLED:'sha256-0hYR6GU805bf/W6OoMDKspHV5c+Oqo2eHlhOnMfYj9Y=',
 OLLI:'sha256-j2xufauTTmQkyiHhhjONr3fKl0YjizRVGFbqEU9kXjg=',
 OLN:'sha256-D1lhIELA8h/0xRLXJve6wiie+24TF4HAiuA7NmUHO6s=',
 OLOX:'sha256-XbDMI/U1CJJCHYvl2/AXLXYLW77N11fBSCWCUZ+y2D0=',
 OM:'sha256-HHbvucKcDBkbOcLvEurN8LbzGiiYbF8J31RDG/0N6Uo=',
 OMC:'sha256-G4szxBgyZFQEI4BPryr1xGLm0gYATk8Q4xPJe9ZOgOs=',
 OMCL:'sha256-VlVduOfwMtdPuBcQ4lQBBICEOTWKA9KtU7snOXNADo0=',
 OMDA:'sha256-xWYuxUvnCdhWoZ77dMbT3aWAmbfIQ/TIN9U2FXFnYx0=',
 OMQS:'sha256-0Kb8WcnauIkvZ1ddJfmvb/h96Z8obBq1u1hYiozSPmc=',
 OMTK:'sha256-terIn7O5Gs8lRmWhGL991IuL0WMZTk5ESXnENheA1sU=',
 ON:'sha256-66twSNUbKeh7O+ZNLqN0m3LxA3Wo+cOkOpjGaq1CLIk=',
 ONAR:'sha256-DjceVDPjZb1CCONGhAnxLRU+fjReKzIRi70Wn7axxNI=',
 ONB:'sha256-xht+KVDEZxVQKPQDrVcf+CkqdFp+mTM1+IrZvwTjU7Q=',
 ONBPO:'sha256-FCXGbJI1VllAJ8Bjc2bagXkGjOeIfdmc1Ay8se31LGM=',
 ONBPP:'sha256-4nNhNx5/kzjUOm7s7SCwHrsbrY/UFvyJbixFKcQ/MEw=',
 ONC:'sha256-yjOlUmKh4Pn9XxVP5rHnc7GxPV+u4cfBPPnIB3HhZKk=',
 ONCO:'sha256-Ux3jsrzYD8xhDRnzqaUnUKzSAKIkcZZgMtiSHmWFYE8=',
 ONDS:'sha256-nk3nbDZXvcl3ftJgnqA0FXfZJC1e8N+aFzHwpsZUVhw=',
 ONEG:'sha256-qV2tPvaP4WaY263Al3UJWCOun4i+Z3XF2TFH0YeJ6K0=',
 ONEI:'sha256-ZlxdYeLwp1KvfpnthrtgMIz2/ZRGhGWbhAMZlpE/vpY=',
 ONEW:'sha256-xEEx286/ri4bmbHaAMlz9Xa8W5NYLksWZFdNDnccv9w=',
 ONFO:'sha256-XdqAmRjvfYA3dKergoZxIEDJ/WLLSl6S3IaftSeXQ0k=',
 ONFOP:'sha256-lZ8L4195394yYONMeXktFsYi7KOHlX1UNAFMWNQKMyU=',
 ONFOW:'sha256-JFQj7CccEQXg1aOAaZKBJMM4CHBf9FitqHZRO2Q34/Q=',
 ONMD:'sha256-l64JZjS0wCD6CsVlv/abAEe249n0j7P7d5MBJWHk6Ns=',
 ONMDW:'sha256-TJvuGP9lmtS2X+333JZWfulgH0B/yVAsTZE0+MiX27w=',
 ONT:'sha256-sRielqTVyRcUiqvHn7yaiwvfNwScHW+QKeC9/2I74vY=',
 ONTO:'sha256-sfcjUxmevRa3vl5AZxPqn377fQxspxo6zJZBhyndEaY=',
 OPAD:'sha256-IdSkBq7qEegTGhhQfraV5L5KUQKqtowrS1MNBxYi8xw=',
 OPAL:'sha256-GBq8lP+PyKQtDBnZojQ+1uwn1NzBZswJBErT1Gbf3Oo=',
 OPBK:'sha256-6zRwnG+jcla5V9SwcJaBzg8DwdGtYXej3ag5/1coHqY=',
 OPCH:'sha256-wmhWMFJF3vgh15q2t1IU/Ru+LaVxz0RpjCwdvXYDrog=',
 OPEN:'sha256-cgLGbaTXVdIS2p95E0stEIDv4+mNaMh+SFHqiqMnLBg=',
 OPFI:'sha256-AHa8hJPJGraeAnhjvchhohKAHCDZizlGi81P3CIO0BA=',
 OPHC:'sha256-cI53XUEzMFP9ECFDMrVZe6nCuH2OsTsBDmNr2kvMp/s=',
 OPK:'sha256-RU4i+NDn3i4iw13NuC2hp5d3pygyg7js1wRMVcpp1Co=',
 OPLN:'sha256-uDY+35IOCDyO/vEF5lTC9wL5AMJTd035ucFo444Upio=',
 OPRT:'sha256-rxWDCXij3uv0KldI1O0Pv3LMesATo/iT3AQJQupQmvU=',
 OPRX:'sha256-XDefHiioOYLtPKDbZzi1Z0S4RtvsrEYfxGSrL702Hr0=',
 OPTT:'sha256-JRcLOy1Ia+ZM0BuyeKnBXT6wjZ2tXsiEAWYQnsKdszs=',
 OPTU:'sha256-gmqFd8LzbzQYTNv1Llc6OVh1muLQnY2ApsErbiPOOQs=',
 OPTX:'sha256-TyMXvfCcuSgyBMtfktBhhPrz18fOZjUMWiroFOlHa+M=',
 OPTXW:'sha256-IA07mTA5r5P/YMDcFZa5zvu+lFBou+EN+O2iqA7+GSY=',
 OPXS:'sha256-1INCjh9JhmotL8ifscotAGus3JjsMGAfHkAOfrD/UdA=',
 ORCL:'sha256-OtMH3ZpaFLqeFHWuIOsvjcx5fW4OeO37rz7q7Mhh2M0=',
 ORGO:'sha256-5mKqng1PokJjtyWjJ4pZKXxUwcK1DZk/9WpdmEAtGW8=',
 ORI:'sha256-n4HHq7XXO/Tyvb/WvFhLqQAowjFMD30oH8NYF4+wPYo=',
 ORIB:'sha256-M35NQRj6MoFZ9ltF5ox43ngrV+XKtPQcJz4Smxn8dz0=',
 ORISF:'sha256-wiH/LSQdFd6+rVOQTxZzpIeaq3N++Tbj7+pUgkWV8jc=',
 ORLY:'sha256-bnGeigMQ6T9MG54DlNTJcdEzeVyPpCwYsYlyOS/BnDo=',
 ORN:'sha256-OTao20fdx9RH4Rrv/OL6HwhvEEMLSzO9xN7F9FzIOcU=',
 ORRF:'sha256-djFTIZpSJbtEz+M0aVifc6j+6vPQbUB2cjHQLkqbwUA=',
 OSBC:'sha256-pIfVpCXlF5XQaIoLd8J9/hSr6lhdbwCbpLyTkUcy/NA=',
 OSCR:'sha256-Y4GtiKrd94x3qGXgJwbXOVJspTRpBkRcxJm8sOsK0Qk=',
 OSK:'sha256-vbnHhj5g020s47mAv80HWMein0OljYs+UPam/FP3Lyg=',
 OSPN:'sha256-l3d0MfCRmzvItC/W/G48t5c3RWXouQkzpOd0RRBmxns=',
 OSRH:'sha256-4Cl+82Jj41IyORTkjiewm5XZBawHNqS2+DFiCN/lJD0=',
 OSRHW:'sha256-JUWMxTO+QABD3Y2yH2C/SdtfEG7ekjTH7m84nxEWQhg=',
 OSS:'sha256-FuBwOgBx/MxIN2MFWyERVjqi/mS58o/ofLHZfJ6m7og=',
 OST:'sha256-DZZdlUa8bIA1T7u+o0VQNhdj4iNhDRUhtVy++uroqpc=',
 OSUR:'sha256-DGGrkvuLMdHM0URHGSgmx+x0UM78JDaQwp9Phadh9kU=',
 OSW:'sha256-L+VTIsruk3WAHa63RdkkfgbvvWKcawIAlmveHzd3Tp8=',
 OTEX:'sha256-3uiuHz1mpkoXasVRL17HJ/nCh0eqbc4bhwf2j9jUGC0=',
 OTIS:'sha256-UNrRpZGA0geaSDG0sxR9B06h+x2AhUzJtIv0BG3knFY=',
 OTTR:'sha256-6DnXs2H7IhhpIrY4fjVhjLiY5kocyWDum73XVke1ANg=',
 OUST:'sha256-mVw6qLBsULk04W7bEdmzCjOyULcTRYcHXcqrdQBvcGs=',
 OUT:'sha256-YB8kqlZNgE1PLCXwNJqJozn/LnTidhFhQfPTlgmsuEk=',
 OVBC:'sha256-gqY8VR38+GFotCHwoqjhft2iHYroTcjd0rOBDYF1tQg=',
 OVID:'sha256-Humtq4Nl09PCITHcHGiuP7P2/9YzC4M20jPIjyRe7KA=',
 OVLY:'sha256-YsSlkrs91hS1OMrQV4bPYpcdasSUCrDJdo67+iYsQBk=',
 OVV:'sha256-yyZrHVDvLRYB9aH58Ds/+MVcuOCbj9d3Ze99ZEjiseY=',
 OWLT:'sha256-uUk/wzvQcfOmbqQ9r88BJnax+VZhcQ09ANm4jepMjhQ=',
 OXBR:'sha256-cmpq0QnvCmZnMfzelTov/urBbAjzZQwYjsKYVnwOv6U=',
 OXBRW:'sha256-AiXrJ99ssO2MD1tmBBpkwbrZmsisx/m3K0sGmVt87LA=',
 OXM:'sha256-oTjDy0RIQ2RmiItqgxhwRY4nzvDje6NNbfJsN+H3Xtw=',
 OXY:'sha256-C7k7dBj5WA7gDiOHVGibY5haewPab0/9K4LxKT/UD7A=',
 OZ:'sha256-SuWy/kAky3ws24i0HwmhAy6XSxOVaqT+cI2DKMlITkQ=',
 OZSC:'sha256-kJN3FghBpbZTSh3lnWsl4bEzyiX2Fpg6mI0LR9my2YI=',
 OZVN:'sha256-j8iD8XkVtswlDY0Ydo+hGzELby2tDI5DbeqVI1ATcnM=',
 P:'sha256-YRUz3BsjY3dnFV5m3wNIqy4b0rvTHntFqTEQrvWw9Ww=',
 PAA:'sha256-iYRWx5cdZKthpCcyFsNyGfUpierTv3v/UMlN5WsgwKE=',
 PAAI:'sha256-KKtFsQ5u2iN8js9pblrCJVKgMEXJvI6/bEDNwzY5jhg=',
 PAAPU:'sha256-lNZfj0tKIr/WZ5NLUzQYrOu+qrAxyCR1J8z3hYD7E1M=',
 PACB:'sha256-gksRPorC2bf1DMc0Ys1MzNA1RAgSVGTVtvxFzIzUB9U=',
 PACK:'sha256-QOSPYx1UHU+qak/KnlaD9BX+C+bMBOra+1FMjgOwfeM=',
 PACS:'sha256-5OqmEZ11ubAp2R1U12AFkhLjZoUK42Qirb3GWwg0qB0=',
 PAG:'sha256-SNFUng3QRnQIQHEE/xR07QzHOxcNn5aYkrTSv1vdFSk=',
 PAGP:'sha256-dhRnqtzZBBIKcvHoQDk7IjLhNp8R2Xq2grp3GIZV0IU=',
 PAHC:'sha256-U4ik/qc91KMPwNL8yWNu4v10kk3EHH6mJebeNEbN57o=',
 PANL:'sha256-rtwAwiQ3SQtdCSNLnTgVhWBZymKY12lrePpCEYAYMXo=',
 PANW:'sha256-V53bDwiW1JpBnzTIOSEeK40yGS5Kfq4udugmXXdxdWg=',
 PAR:'sha256-uEeBeoNgPdVwvt49PoviJzz0TNS8PYq0OcZ+GL46hlo=',
 PARA:'sha256-u3SesrPrAfBVdS8Tj/G4kADzZQB3069IwMF9fWuYg+M=',
 PARAW:'sha256-8eMOhHRkscE/hDPVCC+fqka7NYCF3G0ylfcfpWlelLI=',
 PARK:'sha256-LPahnzwJ8XrLezdmvLQj3p0QTIhh4/5cqBcBNUn7kTM=',
 PARR:'sha256-6ZD/m5gtK+u1rjTTvYZAGrhheCH/klBFGyZpG8gJgRw=',
 PASW:'sha256-hbJsNGMFLwWxBwX/hc0puKIWKZFIVra3t5XXCMr/Hls=',
 PATH:'sha256-zBAUE0s0QOHtDxnfbITrU550rDGImth5rFJf+mLgYEA=',
 PATK:'sha256-S59lGNAfL8MdQyuhFmwFHwdzKOMhfonruBmAJlSt2pc=',
 PAVM:'sha256-dEAUCWgjqSRe3WF7DZo0Jx89EWd4Jk18YEk9xg03nJA=',
 PAVS:'sha256-Y2PXYgB2Wd68xqz32t6OFKCc+vTEmzn0DO9DGuOeSwM=',
 PAXH:'sha256-+lVMRDVLqB9tX6nM37tKox9kFoQvF9Po02VLGRvZeN4=',
 PAY:'sha256-u6J2GfdFXT15svunUObnOtNv3w34gcMm5PGESg72h14=',
 PAYC:'sha256-pm1b7IViO9ejuMECRNR191CRqMC6VMr2rJLIgAMslzE=',
 PAYD:'sha256-bnNxKcN/dT5P0TvhvHYpWQ6mucG93vWewsvAiTQw7o8=',
 PAYO:'sha256-SCAs23HrDvIpX36BGZLdSNmUUIv/jcR1fXGROocbXTM=',
 PAYS:'sha256-4xdFF2AC+PZxeLUpUfLwO7tOOqrjNbShWqwdy+3DCJQ=',
 PAYX:'sha256-4A4SvMH6d8zmHnAN/vIXCV8fJmxe5w1OaPZpcUeB/9I=',
 PB:'sha256-emNLzHpfx5jZTvsX9RLCe0z7yWs09V/YFKbzJiR/9dg=',
 PBAM:'sha256-yRTIQhMrSqF6HinN5TtgurzYOxaryhItnbihqzMHvg4=',
 PBF:'sha256-oGqObGNezYO0pcRsQU98egIeMflXMG3d8n3ylu9gAt0=',
 PBFS:'sha256-v4eLEOMOLkI9L606UC2e2SW6d5bJADZDg88wxxqwdZo=',
 PBH:'sha256-IN+D0fpZedDqZ6X5AQjf9Bl72QZiN3rxj/Mo7AK9B6g=',
 PBHC:'sha256-/he7Z95gSU9DjHFOKf3owczhkGmRWPcllmIYl5Awx6Q=',
 PBI:'sha256-PudKKs+nOpScWKhESsrgDGJK73nO/qICTWt/9ts0Y8E=',
 PBSV:'sha256-+QuJf5aLqdOsjCs9T3gfBWfYyqz9SMJ5PmhIMwPMfgE=',
 PBYI:'sha256-KwpeyNIVi4+CPLHEcwl79KmJmkYP8Ai2FrNymItgZsQ=',
 PCAR:'sha256-sZ1VDUtEkKrdmPKmchooXM6TuZMgY+3Hg9prpoly1k0=',
 PCB:'sha256-JShNc4p+4JbGB9JI0xNskcC22uh/BzugkM1I8abJJME=',
 PCOR:'sha256-SJ4CZp8AQLLVOLJMUgyW/JMoLiiVpNCGhbWEQOP5yaw=',
 PCSV:'sha256-E4q1V22Jghz58SRidJEzNsc1+7MMePiXpJulCkvxQ08=',
 PCT:'sha256-54MCDaUbD0r1JHLMv2kQYo2YygBWhAG/qincqHrFmds=',
 PCTBP:'sha256-/arOz2X3Ddst8+0RdB/Pbe4hYhzlU+QKmalKFhwHLSE=',
 PCTTU:'sha256-ACfbumdm0GQ1GVzLGn0adU7aXUKPfQR4xxRDlgzLrTk=',
 PCTTW:'sha256-+w12TUnrTtHbO9fM55D+EKJALnWvZ9UJWu09Hiu/sI0=',
 PCTY:'sha256-l32TstftzZW7dIiroLNS5WITj5qQewmtmDIFwsobNw0=',
 PCYO:'sha256-o0N6hLmWx613/FpBVw8I7P6cvlWkHFoEImj2tOgq6qE=',
 PD:'sha256-Cwp4B/emQ3ph8B+Vo6JHhUWVqcEV7689yrFg3u3dg84=',
 PDEX:'sha256-Nf3/NmksUqU1PPuy3ghxY07Ea7hhY84J2FMxdc+wLaQ=',
 PDLB:'sha256-ngdVzKq4mSD4ehXRWJnxtf1hc2Pykmo/sMEcSiYvwJU=',
 PDM:'sha256-XNLzZ+4BygHRcrgqCgIEJfGvFX/YElLx+B2F2X6QQ4s=',
 PDYN:'sha256-3orTdfZ7/eHN+kAOgtnkjWOQSMTQQUOzvwKi+JkYDs4=',
 PEB:'sha256-Ss1Q5iQ/awssmaNQjM2N++ck9zU+kGKWW1w0QFPH2jw=',
 PEBO:'sha256-62dEFoKzAHijRIRHlfp+zgiogbQR+uiB4ykGRtOcP1k=',
 PECO:'sha256-XRXbftPUXpzjDay7rEnP/q7apZwQVvQFsq6Vr0Gts+I=',
 PED:'sha256-4oStIyu7f9OMbW7fxEvciTFZYOpXBObM2jHpoyVWK5U=',
 PEGA:'sha256-oE4gfpJvJBbRicJ+LTSyrzMaItI4zYxRRHwAMFMbmnk=',
 PEN:'sha256-2vEDOuJlFv/cCj40d4gCLyAVb97K+kdnm7+vqQyzbx0=',
 PENG:'sha256-Ckh+2hX9lTI3uqbq0e7NiYNj54HTlzasvZw8EZkJYps=',
 PEP:'sha256-7V6T+9xEmOB851EqYsggCjGwXKjsdNrykyEklI2wDGM=',
 PERI:'sha256-Nrhu4UGVH+x5XPl6lKveqxXxvHh9fMg4vsqAO/jsA3I=',
 PESI:'sha256-lkNPfe49BuAsBsEpuwFNCThFu8bVybkY7PuPaic4LME=',
 PETS:'sha256-E8qLDLO29342t1geHd88eTWEJG/jytrFakpmQqVGU4E=',
 PETV:'sha256-qRgwuJjEiQQG1CcDeRygkbJ4ebr03UcjUDx/c1H3m0M=',
 PETZ:'sha256-gTgfQNv2ffsqOC4a9E37XlEA3OpRaa4CWHCgOGsU05M=',
 PEW:'sha256-vZ1K+6ZC3FTLIIvHQ77NVGsvMmVeCotwrtuLUdI4Cg4=',
 PFAI:'sha256-HdX1u642Mpg0dFtIQlEH2P4KXe+s+s/f5n9vjhTcR/w=',
 PFBX:'sha256-fLEDRfIaTgnLfNbGw5oo/occ1//bmimReoGJ3ovYahE=',
 PFE:'sha256-nJEhwTH1M33swPFW2LWhRbm40mBllmviY9YK1zZ62ik=',
 PFG:'sha256-a0+wobD0pu7ou6IG8sqP62FQMxsBEH2GWD3Q6AUd9/c=',
 PFH:'sha256-Hajz1Us8qddjN3RPuNg/S+yl3DtfHiu7+rv1FE07unU=',
 PFHO:'sha256-c0lfbTqD8X8TrM/9ekG1gVv07hhsFsCulrRDaQ6jluw=',
 PFIS:'sha256-TT4oicmvng6s1Y3lQLUeMpRxtd1ZSnu5MGb3c1OAuxc=',
 PFS:'sha256-ONCnYWfUtiXEVUNGkxA5YGkbyX6dXuVR9kafhzfc02w=',
 PFSB:'sha256-LuZJHv7gtr4VuoZQAAqZrWM9mt8aNt93UKTswQOv9ww=',
 PFSI:'sha256-p9PQ6fMxGQ+Vac6b5a83e3RG8Z2m4wkYN3Z2JrXXPEA=',
 PG:'sha256-t+ZCyAnFomuEOv/YIzSpKH7NeSY9cZOMRq0BQGvcWrM=',
 PGC:'sha256-9j8UffUssBPV4mJE6s3FpLA3T9AOAY9liZvGubRqq8g=',
 PGNY:'sha256-G/QcOEJu6pShPKbznNtBxlM2vLzXaVNccZtVoLRRddo=',
 PGOL:'sha256-VnbuW0E0y/WjzJZziLZ4gB03M9WiwWhTgVagDxeVnTU=',
 PGR:'sha256-LwWQsIVaOcsKgMa9DMi+plHR9nOkLuuC5RFw5DyKj2U=',
 PH:'sha256-5Ad8JMWJflA7/Ls4W3mp8TvMCd3rGQE4sxRQ7SxQ0vs=',
 PHAT:'sha256-L+2zdMUn/iOwpiJ81cT7bVsOUqRwowi7n9fikjoCnr4=',
 PHIN:'sha256-nu1dLy3A93lpJorneT1UhkplWo/YdMX1ycyVRD+Fd9g=',
 PHM:'sha256-9hxKoL8LDxSMT9on3VBmq4rk8RhixiQ7lh3rVD72FSo=',
 PHR:'sha256-5rZtdrHBz63gr3Ng+hnzUO1Tsy/me4sacQQ084aS/0g=',
 PHUN:'sha256-5GbJYMxhQcACiuMaQZRPopUbFpg9r9HLhBnp4/i7208=',
 PI:'sha256-+G6V9rCmgrny/EwTOHkSTWYYBj6+NQYrRsJg9xr8jME=',
 PII:'sha256-WLjmyRKBUGXDPxWeIgcSaD/KPbAbygDk89vrBfjH0X4=',
 PIII:'sha256-tHj6ogedHV10byeRcAP3rDy6dnNZb63jG/jdsslqkRc=',
 PINE:'sha256-0jNeF3xgdqGizPW+9fBpE4x+7jmA9cb0hal8lXjZ3v0=',
 PINS:'sha256-iRaEukwvYFQ63cnfOvrM+d0IHei/oOPxzsV8PSoRhXA=',
 PIPR:'sha256-sdBmcjDN8ywK/QCVAnmTSvrGFvgHwxNy/O/booE4lts=',
 PK:'sha256-Udss0+xvYrpWT9cziaHkN8drXoy2f8YTigAFUlZ0Mhg=',
 PKBK:'sha256-MjCfZWT8702+4mO7tmiOMwizwa40yqs0tjfy3asgKeQ=',
 PKG:'sha256-wWV2Y3tAQWcOPeqXZ/djIPMWJPnXv4ufqXMf9xBuLq8=',
 PKOH:'sha256-QO48tewsqrYLn9BpS9PDqCPKMy4HpMdPYwo8LKweNtQ=',
 PL:'sha256-c/0kjfmSgqjQcvfbiZU6ZYSVaVhpqQ0W+klVjuI4bBc=',
 PLAB:'sha256-nsN3p0abFoMGq09PIRDI7K9NB7pQ8WLG5jULSrz7Q4w=',
 PLAG:'sha256-AzuWE80A1kUZ2ln/zfAFJwW/EclvrA7NRwDN6XdbskM=',
 PLAY:'sha256-aKtBHcVgMWKvUFLyez6ssG3tkJyGlfjp2lLxdVAjiOk=',
 PLBC:'sha256-0hvF+jlTwgGJjZFMr7bWnhz4NQ7vZFOtJMPRmmzRkrA=',
 PLBL:'sha256-QGj7oZeV8hwmzNrdz440wKHbVDJ2oDf1vIF6SfIv1a4=',
 PLBY:'sha256-gpIoYd2MrE76DfgiYPD3VnEqelk9JpQq5khcHT3GExM=',
 PLCEQ:'sha256-Kr871dBwS0XIprG4mirbrkqsSb6lDcSLyrjpopoQnBY=',
 PLMR:'sha256-hM22LYybSCJTqgV9dhZYiPllXXS3R+hbQfiJ81ONyBA=',
 PLNH:'sha256-IGL/fb0e3uAFz3e3AvNDBh2KCZ813y6xXQgg+U4x6fc=',
 PLNT:'sha256-hkrodMaHIKiDQJShr6JcTFqWQOPAvHECQCi8RYC6nRE=',
 PLOW:'sha256-+8zs63SH7Z8kq7fb+aeGGj/XWmvJry/wmxiuByejxfk=',
 PLPC:'sha256-VO/snsl2BMFKK9ohEdqZOY4iJm28c1xExGI0tIMb2QY=',
 PLSE:'sha256-45IbsHp7akXFwLMqq7+zv6+dVDpgAxH4eL4dggeer9Q=',
 PLSH:'sha256-JbMWGqTcOX+zjxSvLFUVGdVUS70lQeFfm3SCLR+3fi8=',
 PLTK:'sha256-cXSHpR2QBuUA+pv4aVndNSrnYhpcvh1RNjeasmYpyPw=',
 PLTR:'sha256-8L98sWVyS2r7NQN4fj09QXdyOgZFuOcTerD6BfkinUE=',
 PLUG:'sha256-VGPjlHHbrt4Z4wAJfxwoihhamhNtcsySCzk2R9ZgaTA=',
 PLUR:'sha256-fCfkcrt3scvKY8aaaBh0udyvQDcYMTzKerKI5mFwMIg=',
 PLUS:'sha256-AKHOcI14n2fBgAHw7dOc+6iye982scmzjf0SlQjRZgQ=',
 PLX:'sha256-SD46v9eM8gWCG/W/dR5/llbSQ+L6olDEA8QoFO2ATWI=',
 PLXS:'sha256-krMJWY/NtoWuVwVN/P75OtUGEwFJScfAPQNuHWFJMx0=',
 PM:'sha256-kFbOxNov3CSLfEZAxw/GWkx2EFtKVH6ZJetepbVZfUk=',
 PMCB:'sha256-nWcmjZ3rnl9hYECQcTS97QEA1cHDkiedWTaZBlPwRcY=',
 PMI:'sha256-C4tpG9PEFglf80W16jAVmd0eg5quYVk3r6TdLKqo4pQ=',
 PMNT:'sha256-7hhTe4Iz8iWw8m4/rgEGctgLbAhQDkWZVddZl4hrr/w=',
 PMTS:'sha256-W1QczMnpDuHXQpTnitHlVfFtBaO6chjg4MhuFhR6hxg=',
 PN:'sha256-+6tOMfhj79hzgA0F0JL5nzX/4DwiYmTdruRoRdLpKjc=',
 PNBK:'sha256-GyAFKIIW65l00S7/YU5l/8ycb99ABV0Xg1yF2v2CQws=',
 PNC:'sha256-HHGbVpHUW///l3zvYX63MOUamOYbwg6BFbPiW1YRwg4=',
 PNFP:'sha256-59MY+k5zzkC9iZOVBwxzSE4xCb47KqHBqcg9opHpKVc=',
 PNMXO:'sha256-igJC0kErpTCnlbMwN+PSUUUN3nlEvSqs1PxSj/z/7FY=',
 PNR:'sha256-xJ7JzGd4nXFi/gZodc2k1x75x8lO120UPfyk83ZpmUA=',
 PNRG:'sha256-1DqjsLe/9Anll4JsFmwTy7sE4mguGQtpqMtCDpRrJ40=',
 PNSB:'sha256-HjS9n0oGeiEQ9IzfDKQUXNNKw70F9JB1cv5SuiCcB6U=',
 PNTG:'sha256-TNwGhDm4ylCodYYN7NS2QkHHTl8I5Jf+rF01Kic2y+8=',
 PNW:'sha256-kt3MlD4pkTiF3XoDo4Hf/Pim74OTMFy38O5jvbq3tI0=',
 PNYG:'sha256-tjsCu9MTMtz31ix3GdBC6b9dZPUA01/XfxxX8A6Wt7w=',
 POCI:'sha256-cExocb9wT+tOmm286YpQq6Wjo747DeKvUt9GfpHCotc=',
 PODD:'sha256-ynv4rxJWkEg0fuKhYE3Ejh0JuzYnpvrGAGk/Ft3O1Ck=',
 POLA:'sha256-Aih/hzDtVSHLBJAC0JY2hQm3x8TnVhZ6XcSu9h3NyFI=',
 POM:'sha256-XS0Yq0LgYgzi5u2Rem4+wfdbtJQ85YiYIQG97if/9/k=',
 POOL:'sha256-BxR31uqSm0xbJlRm7ZTB74uaHzi6f2vfHi2b6IQPD3E=',
 POR:'sha256-94M0NixbW1BjvhvexXShpSCs0C94q3DMxM174A4LRus=',
 POSC:'sha256-HCrjtGCzs3CMrJ5yeIMa2CXD348z+y6xHQknqrFPA3k=',
 POST:'sha256-Dx9C+N7lTWNLw5ULTfbqQCRnBzyC60BicS9Toq1TtTM=',
 POWI:'sha256-X6SBpXMBDH6TU3DB+25knllMJAI8ofJ2YwSYU0POqNE=',
 POWL:'sha256-edl7+qx7WCffx7QvVnlgB9C8MqBtm3LvwDbJmHIVpyM=',
 POWW:'sha256-p0y4Up6pydNS8QzWu6cgztA/50yRCJJ3HrBECMkOHBM=',
 POWWP:'sha256-axdAszGmU1uZy1LqU72QDVkL1J048o4H2oICnJ8Q4Bc=',
 PPC:'sha256-xzDgDWPZMfId0I9P3p7NS/IpSwUXpfzATH4ZVx2TH8c=',
 PPG:'sha256-Y6U+r9gUIjXwEqQNK926BtmKadt459OOPPMQBoqmeBI=',
 PPHC:'sha256-BjNCCEXU+8Yz/k2W7GzAnXCCtrfXrEg3w1rtW7qNNfA=',
 PPLI:'sha256-ngfNQJLJnKecoDS8tpDJ/pLUqQ3F9PZdLmFY2fohE4Y=',
 PPSI:'sha256-y7JvEzd13JshIDCeRisxMsGQEHm3CDuHwsRuCtKDn54=',
 PR:'sha256-CnDbILb2Wq1N3UEUASmYgoiM43dFH7yZIfWsOVNSpUc=',
 PRCH:'sha256-vj74XHNLPaZV4QKySicZ3LNSSXDKlHIoOUs5e2Akfv4=',
 PRCT:'sha256-owjsxVFZ7gWZLPbM9MZlqMzsdw7QKa2lM6nFaHF3qkk=',
 PRDO:'sha256-EYkktnfPMewIyhkhOEePVmP5z4W8WZNx0MkoEspUgrs=',
 PRFX:'sha256-5VshD/gD9uZG3ZlEHVb80pYaiyR0mN6b/mDqeBuFiqA=',
 PRG:'sha256-vnq4UaFFXjW1OiFL9kIc6HvZ44g+YHV64YvbL0qA8xU=',
 PRGO:'sha256-R+yFqV/XcpjI93e+iewyA3ZXZVTZFVnkcXarAxicAyM=',
 PRGS:'sha256-WWd5yiUjkSpkq31EHFAi2qgTyT+EikN9M6t8cCDoDYU=',
 PRH:'sha256-SEryXXqyp6i5lyIOm0ebWEAEskVv3EPLIir/INHOqig=',
 PRHI:'sha256-lLDNoGeoqqlTafDLad1vHqxs/wM/dHsBN6SHUJRk37Q=',
 PRHIZ:'sha256-Tzyo2PBnC0Dh4l2ccwfCguDipqAvFMUW3DsMibSkEuI=',
 PRI:'sha256-iNrLOKQwaZiUp0RICxJz88NmcHSOiu6GsFna6uRUvGE=',
 PRIM:'sha256-VgJjYCaXOvJwgrPSLvcgezF7w97NNwPC72SbeiA98qE=',
 PRK:'sha256-hgS6d4xXfrSmdcjhBwH24n54pZbC6XILGyy/l0A57I4=',
 PRKA:'sha256-j8VsFgOhW7XIfNk2z57//gGVtlR8xAzNL8v2f8U4lPY=',
 PRKR:'sha256-vdfIf76YbzurEIhqHGRdac5h+X9gNF2IB3wKnaNPt80=',
 PRKS:'sha256-LeA1ZAe74sr0XP3vWxMZ5pRI2KMecZCHUDoBaaqRN00=',
 PRLD:'sha256-qFhRo9cqtfjEcYuiDCLGqpEnWlwFqx+5FwIFphSnSI8=',
 PRM:'sha256-SHAScas5DN1XP3/dSM9ZLaxalR5QgDCF4vMNtaIoPaQ=',
 PRMB:'sha256-iDNWY8zqZD53rVbmvv6L1J9467saSrbvPx9V9OYv6y4=',
 PROF:'sha256-7aD6J8MSvuW3orz2m3kt09Lp8nqhmF/dtHtbQJWEUBE=',
 PROP:'sha256-pPMe1B3UKw8Eh/ZuCwYScERMJL1wEHzL5YeYllbLWwc=',
 PROV:'sha256-cX4Dq+AHdwFvY3VTVSxT9tCtR/eaCqI4/d+jcaR3TNg=',
 PRPH:'sha256-5AzjVMKiBlag0jfPaL0cK5Am+9r36n4230BpdRW/Cyg=',
 PRPL:'sha256-nf5KXoGYLsItI1PfER1BvS6j3uCXIZfwsrMBh5tK/ZE=',
 PRPO:'sha256-qgqZN448WySbwDJHvJstPZ99RAobYY/ZTX/WUp9emY8=',
 PRS:'sha256-wR7bMpCl6NuzaL1WARxJWBZJOaGBTsQw1TZYZn9L75U=',
 PRSI:'sha256-WW4Lg+6hOGPotDXlkFH/xUCcX1PrJn8nF1YQBNmmv/Y=',
 PRSU:'sha256-J91d/iYkdZ/n9a7Fl5DF6H7FZnBWUrokAb/q7yOoQdw=',
 PRTA:'sha256-5ZBFx77mDiDpXYZUUdX2c8n7DcTn/fbRTvamTT0sYMM=',
 PRTH:'sha256-7dIlO7Mez67umWhzO58jdt/NK2j6T/+8MduHLUr+lHE=',
 PRTHU:'sha256-go6q0xH8aXv2Sx1Jp3g9txwLn73vYta/Xuy7+lN/O9I=',
 PRTS:'sha256-kRJciP2Cn9BHoSJs+2jVikbu++JEIhVs7oCGznESlvk=',
 PRU:'sha256-1dwB899KL0YgZ2OS9SkwlFjR22gFst3v0xR1+3XnV7A=',
 PRZO:'sha256-JchQT629147EkvJP4cN914x7+EEwT9vMsiJtSOw2AU0=',
 PSA:'sha256-QFqNY/eqq0a1raujRe7PPTRFxAg6N3nmXwvciRSFJwo=',
 PSFE:'sha256-YkKaddhkbemGw17Q4V56h0oP0znFNkK/BoJR+NOJ+J8=',
 PSHG:'sha256-j3Y/FYyxMC2AugtwC2a8PMkN+b5W9ZuBslE7To0dQpM=',
 PSIG:'sha256-V8fBT6OWLoj6p8A2MoZqbvFNJ3ZXvE9QnfNa4YK1yIc=',
 PSIX:'sha256-X0yXMfaoDpiiZ0SV7ISDo/kEzTHJjk/2F+PVAY8mnZw=',
 PSMT:'sha256-4lWCFXDJuR/5fVq3NEAWft/mZSDiXeJtO73YSkSVqKY=',
 PSN:'sha256-OWXt3Xi1NmIEW9gKZ13wAU8KXmUL2tZRIPgW69s0b9E=',
 PSQH:'sha256-+SntHa1Lo0/66QbiW6BFgRta61knh0KFMv3WEPKCZ1Q=',
 PSQHW:'sha256-+1psFwveADtCpTUwQ8nH8trx9y6uXtslFc6vLGAJW18=',
 PSTL:'sha256-eyxeddejS4hadMHwwmxJpwSgZgaP2NfWyY1J4x6UxOA=',
 PSX:'sha256-cD0hQkvbetA1E4f44JnwK0MtIIu0SIKBtE9xoP3zwI4=',
 PTBS:'sha256-WwkT6vOghXEwJttcXszbvsewuRBija6lDwQ6DK+Smvk=',
 PTC:'sha256-2elugVrDCQS7KBeQjXRuj0YexT9gRYKBlKPIlvU0T5Y=',
 PTCT:'sha256-CWG/I41dlu47IqiHtl460u7yto01mumwFzmaV7ijRVs=',
 PTEN:'sha256-GWe7M950ZXBBbvpZ89S1AgQvw7BTkksPe8OEQD/c+IY=',
 PTLO:'sha256-4bnUQFkhIxbvKz1x7RtQ6oOAUTiCkcUSLZusMPI+erk=',
 PTON:'sha256-LntyFMMDaEgsRk6uufm3+63DB2rjdZkNL/x7E8qmR6g=',
 PTOS:'sha256-e+Ps0npUpe6i/F/W7FbqleaN6r+M7NP1MNwgYgxq2Xg=',
 PTRN:'sha256-elJZbKUL1XU1Bpah2RjfhfaPQ+5EPz7JSqouAcBzKgU=',
 PUBM:'sha256-P73ygf21nz8eqrbpI1f/CnSTy9TAMaSO+kcMB8dTQmg=',
 PUMP:'sha256-Lq136d6CCsrEHi4R5pRyc+PAPGalj9EZ1YTB9favgAw=',
 PURE:'sha256-xdgyT/GAWbFFgFMlZ5EkBmIs/Cutt4SIbrbTQKb04yw=',
 PUSA:'sha256-mAdGOT8tBi4CZjp0F1/D1gbt/Xtx7ktbjiiK0FelNvU=',
 PVH:'sha256-E+xDiU7rjWJNAae3sYwkqeyRwDS4ZPsJ1Rc9m3pcBn8=',
 PVIT:'sha256-Tsixkwsc43NE8KlkFQDVs4VKQr31juawoz1kigRk91o=',
 PW:'sha256-Q2vYIsTMWcyAAgKJMQfWKEbCjIjs+PouzisYu1QQ5QE=',
 PWDY:'sha256-miNl/hInoCIIEwlQ53GEBPnpDLo4A4TnayzJnYcS24o=',
 PWR:'sha256-KRCKgu+XIORg9+7GBSqNEvfcux1dIQsWMixxMcnLTLM=',
 PXED:'sha256-I4FhRm0fp+n7LAMtTKpH51oUDyblfZpHNUlfPXgjzP8=',
 PXLW:'sha256-ILhGqhBX2LA8Lfqoew9rZ53FZpgAVWEa6iQa8mx++oA=',
 PXS:'sha256-0jzaXEKp2CruFSMmxTmYqbDR7oAnA0vly+J2pQRVYRY=',
 PYPL:'sha256-Ollg9H56aOV0jsk+OSVM1T5p0iX8OFe0d8jpxTFT2Ts=',
 PZZA:'sha256-39c/fVzUP+sGjXQlsicwDruqjO8mZJwAA63tp8j1NcE=',
 Q:'sha256-iV6tS/rg47fmtXit2wSmSntPBn0Gcjmwsg7KsgGfPHA=',
 QBTS:'sha256-7AEKyBkNb0h94WdvdKANosTZtUDj4EHNC/su3jt+IfU=',
 QCOM:'sha256-hytzxv+aE+WZvooScHbugPFBLCACvm5YyyC3/i5DkRM=',
 QCRH:'sha256-3+228DqfMNEuN4zb80cJcgz52FMJbH2ckpfPqTyx2NA=',
 QDEL:'sha256-b5cE3x9XnVhbiItILmxTyUEQvj/J0TmA9Df8k6WQ5BM=',
 QDMI:'sha256-GeL2kSHEnoPFziKWxeB5OBGH4OFrsccTnaCvO8QLolk=',
 QGAI:'sha256-p7kQDWdDkr9MTybE1QBDfhDQE8Asazz1mcGJT5IYkVI=',
 QIND:'sha256-9Ls1fw9LoRS8AZT46sRizuDq7QSBKureqgvOrvzLhEY=',
 QLYS:'sha256-KeZK8APsXPqA2db70zJ4mhLOzS0x3Pr8GOvhq8VkjoY=',
 QMCI:'sha256-isyhDVYYIsDLWl035/QPMSZElZjd8CfH94HfB3E7vP8=',
 QMCO:'sha256-4156hekR6D9JrsMWjior0EIRtM6Sn4RHpPDxbb/FFkM=',
 QMLS:'sha256-7mNwktkiwkXWRiTNIbGAjqry53yjs6y44ZCjtKu9R5E=',
 QNBC:'sha256-MYmqCzn4HfKaFwzymq3BLN5WQBjSA/xkytD+QeP1gKo=',
 QNST:'sha256-z6YhzraCouGwt0Pa2JC+u/CeK2lp5iaReVsYBLVzjCk=',
 QNT:'sha256-YTJA0Cfs1ILsqLK4WNQtgKRO9WcU/Qmq4BnQ7x61PVo=',
 QNTO:'sha256-9eGmAfE51w2I9gbguakrI4tWj4gTsYn/u2gjtZjzDno=',
 QRHC:'sha256-+dGUvVJoMy8TypiUbI5gTq9wN9IJide7QrzSTo7yTYk=',
 QSEP:'sha256-hJz7yk1qpD9MzWFNXTZqGXN3RPQCCSrztK80bA93fqE=',
 QSI:'sha256-ApGcZHjgTwJw6yaFFef4/yqc3I00jLv5D5U52SDT4lA=',
 QSJC:'sha256-qDCNHLr/lV6wCpik2ktcwbvfZdQrYA80XqHbRPYyEEI=',
 QSP:'sha256-gbMFfSXQDwVlnoIM+t79wZ3YUfsr+aqVgRYQTio6OP0=',
 QSR:'sha256-aRDSIES8z4OcQK9bB72hVfFl9k7h9b2kyEbk/+dewm8=',
 QTI:'sha256-iRD3B+OkOE7ulQpjQNk+2lZS7ISRwwWfidXNPO0h2mc=',
 QTIWW:'sha256-LKOwmyShc63yhkYvA+MuZdPB3dLuiytZUmOnoJQN7cU=',
 QTRX:'sha256-sYOg9nUSYtzfW9KsDbdTTn5Q/7AVHr198sVrmkjyank=',
 QTWO:'sha256-CzBpXKTcmXOh0C/CIM53SFKD5Aj8R6o8gm7fB2/7yZo=',
 QUAD:'sha256-8cWl3M5XhGvNl+hjySgFAipIFfqYh3SuaeBzb/mACGc=',
 QUBT:'sha256-o3utxb3z3t1o5A5VLlswbVUUY7F3anTAHR+Uovdr96Q=',
 QUIK:'sha256-uXacTvrcwbOAP2CF5MeC2YICz49AHyziMt0HXdDLxVk=',
 QUTX:'sha256-+WX8rN3alVV2ur7gng2r4TIM/LvY9vT6Njn0iIYyoH8=',
 QXO:'sha256-k/0mE67PgdouwxeD1FPVLcvRJGzal8L1CCU1OdQ8R9g=',
 R:'sha256-1ITVpWGo81NzTsg7c6DvHO8nQpP17nXQnLWdrrb3OWY=',
 RADC:'sha256-0pvA/GSitnX8Q2oRq6ISpBhmWMAYtOUmNMaTX4k1kaM=',
 RAIL:'sha256-okd4342qWe2lG5546stLKeGMRFuh9jLMWO0zlWZwDGo=',
 RAJAF:'sha256-zPKTPhCu1uwRm/Lsvt7R5nGTPCw1nzMReTHYk4EbnRY=',
 RAL:'sha256-kvivxHzXbwKeGwc7SVWsut4XY8PhetfRwsvaYhtsgLg=',
 RANI:'sha256-fjr3Pr3bPJ7UdbkEBBNN0OpMEjcxnldpWFETEBJ0Q74=',
 RARE:'sha256-auU6wy2g9YI7ATPtUMdogcnmeUtK3RSmiBNGeGYzUE0=',
 RAVE:'sha256-xRlAcKLwFCbDBE6WANzjpeiDYVFbz//3zUjnH/Jq86A=',
 RBA:'sha256-xIO0d+ixSo/+rNHk26y4pZLfUKiFd2fs0SPHIDtxHuY=',
 RBB:'sha256-siHwGqCRlajR6Fv936fSP6fHIeYlluw8j5tvCY9vWZI=',
 RBBN:'sha256-cXy8aStKBtWYNDWKg1KIoubZtCrB2/QS6QCn2emlU9I=',
 RBC:'sha256-laxPhLd1GpnvhzKNfrp92neQhbN+D+DGnvxH2jTGCJY=',
 RBCAA:'sha256-AAM/5QoBflwG3NMj60zXe1PQmCdnRYuVWryTsS+ysc0=',
 RBKB:'sha256-Oy6SvyhyXxm80w+68NC7zSroxqgZ2KphNQYLHgfrLTY=',
 RBLX:'sha256-IK62ac+PWjVkyKpTSJaB45asiMgQcWLTyPAk/TRmGH8=',
 RBNE:'sha256-OdO11MwpyeVIJwfabBD20yZMoevcILVS5/EsBIXzKs4=',
 RBRK:'sha256-dSw32E0OS4rrMpDc8kpiD8dSxUU0OokoKNTDoc7EL24=',
 RCAT:'sha256-eMXon7b9d8/0pvPvOg6j4a4Fh8DmM1BHDTFKFb+gngs=',
 RCEL:'sha256-5WwfvGVdplyvEMDMKna0JuJSQhth6cAuGbzPLmlLHYA=',
 RCKT:'sha256-2BijLIZ2DA0NbqchJ9XdPnnxBRhE4EIjbyoe+gtCvuk=',
 RCL:'sha256-iQqqNso0xBBAh2TLT/C/OIuN0Ve6xkRnmeffTm2oJT4=',
 RCUS:'sha256-BSAUbT7GxqN35HB///DV1laN5MLehaOYgpqiF3t3nh8=',
 RDCM:'sha256-etEHgo+Tua05pZpE4fPSvn7/DQWV7H1V/TbcV44iECY=',
 RDCT:'sha256-Yq67HYrFRZNXvdolQxr6xbfgn4GPaARZbdTC1uPCqPg=',
 RDDT:'sha256-Az/zdr+ybfmOv/8VYicYm2UKdoE9zsklpuPH+wPNXNM=',
 RDGL:'sha256-X/vDxDZTarGWywekCDK9l+Kt0pmR++f5UU3Gt83S62c=',
 RDGT:'sha256-aCsA4mcirKQyWs733vzbPZpxT4gbfQxkpEq6lfcPp3U=',
 RDI:'sha256-Vtx9MnoGbz0lIiRLq2YK/xHGCqUC45CIdDdqqhN25Uk=',
 RDIB:'sha256-qxSBAPaUjExu/Lxvzm2Z0Cun5U3Rd2wdy36iK//IScU=',
 RDN:'sha256-NIcPRXxLZaA29gV/8NC7ToaF9yJ1nRcqTF/cUFj8TE0=',
 RDNT:'sha256-Toc2fUDK+To5Y3RQOTd/kD6AjeTHR0tY3Gky54CMGO0=',
 RDNW:'sha256-00gQhAd2iqtS2ddcTlCaLFKEa9Yrfg+hAHIJwQmKlcU=',
 RDSC:'sha256-NLdq+95fWycu7PncTamjj5br+VBCc8HRURu8ae+nCbc=',
 RDVT:'sha256-7E3Jyh+cj55NLjn4OLvbtj/ZY3uHpw2kgYfoE4IxhQU=',
 RDW:'sha256-p+Mctfwg+N4ksQISSKXLKSMMD8X6qIee3xOqK18wE4s=',
 RDWR:'sha256-GibSDGP3UsR9ODot+vmlHbajSYJgRl2Jta/qocxGwmU=',
 RDZN:'sha256-2J9bt97La5RDCdYGNWcl6y8QL3guT3bVM7EkEggDwQg=',
 RDZNW:'sha256-+J9FQgLgNVG/XHptCbX5VKp9kSHj2LsPIpw7Qvggdgo=',
 REAL:'sha256-ZzlfCHPevtqO8Tl9W9iCsHsZ5NCWtBFi4KuDiHmeFcA=',
 REAX:'sha256-h5Tb7X79xxsPrtVo4S67Rw32uenA9yoYeZI7UbFqo1c=',
 REBN:'sha256-AyPDVql5i1gp94apuvjI/1IVhYjP2caR8IP0w79Utls=',
 RECT:'sha256-5lbkr0JohvDj9daXv47x8f6sEOjZUvWIshxHJXkXJ9E=',
 REED:'sha256-EI117akO/AKHUC3VNBOwMC++7eyk0nAKouBTiWts09s=',
 REEMF:'sha256-xgJJol0LXdOhDl6khT+E7fICZ9oWHR/WGNN7+uEBVk8=',
 REF:'sha256-nDYc6drc+QXTccpj/5OOJHDDUVGH8YXbFR2EXUf8DiU=',
 REFR:'sha256-SfduJTAcqo/Gjucw4nGbT8HK2yle9Bi9GyF4DxTwoKA=',
 REGN:'sha256-/HguQ16W5JEeaVBXLza+ZvZGp3qtxDOb82aVdQqo7Ao=',
 REI:'sha256-Xm6zRZ8HDsXY/oQRDNEMv1t4r3BPUIo/sDu9xnMf2fA=',
 RELL:'sha256-jV8Ifoy3QNcYjwjcXu5xYs68YoGRYzwThGqdZd9LI/E=',
 RELY:'sha256-FSuKcP12cy/AYr0c9EW5f0wRWG8e8lnkMuw1GrzArHE=',
 RENT:'sha256-SfVr++cAtWNAKVEu3PCHSGanayKq0N2idaShKQ1jMq4=',
 RENX:'sha256-OZZywIFqyKVvVhjMxSC/Uj3v5ieygBBxvrHx7BJn2OY=',
 RENXF:'sha256-braXIz/YDxTe7QBzzevZdKBwE/62DM3ahytmuUJ9q+w=',
 REPX:'sha256-QY9Msl5DeLYKs1KamrPojT5qxmlOFoyMj0LBZALWwIg=',
 RETO:'sha256-XLMS/yjuh+HlKsEXl1pRbhb7AF8cA0yGs0y83aP2Q0M=',
 REX:'sha256-9y1ei1qVTeEwziRvaCuCxYKbUYMC2dd8xISJSOvc+74=',
 REXR:'sha256-JhipvU3MhYUHicl1cGNnkFDEUfTiKezV6oNRK6HRYBI=',
 REYN:'sha256-Q7VVyupOue+bUt623UxSTdCnzzl//UpT2jVMlioW744=',
 REZI:'sha256-Zu/qMyqIsQryBdzSEucdGVeXALXxlQtqkMAPvGcWFMg=',
 RF:'sha256-7Sc7JKQ8gTUR2//MmbW91pa/Naqlo7ZpL6MZltC6OyQ=',
 RGA:'sha256-N/d4JVFJbWynwkSOw9R9OS+4qtVcbuWnxqOAfj725l4=',
 RGBP:'sha256-tTS0bQShOTQ60enhoqEDBxxDyLPzIEluCY3yU9S/cSI=',
 RGBPP:'sha256-B/gukFkcCMyNjFfB2qffber+zaI4JBO0KK3/2zUgOA0=',
 RGCO:'sha256-UVZR5qArBCFo7kkCFB5lCkyblb++TAtHINTlkcwZtKM=',
 RGLD:'sha256-C1t0CAQkE49T2duPJUyTRlKW5HSEQfWXYBY+kFxbquM=',
 RGNX:'sha256-g2yGfyX0B+f8fobks2l+1aAOoCDV2il3y3vLjZeLeTM=',
 RGP:'sha256-8ZfGsLgNMPNuvUkNJntltvV1rimK2HYb1mzJM5Qj+8s=',
 RGR:'sha256-tOuLGmr3POxg24H1ysTy25xHaJzawAZP4XiFUwiSplM=',
 RGS:'sha256-Pxn/Ltkry95AyN+ol0poQYt7iMaabjQDzK35wtsvrVI=',
 RHEP:'sha256-x2n9bsHesF9GNLA6y6QnUt3n/jZlz88WyPnsoHS8zK4=',
 RHEPA:'sha256-pWwoaazZTCatFMMpVZ4+QrgkM+Fj7pWWtF21xpDQy0A=',
 RHEPB:'sha256-+imXypShRSop+EEofmPlDr97ufFR8ihMAvzpo/+4Bmo=',
 RHEPZ:'sha256-NwiejXPOUpyXRrJX5k909otnlW7yQYFVLbMv6R9/LaQ=',
 RHI:'sha256-a80OyfbZDVvieZ/ybbqjfHr92qQp6G5yk1A8e2+FtfA=',
 RHP:'sha256-/VQ0uV2tYx4KlQbzhYzilSM+kpDtLGMfb5u2uRzrtbA=',
 RICK:'sha256-BFMglPuKR0Yiwy4O2B7v2HhAf89sbUfzRxMO70b6QGE=',
 RIG:'sha256-OchYz+fzC37qDEXiYyBwNEM6vHPQ4cBeRau6n1TUGIc=',
 RIGL:'sha256-B9MBGCNYgoBnH4Ov7GV7tMdQ8RfT1PURfX85eB0bGfY=',
 RIME:'sha256-NUhGDAT3KH/G4cn3mMfbF8+3JdgUU8fBz0SJFFtexgM=',
 RITM:'sha256-guD0fCli3SmxQT2aDIDLHLO8xFuR6xu7p7p5pQ3DUhU=',
 RIVN:'sha256-lLZahoBtyqQBA9xW6Zj1WeHLoAMkDposFIdc3lbigWY=',
 RJET:'sha256-iiD710/5oyvkRf3k/BlnXtGDo8BzHKdQ0OvzMmhDriU=',
 RJF:'sha256-YhwjbRRzWNFon8Da6doczD+3+CAkLlwjO6e1c7J6KW8=',
 RKDA:'sha256-4y482nLNIm1B+lc00al4qi22nXPgePfkT1V5WxRXNVU=',
 RKLB:'sha256-9cX30kDCJEYUgHCnsJVGadm5K68s9x2Y5hESN0ElBVg=',
 RKT:'sha256-tO4k4STEoxHA0OAnCwV7GYxJ3gDppN1ul2bKTL3XH6A=',
 RL:'sha256-4qYb/m/EEF+EC7khxPko/A/AvJiUqqlj6tdHeTUThbY=',
 RLAY:'sha256-C1F/RIy5Tf5ejjM6CSQv57r6mRYpZNYEAUbHaoD+jGs=',
 RLBY:'sha256-39hhHy4MdwyZmoDGOaPWMbZGSOopJehM5SuZ+ljGhF4=',
 RLGT:'sha256-464OI02m5lA5u5anfzdiVuTNcdWlwX2UyRrmP9yJI9I=',
 RLI:'sha256-xhHPNt/y+c5KLRbhf0Tsfk7GlvwX2ZQdpPk3UHToAFY=',
 RLJ:'sha256-l706VcDkO45DE42xmYQzGt9INq43F+b3VE4bWVE8MPI=',
 RMBI:'sha256-H9uwpdB9C+vLSY629lkynOU0slm+M2ofsqxaU4MnUnE=',
 RMCF:'sha256-LkYnT3jbHmtp9sHHYOnXEk1lRaXQwB4OrD2I5dpOSDE=',
 RMCO:'sha256-QrvUxPraXAoSQ2ltq0taJ5aRAvjiu+mUgfBAc417CF0=',
 RMCOW:'sha256-6QLE4OKbHVsLJmgxeY13m/XmwdIREJvARcA2J91HFjI=',
 RMD:'sha256-lp3FfEZG4ENw2xFA4igZO3MEYKIFkRvBysunzjdAWFU=',
 RMGL:'sha256-Ah4QWh6FW8Ze0YClhfblbiBPudaHwwgl8ExI/e/LYOc=',
 RMR:'sha256-dVqFK+RIO/tXJhWFLDHXVk8/XOVjoOVA7Io747b+1fU=',
 RMTG:'sha256-ih8g67zaeYiYJozi2WJgAq+dnDPG+aiVNfu61qBCw3Y=',
 RNA:'sha256-CGj9u9AgAk9wFAh575w6BUV6Kzkf+6rPIgPpxOSi7CE=',
 RNAC:'sha256-squSzKOcB6nDKWbbw2SpZJWsbT2Gwi3WGD6RjMclqw8=',
 RNG:'sha256-27OCF5FiVKchaxhbCgO2dIeSX4+DysgKDxumPxO1Bzg=',
 RNGC:'sha256-igD0vDRLq/Gg7tZ5PkLd5zg/YcLaGpzvNdH3GrLT09o=',
 RNGE:'sha256-k7v9cwDLBMUfGrO2vpXLwMw3Aq3HKJ5wKM6ztiUNphc=',
 RNGR:'sha256-ryGzAjkwXContS6so8VRIakKJpAO2y/Xcabf6M/q8bw=',
 RNLXY:'sha256-5zcv2s5jwMQX6zdd6WYeLss/g+71RXWE1aQHZOzlfvI=',
 RNR:'sha256-q7nlC5wZ0uuBRZ9EUt/W0uzPhkNyeQJjMV3zgZU826c=',
 RNST:'sha256-ANXN1Y+nd412yhwH5TpN/Rgov2rcnhQCSbwBtFCwEUU=',
 RNTX:'sha256-S4Ff3s1t4qfNws2mhRZ00DHc1ZsRbnM0OwA+xGSTbUg=',
 RNTZ:'sha256-fGDdXgI3SMTUotn/SjcmjodJIhe9azRGQBznmPnHHdE=',
 ROAD:'sha256-0oiYJPzD1gmDN41l9weEkmdyzZjUu/8W51COhn6woNs=',
 ROC:'sha256-znfEiZNRQN58x6AwU15YZFQTELcSMEuvpEzahoC7tr8=',
 ROCK:'sha256-lgEFcUtClksOD3ej5EUsMGaH6KEo/FZ2Sor8E3fpi5o=',
 ROG:'sha256-SR4lahRM3hvX10EI2p/Pfv1+KWjVWUrvLWXF6MnfC+o=',
 ROIV:'sha256-980gkck96j1xdxeFOEAuSNEvHy1WUz6g9+ewgMp5vds=',
 ROK:'sha256-SNygc0DBuKY1quvtFPfBb7d87bjlWDgHUPgUWBrmMqY=',
 ROL:'sha256-BmIhVipL8tMW/kAjIE2eFpQQ9nRS1E+ee+rAROGEuaU=',
 ROLR:'sha256-Ck4wXSSg+U2dx/+gvyEq2W90IFj5RUvbIY/omlQxceU=',
 ROOT:'sha256-ZnL6tlE5yAuhoD4UOCQzouF3W7+pOPVpIL8BFfd6nM8=',
 ROP:'sha256-EOF6z9fo1wHv3In5OBqAhPFg+G9myKhnfWdPgv4CVh8=',
 ROYL:'sha256-ojbEoQM9IDNoohU9ViCiV/kO7qX1Hvt6Vuqd//eCCuo=',
 RPAY:'sha256-SPGVayj5uoaU5xpxy+OU/19IOM+6VDcpID+DhUeMDRA=',
 RPD:'sha256-u8wFE99xNRlnQOH8Y0gVfJxKYLwVAl/6Q9YjIlv1hgo=',
 RPDL:'sha256-pXNjpwh3GlApvUlMWWSzj2NxuWG8BB7SlzAoA3Ov3qA=',
 RPM:'sha256-3OYNW946KH8LYfDdvopye97/m6XiizUH+hjUs401YZw=',
 RPRX:'sha256-sc0yk8bc2lvVdPLzW7oVRM2wFFf2jkei3rYpBXjIAS0=',
 RR:'sha256-l/5lz6Q9kBxusRqMM/pqW9dFe1fynfQQVFlPPABv32I=',
 RRBI:'sha256-5v5Pt/2CLzmsG7n/G2yzAYIzQ/SJopETFSQGmwadEMs=',
 RRC:'sha256-L9sGOVLV+QBEEJXOHwws8g/wSOZja70O7PaI7KoQwdE=',
 RRGB:'sha256-l3Q+EYuckZ2vHt0IWcEQRf6gwAPJu4WeZE/QI3DANu0=',
 RRR:'sha256-+E/ZnAkUV05Zp0BnGsdiVLrfha4GOoyeMN+eKIUekp0=',
 RS:'sha256-iL1jUiTtih45zRh5AII/nQpcl4hsPC9UVuKCQzqThAI=',
 RSCF:'sha256-BX4OuVqrtbhqtBGKupf9e3litbVvYir1jfTR4opoLio=',
 RSG:'sha256-0ARv1YwuUPpL7E7cojuu7s3YT9ju6BOA7W3l3j1pJoA=',
 RSI:'sha256-ba8yDE7QYJcDsSigUw2tJ8vNePGzvzkjFwWMd/3Siko=',
 RSKD:'sha256-s3eKd2W/+BHczHV0+mLZY/qodFOwXBiRmCPf/Gz9mn4=',
 RSKIA:'sha256-KrEFuISbutk4OalqBRPzkcoAM77ydn6CfZvjs8te4GI=',
 RSMDF:'sha256-Daz4fLLREgXCuQEnl362fBrYvuW9TSmgzpJdANupIKs=',
 RSSS:'sha256-XYq7X/gDqvMf+In89lXv6CoMS2hwGLnzk/7yc1tBwRo=',
 RSTRF:'sha256-iacIqZHOBVwrLQeFkJ2n9hKQjzYxwI/LXZ/xL0qpZ4I=',
 RSVR:'sha256-uYYW6ulJ3jkEOGXrutGQA1t9JdrvHUl3dakmylGtf4k=',
 RTB:'sha256-ZKbbGcLDtfnku/56p/ZMESBIOM3RQbw4N5yZx/daic4=',
 RTCJF:'sha256-AWamhF75k9V30up5rHRZDHg0EifYGneJy8T+Wh4iBj8=',
 RTON:'sha256-JIoaYfWIaEiOjTuhxCQP1QFwfG1scOTZwgR7PeEl608=',
 RTX:'sha256-Ol+uZ8dspG3PfI5yaCwKEnAqUVspGfGpKj0D9c219Uc=',
 RUBI:'sha256-ShdzOZBH2iYoVI7zYCxEz+PklauuYabWJZ6ftADw6KU=',
 RUM:'sha256-GjRjSz41sSD1Vz061Y9nvxxNGWoe74usXif3Ys6Gw8A=',
 RUMBW:'sha256-meU0Lm/XhxhiK4I3IxGFB2+OKPeoEShDCk99DN8p9tM=',
 RUN:'sha256-sVuhGt+HvQsCuziMnjGR5wyq3VZL/gSuRxToPpD/3jQ=',
 RUSHA:'sha256-H+siqXRBI6l2p7+S6Wlx9zHSzEgzq5NYowbeMaByeCE=',
 RUSHB:'sha256-xKSauhEkpoXbM4ngjzaBijBosae4lgjg4sBCbqZh7Jw=',
 RVLV:'sha256-/yt+UEcjjj2jbLa3a+1saqDF7mAvBt4p/X7pMiDxx4A=',
 RVP:'sha256-doGYz7UiOKrhlwmVX2DgLHN2IvFMn5yxHL+VYHVJL+U=',
 RVRF:'sha256-jGezGubSkYgBNTJW7lnJRJsgiitKzrTsURP7ub+NHC4=',
 RVSB:'sha256-PFi4rjtP9KvZqq302J3/cPAE9+ZguxCrf7BWLWyKXd0=',
 RVTY:'sha256-4SZf/jIru9+HMQptNQoi8No2yCih1ZvaD5cmwSRXgAg=',
 RWDMU:'sha256-Zna+Vv7W/DBUEJ5J/28N352Kv4oe2kO+ra7HXofUH44=',
 RXO:'sha256-U1/PXGhyZn4Vm2bDq7nAUvTqXbwTyzUnIbTnO2m1X8E=',
 RXRX:'sha256-6ppumG4oeyGzfW79Wg2vWKTMfNg4xDV+s07Rpvjt1FY=',
 RXST:'sha256-YWWiVvECovS25ZPoxAVRFhkBRO1KBEqWZQBWQCfeSAY=',
 RXT:'sha256-yB/SX+8ZCNe5qKEdl8j+jLQQINKHMuBhmoMwKa18owg=',
 RYAM:'sha256-lk9VUA6YFyISqQcgCXaOFM1PdkDUbzXIJgHsrviD2MQ=',
 RYAN:'sha256-t9UbiYpLaSB+G8suvDk0T58WAMhI6KGXKJDmligpiTE=',
 RYET:'sha256-bNnpF6JvDXQmjb+G13upKMoN+9RRmq7zewIBwEitxOk=',
 RYM:'sha256-PEu6mVqdEs4npiY+AVMvcUFWfjdN6GsF+zQx1xRZZXI=',
 RYTM:'sha256-Y3i37K4tgJJLbuvjgtjXflR8NlXnB0SQgiti3f8mzpU=',
 RYZ:'sha256-2iPK8SsZBzAG8X5jbIdL6Vd1rOm9nuw0Z7vPv8zMCqo=',
 RZC:'sha256-h9KX7vnvyhkdbCR+WY8HxpMI+rA/AncVAumLPVRKIv0=',
 S:'sha256-Zh9kVaEaxFmjee/nixAL4epWMCE9zoiDah2i1JsXuZ4=',
 SABR:'sha256-4W26SUF+yLhrFurYt3RM1vJ59o4ATGZ1Sq2CVaRhFV4=',
 SAFE:'sha256-tWhxDsjCZl0Hshn75ubIegQaJeyLdGvnb0ZVaN0lrtA=',
 SAFT:'sha256-xKNDCZxbT3QHsBiIlXxPDkf/8qN/kFgHolFNOQGVgzo=',
 SAIA:'sha256-HKR15QS/ainDnmLTp9ZVuvSsOc+7kW9V0AyJfCj11Ms=',
 SAIC:'sha256-lkG4iPUbIH0KwieHjLT2CYKN+POdSm8AAGxdzu8+GYo=',
 SAIL:'sha256-V6HaahvqESv1f2P9sOZizb+doSykM3kj2vLezbGa3CE=',
 SAM:'sha256-jukQJ26eK4UibdaGF44YnnmyBIURktvNDUFlNi2NU9E=',
 SANM:'sha256-o52oTWHSSa1aI0mtLAEUHXDIsh51y8pCqmNVMbr7FKg=',
 SARO:'sha256-doscHZnmuCe4R3evx3fI1ETubw8nRcijkuPQDWM2M1A=',
 SATL:'sha256-gLSzPAjDobRQYxCBghMR35lwOMYfZbOYyAfLY2GgWZA=',
 SATLW:'sha256-ha1bHcwK31OsxArJGwadQTnc/8BfkrAdSQkH8n7vR1I=',
 SBAC:'sha256-KGTwqX29uZOq+n4YhSmRf4lzCAjYn/pbBp0oxiYgDM4=',
 SBC:'sha256-VgXVdafmDpqFY2q2exo0yAoeae+9fHE4m8cqZNWctTw=',
 SBCF:'sha256-noCsn2Dj1DcXCulR7YaJ18DP0WwlOLlMaZ5b/6W7vDM=',
 SBCWW:'sha256-r6YRFNhSLKprYMxV56NuljYUTnvH+o0zEJRqzaXQXKw=',
 SBDS:'sha256-vlJPJAdxc186MwjTFkEmG1Vyi08vgu/zFKbISlQI9vM=',
 SBFG:'sha256-yGr1fvBrSSFSNys9haqb2tm7PxaNtZ41+dkHFKvNsCM=',
 SBFM:'sha256-gqG+CxjqpMGY5eMZ9Xj2F2IaLoP7kRlL9ZPdni2UgI0=',
 SBFMW:'sha256-o6WAMUfKyihz0MSbRZvjoiImTC7w2gXPtJJiwpTIMd0=',
 SBGI:'sha256-qotws/L+SF9pVGKGYTlp7zkDZdUFEqm9SUTFDNanKiE=',
 SBH:'sha256-sJRf75GRjWlz/t0wlT5qslQUFvwjYQjrObgLvRYkR/0=',
 SBIG:'sha256-liUaz+tGiMdB2DqWIlkothj1iDCdEbcJT/Cuhsn+CnQ=',
 SBIGW:'sha256-9Zbkb6xFENextsoiYul16gGy4N2z1SqpssUs8mLUcPw=',
 SBLK:'sha256-mA44eUmxDO7+yA7OhxSDk9BZtUGjUoEU4z67v04oMCc=',
 SBMW:'sha256-YvQaH/ttuffY/gZp7L/zol1tAFDtLkjDbm4ukFd8L1g=',
 SBRA:'sha256-P1WmCltraKZYq1maD2oLprLv19D7QTlxqRzVTBV3RYw=',
 SBSI:'sha256-BB+Em45J6Ob8w35X7nW16YALWg5Opi8BSX4MnyClx3U=',
 SBUX:'sha256-vIk/DXhCL7aB7zrQcH78k8hJkkG3k98U1KgffBDVmhw=',
 SCAG:'sha256-R2nHOtMaeLNqCSYT4BAQz376qQ385W8pFPs3FYlJxqk=',
 SCAGW:'sha256-B+0h5Mq/0ly6A2hwYXP0En/IlSplTAsSI5bVoiO2sw8=',
 SCCO:'sha256-4erB3hSRwbI9/P+S+kFXJXSpW18QxYamMYLISh9i1I4=',
 SCHL:'sha256-pNN57SP7z0vpDux12DKhgy3nxvFJFUKXKfEkORK2yhQ=',
 SCI:'sha256-OTHNjTuBNi6sMnB9jHb2nTfmRpA4Rvh6NqfY9MzvrIY=',
 SCKT:'sha256-wv20QbpJPjjoZ9ctzPPViJVvBlKUB0iAtVklp6A/8jI=',
 SCL:'sha256-ZRHeOJ0xvNPH182RggGSbuj+px6aWifY+7vwSWRvJZY=',
 SCLX:'sha256-8m+c8F45cmPsrAT2fMTKnzXc1PU18ArmjZKlAervasU=',
 SCLXW:'sha256-AJRXtpdmiLpbYix56mnuTtNXljzrWDLDiQieGJE5TE8=',
 SCND:'sha256-OObhLHM7ZdLXTnfTnTS/w287d/ku1gXEKoumyn8NzBc=',
 SCOR:'sha256-rP5YD5kZojB2nO8JixXs9Rm8tm1yb705TY62wnuF+cM=',
 SCSC:'sha256-FNLAiLFuLwuROYHKkATR7AYZBbzaJNy1x0DS3KO8Zdg=',
 SCVE:'sha256-UdD3x/z8qZR6quVoTxmzFWoJLaIeyOxa/znJ9WLGLx4=',
 SCWO:'sha256-k6I50s+gviLg93b9dSRi0tmaAZ4Re5v91WgQ5aLk8AA=',
 SCYX:'sha256-SPQlsQ3RzYKK6y727w6RtUDrV+XUYVr8KFh8soHngn8=',
 SD:'sha256-8HqSLrXY3wk+iLoDLDADshrhspGU+cfVYHTv9qqf+r0=',
 SDCH:'sha256-29DSoiIip5KU6Lpo/MsnzbMKK9KU8hBvt7hnve77/3A=',
 SDGR:'sha256-/xaQzIZrFsUzcoczZFZ1Q8MS8YpVvxb+jpGFasPejmM=',
 SDHC:'sha256-XTbcQn2S8WIJA5MNcoQv9YzuYwPNcrAaClJ67Y6E84c=',
 SDRL:'sha256-V4JOOQH/eilQmfdUuBkb5VCmXVBbSwvce0V0VcrDgPY=',
 SDSYA:'sha256-n1OF71lQosOQ4hJYdHuHrFhVzHUIQx5Hd90YbWJYp2I=',
 SE:'sha256-6qDK6UFgBwOkrb3Cr7aR3rSRBY4naq8L7VCSF4D1P6k=',
 SEAT:'sha256-1+avphvqvsJGL8sg3RJFnKPwJ9yr2itr9qoDzElAXnc=',
 SEB:'sha256-/JDwN094ZrreUxcES4g/yCN8bVBhKdFKKhUZ24Pco0g=',
 SEDG:'sha256-M1s85Q0EQQcaRrECD1m3eCRo9FQ8OvsPV/Ds7icTaiU=',
 SEED:'sha256-7skQ6ptoyYG5TZF4uGr0JZE+dAvpCkWM0PEr6jjsOBY=',
 SEER:'sha256-OU0E3qLRbyKC3KPsnePdbnhkh3UZ5QxMdNo+hxdu+xE=',
 SEG:'sha256-0KBrpuOvUeHQFDxWhskl/KMpB0C6+YLlDDtvvo1R7zQ=',
 SEGG:'sha256-tzksnZAgYSihbqLnwpqcLYdM2WDSQ74FhZe0f2/in1k=',
 SEI:'sha256-IJ8WaZiodHFyUTNZUkpf8ku7hu3I5vF9KwKnkjVddjw=',
 SELF:'sha256-f5oosgWg3sTadUWzsU2uhRq4Jj5FimrkiWr5aKKi/LE=',
 SENS:'sha256-kaGuQf/NKsaQuFLPaxuzq2cUROasL76RN2ibbH/wqBQ=',
 SEPN:'sha256-5YSJkzJBMarRUirM3G7qQMFS6QB/UEdInJnjWA53APY=',
 SERA:'sha256-Bn+BUfTNF1eDM13P9TnDCP42G598Va9Ytz135vwIw9A=',
 SERV:'sha256-N+rKyAZaDESrSjatD8QjmbkFmHjWQw26X5lam+oQqcA=',
 SEVN:'sha256-xcs4yd6efTFrFx8lS2YHDxJ5nuSPnw/HMkbhek1KuqE=',
 SEZL:'sha256-xXZl1e9UOoThOpMhHRkrPG3MyLBx3y28NQ/xcjWqL6w=',
 SF:'sha256-YGWr91VlglEQyBbQaoAivylN6nj0ztI3b1TkEYKbh4s=',
 SFB:'sha256-iYdGySFLQMbr0RldhdXn1IKACagNKbODjkb/11Xoekk=',
 SFBC:'sha256-69FH5d/CkZjhuInm6hVuvz9chHfcvt6E/Tf3OQPwjXs=',
 SFBS:'sha256-EJ8Y8z7Uob1qrKuPkbvMaQcZlJjJgK5q5l5dN5uXlq0=',
 SFD:'sha256-aSttjsg6zSio8RroVawUSn3i+PX9Oyqn9ay14eLfl64=',
 SFDL:'sha256-5IsGhAKjAu9j9FkLLau+AP+mSPke4p7NHu7rCWz4LBc=',
 SFIX:'sha256-L7l8Mt3E+Cjdlx5tDd2NknZjeS8poRAc8/QqoMg4Vxc=',
 SFL:'sha256-418dATf5my+D7oy3ZjEIlrpx8wAhBTbnujh9QLWaY3A=',
 SFM:'sha256-d66cJzDp/HE49Po1sejawgwewOI/wOTJxLIlevH02Ew=',
 SFNC:'sha256-za+VZARYX5WaOnoSO37J0KyoPi56DFtAGdp6FtYoXnc=',
 SFST:'sha256-hjKBXp4l4zOQphl5W32324BGriHSuO95RpwldINxgGc=',
 SFWL:'sha256-Qvrw1aCnqwm4SakV2m7EAAymv0RO3vh7LksZ3LlAZ0I=',
 SG:'sha256-ecy0XGtEucmC+Q5HtnpdD2MN4AKeBxYLI2mNPnTr3HA=',
 SGC:'sha256-TDxUB6riPISCNFM6TcXVatqlm/E6nzhgUBPH4Nij7m8=',
 SGHT:'sha256-V2S73zQB3doVReeTm+JbiT3pEj0QQd985UI9nAGZatw=',
 SGI:'sha256-4fCjqQHtEASnlRdSZGUff62FWDHpumJpYCYMdSqNM7I=',
 SGLA:'sha256-BLEs3jNuCTKKhKWnw1kZp4LCfM7OT54rzyQ7uZYqMok=',
 SGLY:'sha256-kOelD1gj8lKMmeL9y6gwUFRHihGOk6+xUNiOFNiTtj4=',
 SGST:'sha256-LaC45vgMDBmt2aFOXPxKMRDiIG6LoUUxDzQt70Kwq+M=',
 SHAK:'sha256-pBBXHUmPGkqahhh2enr4KKY8tfXHaC0+Fr4+O6WjNsw=',
 SHAZ:'sha256-ZE5OaxpLCDGPJ08okCEye4bJmBdffiqOEqLSY/daV9A=',
 SHAZW:'sha256-aoLc7CrG6zGV5o28NV9anpxQOBpuCVprvZ2n8NiIet4=',
 SHBI:'sha256-5+46TPxzr3za/1da/7BzTnh7a1disK41AQ3wiwgKy0A=',
 SHC:'sha256-s9YYW7Fpn2gyLYB8j8WkvbgvR34JPs39epHWFCmuG4o=',
 SHEN:'sha256-Qf32hVhCcy43eNosiMwGGpH0B7DGtNbqjUADrhVANVY=',
 SHFH:'sha256-uV6ZHoKld4W2s2wfvabPCzuAj7dTmEpEeLw8MHDLph8=',
 SHIM:'sha256-rYjJa3BSTJE24KLQbWiCoPJQ60ntf7xnYIR91ZSwT5E=',
 SHIP:'sha256-0hGTQoQTlyz6U45YnRSNGWs3BQXDyCMtjMih8uYRA9o=',
 SHLS:'sha256-D4/S2mt9Hl1r8vA1FdTpJY00+FvhBPaEQ4TgeQyxgEU=',
 SHO:'sha256-UHKmBOlPP80YD5Qig2d54FPyJVL5RQXs1ouChG+7zjY=',
 SHOE:'sha256-XAXIIvGH5ZF8MzpUnZppnkNf76s2QtCiE8c6fpE6JAc=',
 SHOO:'sha256-F/hL9h8IfBlpqyHgCHBnvvdKpda3tlmOzfPxhrFyaKo=',
 SHOP:'sha256-IqdyOcMWbisDttOxpaZRRAcI0m6DSlJAsPbsdIt8EVM=',
 SHW:'sha256-WrywNt55Z0hCRen7T2UHCVsTDFHDtvCNFLc5S/scvlE=',
 SI:'sha256-ijHJA+uRQSTx+ef868eShZCOonnWTP+mHJ6XPOflv8U=',
 SIBN:'sha256-IIr+uI+lyR7eBPxwdAjtlMmiIlVGT7MytnJGF/QkYQQ=',
 SIDU:'sha256-jz0Ez+JCDcMmP3tRvj1i0fFPe65vm8kc4eXSqwWW5CQ=',
 SIF:'sha256-Px75oIkoF/hI9ZuqyDMmwyCwF12GFkQ7451NnulXK8A=',
 SIG:'sha256-ESYqHOGj/7Kl0vMv2/KMUhD35xXMsnbEJA3y+DXthZI=',
 SIGA:'sha256-BZCrRCCIizADYC8zMOukLR+polLRW0MMf8Wl9mManTM=',
 SIGI:'sha256-/0y7LJn6CwhnFt6fkt7Dd2WoHM/GNEq0xB9+WpapEcY=',
 SIGIP:'sha256-39CFg96HUSG0WiXju/5lIlWMNG/koxsJ3E9Vs1sf+U4=',
 SILC:'sha256-pmQHIl1pfTO8GPOB7BrAYI1CuwtK0oDHG0ya3SB9wY4=',
 SINT:'sha256-r8OKPx7nN0byvcKjCkxvFmCpq5Xl/IidgyEmt4D6Na8=',
 SIRI:'sha256-nrHuSNdpiYh8WOCoIn1eOSiRmwwU7tW8vaRBMFDngds=',
 SITC:'sha256-Mk8zLERJkApiQJYq4dz3mOLL7N+EVW/kprPHbiwrFH0=',
 SITE:'sha256-O98f5S9ij1WkEw3P/vz9t1wisJnnxSWZldOYHXgGB4M=',
 SITM:'sha256-lqwwOjB/WBhdAbQkYA8bSM7LKdr3tQQKtDjX+H457DY=',
 SKIL:'sha256-V40ZYSZQt/wYE51kd1ivzNU+A6Px6LUd9kpQdV+3QHc=',
 SKIN:'sha256-SjXMjKI7qb39hG/9F/f4q3bWxtRlKAffkto7CQSUW1c=',
 SKKY:'sha256-iRSToRcPNnrnO08Sr2uPXCGXkdrBQmTfBf7sGm5bypM=',
 SKT:'sha256-79HMi0rduRcfjyMPDO/lUlrs7o0XjASZL1QwCcO7B5c=',
 SKVI:'sha256-kxE4eL3+WxwENTx6PdOBKutPJ9uYMLicPgD2M1Tc1B8=',
 SKWD:'sha256-w1HBqzRrP7MWL9big1xdpIpWm57QYuqx1dY50KQiQkE=',
 SKY:'sha256-i/XuqmsPBfLzVhUZGuV6UTqr5Ol1cCTSuA5s+Mt+G1s=',
 SKYD:'sha256-KZlS+mmlnMbRArtxD6P0u2UuSeLEeR8MBgMFGZs9UeM=',
 SKYH:'sha256-uYs/HEya3xBO4k+IiAxlpAlAR1V88liRslGAOpMyOHE=',
 SKYI:'sha256-Mpxt+7tfhiv87FbXKENS7iQkY7dwijpAJxWOIezuMwg=',
 SKYX:'sha256-7nvmwQf0o6vtPXMRnrHcMhrb8lsW7Ie12Hc+KPsSeuo=',
 SLAB:'sha256-Ygs6eJjqmZD2sZNqA6aLhW7pMV++sSlqZgjnZC2NFkA=',
 SLB:'sha256-VRegD+gARDgIWjtISGPRbKyAq2nAYGJz7eG9utiaufk=',
 SLBK:'sha256-vzOWC3390BmFxCqjhJJIuszssTI0szx//H+B+on03O8=',
 SLDP:'sha256-+PzpkGA7LwOv+UyYhul3HGLjQdLcp+TxaGC2CbFj4/Y=',
 SLGB:'sha256-RrJtgRXaE82q11Q2QfRIRjRe9/vIyKF+MlQgeEh/hOA=',
 SLGL:'sha256-36iJruvtnTaE0MzrWgF0rzQLb4bTUDBFeDT0eX1daio=',
 SLGN:'sha256-/MajPQra2hDGfJcyd+WUrWUcgw+wxnhSFGxWCstVod4=',
 SLM:'sha256-52ysmcSC6/TGQ5jvQ8k8xHGCWY8nU/fKs46l0iSTZXE=',
 SLMBP:'sha256-NSviH0v9CIzWCe4q5mwtZaYNAg553jUINCfVxfIbL2w=',
 SLN:'sha256-+C+XAllGhPKiSzfdR1spI2fWiOsIDMDEcAlGeXVzZ4o=',
 SLNCF:'sha256-0EfLNXSyxy8Pu2ybQWqV9Fibs9GPuHnkwWixbpP05BA=',
 SLND:'sha256-FRwZjEoBdtXKCTPAUfxiDQcUwrQ55UV4JxAbTszxSpk=',
 SLNG:'sha256-o5L7wbJSYvvTXmt8v/zl0vlPt/kxAITaRlS9R3Yw0QM=',
 SLQT:'sha256-J8VXr9rzk95M+9M2gjEBYkTEBSmtUhLk6ch9mRuB46U=',
 SLSN:'sha256-RpsjGDuEINN15KE7oO3NzDc1Trsv0rxmE1gw7VLQKrg=',
 SLVM:'sha256-szB3n4oRXhNQ7WqPbEwl6MEGG+T2c1izEcAB9rA5CLs=',
 SM:'sha256-QhNtz9//fC8W/i4CgLe/yYJQULjJkpFApOVRXT2dxxc=',
 SMA:'sha256-nej1WV6mNn+u6vGS3NG9BeJct7wJha8NuQETcJdwH24=',
 SMBC:'sha256-0++VEgUzWztfVCan7ZPxmhWCPfgpIrcxMC1hqPZIqY8=',
 SMBK:'sha256-X0F1E3kKNq9+UpUl4KVj7flhP5e2bb+ovHbi4FJJLG8=',
 SMC:'sha256-IxXs4rHCBYijNrI7+gX1hE8EGjWFiWhNgPJ0JExUU9o=',
 SMCI:'sha256-1xkFrLxZImbMmqvTNwCG19JEVny46HxzGD5wTOLLBpk=',
 SMCIP:'sha256-lG8SCg46Ngy7VMySGf3abCenBz+7bnrjrahAShxj+jU=',
 SMG:'sha256-GkJz5hztgEkevSMp053DIrOtiuv3wyrH1ryXTugJ9F4=',
 SMID:'sha256-v6Is9lHNDCyAtDRk8NztTzkItCO2JgTUluKiLVQSBLM=',
 SMIO:'sha256-2Utj6O+1gvIloIQmdXHxwqo9YHqnJiGISWeIOFnHVHo=',
 SMJF:'sha256-StynLZgKzXKq7VV4gElSO7GeCx3RZBvhrfwy2QoEy3k=',
 SMP:'sha256-hDwUmGl4I7tBgQH/PVpvoErL063HW4sq8kA/Ef5FfUk=',
 SMPL:'sha256-lWWiOUDj6T+jAHjvHCmiIoyaO9JZ5qYWaXjTLUyyV7U=',
 SMR:'sha256-dK+fxayPa+mhujycNTGLkkOqryZtLEBf7N24Txmrcpo=',
 SMRT:'sha256-x6iS8FA7+5E+EunKpJh/RFQy/kTSozRl1/U7gY+TIH0=',
 SMSI:'sha256-KISvO7d+oodCvM9RFKJ2aT8rR6yHJjVTnpS6lEXg2cE=',
 SMTC:'sha256-mkZIeGA3uUkBHr31Is2CAzPuZb153LuMocy5VXrVdF0=',
 SMTI:'sha256-FMTap95/EIii3hE2iL2R0+JTKSGCHsdxHKkz7LnvUjs=',
 SMXT:'sha256-YzXVUi/F1LK1fQ9c2sKUTC2wvgLKyY19gaHZAhsR9DA=',
 SN:'sha256-WDh87Hy4qpoZArDpsBQDjANJ0rc53HxPh1Aw72KrScM=',
 SNA:'sha256-qhXYBI9Jn4P34pXvw8zVLcgqUK/FsWrWTP0DIay6fd8=',
 SNAL:'sha256-a64nb9Fd7TUDLIIvSNPQgh9SJPaISWqUoSp55CK4xCs=',
 SNAP:'sha256-/aVpiSZX8+0jAQgO04GkWAFd+6VYdm5cTmiQKPS4loQ=',
 SND:'sha256-cXE6rW22mmyo/Qwr3gq/0JGh92IS7lvxlnKDv+9+L2k=',
 SNDA:'sha256-dajXgqDqPsiBiIsKeNLJpNszfwM/DqUtNgZ9EcCcN74=',
 SNDK:'sha256-LvPKjvG+EDwsaBTP/dGPVtiBUgVmC4OQmbWUJ7rPi1Y=',
 SNDR:'sha256-jnevDrljPA0J5Sobh0v4GURaqcwbCLfZSBHRxa6jNl4=',
 SNDX:'sha256-Xyax4WoxKdNSDIgbdumHq1zw4hVwH08pAx3wrDhsYZs=',
 SNES:'sha256-m/UGW4XslYs7lOCN6Wia7hT8+mQf5gsC/+LISTvjixg=',
 SNEX:'sha256-YUV95DvKPdygszyemYLEl2jC2Jg8aa11i79Z5bBn//Q=',
 SNNF:'sha256-mSMhPB5wCpc2Oz1Cx7sPZLthNZ+YIUWVRASWRmIy6pI=',
 SNOA:'sha256-fDovUvKgUymxP2sRW0uzJs5amPtwGPi1TNFhXOyrZzI=',
 SNOW:'sha256-+MBIXWW/84v+TR1xxObZXV+QXxa3ESRikYDl5pa3KQg=',
 SNPS:'sha256-6YUJ0Cpn/jBwnIzCgRBWKOgwySxR1SH69fHCOl246u8=',
 SNRG:'sha256-DLq+lWkUWQGYaAVj+efi37I5RJAHlKf9xX5iWYSYDH4=',
 SNSC:'sha256-c0nzoz5xmJY8a5fhdK4nY0l7wImzD+wK59v8+t1M2vc=',
 SNTI:'sha256-Ekg8VGszPGqOpDqoaCi1qlhkXQ7TDENMul51yW6zJso=',
 SNTL:'sha256-JnelCBa/FMIB7SdofVT72LEn3Fs6DcyEWZ/GIWet8pg=',
 SNWV:'sha256-0VREzvgVcTaD7sQYihmxmhW8GRjATpfF5XxP5d6+Ekg=',
 SNX:'sha256-62nHR2IwAAAd/CF+AUoOXSPtL7pR/DJ+7LOtjBnJbHk=',
 SOAR:'sha256-1OEiDY/18T6elsz3YEot1In7qxCAdd10Adfw4F/et3I=',
 SOARW:'sha256-alioyDWb+ZB7keVBpcl/5E7d7UNHgFhmqUeGcsKIzVU=',
 SOBO:'sha256-xtWpKd5UZ88Dnw2qotC2DQONjgeCP2hMMJWfrL9ehAk=',
 SOC:'sha256-WbDnY8/pf6a79Y2bcT87nBhmOsR6gN4JfSbKT6QdYYs=',
 SOFI:'sha256-DRC8pztEGsOXTjKr9xY0drOgIgMsUUNriGzd4DgH8yw=',
 SOLS:'sha256-xN9GkUvpujIx3LoelhtZYg8bllIu07plppoEUy8a+gA=',
 SOLV:'sha256-8FAd/qgNuCxnrf9wpZmQ4+AuTev3TnlO595CJcFckRM=',
 SON:'sha256-Z1nXOegsd2mWrdqg4NC933wnlMNe2rEfqxva5ktWl38=',
 SONO:'sha256-Zd0JqyNat3jjIG/aiOZuF7OWf2g6G4NnCNAzf1CdNBw=',
 SORA:'sha256-R4pA8ZwK+Vece9ifLW6WzADLAJ8AoSS5STGWPHKzbI0=',
 SOTK:'sha256-89PJUXXCYodeiVbbb4lah6gNdahYGcKd8aBwQegsN9c=',
 SPAI:'sha256-5886Z9oqlm0U3/QTQRAn3K2HfWZTR8LQmrHQAdZfleA=',
 SPB:'sha256-FdUyTHW7r33HPxgGhfdzZ8uSYbjYQDn0wU/zqEtbALQ=',
 SPCB:'sha256-o6fXTtnR/QoP1wr5CMM8pzQi2yGao8xFE35p20goNfE=',
 SPCE:'sha256-5VCAw9HkIsOwj2yNAJxROV0fPdFMnCbN0uw4ykrX2tI=',
 SPCX:'sha256-1NgpitsBtAUKCeBWiUU/oTeDW5xbDJO+QcvnIKE3EOk=',
 SPFI:'sha256-GJ47OTz8vsMNDgSHH2lHY9nsjNeFntBPFRUQMT+9LOM=',
 SPG:'sha256-Jf7wWXSNcYcU/4uhK64R0DG3blv9RCKz2FJ2q7wg9+Y=',
 SPGI:'sha256-coc52gotztfX3HS3u9cXZ5FexLDiXMX1MipuAIjGXEE=',
 SPH:'sha256-1jGqAXfYeALka2Ci3mDlx/R3OAyHAH2ckEwShc69nGY=',
 SPHL:'sha256-ZAtPT1a5WaB58b1CqpnGt/B28m7Dtkix1ACLAB91ht0=',
 SPHR:'sha256-PBjsAe2LJPMSGCys1q7/Bjqm0/JTeb5UgTnK8d7ynZQ=',
 SPIR:'sha256-U5hiSGalnUfPIcjMoxpD6AtNSrV8A4rtVUegRasoZ6A=',
 SPND:'sha256-Nlzf9dDFXn07V8xY+8eBgw8kPvsSKF1I/ZsVFsbECXw=',
 SPNT:'sha256-FKkTpda1oxGq+MXMb8Zi7C9QBXPRKfpBbWrTKnBfrZA=',
 SPOK:'sha256-6/PS99bZ81yLFwKdxBLYRQJpHZeOujPUOrLJ8/x1NDs=',
 SPOWF:'sha256-ndloG+tLbh/hLmSnN5dLHBNmy4fcsrJmqrcxReG5k8I=',
 SPPL:'sha256-kgnZ4RcOkIXsn5VJF/aaW60tuanUqhSGImlf587XVZ8=',
 SPRO:'sha256-lbdQfaCLBYmmgf7+Udj4XAuqltTTsTzSMdW2uccBjZo=',
 SPRS:'sha256-iz1yt/9tz+UHtryctjwRVHAzKVKfZZzR8BbsZAwjWGI=',
 SPRU:'sha256-tVbEioyb7EUPWiEItiut1l2tm2obqGdN+clfAC4Quwo=',
 SPRY:'sha256-Zd461T3Z/dm7OWq9A2yjwKMtFH9DXTxsfR3H8T+76Nc=',
 SPSC:'sha256-9b+a2n9XvmIxpTWp4AF5zxNuJoZxqDt19Uf1lMSgG7Q=',
 SPT:'sha256-pnZAYlE4iEjZMh6iamJheyOVsr70ECALj/EE1x2J/X8=',
 SPTY:'sha256-DuE6tqmn8YPetZ6FljuZdzgTtjEacESFMRVyJ0BZq/g=',
 SPWH:'sha256-e/CMMcn6yQEfjBqT4R0JZ3EPRXdDqMdIElH8m2R8tC0=',
 SPWR:'sha256-MJaestNf9Em0C28rMJEm7Vfd2QhMd609FV93U8FuhBU=',
 SPWRW:'sha256-YJgotMysVfLHjxpsjK+Ti7E7Gu4/UNEqFfgYFZoHc3o=',
 SPXC:'sha256-NsGKh+Sp9e3jUaGYTcME+3TN1PFJR4HJvtqccbIw/uA=',
 SPXR:'sha256-VjRaDgncMF3EnBUbnwLiCICo1hIdcgNBV6kbjy0XC/E=',
 SQFT:'sha256-pNcWp1LgNyKvEJXKHRFH3QjubyGaHMugrSPvkGPDHZQ=',
 SQFTP:'sha256-OPXL2vxhuiP8nXDlUaYJgwDKN/REgOfkF0cSmUbyePE=',
 SQFTW:'sha256-oGkR+0jkx6GO15Qg64g5BHSSYzF3zWegepHg54RfCR0=',
 SRBK:'sha256-7cnrRHcp4L5y5LqR92arMNbhMmOB1C3MlOAlGo7s2TQ=',
 SRCE:'sha256-HdtX6MhVN+6xD6vHnvSBo9BFe50UGJdWONrJdMDT5wA=',
 SRCO:'sha256-zhg9n0ygXwDb8DTrG4wwNDdC4et734RbU02F8mco15A=',
 SRG:'sha256-FrLk3NfGSMQl9u2w/wSJ8mgMCgV423x5P3MYv2BnZ8o=',
 SRI:'sha256-UecwP2xeVECpsiCe9tPqiCuyORbr0LgWaekpsYwwhWg=',
 SRPT:'sha256-qW0LKVXemBm8pUAOsMbnQHBMcr5bfZ/wD9ZkUMFMyo4=',
 SRRE:'sha256-Hx67DC7uLDYz+YGujLX7muHBLOMuA8F2crzIdMuWDcA=',
 SRTA:'sha256-iaLA37ZMSngj8NrZebAn+2P8Kymi562Oqx19ZxmM2PM=',
 SRTS:'sha256-ZXuqqb4xQ1e+2oU1ive7jDp/dv80wzJOBIuGo9brpis=',
 SRXH:'sha256-k4fQP8SKr1bt1Rn1tohk3sEDqhqMvupDTdhIOu1BQ00=',
 SRZN:'sha256-LH6JIMXyMSkeYTy3wFQn58VwM0YM4dPp4pdAwvobszE=',
 SSB:'sha256-r2d3DjQbVFx7IXmWeMV2qIKuwTOyMAQUkLmN1e9Ulbs=',
 SSD:'sha256-OGGHQJ7zBGZSacDpwMw+Nj8XFNYPRly1/HoaUZQ0aK4=',
 SSNC:'sha256-vjXHA1/vr6p2tSrKHB3C2lHAJ7QSb+G8iTpfAafOHU4=',
 SSP:'sha256-tdaWrzKhGfiryHq2y6HQeGYKk3r8Ly5ybADLcPpiqNY=',
 SSRGF:'sha256-rq8jpKxMGoMKbbGc8Eq5AXb8P5psf/GH2eNxfEhylLA=',
 SSRM:'sha256-QnfezrLvv4Gde2bfjS/TKetdby33RkEcLnIvoi0jKyU=',
 SSTK:'sha256-A+kzpTCn3oCPAjNeW10kQc2mMuYCmzWvvWY32hmd+AI=',
 SSTO:'sha256-B5AoeL3C50d6O6MGkxHqTZAe0i+SzjMRIQbMLXxYj5Y=',
 SSTPW:'sha256-OxlIqQ0iBqC3k5OWn2zQ2wR70jl1oB4sR4+MZtcmgK8=',
 SSYS:'sha256-s21J294uOXEWP7d6Rz0zMhv05uL3sOlAnABFpl98hns=',
 ST:'sha256-35v1j9KHEX8XCbKjbtQNxljS0bQZaJ6ZBVrZcjqqzSk=',
 STAA:'sha256-K7E3mazNcntxK5hOVDcNKWa+nzxbqMLun3/dEPOt+rk=',
 STAG:'sha256-Ix+hOuMGl8/yppwaG5Eh6xuQiHWoYcsXc29hml8AgVg=',
 STAK:'sha256-Yo9+VwBrO2o3AaSHqm0RaKHLoZc74NZq7OoWiA55eAs=',
 STBA:'sha256-HQH2zyGFR0u8WuXaB1a+bNnEvS6p+2Il4jxsMxpGZ3Q=',
 STC:'sha256-1mU8WsJOH2i2CUS3hU9GlUX07lTvgOxB6KW/vr8I9Ws=',
 STE:'sha256-vXvp0ElTbp7KKveLnb/oLRwrMpHGOSkpkWBXVwEKwMc=',
 STEK:'sha256-c+K/yufztvKwCEp4RV30MRKlW7mc1BOFd9acgg5jckE=',
 STEM:'sha256-4+9/Q0ol16Gx0QNthGg9nDw53xU5NbKpDo9t4x0s5UY=',
 STGW:'sha256-gAFBNyb88OTZTfHaBLT8iuT1HeaAU64jd70gaQUHf8o=',
 STHO:'sha256-lgx9h1Tf631CYHZ2WxK1xaPYP8Z2lV8p8+PYhkUT9jI=',
 STIM:'sha256-1dlT3PJJMCM5b39ZBhkTmw3Gn+cueJGNS5Kb3GT88Xg=',
 STKS:'sha256-/xaGxTcSj6I/RrIvyS6CORM+d7zEPRmWYFq5nwEvN0M=',
 STLD:'sha256-DK44pPHmb8fO4GwjUdRT5ssieL4E/7EAvpiOOlS2ZAc=',
 STLE:'sha256-4fMQjd3ZwEli7E9ylvj7ABwq6R5OsU4EK/hvpIMKjzo=',
 STLN:'sha256-NmjC8prSy46vhPxEQDloyWyb1/Dj2k+fx5x6X3WWBWY=',
 STLY:'sha256-WJ01HakA36/mkQ98B+jKbZvRmsyBCoz5BGtebyrY6xY=',
 STOK:'sha256-fRGyB7hh+12xyBbdlYadAFDeqI18uPjnedyhQim90lA=',
 STRA:'sha256-WGKPc4t/IDlGq4AAWx6voVntJKZvPl2WmqvFcECs4g0=',
 STRL:'sha256-McC+snAR3lmfU+hDSw+AKs4EyC9VGp4wImMj55j9Adc=',
 STRO:'sha256-1ZShYxxTpjROgsPgS1niv8ejDr1A72ztbbQofLv3Yrg=',
 STRR:'sha256-AEURY/fyDkZJrL0LnXFqKDXm8Xx6qT5M4yqchPKKC30=',
 STRRP:'sha256-XHSAwhwWiJRxJuaz0BwMJt8jvJIJeHh22uCTxURBUus=',
 STRS:'sha256-lICrQ2CsS/iWzzbb0Axa8WhnGTNdTvh62GuF44LTj6A=',
 STRT:'sha256-XYiJAtn6dwGwy7VY3wmeKoBakX50M8zG91dS2GjOxHc=',
 STRW:'sha256-0PR8IfS+NRvdOd3b2QFId7lqj2D2lP9c96XKPktAsw8=',
 STRZ:'sha256-SzSLvH9v89POCmMCITHE+nPERY++vL5bkzFa3Vye/r4=',
 STSR:'sha256-Zi/+BienYUCPVMaU+9XXna+PYF30xIbk3CcwKal23+k=',
 STT:'sha256-xRHkD+GNjbGjWWAZeBbFGBgTeSer/wK+L7y2g1/BWpI=',
 STTK:'sha256-iKTJbDMlE3Bc/sbg0l5zYfKCsn8qaRJP/vat7LRKHtQ=',
 STUB:'sha256-0SwmvqCWKGtEV8jMmIT4mV6yzaStoq1yez0Kov2s4hw=',
 STWD:'sha256-zKx8iQAMX1j6itHgroq9rf/20BQa/UYMq5iSlra8Nig=',
 STX:'sha256-Nmzsm8gjAWj+P7bBrP4sGtZP251jJx437kvVNVP4nTk=',
 STXS:'sha256-6rs6zfGZ6PgeejlH7foVhD+0bryXWXE7Pg2pa4bdEY8=',
 STZ:'sha256-ZsM/kDMQpIjlBqVguloUy0nMa9/ael+jzBetkoukcpQ=',
 SUI:'sha256-jLINxcUZQYi9e4NtCy/3nUl89FJZU+1KFt1dhuvFJT8=',
 SUJA:'sha256-2QqT7INNek04L6hpyoXOJhpbKbvvOo900qGoDYYKNz0=',
 SUN:'sha256-0NDzzgUeKLg4qbDEFMMCuzzfOg6WQk6SWk3GdSLrkck=',
 SUNB:'sha256-3FJokuH6ezDICqz7UvY5HCEB9Mbwlh2hW8y/gC758TE=',
 SUNC:'sha256-Nofzfymy+8qnavJxYTSrpEEEy7s80gcr5j/GFWzQ0XA=',
 SUNE:'sha256-1Hkouw3UhZJdCbzQQ/jJSA8GLD3mKpxYxRF39QPYBcg=',
 SUNI:'sha256-WVRJKUFDyQZzPdnc9fmWGlsgwdh92KCC9ieBRhIuq58=',
 SUNS:'sha256-GHwPwcEGMRc7Qq7qiFlS/unhkEopvs3DjPkAKgrx0oE=',
 SUPN:'sha256-BoUtaOWefAZFY8KAtZnrw7g57gKqj6Q8hp4/0zPwXIY=',
 SURG:'sha256-TMwYbn9sou7g++nGAL4+FDaxmVH5EzqSzYcrWvoHdMc=',
 SVC:'sha256-CWY/qL+UCnw6LgNseVe4xtz4YcjYtExniqyguUY50kY=',
 SVCO:'sha256-c4Z/5FIE+uXWHE4+g2M9wMv3wOzv2VeBLl6UBWBx+JQ=',
 SVMB:'sha256-QDYe5TX8YmU8BCRlr+/wnjpcCj9YMnNhHmCbtynC864=',
 SVRN:'sha256-Uyc70Ksq6LoWUoSytUjUcfYuLwkxMNRUZKtW4WNrNSw=',
 SVV:'sha256-FKZNpyf33xWOr8QGZmPzvl4eDgCzPjU38hxOhcJFILI=',
 SW:'sha256-qCpdRlWGqIjQT5QF7z4P9QAPWB7YxSyleWXchFuFgPg=',
 SWAG:'sha256-J1OZXz540a5kTal7S0P+lRr05Akk4xJd8/sA/b/AKlI=',
 SWBI:'sha256-HGiOJ1/Lb9ldtJS0wimiz6j+8Zju+94UMrLvIp+CTkA=',
 SWDR:'sha256-+5kVzW7mpC0OBaHz+h02l9t9shYvCKhPvGQEB7QgE5U=',
 SWDS:'sha256-4kP2Bw9GHN2bVAPeobUMuFI5aDnW8ZMxoPTOaNeioZ0=',
 SWIM:'sha256-/YeRLutJzzHa3w2oM+IPTLMPxjKIr12rsZIrW3/fDHU=',
 SWK:'sha256-U03JpInlLiAUVcVnFP130oxAGmvm1hTyQzFUVu1WTTY=',
 SWKS:'sha256-L65KI2x7FO8WMJbbjuAUM6ul5b9cxaNgN8FrXMOzcbY=',
 SWMR:'sha256-1+F7MsZf0oAa7VYKbypfJefN1y/IXH83EvV4fesEydM=',
 SXC:'sha256-p5iWchlcGbUCVQyaC0/Y8HDV7tLox47xOg9FYJpQIwM=',
 SXT:'sha256-U64HDT++Mo5HixUX4gAq6P/LyUiGFUdLokY4o5c2rvM=',
 SXTP:'sha256-aevwi7KnE++KAkveIHm2XJQPTixSWg0iZKTRUI0JZQ8=',
 SXTPW:'sha256-ZrUrGbKYld3b/UX1VlRgnaPhjJLgI/B20TrHQHv+PQI=',
 SYBT:'sha256-fkVFPqqj/WyR3+r+Qw5nqUi2RNknTbfp80U2ShmJSDs=',
 SYBX:'sha256-rxh5E9V8c8vLIK+Od/8rx4/qFAsPxm3uVHOSRsx9Cus=',
 SYF:'sha256-D9xDTKAjQY4UkGdyS1yH9L0OVqRxaKnndfSocW0ggPQ=',
 SYK:'sha256-fci1RbMv9SXMvKLzR2k0PJ2JDVXmf+/UG0W+5Z6WzUU=',
 SYM:'sha256-M9UfSNmkiD/0UrX80kocDndT3bnaHICDsmx7B8ueEe8=',
 SYNA:'sha256-TY1z6n4cCUr+TgtUGPtpdx5K/40gAGWBaPY2QY/AA5I=',
 SYRA:'sha256-Jt/YPO03ZE1MDHhAXNnF0z1qGA4GU/Zso93T7ZSTfGw=',
 T:'sha256-1RA04qWhjftultQqej7jDk94IvkoMPijsbmsQLlYxvg=',
 TACT:'sha256-ilg+7SuHXNyY9l6alL3fX9SsksmAy11OwownciVmkww=',
 TAIT:'sha256-Z9Nd+rDED3vq+am2EUNOcPYtGvXyE7r4q7vnlpEcGQc=',
 TAL:'sha256-rRF8hA0vmq4Y1g1uL5qZ229qHSs3TkqX5G+wtt6Ypfo=',
 TALO:'sha256-kO3HxZx+0nlYCROhTyHnx5Z5eEhQj48I6CqYJ+CxTxU=',
 TANH:'sha256-BzWAlivmRNIMqSwWm2wiGBQi9c4wSI0QEpJzJ0sWkRc=',
 TAOP:'sha256-q6j5s7++t0ZTfI3H/xrvwdxSZ7qt5lDJZiucfZ43iGo=',
 TAP:'sha256-fYafuzQtGjTLr2YnRbPvAMQvOgTTX2h8p6P+k/yb70c=',
 TARS:'sha256-Vqb5unVWeYb3TMvezYeemrMkaGr4VTC1INKeCBR0hDA=',
 TASK:'sha256-a2wq7pqKr+iXNvjYt5gReI2Q9dlm5F9/1W4YzXdolQ8=',
 TATT:'sha256-KlsXnUHA/yVERrGvaj4DT4rieU2cD77tPyZusPaA6jo=',
 TAYD:'sha256-KKZHWu2hFN8XKVHRsnrF20pp0zatHG0To96rQ1ZFiE0=',
 TBB:'sha256-EEIVSeF1iH+BitPaHca7gqSwL5E70N60u9DWN1yq+TE=',
 TBBK:'sha256-yfdQaWHJCUA5sR67cXl5gMIL1av7twG0YKfk4wXKnvc=',
 TBCH:'sha256-eoLbEA2mdDJQsok1e6+tPApgRJVOnufC7nyg/r5wMVA=',
 TBLA:'sha256-7y7aBeSrTkkWO1v3FgxPgWc2P+sj6nohNbTe42H8oZo=',
 TBN:'sha256-gWZ11z6Cs7JDy+kUAjxQLJomZH2btm/0etmeouDf8no=',
 TBNRL:'sha256-Ful7EjDlMFXBP1cHMOBTVceLwmIX17GhGIpYBvL5Q9s=',
 TBTC:'sha256-Bc1r+YIWe/8kdJ4l2uFY6v5IwxOxc6mmz1xUKp41xSY=',
 TC:'sha256-IFEJmpdBTedPKyu1qOYqzEvfo1tFOuR1T90dHDUxKVI=',
 TCBK:'sha256-2aIaDMXg3fjkBgriFYtd6aYVUyEHDBnE9tPwQpltvzc=',
 TCBS:'sha256-ywLLVBN5eVWDpdRFvdiqEk9+JzXiFOB2PYywIu6CTw4=',
 TCBX:'sha256-xWxgjjen9QouDSLIDqVSqMoBKj0D67vHS7Vko3s2qKU=',
 TCI:'sha256-NIhBVuCW6eSzDqjPqWgG6Rhk4CS5XhauPRAFjbpa/34=',
 TCMD:'sha256-gdzc5kCVBDjUpF+p5j/waIAosff6m67dPnnetrFnLIA=',
 TCOM:'sha256-1dQzo9j0OG6+bFiwCO/lhkDQUTLvOcI1/CMJa34mtuA=',
 TCRG:'sha256-p2dwKSiH3iPKqZWd/rLhm/qMMRRZ2lKugNsVh7ISR1Y=',
 TCRI:'sha256-QSEHa9afPZrzrQlJo+aTlTswzqx/S1vFgGYiTf2FO7I=',
 TCRT:'sha256-oDDE/KThRlOa+Mlc3YjObSkg3Cm23+LS9joN/4vfao4=',
 TCRX:'sha256-yYIq3FkwpjPfHysZm4bbsslHBQdAy7OvcwucZv4NH9w=',
 TDAY:'sha256-g0okb4bqh08wHYszdyEtV0/eJsDP6T3VAI17N542v6M=',
 TDC:'sha256-VtUAynXswqBmA+SBQONHfa5HKF7EuCx2vhJSfXqPdPk=',
 TDDWW:'sha256-1OE38LbTPuHpajGVvdq8DXX93Lj4GJMjkvFCPaQdoUk=',
 TDG:'sha256-5hGHIe1OlryQVuwW4jDrMHgRlxi8OBWgkIxtkR36zvU=',
 TDGMW:'sha256-xe5U0uNnJ5pQto1vE/KzTqlYqqQqZrvz/mMN1/nzWPI=',
 TDOC:'sha256-JGMvglEDC7FnP3okNEXTTq1li+NW/wC5Dkd3ddnYx18=',
 TDS:'sha256-tyOLEjhxPVUmG4xZbqg64J2PG8KOUz3WhaM6IJYpUrw=',
 TDTH:'sha256-fhbr1D3dS0geAtaqmTJBeTeyLhwkgLovvRcrdoczb5Q=',
 TDUP:'sha256-Ak2YzVMJY+0BACRjtz4NBjEqBC6+OPZ573BSr5RNY8U=',
 TDW:'sha256-0EJU+DRIGBjBN8YJZ5LA+CWhr/+XM/ui6j5nOkheweI=',
 TDY:'sha256-5tImHjbHzSGulbNcf4MI1uXRrPPYZ8mmPGvpcjcqhlQ=',
 TE:'sha256-2a8LzwzOX+R0gRPsC/vkLz9wZLyCXTO0mkcG7t7ywd0=',
 TEAD:'sha256-SHOjO7Y1Xazf6IBH9DlKbsZEKbo+lU6GVtyEQvb/whw=',
 TEAM:'sha256-TXP73al48rFIByI8y3myT5/mQI0DTAWMnABMrP/H1c8=',
 TEL:'sha256-ktN5xSAcRDZqRds7EyIlRCvzB/U/oi3rGamsVgFREFw=',
 TELA:'sha256-umyMc3YufZl+6DX6vvYLgov+5xhwx6hO+XL8pKkU984=',
 TEM:'sha256-PfLjMlX9DS0DFcY34hMMolT4j4Z2jHKH+sy8YIp7aEI=',
 TEN:'sha256-KLGIhny9bRLNOnJeJKK5jfsGFfxex1gvxZ37fo3LKiM=',
 TENB:'sha256-/pVANdm/UP4qqr6wHOz0HuHYZN0AQ5e+ZY859ZRomX0=',
 TER:'sha256-GqiysCNrdb1dYnQzgQenrI/D0V5ThSPBWLHNKpFWdHs=',
 TEVA:'sha256-YY+4u92x7naGigEnLjQIq+M0cuAMR4uaX9AoPWdZk24=',
 TEX:'sha256-gQPccAPSY8Jc/fBtgFK46ngmopKksCM32c+EJ6581Hg=',
 TFC:'sha256-45u9sPz1xurkr+6Beqb9W5ossodHU7h1khbFlXxh3eE=',
 TFIN:'sha256-VIGRmc+AVbwCA/Qfxw5AqfOIjv8nD0nlO99A2rQTMB4=',
 TFSL:'sha256-BL9bMLlCblfN4E0KeRcciYFHXWSGqqXArfjuq8hcNRo=',
 TFX:'sha256-xsk2JQfyc8EH+ORfBOdTyYz3OzsIN0bbsgsOLLkk56Y=',
 TGCB:'sha256-wZcW/HlaPRUouwT0T93XV5zw+Aht7pzPkXo53di6vWU=',
 TGEN:'sha256-UO2GWR4fSck3RzRh9f+dbpbJgXv8RmHrjrwpSD+5Kn4=',
 TGHLF:'sha256-zJMja4+NG647QHFdbD55jBYKXUsqF1nCLQWbAb8l1aY=',
 TGLO:'sha256-UjcDs8e2yS+VOi2VIJID+xRQEk+v+OJDBPXjznJOENU=',
 TGLS:'sha256-OxpNZ4aev1p1aw+A0RHxvHp4ycxwIy0UT0WOXy7YepM=',
 TGNT:'sha256-jNWKPsikDIVmBb7X7BEVkZuhqRPB5PDz4p9+DC/9JWo=',
 TGT:'sha256-r7EkkycCP/ax9G3bsqfMBIFCS1bZOa643oxfvmFrvWk=',
 TGTX:'sha256-z4HPV2H+6FDfRiNE4UEJahr/MwJ8Hy6aG8zSY26yeXk=',
 TH:'sha256-2wq3RdMqGsIA3z506Wln27Cl6FRhwacMLk3y5WNxQ/4=',
 THC:'sha256-PeU66hkbcUgZX2Remds8LnHlp1fLQWf3WwK0oS6xA9k=',
 THFF:'sha256-gwWs0XMXxsgBnlWLNtGqVVayJ2i5C+VHYaP9Fv+gO1A=',
 THG:'sha256-o9MXE7IgzdwixsA0euaYksWcNkZZfcgjhvYY+Yo6Fjw=',
 THRM:'sha256-B4l6ab3Ozr2yPRy5RQIb/c5rzO8YVkKWhdQ79COr+uI=',
 THRY:'sha256-B/hn1d1JlTA+4BRdYGZw5fDQYv6Gad8/G4y8stvNpco=',
 THTG:'sha256-u49GO8j9+MhgNe9L3K9P1r3Ob2vgxUUrelqAE3xNaN8=',
 TIC:'sha256-/GGnZdlfPURb3+iDCAyjzFyscRM1xonU+JR2d1MKD9A=',
 TICAW:'sha256-9epD7ICowIAgYsn/MxfD1VlzJHcZGFv+9lgiawIVo3c=',
 TILE:'sha256-jTUE47WomlH9F2Mb9Fxelo5J0+ghBOIq6qwiBX6Jf1g=',
 TIPT:'sha256-iWy6X79u7WGXyzsbtDdqZkDBasPULQt0yupF3Ua+Z2k=',
 TISI:'sha256-73RtnQjdmOeVNR+9PLwLuXDf2IpKig6wYX1iKzreUq8=',
 TITN:'sha256-stSQYQEYIFhkNKxNtM8f02Qfzy1b81qHqLMdA5YUPsg=',
 TJGC:'sha256-u2hDo3/l8mK8BimtaItdOyef4nZFWj6+lGB9jVaCq6g=',
 TKLF:'sha256-ybxqlxc3WOrksrdOYITzBWtkFeJKBTmqkj+v0PlZ9hE=',
 TKLS:'sha256-MWXwTgbhylM4p7+qmhuhEHi0w02eadyX5FFPN+P8aO4=',
 TKNO:'sha256-ns7wdzFHErxdUSZ0KpPmJqA0VxyhCohwwGLbSP7MM+s=',
 TKO:'sha256-D0B7AZ+vjzUpGB7AojXcMxfsox0n7ZdS2mAf7lCiJyQ=',
 TKR:'sha256-1eOX08MoDBvwoKMF+REbMIS8TmfhidlmdzifeCvLyiQ=',
 TLF:'sha256-mtgvJ+aNmse8hzS55Ursl2tH1oKIl9DVwklCJ+lSUi8=',
 TLIH:'sha256-e29oUThiDb85SSguHgtI2JykAhmBQUAoKtS9u+z+tAc=',
 TLN:'sha256-kvymuzOXeqSMSkQEnoDtt7zLnjZRLvogHflwVKgBu3Q=',
 TLRY:'sha256-OyhEL+14gKpUiMV02JRpzqgNgzqrKD2ctbsf1/z36QU=',
 TLS:'sha256-rVPBKJ6vHCUcdh6X/HvfMShky0K90yiwB4HYLU/CM3E=',
 TLSI:'sha256-vbeZdHseYyd5M3+UVi73NFqUmi3uIp8Cs3R8OcbWF/Q=',
 TLSIW:'sha256-g3N9M3XfvXu1DC9GEuTYT4Oxjh8I/IfpPzMLi/L2Lcs=',
 TLYS:'sha256-GgSiBFN7BVCY6EQ/L0lgEzuu7+zDhscdSTdguCjANj0=',
 TMCI:'sha256-BRr7itoLZIypwvbBhIvO640no9rLt8HNTO8XCR/Awow=',
 TMDX:'sha256-BYeIDrBji5RlqC0NEJj8kUPLC6/4ABDFGeQrZMJWvfQ=',
 TMGI:'sha256-xeOSryRDajehAaNv/coK3uX102nKsnSf9qLN41gKJ/E=',
 TMO:'sha256-7h7V4n92yh6GV+TzE8MjIiCB5DkBQ4QtpXGd3MBWBpY=',
 TMP:'sha256-JpvpSbSyjjST43HPZKizceADtOM0khCzRglgkt8S2uY=',
 TMUS:'sha256-2inLGZBtHSyEiOnUtmHg8mEFCaTNo+FqOROub4up/8M=',
 TMUSI:'sha256-77N2HnxOMiWLKsQryrVxwEKxW21PeKPZ6a625oU6yug=',
 TMUSL:'sha256-pNHMB3L9oKrGuUbnECVo/IzpwoYttTtkhmIBJM9hqc4=',
 TMUSZ:'sha256-lYUkkR9xffoaqDSjv0It8Mpq2eZOIzkWt+hOSaL6IX4=',
 TNBI:'sha256-LCVjjBarcXHR4/bWcEdo+qKFnSGLaVvm24YgdyXg85Y=',
 TNC:'sha256-7wMeyjt/kLvoawuxRCFjy7abD8ijb/TA2fF1uuawaFc=',
 TNDM:'sha256-4Ty1Fr/U2SK2m/JWvR+ngC/ijZS1TiKiLfHYdRsJmr4=',
 TNET:'sha256-psR441o0BXFV31/F8BEts8PD1GSGwVOsosKGFBPxdng=',
 TNGX:'sha256-rH7EHQHhN5N87LST0EkRzFLBY7fqQvrRSrmW1IPJPNo=',
 TNK:'sha256-VGua4lg9SHLEf1jCVcaCfB//30oYabLa9SsFYmuS3SI=',
 TNL:'sha256-G1cXbXGDPn7CGinA2np6sRebWz/jKVo7Vro192SwLCY=',
 TNON:'sha256-7rCtbpTzi0yZyY/Baw5ByytVolBq7Z7wZLOamWQ5bYs=',
 TNONW:'sha256-cVqXavMb5fTD6vJIk/qRwLXAOzHXAW2yin8xP+b19l8=',
 TNXP:'sha256-x5txv2jBr9VBJuU2zgp/USmClHo5WhSEyY871ZJ4UkY=',
 TOFB:'sha256-fC/xfD8Tjtdc/tqH9K6bVNQt+hTHPPqsAE3l3mB7Yyk=',
 TOGI:'sha256-FTBzgjeT1kkura/dA5xwsv7rHqTtBSPLE/VP97T+xDA=',
 TOGIW:'sha256-2Uv4mZryaxa7HQyynFzz76RimD7h4HDPkC6rjpfR2Vw=',
 TOMZ:'sha256-d9Ze+w6Tar4jgyPXp9Ot4d18LCjfbxSJh87i8RS48sc=',
 TOON:'sha256-u6HL0yoTA8IXRi3snlpuYp/cYQjMdj2rzx+Xp67SB8A=',
 TOPP:'sha256-C9xxePTjtofKdItxLkvtU/lYWS8jRbGvVCXGUfTp82Q=',
 TOPS:'sha256-XxLYfGUds2ZrReruNXv93alhF0Fem2pndcbGjCZBZco=',
 TORO:'sha256-9AyJisvUf7rEq/vqCvroWydtiUZmUTRJ7QlWl9sPQ3g=',
 TOST:'sha256-3tj9VlLs21Wguel+SCW3a0RB1wScg1dO0VcoyjyIExs=',
 TOYO:'sha256-Bm/CgNgzoUz5IB/Fg6q72xzGwOqA4zlSCQmrMDrqMhc=',
 TOYWF:'sha256-apPTvLHG2Ivi7HANUn21yXXsXEg7NbedmYQ3clRXO8g=',
 TPC:'sha256-UU9J83Gf4NfLP1GDxOFtQ+CamhQZBuF8pfcaZJnM1mM=',
 TPCS:'sha256-fbBkaGt5AFYZPABKAGpj9MdwGxcAp5J8lGrLTOkCOZw=',
 TPET:'sha256-iXG5IGAf2kW0/0SoMih/W3+ZTIHfVBwMzQKaSgAh5Y4=',
 TPHS:'sha256-4wIJctEII2ofnHe7OMA93D0iwO90fZepSnlwq9euoEM=',
 TPL:'sha256-tPuqXMqiyf4QQTrypZUaE5gh+Z6T3O+Use+uzh4yF1o=',
 TPR:'sha256-h1uGYN0B7LvPaNCHYVwj1pB6ZZ30ReIB9AlopH50ewY=',
 TPTS:'sha256-r9HIR1iVNt9kZ1tbsZ95thBB/H+ys7IX/FJ3QpSdZZQ=',
 TR:'sha256-APxcxkpIKZivXkLcIo1zaLqZYyB9wiHOynRJDlqzJRA=',
 TRC:'sha256-67A/uwklgF7mNKfxmtyiaNmTPRVm8b3jwjovcH/yPok=',
 TRDA:'sha256-6yFWp5WYYIoXbsvGe7DlRRIIk8sy7O0cr3COULUU0OE=',
 TREX:'sha256-DMYtsZmBkUXrx80Ifi76CaOMA0k/U8Z8f0jJT3R0FK8=',
 TRGP:'sha256-8Oh4T+/L7ABIRz2KckeXjGO9Uxuc601BnG0OW9jXnkU=',
 TRIP:'sha256-yu9JYpcdlR0r/Og6vKmp9fSz01FSBeDStNLmgnPN2fA=',
 TRLN:'sha256-weQjuLqxKjFhFoXjXka0wajvIlFF4h3Io9nouQT40Xc=',
 TRLV:'sha256-+cFASxTo9mufhOramBBigP9xc5We8VdR57s34z/yyH0=',
 TRMB:'sha256-RbHsDqInqjl1BYr3a5fte/bY2/tKjJd2/938i+e5mgk=',
 TRMK:'sha256-TFqVltL/SxdqEnOUEQ8vGtiC/rq85W+X1NCDLUI8nv4=',
 TRN:'sha256-Xvqq92UaHDaPfIfvrJQ9wAQcUCJFtovXLEd7B+B8abg=',
 TRNO:'sha256-g3XWd6t3Ejf7AAvHiYbWNz28swj0vPWWV3LeD9emTvU=',
 TRNR:'sha256-lEiN4bcY7SDnglusukc9vPkpZoCOqfT6+xudiK8SXUY=',
 TRNS:'sha256-yX7DXn1md3QctKGO4yQKdn7JhHm4J75NfGoHzcGtS2w=',
 TROLB:'sha256-qGoPA3oqK/oCoy+ZlJFZO+IpVWnRh2sUxJKtrIj15ks=',
 TROX:'sha256-W64G8UZpyU0lt11Nx8Q4Tz0EGA1dZMdC/xSBgi8Rzbw=',
 TRPCF:'sha256-H7ELx4Qzw/1c1CwvKsPxOdTIIl8w6nHnFb8vGwTibS0=',
 TRS:'sha256-ldm3QfvBW6jd/GJygaUDwhp+VD+5HyTQ5mfSmNZ+qdE=',
 TRSG:'sha256-pbOW3AmLZQcu3vPvJR7n7neYm/cVcGFKlrYcxCPIPlA=',
 TRSO:'sha256-dmsT0ILtb0PEqX0/F1DQ9W16ttw7NbSPksVPTHz6c0A=',
 TRST:'sha256-CGLunTTGyTaAaTID8pLuIWmJ1eQ/KkVh8WnOoTMOokA=',
 TRU:'sha256-Jdoqbo/ppRBNvC0CwtsLWUBqfmUMlutz9yCbo8Oykj0=',
 TRUG:'sha256-PLa2vtYBgbrYaFxmVhZ/np0LXjINBKIkRFyCCuHUonY=',
 TRUP:'sha256-lv0Uy8JE2mNxX+gWUnvYaGRGr/N22LK0SwQucTmuB6Q=',
 TRV:'sha256-8OI3UD33Xxgj49mvNo9BC10L7uQB6Jf3NuEu5SrBgrg=',
 TRWD:'sha256-EyYAjTdTXJ3MgdKClbUetlwKyNQKIvjghm2cQ0KrE/w=',
 TSBK:'sha256-2SsxYZlC3OurHl6K3GS6C+2NwjMeChn9VXpTMyj7dX0=',
 TSCO:'sha256-f3hVy9TmMmtk2NaVuaojAmxxzX0LMd4lCccNIcwY2ng=',
 TSEM:'sha256-atkSzAiocZUPiPQUDJmDBzgFsf42+jbpDTSQtIqKT/M=',
 TSEOQ:'sha256-IY+reHWRFq7Up5QxDg08kv9uybZTLo+tp4HezYVvkMo=',
 TSGB:'sha256-dgEgLluvgRXinmO+RNchFSId9gerW0KtFq9p3RwAoQo=',
 TSHA:'sha256-mhj4suSywfkwlyxVQZk02Tv5GU3kYfRg/oIo17vpz+k=',
 TSLA:'sha256-QI50aLMrMHPO/OBk+Ciwl3tzLOW+ifKa0d19wgWG+hU=',
 TSN:'sha256-I21teR+2kDov0fJFWpP93PiSTCR7T5yuPN/v4K29x9o=',
 TSNDF:'sha256-eV+1cmE+yusLHU8FrNESbgqB/uHb+zU9wUEo069Ky58=',
 TSQ:'sha256-icPbmNbSkArEBpbcJO9cjsQAWFuNr0rABzn4Er6fYV4=',
 TSSI:'sha256-NpXCpXJInFQeKd4OmxRsb+OhXRHWwWo5aoZ3/bU9bMM=',
 TT:'sha256-JSXWTAETG+mPDgt9ElJB96EvkSx1ndXR2YpkTfpegsw=',
 TTAN:'sha256-fum7IoUYc9TlkGGL/3TMTeM7W74x2Spow7tVwi4daAw=',
 TTC:'sha256-A5osNXKvdBoyvm8w4/vO7QaebYB7a/ppnhR2ntXeSUg=',
 TTD:'sha256-sXBHNjcpxsTdbLRl3GIH4BZB4raZisWmWVU6MT/ADG0=',
 TTEC:'sha256-8EEEGYvbD/b0Kxe7Kt37BtPPMRh+iqo/cevJcSyFcb8=',
 TTEK:'sha256-X8GluWMRWNufNdt7ECgzyzTYtY9CVUzQWFJ5ugLhcmY=',
 TTGT:'sha256-3us0CFuioa46GqAo8NlZPqat0gWQLmyzFPIPAWyUw84=',
 TTMI:'sha256-9fu2rfloTi4A4CZDb47YuaCAMQy7LOiulgscuolUpwg=',
 TTSH:'sha256-NI2TzC/OIWUXZlQGf52Gj8qoreSkCpm+Gx1Cp9DNfK0=',
 TTWO:'sha256-2xBDAVm8CrUEmyduLSVtv9O0zRnBoo+1PM3QqZcbWMU=',
 TULP:'sha256-cDeR5S1wayAPC6h4z0lxlofFlGdZ007I0NvW9hOHL7E=',
 TUSK:'sha256-Y3H4KivrgXxof+cyd+Z+NQ3/D89I7fEtxqN0Tgi9Edo=',
 TVCN:'sha256-zts2N8oywPJwfQzLtwFOUSCThO5N9UxlnGhaA/0RXLc=',
 TVTX:'sha256-2cZWIjxzvsFZl6R6egQ868QWutML9OC97+SEqhB4Hlo=',
 TWG:'sha256-IDDsAcHm1fWMGb1Qv49JFr5kKKhQJWz5h7ngWIb9Ljg=',
 TWI:'sha256-+Xd/xoPLXp1v1DzSY9SQqU+4IDlpiIjOlHQuNLeCAmM=',
 TWIN:'sha256-CHyx/EHYoJ/4o6P9BRrxzJVlV9+Sf3vDvU4/DiDoPm0=',
 TWLO:'sha256-juyGRcTNwvUupFqz8tKJyhfV77qO6/t4YM25DgdXULA=',
 TXCP:'sha256-LUQwPHlAdJ8JCaDdlxz7LLWuEMeIlXPitK4Vvb6+Reg=',
 TXG:'sha256-bWiNY1wnBxnRULJma0uEyDnMuQTQDYt5d73g0g+r01I=',
 TXN:'sha256-KSUfYbskRyycYSKlsXyjyvyPTrk4idEYeEhx8M/fPtM=',
 TXO:'sha256-r4Zx6iCUdEOoq988QMF1LaCTxfl3LEmL2yvdBsjqEGU=',
 TXRH:'sha256-pab7oeLUnrkZRV0ZRukXJOvEnyOswcC/dzyTjEW5MSA=',
 TXT:'sha256-GI8prO4P+y1ZySLiaUBfR25/FTA+/mOQr15wodMCAm4=',
 TYFG:'sha256-aVkBKxLlSZN6rcLJG5glxmfyP2bYkIwJWktH56RzOC0=',
 TYGO:'sha256-z+MVd+zGekyvmwQJEOc6LupKanWgB1QeYpRzkSvn8v0=',
 TYL:'sha256-LKW8nwcpRQufuuCMeGlzjmDTivJ9mTiGXMEUfdWmFNc=',
 TZOO:'sha256-mZAApPg8J9yZ4HkNyJVUsf+4yCoXcQ+LW+h7bkeeraA=',
 U:'sha256-nNcqikvc0xseuwt+Iyxq5/kQuchdxZRa0IjnHY9+/gc=',
 UA:'sha256-uXCGVP8I19oqrYEuLAlldj/9JJDbX46KlmdXrmj8eGo=',
 UAA:'sha256-x9D91aCiFbUvb/3b4io9Hdld4LtgPEzvU4hKVH/6hgM=',
 UAL:'sha256-VfRpoFqSQOUiU/Yqo9azqt8jUvV1OLdkYvqU2q4Pqv0=',
 UAMY:'sha256-H6Csq6hgkUugKZArTFpju7KF1G7qDi8IAkstz9pfNXY=',
 UAN:'sha256-ArkZC14PR7WGF7ogiJ4OrKqnODJSFfGuJREVvrJ/VAQ=',
 UBER:'sha256-yqUZ2uTIhlR4oyQAsXQAed53CBp2VCHbJIagB5IaAro=',
 UBSI:'sha256-u3hgQUdIg9fFGLLn+WDDlChaEQRC1+R6sU5a5XPVTWQ=',
 UCAR:'sha256-IO/mSQSLInhCaVmgysHuGWmhwkgSvOQU3H+fbEAuGdg=',
 UCASU:'sha256-um/aTBBMycyYnl94H0HVJlnQi0tlAnCwVTmaDhrNqxk=',
 UCB:'sha256-jZe24gvMN1Qc3QKMA4Cm3eiSXYMNvdmGLvVR/N9GVjg=',
 UCFI:'sha256-j5t6yS704QsqXGO5SwJH/9wAYVntvjXBSFDV7kEsu5s=',
 UCFIW:'sha256-V3L3RYQZBMerN1U0esUcM8aDFjqIWTCtmoc/t2I2Dmk=',
 UCL:'sha256-xpv+VxjY2evwuN9AXEvx8QYYRw9lyMeUoARA2GowRNA=',
 UDR:'sha256-55yuFZZmvzLNmUsfisko0fLnzHBjPCDK7gbOMuFILsI=',
 UEEC:'sha256-GrcpThL5ytRaN4VFtv6idHNHGJNaCRLkENxYUB8Bhvs=',
 UEIC:'sha256-BnKyW727gtNBfaxM6ZU+TFkM/a6KKfDgSDwGViiKbMI=',
 UELMO:'sha256-ZtuuOQuA6plnzGNm0A+zzCiJ0bqLyIX+yMUy9yJ7xQE=',
 UEPCN:'sha256-zOUMm/5YoCXQeVhIp8X0ac5PeePvxmD2C0ZbM+NXNQM=',
 UEPCO:'sha256-15ctxk3TpgU+auVTrCOGFfPsom2/n3hDYqfFDx3KutY=',
 UEPCP:'sha256-ms3wcquaMLEi5nCi4Pl57DAY0V++LqaPQpP/9//Pa5I=',
 UEPEM:'sha256-WxQAXkzE8TJRKImwTpvJtezGgeXnW7rd9ia3pdFVdYk=',
 UEPEN:'sha256-1lAT1Z5U1ZP6KFqvwpRQ4XdEmjXug89we6dW1Xuuo04=',
 UEPEO:'sha256-PTVwsT/S5jba49T/UITB8OJv+fIMaJwdr0iCMapmI24=',
 UEPEP:'sha256-+0UuCQTs0dhodTykDkMYaqPMDfVGUfkxEQ6jAQrJl9Q=',
 UFCS:'sha256-ZoWGSNPB/vSPruZpJy//CN14WSJZ5ZQZFCuUJ6Dqrfg=',
 UFI:'sha256-DUnecoousUEWaYy0lgzVR4CkbdIAF9F8Pj6m0nrwwmk=',
 UFPT:'sha256-e62tEHqZfB05mtTaJo/j25nBU878kSb5anwtY/cOG6U=',
 UGI:'sha256-33dHZsYosaIQtJHMBLRIZh1qJFoezwXVrjG6SZ2UT6o=',
 UHAL:'sha256-TG4TxWRp1JMBJdJmeIz/U9VwOUYSlJnmhrN7umyA3OU=',
 UHS:'sha256-TQLC7oSInm+MbPQ/eGkluvNzOdbaLwPXUiadANagxwU=',
 UHT:'sha256-fA1mzNtgDUroVP3fGadcUBPS2OxKO4+A1yHmGjs7xxE=',
 UI:'sha256-xTNP7Ajkdof4XuWb+B1F9zIpPBvTUiPcrTr6R9niVSQ=',
 UIS:'sha256-Heo/hY3J2RU9y/Rg+z20gHeW3i9bC/aB1OKdb0NtmIs=',
 UK:'sha256-9T1OFkWbYOcmnaClHBe978snjw0RxYqH1YSTMwNg20A=',
 ULBI:'sha256-wfwvLzdP4tkOwaMB3HqzCe4mbpMtw0pTABGb/4zKgNQ=',
 ULCC:'sha256-SwzUUs4JddGbC5jS+9E71tp5MdShL/8kq/EDz6ez5kc=',
 ULH:'sha256-3FMbeuUB3BBWMhNTBpDyB3ehsVH/uocl1EN77BarCeE=',
 ULS:'sha256-0benUP5nrWYJPsZNSK3RuxVRTr2Flqg44WWxIcoVKow=',
 ULTA:'sha256-VYVj/oatXvma5lA5i7lwryHp8cHJwfcE3HVy28W0uGM=',
 UMAC:'sha256-tH6eFe+N7jbP2mZI0fExCnrBDWG/KWMpfq1AWf3ODKU=',
 UMBF:'sha256-oiVQXnbHLz6lP+YImGy8W9aCEcTvwIREYD2xQpW72d4=',
 UMBFO:'sha256-mUy2nAN5GkeTIui9S/gIUBZp5/AHPVHW607UGDUoHDY=',
 UMEW:'sha256-yBDOHBFXe+z4oG8TBaM0S4vUOJO5Dl7/BNFsnkoQ2PU=',
 UMH:'sha256-7MluSA9spgoEq1rwg5hTd9crQ/k05WhoxsPSYMQIJ/g=',
 UNB:'sha256-WIfsPKJqLLvX0cwhFRVOVPUiallbhzbyqicKu3oj6JM=',
 UNF:'sha256-n74owOKRlrerlvIa6GWxMQ+3D1scVRJvI82tOchEuAc=',
 UNFI:'sha256-L96oKdDqy1SSNMyg/pyiNTJWSgHgq3Iad0R7oYb82ig=',
 UNH:'sha256-2JOdABXdhIMcIGFiN5FvXS2jHQun+FDnHwN8boeJAgE=',
 UNIT:'sha256-fWKsCtjfa8PHGp6v35WEDSc1ARlcYjYj9JLsU/3elkc=',
 UNM:'sha256-DqdgExqkum/0ctG6VxXRwypMmrtAeXcibBmoTj4B4F0=',
 UNMA:'sha256-vtlhC84VbRIa89Gu9r92QjF8Q6qhCkf/TlV7c2UElx4=',
 UNP:'sha256-qVFOQpnI8HOzreoCnsfIVcXgNlUEsYjkmkMhctF54GA=',
 UNTY:'sha256-+HNWm4s6oO2LaOjI8nNH1zBToXvO/6Y5r4eb3nGloTY=',
 UP:'sha256-PhAtb1JxPAVCOoMx9JAlSMnN9wHpr82BSM7vHjM6Aqc=',
 UPB:'sha256-bhkpofxEbhPaAvLQdM0yE13MdGRMC9x55ZqPtmeoO3k=',
 UPBD:'sha256-K0C/a5cjP2OdXhCwO67Ov8xTH7TDB47bu6fHrZ7/6jQ=',
 UPC:'sha256-Bwjf05S0q7GEetkTYsbsPmHrWVhjlaA9TqTJ5peSPbY=',
 UPLD:'sha256-MtUSjk5xxMnlNahjdTFEeD0+j1s/2hFCmmpWOOc+vJg=',
 UPS:'sha256-TjiyMsDEuirSbCQ3lhrfF34x/75oCiMLnmabNZLdWXM=',
 UPWK:'sha256-LfVWi4Dfm3jaySGMpYVhXaFfoR0FTTZuZuoFC9kvWFE=',
 UPYY:'sha256-ZDtXDQS0lhefmP9OzpiZqqWi7oUMjjhNLPSmGacjahg=',
 URBN:'sha256-h+vOW+pqCoOvI3UOmTOpoLnLlCkpgntcBMVsuA62vPM=',
 URGN:'sha256-TKXLpTEzlb6oIMLNCSVCskWmx42mAZbKvpEWkhWPAoM=',
 URI:'sha256-IOU0ARrQ4g7nSmLFR/aQjntWhyGoqa85cQsTyD2i7EQ=',
 URSB:'sha256-BOvBKeOxCrfDpVv6CyOA9uITyHBbqWtgrBZx7+6JkYk=',
 USAC:'sha256-u3wAudwT8cSnpVItEqnwuRd4dT/8Xeg461vGsJGLBF4=',
 USAQ:'sha256-GvTwqK4PyxBi5R+p4suy6ilemnU54G4p12VML8iM2dY=',
 USB:'sha256-39TmcNPG7IE8ZjW9VyH80UvyiNSO0sIychUae+eUOQM=',
 USCB:'sha256-CdOUKmoTSP+ZHUef7tZ0yGrz96Vd8h23kAIRkwPN1rc=',
 USEA:'sha256-hZWAFNLbmjzp9DB8K7Bj+6FC5GhA6Ii1yg4gsxfJTR4=',
 USFD:'sha256-mcphVOuwxW+EKrfJkXSWNv1gPirll/6Wqz554t+gMQo=',
 USLM:'sha256-YyA/i8V6b9QfS5fk0MeIhkYDAdiX86AtGqMawpXqO9c=',
 USNA:'sha256-nQe/SZ92c+WXg68K5KtGFE2nOdf0T+Y1kgiCcE7G6UA=',
 USPH:'sha256-F8KEk84wv0m46fZpwjtiuLyveGxfDI4RwafLFScvm84=',
 UTGN:'sha256-D0sx5jwr1jfO6voncMRv5JqOBvpywcK+spNBc6BJSkQ=',
 UTHR:'sha256-fEQJGyu8KFw7dmcXigHLTcjNWBTKE440+tRXCHV4GvE=',
 UTI:'sha256-oBqKbtDEdu59RkAnIq2bG3Lcz17vaR4H5M6dOasSWNQ=',
 UTL:'sha256-bpg+M1zALdd+CIcK2x2XpqoQZv6BtuLE9GCdsvViWas=',
 UTMD:'sha256-9p2LjisYTvhFVmg9OKNzb6AKjCtxghqonNXqRbLLrgA=',
 UUUU:'sha256-x+09jeooTZuWlDlCKEeOal6FzYXqbKkncJtlP3fADWY=',
 UVE:'sha256-6KRdW0SZhBq07SWKam4WDBqRfcfrwvu8UAATBKNwjBg=',
 UVSP:'sha256-UkjexnXDsI2RvOlX46Y+3eojK2kzpuOgc4L1gQtsn38=',
 UVV:'sha256-JgylKEl0bWyz0am+8IgiylD4838Zw0ftSFePA6EMk7U=',
 UWHR:'sha256-b99oRCEnkd/SaDCvGzdzG4Ohcd7Z+2gb50NDtpyooMM=',
 UZD:'sha256-4HSA0CHKlFc4A03+7NiK97ieV5dQVVmlD9e85asJQuQ=',
 UZE:'sha256-BFBeT2d2mkNPWiVofyaEDdz85WzQOPfxWbJ/3QU8D0c=',
 UZF:'sha256-au47CL5Rj7OW10P/bBaXZBRTGHk4fk8eWVxHI0uBe9I=',
 UZX:'sha256-GUYt7hFwPgW3ufnpeD28jiYaNigf9tGgg1KNtohBJK0=',
 V:'sha256-63HPIzwc3Ybm92sB1udA7G1YBVzHYdK73Sw+P/NqPiM=',
 VABK:'sha256-zEoX9Kk3Ws3UV8fPRciCsAMXvLl2/U89sGDFGPvzDK0=',
 VAC:'sha256-zkMbyDwxHtk27dt9rBBg0PaAmHy0if6aJP4lb6egsi8=',
 VAI:'sha256-LwJscXB6C9sOwawx7VIOnz0I7IylclGOnkS/CbbpYZo=',
 VATE:'sha256-7dmNzBUNYPawYuI9fdVziBHcpMN/kaMzWHYBrJvpXD4=',
 VC:'sha256-LKWI0MCnFWJWXrr/sD/cGn0qy55mE7rLAb/5VcNazu4=',
 VCEL:'sha256-1+N41CRUQQP/uvZ/h6K2GCRLF4Eb1l1oxoM4YwLAxfM=',
 VCNX:'sha256-Qy5bsh4h71GQApBct7yzWxjUlYchJ4aiTr2KJ2TUkbI=',
 VCYT:'sha256-7Da0jAOM3SRrsHFicHJc0BLqHca+d2xD2CO1wrNyMnY=',
 VDTA:'sha256-vJAzijGmT31vLiDgdR5YXzxGXcn1TTZhDdjsqhiH7F4=',
 VEEA:'sha256-TDM78eP5bCpIGgAVH3Z2stoeWD1UYn6/fRbmtTvrlpU=',
 VEEAW:'sha256-aQEgtPD8E0oJ3MC1kOpxNtZG6x89LEjFVgRb7WoU9P0=',
 VEEE:'sha256-U/WYTA5kCLVNbAp44t0n6g7S3u9aZA+x/zA1nQWbWXk=',
 VEEV:'sha256-9guoi9Z7g+yJ9SWMccfi9GemI97Sn9QAKNM4SFvmq+A=',
 VELO:'sha256-xVCQBGxI8ZcRnwQHKeXPFJL3FgLFwEMqSqxQoPGhqIY=',
 VENU:'sha256-/AvnMuj4I6hsvS+MY0bQItUA064TrKTcfFiuhxmbFQg=',
 VERI:'sha256-tAy0XSg4+uluMtFiIDEKihvXvQ5hPz65tCOljK2U+iY=',
 VERX:'sha256-gTsbEfJap+6wjhHfSKqcmBjCg1c8CqaZOvvbOZHGk5Y=',
 VFC:'sha256-XOuGDmEfeN7b6JbyOoAx1eTDpJokB4aMtjqBPhXnr/M=',
 VFF:'sha256-C8FyJ7Hk/2RUx2IEh+5LqSY20qZbhGC3gGD8QCNftjU=',
 VG:'sha256-dF5a5yrVVDEQ6WxGIwCUfDG+mLXhXlT/MEOk2g1Zqok=',
 VGNT:'sha256-/bU9Gs8MAy87vRyrDj7WJZNe+OZBaZFu/8VfNkc9OME=',
 VGTK:'sha256-LpQYGs5eeUOh3GN51eY1fP/cSX1SQnO2R9/a61vL72o=',
 VGZ:'sha256-vUoavhoAFv2Jjq0yEsMEi4cHo1NyRJjMM/6XV3ZKytQ=',
 VHC:'sha256-glFDhJFb5Rs/6v1+GvCBtjLhjaycdpj0W8ZOuwP/ZlQ=',
 VHI:'sha256-LiA+8YSKU6ZA7nLu6UD90l3NziLLxdodlRqO3+uRPCM=',
 VIA:'sha256-zWVN8cOgW5cCh1ICwdio7oa64qTnYJqP5cfT3z/7pXk=',
 VIAV:'sha256-nwLn5w3zF5p59g0dLgsJE2S6KzBei2Cl+QVvTFse9/I=',
 VICI:'sha256-kzRlW9trdAe46xLJSdJXfIsnhn2uJC4c5k7i0vfrj18=',
 VICR:'sha256-l/5/7z0R+SS48iA6Agnoeqjw55b0LF1xfGfAC5XiWK0=',
 VIDA:'sha256-oPCaft/3Q5qjae/VykldPPvv+lDV1Y0HvBrj+MhQY1I=',
 VIR:'sha256-Ni1hBtd4rr4QQUflOKxQghhSdDTV84WJ+ay1FueekCQ=',
 VISK:'sha256-7bSqjFX6Q637cWhfom7GYCVIWF5hZl1iBmi9qNvwSfw=',
 VISL:'sha256-l6hxjGOLfNm4XAeLzySMdJdpUQWk9qKDUu1xzrfCO40=',
 VISM:'sha256-SCNdeixQFKTw8YHLbakK76a7IkbIw9ED0rUyw75vWKg=',
 VITL:'sha256-Zm7cpBcZpF4ccHDHI26ispxw6W19+/oUfdaPFG/9lno=',
 VIVK:'sha256-DfBV2UPa81V6stMk5gRpAP10Cdk96wwgFgdKdu8+078=',
 VIVS:'sha256-VN21tGD9HFfCOIpqBgVR9y2u3g+ScGk32uj9ygT1Zbc=',
 VJET:'sha256-KYW10fDeQ/pzOGfDsKAbZOQaES8zvXOWGLzwNIECGeM=',
 VKTX:'sha256-GNzLEwHEsOKJxufuNKYXhYw/gyRLZK/yyskndWI2Gg4=',
 VLGEA:'sha256-Q3dhTta0w1yO8vHVY/FKgW3wjWQ5qj38/bYew7ZDW/E=',
 VLTO:'sha256-6eLpHnxpG8dOZyyPsCnuD+5tqtpoXqN1tAX2WcUfeTs=',
 VLY:'sha256-PYVEu0gvB+H7UbbGGa09uedE4Yt13VCWoU75AOuYrZg=',
 VLYPN:'sha256-/KQZx1j3nJ6JdkXdDMDiFRljB82tHjyKM5RCzKsKjeA=',
 VLYPO:'sha256-A5WnYoiMWxAXTGkVxroNByxyzUJElsXZbglqT3Q+ciM=',
 VLYPP:'sha256-fNKDGVv3TFCGNytar5uwsZQaSq+Lu+VeNjxp/IhzqwI=',
 VMAR:'sha256-GsmkAwZL+/JnuleW1k2BjBZUPgp6eaCLu9+m5DdTHjo=',
 VMC:'sha256-956cDfHMiAncYjtqSUBhTuVuvRUpKcBMt1WMqEMncPY=',
 VMD:'sha256-c2wsNp3Z/aKLrDiyQuXR6OIl5GMmBnZw7084Hq8OJKg=',
 VMI:'sha256-IToMiCwgGZASvA20jpf4yXVhOIhFqjcRe72CfyUrcV0=',
 VNCE:'sha256-GCoURO7b8sb/T1E5tOoCXIquwU5xAQFAYuOkKdcKABA=',
 VNDA:'sha256-ulg0/z1V71D3mkuPmiz8XQ33ZSDPXA0JWX0FUnGd200=',
 VNOM:'sha256-v0j/QPkv3+2zIJorSfJzjDakdmv/QMmJMVuv+JShzjA=',
 VNOV:'sha256-QsRtf3WHxM+/+uzYZ036lGA5oie+NPFBhE9Jk9JNOts=',
 VNRX:'sha256-ErKuD434TGdFx6az3WuKadSZyVSab8r3scBmOuG8sIw=',
 VNT:'sha256-lHE158Gi9VLmIR7H6GXaRcuVSdrNvS2OWLGLMKcYl7M=',
 VOYA:'sha256-+5+ykPC4ZFhPgOq128iwE6zCwJsq5mlLbND15Sc12SA=',
 VOYG:'sha256-j+x7qnhBM+JzpIQ/hW4TLhk9cLzuSjnNrx16zP+Rs14=',
 VPG:'sha256-2o9AUw7UZwwHdCfnkh+AuiHZwSmfb87dTSxki5+TXDE=',
 VPRB:'sha256-sOvxNhP8qVKZFRKCom1nBKWfFgtwU+cwlfYRE+igCg0=',
 VRA:'sha256-wu0AftzrcLLnoKu0ua9m8HHHQhEgf9UgLNyf2YUvlAg=',
 VRCA:'sha256-zrcNzXuXfxRTshiIU5sMD39/M6sxw0/jaJRTSFOaBOE=',
 VRDR:'sha256-Zh305+a8mAP1doYmXya7kQ2YzHh3CeASh2TtAzgJ/Z0=',
 VREOF:'sha256-4O221ekgIBq2/INj1AVW4EO5riINfW+JO21XZsxem4w=',
 VREX:'sha256-CwvsMSV1cnLlv1+7PL0LghBbl+HfEEmLH7SmnZ9jIdg=',
 VRNO:'sha256-WUfeeC0dFUbv1Kd0SOOn+so1W4cXjexvtRhbg/BtygY=',
 VRRM:'sha256-Le7Zpm8wT149RNDWJBwqCP+7S75d3pEzrUs1aheXymU=',
 VRSK:'sha256-VmjQBCJkZBM1NGjlfjiVoG9QNfkT6M9vKp491hVdB1A=',
 VRSN:'sha256-rcX38J+oLufHLoEU6OV8RIPfLcGBMZDsCLzWaADcDzc=',
 VRT:'sha256-5Cf94IIodr6fdg++XX0J7XZ/Lb8Sb9Lby/t1Qz07p1I=',
 VRTX:'sha256-R3AtLcGXNdhx000WMjXCZjx3egZsmTr6gaizV7/PPaM=',
 VS:'sha256-C3i2npTCm/s+faOQPum/YfZKxiwwQdEB/CtdIKFWzFg=',
 VSA:'sha256-d0gKLr/SCMuNXB3tzqHwi5j7AT1GUZi6Tnbb2Nh6aI4=',
 VSAT:'sha256-OZeak8BsOv3QOMkEMboDWOWMVQmXYaS5NHzcCobunHw=',
 VSBC:'sha256-lPHtrTFLAXHvKKMMBLO/Xvl38t5Coo2V/80tHcwaT14=',
 VSEC:'sha256-/QudFD0wXSTThX8wTIFlxMluvUbVhOP62Ufe22sroV0=',
 VSECU:'sha256-4OffgCP2lnVjruHTScKv0mfz4tu8K2c4UKJDfTOkTyY=',
 VSEE:'sha256-I9F7fgHZgrn7jCu+hxVZgxAn4tvfzQdTFD53PShwrms=',
 VSEEW:'sha256-9dPCvNX7Bo4GHpoR/+SaA9VNVG8deDXAGjginTSmNaw=',
 VSH:'sha256-jDt0XPf51vR1k5PkuT1+vtqwsNJX/YnBNb31WFoQ/aI=',
 VSNT:'sha256-gTtKBs100tBpdTRE45pEBwW8WUhyqlRVmdrHU+lWDL8=',
 VST:'sha256-0UJvdj5vueEfFIG5kLllEPZ/HtOXjlH/xL/TGwPqafc=',
 VSTS:'sha256-WNbn6B6AzhynQAo+J0Lhmu7et1DhDgMMi8vprKZWfoA=',
 VSXY:'sha256-UsXbD3UydPfctRQz1fMAhINHuYTmKprbyu40gzkKDHY=',
 VTIX:'sha256-r/1KHAIXvTzAA4V4joTvskQjXvsQFao84LrPyteUKRU=',
 VTOL:'sha256-BPCopaU8H9/Zeu2x2SS/NeFh0oeKqCwGWlD7Y762ZJg=',
 VTR:'sha256-Bd4hArs7VrRMQR/sjHgIMZ4gEWrM9+Ocn7EVYb5oCLU=',
 VTRS:'sha256-vqV+qkh62IzGXHccCQTqUOpazTCCsYk3/RFOYvsRqQI=',
 VTS:'sha256-H0j5mAdVK9QSFfeyJgJ97QC988wlC/l+y41NDru/Oes=',
 VTVT:'sha256-+W5tV7n+FqFIM36CDUG625utGQgwCtoMWcT1+ktv94g=',
 VUZI:'sha256-mkWVQhuGJKLvB+9F7Hb77Hcm2G179ubz9TyYojTGDYs=',
 VVOS:'sha256-0rlJnph3AXqCpXIuLDDScajPiPPaXcqhD76rz9tUcbE=',
 VVV:'sha256-DkYC4Ajm3YmEAWh1yAXJQSSO8PA/vP8PAjB+njahoco=',
 VVX:'sha256-8F37h9egLfkz+iVeHE4jhC37DewsoAxsjcG35r3G3uo=',
 VWFB:'sha256-VXUDXrKf0OI0tcNxAoiJ4/jNY4fcLc9nVhAD/gRA4xs=',
 VXRT:'sha256-swy3dxZX7rFeDl7QRA91AiBvjVFFKpRDgaJwAE7kV5k=',
 VYCO:'sha256-afX8qFqm5NcFUouNsWlyQ4s3HLFC+klJpS2jyPCrTXo=',
 VYGR:'sha256-wqKzKkn9LFn3CgzVSW5MMHWIAN6oIzQY9pAevijh78E=',
 VYLD:'sha256-7M0k/axWN6wXIGyZSNJ+MU6qacO3VAWX9yK0/ekql9c=',
 VYLR:'sha256-If5IV7bU8ie+CtzSAYUIOMXoy2l23/YlJCL1ZCEwAN8=',
 VYND:'sha256-iM/VjDV5vfLnLINzfIq/9NYq4NmR8pgToiY4DjAiV8E=',
 VYST:'sha256-c9cb3g7tBGR6rt6rIgqHaa9pVqkebBFSFlWwhXrwnCg=',
 VYX:'sha256-3QiPJ9JN4ObJmx1jW7kp5mXDQ3mrAxaQLbos+F/fuQM=',
 VZ:'sha256-QGpG6QUspYbcSnmYVRV376aEV/f1BpyyagfFbtlhA3E=',
 W:'sha256-7nDkeGKc4oCm0hqHwGP+YPO+rHgxPajwggD5mJgu5uY=',
 WAB:'sha256-C69GREj21R5Bn5AZ05kjn9Qwg7ZV8LIg5+wBUGatGjU=',
 WABC:'sha256-nKO8h016rr/C4HPthla0qcUMQ7SGbD1w7JdaR69ckco=',
 WAFD:'sha256-PTBXpOxBSUZSRbnySV/nNWOwPs/wH/M6n7qCa0V9n1U=',
 WAFDP:'sha256-Fzorq709DflCvkKCFDiRku6vFw//NcjhiwPcS/agjY4=',
 WAFU:'sha256-OadoQcJ0A6IYPUD+YGmB2kWeAq8fZG+Ot1gZstZGGDs=',
 WAL:'sha256-ieIA1wlT2ld9teBWAbuC9YXJyBBJuNmDQBlwXL6P8Jc=',
 WASH:'sha256-Waax/Z+hWLw8ym3Z90zK6HNfAE8I9g7cGRP++nlloTA=',
 WAT:'sha256-y8Gx8DTPcCPuZ2qleEFIgWSU9EIRe9o7NXW9m/E4dsg=',
 WAY:'sha256-ZidV1ItXgRy1n9ImcJkP40EwRl8nVCZU8QwUEyOuD1s=',
 WBHC:'sha256-8cQML4NA9v8Vi/4sgUSppUwDjca7qNxOBIrqg3HJZJE=',
 WBI:'sha256-/ZbyArzrl+Owi/qPw3ICk0DAw5v9klaDLiBEFSdUN/E=',
 WBTN:'sha256-7ly94kk1QQVKQm3VWx98r2mbY3X5h57CgUMe008DNWg=',
 WCC:'sha256-LYJE+ckZzy8dUmb4aimcQiViP7Uaa7Cd0GA753/ynkU=',
 WCCB:'sha256-atW3PP3s++8kevhxIWIGcnrAKtPQ1OlP74/K+EVQAD0=',
 WCN:'sha256-zxEyWtY6ajZ+vT4f++zAk8gVDGfjS8uA+Udmyt8209U=',
 WCT:'sha256-SQzo2lZsuBIUbEWSh0yh2EtGl/JB58r+WDDdXJkW+Eg=',
 WDAY:'sha256-0MGamLJFajcC+nqDhOu/js7e1SJJSH0ygXcJ2gFMv08=',
 WDC:'sha256-gfVWL0cEfC2UhzkvII4UQM0U2Tg1aLtLJY3fvR0KI3c=',
 WDFC:'sha256-Q+6aDnryys9iem+yXzGGXETaLHaHpADlzVMzWxygyTQ=',
 WDSP:'sha256-Mv1t7YRVUwQrLtkLg61vOVm91YuuiImiyvgqGJlUq2w=',
 WEC:'sha256-PLVBPDvHaR3U7v12OgoqxgOwsCopaUOz4fLNTlhSm9g=',
 WELL:'sha256-2NIZeLfTU6SYvdxzm0mXQQJfbYxiDE9BL5UwjRtxzpw=',
 WELPM:'sha256-Zb+HXAahankhuy/x9DiAIFySO4mY6ropHUHxDX0Op6I=',
 WELPP:'sha256-SZBtXCjlaMZQ/13xCYN6JYsmE3Co8C3wPvDin5bfWEA=',
 WEN:'sha256-eXJFEGYx2sBOrsRjlj6BLFa6sxjLUnoMZnGcafwAnXg=',
 WERN:'sha256-tmOqeg0nbbLUrx/QVXYK++itu75V+J/yisxVBzLhhLM=',
 WES:'sha256-mA/bSFVjxJ141wsfUsjEKh4uW+WQdniQiK74VT2JwJo=',
 WEST:'sha256-NP5v56fXG4t1YnLGm1sVx5EkcGUzAZhKiOumyQiltTk=',
 WETH:'sha256-R1VmgXECu9BKGhEFBp4MiJgeiuzvnQhNOaukvhMEvms=',
 WETO:'sha256-jImmqa51xKS2ffXbEq31N7EiMd5Zow+lBjj+OnQeTmE=',
 WEWA:'sha256-aJTr+ie8Ul7JVuDkByepwCxvQf/CxCbcZ25rORfTT6s=',
 WEX:'sha256-g7x/oA+gvGXwYpPg+4hUafEA9yqZWzrJ1h7KAXj5KUM=',
 WEYS:'sha256-1gWZvN1iIYadLMT7VWheogmnvRJMlDNoW3owC75Fpv8=',
 WFC:'sha256-bNa35qDj/KUEj9GHp0v6ZjSv5RCzaoGS8Zk+A7iak68=',
 WFCF:'sha256-VefJ/qZl525ZDuwfepb8FM0kq9RG3AJipnt/o/4Iuu8=',
 WFCNP:'sha256-xjNBi/UYnmtL5FG55NbNV8rOQhLX6WolHFrkOju1ZeI=',
 WFF:'sha256-faSJGfm68HwQnwFwXP0rQnF1fT+dLp9fB0vqwLKOAyQ=',
 WGO:'sha256-LKxWZGsMngXd6FCs0jUYzAQILei7uG9PzkhRbStYJgA=',
 WGS:'sha256-5Sqls3QpCA6K48wJY4tzL7AvfswhLu+8z+umPwF0sQE=',
 WH:'sha256-iFJZeBtBJWcM/lj71kd+3qpYrAcG2//mrzv9N9OAtxw=',
 WHD:'sha256-EgxQ3PeD6xzg6XFX8zJocDPORfeqg5+bZudEz45eARQ=',
 WHLR:'sha256-lTTWIIcvyFufZZfpBC0vrCv72wE5HL6/SzEP0V8itL0=',
 WHLRD:'sha256-aT06Wr7761V3XfJvwzRVnQBV4PZ3nyAY/WOspAgK7VM=',
 WHLRL:'sha256-5xxwbfywD+Q1yS1NkvJonNJ7BgIEYdmQt9NHCDith0s=',
 WHLRP:'sha256-23fF09Rx8513tw1L0wxtF//nr+cGEijB91UG3/+vCxY=',
 WHR:'sha256-/M7UKWEeZz4dNNn4kuDmdzO9h70PjBotd4FtqVrTaJ0=',
 WHWK:'sha256-lNq2QikoLoHHbMfRn5nAnsL43rNfHiUbRdcgiTurwy4=',
 WIMI:'sha256-CpjbyCNCcc0yHe8HOYk8BYW2leSDasFavvajllB5rpM=',
 WINA:'sha256-nrf5zSmFrUx3cA4yiyKa8cOVBpg5p1go2gd/8jsWUAA=',
 WING:'sha256-gA0SIm9NNp7imtg9q2Ztb+VpH8eJlpM6A44jPoxqLTA=',
 WIX:'sha256-vFYM4Cp+xldWElX/GFnU8nqAPH7O5GXIECFDMYQk5P4=',
 WK:'sha256-H0Bg0sQuZL/YwlZ/F+HBRzSlAo0gT47iyTheLTJ8Eb0=',
 WKC:'sha256-SqBCIZIUlay8hg7lak6VRqyNJTWNtieJtbjayuyAPI0=',
 WKHS:'sha256-mJK3WO6tZQu/d00nXT3z8kxSkkGSgQfh1Bw3TKzZa5o=',
 WKSP:'sha256-4nhOcfUCRBBTqnBJcqAvySAXkhs3Rh5c17OujhgXtO0=',
 WLDN:'sha256-Vwz9inq1jsN4V2IiuF/FZnLBXyceRkcPJh65tsWSIhs=',
 WLDS:'sha256-VE+7pp6IRTfVRl46wRbl0OhNrPY1ELhr8GSPyN1vSag=',
 WLDSW:'sha256-Ni7qsgOt4jwTw6sUegFsJxrrtx6ZRec64cHiGmxRoAk=',
 WLFC:'sha256-zCe2ndwPjPmh81OucbdfzAHSYcqF68Mqm+RoXiTxIhc=',
 WLK:'sha256-RpPvL50b5Qq8AhxqG6l0Z2J6HFD3D3FNssCMMYcqTq4=',
 WLKP:'sha256-98roORfrf3yHQN29emCa2+rvsp+MNSVRtWm9VRA2NQ8=',
 WLY:'sha256-0GfSy+XiWCd2n3tp+lnf7U9tk7XBSdN9C30aDf3bcNA=',
 WLYB:'sha256-pqoAjzKyGsBrtSWAvM3+nIhNJXOmxp6DVAbuwzyZpok=',
 WM:'sha256-rgp2jeTpDUY6dCExftC9FT0qLq+jJofekIHIkZcZrb8=',
 WMG:'sha256-bvAD71PT+RSjc2UNkzcbFC0Vj1XMK//i5+pbkitzWKc=',
 WMK:'sha256-ik9RHVlSxyK7BLOZhXd2dmS3yeiE4vl/zSIOrwmzQwA=',
 WMS:'sha256-V+qf0cUinRbTYpey3J0ZRf9+8nIpC7mcHP87wqi64AQ=',
 WMT:'sha256-mvpM5T29dSOn2ZjJ8a0WANdrxWmWzAKvU/7t8PN+VVE=',
 WNC:'sha256-vzlpnkdj/Ad3ShPX59qA6Gi2iNpl3NYq4gYJYDtcrmI=',
 WNEB:'sha256-zWfYrGinFbHBciCKw1M5zq2NXTzVBeDXYEq3RAHSK+E=',
 WOLF:'sha256-g3ZMKl8ZW3RwVWQi6lnskyKyhSs2xtOsUS6qT+NjluY=',
 WOOF:'sha256-yVJKMUG+4oTp6lV9a91G2lKcVeIk86Em5z5LZDWdOxs=',
 WOR:'sha256-SxuN/UTkwAy1j3+gMvk+sLioMpunZWGRaqUIWQPab6U=',
 WORX:'sha256-CURKPY48pNWqAhHSPHmj7UADbp8Of3nOhk3mSQESRLA=',
 WPC:'sha256-FW6MEzB9twFOniVQ9bnpBu7Cjn+QPY0UuzJrBYf2rLk=',
 WQEY:'sha256-uWgqQbTU3RNxCBIgs11F8oVL8uODMpphotgdHv5x+C0=',
 WRAP:'sha256-2fDl5USvWZ3oFRxXXbpePJ3S/VYhbLaboGpzZk6INwo=',
 WRB:'sha256-o75Z8kyC2mrC1FsKqXd/+iht7+X6Rd4Dk0Fsn/4OD0U=',
 WRBY:'sha256-l6qlGJXwOx54+o46+Gojol966GyYo+6K9sX321Tc9h4=',
 WS:'sha256-IITWwnaDzEfQR+3U1Rk2gzMjudUmZBr2o+2oyoqoDSM=',
 WSBC:'sha256-wNcxncrF0peI4SeVRbPDxtSsLCDmkSylwhs1MyzuZP0=',
 WSBCO:'sha256-3j1tPdb8FN3aq24YUpt+ZzUOLRP6MoZs2cYM6WTu3UE=',
 WSBF:'sha256-mB+FMG26zcXC6ZHfNUYg9r+YlIHJe3zIU47dQztJeuo=',
 WSBK:'sha256-fKZMOMpCLcInDDYK7v0w3kZ5quWVlndsTy7C9coAvlU=',
 WSC:'sha256-jcydo+/+tueIoTHaeCcoKQ95p/GqbXpZp7KgQyiRQ10=',
 WSFS:'sha256-TLg0Gp2cuDWLr6OljHppL0FJzIiPXPBMuVo1r1Q5Rjo=',
 WSKEF:'sha256-VksU/ycuFGpFz6vbvDYhydTkZ34dJTjCAkHQD4FChuk=',
 WSM:'sha256-s/FEjtvJRpnLoYXqutaoxC97tjufIhxUglrldSKphPE=',
 WSO:'sha256-XXXBJWcg/m9I/zSfw1TPo6t1NLo0ktmXmt7uocSA/bU=',
 WST:'sha256-KGhC9BkPRWeSO3zteqVDj1COkLwWOgJ6WugHsSZaKu4=',
 WSTRF:'sha256-/QUlABrba5qPw6aDCfIWQOp3fSO3jw5cYrZLLCZYFNQ=',
 WTBA:'sha256-B0Ob1NW7RJRIkvAzk+A+yaGDOXFDJglqr4u0y+UoVXU=',
 WTER:'sha256-dW2JWBMt3rq4KlksLrNccROy6v3x1FHm1iirUfRPuSk=',
 WTFC:'sha256-XGC99N1wqyjzzVq6P47z/luRylnFugAbaPDvMWlqNIw=',
 WTFCN:'sha256-QW9/W/0/1tPpzNIHEw+wAYaT7a4hfdxMZIkw1N54Lq8=',
 WTI:'sha256-EafhRS7flYMpgw+HsaQWLHRCqr3nrCqpLk0MDqjCVVk=',
 WTRG:'sha256-a7yu0plBneZTVr89Cjme8kioklHnDrBxs+Schja57HY=',
 WTS:'sha256-sz1qyhX8WjLJNpVL5lXQt41cLwUSHFrkuFMPmppQoZk=',
 WTTR:'sha256-D6YdCSGf6n+NtdzeYzo7HLk5LA+pzC/PPAznO/dNCRA=',
 WTW:'sha256-zfy9VmQp75t87B6Zn82VEbWcz07IC8d6GfOpKn7bc88=',
 WU:'sha256-VfxfKGnednGsPVZdSmC1Bp2YxMe1i+JhaCiTzN+BDPM=',
 WVVI:'sha256-QVPp4KvJbBO8lwVn0V0oYFjgU/NeO+h5EetkRlAqwQg=',
 WVVIP:'sha256-ithAGgxTwmkBNaJniGkztxkJhyWJqkxQy85XmFkaVh8=',
 WW:'sha256-CN7l4zAjUgXcEUfx3pmcbnJaiwwww8pNejKYJtJZ7LI=',
 WWD:'sha256-5ERNnRTTEKlpr7TExS5KUCdQGOdvTzQlF4c4TsoDBtY=',
 WWW:'sha256-nbe2bfC1Pgte/UvbTiDsjQq2bUqGkLi/zI4RbG2kvGk=',
 WXM:'sha256-yd7z4sAMKOppR08lULY3AA9c3jYFPKuQyUMb+xHEmm8=',
 WY:'sha256-dxkLbo86S0tQ6reHCABJibqN13h6CCmtnbhCgbkjgAU=',
 WYHG:'sha256-YHjfQzkpkm3hslXTsWFbDs1lM/CpcJ4rYquWqA6NiJo=',
 WYTC:'sha256-18K08rzL6rkBowR1d7d3eEG1grxCuDSfETocLD13SKk=',
 WYY:'sha256-KveXdQ3dOhMfcdLp+e3eEZZOdzuXsAb+bvcO8PPQKoY=',
 XAGE:'sha256-OGm+IeKYelDGIh9EQDVPgJnSNnC6m0kYNzRPmp8Ie50=',
 XAGEW:'sha256-2YcNLkB/a51XInvjxiahtVAZoi2IbV0lwQCegGqtApo=',
 XAIR:'sha256-YLD6X7z/JrAsDsSDso1ofFghMNE3l+O7Za8KXJYraug=',
 XBIO:'sha256-ou1HCTITte25SDW8GARspB+U0e3/OXK6bXCrfo3Quio=',
 XCUR:'sha256-Gz/iECQ86cAQ9JKOy6b2myEkj9Ic1SrPY6QoDAerxNo=',
 XE:'sha256-a+CipaBovfGxt6IRnorOZ1qveCzbBEJkb3pEU8R4z30=',
 XERS:'sha256-04ncBdYw2QvkNe1jxWitwO/0/9Q4/uCdDZJCo6ZZTxc=',
 XESP:'sha256-Qh60/3hWBDcfNdSgUFdv97I3Yf+QbnUoPXa7GlqYJAw=',
 XFOR:'sha256-VdIOO6Ev/xyORTDLUfiDUVaPcj3lbNJzWPQUPHHIPR8=',
 XGN:'sha256-z8IUHIRA7HCQijwpGL5wufEyLMzVf2YGHEVsroHw200=',
 XGPU:'sha256-/oBIIJUJl2+6F9SOuvdc+7t36QK2cPyfNlJBtjXSvIA=',
 XHG:'sha256-j3BMg90WHTjStgcMlqI4H0Omuza9NPjvxL7nO/vPSQw=',
 XHLD:'sha256-E0zJo+ktS7976jWzs1iMsIATc3I33GOT2lm51Ppoh3s=',
 XHR:'sha256-/Tw2DUX2DlG2ZgWtjST8T2uRpNw8KWxVZIGytROCuxU=',
 XIFR:'sha256-qN76zxKlEciwr/1T5wl4tjiK6TJeDBO4SE6ufSn+igw=',
 XLAB:'sha256-3zPMQHMh5ZP7hcTbfa9rjsGKZlZ8m3N768fRUUZLEc8=',
 XLABW:'sha256-YLb8dg37f0/Q3/Wjqbjj9IFFP0Up73WvL0kLtOWNmE0=',
 XLO:'sha256-hV8HBn9+o9meHHeeb17MBsuA9yrNIIuFuH4vr4SxAsU=',
 XMAX:'sha256-82Enb0p402oSBPzKLmGCxEKWQFd9e8TPTChd5wFQ3Nk=',
 XMTR:'sha256-UVkP1x76qTVEXddKHnHGKXy66RTwWQgKrubwaFuLw/8=',
 XNCR:'sha256-yEKMOUK9G96cZMhETtFxybc0gdwzEdBWpCpZG5gxkso=',
 XNET:'sha256-tOEuyGA8YLjJ9lD+8QIkyXeLyInreVAW84Pt3KIH+O8=',
 XOM:'sha256-wi33a7+3CWp8oCed1XM0yVkViWvrSMYbESxCj0fjuKc=',
 XOS:'sha256-ZAab/i/t/+Zwu+C4r4G4WWEAj2oK/sxp2fKqqzFjYEA=',
 XPEL:'sha256-VqexBjUHwyMymDd4nKbqHgfEbfZv8esUyPQl6o/b738=',
 XPER:'sha256-kZGcvH4TTj0GGwbYaRu3Ii303rgk5kDKiNAdhe77WOA=',
 XPO:'sha256-BVg2CzcYcsfKPxcccUSqM230g03Lf5dcT+eSahTyq/o=',
 XPOF:'sha256-MY/l3qCFo9ruVz8H39ZkZ7bKaL4ptd19OEe7tv+0Qd8=',
 XPON:'sha256-POkvroOQeEEVH/iQnHhvERktWhTwR6wfcSRkt/ptQX4=',
 XRAY:'sha256-YUt5iiqGNy1WN4L8qD+y9qrxBewnzvylrWoCw55EJXM=',
 XRN:'sha256-PrGr1DUobFDx+56CdUv6sQVwXplXqHUQoxIXFpWxGAg=',
 XRX:'sha256-AEehiDYN4qxMghEjvWYA8tbmnTF+pIBOkehGESBAxf0=',
 XRXDW:'sha256-tmF2TLqXilJhNFJEEtx0bgsPwXg+Ej84O7Q/5yEGy/U=',
 XTIA:'sha256-nIDJzfagKqdpA3EsZizUSMZC0un+sybFC9fJwYO+GMs=',
 XTKGF:'sha256-+jjXM/HYCoGP95cj7g57kLFuplRLQ3wl/14nGvjixLc=',
 XTND:'sha256-7RYWRqHIwS4XJlNRc7/Rt76sLU1WEVEy8Qvc4049HPc=',
 XTNT:'sha256-Kn47YIQPz1uBYtMd7qsK90BO3fNSo1YGsPt5eFtruns=',
 XWEL:'sha256-egwkOCrr+0icE6AlxgWXhFuZJe3EaL7c13R1ODJwe4Y=',
 XYL:'sha256-/R1JmrpV+uH5Jzy09r1I2scVam1ltZmBKsiwQnMasng=',
 XYZ:'sha256-f9S1eDLMkYu87XPKRwgoujOdxZ+O/o5R4coYOylVjL8=',
 XZO:'sha256-GLJfxJPMPwpkelN0rFxcMGOanYqY/ChY5ZYJT8X9JKQ=',
 YALA:'sha256-Nh4kzyQzlhPR+uaTU37Uqzb5O8eUbTbCC4MzxKZ3uUA=',
 YBGJ:'sha256-8xTlSqlEBxkpGs3xTZ1QWWcqaBrIrGWfP767EU3+OZc=',
 YCBD:'sha256-XFoLPAjn/gYDYRe6EO0wDsvyJRTgGk9ud8LcW2t/YCI=',
 YDDL:'sha256-fg++yGnvt7hUVdDTl4wue1v7vnsXtyO3Y3LF3T96Y5g=',
 YDES:'sha256-6Qqxt5gclcmB+lEFKGE/rhQNxzKXVGqYZSaIdk7cZ14=',
 YDESW:'sha256-5lmHABKcw0ZPSc/0VpYt/Hfcknu/nWhWhWH9nfFjTmY=',
 YELP:'sha256-BM5UNMDLhqXEVJG8h29+n3/nbHMiD6CoqMHzSSvFnXc=',
 YETI:'sha256-ZSKp75E3DgeJJWdBXYCeKd9QdtK223JEgi8PT1xWBzE=',
 YGMZF:'sha256-8RjvBcTy5ry5Bcwg5melOiLUxXqzh/EbL7XOvmlrTho=',
 YIBO:'sha256-T6z+pPzN+gxsSSxZ/uRIAMcD8TurkKqE0x9hRb7oKkk=',
 YJ:'sha256-Dy7zPG2qEa8knysspvCMrXXGHrBD9ZV6cTqJgY83x5c=',
 YORW:'sha256-2CANbQer/sk0l6b3aty1UTvp6lhlvhThsF6rpLhSmQ8=',
 YOU:'sha256-npfW4GNZavV3y2yK5iqhPuKOeZpA6Qtm/U4iChdIpx4=',
 YOUL:'sha256-aSjZC646LaJaQfT1LFiDMjO7KYQ1f1Llh5hnXFd2Lp0=',
 YSS:'sha256-ow3C6BI35xV7GN0g3IB2Rs7vQ4h9DaMn1ms7oSf5KyQ=',
 YUM:'sha256-ymKPpzczBdN4ec4BI8KVsT/aGbizkvNXbYVpd9g8bLg=',
 YUMC:'sha256-38UOBJ7FAhciefW1ra2n3kzztKQXtI+VqoLf7/kpEuE=',
 YYAI:'sha256-dHvbbXLjTcisDANpvSseIjqDXtkqgYAPVgmQwutniE0=',
 Z:'sha256-Algtq5Rw5jCMiGxYLiD9JZxDgL8C36JE8V9qq3+RfQI=',
 ZARE:'sha256-juCv7yrd3msErMHeZdbDVhzoYu4HVRHXEDAq0K83Ykc=',
 ZBAO:'sha256-W2OPpsuIVFnWVb8PfRNpcKh2jpJJUGIVSTGoRPU5jPo=',
 ZBH:'sha256-mhIfj3gsQtfrEQ8yniIVlsBUJH3Rs0mFCcio4FU7oYg=',
 ZBRA:'sha256-T7qufApzD0jeYu3ANxA+mnRN6eIJoaKg1K6tCPpQAIs=',
 ZCAR:'sha256-jJoBa0LXxAZbuw++obInPNHGu275FxmKXvd1m5X/WzA=',
 ZCARW:'sha256-3AnDJjiuo8vLlvAPzGx/dGm4a8OebMZKl7lngm76Uog=',
 ZCMD:'sha256-0j0lllR9kcWkUSLH1WBEzXabjausVj61oDbvrTLz2cI=',
 ZD:'sha256-2O2AlhLlcBNrchipA0CxVxH2RbzfsAF1Guzpz/7v3v4=',
 ZDAI:'sha256-MNH59rgxJYUMo7l2PKfg+ArcHP1Efwbo8fnDXW7Ti+g=',
 ZDGE:'sha256-DQa6A3mS++qcsgrNDWzrxBHiGjX6OZu5nNu4d4k+8+8=',
 ZEO:'sha256-XmmO73DxLfLZcF/+hnCgWlVt/EUItxIorlkLv5xNq3Y=',
 ZEOWW:'sha256-avmHjIVYBAkUxOyUNtL96NGrzpDNE9Cmb/xlo3rW4u8=',
 ZEOX:'sha256-+FW86jYB0qIIee+o8L4Vl07SavWACPNTWS/cNf2OgQg=',
 ZETA:'sha256-RLL/XEpGF2hte6KsVZcCOYs0kYdUCUEV9nAzi2SR6nE=',
 ZG:'sha256-HGojNDXPjqnHbnX2V11XVOYZoP5qNkaaQEHABlmFqHQ=',
 ZICX:'sha256-cFUOFLsQKpqZgeF5hyKrQvGvbQa4ko4kppkTG/3gH2s=',
 ZION:'sha256-H/qOz3VScxWTLH7Z/s7K9NEGnfG+S2P+62Qe3pZWyNc=',
 ZIONP:'sha256-NCqTPfLfN1IBZ4sEfxmNKsMAI57DP7lGRsjmyduOhf8=',
 ZIP:'sha256-11hYpTuPt5SR0EIdzpcer1SpFwaMiDDgH5g5fHWLhFU=',
 ZIVO:'sha256-Nh8AqzaIDKAQ3aNQxa+oc9o0/j3JjfgAdo7A0FVN5+c=',
 ZJK:'sha256-dul/HqBNz3+1Q+ISwqYTTvhq0ln0msYlU+Qi0ETZC+g=',
 ZJYL:'sha256-vvi+wOvNIWq46EJePEI/faOk7sxXzyAZCKNJsu6iqMc=',
 ZKIN:'sha256-n7DUMteh+nUDJ5R7q2vS6Sh+E0v/+BfG6DCAu9ki1Ps=',
 ZLAB:'sha256-sMUcjpakc0yS5SEVFwiinRUs8GDuLSaTaqqTdbwtu/E=',
 ZM:'sha256-ssyVsFm8Mm57WC/AjWoafFlu7H2VPTS+MpbGHo2nVFk=',
 ZOMDF:'sha256-x0xIyWxCGUI5T/M4TvY/+lPq2wNNEuJ10hGTC8fGOeU=',
 ZONE:'sha256-CYIvwObMjdrWi2G6yQEm11Ph30hAkUFNFYuTFlG9DsI=',
 ZOOZ:'sha256-EVG1unLYhKszmfipalDi1EoEOF2TUbl1pJdWk3rfxcw=',
 ZOOZW:'sha256-yBS43kBV5V63NTpwpDKVnRXe+WWWM7cMkCcpMKCmRK0=',
 ZS:'sha256-+npXq4xoSoMrTeLvx7ebIQX3Jpwh6PV6wdn/CN4N6/w=',
 ZSPC:'sha256-G7WO1C4SMvH6KjEVZL+8YydlJ1I6QOd5RxvFvdY+UqM=',
 ZTS:'sha256-sIXkXhjppsV6G+uElYHXu+Afbvp42JwFm7lWH/jHCeE=',
 ZUMZ:'sha256-LBQSpoY7moY8d6q3qRKJPuWAxSYpBYXMAmpNM6Gdd6g=',
 ZVIA:'sha256-pcX7JI3Q4oIK561PvpxqO3SIGgzIVOz66nzqd8Qx7d0=',
 ZWS:'sha256-QGar8KwbuquOcVPBtaPg4jTNYSHpuTDWP3/eDK0h1Kw=',
 ZYBT:'sha256-2Qd/ajfB/mYOS+6LyvQKV510Ni7xjUX0CBalaf9RKKw=',
 ZYME:'sha256-ldgCLkDqcapTlDXfo6lwU9jVfL65X2lh3oCUNZx0Of0=',
 ZYN:'sha256-0LxZXY79XLNvEPf88QvaP4YoybLpMP0vPaSA8dQznAo='
};
function fiHasHistory(c){
 return [c?.quarterly,c?.annual,c?.reviewHistory?.quarterly,c?.reviewHistory?.annual]
  .some(rows=>Array.isArray(rows)&&rows.some(r=>r&&[r.revenue,r.netIncome,r.dilutedEps].some(fiNum)));
}
function fiUseHistory(saved,live,filings,ticker){
 if(!saved||saved.ticker!==ticker||saved.identityVerified!==true||saved.partial!==false||
    saved.source!=='SEC EDGAR'||!fiDateKey(saved.asOf)||!fiHasHistory(saved))return false;
 if(filings?.identityVerified===false||live?.identityVerified===false||fiHasHistory(live))return false;
 if(live){
  if(live.ticker!==ticker||live.source!=='SEC EDGAR')return false;
  // Older servers can return a complete, empty response for a foreign annual report.
  const periodic=live.statementFreshness?.latestPeriodicFiling;
  if(live.partial!==true&&!(live.partial===false&&live.identityVerified===true&&
     ['20-F','40-F'].includes(periodic?.form)&&periodic.url&&periodic.url===saved.statementFreshness?.latestPeriodicFiling?.url))return false;
  if(live.profile?.accountingStandard==='IFRS'||fiNum(live.health?.cash)||fiNum(live.health?.debt)||fiNum(live.ttm?.revenue))return false;
  const filing=live.statementFreshness?.latestPeriodicFiling;
  if(filing&&filing.url!==saved.statementFreshness?.latestPeriodicFiling?.url)return false;
 }
 return true;
}
async function fiPublicHistory(ticker,signal){
 const integrity=fiHistoryPins[ticker];
 if(typeof integrity!=='string')return null;
 try{
  return await fiBoundedSection(signal,5000,async child=>{
   const r=await fetch('assets/sec/history/'+ticker+'.json?v='+encodeURIComponent(integrity.slice(7,23)),{credentials:'omit',integrity,signal:child});
   if(!r.ok)return null;
   return r.json();
  });
 }catch{return null;}
}
async function fiFetch(completeCacheRenderedByCaller=false){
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
 let saved=fiFresh(hit.core,Date.now(),86400000)&&fiHasHistory(hit.core.data)?hit.core.data:null;
 let historyBlocked=false;
 const partMs={};
 const active=()=>fiFlight===flight&&!controller.signal.aborted&&fiLiveOK()&&key===fiCurrent();
 try{
 function paint(render=true){
  // Core first, filings data may add only the enumerated enrichment fields.
  const preview=!historyBlocked&&fiUseHistory(saved,values.core,values.filings,ticker);
  const f=values.filings||{},c=preview?saved:values.core||{};
  const combined={...c};
  if(c.identityVerified===undefined&&f.identityVerified===false)combined.identityVerified=false;
  const trustedF=combined.identityVerified===false||f.identityVerified===false?{}:f;
  if(f.identityVerified===false)combined.filingsIdentityMismatch=true;
  if(preview)combined.historySnapshot=true;
  combined.health=preview?c.health:fiHealthOverlayCached(c.health,trustedF.financialHealthEvidence);
  for(const field of ['segments','segmentReconciliation','segmentPeriod','segmentStructure','insiders','ownership','earningsEvents','reportedQuarterlyEps','reportedQuarterlyFinancials','reportedQuarterlyIssuerFcf','latestStatementEvidence','latestHealthEvidence','recognizedBorrowingEvidence','periodDebtEvidence','cashReconciliationEvidence','longTermCarryingEvidence','sectorBalanceEvidence','cashNoteEvidence','parentEquityEvidence','cashNoteDebtEvidence','balanceScopeEvidence','sectorStatementEvidence','foreignQuarterSelections','selectedClassAnnualEps','issuerSecurity','filingFramework'])if((!preview||['insiders','ownership','earningsEvents'].includes(field))&&Object.prototype.hasOwnProperty.call(trustedF,field))combined[field]=trustedF[field];
  if(Array.isArray(trustedF.filings)&&trustedF.filings.length)combined.filings=trustedF.filings;combined.limitations=[...(Array.isArray(c.limitations)?c.limitations:[]),...(Array.isArray(f.limitations)?f.limitations:[])];
  if(fiPeriodChoiceKey!==key){
   fiPeriodChoiceKey=null;
   const annualOnly=!fiHasHistory({quarterly:combined.quarterly,reviewHistory:{quarterly:combined.reviewHistory?.quarterly}})&&fiHasHistory(combined);
   if(annualOnly)fiPeriod='annual';
   else if(fiAutoAnnual)fiPeriod='quarterly';
   fiAutoAnnual=annualOnly;
  }
  fiData=combined;
  const label=part=>({queued:'waiting',loading:'loading…',cached:'cached',ready:'loaded',partial:'partial',failed:'unavailable',identity:'identity mismatch',skipped:'withheld',scope:'withheld (reporting source differs or unverified)'})[fiParts[part]];
  fiStatus='SEC statements: '+label('core')+' · Filing details: '+label('filings')+(c.asOf?' · '+c.asOf:'');
  if(preview)fiStatus='Saved SEC statements · '+c.asOf+' · Live refresh '+label('core')+' · Filing details '+label('filings');
  if(Object.values(fiParts).includes('failed'))fiStatus+=' · No immediate retry.';
  if(Object.keys(partMs).length)$('fiLoadStatus').title=Object.entries(partMs).map(([part,ms])=>(part==='core'?'Statement':'Filing')+' request '+(ms/1000).toFixed(2)+'s').join(' · ');else $('fiLoadStatus').removeAttribute('title');
  if(render){fiRender();earnDraw();}
 }
 fiParts={core:'queued',filings:'queued'};
 if(fiFresh(hit.core)){
  values.core=hit.core.data;fiParts.core='cached';
  if(values.core?.identityVerified!==false&&fiFilingFresh(hit.filings,values.core)){
   values.filings=hit.filings.data;fiParts.filings='cached';
  }
 }
 // Only the synchronous complete-cache reopen caller already renders both
 // earnings and fundamentals immediately. Partial and expired paths retain
 // every existing progressive paint and validation.
 if(completeCacheRenderedByCaller&&fiHasHistory(values.core)&&fiParts.core==='cached'&&fiParts.filings==='cached'){
  paint(false);
  if(active()){fiLastAttempt={key,at:Math.min(hit.core.at,hit.filings.at),ok:true};fiFlight=null;$('fiLoad').disabled=false;}
  return;
 }
 paint();
 // A same-origin file can paint while the authenticated SEC request runs.
 const previewTask=!fiHasHistory(values.core)&&!saved&&fiPublicHistory(ticker,controller.signal).then(data=>{
  if(data&&active()&&fiUseHistory(data,values.core,values.filings,ticker)){saved=data;paint();}
 });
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
   let j=await fiBoundedSection(controller.signal,part==='core'?40000:100000,async signal=>{
    const r=await dpApi(path,{method:'POST',body:JSON.stringify({target:ticker,...(q4End?{q4End}:{})}),signal});
    if(r.status===401||r.status===403)historyBlocked=true;
    if(!r.ok)throw Error('Unavailable');return await r.json();
   });
   if(j?.ticker&&j.ticker!==ticker)historyBlocked=true;
   if(!j||typeof j!=='object'||j.ticker!==ticker)throw Error('Invalid response');
   if(!active())return;
   if(part==='core')j=await fiSupplement(j,controller.signal);
   if(!active())return;
   const scopedFiling=part==='filings'&&sourcePin&&j.identityVerified!==false&&!j.partial;
   const witnessed=scopedFiling&&fiFilingWitness(values.core,j);
   if(scopedFiling&&!witnessed){fiParts.filings='scope';continue;}
   values[part]=j;fiParts[part]=j.identityVerified===false?'identity':j.partial?'partial':'ready';
   if(j.identityVerified===false){fiCache.delete(key);saved=null;historyBlocked=true;}
   if(!j.partial&&j.identityVerified!==false&&(part!=='filings'||witnessed)){
    const entries=fiCache.get(key)||{};entries[part]={data:j,at:Date.now(),q4End,sourcePin};fiCache.delete(key);fiCache.set(key,entries);
    while(fiCache.size>24)fiCache.delete(fiCache.keys().next().value);
   }
  }catch{if(active())fiParts[part]='failed';}
  finally{partMs[part]=performance.now()-started;if(active())paint();}
 }
 if(previewTask&&active()&&!historyBlocked&&!fiHasHistory(values.core)&&values.core?.identityVerified!==false)await previewTask;
 if(active()){
  const completed=fiCache.get(key),complete=['core','filings'].every(p=>['ready','cached'].includes(fiParts[p]));
  fiLastAttempt=fiAttemptReceipt(key,complete,completed);
  fiFlight=null;$('fiLoad').disabled=false;
 }
 }finally{
  // A request completed after the Market page was hidden must not strand its
  // own in-flight marker; never clear another ticker/account's newer request.
  if(fiFlight===flight&&!active()){fiFlight=null;$('fiLoad').disabled=false;}
 }
}
$('fiLoad').onclick=()=>{fiEnabled=true;void fiFetch();};
for(const b of earnPanel.querySelectorAll('[data-fi-period],[data-fi-series]'))b.onclick=()=>{if(b.dataset.fiPeriod){fiPeriod=b.dataset.fiPeriod;fiPeriodChoiceKey=fiCurrent();fiAutoAnnual=false;}else fiSeries=b.dataset.fiSeries;fiDraw();if($('fiStatementsDisclosure').open)fiStatementRows();};
const fiUpcomingToggle=()=>{
 const el=$('fiUpcomingDisclosure');el.open=!el.open;
 if(el.open){earnRender(!!earnFlight);el.querySelector('summary').focus();}
};
$('fiEarningsDetails').onclick=fiUpcomingToggle;
for(const b of earnPanel.querySelectorAll('[data-fi-estimate]'))b.onclick=fiUpcomingToggle;
$('fiUpcomingDisclosure').addEventListener('toggle',()=>{
 const el=$('fiUpcomingDisclosure'),state=String(el.open);
 $('fiEarningsDetails').setAttribute('aria-expanded',state);for(const b of earnPanel.querySelectorAll('[data-fi-estimate]'))b.setAttribute('aria-expanded',state);
 if(el.open&&fiLiveOK())earnRender(!!earnFlight);
});
for(const id of ['fiHistoryDisclosure','fiStatementsDisclosure','fiSourcesDisclosure'])$(id).addEventListener('toggle',()=>{
 if($(id).open&&fiLiveOK()){fiRender();if(id==='fiHistoryDisclosure')earnDraw();}
});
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
  earnDismissed = earnPanel.hidden;
  earnStock = {ticker,company:company || (prior?.ticker === ticker ? prior.company : '')};
  $('earnOpen').hidden = false;
  if (!earnDismissed && prior?.ticker !== ticker) earnOpen();
  else if (!earnPanel.hidden && prior?.company !== earnStock.company) earnIdentity();
}
function earnIdentity() {
  const {ticker,company} = earnStock;
  txt('fiHeaderTicker',ticker);
  const host=$('earnIdentity');
  if(!fiSameRender(host,[earnCurrent(),ticker,company]))host.replaceChildren(dpLogo(ticker),arE('strong',company ? company+' · '+ticker : ticker));
}
function earnClose(focus) {
  earnDismissed = true;
  earnPreference(true);
  earnFlight?.abort();
  fiClear();fiEnabled=false;
  earnPanel.hidden = true;
  earnStopAutoRefresh();
  $('earnOpen').setAttribute('aria-expanded','false');
  if (focus && !$('earnOpen').hidden) $('earnOpen').focus();
}
async function earnOpen() {
  if (!earnStock || !sameUser(activeUid)) return;
  earnDismissed = false;
  earnPreference(false);
  const opening = earnPanel.hidden;
  if (opening) earnManualPosition = false;
  // The fixed popup cannot affect the search anchor. Read it before
  // unhiding the previous large financial report, avoiding a forced layout.
  const dockAnchor = opening && earnDesktop.matches ? earnDockAnchor() : undefined;
  earnPanel.hidden = false;
  earnScheduleAutoRefresh();
  if (!earnManualPosition) earnDefaultPosition(dockAnchor);
  else if (earnPanel.style.left && earnDesktop.matches) earnPosition(parseFloat(earnPanel.style.left),parseFloat(earnPanel.style.top));
  $('earnOpen').setAttribute('aria-expanded','true');
  const {ticker} = earnStock;
  const key = earnCurrent(),refreshKey=earnRefreshKey(key);
  if (earnFlight?.refreshKey === refreshKey && !earnFlight.signal.aborted) return;
  earnFlight?.abort();
  const request = new AbortController();
  request.key = key;request.refreshKey=refreshKey;
  earnFlight = request;
  earnIdentity();
  $('earnSources').open = false;
  $('fiUpcomingDisclosure').open=false;
  $('earnBody').scrollTop = 0;
  const hit = earnCache.get(key);
  if (hit?.refreshKey===refreshKey && fiFresh(hit,Date.now(),300000)) {
    earnCache.delete(key);earnCache.set(key,hit);
    earnData = hit.data;earnDataKey=key;
    const hasWarmCore=fiEnabled&&fiWarmCore();
    if(hasWarmCore)void fiFetch(true);
    earnRender();
    if(fiEnabled&&!hasWarmCore)void fiFetch();
    earnLastAttempt={key:refreshKey,at:hit.at,ok:true};
    if (earnFlight === request) earnFlight = null;
    return;
  }
  earnData = {};earnDataKey=key;
  const hasWarmCore=fiEnabled&&fiWarmCore();
  if(hasWarmCore)void fiFetch();
  earnRender(true);
  if(fiEnabled&&!hasWarmCore)void fiFetch();
  return earnFetch(request,ticker,key);
}
async function earnFetch(request,ticker,key) {
  const {signal} = request, target = {target:ticker};
  // Detailed SEC statements already cover these periods. Avoid queuing a second
  // CompanyFacts download behind the same rate limiter.
  const sec = fiEnabled?null:dpApi('sec-financials',{method:'POST',body:JSON.stringify(target),signal}).then(async response => {
    if (!response.ok) throw Error('SEC request failed.');
    const result = await response.json();
    if (result.ticker !== ticker) throw Error('Mismatched ticker.');
    return result;
  });
  const jobs = sec?[['sec',sec]]:[];
  if (dpHasFinn()) jobs.push(
    ['upcoming',dpUpcomingFor(ticker).promise],
    ['history',dpMarket('finn-eps-history',target,signal).then(result => {
      if(!Array.isArray(result?.periods)||(result.ticker!==undefined&&result.ticker!==ticker))throw Error('Invalid earnings history response.');
      return result.periods;
    })]
  );
  let failures = 0, pending = jobs.length;
  const active=()=>earnFlight===request&&!signal.aborted&&fiLiveOK()&&earnCurrent()===key&&request.refreshKey===earnRefreshKey(key);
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
  if(!jobs.length)earnRender(false,false);
  earnLastAttempt={key:request.refreshKey,at:Date.now(),ok:!failures};
  if (!failures) {
    earnCache.delete(key);
    earnCache.set(key,{at:Date.now(),data:earnData,refreshKey:request.refreshKey});
    if (earnCache.size>24) earnCache.delete(earnCache.keys().next().value);
  }
  if (earnFlight === request) earnFlight = null;
}
// No background financial polling: the single popup timer exists only while
// the explicitly opened report remains visible. Provider TTLs bound refresh;
// recovery waits for the normal cadence, never retries an individual request.
function fiAttemptReceipt(key,complete,cached,now=Date.now()){
 // Completed mixed cache/online requests must not renew older proof merely
 // because the UI reread it. Cache entries are admitted only by source validation.
 const verified=complete&&fiFresh(cached?.core,now)&&fiFresh(cached?.filings,now);
 return {key,at:verified?Math.min(cached.core.at,cached.filings.at):now,ok:verified};
}
function fiRefreshDue(attempt,key,now){
 return attempt?.key!==key||!fiFresh(attempt,now,attempt.ok?FI_AUTO_SUCCESS_MS:FI_AUTO_RECOVERY_MS);
}
function earnStopAutoRefresh(){
 if(earnRefreshTimer!==null)clearTimeout(earnRefreshTimer);
 earnRefreshTimer=null;
}
function earnAutoVisible(){return !document.hidden&&fiLiveOK()&&!app.querySelector('[data-page=market]')?.hidden;}
function earnScheduleAutoRefresh(){
 if(earnRefreshTimer!==null||!earnAutoVisible())return;
 earnRefreshTimer=setTimeout(()=>{earnRefreshTimer=null;earnAutoRefresh();earnScheduleAutoRefresh();},60000);
}
function earnAutoRefresh(){
 if(!earnAutoVisible()||!authorized||marketBusy||val('paTarget').toUpperCase()!==earnStock.ticker)return;
 const now=Date.now(),key=earnCurrent(),refreshKey=earnRefreshKey(key);
 // NY-date and credential changes supersede an old in-flight request.
 if(earnFlight?.refreshKey!==refreshKey||earnFlight.signal.aborted){
  if(fiRefreshDue(earnLastAttempt,refreshKey,now)){
   earnFlight?.abort();
   const request=new AbortController();request.key=key;request.refreshKey=refreshKey;earnFlight=request;
   earnData={};earnDataKey=key;earnRender(true);void earnFetch(request,earnStock.ticker,key);
  }
 }
 if(fiEnabled&&fiFlight?.key!==fiCurrent()&&fiRefreshDue(fiLastAttempt,fiCurrent(),now))void fiFetch();
}
document.addEventListener('visibilitychange',()=>{
 if(document.hidden){earnStopAutoRefresh();return;}
 earnAutoRefresh();earnScheduleAutoRefresh();
});
function fiConsensusSource(){
 const host=$('fiConsensusSource'),ticker=earnStock?.ticker;
 if(fiSameRender(host,[fiCurrent(),ticker]))return;host.replaceChildren();
 if(ticker==='TSLA'){const a=arLink('https://ir.tesla.com/','Issuer consensus and quarterly disclosures ↗');a.title='Historical issuer-compiled consensus archive; not an estimate for the next quarter. Check period and accounting basis independently.';host.append(a,fiNode('small',' · external archive, no values imported'));}
}
function earnRender(loading=false,partial=false) {
  const scoped=earnScopedData();
  const today=v909NYDay(),event = scoped.upcoming?.date>=today?scoped.upcoming:undefined;
  txt('earnQuarter',event?.quarter && event?.year ? 'Q'+event.quarter+' FY'+event.year : '');
  txt('earnRelease',event ? earnDate(event.date) : '—');
  txt('earnTiming',event ? [earnTiming[event.hour],'Estimated'].filter(Boolean).join(' · ') :
    loading ? 'Checking available dates…' : dpHasFinn() ? 'No date available' : 'Connect Finnhub for dates');
  const days = event && (Date.parse(event.date)-Date.parse(today))/86400000;
  txt('earnCountdown',Number.isFinite(days) && days >= 0 ? days === 0 ? 'Today' : days+' days' : '—');
  fiConsensusSource();
  for(const [key,id] of [['dilutedEps','Eps'],['revenue','Revenue']]){
   const e=event?.estimates?.[key],g=event?.comparisons?.[key];
   txt('fiEstimate'+id,fiNum(e)?earnValue(e,key):'N/A');
   txt('fiEstimate'+id+'Growth',fiNum(g)?pct(g)+' YoY':'N/A');
   $('fiEstimate'+id+'Growth').className=fiNum(g)?g>=0?'pro-pos':'pro-neg':'';
  }
  const prev=$('fiPreviousEarnings');
  if($('fiUpcomingDisclosure').open){
   const prior=(Array.isArray(scoped.history)?scoped.history:[]).filter(r=>fiDateKey(r?.period)&&fiNum(r.actual)).slice().sort((a,b)=>b.period.localeCompare(a.period))[0];
   const pr=fiData?.identityVerified===false?null:Array.isArray(fiData?.quarterly)?fiQuarterRows().slice().sort((a,b)=>b.end.localeCompare(a.end))[0]:null;
   const detail=[prior?'Latest provider-reported EPS · '+prior.period+' · '+earnValue(prior.actual,'dilutedEps')+(fiNum(prior.estimate)?' · prior consensus '+earnValue(prior.estimate,'dilutedEps'):'')+(fiNum(prior.estimate)&&prior.estimate>0?' · surprise '+pct((prior.actual-prior.estimate)/prior.estimate):''):'Previous comparable EPS · N/A',pr&&fiNum(pr.revenue)?'Latest SEC quarterly revenue · '+pr.end+' · '+fiExactFor('revenue',pr.revenue)+' · separate reporting basis':'Latest SEC quarterly revenue · N/A'];
   if(!fiSameRender(prev,[earnCurrent(),...detail]))prev.replaceChildren(...detail.map(v=>fiNode('p',v,'fi-muted')));
  }
  const table = $('earnPreview').tBodies[0], entries=Object.entries(earnFields);
  // Compare the actual display inputs, not the event object's identity;
  // in-place estimate/comparison updates still invalidate the rows.
  if(!fiSameRender(table,[earnCurrent(),...entries.flatMap(([key,label])=>[label,event?.estimates?.[key],event?.comparisons?.[key]])])){
    table.replaceChildren();
    for (const [key,label] of entries) {
      const row = table.insertRow();
      const header = arE('th',label);
      header.scope = 'row';
      row.append(header);
      row.insertCell().textContent = Number.isFinite(event?.estimates?.[key])?earnValue(event.estimates[key],key):'N/A';
      const sameBasis = event?.comparisons?.[key];
      row.insertCell().textContent = Number.isFinite(sameBasis) ? pct(sameBasis) : 'N/A';
    }
  }
  txt('earnLoadStatus',loading ? 'Loading earnings data…' : partial ? 'Some provider data is unavailable.' : '');
  // Source rows and all disclosure writes share this render's actual loading
  // state. Paint the historical consensus canvas after those DOM writes so
  // measuring its geometry cannot flush layout between two detail paints.
  fiRender(scoped,loading);
  earnDraw();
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
 // One extra directly disclosed annual comparative from the very same
 // selected-class 10-K; reject just this optional value if its scope fails.
 let historicalAnnual;
 if(Array.isArray(a.historicalComparatives)&&a.historicalComparatives.length===1){
  const h=a.historicalComparatives[0],matches=c.annual.filter(z=>z?.end===h?.end);
  const years=c.annual.filter(z=>fiDateKey(z?.end)).slice().sort((x,y)=>y.end.localeCompare(x.end));
  if(h&&fiNum(h.eps)&&span(h.start,h.end,350,380)&&Date.parse(a.prior.start)-Date.parse(h.end)===86400000&&years[2]?.end===h.end&&
     matches.length===1&&matches[0].start===h.start&&matches[0].dilutedEps===null&&matches[0].accession===acc&&matches[0].filed===l.filed)
   historicalAnnual={end:h.end,value:h.eps};
 }
 return {letter,end:f.end,value:f.value,priorEnd:p.end,priorValue:p.value,exhibit:f.url,annual:source,annualValue:x.current,priorAnnualValue:x.prior,...(historicalAnnual?{historicalAnnual}:{})};
}
function fiClassQuarterAnnualScope(core){
 const a=core?.selectedClassAnnualEps,s=core?.issuerSecurity,l=core?.statementFreshness?.latestAnnualFiling;
 if(core?.identityVerified!==true||core.partial!==false||core.profile?.accountingStandard==='IFRS'||!a||!s||!l||a.ticker!==core.ticker||s.selectedTicker!==core.ticker||
  a.currency!=='USD/share'||a.basis!=='Reported US-GAAP diluted EPS exact StatementClassOfStockAxis/CommonClass member, same original annual filing.'||
  typeof a.classLetter!=='string'||!/^[A-Z]$/.test(a.classLetter)||typeof a.selectedTitle!=='string'||!new RegExp('^class '+a.classLetter+' common stock(?:$|[ ,;])','i').test(a.selectedTitle)||s.registeredTitle!==a.selectedTitle||
  !Array.isArray(s.listedTitles)||s.listedTitles.filter(x=>x?.title===a.selectedTitle).length!==1||!s.listedTitles.some(x=>x?.symbol===core.ticker&&x.title===a.selectedTitle))return null;
 if(l.form!=='10-K'||a.annualAccession!==l.accession||a.filed!==l.filed||s.filed!==l.filed||s.reportDate!==l.end||a.current?.end!==l.end||s.sourceUrl!==a.source||
  !fiSourceInAccession(l.url,a.issuerCik,l.accession)||!fiSourceInAccession(a.source,a.issuerCik,l.accession)||!a.source.endsWith('_htm.xml')||!fiDateKey(l.end)||!fiDateKey(l.filed)||l.end>=l.filed||l.filed>v909NYDay())return null;
 if(!Array.isArray(core.annual)||![a.current,a.prior].every(x=>x&&fiDateKey(x.start)&&fiDateKey(x.end)&&fiNum(x.eps)&&Math.abs(x.eps)<=10000&&(Date.parse(x.end)-Date.parse(x.start))/86400000+1>=350&&(Date.parse(x.end)-Date.parse(x.start))/86400000+1<=380&&
  core.annual.filter(r=>r?.start===x.start&&r.end===x.end&&r.dilutedEps===null&&r.accession===a.annualAccession&&r.filed===a.filed).length===1))return null;
 if((Date.parse(a.current.end)-Date.parse(a.prior.end))/86400000<350||(Date.parse(a.current.end)-Date.parse(a.prior.end))/86400000>380)return null;
 return {letter:a.classLetter,annual:a.source};
}
function fiClassQuarterChoices(core,cls){
 const a=core?.selectedClassAnnualEps,cik=a?.issuerCik,rows=core?.quarterly;
 if(!cls||!fiClassQuarterAnnualScope(core)||!a||a.classLetter!==cls.letter||!Number.isSafeInteger(cik)||cik<=0||!Array.isArray(rows)||!Array.isArray(core.filings))return [];
 const choices=[];
 for(const f of core.filings){
  if(f?.form!=='10-Q'||!fiDateKey(f.reportDate)||!fiDateKey(f.date)||f.reportDate>=a.current.end||f.reportDate>f.date||f.date>v909NYDay()||!fiSecLink(f.url))continue;
  const m=f.url.match(/^https:\/\/www\.sec\.gov\/Archives\/edgar\/data\/(\d+)\/(\d{10})(\d{2})(\d{6})\/([A-Za-z0-9_.-]+\.htm)$/i);
  if(!m||Number(m[1])!==cik)continue;
  const accession=m.slice(2,5).join('-'),cur=rows.filter(r=>r?.end===f.reportDate&&r.dilutedEps===null&&fiDateKey(r.start));
  if(cur.length!==1)continue;
  const q=cur[0],length=(Date.parse(q.end)-Date.parse(q.start))/86400000+1;
  if(length<70||length>110)continue;
  const old=rows.filter(r=>fiDateKey(r?.end)&&fiDateKey(r?.start)&&r.dilutedEps===null&&(Date.parse(q.end)-Date.parse(r.end))/86400000>=350&&(Date.parse(q.end)-Date.parse(r.end))/86400000<=380&&Math.abs((Date.parse(q.end)-Date.parse(q.start))-(Date.parse(r.end)-Date.parse(r.start)))/86400000<=7);
  if(old.length!==1)continue;
  choices.push({accession,reportDate:f.reportDate,filed:f.date,cik,primary:f.url,instance:f.url.slice(0,-4)+'_htm.xml',index:f.url.slice(0,f.url.lastIndexOf('/')+1)+'index.json',start:q.start,priorStart:old[0].start,priorEnd:old[0].end});
 }
 return choices.filter((x,_,all)=>all.filter(y=>y.accession===x.accession&&y.reportDate===x.reportDate).length===1).slice(0,3);
}
function fiClassQuarterVerified(j,core,choice){
 const e=j?.selectedClassQuarterEvidence,q=e?.quarter,a=core?.selectedClassAnnualEps;
 if(j?.ticker!==core.ticker||e?.status!=='verified-review-only'||e.scope!=='selected registered common share class historical diluted EPS only'||e.partial!==false||q?.status!=='verified-review-only'||q.ticker!==core.ticker||q.issuerCik!==choice.cik||q.classLetter!==a?.classLetter||q.selectedTitle!==a?.selectedTitle||
  q.currency!=='USD/share'||q.method!=='same_original_10Q_reported_diluted_EPS_exact_standard_common_class_member'||q.reviewOnlyNoValuation!==true||q.basis!=='Historical selected class diluted EPS directly reported in one original SEC 10-Q; as-filed comparative, not a generic per-share conversion.'||
  q.accession!==choice.accession||q.filed!==choice.filed||q.source!==choice.instance||q.indexSource!==choice.index||!fiSourceInAccession(q.source,q.issuerCik,q.accession)||!fiSourceInAccession(q.indexSource,q.issuerCik,q.accession)||!/^[a-f0-9]{64}$/.test(q.sourceSha256||'')||!/^[a-f0-9]{64}$/.test(q.indexSha256||'')||!Array.isArray(e.paths)||e.paths.length!==2)return null;
 try{if(e.paths[0]!==new URL(choice.index).pathname||e.paths[1]!==new URL(choice.instance).pathname)return null;}catch{return null;}
 const c=q.current,p=q.priorComparable;
 if(c?.start!==choice.start||c.end!==choice.reportDate||p?.start!==choice.priorStart||p.end!==choice.priorEnd||![c.value,p.value].every(v=>fiNum(v)&&Math.abs(v)<=10000)||![c.decimals,p.decimals].every(x=>typeof x==='string'&&/^(?:INF|-?\d{1,2})$/.test(x)))return null;
 if(!Array.isArray(core.quarterly)||[c,p].some(x=>core.quarterly.filter(r=>r?.start===x.start&&r.end===x.end&&r.dilutedEps===null).length!==1))return null;
 return q;
}
function fiClassQuarterControls(host,cls){
 const core=fiData,choices=fiClassQuarterChoices(core,cls);
 if(!choices.length)return;
 if(fiClassQuarterFlight){fiClassQuarterFlight.controller.abort();fiClassQuarterFlight=null;}
 const line=fiNode('div',null,'fi-load'),select=fiNode('select'),button=fiNode('button','Check historical EPS'),status=fiNode('p','Not loaded · no automatic requests.','fi-muted'),report=fiNode('div');
 select.id='fiClassQuarterSelect';select.setAttribute('aria-label','Original 10-Q for selected share class EPS');
 button.id='fiClassQuarterLoad';button.type='button';button.setAttribute('aria-controls','fiClassQuarterReport');
 report.id='fiClassQuarterReport';status.setAttribute('aria-live','polite');
 for(const c of choices){const option=fiNode('option',c.reportDate+' · filed '+c.filed);option.value=c.accession;select.append(option);}
 line.append(select,button);host.append(line,status,report);
 select.onchange=()=>{status.textContent='Not loaded · no automatic requests.';report.replaceChildren();};
 button.onclick=async()=>{
  const choice=choices.find(x=>x.accession===select.value);
  if(!choice||fiClassQuarterFlight||!fiLiveOK()||fiData!==core||fiDataKey!==fiCurrent())return;
  const controller=new AbortController(),key=fiCurrent(),flight={controller,key};fiClassQuarterFlight=flight;
  const active=()=>fiClassQuarterFlight===flight&&!controller.signal.aborted&&fiLiveOK()&&key===fiCurrent()&&fiData===core&&select.value===choice.accession&&button.isConnected;
  button.disabled=true;select.disabled=true;report.replaceChildren();status.textContent='Checking selected original SEC 10-Q…';
  const unavailable='N/A · Verified quarterly share-class EPS unavailable. No automatic retry.';
  try{
    const j=await fiBoundedSection(controller.signal,35000,async signal=>{
      const r=await dpApi('sec-fundamental-filings',{method:'POST',body:JSON.stringify({target:core.ticker,classQuarter:{accession:choice.accession,reportDate:choice.reportDate}}),signal});
      if(!r.ok||signal.aborted||!active())throw Error('Selected EPS evidence unavailable');return r.json();
    });
    if(!active())return;
    const q=fiClassQuarterVerified(j,core,choice);
    if(!q){status.textContent=unavailable;return;}
    status.textContent='Verified original 10-Q · Class '+q.classLetter+' common stock';
    const note=fiNode('p',q.current.end+': '+fiExactFor('dilutedEps',q.current.value)+' per share · '+q.priorComparable.end+': '+fiExactFor('dilutedEps',q.priorComparable.value)+' per share. Selected class only, same as-filed comparative; no valuation or TTM use. ');
    note.append(arLink(q.source,'Official SEC 10-Q source ↗'));report.append(note);
  }catch{if(active())status.textContent=unavailable;}
  finally{if(fiClassQuarterFlight===flight){fiClassQuarterFlight=null;if(button.isConnected){button.disabled=false;select.disabled=false;}}}
 };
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
  if(!$('fiHistoryDisclosure').open)return;
  const sources = $('earnSourceRows');
  const fullCore=fiDataKey===fiCurrent()&&Array.isArray(fiData?.quarterly);
  if(fiSameRender(sources,[earnCurrent(),fiData?.identityVerified,fullCore,fiData?.quarterly,fiData?.annual,fiData?.reportedQuarterlyEps,fiData?.reportedQuarterlyFinancials,fiData?.selectedClassAnnualEps,fiData?.reportedQuarterlyIssuerFcf,fiData?.issuerSecurity,fiData?.statementFreshness?.latestAnnualFiling,scoped.sec?.metrics,scoped.sec?.earningsReports,scoped.sec?.filings,loading]))return;
  sources.replaceChildren();
  if(fiData?.identityVerified===false){sources.append(fiNode('p','SEC issuer identity mismatch: older issuer values withheld.','fi-muted'));return;}
  const cls=fiSelectedClassEps();
  if(cls){
   const fmt=v=>fiExactFor('dilutedEps',v);
   const note=arE('p','Class '+cls.letter+' common stock · reported diluted EPS. Quarters ended '+cls.end+' and '+cls.priorEnd+': '+fmt(cls.value)+' and '+fmt(cls.priorValue)+' per share. Full years ended on those dates: '+fmt(cls.annualValue)+' and '+fmt(cls.priorAnnualValue)+' per share. '+(cls.historicalAnnual?'Additional annual comparative ended '+cls.historicalAnnual.end+': '+fmt(cls.historicalAnnual.value)+' per share. ':'')+'Selected share class only; not used in valuation or TTM. ');
   note.append(arLink(cls.exhibit,'SEC earnings exhibit ↗'),document.createTextNode(' · '),arLink(cls.annual,'SEC annual corroboration ↗'));sources.append(note);
  }
  const classScope=fiDataKey===fiCurrent()?fiClassQuarterAnnualScope(fiData):null;
  if(classScope){
   if(!cls){const note=fiNode('p','Class '+classScope.letter+' common stock · verified annual share-class identity. Review directly reported historical quarterly EPS without requiring a Q4 source check. ');note.append(arLink(classScope.annual,'SEC annual class proof ↗'));sources.append(note);}
   fiClassQuarterControls(sources,classScope);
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
  for (const filing of (scoped.sec?.earningsReports?.length ? scoped.sec.earningsReports : scoped.sec?.filings || (fullCore?fiData.filings:null) || []).slice(0,4)) {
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
  txt('fiEpsBasis',comparison?'Finnhub actual and consensus · provider accounting basis':'SEC reported diluted EPS is available through the Diluted EPS card above; no consensus substituted.');
  dpSetUI(chart,'hidden',!comparison);
  dpSetUI($('earnLegend'),'hidden',!comparison);
  dpSetUI($('earnLegend').children[1],'hidden',!comparison);
  txt('earnChartStatus',comparison?'':'N/A · Comparable historical consensus unavailable.');
  for (const button of $('earnMetrics').children) fiPressed(button,button.dataset.metric===earnMetric);
  if (!comparison) {chart._fiRenderParts=null;return;}
  const label=earnFields[earnMetric]+': '+points.map(p=>earnDate(p.date)+' reported '+earnValue(p.actual,earnMetric)+(Number.isFinite(p.estimate)?', estimate '+earnValue(p.estimate,earnMetric):'')).join('; ');
  if(chart.getAttribute('aria-label')!==label)chart.setAttribute('aria-label',label);
  if(!$('fiHistoryDisclosure').open)return;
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
  dpSetUI(earnPanel.style,'left',Math.max(6,Math.min(left,innerWidth-box.width-6))+'px');
  dpSetUI(earnPanel.style,'top',Math.max(6,Math.min(top,innerHeight-box.height-6))+'px');
}
function earnDockAnchor() {
  const search = document.querySelector('#proApp .v909-research-content > .v902-search');
  return search && search.getClientRects().length ? search.getBoundingClientRect() : null;
}
function earnDefaultPosition(knownAnchor) {
  // Use the same breakpoint as popup CSS and the drag/layout controls.
  if (!earnDesktop.matches) {
    earnPanel.style.removeProperty('--earn-dock-height');
    earnPanel.style.left='';earnPanel.style.top='';
    return;
  }
  const anchor=knownAnchor===undefined?earnDockAnchor():knownAnchor;
  if (!anchor) {earnPanel.style.removeProperty('--earn-dock-height');return;}
  const top=Math.max(6,Math.min(anchor.bottom+6,innerHeight-260));
  const dockHeight=Math.max(0,innerHeight-top-8)+'px';
  // Avoid clearing and then restoring an identical style on every reopen.
  if(earnPanel.style.getPropertyValue('--earn-dock-height')!==dockHeight)earnPanel.style.setProperty('--earn-dock-height',dockHeight);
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
  earnStopAutoRefresh();
  $('earnOpen').hidden=true;
  $('earnOpen').setAttribute('aria-expanded','false');
});
document.addEventListener('dpDashboardVisibility',()=>{
  if (authorized){earnAutoRefresh();earnScheduleAutoRefresh();return;}
  earnFlight?.abort();
  fiClear(true);
  earnStock=undefined;
  earnData=undefined;earnDataKey='';
  earnDismissed=false;
  earnManualPosition=false;
  earnPanel.style.left=""; earnPanel.style.top=""; earnPanel.style.removeProperty("--earn-dock-height");
  earnCache.clear();earnLastAttempt=null;fiLastAttempt=null;earnStopAutoRefresh();
  if(dpUpcomingCache){for(const e of dpUpcomingCache.values())e.controller.abort();dpUpcomingCache.clear();}
  dpRenderHeaderEarnings('');
  earnPanel.hidden=true;
  $('earnOpen').hidden=true;
  $('earnOpen').setAttribute('aria-expanded','false');
});

window.DPProTest={parseCSV,indicators:DPV9.indicators};})();

