// Usage: node tests/benchmark_summaries.cjs /path/to/69f794d
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const roots = [path.resolve(process.argv[2]), path.resolve(__dirname, '..')];
const profiles = roots.map(root => require(path.join(root, 'v9-engine-refactor.js')).volatilityProfile);
const summaries = roots.map((root, index) => {
  const s = fs.readFileSync(path.join(root, 'assets/js/journal.js'), 'utf8');
  const section = (a,b) => s.slice(s.indexOf(a), s.indexOf(b,s.indexOf(a)));
  const code = section('function getClosePremium(', '/* ---------- accounts') +
    section('function summarizeTrades(', '/* Trading calendar');
  // Replay the old render's year filter and independent rolling scan.
  return new Function('rows','year','cutoff7','cutoff30',code + (index ?
    'return summarizeTrades(rows,year,cutoff7,cutoff30)' : `
    const trades = year === 'all' ? rows : rows.filter(t => t.date && t.date.startsWith(year));
    const result = summarizeTrades(trades);
    let p1w=0,p1m=0;
    for(const trade of rows) {
      if(!trade.date || trade.date<cutoff30) continue;
      const pnl=calculatePnL(trade);
      p1m+=pnl;
      if(trade.date>=cutoff7)p1w+=pnl;
    }
    return {...result,total:trades.length,p1w,p1m};`));
});
const bars = Array.from({length:501},(_,i)=>({close:100+Math.sin(i/5)*8}));
const trades = Array.from({length:10000},(_,i)=>({
  date:['2025-12-05','2025-12-28','2026-01-04','2026-01-02','2023-01-01',null][i%6],
  type:i%4?'Put':'Stock',stockPnL:i%9-4,premium:2,closePremium:i%5,contracts:2
}));
function check(fns,args) {
  assert.deepStrictEqual(fns[1](...args),fns[0](...args));
}
for(let n=0;n<=bars.length;n++)check(profiles,[bars.slice(0,n)]);
for(const year of ['all','2023','2025','2026','2027']){
  for(const n of [0,1,3,6,60,10000])check(summaries,[trades.slice(0,n),year,'2025-12-28','2025-12-05']);
}
console.log('502 profiles and 30 journal summaries match');
function measure(label,fns,args,count){
  const times=[[],[]];
  for(let round=0;round<13;round++){
    for(const i of round%2?[1,0]:[0,1]){
      const t=performance.now();
      for(let j=0;j<count;j++)fns[i](...args);
      if(round>=2)times[i].push(performance.now()-t);
    }
  }
  console.log(label,count,'calls, median ms (baseline, candidate)',times.map(t=>t.sort((a,b)=>a-b)[5].toFixed(2)));
}
measure('volatility',profiles,[bars],3000);
for(const year of ['all','2026'])measure(year,summaries,[trades,year,'2025-12-28','2025-12-05'],50);
