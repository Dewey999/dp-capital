'use strict';
// The build stages the exact shipped browser engine beside the worker.
const fs=require('node:fs');
const engine=require(fs.existsSync(__dirname+'/v9-engine-refactor.js')?'./v9-engine-refactor.js':'../../v9-engine-refactor.js');
const policies=globalThis.DPLevelPolicies||require('./policies.js');
const input=JSON.parse(fs.readFileSync(0,'utf8'));
if(input.neighbors){process.stdout.write(JSON.stringify(policies.neighbors(input.neighbors)));return;}
const results=[];
for(const job of input.jobs){
  const bars=job.bars;
  const time=Date.parse(job.asof+'T12:00:00Z');
  const ind=engine.indicators(bars,time),spot=ind.price;
  if(!ind.quality.ok||!(ind.atr>0)||bars.at(-1).date!==job.asof||bars.some(b=>b.date>job.asof)){
    results.push(null);continue;
  }
  const predictions={};
  for(const p of input.policies){
    const policy=policies.normalize(p);
    if(!policy)throw Error('Incompatible policy');
    const levels=engine.rankedTechnicalLevels(ind,bars,spot,time,undefined,null,policy);
    predictions[policy.id]=Object.fromEntries(['support','resistance'].map(side=>{
      const ranked=levels[side]||[];
      const zone=z=>z?{low:z.low,high:z.high,side,kind:z.kind,type:z.levelType}:null;
      return [side,{immediate:zone(ranked[0]),major:zone(ranked.find(z=>z.major))}];
    }));
  }
  results.push({baseline:typeof input.policies[0]==='string'?input.policies[0]:input.policies[0].id,spot,atr:ind.atr,regime:ind.trend===ind.weeklyTrend?ind.trend:'mixed',
    volatility:ind.atr/spot>=.025?'high':'normal',predictions});
}
process.stdout.write(JSON.stringify(results));
