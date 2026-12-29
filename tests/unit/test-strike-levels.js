'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process');
const root=path.resolve(__dirname,'../..'),baseline='7ff47de021f0db9700f0dbd3ab46e1b07622fa6f';
const compile=html=>{const m=html.match(/function dpStrikeCandidates\(s\)\{[\s\S]*?(?=\nfunction dpRenderStrikeLevels)/);assert.ok(m,'Missing strike function');return new Function(m[0]+';return dpStrikeCandidates')();};
const old=compile(cp.execFileSync('git',['show',baseline+':assets/js/market-intelligence.js'],{cwd:root,encoding:'utf8',maxBuffer:4e6}));
const next=require('../../v9-engine-refactor').strikeCandidates;
const zone=(low,high,tier,kind='confirmed')=>({low,high,tier,kind,strength:5,evidence:{match:'matched'}});
const fixture=(spot,atr,move,support,resistance)=>({matched:true,spot,quote:{},quality:{status:'Good'},inputs:{dte:7},quantitative:{expectedMove:move},technical:{metrics:{atr},rankedLevels:{support,resistance}}});
const fixtures=[
 ['SPCX',fixture(141.67,7.67,11.37,[zone(139.22,139.22,'Immediate'),zone(126.88,126.88,'Intermediate'),zone(126.71,126.71,'Intermediate 2'),zone(104.83,107.01,'Major structural')],[zone(141.87,141.87,'Immediate'),zone(143.21,143.21,'Intermediate'),zone(147.29,147.60,'Intermediate 2')])],
 ['NVDA',fixture(128.01,10.48,18.46,[zone(124.5,126.54,'Immediate')],[zone(134.39,134.39,'Immediate'),zone(141.17,141.17,'Intermediate'),zone(141.18,141.18,'Intermediate 2'),zone(221.09,221.09,'Major structural')])],
 ['TSLA',fixture(351.42,19.67,34.64,[zone(351.26,351.26,'Immediate'),zone(338.15,344.33,'Intermediate'),zone(329.57,329.57,'Intermediate 2')],[zone(354.05,354.05,'Immediate'),zone(364.02,364.02,'Intermediate'),zone(380.15,380.15,'Intermediate 2'),zone(430.5,433.60,'Major structural')])],
 ['COIN',fixture(98.74,8.60,12.30,[zone(90.32,90.32,'Immediate')],[zone(100.59,100.59,'Immediate'),zone(111.72,111.72,'Intermediate'),zone(129.41,129.41,'Intermediate 2'),zone(213.47,216.05,'Major structural')])]
];
const prices=rows=>rows.map(x=>x?.price??null);
function regression(){
 const expected=[
  [[130.30,134.27,138.45],[153.04,148.37,145.65]],
  [[109.55,116.01,123.26],[146.47,142.41,135.63]],
  [[316.78,327.26,335.84],[382.46,373.94,366.33]],
  [[86.44,89.46,94.43],[112.58,106.74,103.05]]
 ];
 const estimates=next(fixture(100,2,10,[],[]));
 assert.deepEqual(prices(estimates.put),[90,93.5,96.5]);
 assert.deepEqual(prices(estimates.call),[110,106.5,103.5]);
 for(const side of ['put','call'])assert.equal(estimates[side][2].insideHalfMove,true);
 for(const [n,[ticker,s]] of fixtures.entries()){
  const out=next(s);assert.deepEqual([prices(out.put),prices(out.call)],expected[n],ticker);
  for(const bad of [{...s,matched:false},{...s,quote:null},{...s,quality:{status:'Poor'}},{...s,quantitative:null}])assert.ok([...next(bad).put,...next(bad).call].every(x=>!x));
  const unmatched=JSON.parse(JSON.stringify(s));for(const side of ['support','resistance'])unmatched.technical.rankedLevels[side].forEach(z=>z.evidence.match='dynamic');
  assert.ok([...next(unmatched).put,...next(unmatched).call].every(x=>!x||x.stage===4));
  for(const dte of [null,1,4,7,14,30,90])for(let i=0;i<100;i++){
   const t=JSON.parse(JSON.stringify(s));t.inputs.dte=dte;t.quantitative.expectedMove=s.quantitative.expectedMove*(.2+i/35);
   if(i%3===0)t.technical.rankedLevels.support=t.technical.rankedLevels.support.slice(i%4);
   if(i%5===0)t.technical.rankedLevels.resistance=t.technical.rankedLevels.resistance.slice(i%4);
   const before=JSON.stringify(t),result=next(t);assert.equal(JSON.stringify(t),before);
   if(!dte){assert.deepEqual(result,old(t));continue;}
   const move=t.quantitative.expectedMove,gap=Math.max(.01,.1*t.technical.metrics.atr,.1*move),bands=[[.8,1.3],[.5,.85],[.25,.5]];
   for(const side of ['put','call']){
    let prior=Infinity;
    result[side].forEach((x,j)=>{
     if(!x)return;
     const d=(side==='put'?-1:1)*(x.price-t.spot);
     assert.ok(x.price>0&&d>0&&prior-d>=gap-1e-7);
     assert.ok(d/move>=bands[j][0]-1e-8&&d/move<=bands[j][1]+.01/move+1e-8);prior=d;
     assert.equal(!!x.insideHalfMove,d<.5*move);
     if(x.stage<=2)assert.ok(Math.abs(x.edge-x.price)>=Math.max(.1*t.technical.metrics.atr,move/15)-1e-7);
     if(x.stage<=2)assert.ok(t.technical.rankedLevels[side==='put'?'support':'resistance'].some(z=>z.evidence.match==='matched'&&(side==='put'?z.low:z.high)===x.edge));
     else assert.equal(x.stage,4);
    });
   }
  }
 }
 console.log('Passed four screenshot-shaped comparisons, quality/evidence checks, 400 unchanged blank-DTE scenarios and 2,400 varied selected-DTE scenarios.');
}
regression();
