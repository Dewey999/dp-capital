/* Used verbatim by the browser, collector and scheduled market replay. */
(function(root){
  'use strict';
  const grid=Object.freeze({
    cluster:[.25,.35,.5,.75], retestPreference:[0,.25,.5,.75],
    recency:[30,45,60], reactionWeight:[.25,.5,.75], volumeWeight:[0,.25,.5],
    breakMargin:[.2,.25,.35], retestWidth:[.15,.2,.3], reactionATR:[.4,.5,.65],
    volumeRatio:[1.1,1.25,1.5], weeklyBonus:[0,.5,1], rankReach:[0,.15,.3]
  });
  const defaults=Object.freeze({cluster:.35,retestPreference:0,recency:45,reactionWeight:.5,
    volumeWeight:.25,breakMargin:.25,retestWidth:.2,reactionATR:.5,volumeRatio:1.25,weeklyBonus:0,rankReach:0});
  function normalize(p){
    const legacy=typeof p==='string';
    if(legacy){
      if(!['distance-v1','confirmed-retest-v1'].includes(p))return null;
      p={schema:1,id:p,params:{...defaults,retestPreference:p==='distance-v1'?0:.5}};
    }
    if(p?.schema!==1||typeof p.id!=='string'||!p.params||Object.keys(p.params).length!==Object.keys(grid).length)return null;
    if(Object.keys(grid).some(k=>!grid[k].includes(p.params[k])))return null;
    const params=Object.fromEntries(Object.keys(grid).map(k=>[k,p.params[k]]));
    const id='sr1-'+Object.keys(grid).map(k=>grid[k].indexOf(params[k])).join('');
    if(p.id!==id && !(legacy || ['distance-v1','confirmed-retest-v1'].includes(p.id)&&
       Object.keys(grid).every(k=>params[k]===(k==='retestPreference'&&p.id==='confirmed-retest-v1'?.5:defaults[k]))))return null;
    return Object.freeze({schema:1,id:p.id,params:Object.freeze(params)});
  }
  function neighbors(base){
    base=normalize(base);if(!base)throw Error('Incompatible baseline');
    const out=[];
    for(const [key,values] of Object.entries(grid)){
      for(const i of [values.indexOf(base.params[key])-1, values.indexOf(base.params[key])+1]){
        if(i<0||i>=values.length)continue;
        const params={...base.params,[key]:values[i]};
        const id='sr1-'+Object.keys(grid).map(k=>grid[k].indexOf(params[k])).join('');
        out.push(normalize({schema:1,id,params}));
      }
    }
    return out;
  }
  const api={normalize,neighbors,defaults};
  if(typeof module!=='undefined')module.exports=api;
  root.DPLevelPolicies=api;
})(globalThis);
