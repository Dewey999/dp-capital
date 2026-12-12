'use strict';
// Private local store only. Caller supplies existing verified market data.
// No network, production collector, publication, or historical backfill.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {calculationVersion,issue}=require('./receipt-v3.cjs');
const {technicalSnapshot}=require('./session-snapshot-candidate.cjs');
const {pairedScore}=require('./horizon-variance-candidate.cjs');
const sha=x=>crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex');
function seal(file,data){
 const tmp=file+'.'+crypto.randomUUID();
 fs.writeFileSync(tmp,JSON.stringify(data),{flag:'wx',mode:0o600});
 try{fs.linkSync(tmp,file);}finally{fs.unlinkSync(tmp);}
}
function store(root){
 const dir=path.resolve(root,'shadow-v3',calculationVersion);
 fs.mkdirSync(dir,{recursive:true,mode:0o700});
 const read=name=>JSON.parse(fs.readFileSync(path.join(dir,name),'utf8'));
 return {
  issue(input,now=Date.now()){
   const snapshot=technicalSnapshot(input,now,input.policy);
   const r=issue(snapshot);
   if(!r)throw Error(snapshot.canEvaluate?'No full future session':snapshot.reason);
   const key=sha([calculationVersion,r.policyVersion,r.symbol,r.issueSession,r.dte,r.feed]);
   seal(path.join(dir,key+'.issue'),r);
   return {key,receipt:r};
  },
  settle(key,data){
   if(!/^[a-f0-9]{64}$/.test(key))throw Error('Invalid key');
   const receipt=read(key+'.issue');
   const score=pairedScore(receipt,data);
   if(!score)throw Error('Unverified or immature settlement');
   seal(path.join(dir,key+'.score'),{score,inputDigest:sha(data)});
   return score;
  },
  report(){
   const files=fs.readdirSync(dir);
   const scores=files.filter(f=>f.endsWith('.score')).map(f=>read(f).score);
   return {calculationVersion,issued:files.filter(f=>f.endsWith('.issue')).length,settled:scores.length,
    ...summarize(scores),releaseEligible:false};
  }
 };
}
const bucket=(n,edges)=>edges.find(x=>n<=x)??'above';
const mean=a=>a.length?a.reduce((x,y)=>x+y,0)/a.length:null;
function summarize(scores){
 const strikes=new Map(),levels=new Map(),coverage=new Map();
 function add(map,key,row){
  const k=JSON.stringify(key);
  if(!map.has(k))map.set(k,{key,rows:[]});
  map.get(k).rows.push(row);
 }
 for(const s of scores){
  const base={policy:s.policyVersion,feed:s.feed,horizon:bucket(s.dte,[3,7,10,14,30,60,90]),
   boundary:[10,11,30,31].includes(s.dte)?s.dte:null,vol:bucket(s.volatility,[.25,.5,.75,1])};
  for(const r of s.rows){
   const key={...base,side:r.side,tier:r.tier};
   add(coverage,key,r);
   const band=x=>Math.floor(x.distance*100);
   if(r.baseline&&r.candidate&&band(r.baseline)===band(r.candidate))
    add(strikes,{...key,distancePct:band(r.baseline)},r);
  }
  for(const z of s.structures){
   const match={...base,side:z.side,tier:z.tier,distance:Math.floor(z.distanceATR*2)/2,width:Math.floor(z.widthATR*4)/4};
   const factors={retest:z.kind,touches:Math.min(z.touches,4),age:bucket(z.age,[5,20,60,120]),
    volume:z.volume>0,regime:bucket(z.regime,[.8,1.2,1.5]),reversal:z.type==='role-reversal',width:match.width};
   for(const [factor,value] of Object.entries(factors)){
    const key={...match,factor,value};
    if(factor==='width')delete key.width;
    add(levels,key,z);
   }
  }
 }
 return {
  coverage:[...coverage.values()].map(({key,rows})=>{
   const fixed=rows.flatMap(r=>r.fixed?[r.fixed]:[]);
   const metrics=model=>{
    const bins=Array.from({length:10},()=>[]);
    for(const f of fixed)bins[Math.min(9,Math.floor(f[model]*10))].push(f[model]-f.y);
    const errors=bins.filter(b=>b.length).map(b=>Math.abs(mean(b))*b.length);
    return {coverage:mean(rows.map(r=>Number(!!r[model]))),brier:mean(fixed.map(f=>f[model+'Brier'])),
     calibrationError:fixed.length?errors.reduce((a,b)=>a+b,0)/fixed.length:null};
   };
   return {key,n:rows.length,fixed:fixed.length,baseline:metrics('baseline'),candidate:metrics('candidate')};
  }),
  matchedStrikes:[...strikes.values()].map(({key,rows})=>{
   const metrics=model=>Object.fromEntries(['distance','otm','touch','penetration','structural'].map(k=>[k,mean(rows.map(r=>r[model][k]))]));
   return {key,n:rows.length,baseline:metrics('baseline'),candidate:metrics('candidate')};
  }),
  structures:[...levels.values()].map(({key,rows})=>{
   const touches=rows.filter(z=>z.touched);
   return {key,n:rows.length,touches:touches.length,holdRate:mean(touches.map(z=>Number(z.held))),
    meanPenetrationATR:mean(touches.map(z=>z.penetrationATR))};
  })
 };
}
module.exports={store,summarize};
if(require.main===module){
 const [root,mode]=process.argv.slice(2),db=store(root);
 const input=mode==='report'?null:JSON.parse(fs.readFileSync(0,'utf8'));
 if(!['issue','settle','report'].includes(mode))throw Error('Expected issue, settle or report');
 if(mode==='settle'&&!(input.data.asOf<=Date.now()))throw Error('Future as-of');
 console.log(JSON.stringify(mode==='issue'?db.issue(input):mode==='settle'?db.settle(input.key,input.data):db.report()));
}
