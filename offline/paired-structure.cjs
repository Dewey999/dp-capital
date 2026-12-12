'use strict';
// Use the exact validated paths from the paired replay, once per origin/horizon.
const fs=require('fs'), assert=require('assert/strict'), E=require('../v9-engine-refactor');
const cal=require('../assets/js/exchange-calendar');
const [file,folder]=process.argv.slice(2);
const stats={};
for(const {ticker,bars} of JSON.parse(fs.readFileSync(file))){
 let prior='',levels,atr,seen;
 for(const line of fs.readFileSync(folder+'/'+ticker+'.jsonl','utf8').trim().split('\n')){
  if(!line)continue;
  const f=JSON.parse(line);
  if(f.date<'2025'||![4,7].includes(f.dte))continue;
  if(prior!==f.date){
   prior=f.date; seen=new Set();
   const past=bars.slice(f.i+1-f.n,f.i+1),now=cal.closeTime(f.date),ind=E.indicators(past,now);
   levels=E.structuralMap(ind,past,f.spot,now).levels;atr=ind.atr;
   assert.equal(atr,f.atr);
   assert.deepEqual(['support','resistance'].map(s=>levels[s]?.[0]?.value??null),f.sr);
  }
  if(seen.has(f.dte))continue;
  seen.add(f.dte);
  const path=bars.slice(f.i+1,f.i+1+f.h);
  assert.equal(path.at(-1).close,f.terminal);
  for(const side of ['support','resistance']){
   const s=stats[side]??={missing:0,untested:0,gap:0,touch:0,held:0,reaction:0,unresolved:0};
   const zone=levels[side]?.[0];
   if(!zone){s.missing++;continue;}
   const o=E.outcome(zone,side,path,atr);
   if(o.event==='untested')s.untested++;
   else if(o.event==='gap-through')s.gap++;
   else {s.touch++;s.held+=+o.held;s.unresolved+=+(o.reaction===null);s.reaction+=+(o.reaction===true);}
  }
 }
}
console.log(JSON.stringify(stats,null,2));
