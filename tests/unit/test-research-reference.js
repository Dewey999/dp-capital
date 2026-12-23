'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const source=require('./read-dashboard.cjs')(),exchange=require('../../assets/js/exchange-calendar.js');
const helpers=source.slice(source.indexOf('function arValidatedQuote('),source.indexOf('function arUpdateLiveDistances('));
const now=Date.parse('2026-12-23T15:00:00Z'),stamp=new Date(now-1000).toISOString();
const q={symbol:'SPCX',price:157.97,asOf:stamp,source:'Finnhub stock trade'};
function funcs(deps={}){
 const keys=['dpExchange',...Object.keys(deps)];
 return new Function(...keys,helpers+';return {arValidatedQuote,arAcquireReference,arReferenceMatches,arDistanceText};')(exchange,...Object.values(deps));
}
test('recent timestamped symbol quote passes, stale, future, cached or mismatched fail',()=>{
 const {arValidatedQuote:v}=funcs();
 assert.equal(v(q,'SPCX',now).price,157.97);
 for(const bad of [{...q,price:0},{...q,symbol:'NVDA'},{...q,cached:true},{...q,asOf:new Date(now-121000).toISOString()},{...q,asOf:new Date(now+1).toISOString()}])assert.equal(v(bad,'SPCX',now),null);
 assert.equal(v({...q,source:'Alpaca IEX (single exchange)'},'SPCX',now,'iex').source,'Alpaca IEX (single exchange)');
 assert.equal(v({...q,source:'Alpaca SIP'},'SPCX',now,'iex'),null);
});
test('closed session admits last reported near latest close only',()=>{
 const {arValidatedQuote:v}=funcs(),closed=Date.parse('2026-12-26T16:00:00Z'),last=exchange.expectedCompleted(closed,1)[0],close=exchange.closeTime(last);
 assert.equal(v({...q,asOf:new Date(close-5000).toISOString()},'SPCX',closed).session,'last-reported');
 assert.equal(v({...q,asOf:new Date(close-3600000).toISOString()},'SPCX',closed),null);
});
test('model must attest exact supplied reference, no silent report substitution',()=>{
 const {arReferenceMatches:m}=funcs(),ref={...q,session:'regular'},r={referenceStatus:'verified',referenceQuote:ref,report:{quote:{price:157.97,asOf:stamp},strikeLevels:{referencePrice:157.97}}};
 assert.ok(m(r,ref));assert.equal(m({...r,referenceStatus:'legacy'},ref),false);
 assert.equal(m({...r,report:{quote:{price:153.18}}},ref),false);
 assert.equal(m({...r,report:{quote:{price:157.97,asOf:stamp},strikeLevels:{referencePrice:153.18}}},ref),false);
});
test('distance rebases without moving saved strike and flags crossing',()=>{
 const {arDistanceText:d}=funcs();
 assert.equal(d(150,157.97,'put'),'-5.05%');
 assert.equal(d(155,157.97,'call'),'-1.88% · ITM');
 assert.equal(d(155,157.97,'resistance'),'-1.88% · crossed');
});
test('explicit quote acquisition uses existing refresh and one fallback, no extra AI call',async()=>{
 const calls=[],fresh={...q,asOf:new Date().toISOString()};
 const {arAcquireReference:a}=funcs({dpHasFinn:()=>true,refreshQuotes:async()=>calls.push('refresh'),dpSharedQuote:()=>null,dpHasKeys:()=>true,dpCredentials:()=>({feed:'iex'}),dpMarket:async(path,body)=>{calls.push(path);return {quotes:{SPCX:{...fresh,source:'Alpaca IEX (single exchange)'}}}}});
 // Use actual calendar only where supported by runtime; synthetic acquisition via Date replacement if needed.
 if(exchange.state(Date.now()).market==='unknown')await assert.rejects(a('SPCX',()=>true),/No recent/);
 else assert.equal((await a('SPCX',()=>true)).source,'Alpaca IEX (single exchange)');
 assert.deepEqual(calls,['refresh','quotes']);
 assert.match(source,/referenceQuoteVersion===1/);assert.match(source,/explicitResearch:true,context,referenceQuote/);
});
