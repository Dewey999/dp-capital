'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {fixture,settle}=require('./fixture-v3.cjs');
const {technicalSnapshot,integrity}=require('./session-snapshot-candidate.cjs');
const cal=require('./session-quality-candidate.cjs'),{issue}=require('./receipt-v3.cjs');
const {pairedScore,structure,integratedVariance}=require('./horizon-variance-candidate.cjs');
const now=Date.parse('2026-12-10T15:00Z');
const source=fs.readFileSync(require.resolve('../../assets/js/market-intelligence.js'),'utf8');
test('all 753 sessions, five short days, DST and regular boundaries',()=>{
 const counts=[0,0,0],short=[];
 for(let t=Date.UTC(2026,0,1);t<Date.UTC(2029,0,1);t+=864e5){
  const day=new Date(t).toISOString().slice(0,10),h=cal.hours(day);
  if(!h){assert.equal(cal.state(t+17*36e5).market,'closed');continue;}
  counts[Number(day.slice(0,4))-2026]++;
  if(h.close-h.open===3.5*36e5)short.push(day);else assert.equal(h.close-h.open,6.5*36e5);
  for(const [time,expected] of [[h.open-1,'premarket'],[h.open,'regular'],[h.close-1,'regular'],[h.close,'afterhours']])
   assert.equal(cal.state(time).market,expected);
 }
 assert.deepEqual(counts,[251,251,251]);
 assert.deepEqual(short,['2026-11-27','2026-12-24','2027-11-26','2028-07-03','2028-11-24']);
 assert.equal(technicalSnapshot(fixture(),Date.parse('2029-01-03T15:00Z')).spot,null);
});
test('verified history, gaps beyond 61, split discontinuities, mixed basis and true gaps',()=>{
 for(const factor of [.5,2,10]){
  const x=fixture();
  for(const b of x.bars.slice(0,80))for(const k of ['open','close','high','low'])b[k]*=factor;
  assert.equal(technicalSnapshot(x,now).spot,null);
 }
 for(const change of [x=>delete x.provenance,x=>x.bars.splice(80,1),x=>x.bars[2].basisId='raw',
  x=>x.provenance.lastClose++,x=>x.bars.splice(0,11)]){
  const x=fixture();change(x);assert.ok(integrity(x,now));
 }
 const x=fixture(),a=x.bars[10],b=x.bars[11];
 b.open=b.high=b.close*1.5;
 assert.ok(integrity(x,now));
 x.provenance.corroboration={[b.date]:{previousClose:a.close,open:b.open,close:b.close}};
 assert.equal(integrity(x,now),null);
});
test('session eligibility and historical-only fallback',()=>{
 for(const stamp of ['2026-11-26T15:00Z','2026-11-27T18:00Z','2026-12-10T13:00Z','2026-12-10T21:00Z']){
  const t=Date.parse(stamp),s=technicalSnapshot(fixture(t),t);
  assert.equal(s.quote,null);assert.equal(s.canEvaluate,false);assert.ok(s.spot);
 }
 const input=fixture();input.quote.symbol='WRONG';assert.equal(technicalSnapshot(input,now).quote,null);
});
test('actual worker result must still match submitted/current quote and market session',()=>{
 const code=name=>source.slice(source.indexOf('function '+name+'('),source.indexOf('\n}',source.indexOf('function '+name+'('))+2);
 const check=new Function('globalThis','dpExchange',code('dpRegularQuote')+code('dpWorkerQuoteCurrent')+';return dpWorkerQuoteCurrent')({dpExchange:cal},cal);
 const input=fixture(),q=input.quote,s={ticker:'TEST',quote:q,spot:q.price};
 for(const age of [-1,59,60,119,120,121])assert.equal(check(s,input,q,now+age*1000),age>=0&&age<=120);
 for(const diff of [{asOf:new Date(now+1).toISOString()},{price:q.price+1},{source:'other'},{previousClose:1}])
  assert.equal(check(s,input,{...q,...diff},now+1000),false);
 const t=Date.parse('2026-11-27T17:59:59Z'),x=fixture(t);
 assert.equal(check({...s,quote:x.quote,spot:x.quote.price},x,x.quote,t+1000),false);
});
test('browser selector parity and independent daily accumulation over 11,250 cases',()=>{
 assert.equal(require('./selector-v3.cjs').toString(),source.match(/function dpStrikeCandidates\(s\)\{[\s\S]*?(?=\nfunction dpRenderStrikeLevels)/)[0]);
 const v=[.01,.15,.4,1,3];
 for(const short of v)for(const baseline of v)for(const long of v){
  let total=0;
  for(let d=1;d<=90;d++){
   total+=(d<=10?short:d<=30?baseline:long)**2/365;
   assert.ok(Math.abs(total-integratedVariance({short,baseline,long},d))<1e-13);
  }
 }
});
test('90-day settlement rejects sparse, duplicate, premature, altered and mixed inputs',()=>{
 const r=issue(technicalSnapshot(fixture(now,90),now));
 assert.ok(Object.isFrozen(r.expectedSessions));
 for(const change of [x=>x.bars.splice(1),x=>x.bars[0]=x.bars[1],x=>x.asOf--,x=>x.id='x',
  x=>x.expirationDate='2026-12-12',x=>x.bars[0].date=r.issueSession,x=>x.bars[0].symbol='OTHER',
  x=>x.bars[0].basisId='other',x=>delete x.bars[0].date,x=>x.bars[0].high=1,x=>x.verified=false]){
  const x=settle(r);change(x);assert.equal(pairedScore(r,x),null);
 }
 assert.equal(pairedScore({...r,dte:7},settle(r)),null);
 const x=settle(r);x.asOf+=864e5;assert.ok(pairedScore(r,x));
 assert.deepEqual(cal.horizon(now,3).expectedSessions,['2026-12-11']);
 assert.equal(cal.horizon(Date.parse('2026-12-11T15:00Z'),1),null);
});
test('intraday penetration is separate from closing survival on both sides',()=>{
 for(const side of ['support','resistance']){
  const row=structure({side,low:99,high:100},[{low:97,high:102,close:99.5}],1);
  assert.equal(row.held,true);assert.equal(row.penetrationATR,2);
 }
});
test('write once shadow observations survive process reload, deduplicate and report',t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'dp-shadow-'));t.after(()=>fs.rmSync(dir,{recursive:true}));
 const {store}=require('./shadow-v3.cjs'),db=store(dir),{key,receipt}=db.issue(fixture(),now);
 assert.throws(()=>db.issue(fixture(),now),/EEXIST/);
 const later=store(dir);later.settle(key,settle(receipt));
 assert.throws(()=>later.settle(key,settle(receipt)),/EEXIST/);
 const r=later.report();assert.equal(r.issued,1);assert.equal(r.settled,1);assert.equal(r.releaseEligible,false);
 assert.ok(r.structures.length&&r.matchedStrikes.length&&r.coverage.some(c=>c.fixed&&c.candidate.brier>=0));
});
test('browser history requires latest completed close and full available structural window',()=>{
 const start=source.indexOf('const dpSessionChecks=');
 const check=new Function('globalThis',source.slice(start,source.indexOf('function dpAnalysisInput(',start))+';return dpCompletedHistory')({dpExchange:cal});
 const rows=fixture().bars;
 assert.ok(check(rows,now));assert.ok(check(rows.slice(-100),now));
 assert.equal(check(rows.filter((_,i)=>i!==50),now),false);
 assert.equal(check(rows,now+864e5),false);
 assert.equal(check([...rows,{date:'2026-12-10'}],now),false);
});
