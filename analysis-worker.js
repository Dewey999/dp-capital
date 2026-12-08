/* UI-thread isolation only. The production calculation engine is unchanged. */
'use strict';
importScripts('calibration/collector/policies.js?v=1','v9-engine.js?v=continuous1');
let dataset=null,policyKey='';
self.onmessage=e=>{
 const m=e.data;
 try{
  if(!m||!Number.isSafeInteger(m.id)||!Number.isFinite(m.now)||!m.input||!m.policy)throw Error('Invalid analysis request');
  if(m.dataset){if(!Array.isArray(m.dataset.bars)||!m.dataset.ind)throw Error('Invalid historical dataset');dataset=m.dataset;}
  if(!dataset)throw Error('Missing historical dataset');
  const key=JSON.stringify(m.policy);
  if(key!==policyKey){if(!DPV9.applyLevelPolicy(m.policy))throw Error('Unsupported level policy');policyKey=key;}
  const snapshot=DPV9.technicalSnapshot({...m.input,bars:dataset.bars,ind:dataset.ind},m.now);
  self.postMessage({id:m.id,ok:true,snapshot});
 }catch{self.postMessage({id:m?.id,ok:false});}
};
