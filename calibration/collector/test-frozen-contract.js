'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto'),cp=require('node:child_process'),path=require('node:path');
const root=path.resolve(__dirname,'../..'),read=p=>fs.readFileSync(path.join(root,p));
test('the running study retains its original exact calculation contract',()=>{
 const files=['v9-engine.js','calibration/collector/policies.js','calibration/evaluator/replay.cjs','calibration/evaluator/validation.py'];
 const digest=crypto.createHash('sha256').update(Buffer.concat(files.map(read))).digest('hex');
 assert.equal(digest,'b02f0ba5d36b55f918a21381a2e2b6f58dd7e07693fbf6a632e1f238d1499316');
 assert.equal(digest,require('./contract.json').digest);
});
test('future isolated replay matches original replay without replacing the frozen evaluator',()=>{
 const now=Date.parse('2026-12-07T17:00:00Z'),jobs=[];
 for(let seed=0;seed<3;seed++){
  const bars=[];
  for(let t=now-260*86400000;t<now-86400000;t+=86400000){
   const d=new Date(t);if([0,6].includes(d.getUTCDay()))continue;
   const n=bars.length,c=100+Math.sin(n/5+seed)*6+Math.sin(n*1.9)*2+n*.02;
   bars.push({date:d.toISOString().slice(0,10),open:c,high:c+1,low:c-1,close:c,volume:1e6+(n%9)*1e5});
  }
  jobs.push({bars,asof:bars.at(-1).date});
 }
 const p=require('./policies'),input={jobs,policies:['distance-v1','confirmed-retest-v1',...p.neighbors('distance-v1')]};
 const run=(file,data)=>JSON.parse(cp.execFileSync(process.execPath,[path.join(root,'calibration/evaluator',file)],{input:JSON.stringify(data),encoding:'utf8',maxBuffer:4e6}));
 const expected=run('replay.cjs',input);assert.ok(expected.every(Boolean));assert.deepEqual(run('replay-refactor.cjs',input),expected);
 assert.deepEqual(run('replay-refactor.cjs',{neighbors:'distance-v1'}),run('replay.cjs',{neighbors:'distance-v1'}));
});
