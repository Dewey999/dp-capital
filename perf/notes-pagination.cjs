// Source-extracted, deterministic control for the existing Notes pagination race.
// The synthetic scroll is NOT evidence of a browser actionability event. It
// witnesses the exact app behavior if an offscreen Load more is scrolled into view.
'use strict';
const {readFileSync}=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const roots=process.argv.slice(2);
function witness(root){
 const s=readFileSync(path.join(root,'assets/js/journal-notes.js'),'utf8');
 const a=s.indexOf('  function refresh(){'),b=s.indexOf('  function card(n){');
 assert.ok(a>=0&&b>a);
 const refreshAndScroll=s.slice(a,b);
 const entrySource=`
 const pageSize=20,scope='owner/Main',yearNow=String(new Date().getFullYear());
 let year=yearNow,month='all',limit=20,fingerprint='',expanded=new Set();
 const manualYears=new Set(),all=Array.from({length:25},(_,i)=>({id:'n'+i,title:'Note '+i,updatedAt:new Date(Number(year),5,1,i).getTime(),body:'Note',pinned:i===24}));
 const rows=()=>all,allowed=()=>true,visible=()=>true,identity=()=>scope,reset=()=>{throw Error('unexpected full reset')};
 function Option(text,value){Object.assign(this,{text,value})}
 const addYearValue='add-year',removeYearValue='remove-year';
 const years={value:'',options:[],replaceChildren(...x){this.options=x}};
 const months={value:''};
 const node=(tag,cls,text)=>({tagName:tag.toUpperCase(),className:cls,textContent:text});
 const btn=(text,onclick)=>Object.assign(node('button','secondary',text),{onclick});
 const card=n=>Object.assign(node('article','dp-note',n.title),{id:n.id});
 const list={children:[],scrollTop:0,clientHeight:585,scrollHeight:0,
   replaceChildren(...newChildren){this.children.forEach(el=>{el.isConnected=false});this.children=[];for(const el of newChildren)this.append(el);},
   append(el){el.isConnected=true;this.children.push(el);this.scrollHeight=this.children.length*110;},
   addEventListener(event,handler){this[event]=handler},
   get lastElementChild(){return this.children.at(-1)}
 };
 ${refreshAndScroll}
 const notes=()=>list.children.filter(c=>c.tagName==='ARTICLE').map(c=>c.id);
 const run=(mode)=>{
   limit=pageSize;fingerprint='';list.scrollTop=0;refresh();
   const button=list.lastElementChild,before=notes();
   if(mode==='scroll') {list.scrollTop=list.scrollHeight-list.clientHeight;list.scroll({type:'scroll',target:list});}
   else button.onclick();
   return {before:before.length,after:notes().length,remainingButton:list.lastElementChild?.tagName==='BUTTON',oldButtonDetached:!button.isConnected,ids:notes(),pinnedFirst:notes()[0]==='n24'};
 };
 return {explicitButton:run('click'),scrollToBottom:run('scroll')};
 `;
 return new Function(entrySource)();
}
const result=roots.map(root=>({label:path.basename(root),...witness(root)}));
for(const x of result){for(const mode of ['explicitButton','scrollToBottom']){
  const v=x[mode];assert.equal(v.before,20);assert.equal(v.after,25);assert.equal(v.remainingButton,false);assert.equal(v.oldButtonDetached,true);assert.equal(v.pinnedFirst,true);assert.equal(new Set(v.ids).size,25);
 }assert.deepEqual(x.explicitButton.ids,x.scrollToBottom.ids)}
if(result.length===2){assert.deepEqual(result[0].scrollToBottom,result[1].scrollToBottom);assert.deepEqual(result[0].explicitButton,result[1].explicitButton)}
console.log(JSON.stringify({limitation:'The DOM methods and scroll geometry are mocked. This deterministic unit witness proves source behavior following bottom scroll, not that Playwright fired the event on the failed run.',result},null,2));
