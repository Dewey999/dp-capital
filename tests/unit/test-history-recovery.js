'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const engine=require('../../v9-engine-refactor'),cal=require('../../assets/js/exchange-calendar');
const ui=fs.readFileSync(path.resolve(__dirname,'../../assets/js/market-intelligence.js'),'utf8');
const source=ui.split('// BEGIN structural history recovery')[1].split('// END structural history recovery')[0];
const {dpResolveStructuralHistory:resolve,dpVerifiedHistoryResponse:verified}=new Function('DPV9','dpExchange','dpHistoryWindow',source+';return {dpResolveStructuralHistory,dpVerifiedHistoryResponse}')(engine,cal,b=>b.slice(-750));
const now=Date.parse('2026-12-14T15:30:00Z'),ticker='TEST';
function fixture(ticker='TEST'){
 const bars=cal.expectedCompleted(now,210).map((date,i)=>{const p=100+.03*i+5*Math.sin(i/5)+1.5*Math.sin(i*1.7);return {date,open:p,high:p+1,low:p-1,close:p,volume:1e6};});
 // A large recent price gap defeats the original 60-session suffix fallback.
 const idx=190;for(const b of bars.slice(idx))for(const k of ['open','high','low','close'])b[k]*=1.4;
 const old={ticker,bars,historySource:'Alpaca SIP daily'};
 const p={symbol:ticker,feed:'sip',verified:true,adjustmentBasis:'split',basisId:'test-basis',lastSession:bars.at(-1).date,lastClose:bars.at(-1).close,corroboration:{[bars[idx].date]:{previousClose:bars[idx-1].close,open:bars[idx].open,close:bars[idx].close}}};
 const fresh={mode:'shadow-history-v2',ticker,bars:bars.map(b=>({...b,symbol:ticker,feed:'sip',basisId:p.basisId})),shadowProvenance:p,historyRetrievedAt:new Date(now-1000).toISOString()};
 return {old,fresh};
}
test('recent discontinuity recovers full history via verified provider response with no DTE',async()=>{
 const {old,fresh}=fixture(),calls=[];
 assert.match(engine.historyProblem(old.bars,now,ticker,'SIP',null),/discontinuity/);
 assert.equal(engine.technicalSnapshot({...old,inputs:{}},now).spot,null);
 const hist=await resolve(ticker,null,()=>true,async shadow=>{calls.push(shadow);return shadow?fresh:old;},null,'sip',()=>now);
 assert.deepEqual(calls,[false,true]);assert.equal(hist.bars.length,210);
 assert.equal(engine.historyProblem(hist.bars,now,ticker,'SIP',hist.provenance),null);
 const s=engine.technicalSnapshot({...hist,inputs:{}},now);
 assert(s.spot>0&&Number.isFinite(s.technical.metrics.rsi)&&Number.isFinite(s.technical.metrics.atr)&&Number.isFinite(s.technical.metrics.macd));
 assert.equal(s.historyFallback,null);
});
test('healthy history avoids retry; failed ordinary endpoint can recover',async()=>{
 const {old,fresh}=fixture();const healthy={...old,bars:old.bars.slice(0,0).concat(cal.expectedCompleted(now,100).map((date,i)=>({date,open:100+i/10,close:100+i/10,high:102+i/10,low:98+i/10,volume:1e6})))};
 let calls=0;assert.equal(await resolve(ticker,null,()=>true,async()=>{calls++;return healthy},null,'sip',()=>now),healthy);assert.equal(calls,1);
 const hist=await resolve(ticker,null,()=>true,async shadow=>{if(!shadow)throw Error('ordinary endpoint failed');return fresh;},null,'sip',()=>now);assert.equal(hist.bars.length,210);
});
test('reject wrong symbol/feed, stale timestamp, incomplete history, unverified basis and missing corroboration',async()=>{
 for(const mutate of [r=>r.ticker='OTHER',r=>r.shadowProvenance.feed='iex',r=>r.historyRetrievedAt='2020-01-01T00:00:00Z',r=>r.bars.splice(2,1),r=>r.shadowProvenance.verified=false,r=>r.shadowProvenance.corroboration={},r=>r.bars[200].symbol='OTHER',r=>r.bars[200].volume=-1]){
  const {old,fresh}=fixture();mutate(fresh);assert.equal(verified(fresh,ticker,'sip',now),null);
  const hist=await resolve(ticker,null,()=>true,async()=>fresh,old,'sip',()=>now);assert.equal(hist,old);
 }
});
test('selection changes abort recovery',async()=>{
 const {old,fresh}=fixture();let active=true;
 await assert.rejects(resolve(ticker,null,()=>active,async()=>{active=false;return fresh},old,'sip',()=>now),/Selection changed/);
});
for(const symbol of ['NVDA','AAPL','TSLA'])test(symbol+' recovers on first selection after temporary verification failure',async()=>{
 const {old,fresh}=fixture(symbol),calls=[];
 const hist=await resolve(symbol,null,()=>true,async shadow=>{
  calls.push(shadow);
  if(!shadow)return old;
  if(calls.length===2){
   if(symbol==='NVDA')throw Object.assign(Error('Unavailable'),{httpStatus:503});
   return {...fresh,shadowProvenance:null};
  }
  return fresh;
 },null,'sip',()=>now);
 assert.deepEqual(calls,[false,true,true]);
 const snapshot=engine.technicalSnapshot(hist,now);
 assert(snapshot.spot>0&&Number.isFinite(snapshot.technical.metrics.rsi));
});
test('rate limits stop verification and leave unverified levels blocked',async()=>{
 const {old}=fixture();let calls=0;
 const hist=await resolve(ticker,null,()=>true,async()=>{calls++;throw Object.assign(Error(),{httpStatus:429});},old,'sip',()=>now);
 assert.equal(calls,1);
 assert.equal(engine.technicalSnapshot(hist,now).spot,null);
});
