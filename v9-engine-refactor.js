/* DP Capital V9 deterministic analytics. Browser services live in client-services.js. */
(function(root){'use strict';
const mean=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:NaN;
const sma=(a,n)=>a.length>=n?mean(a.slice(-n)):NaN;
const emaSeries=(a,n)=>{if(a.length<n)return[];let v=mean(a.slice(0,n)),out=[v];for(const x of a.slice(n)){v+=(x-v)*2/(n+1);out.push(v)}return out};
const wilder=(a,n)=>{if(a.length<n)return NaN;let v=mean(a.slice(0,n));for(const x of a.slice(n))v=(v*(n-1)+x)/n;return v};
const sd=a=>{const m=mean(a);return Math.sqrt(mean(a.map(x=>(x-m)**2)));};
function quality(a,now=Date.now()){
 if(!Array.isArray(a)||!a.length)return {ok:false,reason:'No completed bars'};
 let prior=0,maxGap=0;
 for(const b of a){const t=Date.parse(b.date);if(!/^\d{4}-\d{2}-\d{2}$/.test(b.date)||!Number.isFinite(t)||new Date(t).toISOString().slice(0,10)!==b.date||t<=prior||t>=now||![b.open,b.high,b.low,b.close,b.volume].every(Number.isFinite)||Math.min(b.open,b.high,b.low,b.close)<=0||b.high<Math.max(b.open,b.close,b.low)||b.low>Math.min(b.open,b.close,b.high)||b.volume<0)return{ok:false,reason:'Invalid, duplicate, unordered or future bar'};if(prior)maxGap=Math.max(maxGap,(t-prior)/864e5);prior=t;}
 const age=(now-prior)/864e5;
 return{ok:a.length>=60&&age<=7&&maxGap<=7,reason:a.length<60?'Fewer than 60 completed bars':age>7?'History stale (over 7 calendar days)':maxGap>7?'History gap exceeds 7 calendar days':'Basic history checks passed',ageDays:age,maxGapDays:maxGap};
}
function indicators(a,now=Date.now()){
 const q=quality(a,now),empty={quality:q,price:NaN,atr:NaN,rsi:NaN,vol:NaN,sma20:NaN,sma50:NaN,ema20:NaN,macd:NaN,support:[],resistance:[]};
 if(!a.length||q.ageDays==null)return empty;
 const c=a.map(b=>b.close),price=c.at(-1),tr=a.slice(1).map((b,i)=>Math.max(b.high-b.low,Math.abs(b.high-a[i].close),Math.abs(b.low-a[i].close))),atr=wilder(tr,14),changes=c.slice(1).map((v,i)=>v-c[i]),up=wilder(changes.map(x=>Math.max(0,x)),14),dn=wilder(changes.map(x=>Math.max(0,-x)),14),rsi=changes.length<14?NaN:dn===0?(up===0?50:100):100-100/(1+up/dn),ret=changes.map((_,i)=>Math.log(c[i+1]/c[i])).slice(-30),m=mean(ret),vol=ret.length===30?Math.sqrt(ret.reduce((s,r)=>s+(r-m)**2,0)/29)*Math.sqrt(252):NaN;
 const e12=emaSeries(c,12),e26=emaSeries(c,26),ml=e26.map((x,i)=>e12[i+14]-x),macd=ml.at(-1)??NaN,signal=emaSeries(ml,9).at(-1)??NaN,mid=sma(c,20),dev=c.length>=20?sd(c.slice(-20)):NaN;
 const levels=[];if(q.ok&&Number.isFinite(atr)&&atr>0){const pivots=[];for(let i=2;i<a.length-2;i++){const b=a[i],near=a.slice(i-2,i+3);if(near.every(x=>b.high>=x.high)&&near.some(x=>b.high>x.high))pivots.push({p:b.high,i});if(near.every(x=>b.low<=x.low)&&near.some(x=>b.low<x.low))pivots.push({p:b.low,i});}const tol=Math.max(atr*.5,price*.002),groups=[];for(const p of pivots.sort((a,b)=>a.p-b.p)){let g=groups.at(-1);if(g&&p.p-g[0].p<=tol)g.push(p);else groups.push([p]);}for(const g of groups){const distinct=new Set(g.map(x=>x.i));if(distinct.size<2)continue;const ps=g.map(x=>x.p),value=mean(ps);levels.push({value,count:distinct.size,low:Math.min(...ps),high:Math.max(...ps),score:Math.min(100,distinct.size*12+30*Math.max(...g.map(x=>x.i))/(a.length-1))});}}
 const support=levels.filter(g=>g.high<price).sort((a,b)=>b.value-a.value).slice(0,3),resistance=levels.filter(g=>g.low>price).sort((a,b)=>a.value-b.value).slice(0,3);
 const weekKey=date=>{const d=new Date(date+'T00:00:00Z');d.setUTCDate(d.getUTCDate()-((d.getUTCDay()+6)%7));return d.toISOString().slice(0,10)};
 const weekly=new Map(),currentWeek=weekKey(new Date(now).toISOString().slice(0,10));for(const b of a){const wk=weekKey(b.date);if(wk<currentWeek)weekly.set(wk,b.close);}const wc=[...weekly.values()],weeklyTrend=q.ok&&wc.length>=20?(sma(wc,10)>sma(wc,20)?'up':sma(wc,10)<sma(wc,20)?'down':'flat'):'unknown';
 const recent=a.slice(-60),lo=Math.min(...recent.map(x=>x.low)),hi=Math.max(...recent.map(x=>x.high));
 return{price,atr,rsi,vol,sma20:mid,sma50:sma(c,50),sma200:sma(c,200),ema20:emaSeries(c,20).at(-1)??NaN,macd,signal,macdHist:macd-signal,bbLower:mid-2*dev,bbUpper:mid+2*dev,fib:q.ok?[.236,.382,.5,.618,.786].map(r=>hi-(hi-lo)*r):[],support,resistance,levels,quality:q,weeklyTrend,weeklyBars:wc.length,trend:q.ok&&Number.isFinite(sma(c,50))?(mid>sma(c,50)?'up':mid<sma(c,50)?'down':'flat'):'unknown'};
}
function ranges(ind,quote,dte,now=Date.now()){
 const age=quote?(now-Date.parse(quote.asOf))/60000:NaN;
 if(!ind?.quality?.ok||!Number.isFinite(age)||age< -1||age>20||!Number.isFinite(quote.price)||quote.price<=0||!Number.isFinite(ind.atr)||ind.atr<=0||!Number.isFinite(dte)||dte<1||dte>90)return{reason:'Unsure: matching, recent quote and sufficient validated history (1–90 DTE) required.'};
 const p=quote.price,move=ind.atr*Math.sqrt(Math.max(1,dte*5/7));if(Math.abs(p-ind.price)>3*ind.atr)return{reason:'Unsure: quote deviates materially from completed history.'};
 const s=ind.support.find(z=>z.high<p),r=ind.resistance.find(z=>z.low>p);const put=s?{low:Math.max(.01,s.low-move*.5),high:Math.min(s.low,p-move*.25)}:null,call=r?{low:Math.max(r.high,p+move*.25),high:r.high+move*.5}:null;
 return{put:put&&put.high>=put.low?put:null,call:call&&call.high>=call.low?call:null,dte,reason:'Illustrative technical ranges, not option-chain strikes, probabilities, or recommendations. Verify broker strikes, premium and assignment risk.'};
}
root.DPV9={quality,indicators,ranges};if(typeof module!=='undefined')module.exports=root.DPV9;
})(globalThis);

/* Verified option-chain calculations. */
(function(E){
 E.contractRanges=(chain,ind,quote,now=Date.now())=>{const none={put:null,call:null,reason:'Unsure: verified, fresh option chain and underlying history required.'};if(!chain?.complete||chain.sessions==null||!ind?.quality?.ok||!quote||!Number.isFinite(quote.price)||!Number.isFinite(Date.parse(quote.asOf))||now-Date.parse(quote.asOf)>1200000||Date.parse(quote.asOf)>now+60000||!Number.isFinite(ind.atr)||ind.atr<=0||Math.abs(quote.price-ind.price)>3*ind.atr)return none;
 const support=ind.support.find(z=>z.high<quote.price),resistance=ind.resistance.find(z=>z.low>quote.price),buffer=ind.atr*Math.sqrt(Math.max(1,chain.sessions))*.25;
 const eligible=chain.contracts.filter(c=>Number.isFinite(c.strike)&&Number.isFinite(c.delta)&&Math.abs(c.delta)>=chain.minDelta&&Math.abs(c.delta)<=chain.maxDelta&&Number.isFinite(Date.parse(c.quoteAsOf))&&now-Date.parse(c.quoteAsOf)<=1200000&&Date.parse(c.quoteAsOf)<=now+60000);
 const range=(side,zone)=>{if(!zone)return null;const matches=eligible.filter(c=>c.side===side&&(side==='put'?c.delta<0&&c.strike<=Math.min(zone.low,quote.price-buffer):c.delta>0&&c.strike>=Math.max(zone.high,quote.price+buffer)));return matches.length?{low:Math.min(...matches.map(c=>c.strike)),high:Math.max(...matches.map(c=>c.strike)),contracts:matches}:null};return{put:range('put',support),call:range('call',resistance),reason:'Delta-filtered listed strikes beyond technical zones and volatility buffer. No guarantee of profitability.'};};
})(globalThis.DPV9);

/* V9.0.3: conservative, per-analysis data quality. A rating is not a trade signal.
   Session boundaries use the versioned exchange calendar. */
(function(E){
 const rank={Good:0,Limited:1,Poor:2,Unavailable:3};
 const group=()=>({status:'Good',reasons:[]});
 function note(g,status,reason){if(rank[status]>rank[g.status])g.status=status;g.reasons.push(reason)}
 function stampAge(stamp,now){const t=Date.parse(stamp);return Number.isFinite(t)?(now-t)/60000:NaN}
 const cal=globalThis.dpExchange||(typeof require==='function'&&require('./assets/js/exchange-calendar.js'));
 const session=now=>cal?.state(now)?.market==='regular';
 E.assessQuality=function({ticker='',bars=[],ind,quote,chain,historySource='',warnings=[],optionError=''}={},now=Date.now()){
  const technical=group(),options=group();
  if(!ticker){note(technical,'Unavailable','Select a stock.');note(options,'Unavailable','Select a stock.');return{status:'Unavailable',technical,options}}
  const history=E.quality(bars,now);
  if(!bars.length)note(technical,'Unavailable','No matching completed daily history.');
  else if(history.ageDays==null||history.ageDays>7||history.maxGapDays>7)note(technical,'Poor',history.reason);
  else {
   if(!history.ok)note(technical,'Limited',history.reason+'; robust levels withheld.');
   else note(technical,'Good',`${bars.length} completed bars passed basic integrity and coverage checks.`);
   if(cal?.expectedCompleted(now,1)?.[0]!==bars.at(-1).date)note(technical,'Limited','The latest completed session is unverified.');
   if(!ind||['rsi','atr','vol','macd','signal','sma50'].some(k=>!Number.isFinite(ind[k])))note(technical,'Limited','Some technical indicators are not ready.');
   if(ind?.quality?.ok&&(!ind.support?.length||!ind.resistance?.length))note(technical,'Limited','One or both technical zones are not established.');
   if(!/Alpaca/i.test(historySource)||/user CSV|demo|fictional/i.test(historySource))note(technical,'Limited','History source is unverified or imported.');
   else if(/\bIEX\b/i.test(historySource))note(technical,'Limited','IEX is a single-exchange feed, not consolidated market coverage.');
   else if(!/\bSIP\b/i.test(historySource))note(technical,'Limited','History feed coverage is not verified.');
  }
  const age=stampAge(quote?.asOf,now),quoteValid=Number.isFinite(quote?.price)&&quote.price>0&&Number.isFinite(age)&&age>=-1;
  if(!quoteValid)note(technical,quote?'Poor':'Limited',quote?'Invalid or future quote timestamp/price.':'No matching timestamped quote; historical analysis only.');
  else if(age>20){note(technical,age>5760||session(now)?'Poor':'Limited',`Last reported quote is ${Math.floor(age)} minutes old; not a fresh quote.`)}
  else note(technical,'Good','Matching quote timestamp is within 20 minutes.');
  if(quoteValid&&Number.isFinite(ind?.atr)&&ind.atr>0&&Number.isFinite(ind.price)&&Math.abs(quote.price-ind.price)>3*ind.atr)note(technical,'Poor','Quote deviates by more than three ATR from completed history; review adjustment and market moves.');
  for(const w of warnings)if(typeof w==='string'&&w)note(technical,'Limited',w.slice(0,300));
  if(!chain){note(options,'Unavailable',optionError||'No matching option chain loaded.');}
  else if(chain.ticker!==ticker||!chain.complete||!Array.isArray(chain.contracts)){note(options,'Poor','Option chain is mismatched, incomplete or invalid.');}
  else{
   if(!Number.isInteger(chain.sessions)||chain.sessions<0)note(options,'Poor','Exchange calendar session count is unavailable.');
   const cAge=stampAge(chain.fetchedAt,now);if(!Number.isFinite(cAge)||cAge< -1||cAge>20)note(options,'Poor','Option chain retrieval timestamp is invalid or stale.');
   if(!quoteValid||age>20)note(options,'Poor','A fresh matching underlying quote is required for strike ranges.');
   if(!history.ok||technical.status==='Poor'||technical.status==='Unavailable'||/user CSV|demo|fictional/i.test(historySource))note(options,'Poor','Validated matching provider history is required for strike ranges.');
   if(chain.feed==='indicative')note(options,'Limited','Indicative options feed has modified quotes and delayed trades; Greeks are model-derived.');
   else if(chain.feed!=='opra')note(options,'Limited','Option feed coverage is not verified.');
   else note(options,'Good','OPRA feed; Greeks are model-derived, without an independent Greek timestamp.');
   if(!Number.isFinite(chain.minDelta)||!Number.isFinite(chain.maxDelta)||!(chain.minDelta>0&&chain.minDelta<=chain.maxDelta&&chain.maxDelta<1))note(options,'Poor','Invalid target delta bounds.');
   if(!chain.contracts.length)note(options,'Limited','No matching fresh contracts returned; do not infer strikes.');
   for(const c of chain.contracts){const a=stampAge(c.quoteAsOf,now);if(!Number.isFinite(c.strike)||c.strike<=0||!Number.isFinite(c.delta)||Math.abs(c.delta)<chain.minDelta||Math.abs(c.delta)>chain.maxDelta||!['put','call'].includes(c.side)||(c.side==='put'?c.delta>=0:c.delta<=0)||!Number.isFinite(a)||a< -1||a>20||!Number.isFinite(c.bid)||!Number.isFinite(c.ask)||c.bid<0||c.ask<=0||c.bid>c.ask){note(options,'Poor','At least one matching contract has invalid or stale strike, delta or quote evidence.');break;}}
   if(chain.contracts.some(c=>!Number.isFinite(c.iv)||c.iv<=0))note(options,'Limited','Implied volatility unavailable for some contracts.');
   for(const w of chain.warnings||[])if(typeof w==='string'&&w)note(options,'Limited',w.slice(0,300));
  }
  const status=technical.status==='Unavailable'&&options.status==='Unavailable'?'Unavailable':technical.status==='Poor'||options.status==='Poor'?'Poor':technical.status==='Good'&&options.status==='Good'?'Good':'Limited';
  return{status,technical,options};
 };
})(globalThis.DPV9);

/* V9.0.5: one structured snapshot for the visible options panel. */
(function(E){'use strict';
 const finite=x=>Number.isFinite(x)?x:null;
 const good=q=>q==='Good'||q==='Limited';
 E.analysisSnapshot=function({ticker='',company='',quote=null,chain=null,ind={},quality,inputs={},historySource='',bars=[],fetchedAt=null}={},now=Date.now()){
  const matched=!!ticker;
  quality=matched&&quality?quality:E.assessQuality({},now);
  const params={dte:finite(inputs.dte),minDelta:finite(inputs.minDelta),maxDelta:finite(inputs.maxDelta),optionFeed:inputs.optionFeed||null};
  const age=now-Date.parse(quote?.asOf),valid=matched&&Number.isFinite(quote?.price)&&quote.price>0&&Number.isFinite(age)&&age>=-60000;
  const q=valid?{price:quote.price,asOf:quote.asOf,source:quote.source||null,fresh:age<=1200000,changePct:Number.isFinite(quote.previousClose)&&quote.previousClose>0?quote.price/quote.previousClose-1:null,previousClose:Number.isFinite(quote.previousClose)&&quote.previousClose>0?quote.previousClose:null}:null;
  const histOK=matched&&good(quality.technical.status),num=k=>histOK?finite(ind[k]):null;
  const support=histOK?(q?ind.support?.find(z=>z.high<q.price):ind.support?.[0]):null,resistance=histOK?(q?ind.resistance?.find(z=>z.low>q.price):ind.resistance?.[0]):null;
  const metrics={trend:histOK?ind.trend||null:null,weeklyTrend:histOK?ind.weeklyTrend||null:null,support:finite(support?.value),resistance:finite(resistance?.value),rsi:num('rsi'),atr:num('atr'),macd:num('macd'),signal:num('signal'),vol:num('vol'),sma20:num('sma20'),sma50:num('sma50'),sma200:num('sma200'),ema20:num('ema20'),bbLower:num('bbLower'),bbUpper:num('bbUpper'),historicalClose:num('price'),fib:histOK?ind.fib||null:null};
  const validInputs=Number.isInteger(params.dte)&&params.dte>=1&&params.dte<=90&&params.minDelta>0&&params.minDelta<=params.maxDelta&&params.maxDelta<1;
  const matchingChain=matched&&validInputs&&chain?.ticker===ticker&&chain.dte===params.dte&&chain.minDelta===params.minDelta&&chain.maxDelta===params.maxDelta&&chain.feed===params.optionFeed&&Array.isArray(chain.contracts)?chain:null;
  const canEvaluate=!!(matchingChain&&good(quality.options.status)&&q?.fresh&&histOK&&ind.quality?.ok&&matchingChain.complete&&Number.isInteger(matchingChain.sessions)&&matchingChain.sessions>=0);
  const raw=canEvaluate?E.contractRanges(matchingChain,ind,quote,now):{put:null,call:null,reason:!matchingChain?'Unsure: no option chain matches the selected ticker, DTE, delta and feed.':'Unsure: '+quality.options.reasons.join(' ')};
  const compactContract=c=>({symbol:c.symbol,side:c.side,strike:c.strike,delta:c.delta,iv:finite(c.iv),quoteAsOf:c.quoteAsOf,bid:finite(c.bid),ask:finite(c.ask)});
  const compactRange=r=>r?{low:r.low,high:r.high,distance:q?.fresh?[(r.low-q.price)/q.price,(r.high-q.price)/q.price]:null,contracts:r.contracts.map(c=>c.symbol)}:null;
  const evidence=matchingChain?{ticker,expiration:matchingChain.expiration,dte:matchingChain.dte,sessions:matchingChain.sessions,feed:matchingChain.feed,fetchedAt:matchingChain.fetchedAt,complete:matchingChain.complete,warnings:matchingChain.warnings||[],contracts:matchingChain.contracts.filter(c=>Number.isFinite(c.strike)&&c.strike>0&&Number.isFinite(c.delta)&&Number.isFinite(Date.parse(c.quoteAsOf))&&now-Date.parse(c.quoteAsOf)<=1200000&&Date.parse(c.quoteAsOf)<=now+60000).map(compactContract)}:null;
  const iv=canEvaluate?evidence.contracts.map(c=>c.iv).filter(v=>Number.isFinite(v)&&v>0):[];
  return {matched,ticker:matched?ticker:null,company:matched?company||null:null,inputs:params,quote:q,chain:evidence,put:compactRange(raw.put),call:compactRange(raw.call),canEvaluate,reason:canEvaluate&&!raw.put&&!raw.call&&!raw.reason.startsWith('Unsure')?'No listed contracts satisfy both the selected delta and technical criteria.':raw.reason,ivRange:iv.length?{low:Math.min(...iv),high:Math.max(...iv)}:null,technical:{status:quality.technical.status,metrics,historySource:matched?historySource:null,bars:matched?bars.length:0,first:matched?bars[0]?.date||null:null,last:matched?bars.at(-1)?.date||null:null,supportZones:histOK?ind.support||[]:[],resistanceZones:histOK?ind.resistance||[]:[]},quality,fetchedAt:matched?fetchedAt:null};
 };
})(globalThis.DPV9);

/* V1.0.1: stock-driven estimates. Historical volatility is NOT implied volatility.
   European Black-Scholes delta, r=q=0, calendar-year approximation; no option prices. */
(function(E){'use strict';
 const finite=Number.isFinite;
 const cdf=x=>{const a=Math.abs(x),t=1/(1+.2316419*a),v=1-Math.exp(-a*a/2)/Math.sqrt(2*Math.PI)*t*(.319381530+t*(-.356563782+t*(1.781477937+t*(-1.821255978+t*1.330274429))));return x>=0?v:1-v};
 const inverse=p=>{let lo=-9,hi=9;for(let i=0;i<45;i++){const m=(lo+hi)/2;if(cdf(m)<p)lo=m;else hi=m;}return (lo+hi)/2};
 E.inverseNormal=inverse;
 E.modelDelta=(s,k,vol,dte,side)=>{if(![s,k,vol,dte].every(finite)||Math.min(s,k,vol,dte)<=0||!['put','call'].includes(side))return NaN;const t=dte/365,d1=(Math.log(s/k)+.5*vol*vol*t)/(vol*Math.sqrt(t));return cdf(d1)-(side==='put'?1:0)};
 E.stockRanges=function(ind,quote,inputs,now=Date.now(),technicalStatus='Limited'){
  const no=reason=>({put:null,call:null,quantitative:null,reason:'Unsure: '+reason});
  const p=quote?.price,age=now-Date.parse(quote?.asOf),{dte,minDelta,maxDelta}=inputs||{};
  if(!Number.isInteger(dte)||dte<1||dte>90||!finite(minDelta)||!finite(maxDelta)||!(minDelta>0&&minDelta<=maxDelta&&maxDelta<1))return no('Enter valid 1–90 calendar DTE and absolute delta bounds.');
  if(!ind?.quality?.ok||!['Good','Limited'].includes(technicalStatus)||!finite(ind.atr)||ind.atr<=0||!finite(ind.vol)||ind.vol<=0||!finite(ind.price)||ind.price<=0)return no('Insufficient validated stock history, ATR or historical volatility.');
  if(!finite(p)||p<=0||!finite(age)||age<0||age>120000)return no('A matching stock trade no older than two minutes is required.');
  if(Math.abs(p-ind.price)>3*ind.atr)return no('Stock price deviates by more than three ATR from completed history.');
  const vol=ind.vol,t=dte/365,sigma=vol*Math.sqrt(t),move=p*sigma;
  const lower=p*Math.exp(-.5*sigma*sigma-sigma),upper=p*Math.exp(-.5*sigma*sigma+sigma),buffer=ind.atr*Math.sqrt(Math.max(1,dte*5/7))*.25;
  if(![sigma,move,lower,upper,buffer].every(finite)||lower<=0||upper<=0)return no('Model produced invalid price boundaries.');
  const validZone=z=>finite(z.low)&&finite(z.high)&&z.low>0&&z.high>=z.low;
  const support=(ind.support||[]).filter(z=>validZone(z)&&z.high<p).sort((a,b)=>b.high-a.high)[0],resistance=(ind.resistance||[]).filter(z=>validZone(z)&&z.low>p).sort((a,b)=>a.low-b.low)[0];
  const strike=d=>p*Math.exp(.5*sigma*sigma-inverse(d)*sigma);
  const range=(side,zone)=>{if(!zone)return null;let low,high;if(side==='put'){low=strike(1-minDelta);high=Math.min(strike(1-maxDelta),zone.low,p-buffer);}else{low=Math.max(strike(maxDelta),zone.high,p+buffer);high=strike(minDelta);} // Round inward, never widening a model range.
   low=Math.ceil(low*100-1e-8)/100;high=Math.floor(high*100+1e-8)/100;if(!finite(low)||!finite(high)||low<=0||high<low)return null;
   const delta=[E.modelDelta(p,low,vol,dte,side),E.modelDelta(p,high,vol,dte,side)];if(delta.some(d=>!finite(d)||Math.abs(d)<minDelta-1e-7||Math.abs(d)>maxDelta+1e-7))return null;
   return{low,high,delta:[Math.min(...delta),Math.max(...delta)],distance:[(low-p)/p,(high-p)/p],estimated:true};};
  const put=range('put',support),call=range('call',resistance);
  return {put,call,quantitative:{expectedMove:move,lower,upper,volatility:vol,atrBuffer:buffer,model:'European Black-Scholes delta; historical 30-return annualized volatility; r=0; q=0; DTE/365; no implied volatility'},reason:put||call?'Stock-based estimates only. Not listed strikes or market Greeks; verify expiration, delta and premium with broker.'+(!put?' Put: no range meets model and support constraints.':'')+(!call?' Call: no range meets model and resistance constraints.':''):'Unsure: no modeled strikes satisfy both technical zones and requested delta bounds.'};
 };
 const legacySnapshot=E.analysisSnapshot;
 E.stockSnapshot=function(args={},now=Date.now()){
  const {ticker='',bars=[],ind={},quote,historySource='',warnings=[],inputs={}}=args;
  const old=E.assessQuality({ticker,bars,ind,quote,historySource,warnings},now),age=now-Date.parse(quote?.asOf);
  const sourceOK=/^Alpaca (IEX|SIP)\b/i.test(historySource)||historySource.startsWith(ticker+' · Alpaca ')&&/^Alpaca (IEX|SIP)\b/i.test(historySource.slice(ticker.length+3)),quoteSourceOK=/^Alpaca (IEX|SIP)\b|^Finnhub stock (quote|trade)$/i.test(quote?.source||'');
  const recent=bars.slice(-31),weekdays=recent.length?(()=>{let n=0;for(let t=Date.parse(recent[0].date),end=Date.parse(recent.at(-1).date);t<=end&&n<1000;t+=86400000)if(![0,6].includes(new Date(t).getUTCDay()))n++;return n;})():0;
  const coverageOK=recent.length===31&&recent.every(b=>![0,6].includes(new Date(b.date+'T00:00:00Z').getUTCDay()))&&weekdays>0&&recent.length/weekdays>=.85;
  const raw=ticker&&sourceOK&&quoteSourceOK&&coverageOK?E.stockRanges(ind,quote,inputs,now,old.technical.status):{put:null,call:null,quantitative:null,reason:!coverageOK&&ticker?'Unsure: insufficient recent weekday history coverage.':'Unsure: matching Alpaca stock data required.'};
  const options={status:!ticker?'Unavailable':!raw.quantitative?'Poor':'Limited',reasons:[raw.reason,...(raw.quantitative?['Historical volatility is not implied volatility. Model delta is an estimate; no options quotes or Greeks used.']:[])]};
  const quality={technical:old.technical,options,status:!ticker?'Unavailable':old.technical.status==='Poor'||options.status==='Poor'?'Poor':'Limited'};
  const s=legacySnapshot({...args,chain:null,quality},now);delete s.chain;delete s.ivRange;delete s.inputs.optionFeed;
  if(s.quote)s.quote.fresh=finite(age)&&age>=0&&age<=120000;
  Object.assign(s,{model:'stock-v1',put:raw.put,call:raw.call,quantitative:raw.quantitative,canEvaluate:!!raw.quantitative,reason:raw.reason,quality});return s;
 };

})(globalThis.DPV9);

// A change to this configuration requires a new reviewed build.
(function(E){'use strict';
 const policy={
  "schema": 1,
  "id": "distance-v1",
  "params": {
    "cluster": 0.35,
    "retestPreference": 0,
    "recency": 45,
    "reactionWeight": 0.5,
    "volumeWeight": 0.25,
    "breakMargin": 0.25,
    "retestWidth": 0.2,
    "reactionATR": 0.5,
    "volumeRatio": 1.25,
    "weeklyBonus": 0,
    "rankReach": 0
  }
};
 Object.freeze(policy.params);
 Object.defineProperty(E,'structuralPolicy',{value:Object.freeze(policy),enumerable:true});
})(globalThis.DPV9);
/* Calendar, input integrity and risk clock shared by worker, UI and offline replay. */
(function(E){
 'use strict';
 const calendar=globalThis.dpExchange||(typeof require==='function'&&require('./assets/js/exchange-calendar.js'));
 const positive=x=>Number.isFinite(x)&&x>0;
 const cache=new WeakMap();

 function historyProblem(bars,now,ticker,feed,proof){
  if(!calendar||!Array.isArray(bars)||bars.length<60||bars.length>750||!feed||!ticker)
   return 'Insufficient matching Alpaca history.';
  const last=calendar.expectedCompleted(now,1)?.[0];
  if(!last||last!==bars.at(-1)?.date)return 'Latest completed exchange session unavailable.';
  // Only reuse checks on immutable datasets. A day change invalidates them.
  const memo=cache.get(bars);
  if(memo?.last===last&&memo.ticker===ticker&&memo.feed===feed&&memo.proof===proof)return memo.problem;
  const check=calendar.inspectRecent(bars,now,bars.length);
  if(!check.ok)return check.reason;
  const quality=E.quality(bars,now);
  if(!quality.ok)return quality.reason;
  if(proof&&(proof.symbol!==ticker||proof.feed!==feed||proof.adjustmentBasis!=='split'||
     proof.verified!==true||!proof.basisId||proof.lastSession!==last||proof.lastClose!==bars.at(-1).close))
   return 'Unverified price basis or mismatched history.';
  const basis=bars[0].basisId??proof?.basisId;
  for(let i=0;i<bars.length;i++){
   const b=bars[i],prev=bars[i-1]?.close;
   if((b.symbol!=null&&b.symbol!==ticker)||(b.feed!=null&&b.feed!==feed)||
      (b.basisId??proof?.basisId)!==basis||(proof&&basis!==proof.basisId))
    return 'Inconsistent symbol, feed or price basis.';
   if(i&&[b.open,b.close].some(x=>Math.abs(Math.log(x/prev))>=Math.log(1.2)-1e-12)){
    const ref=proof?.corroboration?.[b.date];
    if(!ref||ref.previousClose!==prev||ref.open!==b.open||ref.close!==b.close)
     return 'Large price discontinuity requires independent adjustment verification.';
   }
  }
  if(!proof&&Object.isFrozen(bars)&&bars.every(Object.isFrozen))cache.set(bars,{last,ticker,feed,proof,problem:null});
  return null;
 }
 function regularQuote(quote,ticker,now){
  if(!quote||!ticker||quote.symbol!==ticker||!positive(quote.price)||
     !/^Finnhub stock (quote|trade)$/.test(quote.source))return null;
  const at=Date.parse(quote.asOf),session=calendar.state(now);
  return session.market==='regular'&&at>=calendar.hours(session.day).open&&at<=now&&now-at<=120000?quote:null;
 }
 function integratedVariance(profile,d){
  if(!Number.isInteger(d)||d<1||d>90||!profile)return null;
  let total=0;
  for(const [n,sigma] of [[Math.min(d,10),profile.short],
    [Math.max(0,Math.min(d-10,20)),profile.baseline],[Math.max(0,d-30),profile.long]]){
   if(!n)continue;
   if(!positive(sigma))return null;
   total+=n*sigma*sigma/365;
  }
  return positive(total)?total:null;
 }
 function distribution(spot,profile,d){
  const variance=integratedVariance(profile,d);
  if(!variance||!positive(spot))return null;
  // Identical historical band; no separate quantitative runtime.
  const sigma=Math.sqrt(variance),lower=spot*Math.exp(-variance/2-sigma),upper=spot*Math.exp(-variance/2+sigma);
  const band=positive(lower)&&positive(upper)?{lower,upper}:null,expectedMove=spot*sigma;
  if(!band||!positive(expectedMove)||!positive(spot+expectedMove))return null;
  return {variance,expectedMove,volatility:Math.sqrt(variance*365/d),
   lower:Math.max(0,spot-expectedMove),upper:spot+expectedMove,terminalBand:band,
   volatilityMethod:'Integrated historical variance, calendar-day approximation'};
 }
 function bracket(levels,spot,tier){
  const a=levels.support?.find(z=>z.tier===tier),b=levels.resistance?.find(z=>z.tier===tier);
  if(!(a?.high<spot&&spot<b?.low))return null;
  return {low:a.high,high:b.low,position:100*(spot-a.high)/(b.low-a.high),
   provisional:[a,b].some(z=>z.kind!=='confirmed')};
 }
 function outcome(zone,side,bars,atr){
  if(!['support','resistance'].includes(side)||!positive(atr)||!bars.length||
     !positive(zone.low)||!(zone.high>=zone.low))return null;
  const support=side==='support',outside=b=>support?b.close<zone.low:b.close>zone.high;
  const t=bars.findIndex(b=>support?b.low<=zone.high:b.high>=zone.low);
  if(t<0)return {event:'untested',reaction:null,held:null};
  const after=bars.slice(t),first=after[0],gap=first.high<zone.low||first.low>zone.high;
  const br=after.findIndex(outside);
  let reaction=null;
  if(!gap)for(let i=0;i<Math.min(3,after.length);i++){
   const b=after[i];
   if(outside(b)){reaction=false;break;}
   if(support?b.close>=zone.high+.5*atr:b.close<=zone.low-.5*atr){reaction=true;break;}
   if(i===2)reaction=false;
  }
  return {event:gap?'gap-through':'contact',offset:t,reaction,held:br<0,
   reclaimed:br>=0&&after.slice(br+1,br+4).some(b=>!outside(b)),
   penetrationATR:Math.max(0,...after.map(b=>support?zone.low-b.low:b.high-zone.high))/atr};
 }
 Object.assign(E,{historyProblem,regularQuote,integratedVariance,distribution,bracket,outcome});
 // Completed-close references outside regular trading; no fabricated live quote.
 E.completedStrikeHorizon=(now,dte,origin)=>{
  if(!calendar||!Number.isInteger(dte)||dte<1||dte>90)return null;
  const {day,market}=calendar.state(now);
  if(!['premarket','afterhours','closed'].includes(market)||!day||origin!==calendar.expectedCompleted(now,1)?.[0])return null;
  const modelDays=(Date.parse(day)-Date.parse(origin))/86400000+dte;
  if(!Number.isInteger(modelDays)||modelDays<1||modelDays>90)return null;
  const close=calendar.closeTime(origin);
  if(!Number.isFinite(close))return null;
  const dates=calendar.horizon(close-1,modelDays);
  const expiry=new Date(Date.parse(day)+dte*86400000).toISOString().slice(0,10);
  return dates?.expirationDate===expiry?{...dates,modelDays}:null;
 };
 E.expiryHorizon=(now,dte)=>{
  const dates=calendar.horizon(now,dte);
  return dates&&dates.expectedSessions.at(-1)===dates.expirationDate?dates:null;
 };
})(globalThis.DPV9);
/* V1.0.3: adaptive stock-only model. Existing v1 protocol stays available for rollback. */
(function(E){'use strict';
 const num=Number.isFinite, good=s=>s==='Good'||s==='Limited', mean=a=>a.reduce((s,x)=>s+x,0)/a.length;
 const sampleVar=a=>{const m=mean(a);return a.reduce((s,x)=>s+(x-m)**2,0)/(a.length-1)};
 const cache=new WeakMap(),deltaCache=new Map();
 function inv(p){if(!deltaCache.has(p)){if(deltaCache.size>=128)deltaCache.delete(deltaCache.keys().next().value);deltaCache.set(p,E.inverseNormal(p));}return deltaCache.get(p);}
 function evidence(ind,bars,now,factor=null){
  const cached=cache.get(ind);if(cached?.has(factor))return cached.get(factor);
  const ret=bars.slice(1).map((b,i)=>Math.log(b.close/bars[i].close)),r30=ret.slice(-30),r60=ret.slice(-60);
  let vol=ind.vol,volInfo='30-return sample historical volatility',ratio=null;
  if(r60.length===60&&r60.every(num)&&r30.length===30){const v30=sampleVar(r30),v60=sampleVar(r60);if(v30>0&&v60>0){let ew=sampleVar(r60.slice(0,20));for(const r of r60.slice(20))ew=.94*ew+.06*r*r;const mix=.5*v30+.25*v60+.25*ew;ratio=Math.sqrt(Math.max(v30,v60,ew)/Math.min(v30,v60,ew));if(num(mix)&&mix>0){vol=Math.sqrt(252*mix);volInfo='50% 30-return sample variance, 25% 60-return sample variance, 25% EWMA variance (lambda .94; 20-return seed); annualized sqrt(252)';}}}
  const zones=[],pts=[],n=bars.length,tol=factor===null?Math.max(ind.atr*.35,ind.price*.002):ind.atr*factor;
  // Completed daily pivots at two scales; include recent, not-yet-confirmed extremes separately.
  for(const radius of [2,5])for(let i=radius;i<n-radius;i++){const b=bars[i],near=bars.slice(i-radius,i+radius+1);if(near.every(x=>b.high>=x.high)&&near.some(x=>b.high>x.high))pts.push({p:b.high,i,scale:radius,role:"high"});if(near.every(x=>b.low<=x.low)&&near.some(x=>b.low<x.low))pts.push({p:b.low,i,scale:radius,role:"low"});}
  const weeks=new Map(),weekKey=date=>{const d=new Date(date+'T00:00:00Z');d.setUTCDate(d.getUTCDate()-((d.getUTCDay()+6)%7));return d.toISOString().slice(0,10);};
  const currentWeek=weekKey(new Date(now).toISOString().slice(0,10));for(let i=0;i<n;i++){const b=bars[i],key=weekKey(b.date);if(key>=currentWeek)continue;let w=weeks.get(key);if(!w){w={high:b.high,low:b.low,hi:i,li:i};weeks.set(key,w);}if(b.high>w.high){w.high=b.high;w.hi=i;}if(b.low<w.low){w.low=b.low;w.li=i;}}
  const weekly=[...weeks.values()];for(let i=1;i<weekly.length-1;i++){const w=weekly[i],near=weekly.slice(i-1,i+2);if(near.every(x=>w.high>=x.high)&&near.some(x=>w.high>x.high))pts.push({p:w.high,i:w.hi,scale:7,role:"high"});if(near.every(x=>w.low<=x.low)&&near.some(x=>w.low<x.low))pts.push({p:w.low,i:w.li,scale:7,role:"low"});}
  const timeline=atrTimeline(bars);
  const groups=[];
  const roles=factor===null?[pts]:[pts.filter(x=>x.role==='low'),pts.filter(x=>x.role==='high')];
  for(const points of roles){
   let group=null,span=0;
   for(const pt of points.sort((a,b)=>a.p-b.p||a.i-b.i)){
    // Bound the entire cluster by the narrowest eligible event-time width.
    const width=factor===null?tol:factor*timeline[pt.i-1];
    if(factor!==null&&!(width>0))continue;
    if(!group||pt.p-group[0].p>Math.min(width,span)){
     group=[];groups.push(group);span=width;
    }
    group.push(pt);span=Math.min(span,width);
   }
  }
  for(const g of groups){
   const unique=[...new Set(g.map(x=>x.p))],low=Math.min(...unique),high=Math.max(...unique);
   // After a material close through a zone, require fresh role-specific touches to reconfirm it.
   // A broken level can still be a tentative reference, but cannot silently become a hard constraint.
   for(const role of ['low','high']){
    if(!g.some(p=>p.role===role))continue;
    let broken=-1;for(let i=n-1;i>=0;i--){
     const margin=factor===null?tol:factor*timeline[i-1];
     if(margin>0&&(role==='low'?bars[i].close<low-margin:bars[i].close>high+margin)){broken=i;break;}
    }
    const rolePoints=g.filter(x=>x.role===role&&x.i>broken);
    const distinct=[...new Set(rolePoints.map(x=>x.i))].sort((a,b)=>a-b),separated=[];
    for(const i of distinct){
     const last=separated.at(-1);
     if(last===undefined){separated.push(i);continue;}
     if(i-last<rules.minTouchSeparation)continue;
     // A multi-day consolidation inside the same zone counts once.
     const departed=bars.slice(last+1,i).some((b,k)=>{
      const width=timeline[last+k]*rules.retestATR;
      return role==='low'?b.close>high+width:b.close<low-width;
     });
     const prior=bars[i-1].close;
     if(departed&&(role==='low'?prior>high:prior<low))separated.push(i);
    }
    if(!rolePoints.length)continue;const values=[...new Set(rolePoints.map(x=>x.p))];zones.push({low:Math.min(...values),high:Math.max(...values),value:mean(values),count:separated.length,last:separated.at(-1),kind:separated.length>=2?'confirmed':'tentative',role,source:rolePoints.some(x=>x.scale===7)?'daily/weekly pivots':'daily pivots',evidencePoints:rolePoints.map(x=>({index:x.i,price:x.p,field:role})),touchIndices:separated,brokenIndex:broken});
   }
  }
  for(const window of [5,10,20,30,60,90,200]){if(n<window)continue;const recent=bars.slice(-window);for(const side of ['low','high']){let i=0;for(let j=1;j<recent.length;j++)if(side==='low'?recent[j].low<=recent[i].low:recent[j].high>=recent[i].high)i=j;const value=recent[i][side];zones.push({low:value,high:value,value,count:1,last:n-window+i,kind:'tentative',role:side,source:window+'-session '+side,evidencePoints:[{index:n-window+i,price:value,field:side}],touchIndices:[n-window+i]});}}
  // Recent one-session swings add provisional evidence only. A later material close through
  // the level invalidates it; these points never enter the confirmed pivot clusters.
  for(let i=Math.max(1,n-20);i<n-1;i++)for(const role of ['low','high']){
   const value=bars[i][role],a=bars[i-1][role],b=bars[i+1][role],isLow=role==='low';
   if(!(isLow?value<=a&&value<=b&&(value<a||value<b):value>=a&&value>=b&&(value>a||value>b)))continue;
   if(bars.slice(i+1).some(x=>isLow?x.close<value-tol:x.close>value+tol))continue;
   zones.push({low:value,high:value,value,count:1,last:i,kind:'tentative',role,source:'Recent daily swing '+role,evidencePoints:[{index:i,price:value,field:role}],touchIndices:[i]});
  }
  // Moving averages are dynamic references, not proven support/resistance.
  for(const [label,value] of [['SMA 20',ind.sma20],['SMA 50',ind.sma50],['SMA 200',ind.sma200],['EMA 20',ind.ema20]])if(num(value)&&value>0)zones.push({low:value,high:value,value,count:0,last:n-1,kind:'tentative',source:label});
  const out={vol,volInfo,ratio,zones};const entries=cached||new Map();entries.set(factor,out);cache.set(ind,entries);return out;
 }
 // V1.0.8: distinguish actionable-horizon evidence from historical context.
 // Scores are explicit heuristics, not probabilities or guarantees. Confirmation rules unchanged.
 E.selectTechnicalLevel=function(zones,{side,spot,reach,dte,n}){
  const put=side==='put',distance=z=>put?spot-z.high:z.low-spot;
  const age=z=>Math.max(0,n-1-z.last),horizon=Math.max(10,Math.min(60,dte*2)),maxTentativeAge=Math.max(20,Math.min(90,dte*3));
  const score=z=>1.25*Math.min(z.count,4)+4*Math.exp(-age(z)/horizon)-5*distance(z)/reach;
  const candidates=zones.filter(z=>num(z.low)&&num(z.high)&&num(z.value)&&z.low>0&&z.low<=z.value&&z.value<=z.high&&distance(z)>0&&(!z.role||z.role===(put?'low':'high')));
  const confirmed=candidates.filter(z=>z.kind==='confirmed'&&z.count>=2),nearby=confirmed.filter(z=>distance(z)<=reach).sort((a,b)=>score(b)-score(a)||distance(a)-distance(b));
  const zone=nearby[0]||null;
  const tentative=candidates.filter(z=>z.kind==='tentative'&&distance(z)<=reach&&age(z)<=maxTentativeAge).sort((a,b)=>(score(b)-(b.count===0?1:0))-(score(a)-(a.count===0?1:0))||distance(a)-distance(b));
  const historical=confirmed.filter(z=>distance(z)>reach).sort((a,b)=>score(b)-score(a)||distance(a)-distance(b))[0]||null;
  const describe=(z,relevant)=>z?{...z,relevant,distance:distance(z),score:score(z)}:null;
  return {zone,reference:describe(zone||tentative[0]||null,!!zone),historical:describe(historical,false)};
 };
 E.levelEvidence=function(z,bars=[],historical=false){
  if(!z)return null;
  const date=i=>Number.isInteger(i)&&i>=0&&i<bars.length?bars[i].date:null;
  const points=Array.isArray(z.evidencePoints)?z.evidencePoints:[], seen=new Set(), observed=[];
  for(const p of points){const b=bars[p.index],key=p.index+'|'+p.field;if(seen.has(key))continue;seen.add(key);if(b&&['low','high'].includes(p.field)&&num(p.price)&&num(b[p.field])&&Math.abs(b[p.field]-p.price)<1e-8)observed.push({date:b.date,price:p.price,field:p.field});}
  const expected=seen.size, verified=expected>0&&observed.length===expected;
  const dynamic=z.kind==='dynamic'||/^(SMA|EMA) /.test(z.source||'');
  const touches=(z.touchIndices||[]).map(date).filter(Boolean);
  return {source:z.source||'Unknown',lastDate:date(z.last),touchCount:z.count??null,touchDates:touches,observations:observed.sort((a,b)=>a.date.localeCompare(b.date)),match:dynamic?'dynamic':verified?'matched':'unverified',brokenDate:date(z.brokenIndex),breakoutDate:date(z.breakoutIndex),invalidatedDate:date(z.invalidatedIndex),observableDate:date(z.observableIndex),retestDates:(z.retestConfirmedIndices||[]).map(date).filter(Boolean),reason:historical?'Outside selected DTE relevance threshold; historical reference only.':z.relevant?'Highest-ranked eligible confirmed zone: recency, touches and distance. Eligible for technical constraints.':dynamic?'Nearby moving-average reference; not confirmed support or resistance.':'Highest-ranked eligible nearby provisional reference; not a hard constraint.'};
 };
 E.structuralLevels=function(ind,bars,spot,now=Date.now()){
  if(!ind?.quality?.ok||!num(spot)||spot<=0||!num(ind.atr)||ind.atr<=0||!Array.isArray(bars)||bars.length<60)return {};
  const {zones}=evidence(ind,bars,now),n=bars.length;
  const pick=side=>{const put=side==='support',dist=z=>put?spot-z.high:z.low-spot;const valid=zones.filter(z=>z.role===(put?'low':'high')&&num(z.low)&&num(z.high)&&z.low>0&&dist(z)>0&&z.count>=1&&n-1-z.last<=90);const recent=valid.filter(z=>z.kind==='confirmed'&&z.count>=2),pool=recent.length?recent:valid.filter(z=>z.kind==='tentative'&&n-1-z.last<=20);pool.sort((a,b)=>dist(a)-dist(b)||b.count-a.count||b.last-a.last);const z=pool[0];if(!z)return null;return {low:z.low,high:z.high,value:z.value,kind:z.kind,source:z.source,count:z.count,last:z.last};};
  return {support:pick('support'),resistance:pick('resistance')};
 };
 E.adaptiveRanges=function(ind,quote,p,now=Date.now(),status='Limited',bars=[],prechecked=null){
  const fail=reason=>({put:null,call:null,quantitative:null,reason:'Unsure: '+reason,sideReasons:{put:reason,call:reason},support:null,resistance:null});
  // Reuse the original input, freshness, history and outlier gates before modeling.
  const gate=prechecked||E.stockRanges(ind,quote,p,now,status);if(!gate.quantitative)return fail(gate.reason.replace(/^Unsure: /,''));
  const {vol,volInfo,ratio,zones}=evidence(ind,bars,now),spot=quote.price,{dte,minDelta,maxDelta}=p,t=dte/365,sig=vol*Math.sqrt(t),buffer=gate.quantitative.atrBuffer;
  const lower=spot*Math.exp(-.5*sig*sig-sig),upper=spot*Math.exp(-.5*sig*sig+sig);if(![sig,lower,upper,buffer].every(num)||sig<=0||lower<=0||upper<=0)return fail('Invalid volatility model boundaries.');
  // Limit hard constraints to confirmed zones within a DTE-scaled reach; report other levels explicitly.
  const reach=Math.max(spot*sig*1.5,ind.atr*1.5),n=bars.length;
  function select(side){return E.selectTechnicalLevel(zones,{side,spot,reach,dte,n});}
  const selectedPut=select('put'),selectedCall=select('call'),support=selectedPut.zone,resistance=selectedCall.zone;
  // Invert the same delta function used to validate the rounded bounds.
  const strike=(delta,side)=>spot*Math.exp(.5*sig*sig-inv(side==='put'?1-delta:delta)*sig);
  const sideReasons={},unconstrained={};
  for(const side of ['put','call']){const put=side==='put',low=Math.ceil(strike(put?minDelta:maxDelta,side)*100-1e-8)/100,high=Math.floor(strike(put?maxDelta:minDelta,side)*100+1e-8)/100;if(low>0&&high>=low&&[low,high].every(k=>{const d=Math.abs(E.modelDelta(spot,k,vol,dte,side));return num(d)&&d>=minDelta-1e-7&&d<=maxDelta+1e-7;}))unconstrained[side]={low,high,estimated:true};}
  function range(side,zone){const put=side==='put',baseLow=strike(put?minDelta:maxDelta,side),baseHigh=strike(put?maxDelta:minDelta,side);let low=put?baseLow:Math.max(baseLow,spot+buffer),high=put?Math.min(baseHigh,spot-buffer):baseHigh;
   if(zone){if(put)high=Math.min(high,zone.low);else low=Math.max(low,zone.high);}
   const limits=[];const eps=1e-8;const binding=put?high:low,atrBoundary=put?spot-buffer:spot+buffer,zoneBoundary=put?zone?.low:zone?.high;const constrained=low>baseLow+eps||high<baseHigh-eps;if(constrained){if(Math.abs(binding-atrBoundary)<=eps)limits.push('ATR buffer');if(num(zoneBoundary)&&Math.abs(binding-zoneBoundary)<=eps)limits.push(put?'support':'resistance');}low=Math.ceil(low*100-1e-8)/100;high=Math.floor(high*100+1e-8)/100;
   if(![low,high].every(num)||low<=0||high<low){sideReasons[side]=(limits.length?limits.join(' + '):'Strike cent rounding')+' conflicts with requested delta.';return null;}
   const delta=[E.modelDelta(spot,low,vol,dte,side),E.modelDelta(spot,high,vol,dte,side)];if(delta.some(d=>!num(d)||Math.abs(d)<minDelta-1e-7||Math.abs(d)>maxDelta+1e-7)){sideReasons[side]='No valid rounded modeled delta range.';return null;}
   sideReasons[side]=(limits.length?'Limited by '+limits.join(' + ')+'. ':zone?'Technical zone and model aligned. ':'')+(!zone?'Model only · no nearby confirmed '+(put?'support':'resistance')+'. ':'')+'Strike endpoints rounded inward to cents.';
   return{low,high,delta:[Math.min(...delta),Math.max(...delta)],distance:[(low-spot)/spot,(high-spot)/spot],estimated:true,confirmation:zone?'technical':'model-only',constrained,limits,zone:zone?.value??null};
  }
  const put=range('put',support),call=range('call',resistance),reason=(put||call?'Stock-based estimates only. Not listed strikes or market Greeks; verify expiration, delta and premium with broker.':'Unsure: no modeled strikes satisfy requested delta and applicable constraints.')+(!put?' Put: '+sideReasons.put:'')+(!call?' Call: '+sideReasons.call:'');
  const publicLevel=z=>{if(!z)return null;const {evidencePoints,touchIndices,brokenIndex,...rest}=z;return rest;};const levelEvidence={support:E.levelEvidence(selectedPut.reference,bars),resistance:E.levelEvidence(selectedCall.reference,bars),historicalSupport:E.levelEvidence(selectedPut.historical,bars,true),historicalResistance:E.levelEvidence(selectedCall.historical,bars,true)};return{put,call,support:publicLevel(support),resistance:publicLevel(resistance),levelReferences:{support:publicLevel(selectedPut.reference),resistance:publicLevel(selectedCall.reference)},historicalReferences:{support:publicLevel(selectedPut.historical),resistance:publicLevel(selectedCall.historical)},levelEvidence,unconstrained,sideReasons,reason,quantitative:{expectedMove:spot*sig,lower,upper,volatility:vol,atrBuffer:buffer,volatilityMethod:volInfo,volatilityRatio:ratio,model:'European Black-Scholes delta; r=q=0; DTE/365; historical volatility, not IV'}};
 };
 E.adaptiveSnapshot=function(args={},now=Date.now()){
  const {ind={},bars=[],quote,inputs={}}=args;
  const validInput=Number.isInteger(inputs.dte)&&inputs.dte>=1&&inputs.dte<=90&&num(inputs.minDelta)&&num(inputs.maxDelta)&&inputs.minDelta>0&&inputs.minDelta<=inputs.maxDelta&&inputs.maxDelta<1;
  const evaluatedInputs=validInput?inputs:{dte:8,minDelta:.2,maxDelta:.3};
  const base=E.stockSnapshot({...args,inputs:evaluatedInputs},now);
  const historyFeed=String(args.historySource||'').match(/Alpaca (IEX|SIP)\b/i)?.[1]?.toUpperCase(),quoteFeed=String(quote?.source||'').match(/Alpaca (IEX|SIP)\b/i)?.[1]?.toUpperCase();
  const hybrid=!!historyFeed&&/^Finnhub stock (quote|trade)$/.test(quote?.source||'');
  // Compare yesterday's close (not unrelated live trades) to check basis and identity. A mismatch is never silently blended.
  const baselineOK=hybrid&&ind.quality?.ageDays<=4&&num(quote?.previousClose)&&quote.previousClose>0&&num(ind.price)&&Math.abs(quote.previousClose-ind.price)<=Math.max(.02,ind.price*.015);
  const matchingFeed=!!historyFeed&&(historyFeed===quoteFeed||baselineOK);
  // Input errors are not bad market data; assess data independently, then withhold invalid model results.
  const dataRaw=base.quantitative&&matchingFeed?E.adaptiveRanges(ind,quote,evaluatedInputs,now,base.quality.technical.status,bars,base):{put:null,call:null,quantitative:null,reason:base.quantitative&&!matchingFeed?'Unsure: Finnhub prior close and completed history are missing or materially inconsistent; verify feed, session and corporate actions.':base.reason,support:null,resistance:null,sideReasons:{}};
  const raw=validInput?dataRaw:{...dataRaw,put:null,call:null,quantitative:null,reason:'Unsure: enter valid 1–90 calendar DTE and absolute delta bounds.',sideReasons:{}};
  const tech=base.quality.technical;if(hybrid&&!baselineOK){tech.status='Poor';tech.reasons=[...tech.reasons,'Cross-provider price basis not established.'];}const coverage=historyFeed==='IEX'?'IEX single exchange; not consolidated.':'Feed coverage is provider-dependent.';
  const limitations=tech.reasons.filter(x=>!/passed basic integrity|within 20 minutes|IEX is a single-exchange|technical zones are not established/i.test(x));
  const quality=!base.matched?'Unavailable':!dataRaw.quantitative?'Poor':tech.status==='Poor'||tech.status==='Unavailable'?'Poor':limitations.length||dataRaw.quantitative.volatilityRatio>2||now-Date.parse(quote?.asOf)>60000?'Limited':'Good';
  base.inputs={dte:num(inputs.dte)?inputs.dte:null,minDelta:num(inputs.minDelta)?inputs.minDelta:null,maxDelta:num(inputs.maxDelta)?inputs.maxDelta:null};
  base.quality={status:quality,technical:{...tech},options:{status:!validInput&&quality!=='Poor'&&quality!=='Unavailable'?'Unavailable':quality,reasons:[raw.reason,coverage,...(hybrid?['Finnhub spot and Alpaca completed history; previous close consistency '+(baselineOK?'passed':'not established')+'. Cross-provider model, not consolidated quotes.']:[]),'Data quality measures stock evidence, not forecast or trade quality. Historical volatility is not implied volatility.',...(dataRaw.quantitative&&now-Date.parse(quote?.asOf)>60000?['Underlying quote is over one minute old; model requires a quote no older than two minutes.']:[]),...(dataRaw.quantitative?.volatilityRatio>2?['Short/long/EWMA volatility regimes differ materially.']:[])]}};
  if(base.matched&&base.technical?.metrics&&!dataRaw.quantitative){base.technical.metrics.support=null;base.technical.metrics.resistance=null;base.technical.supportZones=[];base.technical.resistanceZones=[];}
  if(base.matched&&base.technical?.metrics&&dataRaw.quantitative){base.technical.metrics.support=dataRaw.support?.value??null;base.technical.metrics.resistance=dataRaw.resistance?.value??null;base.technical.supportZones=dataRaw.support?[dataRaw.support]:[];base.technical.resistanceZones=dataRaw.resistance?[dataRaw.resistance]:[];base.technical.levelReferences=dataRaw.levelReferences||{};base.technical.historicalReferences=dataRaw.historicalReferences||{};base.technical.levelEvidence=dataRaw.levelEvidence||{};}
  Object.assign(base,{model:'stock-v2',put:raw.put,call:raw.call,quantitative:raw.quantitative,unconstrained:validInput?raw.unconstrained:null,sideReasons:raw.sideReasons,reason:raw.reason,canEvaluate:!!raw.quantitative,snapshotAt:new Date(now).toISOString()});
  base.technical.structuralLevels=dataRaw.quantitative?E.structuralLevels(ind,bars,quote.price,now):{};
  return base;
 };

 // V1.0.15: price structure independent of the optional horizon.
 const backtestCache=new WeakMap();
 function volProfile(bars){
  // All consumers use at most 60 returns. Retain the preceding close.
  const tailBars=bars.slice(-61);
  const r=tailBars.slice(1).map((b,i)=>Math.log(b.close/tailBars[i].close));
  const windows=Object.fromEntries([10,20,30,60].map(n=>[n,r.length>=n?Math.sqrt(252*sampleVar(r.slice(-n))):null]));
  const tail=r.slice(-60);let ew=null;if(tail.length>=30){let variance=sampleVar(tail.slice(0,20));for(const x of tail.slice(20))variance=.94*variance+.06*x*x;ew=Math.sqrt(252*variance);}
  const mix=(weights)=>{const pairs=weights.map(([k,w])=>[k==='ewma'?ew:windows[k],w]).filter(([v])=>num(v));const total=pairs.reduce((a,[,w])=>a+w,0);return total?Math.sqrt(pairs.reduce((a,[v,w])=>a+w*v*v,0)/total):null;};
  const values=[...Object.values(windows),ew].filter(v=>num(v)&&v>0);return {windows,ewma:ew,ratio:values.length>1?Math.max(...values)/Math.min(...values):null,baseline:mix([[20,.25],[30,.35],[60,.2],['ewma',.2]]),short:mix([[10,.25],[20,.35],[30,.15],['ewma',.25]]),long:mix([[20,.15],[30,.3],[60,.45],['ewma',.1]])};
 }
 E.volatilityProfile=volProfile;

 // V1.0.17 research rules: causal two-bar swing confirmation, Wilder ATR at event time.
 const structureCache=new WeakMap(),timelineCache=new WeakMap();
 const rules=Object.freeze({breakATR:.25,retestATR:.20,reactionATR:.5,gapATR:1,maxRetestBars:3,minTouchSeparation:3,lookback:180});
 E.structureRules=rules;
 function atrTimeline(bars){if(timelineCache.has(bars))return timelineCache.get(bars);let sum=0,atr=null;const series=bars.map((b,i)=>{if(!i)return null;const prev=bars[i-1].close,tr=Math.max(b.high-b.low,Math.abs(b.high-prev),Math.abs(b.low-prev));if(i<=14){sum+=tr;if(i===14)atr=sum/14;}else atr=(atr*13+tr)/14;return atr;});timelineCache.set(bars,series);return series;}
 function reversalCandidates(bars, params){
  const ruleKey=[params.breakMargin,params.retestWidth,params.reactionATR].join("/");
  if(!Array.isArray(bars)||bars.length<20)return [];
  const cached=structureCache.get(bars)||new Map();if(cached.has(ruleKey))return cached.get(ruleKey);
  const n=bars.length,atrs=atrTimeline(bars),out=[];
  for(let p=Math.max(14,n-1-rules.lookback);p<n-2;p++)for(const origin of ['high','low']){
   const v=bars[p][origin],sup=origin==='high',near=bars.slice(p-2,p+3);
   if(!near.every(b=>sup?v>=b.high:v<=b.low)||!near.some(b=>sup?v>b.high:v<b.low))continue;
   // The swing is observable only at p+2 close. Do not use the pivot before that time.
   let breakout=-1,breakAtr=null,pending=null,touches=[],invalidated=-1;
   for(let i=p+2;i<n;i++){
    const b=bars[i],atr=atrs[i-1];if(!num(atr)||atr<=0)continue;
    if(breakout<0){if(sup?b.close>v+params.breakMargin*atr:b.close<v-params.breakMargin*atr){breakout=i;breakAtr=atr;pending=null;touches=[];}continue;}
    // A failed breakout invalidates the candidate; a later fresh breakout can restart it.
    const margin=params.breakMargin*atr;
    if(sup?b.close<v-margin:b.close>v+margin){invalidated=i;breakout=-1;pending=null;touches=[];continue;}
    if(pending&&i-pending.i>=rules.maxRetestBars)pending=null;
    const separation=!touches.length||i-touches.at(-1).confirmed>=rules.minTouchSeparation;
    // A retest requires approach from the new side and contact with the level's tolerance band.
    const tol=params.retestWidth*atr,prev=bars[i-1];
    const contact=sup?b.low<=v+tol&&b.high>=v-tol:b.high>=v-tol&&b.low<=v+tol;
    const approach=sup?prev.close>v+tol:prev.close<v-tol;
    if(!pending&&separation&&contact&&approach)pending={i,atr,field:sup?'low':'high'};
    if(pending&&(sup?b.close>=v+params.reactionATR*pending.atr:b.close<=v-params.reactionATR*pending.atr)){
     touches.push({...pending,confirmed:i});pending=null;
    }
   }
   if(breakout<0)continue;
   const count=touches.length,kind=count>=2?'confirmed':count===1?'retested':'candidate',last=count?touches.at(-1).confirmed:breakout;
   const field=sup?'low':'high',evidencePoints=[{index:p,price:v,field:origin},...touches.map(t=>({index:t.i,price:bars[t.i][field],field}))];
   out.push({low:v,high:v,value:v,role:sup?'low':'high',kind,levelType:'role-reversal',source:sup?'Broken swing high':'Broken swing low',count,last,pivotIndex:p,observableIndex:p+2,breakoutIndex:breakout,breakoutATR:breakAtr,invalidatedIndex:invalidated,touchIndices:touches.map(t=>t.i),retestConfirmedIndices:touches.map(t=>t.confirmed),evidencePoints});
  }
  cached.set(ruleKey,out);structureCache.set(bars,cached);return out;
 }
 E.reversalCandidates=(bars,params=activePolicy.params)=>reversalCandidates(bars,params);
 function gapCandidates(ind,bars,spot,side,limit,params){
  const n=bars.length,sup=side==='support',role=sup?'low':'high',out=[],tol=params.breakMargin*ind.atr;
  const dist=v=>sup?spot-v:v-spot,eligible=v=>num(v)&&v>0&&dist(v)>0&&dist(v)<limit;
  for(let i=Math.max(1,n-60);i<n-1;i++){
   const v=bars[i][role],a=bars[i-1][role],b=bars[i+1][role];
   if(!eligible(v)||!(sup?v<=a&&v<=b&&(v<a||v<b):v>=a&&v>=b&&(v>a||v>b)))continue;
   if(bars.slice(i+1).some(b=>sup?b.close<v-tol:b.close>v+tol))continue;
   out.push({low:v,high:v,value:v,role,kind:'tentative',levelType:'nearby-swing',source:'Recent one-bar swing '+role,count:1,last:i,touchIndices:[i],evidencePoints:[{index:i,price:v,field:role}]});
  }
  const closes=bars.slice(-20).map(b=>b.close);
  for(const [source,v] of [['Previous completed close',bars.at(-1).close],['SMA 20',ind.sma20],['SMA 50',ind.sma50],['EMA 20',ind.ema20],[sup?'20-session lowest close':'20-session highest close',sup?Math.min(...closes):Math.max(...closes)]])if(eligible(v))out.push({low:v,high:v,value:v,role,kind:'dynamic',levelType:'dynamic-reference',source,count:0,last:n-1,touchIndices:[],evidencePoints:[]});
  return out;
 }
 // Only the checked-in, reviewed configuration is accepted by this release.
 const activePolicy=E.structuralPolicy;
 function checkedPolicy(value){
  const {params,id}=activePolicy;
  if(value?.schema!==1||value.id!==id||!value.params||
     Object.keys(value.params).length!==Object.keys(params).length||
     Object.keys(params).some(k=>value.params[k]!==params[k]))throw Error('Unexpected structural policy');
  return activePolicy;
 }
 Object.defineProperties(E,{
  levelPolicy:{enumerable:true,get:()=>activePolicy.id},
  levelParameters:{enumerable:true,get:()=>activePolicy.params}
 });
 function selectImmediate(zones,atr,params){
  const first=zones[0];if(!first)return;
  if(params.retestPreference && first.kind!=='confirmed'){
   const retest=zones.find(z=>z.kind==='confirmed'&&z.levelType==='role-reversal'&&z.distance<=first.distance+params.retestPreference*atr);
   if(retest)return retest;
  }
  if(!params.rankReach)return first;
  const close=zones.filter(z=>z.levelType!=='dynamic-reference'&&z.distance<=first.distance+params.rankReach*atr);
  return close.sort((a,b)=>b.strength-a.strength||a.distance-b.distance)[0]||first;
 }
 function rankedLevels(ind,bars,spot,now,factor,policy,pool=null){
  const params=policy.params;
  if(!ind?.quality?.ok||!num(spot)||spot<=0||!num(ind.atr)||ind.atr<=0||bars.length<60)return {};
  const {zones}=evidence(ind,bars,now,factor),n=bars.length,tol=ind.atr*factor,rev=reversalCandidates(bars,params);
  const pick=side=>{const sup=side==='support',dist=z=>sup?spot-z.high:z.low-spot;
   const traditional=zones.filter(z=>z.role===(sup?'low':'high')&&num(z.low)&&num(z.high)&&z.low>0&&z.high>=z.low&&dist(z)>0&&z.count>=1&&n-1-z.last<=180&&!(z.kind==='tentative'&&(n-1-z.last>60||bars.slice(z.last+1).some(b=>sup?b.close<z.low-tol:b.close>z.high+tol)))).map(z=>({...z,levelType:'traditional'}));
   const reversed=rev.filter(z=>z.role===(sup?'low':'high')&&dist(z)>0&&n-1-z.last<=180);
   const raw=[...traditional,...reversed];
   const nearest=Math.min(Infinity,...raw.map(dist)),gap=nearest>rules.gapATR*ind.atr;
   if(gap){const search=gapCandidates(ind,bars,spot,side,nearest,params);raw.push(...search.filter(z=>z.kind!=='dynamic'));const ref=search.filter(z=>z.kind==='dynamic'&&raw.every(x=>Math.abs(x.value-z.value)>tol)).sort((a,b)=>dist(a)-dist(b))[0];if(ref)raw.push(ref);}
   // Keep a separately labeled dynamic reference when structural intermediate evidence is sparse.
   if(raw.filter(z=>z.kind!=='dynamic').length<4){const refs=gapCandidates(ind,bars,spot,side,Infinity,params).filter(z=>z.kind==='dynamic'&&/SMA 50|20-session/.test(z.source));const r=refs.sort((a,b)=>dist(a)-dist(b)).find(z=>raw.every(x=>Math.abs(x.value-z.value)>tol));if(r)raw.push(r);}
   const timeline=atrTimeline(bars);
   const scored=raw.map(z=>{
    const touches=z.touchIndices||[],reversal=z.levelType==='role-reversal';
    const reactions=reversal?z.count:touches.filter(i=>{
     const atr=timeline[i-1];
     if(!(atr>0))return false;
     for(const b of bars.slice(i+1,i+4)){
      if(sup?b.close<z.low:b.close>z.high)return false;
      if(sup?b.close>=z.high+params.reactionATR*atr:b.close<=z.low-params.reactionATR*atr)return true;
     }
     return false;
    }).length;
    const volumeTouches=touches.filter(i=>{
     if(i<20)return false;
     const avg=mean(bars.slice(i-20,i).map(b=>b.volume));
     return avg>0&&bars[i].volume>=params.volumeRatio*avg;
    }).length;
    // A successful reversal retest already requires a reaction.
    const strength=2*Math.min(z.count,4)+2*Math.exp(-(n-1-z.last)/params.recency)
     +(z.kind==='confirmed'?2:0)+(reversal?0:params.reactionWeight*Math.min(reactions,3))
     +params.volumeWeight*Math.min(volumeTouches,3)+(z.source?.includes('weekly')?params.weeklyBonus:0)
     -(z.kind==='dynamic'?2:0);
    return {...z,distance:dist(z),strength,reactions,volumeTouches};
   });
   const unique=[],priority=z=>z.kind==='confirmed'?4:z.kind==='retested'?3:z.kind==='tentative'?2:z.kind==='candidate'?1:0;
   // Exact/near-duplicate levels: retain stronger evidence, but don't merge distinct new level types across a wide gap.
   const overlap=(a,b)=>{
    const sharedOrigin=a.touchIndices?.some(i=>b.touchIndices?.includes(i)||i===b.pivotIndex)
     ||b.touchIndices?.includes(a.pivotIndex);
    const pad=a.levelType===b.levelType||sharedOrigin?tol:0;
    return a.low<=b.high+pad&&a.high>=b.low-pad;
   };
   for(const z of [...scored].sort((a,b)=>a.distance-b.distance||priority(b)-priority(a)||b.strength-a.strength)){
    const matches=unique.filter(x=>overlap(x,z));
    if(matches.some(x=>priority(x)>priority(z)||(priority(x)===priority(z)&&x.strength>=z.strength)))continue;
    for(const x of matches)unique.splice(unique.indexOf(x),1);
    unique.push(z);
   }
   unique.sort((a,b)=>a.distance-b.distance);const first=selectImmediate(unique,ind.atr,params);
   const major=[...unique].filter(z=>z.kind==='confirmed').sort((a,b)=>b.strength-a.strength||a.distance-b.distance)[0];
   const chosen=[];if(first)chosen.push({...first,tier:'Immediate',major:first===major});
   const mid=unique.filter(z=>z!==first).slice(0,2);
   mid.forEach((z,i)=>chosen.push({...z,tier:i?'Intermediate 2':'Intermediate',major:z===major}));if(major&&major!==first&&!mid.includes(major))chosen.push({...major,tier:'Major structural',major:true});
   const describe=z=>({...z,gapSearch:gap,evidence:E.levelEvidence(z,bars)});
   const displayed=chosen.map(describe);
   if(pool){
    pool[side]=unique.filter(z=>z.kind!=='dynamic').map(z=>
      displayed.find(x=>x.low===z.low&&x.high===z.high&&x.levelType===z.levelType)||
      describe({...z,tier:'Additional structural zone'}));
   }
   return displayed;
  };
  return {support:pick('support'),resistance:pick('resistance')};
 }
 E.rankedTechnicalLevels=(ind,bars,spot,now,factor,_reserved=null,value=activePolicy)=>{const policy=checkedPolicy(value);return rankedLevels(ind,bars,spot,now,factor===undefined?policy.params.cluster:factor,policy);};
 E.structuralMap=(ind,bars,spot,now)=>{
  const pool={};
  const levels=rankedLevels(ind,bars,spot,now,activePolicy.params.cluster,activePolicy,pool);
  return {levels,pool};
 };
 // References now appear in the same distance-ordered tiers (no duplicate reference row).
 function dynamicReferences(){return {};}
 function trendContext(ind,bars,spot){if(!num(spot)||!num(ind.atr)||bars.length<5)return null;const prev=bars.at(-1).close,delta=spot-bars.at(-4).close,live=spot-prev,threshold=.25*ind.atr;
  if(ind.trend==='up')return delta<=-threshold||live<=-threshold?'Bullish pullback':'Bullish';
  if(ind.trend==='down')return delta>=threshold||live>=threshold?'Bearish recovery':'Bearish';
  return ind.trend==='flat'?'Neutral':null;}
 // Walk forward on completed bars; nonoverlapping within each horizon, never pool horizons.
 function historicalCheck(ind,bars,factor,policy){const key=policy.id+"/"+factor,existing=backtestCache.get(ind);if(existing?.has(key))return existing.get(key);
  // The 5, 10 and 20 session windows share many identical issue dates.
  // Retain only the inputs needed to score each prefix across those horizons.
  const origins=new Map();
  const results={};for(const h of [5,10,20]){const bucket=()=>({eligible:0,gap:0,unresolved:0,touch:0,hold:0,reject:0,break:0,reclaim:0,followup:0});const out={windows:0,support:bucket(),resistance:bucket(),coverage:{eligible:0,terminal:0,path:0},byType:{},byTouches:{}};
   for(let end=60;end+h<=bars.length;end+=h){
    const future=bars.slice(end,end+h);
    if(!origins.has(end)){
     const past=bars.slice(0,end),asof=Date.parse(future[0].date+'T00:00:00Z');
     const indicators=E.indicators(past,asof),spot=past.at(-1).close;
     if(!indicators.quality?.ok||!num(indicators.atr)||indicators.atr<=0)continue;
     const levels=rankedLevels(indicators,past,spot,asof,factor,policy);
     origins.set(end,{levels,spot,atr:indicators.atr,profile:volProfile(past)});
    }
    const {levels,spot,atr,profile}=origins.get(end);
    out.windows++;
    // This close-to-close check uses actual calendar distance for each session window.
    const d=(Date.parse(future.at(-1).date)-Date.parse(bars[end-1].date))/86400000;
    const band=E.distribution(spot,profile,d)?.terminalBand;
    if(band){
     out.coverage.eligible++;
     const close=future.at(-1).close;
     if(close>=band.lower&&close<=band.upper)out.coverage.terminal++;
     if(future.every(b=>b.low>=band.lower&&b.high<=band.upper))out.coverage.path++;
    }
    for(const side of ['support','resistance']){const sup=side==='support';for(const [j,z] of (levels[side]||[]).entries()){
     const type=side+' / '+z.levelType+' / '+z.kind+' / '+z.tier,touchKey=side+' / '+(z.count>=4?'4+':String(z.count));const buckets=[out.byType[type]??=bucket(),out.byTouches[touchKey]??=bucket()];if(j===0)buckets.push(out[side]);
     const result=E.outcome(z,side,future,atr);
     for(const v of buckets){
      v.eligible++;
      if(!result||result.event==='untested')continue;
      if(result.event==='gap-through'){v.gap++;continue;}
      v.touch++;
      if(result.held)v.hold++;else v.break++;
      if(result.reclaimed)v.reclaim++;
      if(result.reaction===null)v.unresolved++;
      else {v.followup++;if(result.reaction)v.reject++;}
     }
    }}
   }results[h]=out;
  }const out={...results[10],horizons:results,historyBars:bars.length};const entries=existing||new Map();entries.set(key,out);backtestCache.set(ind,entries);return out;
 }
 // Offline research only: evaluate predeclared thresholds on supplied completed bars.
 E.validateStructuralHistory=function(bars,factor=.35,value=activePolicy){const policy=checkedPolicy(value);if(![.25,.35,.5,.75].includes(factor))throw Error('Unsupported research threshold');if(!Array.isArray(bars)||bars.length<65)throw Error('At least 65 completed bars required');const now=Date.parse(bars.at(-1).date+'T00:00:00Z')+86400000,ind=E.indicators(bars,now);if(!ind.quality?.ok)throw Error('Invalid history');return historicalCheck(ind,bars,factor,policy);};
 // The strict history contract remains unchanged (including the direct strike worker).
 // Structural-only recovery never bridges an uncorroborated price discontinuity.
 const verifiedIndicators=new WeakMap();
 const recentHistoryCache=new WeakMap();
 // Descriptive technical analysis must distinguish a market move from a possible
 // change of price units. These heuristics are not a corporate-action certificate.
 // The strict contract, direct strike engine and legacy expiry gate remain intact.
 function structuralHistoryReview(bars,now,ticker,feed,provenance,problem){
  if(problem!=='Large price discontinuity requires independent adjustment verification.')return null;
  const last=bars.at(-1)?.date,immutable=Object.isFrozen(bars)&&bars.every(Object.isFrozen);
  const memo=recentHistoryCache.get(bars);
  if(immutable&&memo?.last===last&&memo.ticker===ticker&&memo.feed===feed&&memo.provenance===provenance)return memo.result;
  let cut=0;
  const events=[],basis=bars[0].basisId??provenance?.basisId;
  // Full calendar, OHLCV and provenance checks have already run in historyProblem.
  // Explicitly check EVERY row's identity, even those beyond the first flagged gap.
  for(let i=0;i<bars.length;i++){
   const b=bars[i],prev=bars[i-1]?.close;
   if((b.symbol!=null&&b.symbol!==ticker)||(b.feed!=null&&b.feed!==feed)||
      (b.basisId??provenance?.basisId)!==basis||(provenance&&basis!==provenance.basisId))return null;
   if(!i||![b.open,b.close].some(x=>Math.abs(Math.log(x/prev))>=Math.log(1.2)-1e-12))continue;
   const ref=provenance?.corroboration?.[b.date];
   if(ref&&ref.previousClose===prev&&ref.open===b.open&&ref.close===b.close)continue;
   const gap=b.open/prev,terminal=b.close/prev,absGap=Math.abs(Math.log(gap));
   // Screen common fractional split ratios and exceptional overnight gaps.
   // A large intraday move from a normally opening price is not by itself a split.
   const splitLike=absGap>=Math.log(1.12)&&[1.2,1.25,4/3,1.5,5/3,2,2.5,3,4,5,10].some(r=>
    Math.abs(absGap-Math.log(r))<=.018);
   const suspect=splitLike||absGap>=Math.log(1.4)||Math.abs(Math.log(terminal))>=Math.log(1.6);
   events.push({date:b.date,openGap:gap-1,closeMove:terminal-1,suspect});
   if(suspect)cut=i+1;
  }
  if(!events.length)return null;
  // Never bridge a possible split or exceptional gap. The normal indicator
  // initialization minimum remains 60 completed sessions.
  const suffix=cut?bars.slice(cut):bars;
  const retained=events.filter(e=>e.date>=suffix[0]?.date);
  const result={bars:null,excluded:cut,events,retained,firstSession:suffix[0]?.date};
  if(suffix.length>=60){
   const check=E.historyProblem(suffix,now,ticker,feed,provenance);
   if(!check||(check==='Large price discontinuity requires independent adjustment verification.'&&retained.length&&!retained.some(e=>e.suspect))){
    result.bars=cut&&immutable?Object.freeze(suffix):suffix;
   }
  }
  if(immutable&&!provenance)recentHistoryCache.set(bars,{last,ticker,feed,provenance,result});
  return result;
 }
 function eventDescription(e){return e.date+' (open '+(e.openGap*100).toFixed(1)+'%, close '+(e.closeMove*100).toFixed(1)+'%)';}
 E.technicalSnapshot=function({ticker='',company='',bars=[],quote,historySource='',warnings=[],inputs={},fetchedAt=null,provenance=null}={},now=Date.now(),value=activePolicy){
  const policy=checkedPolicy(value);
  const dte=Number.isInteger(inputs.dte)&&inputs.dte>=1&&inputs.dte<=90?inputs.dte:null;
  const feed=String(historySource).match(/Alpaca (IEX|SIP)\b/i)?.[1]?.toUpperCase();
  const problem=E.historyProblem(bars,now,ticker,feed,provenance);
  const review=structuralHistoryReview(bars,now,ticker,feed,provenance,problem);
  const fallback=review?.bars?review:null;
  if(fallback)bars=fallback.bars;
  else if(problem)bars=[];
  // Derive indicators from the validated rows in this execution context.
  // Never trust a caller-supplied indicator object from another symbol or basis.
  const immutable=Object.isFrozen(bars)&&bars.every(Object.isFrozen);
  const ind=(immutable&&verifiedIndicators.get(bars))||E.indicators(bars,now);
  if(immutable)verifiedIndicators.set(bars,ind);
  quote=E.regularQuote(quote,ticker,now);
  const quality=E.assessQuality({ticker,bars,ind,quote,historySource,warnings},now),tech=quality.technical;
  const age=now-Date.parse(quote?.asOf),live=!!quote;
  const historyOK=(!problem||!!fallback)&&ind.quality?.ok&&num(ind.price)&&ind.price>0&&num(ind.atr)&&ind.atr>0;
  const basisOK=live&&historyOK&&num(quote.previousClose)&&quote.previousClose>0&&Math.abs(quote.previousClose-ind.price)<=Math.max(.02,ind.price*.015)&&Math.abs(quote.price-ind.price)<=3*ind.atr;
  const spot=historyOK?(basisOK?quote.price:ind.price):null;
  const {levels,pool:zonePool}=historyOK?E.structuralMap(ind,bars,spot,now):{levels:{},pool:{}};
  const v=historyOK?volProfile(bars):null;
  const status=!ticker?'Unavailable':!historyOK?'Poor':!!fallback||!basisOK||!provenance||age>60000||feed==='IEX'||tech.status!=='Good'||!levels.support?.length||!levels.resistance?.length||v?.ratio>2?'Limited':'Good';
  const reason=!ticker?'Select a stock.':!historyOK?(review?.events.length?'History withheld: possible split or exceptional gap '+eventDescription(review.events.filter(e=>e.suspect).at(-1)||review.events.at(-1))+'; fewer than 60 usable sessions or basis unresolved.':problem||'Insufficient validated completed Alpaca history.'):fallback?(fallback.retained.length?`Provisional technical data: ${fallback.retained.length} large move(s) not independently verified; ${bars.length} sessions used. Latest: ${eventDescription(fallback.retained.at(-1))}.${fallback.excluded?' '+fallback.excluded+' earlier rows excluded.':''}`:`Limited history: ${bars.length} completed sessions since ${fallback.firstSession}; ${fallback.excluded} earlier rows excluded after an unverified price discontinuity.`):!basisOK?'Historical close basis only; fresh consistent Finnhub price not established.':`Finnhub price / Alpaca ${feed} completed history; prior-close consistency passed.`;
  const liveHorizon=dte&&basisOK&&!fallback?E.expiryHorizon(now,dte):null;
  const closeHorizon=dte&&!basisOK&&historyOK&&!problem&&!fallback?E.completedStrikeHorizon(now,dte,bars.at(-1)?.date):null;
  const candidateHorizon=liveHorizon||closeHorizon;
  const horizon=candidateHorizon&&(inputs.expiration===undefined||inputs.expiration===candidateHorizon.expirationDate)?candidateHorizon:null;
  const quantitative=horizon?E.distribution(spot,v,closeHorizon?.modelDays??dte):null;
  const strikeBasis=quantitative?(closeHorizon?'completed-close':'live'):null;
  const relevance=quantitative?Object.fromEntries(['support','resistance'].map(side=>[side,(levels[side]||[]).map(z=>({tier:z.tier,distance:z.distance,expectedMoveRatio:z.distance/quantitative.expectedMove,withinBoundary:side==='support'?z.high>=quantitative.lower:z.low<=quantitative.upper,score:z.strength+3*Math.exp(-(bars.length-1-z.last)/Math.max(10,Math.min(90,dte*2)))-5*z.distance/quantitative.expectedMove})).sort((a,b)=>b.score-a.score).map((z,i)=>({...z,rank:i+1}))])):null;
  const diagnostics=historyOK?[`History: ${bars.length} completed sessions; ${fallback?.retained.length?'large moves provisional':'basic integrity checks passed'}.`,
   fallback?(fallback.retained.length?'Large market moves retained for descriptive technical analysis only; split adjustment not independently certified.':'Recent segment passed the strict history contract; earlier price basis remains unverified.'):provenance?'Split basis matched.':'Price basis screened for discontinuities. No independent split certificate.',
   feed==='IEX'?'IEX volume and price extremes may differ from consolidated data; cross-feed OHLC accuracy unverified.':'SIP history; independent OHLC accuracy unverified.',basisOK?`Prior-close difference: ${(Math.abs(quote.previousClose-ind.price)/ind.price*100).toFixed(3)}%; quote age ${Math.round(age/1000)}s.`:'Live quote basis not verified.',v?.ratio>1.5?'Volatility windows disagree materially; range is regime-sensitive.':'Volatility estimates are historical, not forward-calibrated.',ind.weeklyTrend!=='unknown'&&ind.trend!==ind.weeklyTrend?'Daily and weekly trend measures disagree; directional evidence is mixed.':'Trend measures are descriptive, not forecasts.']:[];
  const horizonReason=!dte?'Expiration analysis disabled; enter 1–90 calendar days.':fallback?'Expiration estimates withheld on limited or provisional history.':basisOK&&!horizon?'No verified exchange session on the selected date.':!quantitative?'Expiration analysis unavailable: valid expiration, volatility and fresh consistent regular-session price or latest completed close required.':strikeBasis==='completed-close'?'Historical-volatility reference from the latest completed close; not a live price or probability guarantee.':'Historical-volatility estimate, not implied volatility or a probability guarantee.';
  const metrics={};for(const k of ['rsi','atr','macd','signal','sma20','sma50','sma200','ema20','vol','price'])metrics[k]=historyOK&&num(ind[k])?ind[k]:null;metrics.trend=historyOK?ind.trend:null;metrics.weeklyTrend=historyOK?ind.weeklyTrend:null;metrics.trendContext=historyOK?trendContext(ind,bars,spot):null;metrics.vol=v?.baseline??null;metrics.support=levels.support?.[0]?.value??null;metrics.resistance=levels.resistance?.[0]?.value??null;
  const snapshot={matched:!!ticker,ticker,company,inputs:{dte},horizon,strikeBasis,
   ranges:{immediate:E.bracket(levels,spot,'Immediate'),intermediate:E.bracket(levels,spot,'Intermediate')},
   quote:basisOK?quote:null,spot,priceBasis:basisOK?'Live Finnhub price':'Completed daily close',reason,quantitative,relevance,canEvaluate:!!quantitative,historyFallback:fallback?{sessions:bars.length,excluded:fallback.excluded,firstSession:fallback.firstSession}:null,historyReview:review?.events??null,quality:{status,technical:{status,reasons:[reason,...diagnostics,...tech.reasons]},options:{status:!dte?'Unavailable':quantitative?'Limited':'Poor',reasons:[horizonReason]}},technical:{metrics,historySource,structuralLevels:{support:levels.support?.[0],resistance:levels.resistance?.[0]},rankedLevels:levels,dynamicReferences:historyOK?dynamicReferences(ind,bars,spot,levels):{},volatility:v?.baseline??null,volatilityMethod:v?'Adaptive variance blend of available 10/20/30/60-session sample volatility and EWMA (lambda .94); sqrt(252) annualization':null,volatilityProfile:v,volatilityRatio:v?.ratio??null,relativeVolume:historyOK&&bars.slice(-21,-1).length===20?(()=>{const avg=mean(bars.slice(-21,-1).map(b=>b.volume));return avg>0&&num(bars.at(-1).volume)?bars.at(-1).volume/avg:null;})():null,backtest:historyOK&&!fallback?.retained.length?historicalCheck(ind,bars,policy.params.cluster,policy):null},fetchedAt};
  // Only compact, selected strike rows cross the worker boundary.
  snapshot.strikes=E.strikeCandidates(snapshot,dte?zonePool:null);
  return snapshot;
 };

 E.rangeMarkers=function(r,side){if(!r||![r.low,r.high].every(num)||r.low<=0||r.high<r.low)return null;return{conservative:side==='put'?r.low:r.high,middle:(r.low+r.high)/2,aggressive:side==='put'?r.high:r.low};};

})(globalThis.DPV9);

/* Pure wheel price references. No chain, premium or assignment assumptions. */
(function(E){'use strict';
function dpStrikeCandidates(s,poolBySide=null){
 const empty=reason=>({put:[null,null,null],call:[null,null,null],reason});
 const valid=n=>Number.isFinite(n)&&n>0;
 const spot=s?.spot,atr=s?.technical?.metrics?.atr,dte=s?.inputs?.dte;
 if(!s?.matched||!valid(spot)||!valid(atr)||!['Good','Limited'].includes(s.quality?.status))return empty('Insufficient validated price or historical data.');
 const move=s.quantitative?.expectedMove;
 const completed=s.strikeBasis==='completed-close'&&s.canEvaluate===true&&Number.isInteger(s.horizon?.modelDays)&&s.horizon.modelDays>=1&&s.horizon.modelDays<=90;
 if(dte&&((!s.quote&&!completed)||!valid(move)))return empty('Expiration estimates unavailable; clear DTE for structural levels.');
 const buffer=Math.max(.15*atr,dte?.10*move:0);
 const ranked=Number.isInteger(dte)&&dte>=1&&dte<=90;
 const get=side=>{
  const put=side==='support',direction=put?-1:1,zones=poolBySide?.[side]||s.technical.rankedLevels?.[side]||[];
  const strict=[],secondary=[];
  const round=n=>(put?Math.floor(n*100+1e-8):Math.ceil(n*100-1e-8))/100;
  for(const z of zones){
   if(z.evidence?.match!=='matched'||!valid(z.low)||!valid(z.high)||z.low>z.high||(put?z.high>=spot:z.low<=spot))continue;
   const primary=['confirmed','retested','tentative'].includes(z.kind)&&!(z.kind==='tentative'&&z.levelType==='role-reversal');
   const fallback=z.kind==='candidate'&&z.levelType==='role-reversal'&&!!z.evidence.breakoutDate;
   if(!primary&&!fallback)continue;
   const edge=put?z.low:z.high,price=round(edge+direction*buffer),distance=direction*(price-spot);
   if(!valid(price)||!valid(distance)||(dte&&!ranked&&distance<.5*move))continue;
   const item={price,pct:(price/spot-1)*100,edge,low:z.low,high:z.high,tier:z.tier,kind:z.kind,strength:Number.isFinite(z.strength)?z.strength:0,stage:primary&&(!ranked||z.kind!=='tentative')?1:2};
   if(ranked&&distance<.5*move)item.insideHalfMove=true;
   (primary?strict:secondary).push(item);
  }
  const byDistance=(a,b)=>Math.abs(a.pct)-Math.abs(b.pct);
  const byEvidence=(a,b)=>a.stage-b.stage||b.strength-a.strength||byDistance(a,b);
  const distinct=rows=>{const map=new Map();for(const x of rows.sort(byEvidence))if(!map.has(x.price))map.set(x.price,x);return [...map.values()].sort(byDistance);};
  const primary=distinct(strict);
  const pool=primary.length>=3?primary:distinct([...primary,...secondary]);
  if(ranked){
   // DTE relevance bands are expected-move heuristics, NOT calibrated
   // probability constraints. Keep matched structure first within each band.
   // Preserve the existing volatility targets and outward cent rounding.
   const targets=[1.5,1,.5],bands=[[1.15,2.1],[.75,1.35],[.35,.85]];
   const minGap=Math.max(.01,.1*atr,.1*move),dist=x=>direction*(x.price-spot);
   const structural=distinct([...primary,...secondary]);
   const estimates=targets.map(multiplier=>{
    const price=round(spot+direction*move*multiplier);
    return {price,pct:(price/spot-1)*100,kind:'volatility-estimate',tier:'Historical volatility target',stage:4,multiplier};
   }).filter(x=>valid(x.price)&&valid(dist(x)));
   const options=distinct([...structural,...estimates].map(x=>({...x,strength:x.strength??0})));
   const eligible=(x,i)=>{const ratio=dist(x)/move;return ratio>=bands[i][0]-1e-8&&ratio<=bands[i][1]+.01/move+1e-8;};
   const perTier=bands.map((_,i)=>options.filter(x=>eligible(x,i)));
   // Prefer confirmed evidence in bounds, then separated coverage and
   // proximity to the existing risk targets. Never fabricate
   // a structural level or force an ineligible price to fill an empty slot.
   let best=[null,null,null],bestScore=null;
   const better=(a,b)=>{if(!b)return true;for(let i=0;i<a.length;i++)if(Math.abs(a[i]-b[i])>1e-9)return a[i]>b[i];return false;};
   const visit=(i,selected,lastDistance)=>{
    if(i===3){
     const filled=selected.filter(Boolean);
     const score=[filled.filter(x=>x.stage===1).length,filled.length,filled.filter(x=>x.stage<=2).length,
      -filled.filter(x=>x.stage<=2&&x.insideHalfMove).length,
      -selected.reduce((n,x,j)=>n+(x?Math.abs(dist(x)/move-targets[j]):0),0),filled.reduce((n,x)=>n+(x.strength||0),0)];
     if(better(score,bestScore)){bestScore=score;best=selected.slice();}return;
    }
    visit(i+1,[...selected,null],lastDistance);
    for(const x of perTier[i]){
     const distance=dist(x);
     if(distance<=lastDistance-minGap+1e-8)visit(i+1,[...selected,x],distance);
    }
   };
   visit(0,[],Infinity);return best;
  }
  // No expiration: retain the original structural-only behavior.
  if(!pool.length)return [null,null,null];
  if(pool.length===1){
   const x=pool[0],distance=Math.abs(x.price-spot),far=distance>=Math.max(3*atr,dte?2*move:0);
   return x.tier==='Major structural'||far?[x,null,null]:x.tier==='Immediate'?[null,null,x]:[null,x,null];
  }
  const near=pool[0],far=pool.at(-1);
  if(pool.length>=3){
   const inner=pool.slice(1,-1).sort(byEvidence);
   return [far,inner[0],near];
  }
  const midpoint=round((near.price+far.price)/2),minGap=Math.max(.01,.1*atr);
  const estimate=valid(midpoint)&&Math.abs(midpoint-near.price)>=minGap&&Math.abs(midpoint-far.price)>=minGap&&(!dte||Math.abs(midpoint-spot)>=.5*move)
   ?{price:midpoint,pct:(midpoint/spot-1)*100,kind:'estimated',tier:'Interpolated target',stage:3,anchors:[near.price,far.price]}:null;
  return [far,estimate,near];
 };
 return {put:get('support'),call:get('resistance'),reason:(s.quote?'Validated quote':'Historical close only')+' · '+(dte?dte+'D historical volatility '+(ranked?'ranking (puts and calls)':'filter'):'Structural levels only')+(s.quality.status==='Limited'?' · Limited data':'')};
}
E.strikeCandidates=dpStrikeCandidates;
})(globalThis.DPV9);
/* V1.0.4: actual listed strike metadata is availability evidence only. */
(function(E){'use strict';
 E.matchListed=function(s,listing){const none={status:'unverified',put:[],call:[]};if(!s?.matched||!listing?.complete||listing.ticker!==s.ticker||listing.expiration!==s.inputs?.expiration||listing.dte!==s.inputs?.dte||!Array.isArray(listing.strikes?.put)||!Array.isArray(listing.strikes?.call))return none;const out={status:listing.strikes.put.length||listing.strikes.call.length?'verified':'no-expiration',put:[],call:[]};for(const side of ['put','call']){const r=s[side];if(!r||!s.quote?.fresh||!s.canEvaluate)continue;out[side]=[...new Set(listing.strikes[side].filter(k=>Number.isFinite(k)&&k>=r.low&&k<=r.high))].sort((a,b)=>a-b);}return out;};
})(globalThis.DPV9);

/* Validated user preferences. */
(function(E){'use strict';
 const n=Number.isFinite,obj=x=>!!x&&typeof x==='object'&&!Array.isArray(x);
 E.optionPreferences=function(x){return obj(x)&&Number.isInteger(x.dte)&&x.dte>=1&&x.dte<=90&&n(x.minDelta)&&n(x.maxDelta)&&x.minDelta>=.01&&x.maxDelta<=.99&&x.minDelta<=x.maxDelta?{dte:x.dte,minDelta:x.minDelta,maxDelta:x.maxDelta}:null;};
})(globalThis.DPV9);
