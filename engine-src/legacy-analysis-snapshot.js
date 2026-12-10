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

