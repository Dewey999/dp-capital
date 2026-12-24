// Deterministic work counter at the actual dashboard -> chart boundary. No
// network, credentials or external packages. Counters are not wall timings.
'use strict';
const {readFileSync}=require('node:fs'), path=require('node:path'), vm=require('node:vm');
const assert=require('node:assert/strict');
async function replay(root=path.resolve(__dirname,'..')){
  const read=name=>readFileSync(path.join(root,'assets/js',name+'.js'),'utf8');
  const js=read('market-intelligence'), chart=read('price-chart');
  const fragment=js.slice(js.indexOf('function dpSyncPriceChart(s){'),js.indexOf('function dpPaintOptions(s){'));
  assert.ok(fragment.includes('function dpPresentationLevels(s){'));
  const now=Date.parse('2026-12-16T18:00:00Z'),day='2026-12-16',open=Date.parse(day+'T14:30:00Z');
  const bar=(date,i)=>({date,open:100+i/100,low:99+i/100,high:102+i/100,close:101+i/100,volume:i+1000});
  const rows=Array.from({length:750},(_,i)=>bar(new Date(now-(750-i)*86400000).toISOString().slice(0,10),i));
  const intraday=Array.from({length:12},(_,i)=>({...bar(day,i),time:open+i*300000}));
  const historical={support:[],resistance:[]}, estimated={tier:'Immediate',estimated:true,low:99,high:99};
  const snapshot={ticker:'AAA',technical:{rankedLevels:historical},estimatedReferences:{support:[estimated],resistance:[]}};
  const quote={price:110,previousClose:109,asOf:new Date(now).toISOString()};
  const counts={draws:0,rangeScans12:0,dateCutoffs:0,providerCalls:0};
  const noop=()=>{},el=new Map(),period={dataset:{pcPeriod:'1Y'},pressed:'false',getAttribute(){return this.pressed;},setAttribute(_,v){this.pressed=v;}};
  const ctx=new Proxy({clearRect(){counts.draws++;},measureText:()=>({width:30})},{get:(o,k)=>o[k]||noop});
  function $(id){if(!el.has(id))el.set(id,{id,dataset:{},style:{setProperty:noop,removeProperty:noop},classList:{remove:noop,contains:()=>false},addEventListener:noop,setAttribute:noop,
      getClientRects:()=>[{}],getContext:()=>ctx,querySelectorAll:s=>s==='[data-pc-period]'?[period]:[],clientWidth:800,clientHeight:240});
    return el.get(id);}
  let cb=null,target='AAA',clock=now,requestRows=intraday;
  const rootJs=vm.createContext({document:{getElementById:$,addEventListener:noop,hidden:false},getComputedStyle:()=>({getPropertyValue:()=>''}),requestAnimationFrame:f=>(cb=f,1),setTimeout:()=>0,clearTimeout:noop,AbortController,Intl,
    Date:class extends Date{static now(){return clock} static parse(v){if(String(v).endsWith('T00:00:00Z'))counts.dateCutoffs++;return Date.parse(v);}},
    __countRange:r=>{if(r.length===12&&r[0]?.time!==undefined)counts.rangeScans12++;},
    dpExchange:{state:t=>({day:new Date(t).toISOString().slice(0,10),market:'regular'}),hours:d=>({open:Date.parse(d+'T14:30Z'),close:Date.parse(d+'T21:00Z')})},
    authorized:true,researchUid:'demo',activeUid:'demo',historyTicker:target,marketContext:{ticker:target,quote},dpLastPainted:null,dpCredentialGeneration:1,dpAlpacaGeneration:1,dpHasKeys:()=>true,dpCredentials:()=>({feed:'iex'}),val:()=>target,bars:rows,
    dpMarket:async()=>{counts.providerCalls++;return {ticker:target,bars:requestRows,day:new Date(clock).toISOString().slice(0,10)}}});
  rootJs.window=rootJs;
  vm.runInContext(chart.replace('function range(rows){','function range(rows){__countRange(rows);'),rootJs);
  vm.runInContext(fragment,rootJs);
  const frame=()=>{const f=cb;cb=null;if(f)f();};
  const tick=()=>new Promise(setImmediate);
  // Set a real chart historical control via the installed onclick callback.
  period.onclick();frame();
  rootJs.dpSyncPriceChart(snapshot);await tick();frame();
  const cold={...counts};
  const out=()=>Object.fromEntries(['dpPcReadout','dpPrPrev','dpPrOpen','dpPrDayHigh','dpPrDayLow','dpPrVol','dpPrYearHigh','dpPrAvg','v113SupportDistance'].map(id=>[id,$(id).textContent]));
  const readouts=[out()];
  for(let i=0;i<60;i++){
    rootJs.marketContext.quote={...quote,price:110+i/100};
    rootJs.dpSyncPriceChart(snapshot);frame();
  }
  const repeat=Object.fromEntries(Object.keys(counts).map(k=>[k,counts[k]-cold[k]]));
  readouts.push(out());
  const changed={...snapshot,estimatedReferences:{support:[{...estimated,low:75,high:75}],resistance:[]}};
  const oldDraw=counts.draws;rootJs.dpSyncPriceChart(changed);frame();
  assert.equal(counts.draws-oldDraw,1,'changed snapshot must render');
  assert.notEqual(readouts.at(-1).v113SupportDistance,$('v113SupportDistance').textContent,'revised levels must reach DOM');
  readouts.push(out());
  // New provider bars for the same symbol change its daily range and volume.
  clock+=61000;requestRows=[{...bar(day,0),time:open,high:125,volume:900}];
  rootJs.dpSyncPriceChart(changed);await tick();frame();
  assert.equal($('dpPrDayHigh').textContent,'$125.00');assert.equal($('dpPrVol').textContent,'900');
  // Missing history on new symbol, and then new account, must not reveal prior ranges.
  readouts.push(out());target='BBB';rootJs.marketContext={ticker:target,quote};rootJs.historyTicker=target;rootJs.bars=[];requestRows=[];
  rootJs.dpSyncPriceChart(null);await tick();frame();assert.equal($('dpPrDayHigh').textContent,'—');
  readouts.push(out());rootJs.activeUid='other';rootJs.researchUid='other';rootJs.dpSyncPriceChart(null);await tick();frame();
  assert.equal($('dpPrDayHigh').textContent,'—');assert.equal($('dpPrYearHigh').textContent,'—');
  readouts.push(out());return {cold,repeat,readouts};
}
module.exports={replay};
if(require.main===module)replay(process.argv[2]).then(x=>console.log(JSON.stringify(x,null,2))).catch(e=>{console.error(e);process.exitCode=1;});
