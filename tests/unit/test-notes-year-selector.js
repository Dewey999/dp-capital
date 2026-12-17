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
 let response=null,committed=true,mutations=0;
 const ctx={
  document:{getElementById:()=>mount,createElement:t=>new Element(t),documentElement:{dataset:{}},body:root,addEventListener(){}},
  Option:class{constructor(text,value){this.text=text;this.value=value}},
  authorized:true,activeUid:'test',auth:{currentUser:{uid:'test'}},currentAccount:'Main',dataRef:{},manualYears,dpNotesByAccount:{Main:{}},
  dpPrompt:async()=>response,mutateYears:async fn=>{mutations++;const copy=new Set(manualYears);fn(copy);if(committed){manualYears.clear();for(const y of copy)manualYears.add(y)}return {committed}},
  toast:m=>messages.push(m),window:{},clearTimeout,setTimeout,Intl,Date,console
 };
 vm.runInNewContext(source,ctx);
 const select=mount.children[0].children[2];
 return {ctx,select,manualYears,messages,get mutations(){return mutations},set response(v){response=v},set committed(v){committed=v},async add(){select.value='add-year';select.onchange();await new Promise(setImmediate)}};
}
test('Notes years include the shared registry and adding a new year selects and persists it',async()=>{
 const f=fixture(),current=String(new Date().getFullYear()),future=String(Number(current)+1);
 assert.ok(f.select.options.some(o=>o.value==='2024'));
 assert.equal(f.select.options.at(-1).value,'add-year');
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
