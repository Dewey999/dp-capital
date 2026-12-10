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

