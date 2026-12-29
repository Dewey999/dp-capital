const {test}=require('node:test'), assert=require('node:assert/strict'), fs=require('node:fs'), vm=require('node:vm'), {execFileSync}=require('node:child_process');
const path=require('node:path'), root=path.resolve(__dirname,'../..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const metadata=JSON.parse(read('release.json')), source=read('assets/js/software-update.js'), html=read('index.html');
function harness() {
 const nodes={}, documentEvents={}, windowEvents={}, requests=[], navigation=[], timers=[], queued=[];
 function node(){return {hidden:false,disabled:false,dataset:{},events:{},children:[], setAttribute(k,v){this[k]=v},addEventListener(k,v){this.events[k]=v},replaceChildren(...v){this.children=v},showModal(){this.open=true},focus(){this.focused=true}}}
 const summary=node(), get=id=>nodes[id]??=node();
 get('profileMenu').querySelector=()=>summary;
 const document={baseURI:'https://dewey999.github.io/dp-capital/',hidden:false,getElementById:get,querySelector:()=>({content:metadata.version}),createElement:node,addEventListener(k,v){documentEvents[k]=v}};
 const window={addEventListener(k,v){windowEvents[k]=v}};
 const location={href:'https://dewey999.github.io/dp-capital/?vault=device#section',replace(url){navigation.push(url)}};
 class DOMParser {parseFromString(value){return {querySelector:()=>({content:value})}}}
 let response={version:metadata.version,notes:['Initial note']};
 let pending=null;
 const fetch=async (url,opts)=>{requests.push({url:String(url),opts});const value=queued.length?queued.shift():response;if(value instanceof Error)throw value;if(value==='wait')return await new Promise(resolve=>pending=resolve);return {ok:true,json:async()=>value,text:async()=>value}};
 vm.runInNewContext(source,{URL,document,window,location,Date,DOMParser,AbortController,fetch,setTimeout:()=>1,clearTimeout(){},setInterval(fn,ms){timers.push({fn,ms})}});
 const flush=()=>new Promise(resolve=>setImmediate(resolve));
 return {get,summary,document,documentEvents,windowEvents,requests,navigation,timers,queued,flush,respond:v=>response=v,resolve:v=>pending({ok:true,json:async()=>v})};
}
const next={version:'2026.12.24.1',notes:['New <script> note']};
test('release integrity and placement; removes only manual refresh controls',()=>{
 execFileSync(process.execPath,['scripts/prepare-release.cjs','--check'],{cwd:root});
 assert.ok(html.indexOf('id="dpSettingsOpen"')<html.indexOf('id="dpUpdateOpen"')&&html.indexOf('id="dpUpdateOpen"')<html.indexOf('id="signOutBtn"'));
 assert.doesNotMatch(html,/id="dpOverviewRefresh"|aria-label="Refresh quotes now"/);
 assert.doesNotMatch(read('assets/js/market-intelligence.js'),/dpOverviewRefresh/);
 assert.match(read('assets/js/market-intelligence.js'),/setInterval\(\(\)=>\{if\(overviewCredential/);
 assert.match(html,/aria-label="Manage watchlist"/);
});
test('startup, active interval, foreground and manual check; no requests while hidden',async()=>{
 const h=harness();await h.flush();
 assert.equal(h.requests.length,1);assert.equal(h.get('dpUpdateDot').hidden,true);
 assert.match(h.get('dpUpdateMenuStatus').textContent,/up to date/);
 assert.equal(h.timers[0].ms,300000);
 h.document.hidden=true;h.timers[0].fn();h.documentEvents.visibilitychange();await h.flush();assert.equal(h.requests.length,1);
 h.respond(next);h.document.hidden=false;h.documentEvents.visibilitychange();await h.flush();
 assert.equal(h.get('dpUpdateDot').hidden,false);assert.equal(h.get('dpUpdateApply').hidden,false);
 assert.equal(h.get('dpUpdateNotesList').children[0].textContent,next.notes[0]);
 assert.match(h.summary['aria-label'],/update available/);
 h.get('dpUpdateOpen').events.click();assert.equal(h.get('dpUpdateDialog').open,true);assert.equal(h.get('profileMenu').open,false);
 h.get('dpUpdateDialog').events.close();assert.equal(h.summary.focused,true);
 h.respond(metadata);h.get('dpUpdateCheck').events.click();await h.flush();assert.equal(h.get('dpUpdateDot').hidden,true);
 h.timers[0].fn();await h.flush();assert.equal(h.requests.length,4);
 assert.equal(new Set(h.requests.map(r=>r.url)).size,h.requests.length);
 for(const r of h.requests){assert.equal(r.opts.cache,'no-store');assert.match(r.url,/\/dp-capital\/release\.json\?_dp_check=/)}
});
test('reload only after newly fetched manifest and matching HTML; keeps query and fragment',async()=>{
 const h=harness();await h.flush();h.respond(next);h.get('dpUpdateCheck').events.click();await h.flush();
 h.queued.push(next,metadata.version);h.get('dpUpdateApply').events.click();await h.flush();
 assert.equal(h.navigation.length,0);assert.match(h.get('dpUpdateStatus').textContent,/still publishing/);
 h.queued.push(next,next.version);h.get('dpUpdateApply').events.click();await h.flush();
 assert.equal(h.navigation.length,1);const url=new URL(h.navigation[0]);assert.equal(url.searchParams.get('vault'),'device');assert.equal(url.hash,'#section');assert.match(url.searchParams.get('_dp_release'),/^2026\.12\.24\.1-/);
 assert.equal(url.origin,'https://dewey999.github.io');
});
test('offline, malformed metadata and concurrent checks are safe; rollback also detected',async()=>{
 const h=harness();await h.flush();h.respond(new Error('offline'));h.get('dpUpdateCheck').events.click();await h.flush();
 assert.equal(h.get('dpUpdateDot').hidden,true);assert.match(h.get('dpUpdateStatus').textContent,/Could not check/);
 h.respond({version:'<bad>',notes:[]});h.documentEvents.visibilitychange();await h.flush();assert.equal(h.get('dpUpdateDot').hidden,true);
 h.queued.push('wait');h.get('dpUpdateCheck').events.click();h.documentEvents.visibilitychange();h.timers[0].fn();await h.flush();assert.equal(h.requests.length,4);
 h.resolve({version:'2026.12.22.1',notes:['Rollback']});await h.flush();assert.equal(h.get('dpUpdateDot').hidden,false);
 h.queued.push(metadata);h.get('dpUpdateApply').events.click();await h.flush();assert.equal(h.navigation.length,0);assert.equal(h.get('dpUpdateDot').hidden,true);
});
test('short build date keeps same-day updates detectable',async()=>{
 const h=harness();await h.flush();
 const day=metadata.version.slice(0,8);
 const label=h.get('dpUpdateCurrent');
 assert.equal(label.ariaDescription,metadata.version);
 assert.equal(label.textContent,new Date(day.slice(0,4)+'-'+day.slice(4,6)+'-'+day.slice(6)).toLocaleDateString('en-US',{dateStyle:'medium',timeZone:'UTC'}));
 h.respond({version:day+'.235959.001',notes:['Fix']});
 h.get('dpUpdateCheck').events.click();await h.flush();
 assert.equal(h.get('dpUpdateApply').hidden,false);
 assert.equal(h.get('dpUpdateStatus').textContent,'An update is available.');
 assert.equal(h.get('dpUpdateNotesTitle').textContent,'What’s new');
});
