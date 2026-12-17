const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const script=fs.readFileSync(path.join(__dirname,'../../assets/js/price-chart.js'),'utf8');
function fixture(){
 const noop=()=>{},elements={},writes=[];
 const button=type=>({dataset:{pcType:type},pressed:type==='candles',setAttribute(k,v){if(k==='aria-pressed')this.pressed=v==='true'}});
 const candles=button('candles'),line=button('line');
 const ctx=vm.createContext({authorized:true,savePref:(...args)=>writes.push(args),
  document:{addEventListener:noop,getElementById:id=>elements[id]??={getContext:()=>({}),getClientRects:()=>[],addEventListener:noop,querySelectorAll:s=>s==='[data-pc-type]'?[candles,line]:[]}},
  requestAnimationFrame:()=>{throw Error('Hidden chart should not schedule a paint')},Intl,Date});
 vm.runInContext(script,ctx);
 return {ctx,writes,candles,line};
}
test('chart restores synced type without a write or hidden chart repaint',()=>{
 const f=fixture();
 assert.equal(f.ctx.DPPriceChart.setType('line'),true);
 assert.equal(f.line.pressed,true);assert.equal(f.candles.pressed,false);
 assert.equal(f.ctx.DPPriceChart.setType('line'),false);
 assert.deepEqual(f.writes,[]);
 assert.equal(f.ctx.DPPriceChart.setType(undefined),true);
 assert.equal(f.candles.pressed,true);
 assert.equal(f.line.pressed,false);
 assert.deepEqual(f.writes,[]);
});
test('only a changed authenticated user selection persists a chart preference',()=>{
 const f=fixture();
 f.line.onclick();f.line.onclick();f.candles.onclick();
 assert.deepEqual(f.writes,[['priceChartType','line'],['priceChartType','candles']]);
 f.ctx.authorized=false;f.line.onclick();
 assert.equal(f.writes.length,2);
 const reloaded=fixture();reloaded.ctx.DPPriceChart.setType(f.writes[0][1]);
 assert.equal(reloaded.line.pressed,true);assert.deepEqual(reloaded.writes,[]);
});
