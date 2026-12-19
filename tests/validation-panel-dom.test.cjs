'use strict';
// Minimal DOM contract harness, not a real browser. Runs actual panel script.
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),test=require('node:test'),assert=require('node:assert/strict');
const script=fs.readFileSync(path.join(__dirname,'../assets/js/observation-panel.js'),'utf8');
function element(){
 return {hidden:false,open:false,dataset:{},textContent:'',title:'',events:{},setAttribute(){},removeAttribute(k){delete this[k];},
 addEventListener(k,fn){this.events[k]=fn;},click(){this.events.click?.();},before(v){this.beforeNode=v;},closest(){return null;},showModal(){this.open=true;},close(){this.open=false;this.events.close?.();}};
}
function harness(owner=true){
 let panel,button,listener,requests=0,pending,respond;
 const doc={body:{append(p){panel=p;}},getElementById(){return signout;},createElement(tag){
  const e=element();if(tag==='button'){button=e;return e;}
  const by=new Map(),cells=[];
  Object.defineProperty(e,'innerHTML',{set(html){
   for(const m of html.matchAll(/data-(field|metric|strike)="([^"]+)"/g)){
    const c=element();c.dataset[m[1]]=m[2];by.set('[data-'+m[1]+'="'+m[2]+'"]',c);if(m[1]!=='field')cells.push(c);
   }
   for(const k of ['status','close','exceptions','refresh'])by.set('[data-'+k+']',element());
  }});
  e.querySelector=k=>by.get(k);e.querySelectorAll=k=>cells.filter(c=>k.includes('[data-metric]')&&c.dataset.metric||k.includes('[data-strike]')&&c.dataset.strike);
  return e;
 }};
 const signout=element(),auth={currentUser:{uid:owner?'owner':'other',getIdToken:async()=> 'fixture'},onAuthStateChanged(fn){listener=fn;fn(this.currentUser);}};
 const context={document:doc,auth,ownerUid:'owner',activeUid:auth.currentUser.uid,authorized:true,AbortController,fetch:async(url,o)=>{requests++;assert.equal(o.headers.Authorization,'Bearer fixture');return pending?new Promise(r=>respond=r):{ok:true,json:async()=>payload};}};
 const b={opportunities:127,unavailable:126,pending:0,unverified:0,sealed:0,evaluated:1,contact:1,gapThrough:0,held:1,reaction:1,reactionKnown:1,otm:1,atm:0,touched:0,meanDistance:.05},report={schema:1,protocol:'v1-2026-pilot',cutoff:'2026-12-31',asOf:'2026-12-18T22:00:00Z',sessions:1,evaluatedSessions:1,zones:{},strikes:{}};
 for(const t of ['Immediate','Intermediate','Intermediate 2','Major structural'])for(const s of ['support','resistance'])report.zones[t+'/'+s]=b;
 for(const d of [1,4,7,14,30])for(const s of ['put','call'])for(let i=0;i<3;i++)report.strikes[d+'/'+s+'/'+i]=b;
 const payload={schema:1,engineCommit:'a1bff77417fc6c7ad23a7ab7c5f2a877cd402891',universe:127,archivedSessions:1,latest:{session:'2026-12-15',counts:{captured:127},unavailable:[]},checkedAt:'2026-12-18T22:00:00Z',report,scoring:'verified-pilot-report'};
 vm.runInNewContext(script,context);
 return {button,get panel(){return panel;},get requests(){return requests;},delay(){pending=true;},resolve(){respond({ok:true,json:async()=>payload});},logout(){auth.currentUser=null;context.activeUid=null;listener(null);}};
}
const tick=()=>new Promise(r=>setImmediate(r));
test('owner panel is lazy, reports counts, and clears on close',async()=>{
 const h=harness();assert.equal(h.requests,0);assert.equal(h.panel,undefined);h.button.click();await tick();
 assert.equal(h.requests,1);assert.match(h.panel.querySelector('[data-status]').textContent,/pilot outcomes/);
 assert.match(h.panel.querySelector('[data-metric="Immediate/support"]').textContent,/100.0% \(1\/1\)/);
 assert.match(h.panel.querySelector('[data-strike="4/put"]').title,/mean distance 5.00%/);
 h.panel.close();assert.equal(h.panel.querySelector('[data-strike="4/put"]').textContent,'—');
});
test('nonowner cannot open or fetch; pending response discarded after logout',async()=>{
 const other=harness(false);assert.equal(other.button.hidden,true);other.button.click();await tick();assert.equal(other.requests,0);
 const owner=harness();owner.delay();owner.button.click();await tick();owner.logout();owner.resolve();await tick();
 assert.equal(owner.panel.open,false);assert.equal(owner.panel.querySelector('[data-strike="4/put"]').textContent,'—');
});
