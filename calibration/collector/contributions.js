'use strict';
const {observation,zones}=require('./schema');
const {hash,put,read}=require('./registry');
const DAY=86400000;
const dateKey=ms=>new Date(ms).toISOString().slice(0,10);
function signature(z){
  return z.map(v=>[v.side,v.tier,v.low,v.high].join('|')).sort().join(',');
}
function legacyPath(ticker,research,stamp){
  return 'research-index/'+dateKey(stamp)+'/'+hash(ticker+'|'+signature(research))+'/';
}
async function legacyMatch(bucket,r){
  for(const offset of [-DAY,0,DAY]){
    const [files]=await bucket.getFiles({prefix:legacyPath(r.ticker,r.research,r.reportAt+offset)});
    if(files.some(f=>Math.abs(Number(f.name.split('/').pop())-r.reportAt)<=3600000))return true;
  }
  return false;
}
function historical(saved,ticker,receivedAt){
  const original=Date.parse(saved?.result?.asOf), fields=saved?.result?.report?.levels;
  if(saved?.snapshot?.ticker!==ticker||!Number.isSafeInteger(original)||original<946684800000||
    original>receivedAt+300000||!Array.isArray(fields))return null;
  const research=zones(fields.slice(0,16).filter(z=>z&&['support','resistance'].includes(z.side)).map(
    z=>({side:z.side,tier:z.tier,low:z.low,high:z.high,kind:'research',type:'research'})),16);
  if(!research.length)return null;
  return {schema:2,origin:'historical',ticker,reportAt:original,capturedAt:original,receivedAt,
    feed:'iex',timeframe:'daily',policy:null,spot:null,atr:null,ranked:[],nearby:[],alternative:[],research,
    dte:Number.isInteger(saved.snapshot.dte)&&saved.snapshot.dte>=1&&saved.snapshot.dte<=90?saved.snapshot.dte:null};
}
async function create(bucket,path,value){
  try{await put(bucket,path,value);}catch(e){if(Number(e.code)!==412)throw e;}
}
async function collectRecord(bucket,uid,raw,stamp,eventId,loadSaved){
  let r;
  if(raw?.origin==='historical'){
    if(!/^[A-Z][A-Z0-9.-]{0,14}$/.test(raw.ticker)||!/^[-_a-zA-Z0-9]{1,100}$/.test(raw.historyId))return;
    const saved=await loadSaved(raw.ticker,raw.historyId);
    try{r=historical(saved,raw.ticker,stamp);}catch{return;}
    if(!r)return;
    if(!(await read(bucket,'config/legacy-index-ready.json')).value)throw Error('Legacy index pending');
    if(await legacyMatch(bucket,r))return;
  }else{
    try{r=observation(raw,stamp);}catch{return;}
    const reportAt=Number.isSafeInteger(raw.reportAt)&&raw.reportAt>=r.capturedAt-300000&&raw.reportAt<=stamp+300000?raw.reportAt:null;
    r={...r,origin:'automatic',reportAt};
    if(!reportAt)await create(bucket,legacyPath(r.ticker,r.research,r.capturedAt)+r.capturedAt,{indexed:true});
  }
  const key=r.reportAt?'runs/'+hash([uid,r.ticker,r.reportAt].join('|'))+'.json':
    dateKey(stamp)+'/'+hash(eventId)+'.json';
  await create(bucket,'observations/'+key,r);
  await create(bucket,'research-pending/'+key,{key});
}
module.exports={collectRecord,historical,signature,legacyPath};
