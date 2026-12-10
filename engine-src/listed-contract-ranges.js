/* Verified option-chain calculations. */
(function(E){
 E.contractRanges=(chain,ind,quote,now=Date.now())=>{const none={put:null,call:null,reason:'Unsure: verified, fresh option chain and underlying history required.'};if(!chain?.complete||chain.sessions==null||!ind?.quality?.ok||!quote||!Number.isFinite(quote.price)||!Number.isFinite(Date.parse(quote.asOf))||now-Date.parse(quote.asOf)>1200000||Date.parse(quote.asOf)>now+60000||!Number.isFinite(ind.atr)||ind.atr<=0||Math.abs(quote.price-ind.price)>3*ind.atr)return none;
 const support=ind.support.find(z=>z.high<quote.price),resistance=ind.resistance.find(z=>z.low>quote.price),buffer=ind.atr*Math.sqrt(Math.max(1,chain.sessions))*.25;
 const eligible=chain.contracts.filter(c=>Number.isFinite(c.strike)&&Number.isFinite(c.delta)&&Math.abs(c.delta)>=chain.minDelta&&Math.abs(c.delta)<=chain.maxDelta&&Number.isFinite(Date.parse(c.quoteAsOf))&&now-Date.parse(c.quoteAsOf)<=1200000&&Date.parse(c.quoteAsOf)<=now+60000);
 const range=(side,zone)=>{if(!zone)return null;const matches=eligible.filter(c=>c.side===side&&(side==='put'?c.delta<0&&c.strike<=Math.min(zone.low,quote.price-buffer):c.delta>0&&c.strike>=Math.max(zone.high,quote.price+buffer)));return matches.length?{low:Math.min(...matches.map(c=>c.strike)),high:Math.max(...matches.map(c=>c.strike)),contracts:matches}:null};return{put:range('put',support),call:range('call',resistance),reason:'Delta-filtered listed strikes beyond technical zones and volatility buffer. No guarantee of profitability.'};};
})(globalThis.DPV9);

