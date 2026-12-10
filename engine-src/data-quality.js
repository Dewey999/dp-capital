/* V9.0.3: conservative, per-analysis data quality. A rating is not a trade signal.
   Regular-session time is an indicative weekday clock, not a verified exchange holiday calendar. */
(function(E){
 const rank={Good:0,Limited:1,Poor:2,Unavailable:3};
 const group=()=>({status:'Good',reasons:[]});
 function note(g,status,reason){if(rank[status]>rank[g.status])g.status=status;g.reasons.push(reason)}
 function stampAge(stamp,now){const t=Date.parse(stamp);return Number.isFinite(t)?(now-t)/60000:NaN}
 const sessionFmt=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',weekday:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}),weekdayFmt=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'});
 function session(now){const parts=Object.fromEntries(sessionFmt.formatToParts(now).map(x=>[x.type,x.value]));const mins=Number(parts.hour)*60+Number(parts.minute);return !['Sat','Sun'].includes(parts.weekday)&&mins>=570&&mins<960}
 function previousWeekday(now){const p=Object.fromEntries(weekdayFmt.formatToParts(now).map(x=>[x.type,x.value])),d=new Date(Date.UTC(+p.year,+p.month-1,+p.day));do{d.setUTCDate(d.getUTCDate()-1)}while([0,6].includes(d.getUTCDay()));return d.toISOString().slice(0,10)}
 E.assessQuality=function({ticker='',bars=[],ind,quote,chain,historySource='',warnings=[],optionError=''}={},now=Date.now()){
  const technical=group(),options=group();
  if(!ticker){note(technical,'Unavailable','Select a stock.');note(options,'Unavailable','Select a stock.');return{status:'Unavailable',technical,options}}
  const history=E.quality(bars,now);
  if(!bars.length)note(technical,'Unavailable','No matching completed daily history.');
  else if(history.ageDays==null||history.ageDays>7||history.maxGapDays>7)note(technical,'Poor',history.reason);
  else {
   if(!history.ok)note(technical,'Limited',history.reason+'; robust levels withheld.');
   else note(technical,'Good',`${bars.length} completed bars passed basic integrity and coverage checks.`);
   if(history.ageDays>3||bars.at(-1).date<previousWeekday(now))note(technical,'Limited','History predates the previous weekday or is more than three calendar days old; holidays and session coverage are not independently verified.');
   if(!ind||['rsi','atr','vol','macd','signal','sma50'].some(k=>!Number.isFinite(ind[k])))note(technical,'Limited','Some technical indicators are not ready.');
   if(ind?.quality?.ok&&(!ind.support?.length||!ind.resistance?.length))note(technical,'Limited','One or both technical zones are not established.');
   if(!/Alpaca/i.test(historySource)||/user CSV|demo|fictional/i.test(historySource))note(technical,'Limited','History source is unverified or imported.');
   else if(/\bIEX\b/i.test(historySource))note(technical,'Limited','IEX is a single-exchange feed, not consolidated market coverage.');
   else if(!/\bSIP\b/i.test(historySource))note(technical,'Limited','History feed coverage is not verified.');
  }
  const age=stampAge(quote?.asOf,now),quoteValid=Number.isFinite(quote?.price)&&quote.price>0&&Number.isFinite(age)&&age>=-1;
  if(!quoteValid)note(technical,quote?'Poor':'Limited',quote?'Invalid or future quote timestamp/price.':'No matching timestamped quote; historical analysis only.');
  else if(age>20){note(technical,age>5760||session(now)?'Poor':'Limited',`Last reported quote is ${Math.floor(age)} minutes old; not a fresh quote. Weekday regular-session check is indicative, not a holiday calendar.`)}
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

