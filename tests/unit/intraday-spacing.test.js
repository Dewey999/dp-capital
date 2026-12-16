const test=require('node:test');
const assert=require('node:assert/strict');
const {intradaySlots,slotAt}=require('../../assets/js/price-chart.js');
const rows=n=>Array.from({length:n},(_,i)=>({t:i*300000}));

test('early 1D candles stay compact and left-aligned even in expanded view',()=>{
 for(const width of [240,900,1800]){
  const g=intradaySlots(width,rows(4));
  assert.equal(g.step,56);
  assert.equal(g.width,24);
  assert.equal(g.left,0);
  assert.equal(slotAt(0,g),0);
  assert.equal(slotAt(width-1,g),-1);
  assert.equal(slotAt(g.left-1,g),-1);
  assert.equal(slotAt(g.left+4*g.step,g),-1);
 }
});
test('every bar can be selected on narrow and wide screens throughout the session',()=>{
 for(const width of [160,240,900,1800]){
  for(let n=1;n<=78;n++){
   const g=intradaySlots(width,rows(n));
   assert.ok(g.left>=-1e-9&&g.width<g.step);
   assert.ok(g.left+g.step*n<=width+1e-9);
   for(let i=0;i<n;i++)assert.equal(slotAt(g.left+(i+.5)*g.step,g),i);
   if(n===78)assert.ok(Math.abs(g.left)<1e-9);
  }
 }
});
test('missing five-minute intervals leave an empty slot',()=>{
 const bars=rows(4);bars.splice(1,1);
 const g=intradaySlots(900,bars);
 assert.deepEqual(g.positions,[0,2,3]);
 assert.equal(slotAt(g.left+1.5*g.step,g),-1);
 assert.equal(slotAt(g.left+2.5*g.step,g),1);
});
