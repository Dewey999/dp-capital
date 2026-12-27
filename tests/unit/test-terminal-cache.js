const test=require('node:test'), assert=require('node:assert/strict');
const source=require('fs').readFileSync('assets/js/market-intelligence.js','utf8');
function fixture(){
 const code=source.slice(source.indexOf('const dpRecentDaily='),source.indexOf('async function retrieveMarket('));
 return new Function(code+';return {read:dpDailyEntry,save:dpRememberDaily,size:()=>dpRecentDaily.size}')();
}
const hist={ticker:'ONE',historySource:'Alpaca IEX daily',fetchedAt:new Date(1000).toISOString(),bars:[{close:2}],quote:{price:44}};
test('daily history never stores a quote, renews on read, or crosses scope or clock reversal',()=>{
 const c=fixture();
 c.read('a','ONE',1000);c.save('a',hist,'iex',1001);
 assert.equal(c.read('a','ONE',120999).quote,undefined);
 assert.equal(c.read('a','ONE',121000),null);
 c.save('a',hist,'iex',1001);assert.equal(c.read('a','ONE',1000),null);
 c.save('a',hist,'iex',1001);assert.equal(c.read('b','ONE',1002),null);
 c.save('a',hist,'iex',1003);assert.equal(c.size(),0);
});
test('LRU is bounded and rejects future, wrong feed, oversized and recovery data',()=>{
 const c=fixture();c.read('a','ONE',1000);
 for(const bad of [{bars:Array(1501)},{historySource:'Alpaca SIP'},{bars:[]},{mode:'shadow-history-v2'},{fetchedAt:'invalid'},{fetchedAt:new Date(5000).toISOString()}]){
  c.save('a',{...hist,...bad},'iex',1001);assert.equal(c.size(),0);
 }
 for(let i=0;i<12;i++)c.save('a',{...hist,ticker:String(i)},'iex',1001);
 c.read('a','0',1002);c.save('a',hist,'iex',1003);
 assert.equal(c.size(),12);assert.equal(c.read('a','1',1004),null);assert.equal(c.read('a','0',1004).ticker,'0');
});
test('worker swaps immutable datasets only while idle and terminates stale jobs',()=>{
 let workers=[];
 class Worker{constructor(){workers.push(this)}postMessage(m){this.message=m}terminate(){this.stopped=true}}
 const slice=(a,b)=>source.slice(source.indexOf(a),source.indexOf(b,source.indexOf(a)));
 const code='let dpAnalysisWorkerState;'+slice('function dpAnalysisStop','function dpWorkerQuoteCurrent')+
   slice('function dpAnalysisSend','function dpPaintSynchronous');
 const [submit,idle]=new Function('Worker','setTimeout',code+';return [dpAnalysisSubmit,()=>dpAnalysisWorkerState.busy=null]')(Worker,()=>0);
 const run=(ticker,gen=1)=>submit({uid:'a',gen,alpacaGen:1,input:{ticker,bars:[ticker]}});
 run('AAA');idle();run('BBB');assert.equal(workers.length,1);
 assert.deepEqual(workers[0].message.dataset.bars,['BBB']);
 run('CCC');assert.equal(workers[0].stopped,true);idle();run('DDD',2);
 assert.equal(workers.length,3);assert.equal(workers[1].stopped,true);
});
test('identical pending renders submit once and changed quotes queue the newest request',()=>{
 const code=source.slice(source.indexOf('function dpAnalysisSend'),source.indexOf('function dpPaintSynchronous'));
 const submit=new Function('Worker','setTimeout','let dpAnalysisWorkerState;'+code+';return job=>{dpAnalysisSubmit(job);return dpAnalysisWorkerState}')(class{postMessage(){}},()=>0);
 const bars=Object.freeze([]),run=price=>submit({uid:'a',gen:1,alpacaGen:1,now:1000,input:{ticker:'IREN',bars,quote:{price}}});
 const state=run(10);
 for(let i=0;i<99;i++)run(10);
 assert.equal(state.latest,state.busy);
 assert.equal(state.queued,null);
 run(11);run(12);
 assert.equal(state.queued.input.quote.price,12);
});
