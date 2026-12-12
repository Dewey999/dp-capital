'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),cp=require('node:child_process');
test('offline quant replay CLI starts, loads the reviewed selector and evaluates a fixture',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'dp-replay-'));
 try{
  const bars=[];
  for(let t=Date.parse('2025-01-06');bars.length<170;t+=86400000){
   if([0,6].includes(new Date(t).getUTCDay()))continue;
   const i=bars.length,c=100+.04*i+3*Math.sin(i/4)+1.3*Math.sin(i*1.7);
   bars.push({date:new Date(t).toISOString().slice(0,10),open:c,high:c+1,low:c-1,close:c,volume:1000000+i*500});
  }
  const input=path.join(dir,'fixture.json');fs.writeFileSync(input,JSON.stringify([{ticker:'TEST',bars}]));
  const stdout=cp.execFileSync(process.execPath,[path.join(__dirname,'replay-quant-layer.js'),input],{encoding:'utf8',timeout:120000,maxBuffer:4e6});
  const report=JSON.parse(stdout);assert.equal(report.protocol,'quant-offline-development-v1');
  assert.deepEqual(Object.keys(report.horizons),['4','7','14','30']);
  assert.ok(Object.values(report.horizons).some(h=>h.windows>0),'Fixture did not reach scoring');
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
