'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),path=require('node:path'),{gzipSync}=require('node:zlib');
const S=require('./score.cjs'),{produce,providers}=require('./evidence.cjs'),{run,OBS,EVID,REPORT}=require('./cloud-runner.cjs');
const root=process.env.FROZEN_VALIDATION_ROOT;if(!root)throw Error('FROZEN_VALIDATION_ROOT required');
const {E,C}=S.frozen(root),V=require(path.resolve(root,'validation/observational.cjs')),universe=require(path.resolve(root,'validation/universe.json')),ticker=universe[0];
const asOf=Date.parse('2026-12-19T03:00:00Z');
function bar(date){const c=100+3*Math.sin(Date.parse(date+'T00:00:00Z')/86400000*.25);return {date,symbol:ticker,open:c-.2,high:c+1,low:c-1,close:c};}
function archive(issue){
 const now=Date.parse(issue+'T14:20:00Z'),history=C.expectedCompleted(now,120).map(date=>({...bar(date),volume:1000000,feed:'SIP'})),snapshot=V.capture({ticker,bars:history,historySource:'Alpaca SIP daily',provenance:null},now);
 const record={schema:1,mode:'prospective-unscored',engineCommit:S.ENGINE,issueSession:issue,startedAt:new Date(now-1).toISOString(),finishedAt:new Date(now+1).toISOString(),expectedLast:history.at(-1).date,results:[{ticker,status:'captured',scoringStatus:'basis-unverified',snapshot,history},...universe.slice(1).map(ticker=>({ticker,status:'failed'}))]};
 return gzipSync(JSON.stringify({record,sha256:S.hash(record)}));
}
function fixture(){
 const objects=new Map([[OBS+'15.json.gz',archive('2026-12-15')],[OBS+'16.json.gz',archive('2026-12-16')]]),writes=[],calls=[],reads=[];
 const storage={list:async(b,p)=>[...objects.keys()].filter(n=>n.startsWith(p)),read:async(b,n)=>{reads.push(n);assert.ok(objects.has(n));return objects.get(n);},create:async(b,n,data)=>{assert.ok(!objects.has(n));objects.set(n,data);writes.push({b,n});}};
 const source={alpaca:async(t,f,e,d)=>{calls.push(['alpaca',t,f,e]);return d.map(bar);},finnhub:async(t,f,e,d)=>{calls.push(['finnhub',t,f,e]);return d.map(bar);},splits:async(t,f,e)=>{calls.push(['splits',t,f,e]);return [];}};
 const options={storage,observationBucket:'private-observation',evidenceBucket:'private-evidence',universe,C,source,asOf};
 return {storage,objects,source,options,writes,calls,reads};
}
test('two issue sessions share one request window; generated evidence scores the actual frozen captures',async()=>{
 const f=fixture(),r=await produce({...f.options,dryRun:false});
 assert.equal(r.batches,2);assert.equal(r.symbols,1);assert.equal(r.captured,2);assert.equal(r.verified,2);assert.equal(f.calls.length,3);assert.equal(f.writes.length,2);assert.ok(f.writes.every(w=>w.b==='private-evidence'&&w.n.startsWith(EVID)));
 const s=await run({...f.options,reportBucket:'private-report',E,dryRun:false});
 assert.equal(s.evaluatedSessions,2);const report=JSON.parse(f.objects.get(s.name)).record;assert.equal(report.sessions,2);assert.equal(report.captured,2);assert.ok(Object.values(report.strikes).some(v=>v.evaluated));assert.equal(f.writes.at(-1).n.startsWith(REPORT),true);
});
test('dry run default, sealed period no reads, and entitlement fatal fails before writes',async()=>{
 const f=fixture();assert.equal((await produce(f.options)).written,0);assert.equal(f.writes.length,0);
 const n=f.reads.length;assert.equal((await produce({...f.options,asOf:Date.parse('2027-01-02T03:00:00Z')})).status,'outside-pilot');assert.equal(f.reads.length,n);
 f.source.finnhub=async()=>{throw Object.assign(Error('denied'),{fatal:true,code:'provider-entitlement-or-auth'});};
 await assert.rejects(produce({...f.options,dryRun:false}),/denied/);assert.equal(f.writes.length,0);
});
test('split events, anchor discrepancies and partial data stay unverified',async()=>{
 for(const kind of ['split','mismatch','partial']){
  const f=fixture();
  if(kind==='split')f.source.splits=async()=>['2026-12-16'];
  if(kind==='mismatch')f.source.finnhub=async(t,f,e,d)=>d.map(x=>({...bar(x),close:bar(x).close+.01}));
  if(kind==='partial')f.source.finnhub=async(t,f,e,d)=>d.slice(0,1).map(bar);
  const r=await produce(f.options);assert.equal(r.verified,0);assert.equal(r.unavailable,2);
 }
});
test('provider API uses separate auth headers, split-adjusted SIP and daily candles; no credentials in URL',async()=>{
 const calls=[],d='2026-12-15',b=bar(d);
 const fetcher=async(u,o)=>{const x=new URL(u);calls.push({x,headers:o.headers});
  if(x.pathname.includes('/bars'))return Response.json({symbol:ticker,bars:[{t:d+'T05:00:00Z',o:b.open,h:b.high,l:b.low,c:b.close}]});
  if(x.pathname.endsWith('/candle'))return Response.json({s:'ok',t:[Date.parse(d+'T00:00:00Z')/1000],o:[b.open],h:[b.high],l:[b.low],c:[b.close]});
  return Response.json([]);
 };
 const p=providers({alpacaId:'fixture-id',alpacaSecret:'fixture-secret',finnhubToken:'fixture-token',C,fetcher,sleep:async()=>{},minInterval:0});
 assert.deepEqual(await p.alpaca(ticker,d,d,[d]),[b]);assert.deepEqual(await p.finnhub(ticker,d,d,[d]),[b]);assert.deepEqual(await p.splits(ticker,d,d),[]);
 assert.equal(p.requests,3);assert.equal(calls[0].x.searchParams.get('adjustment'),'split');assert.equal(calls[0].x.searchParams.get('feed'),'sip');assert.equal(calls[1].x.searchParams.get('resolution'),'D');
 assert.equal(calls[0].headers['APCA-API-SECRET-KEY'],'fixture-secret');assert.equal(calls[1].headers['X-Finnhub-Token'],'fixture-token');assert.ok(calls.every(c=>!c.x.href.includes('fixture')));
});
test('malformed source shape, bad timestamps and entitlement failures do not create evidence',async()=>{
 const args={alpacaId:'fixture',alpacaSecret:'fixture',finnhubToken:'fixture',C,sleep:async()=>{},minInterval:0},d='2026-12-15';
 let p=providers({...args,fetcher:async()=>new Response('',{status:403})});
 await assert.rejects(p.finnhub(ticker,d,d,[d]),e=>e.fatal===true);assert.equal(p.requests,1);
 p=providers({...args,fetcher:async()=>Response.json({error:'no split access'})});
 await assert.rejects(p.splits(ticker,d,d),/malformed-split-review/);
 p=providers({...args,fetcher:async()=>Response.json({s:'ok',t:[Date.parse(d+'T15:00:00Z')/1000],o:[1],h:[2],l:[1],c:[1]})});
 await assert.rejects(p.finnhub(ticker,d,d,[d]),/unverified-daily-timestamp/);
});
test('a later run cannot score stale evidence or access January archives',async()=>{
 const f=fixture();await produce({...f.options,dryRun:false});const writes=f.writes.length,reads=f.reads.length;
 const r=await run({...f.options,reportBucket:'private-report',E,asOf:Date.parse('2026-12-21T03:00:00Z'),dryRun:true});
 // Sunday still uses Friday evidence; Monday evening requires fresh Monday evidence.
 assert.equal(r.evaluatedSessions,2);
 const stale=await run({...f.options,reportBucket:'private-report',E,asOf:Date.parse('2026-12-23T03:00:00Z'),dryRun:true});
 assert.equal(stale.evaluatedSessions,0);assert.equal(f.writes.length,writes);
 const n=f.reads.length;assert.equal((await run({...f.options,reportBucket:'private-report',E,asOf:Date.parse('2027-01-02T03:00:00Z')})).status,'outside-pilot');assert.equal(f.reads.length,n);assert.ok(n>reads);
});
test('GCS evidence/report writes are create-only with metadata credentials, and duplicate fails',async()=>{
 const {adapter}=require('./cloud-runner.cjs');let calls=0;
 const storage=adapter(async(url,o)=>{
  if(url.includes('metadata.google.internal'))return Response.json({access_token:'fixture'});
  const parsed=new URL(url);assert.equal(parsed.searchParams.get('ifGenerationMatch'),'0');assert.equal(o.headers.Authorization,'Bearer fixture');assert.equal(o.method,'POST');calls++;
  return new Response('',{status:calls===1?200:412});
 });
 await storage.create('private-report','reports/example.json',Buffer.from('{}'));
 await assert.rejects(storage.create('private-report','reports/example.json',Buffer.from('{}')),/412/);
 assert.equal(calls,2);
});
