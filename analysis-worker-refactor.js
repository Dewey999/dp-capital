/* Worker and synchronous paths use the same immutable history contract. */
'use strict';
importScripts('assets/js/exchange-calendar.js?v=2','quant-layer.js?v=unified1','v9-engine-refactor.js?v=v5-structural-preview2');
let dataset=null;
self.onmessage=e=>{
 const m=e.data;
 try{
  if(!m||!Number.isSafeInteger(m.id)||!Number.isFinite(m.now)||!m.input||!m.policy)throw Error('Invalid analysis request');
  if(m.dataset){if(!Array.isArray(m.dataset.bars))throw Error('Invalid historical dataset');dataset=Object.freeze(m.dataset.bars.map(b=>Object.freeze(b)));}
  if(!dataset)throw Error('Missing historical dataset');
  const snapshot=DPV9.technicalSnapshot({...m.input,bars:dataset},m.now,m.policy);
  self.postMessage({id:m.id,ok:true,snapshot});
 }catch{self.postMessage({id:m?.id,ok:false});}
};
