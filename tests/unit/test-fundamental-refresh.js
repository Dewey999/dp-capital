const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const src=fs.readFileSync('assets/js/market-intelligence.js','utf8');
const block=(start,end)=>src.slice(src.indexOf(start),src.indexOf(end,src.indexOf(start)));
const code=[
 block('function dpUpcomingKey(','function dpRenderHeaderEarnings('),
 block('function fiFresh(','function fiSourcePin('),
 block('function earnCurrent(','function fiKpi('),
 block('async function earnFetch(','function fiConsensusSource(')
].join('\n');
const flush=()=>new Promise(r=>setImmediate(r));
function fixture(){
 let now=10000,day='2026-12-21',uid='A',gen=0,ticker='NVDA',finn=true,busy=false,allowed=true;
 const timers=new Map(),listeners=new Map(),jobs=[],renders=[],fiJobs=[];let seq=0;
 const marketPage={hidden:false},app={hidden:false,querySelector:()=>marketPage},document={hidden:false,addEventListener:(name,fn)=>listeners.set(name,fn)},earnPanel={hidden:false};
 const env={Date:class extends Date{static now(){return now}},app,document,earnPanel,v909NYDay:()=>day,validTicker:v=>!!v,sameUser:()=>allowed,dpHasFinn:()=>finn,val:()=>ticker,
 dpMarket:(path,target,signal)=>new Promise((resolve,reject)=>jobs.push({path,target,signal,resolve,reject})),
 dpApi:(path,{body,signal})=>new Promise((resolve,reject)=>jobs.push({path,target:JSON.parse(body),signal,resolve,reject})),
 setTimeout:fn=>{timers.set(++seq,fn);return seq;},clearTimeout:id=>timers.delete(id)};
 const api=new Function('env','renders','fiJobs',`
 const {Date,app,document,earnPanel,v909NYDay,validTicker,sameUser,dpHasFinn,val,dpMarket,dpApi,setTimeout,clearTimeout}=env;
 let activeUid='A',dpCredentialGeneration=0,earnStock={ticker:'NVDA'},authorized=true,marketBusy=false,fiEnabled=true;
 let earnRefreshTimer=null,earnLastAttempt=null,fiLastAttempt=null,earnFlight,earnData,earnDataKey='',fiFlight=null,dpUpcomingCache;
 const earnCache=new Map(),FI_AUTO_SUCCESS_MS=1800000,FI_AUTO_RECOVERY_MS=300000;
 function fiCurrent(){return JSON.stringify([activeUid,dpCredentialGeneration,earnStock?.ticker]);}
 function fiFetch(){const key=fiCurrent();fiJobs.push(key);fiLastAttempt={key,at:Date.now(),ok:true};}
 function earnRender(loading,partial){renders.push({loading,partial,key:earnDataKey,data:{...earnData}});}
 ${code}
 return {start:earnAutoRefresh,schedule:earnScheduleAutoRefresh,stop:earnStopAutoRefresh,earn:dpUpcomingFor,receipt:(...a)=>fiAttemptReceipt(...a),state:()=>({earnFlight,earnLastAttempt,fiLastAttempt,earnDataKey,earnData,earnCache}),setScope(u,g,t){activeUid=u;dpCredentialGeneration=g;earnStock={ticker:t}},setBusy(v){marketBusy=v},setFI(v){fiEnabled=v},failFI(){fiLastAttempt={key:fiCurrent(),at:Date.now(),ok:false}},disable(){authorized=false},setFiFlight(){fiFlight={key:fiCurrent()}}};
 `)(env,renders,fiJobs);
 return {api,jobs,renders,fiJobs,timers,app,marketPage,document,earnPanel,advance:ms=>now+=ms,day:v=>day=v,scope:(u,g,t)=>{ticker=t;api.setScope(u,g,t);},visibility:v=>{document.hidden=v;listeners.get('visibilitychange')()},allow:v=>allowed=v,runTimer:()=>{const [id,fn]=timers.entries().next().value||[];if(fn){timers.delete(id);fn();}},settle({fail='',event='2026-12-21',eps=1.2}={}){for(const job of jobs.filter(j=>!j.done)){job.done=true;if(job.path===fail){job.reject(Error('provider unavailable'));continue;}if(job.path==='sec-financials'){job.resolve({ok:true,json:async()=>({ticker:job.target.target,metrics:{}})});continue;}if(job.path==='finn-earnings'){job.resolve({ticker:job.target.target,from:job.target.from,to:job.target.to,events:[{date:event,estimates:{dilutedEps:eps}}]});continue;}job.resolve({periods:[]});}}};
}
test('only explicit visible popup schedules; one timer; hidden, closed, busy and unauthorized are silent',()=>{
 const f=fixture();f.earnPanel.hidden=true;f.api.schedule();f.api.start();assert.equal(f.timers.size,0);assert.equal(f.jobs.length,0);
 f.earnPanel.hidden=false;f.api.setBusy(true);f.api.schedule();f.api.schedule();assert.equal(f.timers.size,1);f.runTimer();assert.equal(f.jobs.length,0);assert.equal(f.timers.size,1);
 f.visibility(true);assert.equal(f.timers.size,0);f.api.start();assert.equal(f.jobs.length,0);
 f.api.disable();f.visibility(false);assert.equal(f.jobs.length,0);f.api.stop();
});
test('same ticker complete TTL, exact expiry, shared upcoming dedup and refreshed EPS estimate',async()=>{
 const f=fixture();f.api.start();f.api.start();await flush();assert.equal(f.jobs.length,2);assert.equal(f.fiJobs.length,1);
 assert.ok(!f.jobs.some(j=>j.path==='sec-financials'));const entry=f.api.earn('NVDA');assert.equal(f.api.earn('NVDA'),entry);f.settle();await flush();
 assert.equal(f.api.state().earnData.upcoming.estimates.dilutedEps,1.2);f.advance(1799999);f.api.start();assert.equal(f.jobs.length,2);
 f.advance(1);f.api.start();await flush();assert.equal(f.jobs.length,4);assert.equal(f.fiJobs.length,2);f.settle({eps:1.5});await flush();assert.equal(f.api.state().earnData.upcoming.estimates.dilutedEps,1.5);
});
test('partial failures recover at five minute cadence; successful upcoming cache stays shared',async()=>{
 const f=fixture();f.api.start();await flush();f.settle({fail:'finn-eps-history'});await flush();f.api.failFI();assert.equal(f.api.state().earnLastAttempt.ok,false);
 f.advance(299999);f.api.start();assert.equal(f.jobs.length,2);assert.equal(f.fiJobs.length,1);
 f.advance(1);f.api.start();await flush();assert.equal(f.jobs.length,3);assert.equal(f.fiJobs.length,2);f.settle();await flush();assert.equal(f.api.state().earnLastAttempt.ok,true);
});
test('New York day rollover replaces upcoming event and stale in-flight account/ticker cannot commit',async()=>{
 const f=fixture();f.api.start();await flush();f.day('2026-12-22');f.api.start();await flush();assert.equal(f.jobs.length,4);
 assert.ok(f.jobs.find(j=>j.path==='finn-eps-history').signal.aborted);assert.equal(f.jobs.filter(j=>j.path==='finn-earnings').at(-1).target.from,'2026-12-22');
 f.scope('B',1,'TSLA');f.api.start();await flush();assert.equal(f.jobs.length,6);f.settle({event:'2026-12-25',eps:2});await flush();
 assert.match(f.api.state().earnDataKey,/TSLA/);assert.equal(f.api.state().earnData.upcoming.estimates.dilutedEps,2);assert.equal(f.api.state().earnCache.size,1);
});
test('wall clock reversal invalidates complete cache and malformed calendar is error-cached',async()=>{
 const f=fixture();f.api.start();await flush();const calendar=f.jobs.find(j=>j.path==='finn-earnings');calendar.done=true;calendar.resolve({ticker:'NVDA',from:calendar.target.from,to:calendar.target.to});f.settle();await flush();assert.equal(f.api.state().earnLastAttempt.ok,false);
 f.advance(-1);f.api.start();await flush();assert.equal(f.jobs.length,4);f.settle();await flush();
});
test('no automatic detailed SEC work unless explicitly enabled, and active FI flight deduplicates',async()=>{
 const f=fixture();f.api.setFI(false);f.api.start();await flush();assert.ok(f.jobs.some(j=>j.path==="sec-financials"));f.settle();await flush();assert.equal(f.fiJobs.length,0);
 f.api.setFI(true);f.api.setFiFlight();f.api.start();assert.equal(f.fiJobs.length,0);
});

test('mixed cached/new core and filing cannot extend age of oldest proof',()=>{
 const f=fixture(),api=f.api;
 assert.deepEqual(api.receipt('K',true,{core:{at:1000},filings:{at:9000}},10000),{key:'K',at:1000,ok:true});
 assert.deepEqual(api.receipt('K',false,{core:{at:1000},filings:{at:9000}},10000),{key:'K',at:10000,ok:false});
 assert.deepEqual(api.receipt('K',true,{core:{at:1000}},10000),{key:'K',at:10000,ok:false});
});
test('malformed history cannot be success-cached for 30 minutes',async()=>{
 const f=fixture();f.api.start();await flush();const history=f.jobs.find(j=>j.path==='finn-eps-history');history.done=true;history.resolve({ticker:'NVDA'});f.settle();await flush();assert.equal(f.api.state().earnLastAttempt.ok,false);
 f.advance(300000);f.api.start();await flush();assert.equal(f.jobs.length,3);f.settle();await flush();assert.equal(f.api.state().earnLastAttempt.ok,true);
});

test('market ancestor hidden suppresses and stops scheduling, returning resumes',async()=>{
 const f=fixture();f.api.schedule();assert.equal(f.timers.size,1);
 f.marketPage.hidden=true;f.runTimer();assert.equal(f.timers.size,0);assert.equal(f.jobs.length,0);
 f.marketPage.hidden=false;f.api.start();f.api.schedule();await flush();assert.equal(f.jobs.length,2);assert.equal(f.timers.size,1);f.settle();await flush();
 assert.match(src,/if\(fiReady\)earnStopAutoRefresh\(\);/);
 assert.match(src,/scheduleEarningsLayout\(\);if\(fiReady\)\{earnAutoRefresh\(\);earnScheduleAutoRefresh\(\);\}/);
});
test('upcoming bounds transient retries, backs off and respects rate limits',async()=>{
 for(const [httpStatus,delay] of [[503,5000],[429,60000],[403,300000]]){
  const f=fixture(),first=f.api.earn('NVDA');await flush();
  f.jobs[0].reject({httpStatus});await assert.rejects(first.promise);
  f.advance(delay-1);assert.equal(f.api.earn('NVDA'),first);
  f.advance(1);const next=f.api.earn('NVDA');await flush();
  assert.equal(f.jobs.length,2);f.jobs[1].reject({httpStatus});await assert.rejects(next.promise);
  if(httpStatus===403){f.advance(299999);assert.equal(f.api.earn('NVDA'),next);continue;}
  f.advance(59999);assert.equal(f.api.earn('NVDA'),next);
  f.advance(1);const last=f.api.earn('NVDA');await flush();
  f.jobs[2].reject({httpStatus});await assert.rejects(last.promise);
  f.advance(299999);assert.equal(f.api.earn('NVDA'),last);
 }
});
test('rapid header changes fetch only settled symbols and reuse in-flight and cached dates',async()=>{
 const nodes={},timers=new Map(),jobs=[];let seq=0;
 const el=id=>nodes[id]??={dataset:{}};
 const make=new Function('$','setTimeout','clearTimeout','dpMarket',`
 let activeUid='one',dpCredentialGeneration=0,authorized=true,dpUpcomingReady=true,dpUpcomingCache,selected;
 const sameUser=()=>true,dpHasFinn=()=>true,v909NYDay=()=>'2026-12-21',fiReady=false,
 val=()=>selected,txt=(id,v)=>$(id).textContent=v,earnDate=d=>d,earnTiming={};
 ${block('function dpUpcomingKey(','function dpHighlightSelectedTicker(')}
 return {select(t){selected=t;dpRenderHeaderEarnings(t)},change(){dpCredentialGeneration++}};
 `);
 const api=make(el,(fn,ms)=>{assert.equal(ms,250);timers.set(++seq,fn);return seq},id=>timers.delete(id),
 (path,data)=>new Promise(resolve=>jobs.push({data,resolve})));
 const fire=async()=>{for(const [id,fn] of [...timers]){timers.delete(id);fn()}await flush()};
 const finish=async(i,date)=>{const {data,resolve}=jobs[i];resolve({...data,ticker:data.target,events:[{date}]});await flush()};
 for(let i=0;i<20;i++)api.select('T'+i);
 api.select('AAA');api.select('AAA');assert.equal(timers.size,1);await fire();
 assert.deepEqual(jobs.map(j=>j.data.target),['AAA']);
 api.select('BBB');await fire();api.select('AAA');await fire();
 assert.equal(jobs.length,2);await finish(1,'2027-01-02');
 assert.equal(el('dpHeaderEarnDate').textContent,'—');
 await finish(0,'2027-01-04');assert.equal(el('dpHeaderEarnDate').textContent,'2027-01-04');
 api.select('BBB');assert.equal(el('dpHeaderEarnDate').textContent,'2027-01-02');
 api.select('CCC');api.change();await fire();assert.equal(jobs.length,2);
 api.select('DDD');api.select('');await fire();assert.equal(jobs.length,2);
});
test('selected earnings retry without a workspace refresh and cancel on switch',async()=>{
 const nodes={},timers=new Map(),calls=[];let now=1000;
 const select=new Function('$','Date','setTimeout','clearTimeout','dpMarket',`
 let activeUid='one',dpCredentialGeneration=0,authorized=true,dpUpcomingReady=true,dpUpcomingCache,selected;
 const app={},document={},sameUser=()=>true,dpHasFinn=()=>true,v909NYDay=()=>'2026-12-21',fiReady=false,
 val=()=>selected,txt=(id,v)=>$(id).textContent=v,earnDate=d=>d,earnTiming={};
 ${block('function dpUpcomingKey(','function dpHighlightSelectedTicker(')}
 return t=>{selected=t;dpRenderHeaderEarnings(t)};
 `)(id=>nodes[id]??={dataset:{}},class extends Date{static now(){return now}},
 (fn,ms)=>{timers.set(fn,ms);return fn},fn=>timers.delete(fn),async(path,data)=>{
 calls.push(data.target);
 if(data.target==='AMZN'){
  if(calls.filter(t=>t==='AMZN').length<=3)throw {httpStatus:503};
 }else if(calls.length!==2)throw {httpStatus:429};
 return {...data,ticker:data.target,events:[{date:'2027-01-05'}]};
 });
 async function fire(ms){
  assert.equal(timers.size,1);const [[fn,delay]]=timers;assert.equal(delay,ms);
  timers.delete(fn);now+=delay;fn();await flush();
 }
 select('SOFI');await fire(250);await fire(60000);
 assert.equal(nodes.dpHeaderEarnDate.textContent,'2027-01-05');
 select('COIN');await fire(250);select('NVDA');await fire(250);
 assert.deepEqual(calls,['SOFI','SOFI','COIN','NVDA']);
 select('AMZN');
 for(const delay of [250,5000,60000,300000])await fire(delay);
 assert.equal(nodes.dpHeaderEarnDate.textContent,'2027-01-05');
 assert.equal(timers.size,0);
});
test('rolling Finnhub budget reserves selected capacity and expires costs in order',()=>{
 const journal=fs.readFileSync('assets/js/journal.js','utf8');
 const make=new Function('v106PollSpend','quoteRetryAt',journal.slice(journal.indexOf('let dpFinnConservativeUntil='),journal.indexOf('async function dpMarket('))+'return dpFinnReserve');
 const reserve=make(Array(44).fill(1000),0);
 assert.equal(reserve('finn-crypto',false,2000),59000);
 assert.equal(reserve('finn-earnings',false,2000),59000);
 for(let i=0;i<3;i++){
  assert.equal(reserve('finn-earnings',true,2000),0);
  assert.equal(reserve('finn-valuation',true,2000),0);
 }
 assert.equal(reserve('finn-search',false,2000),59000);
 assert.equal(reserve('finn-earnings',true,2000),0);
 assert.equal(reserve('finn-earnings',true,2000),59000);
 assert.equal(reserve('finn-earnings',true,61000),0);
 assert.equal(make([],5000)('finn-earnings',true,3000),2000);
});
test('autocomplete resumes after local cooldown and cancels superseded input',async()=>{
 const journal=fs.readFileSync('assets/js/journal.js','utf8');
 const run=new Function('signal','dpFinnReserve','setTimeout',`return (async()=>{
 const path='finn-search',data={target:'KO'},current=()=>true,isFinn=true;
 const document={getElementById:()=>({dataset:{}})};
 ${journal.slice(journal.indexOf('// Quote batches and selected quotes'),journal.indexOf('// A shared token lookup'))}
 return 'sent';
 })()`);
 for(const abort of [true,false]){
  const c=new AbortController();let resume,calls=0;
  const p=run(c.signal,()=>calls++?0:5000,fn=>{resume=fn});
  if(abort){c.abort();await assert.rejects(p,/Search changed/);assert.equal(calls,1)}
  else{resume();assert.equal(await p,'sent');assert.equal(calls,2)}
 }
});
test('funds skip upcoming and calendar requests; ordinary stocks still load',async()=>{
 const f=fixture();
 for(const t of ['SPY','QQQ']){
  const entry=f.api.earn(t);assert.equal(entry.status,'ready');assert.equal(entry.events.length,0);
  await entry.promise;
 }
 assert.equal(f.jobs.length,0);
 f.api.earn('JPM');await flush();assert.equal(f.jobs.length,1);
});
test('partial valuation feedback temporarily reserves all three provider calls',()=>{
 const journal=fs.readFileSync('assets/js/journal.js','utf8');
 const run=new Function('v106PollSpend','quoteRetryAt','Date',journal.slice(journal.indexOf('let dpFinnConservativeUntil='),journal.indexOf('async function dpMarket('))+
 'dpFinnFeedback("finn-valuation",true);return dpFinnReserve');
 const reserve=run(Array(45).fill(1000),0,{now:()=>1000});
 for(let i=0;i<4;i++)assert.equal(reserve('finn-valuation',true,1000),0);
 assert.equal(reserve('finn-valuation',true,1000),60000);
 assert.equal(reserve('finn-valuation',true,61000),0);
});
test('metadata, searches and quotes share 57 slots even when the relay may cache',()=>{
 const journal=fs.readFileSync('assets/js/journal.js','utf8');
 const run=new Function('v106PollSpend','quoteRetryAt',journal.slice(journal.indexOf('let dpFinnConservativeUntil='),journal.indexOf('async function dpMarket('))+
 'return {reserve:dpFinnReserve,used:()=>v106PollSpend.length}');
 const h=run(Array(44).fill(1000),0);
 for(let i=0;i<9;i++)assert.equal(h.reserve('finn-search',false,2000),0);
 assert.equal(h.reserve('finn-search',false,2000),59000);
 assert.equal(h.reserve('finn-earnings',true,3000),0);
 assert.equal(h.reserve('finn-valuation',true,3000),0);
 assert.equal(h.used(),57);
 assert.equal(h.reserve('finn-valuation',true,3001),57999);
 assert.equal(h.reserve('finn-valuation',true,61000),0);
 assert.equal(h.used(),16);
});
test('server search budget retries only the active query and clears the retry status',async()=>{
 const make=new Function('env',`
 const {setTimeout,v103RemoteSearch,txt,renderSuggestions}=env;
 let suggestSeq=0,suggestTimer,suggestAbort,authorized=true,scope='a';
 const closeSuggestions=()=>{suggestSeq++;suggestAbort?.abort()},v103SearchScope=()=>scope,
 val=()=>'ABC',validTicker=()=>true,dpHasFinn=()=>true,v103CachedSearch=()=>({rows:[]});
 ${block('function dpSuggestStock()',"$('paTarget').addEventListener('input',dpSuggestStock)")}
 return {start:dpSuggestStock,cancel:closeSuggestions,rotate(){scope='b'}};
 `);
 for(const mode of ['retry','cancel','rotate']){
  const queue=[];let calls=0,status,found;
  const h=make({setTimeout:(fn,delay)=>queue.push({fn,delay}),txt:(_,v)=>status=v,renderSuggestions:r=>found=r,
   v103RemoteSearch:async()=>{if(++calls===1)throw Error('Finnhub request budget reached; retry later.');return ['ABC']}});
  h.start();await queue.shift().fn();assert.match(status,/Enter to select/);
  const retry=queue.shift();assert.equal(retry.delay,15000);
  if(mode!=='retry')h[mode]();await retry.fn();
  if(mode==='retry'){assert.deepEqual(found,['ABC']);assert.equal(status,'')}
  else assert.equal(calls,1);
 }
});
test('full polling pool still allows reserved selected requests after provider failure',()=>{
 const journal=fs.readFileSync('assets/js/journal.js','utf8');
 const make=new Function('v106PollSpend','quoteRetryAt','Date',journal.slice(journal.indexOf('let dpFinnConservativeUntil='),journal.indexOf('async function dpMarket('))+
 'dpFinnFeedback("finn-valuation",true);return dpFinnReserve');
 const reserve=make(Array(45).fill(1000),2000,{now:()=>1000});
 assert.equal(reserve('finn-valuation',true,1000),1000);
 for(let i=0;i<3;i++){
  assert.equal(reserve('finn-valuation',true,2000),0);
  assert.equal(reserve('finn-earnings',true,2000),0);
 }
 assert.equal(reserve('finn-earnings',true,2000),59000);
});
