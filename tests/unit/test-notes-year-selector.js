const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../../assets/js/journal-notes.js'),'utf8');

function fixture(){
 class Element{
  constructor(tag){this.tagName=tag.toUpperCase();this.children=[];this.value='';this.open=false;this.disabled=false;this.attrs={}}
  append(...nodes){this.children.push(...nodes)}
  replaceChildren(...nodes){this.children=nodes}
  get options(){return this.children}
  setAttribute(n,v){this.attrs[n]=v}
  removeAttribute(n){delete this.attrs[n]}
  addEventListener(){}
  closest(){return null}
  close(){this.open=false}
 }
 const mount=new Element('div'),root=new Element('body'),manualYears=new Set(['2024']),messages=[];
 let response=null,confirmed=true,committed=true,mutations=0;
 const ctx={
  document:{getElementById:()=>mount,createElement:t=>new Element(t),documentElement:{dataset:{}},body:root,addEventListener(){}},
  Option:class{constructor(text,value){this.text=text;this.value=value}},
  authorized:true,activeUid:'test',auth:{currentUser:{uid:'test'}},currentAccount:'Main',dataRef:{},manualYears,dpNotesByAccount:{Main:{}},accounts:{Main:{}},
  dpPrompt:async()=>response,dpDialog:async()=>confirmed,mutateYears:async fn=>{mutations++;const copy=new Set(manualYears);fn(copy);if(committed){manualYears.clear();for(const y of copy)manualYears.add(y)}return {committed}},
  toast:m=>messages.push(m),window:{},clearTimeout,setTimeout,Intl,Date,console
 };
 vm.runInNewContext(source,ctx);
 const select=mount.children[0].children[2];
 return {ctx,select,manualYears,messages,get mutations(){return mutations},set response(v){response=v},set committed(v){committed=v},set confirmed(v){confirmed=v},async add(){select.value='add-year';select.onchange();await new Promise(setImmediate)},choose(v){select.value=v;select.onchange()},async remove(){select.value='remove-year';select.onchange();await new Promise(setImmediate)}};
}
test('Notes years include the shared registry and adding a new year selects and persists it',async()=>{
 const f=fixture(),current=String(new Date().getFullYear()),future=String(Number(current)+1);
 assert.ok(f.select.options.some(o=>o.value==='2024'));
 assert.equal(f.select.options.at(-2).value,'add-year');
 assert.equal(f.select.options.at(-1).value,'remove-year');
 f.response=future;await f.add();
 assert.equal(f.select.value,future);
 assert.equal(f.manualYears.has(future),true);
 assert.ok(f.select.options.some(o=>o.value===future));
 assert.equal(f.mutations,1);
});
test('cancel, invalid input and failed writes do not add or select a year',async()=>{
 const f=fixture(),original=f.select.value;
 for(const bad of [null,'2028x','1999','2101','']){
  f.response=bad;await f.add();assert.equal(f.select.value,original);
 }
 assert.equal(f.mutations,0);
 f.committed=false;f.response='2099';await f.add();
 assert.equal(f.select.value,original);assert.equal(f.manualYears.has('2099'),false);assert.equal(f.select.disabled,false);
 assert.ok(f.messages.some(m=>m.includes('Unable to save')));
});

test('removing a selected empty added year updates the registry and falls back to current year',async()=>{
 const f=fixture(),year='2024',current=String(new Date().getFullYear());
 f.choose(year);f.confirmed=false;await f.remove();
 assert.equal(f.select.value,year);assert.equal(f.mutations,0);
 f.confirmed=true;f.committed=false;await f.remove();
 assert.equal(f.select.value,year);assert.ok(f.manualYears.has(year));
 f.committed=true;await f.remove();
 assert.equal(f.select.value,current);assert.equal(f.manualYears.has(year),false);
 assert.ok(!f.select.options.some(o=>o.value===year));assert.equal(f.select.disabled,false);
});
test('current year and periods with any account records are protected',async()=>{
 const f=fixture();
 await f.remove();assert.equal(f.mutations,0);
 f.choose('2024');f.ctx.dpNotesByAccount.Other={n:{updatedAt:Date.parse('2024-06-01T12:00:00Z')}};
 await f.remove();assert.equal(f.mutations,0);
 delete f.ctx.dpNotesByAccount.Other;
 f.ctx.accounts.Other={trades:[{date:'2024-06-01'}]};
 await f.remove();assert.equal(f.mutations,0);
 f.ctx.accounts.Other={interest:[{month:'2024-06'}]};
 await f.remove();assert.equal(f.mutations,0);
 f.ctx.accounts.Other={openJournal:[{openDate:'2024-06-01'}]};
 await f.remove();assert.equal(f.mutations,0);assert.ok(f.manualYears.has('2024'));
});
test('remote year removal also drops a selected empty year',()=>{
 const f=fixture();f.choose('2024');f.manualYears.delete('2024');f.ctx.window.dpNotesRefresh();
 assert.equal(f.select.value,String(new Date().getFullYear()));
 assert.ok(!f.select.options.some(o=>o.value==='2024'));
});
