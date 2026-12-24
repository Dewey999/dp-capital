// Accelerated handler test only. Session status and quote day are fixed by
// the same harness used for the production planner regressions.
const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path');
const src=fs.readFileSync('tests/unit/test-watchlist-live.js','utf8');
const harness=new Function('assert',src.slice(src.indexOf('function section('),src.indexOf('function planner('))+
 "const origin=Date.parse('2026-12-16T15:00Z');"+src.slice(src.indexOf('function socketHarness('),src.indexOf('const source=read('))+'return socketHarness;')(assert);
for(const root of [process.argv[2],'.']){
 const h=harness(fs.readFileSync(path.join(root,'assets/js/journal.js'),'utf8'));
 const heaps=[],start=performance.now();
 let writes=0, events=0;
 for(let hour=0;hour<8;hour++){
  for(let i=0;i<14400;i++){
   const p=100+((i+hour)%500)/100;
   h.trade(p);h.trade(p+1,h.now(),'T1');
   h.advance(10);h.trade(1,h.now()-350);
   h.advance(240);
   assert.equal(h.quotes.T0.price,p);assert.equal(h.quotes.T1.price,p+1);
  }
  writes+=h.writes.length;events+=h.notifications.length;
  h.writes.length=h.notifications.length=0;
  global.gc();heaps.push(process.memoryUsage().heapUsed);
 }
 console.log(root,JSON.stringify({writes,events,heaps,elapsedMs:performance.now()-start}));
}
