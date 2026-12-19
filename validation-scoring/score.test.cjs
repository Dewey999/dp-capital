'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),path=require('node:path'),{gzipSync}=require('node:zlib');
const S=require('./score.cjs');
// Use a full, read-only checkout of the frozen collector branch, not the production bundle.
const root=process.env.FROZEN_VALIDATION_ROOT;
if(!root)throw Error('FROZEN_VALIDATION_ROOT is required');
const {E,C}=S.frozen(root),V=require(path.resolve(root,'validation/observational.cjs')),universe=require(path.resolve(root,'validation/universe.json'));
const now=Date.parse('2026-12-15T14:20:00Z'),issue='2026-12-15',ticker=universe[0];
function fixture(){
 const history=C.expectedCompleted(now,120).map((date,i)=>{const close=100+i*.04+3*Math.sin(i*.24);return {date,open:close-.2,high:close+1,low:close-1,close,volume:1e6,symbol:ticker,feed:'SIP'};});
 const a=V.capture({ticker,bars:history,historySource:'Alpaca SIP daily',provenance:null},now);
 const record={schema:1,mode:'prospective-unscored',engineCommit:S.ENGINE,issueSession:issue,startedAt:new Date(now-1).toISOString(),finishedAt:new Date(now+1).toISOString(),expectedLast:history.at(-1).date,results:[{ticker,status:'captured',scoringStatus:'basis-unverified',snapshot:a,history},...universe.slice(1).map(ticker=>({ticker,status:'failed'}))]};
 const x={record,sha256:S.hash(record)};
 const anchor={...history.at(-1)},bars=[anchor,...['2026-12-15','2026-12-16','2026-12-17','2026-12-18'].map(date=>({date,symbol:ticker,open:105,high:106,low:104,close:105}))];
 const evidence={ticker,batchSha256:x.sha256,snapshotSha256:a.sha256,primary:{source:'Alpaca SIP',adjustment:'split',bars},independent:{source:'Finnhub',adjustment:'split',bars:structuredClone(bars)},actionReview:{source:'independent corporate-action review',from:anchor.date,through:'2026-12-18',splitEvents:[]}};
 return {x,evidence,bytes:()=>gzipSync(JSON.stringify(x))};
}
function run(f,e=[f.evidence],asOf=Date.parse('2026-12-18T22:00:00Z')){return S.report({batches:[f.bytes()],evidence:e,asOf,universe,E,C}).record;}
test('real frozen capture, independent evidence, all slot counts and no mutation',()=>{
 const f=fixture(),before=JSON.stringify(f.x),r=run(f);
 assert.equal(r.sessions,1);assert.equal(r.captured,1);assert.equal(r.missing,126);assert.equal(r.evaluatedSessions,1);
 assert.equal(Object.keys(r.zones).length,8);assert.equal(Object.keys(r.strikes).length,30);
 assert.ok(Object.values(r.strikes).some(b=>b.evaluated>0));assert.ok(Object.values(r.zones).some(b=>b.evaluated>0));
 for(const b of [...Object.values(r.zones),...Object.values(r.strikes)])assert.equal(b.opportunities,b.unavailable+b.pending+b.unverified+b.sealed+b.evaluated);
 assert.equal(JSON.stringify(f.x),before);
});
test('missing, conflicting, wrong basis, and split evidence fail closed',()=>{
 const f=fixture();
 for(const evidence of [[],[{...f.evidence,snapshotSha256:'x'}],[{...f.evidence,independent:{...f.evidence.independent,bars:f.evidence.independent.bars.map(b=>({...b,close:b.close+.01}))}}],[{...f.evidence,actionReview:{...f.evidence.actionReview,splitEvents:['2026-12-16']}}]]){
  const r=run(f,evidence);assert.equal(r.evaluatedSessions,0);assert.ok(Object.values(r.strikes).some(b=>b.unverified>0));
 }
});
test('future outcomes remain pending; 2027 evidence refused',()=>{
 const f=fixture(),r=run(f,[],Date.parse('2026-12-15T14:30:00Z'));
 assert.equal(r.evaluatedSessions,0);assert.ok(Object.values(r.strikes).some(b=>b.pending>0));
 const e=structuredClone(f.evidence);e.actionReview.through='2027-01-01';assert.throws(()=>run(f,[e]),/invalid evidence/);
});
test('corrupted archive and duplicate archive sessions rejected',()=>{
 const f=fixture(),b=f.bytes();
 assert.throws(()=>S.report({batches:[b,b],evidence:[],asOf:now,universe,E,C}),/duplicate archive/);
 f.x.record.results[1].ticker='NOPE';assert.throws(()=>run(f),/invalid or sealed archive/);
});
test('cloud runner reads only pilot archives and writes separate aggregate reports',async()=>{
 const {run,OBS,EVID,REPORT}=require('./cloud-runner.cjs'),{evidenceName}=require('./evidence.cjs'),f=fixture(),writes=[],reads=[];
 const at=Date.parse('2026-12-19T03:00:00Z'),e={...f.evidence,actionReview:{...f.evidence.actionReview,checkedThrough:'2026-12-18'}},rec={schema:1,producer:'dual-provider-v1',engineCommit:S.ENGINE,issueSession:issue,batchSha256:f.x.sha256,asOf:new Date(at).toISOString(),through:'2026-12-18',captured:1,unavailable:0,rows:[e]},name=evidenceName(f.x,rec);
 const storage={list:async(b,p)=>p===OBS?[OBS+'15.json.gz','observations/v1/'+S.ENGINE+'/2027-01-04.json.gz']:[name],read:async(b,n)=>{reads.push(n);return n===name?Buffer.from(JSON.stringify({record:rec,sha256:S.hash(rec)})):f.bytes();},create:async(b,n,body)=>{writes.push(n);const r=JSON.parse(body).record;assert.equal(r.evaluatedSessions,1);assert.equal(r.history,undefined);}};
 const r=await run({storage,observationBucket:'private-observation',evidenceBucket:'private-evidence',reportBucket:'private-report',universe,E,C,asOf:at,dryRun:false});
 assert.equal(reads.length,2);assert.equal(writes.length,1);assert.ok(r.name.startsWith(REPORT));assert.equal(r.evaluatedSessions,1);
});
