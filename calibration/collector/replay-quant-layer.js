'use strict';
// Offline only. Run with a JSON file of [{ticker,bars:[{date,open,high,low,close,volume}]}].
// No cloud reads/writes, no credentials, no price/option API requests.
// Underlying daily-close proxies only, not exact expiry, premiums, assignment or P&L.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const q=require('../../quant-layer'),vm=require('node:vm'),{createRequire}=require('node:module');
// Isolated offline copy: omit nested historical S/R backtests, which are not
// inputs to strike selection or the quantitative layer. Never edit production.
const enginePath=path.resolve(__dirname,'../../v9-engine.js');
const source=fs.readFileSync(enginePath,'utf8'),needle='backtest:historyOK?historicalCheck(ind,bars):null';
assert.equal(source.split(needle).length,2,'Engine changed: review offline shortcut');
const env={TextEncoder,TextDecoder,console,module:{exports:{}},require:createRequire(enginePath)};
vm.runInNewContext(source.replace(needle,'backtest:null'),env,{filename:enginePath});
const engine=env.module.exports;
let verified=false;
const html=fs.readFileSync(path.resolve(__dirname,'../../index.html'),'utf8');
const candidates=new Function(html.match(/function dpStrikeCandidates\(s\)\{[\s\S]*?(?=\nfunction dpRenderStrikeLevels)/)[0]+';return dpStrikeCandidates')();
const DAY=86400000,days=[4,7,14,30],data=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
assert.ok(Array.isArray(data)&&data.length&&data.length<=200);
const names=new Set(),records=[];
// Retrospective date split; aggregate results were previously inspected, so this is not a blind holdout.
const split=Date.parse('2026-01-01T00:00:00Z');
const metric=()=>({n:0,brier:0,meanP:0,actual:0,bins:Array.from({length:10},()=>({n:0,sumP:0,sumY:0}))});
const add=(m,p,y)=>{m.n++;m.brier+=(p-y)**2;m.meanP+=p;m.actual+=y;const b=m.bins[Math.min(9,Math.floor(p*10))];b.n++;b.sumP+=p;b.sumY+=y;};
const report=Object.fromEntries(days.map(d=>[d,{windows:0,symbols:new Set(),historicalBand:0,garchBand:0,put:{historical:metric(),garch:metric()},call:{historical:metric(),garch:metric()}}]));
for(const item of data){
 const {ticker,bars}=item;
 assert.ok(typeof ticker==='string'&&/^[A-Z][A-Z0-9.-]{0,14}$/.test(ticker)&&!names.has(ticker)&&Array.isArray(bars)&&bars.length<=10000,'Invalid/duplicate ticker or history');names.add(ticker);
 assert.ok(bars.every((b,i)=>/^\d{4}-\d{2}-\d{2}$/.test(b.date)&&Number.isFinite(Date.parse(b.date))&&new Date(Date.parse(b.date)).toISOString().slice(0,10)===b.date&&(!i||bars[i-1].date<b.date)&&![0,6].includes(new Date(b.date).getUTCDay())&&[b.open,b.high,b.low,b.close,b.volume].every(Number.isFinite)&&b.low>0&&b.low<=Math.min(b.open,b.close)&&b.high>=Math.max(b.open,b.close)&&b.volume>=0),'Invalid bars');
 for(const dte of days){
  const row=report[dte];let evaluated=0;console.error('Replaying '+ticker+' '+dte+'D ...');
  for(let i=150;i<bars.length-1;){
   const start=i,cut=Date.parse(bars[i].date)+dte*DAY;let j=i+1;while(j<bars.length&&Date.parse(bars[j].date)<=cut)j++;
   if(j===bars.length)break;i=j; // no overlapping windows per symbol/horizon
   const prior=bars.slice(Math.max(0,start-750),start+1),future=bars.slice(start+1,j);
   if(!future.length||Date.parse(future.at(-1).date)<cut-3*DAY||future.some((b,k)=>Date.parse(b.date)-Date.parse(k?future[k-1].date:prior.at(-1).date)>4*DAY))continue;
   if(prior.some((b,k)=>k&&Date.parse(b.date)-Date.parse(prior[k-1].date)>4*DAY))continue;
   const now=Date.parse(prior.at(-1).date)+21*3600000,spot=prior.at(-1).close,ind=engine.indicators(prior,now);
   const input={ticker,bars:prior,ind,historySource:'Alpaca IEX daily',quote:{source:'Finnhub stock quote',price:spot,previousClose:spot,asOf:new Date(now).toISOString()},inputs:{dte}};
   const snap=engine.technicalSnapshot(input,now);
   if(!verified){
    const original=require(enginePath).technicalSnapshot(input,now);
    original.technical.backtest=null;
    assert.equal(JSON.stringify(snap),JSON.stringify(original),'Offline snapshot mismatch');
    verified=true;console.error('Verified offline shortcut against original engine snapshot.');
   }
   if(++evaluated%25===0)console.error('  '+ticker+' '+dte+'D: '+evaluated+' windows evaluated');
   const strikes=candidates(snap),base=q.snapshot(snap,strikes);
   if(!base)continue;
   const r=prior.slice(-251).map(b=>b.close);const fit=q.fitGarch(r.slice(1).map((v,k)=>Math.log(v/r[k])));
   // Fixed calendar-to-session approximation, never uses future observed session count for forecast.
   const gv=q.forecast(fit,Math.max(1,Math.round(dte*252/365))),band=q.band(spot,gv);
   if(!band)continue;
   const end=future.at(-1).close;row.windows++;row.symbols.add(ticker);
   row.historicalBand+=Number(end>=base.range.lower&&end<=base.range.upper);
   row.garchBand+=Number(end>=band.lower&&end<=band.upper);
   for(const side of ['put','call'])for(let k=0;k<3;k++){
    const price=strikes[side][k]?.price,p=base[side][k],g=q.terminalOTM(spot,price,gv,side);
    if(!Number.isFinite(p)||!Number.isFinite(g))continue;
    const y=Number(side==='put'?end>price:end<price);
    add(row[side].historical,p,y);add(row[side].garch,g,y);
    records.push({dte,side,tier:k,ticker,day:Date.parse(prior.at(-1).date),end:Date.parse(future.at(-1).date),p,g,y});
   }
  }
 }
}
assert.ok(verified,'No eligible snapshots; check history');
console.error('Replay complete.');
const finish=m=>({n:m.n,brier:m.n?m.brier/m.n:null,meanForecast:m.n?m.meanP/m.n:null,observed:m.n?m.actual/m.n:null,bins:m.bins.map((b,i)=>({bin:i,n:b.n,forecast:b.n?b.sumP/b.n:null,observed:b.n?b.sumY/b.n:null}))});
for(const r of Object.values(report)){
 r.symbols=r.symbols.size;
 r.historicalBand=r.windows?r.historicalBand/r.windows:null;r.garchBand=r.windows?r.garchBand/r.windows:null;
 for(const s of ['put','call'])for(const m of ['historical','garch'])r[s][m]=finish(r[s][m]);
}
const retrospective={};
for(const dte of days){
 retrospective[dte]={};
 for(const side of ['put','call']){
  const earlier=records.filter(r=>r.dte===dte&&r.side===side&&r.end<split),later=records.filter(r=>r.dte===dte&&r.side===side&&r.day>=split);
  const rates=[0,1,2].map(k=>{const a=earlier.filter(r=>r.tier===k);return a.length?(1+a.reduce((s,r)=>s+r.y,0))/(2+a.length):null;});
  const paired=later.filter(r=>rates[r.tier]!==null);
  const mean=fn=>paired.length?paired.reduce((s,r)=>s+fn(r),0)/paired.length:null;
  retrospective[dte][side]={development:earlier.length,evaluation:paired.length,baselineRates:rates,frequencyBrier:mean(r=>(rates[r.tier]-r.y)**2),historicalBrier:mean(r=>(r.p-r.y)**2),garchBrier:mean(r=>(r.g-r.y)**2),observed:mean(r=>r.y),historicalMean:mean(r=>r.p),garchMean:mean(r=>r.g)};
 }
}
console.log(JSON.stringify({protocol:'quant-offline-development-v1',note:'Descriptive IEX daily-close development replay only; synthetic quote is a close-basis proxy. Supply adjusted, complete history; nominal 68% bands not calibrated. Multiple strikes and symbols are correlated; do not treat counts as independent or promote from this report.',horizons:report,retrospective:{split:'2026-01-01',note:'Earlier outcomes completed before split; later predictions issued on/after split. Frequency baseline per side/DTE/tier fit on earlier outcomes only. Retrospective, not a reserved independent trial; no significance or release authority.',results:retrospective}},null,2));
