'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const source=fs.readFileSync(path.resolve(__dirname,'../../assets/js/journal.js'),'utf8');
function extract(a,b){const i=source.indexOf(a),j=source.indexOf(b,i);assert.ok(i>=0&&j>i);return source.slice(i,j);}
const helpers=extract('function resolveOpenTotalPremium(','function addOpenPosition(')+extract('function applyPositionClose(','function renderOpenPositions()');
function fixture(){
 const state={openJournal:[{id:'position-1',ticker:'TEST',type:'Put',contracts:1,premium:2}],trades:[]};
 const statuses=[],messages=[];
 const mutation=extract('function mutateAccount(','function mutateYears(');
 const api=new Function('dataRef','normalizeAccount','setStatus','console','currentAccount','toast',mutation+helpers+';return {applyPositionClose,closeOpenPositionToTrades,mutateAccount};')(
  {child(){return this;},async transaction(fn){await Promise.resolve();const next=fn(structuredClone(state));if(next===undefined)return {committed:false};Object.assign(state,next);return {committed:true};}},
  a=>({...a,trades:a.trades||[],openJournal:a.openJournal||[]}),s=>statuses.push(s),{error(){}},'Main',s=>messages.push(s));
 const form=()=>({closest(){return {dataset:{positionId:'position-1'}};},reportValidity(){return true;},elements:{closePremium:{value:'0.50',validity:{badInput:false}},closeDate:{value:'2026-12-11'}},querySelector(){return this.button??={disabled:false};}});
 return {state,api,form,messages,statuses};
}
test('two clients closing the same position realize precisely one trade',async()=>{
 const {state,api,form,messages}=fixture();
 await Promise.all([api.closeOpenPositionToTrades(form()),api.closeOpenPositionToTrades(form())]);
 assert.equal(state.openJournal.length,0);assert.equal(state.trades.length,1);
 const trade=state.trades[0];assert.equal(trade.id,'close-position-1');assert.equal((trade.premium-trade.closePremium)*trade.contracts*100,150);
 assert.equal(messages.length,1);
});
test('replayed mutation is deterministic and uses authoritative premium',()=>{
 const {api,state}=fixture();state.openJournal[0].totalPremium=250;
 const retry=structuredClone(state);
 assert.equal(api.applyPositionClose(state,'position-1',.5,'2026-12-11'),true);
 assert.equal(api.applyPositionClose(retry,'position-1',.5,'2026-12-11'),true);
 assert.deepEqual(state,retry);assert.equal(state.trades[0].premium,2.5);
 assert.equal(api.applyPositionClose(state,'position-1',.5,'2026-12-11'),false);
});
test('missing position aborts; failed writes return false',async()=>{
 const {api,state}=fixture();
 assert.equal(await api.mutateAccount('Main',a=>api.applyPositionClose(a,'missing',.5,'2026-12-11')),false);
 assert.equal(state.openJournal.length,1);assert.equal(state.trades.length,0);
 const fn=new Function('dataRef','normalizeAccount','setStatus','console',extract('function mutateAccount(','function mutateYears(')+';return mutateAccount;')(
  {child(){return this;},transaction(){return Promise.reject(Error('denied'));}},a=>a,()=>{},{error(){}});
 assert.equal(await fn('Main',()=>{}),false);
});
test('direct options reject invalid contract counts and preserve form on failed save',async()=>{
 const elements=new Map(Object.entries({ticker:'TEST',type:'Put',premium:'2',closePremium:'.5',strike:'125',expiration:'2026-12-18',date:'2026-12-11',contracts:'1'}).map(([k,value])=>[k,{value,validity:{badInput:false}}]));
 elements.set('msg',{textContent:'',className:'',dataset:{}});
 let saves=0,allow=false,edit=false;
 const add=new Function('document','mutateAccount','currentAccount','newId','todayStr','setTimeout',extract('function journalDraft(','function openInterestManager()')+';return addTrade;')(
  {getElementById:id=>elements.get(id)},async()=>{saves++;if(edit)elements.get('ticker').value='NEW';return allow;},'Main',()=> 'trade',()=> '2026-12-11',()=>{});
 for(const invalid of ['0','-1','1.5','NaN']){elements.get('contracts').value=invalid;await add();assert.equal(saves,0);}
 elements.get('contracts').value='1';await add();assert.equal(saves,1);assert.equal(elements.get('ticker').value,'TEST');assert.match(elements.get('msg').textContent,/Could not save/);
 allow=true;await add();assert.equal(saves,2);assert.equal(elements.get('ticker').value,'');assert.match(elements.get('msg').textContent,/Trade added/);
 elements.get('ticker').value='TEST';elements.get('premium').value='1';edit=true;await add();
 assert.equal(saves,3);assert.equal(elements.get('ticker').value,'NEW');
});
test('CSV text is neutralized without changing numeric P&L',()=>{
 const fn=new Function(extract('function csvJournalText(','function exportCSV()')+';return csvJournalText;')();
 for(const s of ['=1+1',' +1','-2','@SUM(A1)','\tfoo','\rfoo','\nfoo'])assert.equal(fn(s),"'"+s);
 assert.equal(fn('NVDA'),'NVDA');assert.equal(fn(''), '');
 assert.match(extract('function exportCSV()','/* ---------- live alpaca watchlist'),/calculatePnL\(t\)\.toFixed\(2\), csvJournalText\(t.notes\)/);
});
