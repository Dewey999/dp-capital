'use strict';
// Offline adapter around the ACTUAL phase-2 reopen decision and toggle listener.
// No account login or data retrieval. Usage: node historical-reopen.cjs CHECKOUT
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const repo=path.resolve(process.argv[2]),src=fs.readFileSync(path.join(repo,'assets/js/market-intelligence.js'),'utf8'),engine=require(path.join(repo,'v9-engine-refactor.js')),cal=require(path.join(repo,'assets/js/exchange-calendar.js'));
function part(a,b){const lo=src.indexOf(a),hi=src.indexOf(b,lo);assert.ok(lo>=0&&hi>lo,a);return src.slice(lo,hi);}
const toggle=part("$('dpLocalAnalysis').addEventListener('toggle'","\n});")+ '\n});';
const code=[part('const dpHistoryWindows=','let optionContext='),part('function dpHistoryValidation(','function dpVerifiedHistoryResponse('),part('const dpSessionChecks=','function dpAnalysisInput('),part('var dpValidationView;',"$('dpLocalAnalysis').addEventListener('toggle'"),toggle].join('\n');
const freeze=Date.parse('2026-12-24T17:59:00Z');
const full=cal.expectedCompleted(freeze,201).map((date,i)=>{const close=100+2*Math.sin(i/10);return {date,close,open:close,high:close+1,low:close-1,volume:1000}});
const cases=[
 ['same validated reopened data',()=>{},true],
 ['authorize lost',s=>s.auth=false,false],
 ['user changed',s=>s.activeUid='different synthetic identity',false],
 ['credential generation',s=>s.dpCredentialGeneration++,false],
 ['Alpaca generation',s=>s.dpAlpacaGeneration++,false],
 ['new ticker selected',s=>s.target='OTHER',false],
 ['context ticker changed',s=>s.marketContext.ticker='OTHER',false],
 ['history ticker changed',s=>s.historyTicker='OTHER',false],
 ['array replaced even if equal',s=>s.bars=s.bars.slice(),false],
 ['source changed',s=>s.marketContext.historySource='Alpaca IEX daily',false],
 ['provenance changed',s=>s.marketContext.provenance={basisId:'different'},false],
 ['policy ID changed',s=>s.DPV9.levelPolicy='different',false],
 ['policy parameters changed',s=>s.DPV9.levelParameters={changed:true},false],
 ['exact early close invalidates suffix',s=>s.now=Date.parse('2026-12-24T18:00:00Z'),false],
 ['UTC date rollover',s=>s.now=Date.parse('2026-12-25T00:05:00Z'),false],
 ['closed detail recheck never clears DOM',s=>{s.dpCredentialGeneration++;s.detail.open=false},true],
];
const done=[];
for(const [label,change,reuse] of cases){
 const s={now:freeze,historyTicker:'SYN',target:'SYN',activeUid:'synthetic-A',auth:true,dpCredentialGeneration:1,dpAlpacaGeneration:1,marketContext:{ticker:'SYN',historySource:'Alpaca SIP daily'},bars:full,dpExchange:cal,DPV9:{...engine},jobs:0,text:null,detail:{open:true,addEventListener:(t,f)=>{assert.equal(t,'toggle');s.toggle=f}},body:{_key:'initial',clears:0,replaceChildren(){this.clears++;}},sameUser:u=>s.auth&&u===s.activeUid,val:()=>s.target,renderOptions:()=>s.jobs++,txt:(_,v)=>s.text=v};
 s.Date=class extends Date {static now(){return s.now}};s.$=id=>id==='dpLocalAnalysis'?s.detail:s.body;
 vm.createContext(s);vm.runInContext(code,s);vm.runInContext("dpValidationView={rows:dpHistoryWindow(bars),key:dpValidationKey(target)}",s);assert.equal(vm.runInContext('dpValidationCanReopen()',s),true,label);change(s);s.toggle();
 assert.equal(s.jobs,1,label);assert.equal(s.body.clears,reuse?0:1,label);assert.equal(s.body._key,reuse?'initial':null,label);assert.equal(s.text,reuse?null:'Calculating historical validation…',label);
 done.push({label,reuse,renderInvocations:s.jobs});
}
console.log(JSON.stringify({scope:'Actual JS toggle handler, guards, validation and engine with isolated mock DOM and clock, no native browser.',exact:done.length,cases:done},null,2));
