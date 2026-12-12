'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const {normalize,neighbors}=require('./policies');
const {active,read,put,change,eligible,options}=require('./registry');
const {route}=require('./service');
const {collectRecord,legacyPath}=require('./contributions');
const engine=require('../../v9-engine-refactor');
class Bucket{
  constructor(){this.rows=new Map();this.fail=null;}
  file(name,{generation}={}){
    const self=this;
    const get=()=>{const r=self.rows.get(name);if(!r)throw Object.assign(Error('missing'),{code:404});return r;};
    return {name,getMetadata:async()=>[{generation:get().generation,crc32c:require('node:crypto').createHash('sha256').update(get().data).digest('hex'),size:get().data.length}],download:async()=>{
      const r=get();assert.ok(!generation||r.generation===generation);return [Buffer.from(r.data)];},
      save:async(data,{preconditionOpts:{ifGenerationMatch:g}})=>{
        if(self.fail===name){self.fail=null;throw Error('interrupted write');}
        const old=self.rows.get(name)?.generation||0;
        if(g!==old)throw Object.assign(Error('race'),{code:412});
        self.rows.set(name,{generation:g+1,data});
      }};
  }
  async getFiles({prefix}){return [[...this.rows.keys()].filter(k=>k.startsWith(prefix)).map(k=>this.file(k)),null];}
}
const privateSaved={snapshot:{ticker:'TEST',dte:4},result:{asOf:'2026-12-01T12:00:00Z',report:{
  levels:[{side:'support',tier:'Immediate',low:99,high:100,url:'private'}],summary:'private'},prompt:'private'}};
const stamp=Date.parse(privateSaved.result.asOf),hist={origin:'historical',historyId:'legacy',ticker:'TEST'};
const auto={ticker:'TEST',feed:'iex',policy:'distance-v1',capturedAt:stamp-30000,reportAt:stamp,research:privateSaved.result.report.levels};
test('new and historical deliveries deduplicate both directions and preserve privacy and original time',async()=>{
  for(const first of ['historical','automatic']){
    const bucket=new Bucket();await put(bucket,'config/legacy-index-ready.json',{ready:true});
    const deliveries=first==='historical'?[hist,auto,auto,hist]:[auto,hist,auto,hist];
    for(const raw of deliveries)await collectRecord(bucket,'u',raw,stamp+86400000,'event',async()=>privateSaved);
    const [keys]=await bucket.getFiles({prefix:'observations/'});
    assert.equal(keys.length,1);const r=(await read(bucket,keys[0].name)).value;
    assert.equal(r.reportAt,stamp);assert.equal(r.origin,first);
    assert.deepEqual(r.ranked,[]);assert.ok(!JSON.stringify(r).includes('private'));
    assert.equal((await bucket.getFiles({prefix:'research-pending/'}))[0].length,1);
    await collectRecord(bucket,'u',{...auto,ticker:'!!!'},stamp,'bad',async()=>null);
    assert.equal((await bucket.getFiles({prefix:'observations/'}))[0].length,1);
  }
});
test('old unlinked observations block ambiguous historical duplicates after index bootstrap',async()=>{
  const b=new Bucket();
  await assert.rejects(collectRecord(b,'u',hist,stamp,'event',async()=>privateSaved),/index pending/);
  await put(b,'config/legacy-index-ready.json',{ready:true});
  await collectRecord(b,'u',{...auto,reportAt:null},stamp,'legacy',async()=>null);
  await collectRecord(b,'u',hist,stamp,'import',async()=>privateSaved);
  assert.equal((await b.getFiles({prefix:'observations/'}))[0].length,1);
});
test('owner lifecycle uses two independently scored verdicts, stale/retry guards, rollback and continued optimization',async()=>{
  const bucket=new Bucket(),backup=new Bucket();
  await put(bucket,'releases/confirmed-retest-v1.json',{policy:'confirmed-retest-v1',publishedAt:'2026-12-01'});
  const start=(await active(bucket)).value;
  const ctx={bucket,backup,owner:true};
  async function trial(state,step){
    const candidate=neighbors(state.policy).find(p=>p.params.cluster<state.policy.params.cluster)||
      neighbors(state.policy).find(p=>p.params.recency<state.policy.params.recency);
    const target='trial-'+step, prefix='cycles/'+state.revision+'/';
    const v=JSON.parse(execFileSync('python',['test_continuous.py','fixture'],{cwd:__dirname+'/../evaluator',
      input:JSON.stringify({base:state.policy.id,candidate,attempt:target,revision:state.revision}),encoding:'utf8'}));
    assert.ok(eligible(v));await put(bucket,prefix+'status.json',{attempt:target});
    const dates=Array.from({length:18},(_,i)=>new Date(Date.UTC(2027,0,1+i*10)).toISOString().slice(0,10));
    v.manifest=[];
    for(const name of ['frozen.json',...dates.flatMap(d=>[d+'-score.json',d+'-issue.json'])]){
      const key=prefix+target+'/'+name;await put(bucket,key,{name});await put(backup,key,{name});
      const [m]=await bucket.file(key).getMetadata();
      v.manifest.push({name:key,generation:String(m.generation),crc32c:m.crc32c,size:String(m.size)});
    }
    await put(bucket,prefix+target+'/verdict.json',v);
    const body={target,revision:state.revision,evidenceHash:v.evidenceHash};
    await assert.rejects(change(bucket,backup,body,'publish'),/Recovery copy/);
    await put(backup,prefix+target+'/verdict.json',v);
    return body;
  }
  const one=await trial(start,1);
  bucket.fail='engine/state.json';await assert.rejects(change(bucket,backup,one,'publish'),/interrupted/);
  assert.equal((await active(bucket)).value.revision,start.revision);
  const [a,b]=await Promise.all([change(bucket,backup,one,'publish'),change(bucket,backup,one,'publish')]);
  assert.deepEqual(a,b);assert.equal(a.publications,2);
  const two=await trial(a,2);
  // The frozen v1 registry is still exercised offline, but its public route is held.
  assert.equal((await route({...ctx,method:'POST',path:'/publish',body:two})).code,409);
  assert.equal((await active(bucket)).value.revision,a.revision);
  const next=await change(bucket,backup,two,'publish');
  assert.equal(next.publications,3);assert.equal(next.policy.params.cluster,a.policy.params.cluster);
  assert.deepEqual((await route({...ctx,owner:false,method:'GET',path:'/policy'})).data.calculation,next.policy);
  await assert.rejects(change(bucket,backup,one,'publish'),/Baseline changed/);
  await assert.rejects(change(bucket,backup,{revision:next.revision,target:'bogus'},'rollback'),/Unapproved/);
  const rolled=(await route({...ctx,method:'POST',path:'/rollback',body:{revision:next.revision,target:a.revision}})).data.state;
  assert.deepEqual(rolled.policy,a.policy);assert.equal(rolled.publications,3);
  assert.deepEqual(rolled,(await read(backup,'committed/state.json')).value);
  assert.ok((await options(bucket,rolled)).some(row=>row.policy===next.policy.id));
  await trial(rolled,3);
  assert.equal((await active(bucket)).value.revision,rolled.revision);
});
test('all private routes deny regular accounts and legacy clients cannot publish',async()=>{
 const bucket=new Bucket(),backup=new Bucket();
 for(const [method,path] of [['GET','/summary'],['GET','/observations'],['GET','/versions'],['POST','/publish'],['POST','/rollback']]){
  assert.equal((await route({bucket,backup,owner:false,method,path,body:{}})).code,403);
 }
 await assert.rejects(change(bucket,backup,{policy:'confirmed-retest-v1'},'publish'));
 await put(bucket,'config/continuous-initialized.json',{schema:1});
 await assert.rejects(active(bucket),/recovery/);
});
test('bounded params and optional DTE stay independent of research and cache',()=>{
 const p=neighbors('distance-v1')[0];assert.ok(engine.applyLevelPolicy(p));
 assert.ok(!engine.applyLevelPolicy({...p,params:{...p.params,cluster:99}}));
 assert.equal(engine.levelPolicy,p.id);
 const bars=[];
 for(let d=Date.parse('2026-01-01');d<Date.parse('2026-12-05');d+=86400000){
   if([0,6].includes(new Date(d).getUTCDay()))continue;
   const c=100+Math.sin(bars.length/5)*3;
   bars.push({date:new Date(d).toISOString().slice(0,10),open:c,low:c-1,high:c+1,close:c,volume:10000});
 }
 const now=Date.parse('2026-12-05T16:00Z'),args={ticker:'TEST',bars,ind:engine.indicators(bars,now),historySource:'Alpaca IEX daily'};
 const a=engine.technicalSnapshot(args,now),b=engine.technicalSnapshot({...args,inputs:{dte:4},research:{levels:[{low:1e6,high:1e6}]}},now);
 assert.equal(a.inputs.dte,null);assert.equal(a.quantitative,null);
 assert.deepEqual(a.technical.rankedLevels,b.technical.rankedLevels);
 assert.equal(engine.applyLevelPolicy('distance-v1'),true);
});
