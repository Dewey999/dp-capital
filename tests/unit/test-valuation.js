const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const html=fs.readFileSync('index.html','utf8'),js=fs.readFileSync('assets/js/market-intelligence.js','utf8');
const code=js.slice(js.indexOf('const dpHeaderDelayMs='),js.indexOf('function dpUpcomingFor('))+js.split('// BEGIN display-only Finnhub valuation')[1].split('// END display-only Finnhub valuation.')[0].replace(/^.*\n/,'');
function fixture(){
 let now=1000,uid='one',gen=0,selected='AAA',ctx={ticker:selected,quote:null},busy=false,allowed=true;
 const nodes={},requests=[],timers=new Map();let seq=0,delay;
 const el=id=>nodes[id]??=( {hidden:false,textContent:'',title:''});
 const quote=(ticker='AAA',price=120)=>({symbol:ticker,price,source:'Finnhub stock quote',asOf:'2026-12-20T15:00:00Z'});
 const api=new Function('env',`const {$,txt,validTicker,sameUser,dpHasFinn,dpMarket,val,app,setTimeout,clearTimeout,Date}=env;
 let authorized=true,activeUid='one',dpCredentialGeneration=0,marketBusy=false,marketContext={ticker:'AAA',quote:null};
 ${code}
 return {paint(t,q){marketContext={ticker:t,quote:q};dpRenderValuation(t)}, setBusy(v){marketBusy=v},owner(v){activeUid=v},generation(v){dpCredentialGeneration=v}};`)({
 $:el,txt:(k,v)=>el(k).textContent=v,validTicker:t=>/^[A-Z]+$/.test(t),sameUser:()=>allowed,dpHasFinn:()=>allowed,
 dpMarket:(path,data,signal)=>new Promise((resolve,reject)=>requests.push({path,data,signal,resolve,reject})),val:()=>selected,app:{hidden:false},
 setTimeout:(fn,ms)=>{delay=ms;timers.set(++seq,fn);return seq;},clearTimeout:id=>timers.delete(id),Date:class extends Date{static now(){return now;}}
 });
 return {delay:()=>delay,nodes,requests,quote,api,el,select:(t,q=quote(t))=>{selected=t;api.paint(t,q)},advance:ms=>now+=ms,flush:()=>{for(const [id,fn] of [...timers]){timers.delete(id);void fn()}},allow:v=>allowed=v};
}
const tick=()=>new Promise(r=>setImmediate(r));
const data=(ticker='AAA')=>({ticker,source:'Finnhub',marketCapUsd:3.47e12,peTtm:32.5,peBasis:'peTTM',forwardEps:4});
test('four compact top-header cells: valuation, both ranges, then combined price and volume; no forward P/E',()=>{
 const refs=html.slice(html.indexOf('id="dpPriceRefs"'),html.indexOf('<div class="v122-tabs"'));
 const ids=['dpValuation','dpValCap','dpValTrailing','dpPrDayLabel','dpPrYearLabel','dpPrPrev','dpPrOpen','dpPrVol','dpPrAvg'];
 for(const [i,id] of ids.entries()){
   assert.equal(html.split('id="'+id+'"').length-1,1,id);
   assert.ok(refs.indexOf('id="'+id+'"')>=0,id);
   if(i)assert.ok(refs.indexOf('id="'+ids[i-1]+'"')<refs.indexOf('id="'+id+'"'),id);
 }
 assert.match(refs,/class="dp-pr-cell dp-pr-summary"/);
 assert.equal((refs.match(/class="dp-pr-cell(?: |")/g)||[]).length,4);
 assert.doesNotMatch(html,/id="dpValForward"|Forward P\/E/);
 assert.doesNotMatch(js,/dpValForward/);
 const scriptVersions=[...html.matchAll(/market-intelligence\.js\?v=([^"]+)/g)].map(m=>m[1]);
 assert.equal(scriptVersions.length,2);assert.equal(scriptVersions[0],scriptVersions[1]);
 assert.equal(html.split('price-chart.css?v=valuation-header-1').length-1,2);
 const css=fs.readFileSync('assets/css/price-chart.css','utf8');
 assert.match(css,/\.dp-pr-summary\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
});
test('overlaps pending history, one selected-symbol request; cache reuse on price changes',async()=>{
 const f=fixture();f.api.setBusy(true);f.select('AAA');assert.equal(f.requests.length,0);f.flush();assert.equal(f.requests.length,1);
 f.api.setBusy(false);f.select('AAA');f.select('AAA');assert.equal(f.el('dpValCap').textContent,'Loading…');f.flush();
 assert.equal(f.requests.length,1);assert.equal(f.requests[0].path,'finn-valuation');assert.deepEqual(f.requests[0].data,{target:'AAA'});
 f.requests[0].resolve(data());await tick();assert.equal(f.el('dpValCap').textContent,'$3.47T');assert.equal(f.el('dpValTrailing').textContent,'32.5×');
 f.select('AAA',f.quote('AAA',140));f.flush();assert.equal(f.el('dpValTrailing').textContent,'32.5×');assert.equal(f.requests.length,1);
});
test('obsolete symbol and account results cannot paint; mismatched and nonpositive values unavailable',async()=>{
 const f=fixture();f.select('AAA');f.flush();f.select('BBB');assert.equal(f.requests[0].signal.aborted,true);f.flush();
 f.requests[0].resolve(data());await tick();assert.equal(f.el('dpValCap').textContent,'Loading…');
 f.requests[1].resolve({...data('BBB'),marketCapUsd:-1,peTtm:0,forwardEps:null});await tick();
 assert.equal(f.el('dpValCap').textContent,'N/A');assert.equal(f.el('dpValTrailing').textContent,'N/A');
 f.select('CCC');f.flush();f.api.owner('two');f.select('CCC');f.flush();assert.equal(f.requests[2].signal.aborted,true);
 f.requests[2].resolve(data('CCC'));await tick();assert.equal(f.el('dpValCap').textContent,'Loading…');
 f.select('');assert.equal(f.el('dpValuation').hidden,true);
});
test('failed backend is negatively cached, retries after five minutes, sign-out clears',async()=>{
 const f=fixture();f.select('AAA');f.flush();f.requests[0].reject(Error('unavailable'));await tick();
 f.select('AAA');f.flush();assert.equal(f.requests.length,1);
 f.advance(300001);f.select('AAA');f.flush();assert.equal(f.requests.length,2);
 f.allow(false);f.select('AAA');assert.equal(f.requests[1].signal.aborted,true);
});
test('clock reversal invalidates valuation TTL; no stale P/E mislabeled as current',async()=>{
 const f=fixture();f.select('AAA');f.flush();f.requests[0].resolve(data());await tick();
 f.advance(-1);f.select('AAA');assert.equal(f.el('dpValTrailing').textContent,'Loading…');f.flush();assert.equal(f.requests.length,2);
 f.requests[1].resolve({...data(),peTtm:35});await tick();assert.equal(f.el('dpValTrailing').textContent,'35×');
});
test('partial valuation retries once while retaining cap',async()=>{
 const f=fixture();f.select('AAA');f.flush();
 f.requests[0].resolve({...data(),peTtm:null,retryable:true});await tick();
 f.advance(60001);f.flush();f.flush();
 assert.equal(f.requests.length,2);assert.equal(f.el('dpValCap').textContent,'$3.47T');
 f.requests[1].resolve(data());await tick();assert.equal(f.el('dpValTrailing').textContent,'32.5×');
});
test('short debounce only fetches the final selection and reuses unchanged snapshots',async()=>{
 const f=fixture();f.select('AAA');f.select('BBB');f.select('CCC');
 assert.equal(f.delay(),250);f.flush();
 assert.deepEqual(f.requests.map(r=>r.data.target),['CCC']);
 f.requests[0].resolve(data('CCC'));await tick();
 const cap=f.el('dpValCap');assert.equal(cap.textContent,'$3.47T');
 Object.freeze(cap);f.select('CCC');f.flush();assert.equal(f.requests.length,1);
});
test('late retry cannot revive an expired partial valuation',async()=>{
 const f=fixture();f.select('AAA');f.flush();
 f.requests[0].resolve({...data(),peTtm:null,retryable:true});await tick();
 f.advance(310000);f.select('AAA');f.flush();
 assert.equal(f.el('dpValCap').textContent,'Loading…');
 f.requests[1].reject(Error('offline'));await tick();
 assert.equal(f.el('dpValCap').textContent,'Loading…');
});
test('earnings panel follows the current header entry across refresh and day rollover',()=>{
 const body=js.slice(js.indexOf('function earnPaintUpcoming('),js.indexOf("  txt('earnQuarter'"));
 const read=new Function('dpUpcomingCache','day',`const dpHasFinn=()=>true,earnStock={ticker:'AAA'},dpUpcomingKey=t=>day+t;
 ${body}return event?.date;}return earnPaintUpcoming({upcoming:{date:'2027-01-01'}});`);
 const cache=new Map([['1AAA',{status:'ready',event:{date:'2027-01-12'}}]]);
 assert.equal(read(cache,1),'2027-01-12');
 cache.set('1AAA',{status:'loading'});assert.equal(read(cache,1),undefined);
 cache.set('1AAA',{status:'ready',event:{date:'2027-01-13'}});
 assert.equal(read(cache,1),'2027-01-13');assert.equal(read(cache,2),undefined);
});
test('valuation recovers without reloading and preserves rate-limit backoff',async()=>{
 for(const [httpStatus,delay] of [[503,5000],[429,60000]]){
  const f=fixture();f.select('AAA');f.flush();f.requests[0].reject({httpStatus});await tick();
  assert.equal(f.delay(),delay);f.advance(delay);f.flush();f.flush();
  assert.equal(f.requests.length,2);f.requests[1].resolve(data());await tick();
  assert.equal(f.el('dpValCap').textContent,'$3.47T');assert.equal(f.el('dpValTrailing').textContent,'32.5×');
 }
});
test('complementary partial responses retain the original cap only within its window',async()=>{
 const f=fixture();f.select('AAA');f.flush();
 f.requests[0].resolve({...data(),peTtm:null,retryable:true});await tick();
 f.advance(60000);f.flush();f.flush();
 f.requests[1].resolve({...data(),marketCapUsd:null,retryable:true});await tick();
 assert.equal(f.el('dpValCap').textContent,'$3.47T');assert.equal(f.el('dpValTrailing').textContent,'32.5×');
 f.advance(240001);f.select('AAA');assert.equal(f.el('dpValCap').textContent,'Loading…');
});
test('partial valuations recover after two failures without borrowing another stock’s values',async()=>{
 const f=fixture();f.select('WMT');f.flush();
 f.requests[0].reject({httpStatus:502,message:'Provider HTTP 429'});await tick();
 assert.equal(f.delay(),60000);
 f.advance(60000);f.flush();f.flush();
 f.requests[1].resolve({...data('WMT'),peTtm:null,retryable:true});await tick();
 assert.equal(f.el('dpValTrailing').textContent,'Loading…');
 f.select('AAPL');f.flush();f.requests[2].resolve({...data('AAPL'),peTtm:22});await tick();
 f.advance(60000);f.flush();assert.equal(f.requests.length,3);
 f.select('WMT');f.flush();assert.equal(f.requests[3].data.target,'WMT');
 assert.equal(f.el('dpValTrailing').textContent,'Loading…');
 f.requests[3].resolve(data('WMT'));await tick();
 assert.equal(f.el('dpValTrailing').textContent,'32.5×');
 f.select('AAPL');assert.equal(f.el('dpValTrailing').textContent,'22×');
});
test('local budget deferrals do not exhaust provider retries',async()=>{
 const f=fixture();f.select('KO');f.flush();
 for(let i=0;i<3;i++){
  f.requests[i].reject({retryAfterMs:7000});await tick();
  assert.equal(f.delay(),7000);f.advance(7000);f.flush();f.flush();
 }
 f.requests[3].resolve(data('KO'));await tick();
 assert.equal(f.el('dpValTrailing').textContent,'32.5×');
});
test('index funds cancel outstanding company valuations and keep stock caching intact',async()=>{
 const f=fixture();f.select('KO');f.flush();f.requests[0].resolve(data('KO'));await tick();
 f.select('WMT');f.flush();
 for(const symbol of ['SPY','QQQ']){
  f.select(symbol);f.flush();
  assert.equal(f.el('dpValuation').hidden,true);
  assert.equal(f.requests.length,2);
 }
 assert.equal(f.requests[1].signal.aborted,true);
 f.select('KO');assert.equal(f.el('dpValCap').textContent,'$3.47T');
});

test('provider quota errors wrapped in a gateway failure still wait a minute',async()=>{
 const f=fixture();f.select('XYZ');f.flush();
 f.requests[0].reject({httpStatus:502,message:'quota exceeded'});await tick();
 assert.equal(f.delay(),60000);
});
test('empty snapshots recover after a prolonged outage for each selected stock',async()=>{
 for(const ticker of ['COIN','AMZN','HOOD','WMT']){
  const f=fixture();f.select(ticker);f.flush();
  for(const [i,ms] of [60000,60000,300000].entries()){
   f.requests[i].resolve({ticker,source:'Finnhub',marketCapUsd:null,peTtm:null,retryable:true});
   await tick();assert.equal(f.delay(),ms);
   f.advance(ms-1);f.flush();assert.equal(f.delay(),1);
   f.advance(1);f.flush();f.flush();
  }
  assert.equal(f.requests.length,4);
  f.requests[3].resolve(data(ticker));await tick();
  assert.equal(f.el('dpValCap').textContent,'$3.47T');
  assert.equal(f.el('dpValTrailing').textContent,'32.5×');
 }
});
test('new quotes reprice both fields without fetching fundamentals again',async()=>{
 const f=fixture();
 f.advance(Date.parse(f.quote().asOf)-1000);
 f.select('AAA');f.flush();
 f.requests[0].resolve({...data(),sharesOutstanding:1e9,epsTtm:4});await tick();
 assert.equal(f.el('dpValCap').textContent,'$120B');
 assert.equal(f.el('dpValTrailing').textContent,'30×');
 f.select('AAA',f.quote('AAA',140));
 assert.equal(f.el('dpValCap').textContent,'$140B');
 assert.equal(f.el('dpValTrailing').textContent,'35×');
 for(const q of [f.quote('BBB'),{...f.quote(),asOf:'2020-01-01'},f.quote('AAA',0)]){
  f.select('AAA',q);
  assert.equal(f.el('dpValCap').textContent,'$3.47T');
  assert.equal(f.el('dpValTrailing').textContent,'32.5×');
 }
 assert.equal(f.requests.length,1);
});
test('header and valuation use the newest eligible watch trade without changing analytical quotes',()=>{
 const helper=js.slice(js.indexOf('function dpDisplayQuote('),js.indexOf('function dpValPaint('));
 const read=new Function('marketContext','watchPrice','getWatchSymbols','watchIsOn','dpValPositive',helper+';return t=>[dpDisplayQuote(t),dpQuoteValuation({ticker:t,sharesOutstanding:1e9,epsTtm:2})]');
 for(const t of ['AAA','ZZZZ','BRK.B']){
  const now=Date.now(),quote={price:110,asOf:new Date(now-1000).toISOString()};
  const row={price:108,updatedAt:now,prevClose:100,source:'Alpaca SIP · stream'};
  const view=read({ticker:t,quote},()=>row,()=>[t],()=>true,n=>Number.isFinite(n)&&n>0);
  const [q,v]=view(t);
  assert.equal(q.price,108);assert.equal(q.previousClose,100);assert.equal(q.source,row.source);
  assert.equal(v.marketCapUsd,108e9);assert.equal(v.peTtm,54);
  assert.equal(quote.price,110);assert.equal(view('OTHER')[0],null);
  row.cached=true;assert.equal(view(t)[0],quote);
  row.cached=false;row.updatedAt-=2000;assert.equal(view(t)[0],quote);
 }
});
test('a selected symbol keeps one stable status through a rate limit and recovers automatically',async()=>{
 const f=fixture();f.select('AAA');f.flush();
 f.requests[0].reject({httpStatus:429});await tick();
 for(let i=0;i<4;i++){
  f.advance(15000-1);f.select('AAA');
  assert.equal(f.el('dpValCap').textContent,'Loading…');
  assert.equal(f.el('dpValTrailing').textContent,'Loading…');
  assert.equal(f.requests.length,1);
 }
 f.advance(4);f.flush();f.flush();assert.equal(f.requests.length,2);
 f.requests[1].resolve(data());await tick();
 assert.equal(f.el('dpValCap').textContent,'$3.47T');
 assert.equal(f.el('dpValTrailing').textContent,'32.5×');
});
