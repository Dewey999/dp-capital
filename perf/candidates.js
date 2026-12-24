async kind=>{
 document.body.replaceChildren();
 const now=()=>performance.now(),start=now(),frame=()=>new Promise(r=>requestAnimationFrame(r));
 const res={kind},rows=Array.from({length:750},(_,i)=>({time:1609459200+i*86400,open:100,high:102,low:98,close:100+Math.sin(i),value:10000+i}));
 async function bench(key,n,fn){
   const a=res[key]=[];
   for(let i=0;i<n;i++){const t=now();await fn(i);a.push(now()-t)}
 }
 if(kind==='chart'){
   const L=await import('/node_modules/lightweight-charts/dist/lightweight-charts.standalone.production.mjs');
   const chart=L.createChart(document.body,{width:800,height:260});
   const candles=chart.addSeries(L.CandlestickSeries),vol=chart.addSeries(L.HistogramSeries,{priceScaleId:'volume'});
   vol.priceScale().applyOptions({scaleMargins:{top:.8,bottom:0}});
   for(const price of [99,101])candles.createPriceLine({price,color:'red',lineWidth:1});
   candles.setData(rows);vol.setData(rows);chart.timeScale().fitContent();await frame();await frame();
   res.init=now()-start;
   await bench('hover',120,async i=>{
    document.elementFromPoint(60+i,95).dispatchEvent(new MouseEvent('mousemove',{clientX:60+i,clientY:95,bubbles:true}));await frame();
   });
   await bench('quote',50,async i=>{candles.update({...rows.at(-1),close:100+i/100});await frame()});
   await bench('range',30,async i=>{chart.timeScale().setVisibleLogicalRange({from:i%2?200:500,to:749});await frame()});
   await bench('replace',30,async i=>{const r=rows.slice(i%2?-210:-60);candles.setData(r);vol.setData(r);await frame()});
   chart.remove();
 }else if(kind==='grid'){
   const P='/node_modules/@perspective-dev/';
   const {default:perspective}=await import(P+'client/dist/cdn/perspective.js');
   await import(P+'viewer/dist/cdn/perspective-viewer.js');await import(P+'viewer-datagrid/dist/cdn/perspective-viewer-datagrid.js');
   const v=document.createElement('perspective-viewer');v.style.cssText='width:440px;height:800px;display:block';document.body.append(v);
   const worker=await perspective.worker();
   const batch=i=>Array.from({length:25},(_,k)=>({symbol:'T'+k,price:100+k+i/100,change:i/100,pct:i/100}));
   const table=await worker.table(batch(0),{index:'symbol'});
   await v.load(table);await v.restore({plugin:'Datagrid'});await v.flush();res.init=now()-start;
   await bench('grid',60,async i=>{await table.update(batch(i));await v.flush()});
   if(await table.size()!==25)throw Error('unexpected row count');
   await v.delete();await table.delete();
 }else{
   const D=await import('/node_modules/duck.mjs'),base='/node_modules/@duckdb/duckdb-wasm/dist/';
   const db=new D.AsyncDuckDB(new D.VoidLogger(),new Worker(base+'duckdb-browser-mvp.worker.js'));
   await db.instantiate(base+'duckdb-mvp.wasm');const conn=await db.connect();
   await conn.query('create table prices as select i+10000 as volume from range(750) t(i)');res.init=now()-start;
   const check=x=>{if(Number(x)!==7780875)throw Error('sum parity')};
   await bench('wasm',120,async()=>check((await conn.query('select sum(volume) as total from prices')).get(0).total));
   await bench('native',120,()=>check(rows.reduce((s,b)=>s+b.value,0)));
   await conn.close();await db.terminate();
 }
 res.bytes=performance.getEntriesByType('resource').reduce((n,x)=>n+x.encodedBodySize,0);
 return res;
}
