'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),{createHash}=require('node:crypto'),{gzipSync}=require('node:zlib'),{sessionNames,summarizeBatch,readStatus,makeHandler,ENGINE,PREFIX}=require('./server.cjs');
const day='2026-12-15',hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
function archive(){
 const history=[{date:'2026-12-14',close:100}];
 const snapshot={ticker:'AAPL',issueSession:day,engineCommit:ENGINE,historyHash:hash(history)};
 const r={schema:1,mode:'prospective-unscored',engineCommit:ENGINE,issueSession:day,results:[{ticker:'AAPL',status:'captured',scoringStatus:'basis-unverified',snapshot:{record:snapshot,sha256:hash(snapshot)},history},...Array.from({length:126},(_,i)=>({ticker:'T'+i,status:'failed'}))]};
 return {r,bytes:()=>gzipSync(JSON.stringify({record:r,sha256:hash(r)}))};
}
test('archive listing ignores smoke markers and other versions and validates dates',()=>{
 assert.deepEqual(sessionNames(['smoke/test.json',PREFIX+day+'.json.gz',PREFIX+day+'.json.gz',PREFIX+'2026-02-30.json.gz','observations/v2/'+day+'.json.gz']),[day]);
});
test('only aggregated status leaves archive reader; empty archive is not fabricated',async()=>{
 const empty=await readStatus({list:async()=>[],download:async()=>{throw Error('unexpected read');}});
 assert.equal(empty.archivedSessions,0);assert.equal(empty.latest,null);
 const a=archive(),x=await readStatus({list:async()=>[PREFIX+day+'.json.gz'],download:async()=>a.bytes()});
 assert.equal(x.archivedSessions,1);assert.equal(x.latest.counts.captured,1);assert.equal(x.latest.unavailable.length,126);
 assert.equal(x.schedule.liveState,'not-queried');assert.ok(!JSON.stringify(x).includes('historyHash'));assert.ok(!JSON.stringify(x).includes('"close":100'));
 a.r.results[0].history[0].close=200;
 assert.throws(()=>summarizeBatch(a.bytes(),day),/invalid snapshot/);
});
test('authentication and exact owner check precede any archive access',async()=>{
 let reads=0;
 const handler=makeHandler({origin:'https://example.test',ownerUid:'owner',verify:async t=>{if(t==='bad')throw Error('bad token');return {uid:t};},read:async()=>{reads++;return {ok:true};}});
 async function send({origin='https://example.test',token,method='GET',url='/status'}={}){
  const headers={origin};if(token)headers.authorization='Bearer '+token;
  const res={headers:{},setHeader(k,v){this.headers[k]=v;},end(b){this.body=b;}};
  await handler({headers,method,url},res);return res;
 }
 assert.equal((await send({origin:'https://other.test',token:'owner'})).statusCode,403);
 assert.equal((await send()).statusCode,401);
 assert.equal((await send({token:'bad'})).statusCode,401);
 assert.equal((await send({token:'other'})).statusCode,403);
 assert.equal((await send({method:'OPTIONS'})).statusCode,204);
 assert.equal((await send({token:'owner',method:'POST'})).statusCode,404);
 assert.equal(reads,0);
 const ok=await send({token:'owner'});assert.equal(ok.statusCode,200);assert.equal(ok.headers['Cache-Control'],'no-store, private');assert.equal(reads,1);
});
