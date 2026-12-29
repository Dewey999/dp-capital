'use strict';
const test=require('node:test'), assert=require('node:assert/strict'), fs=require('node:fs'), path=require('node:path');
const root=path.resolve(__dirname,'../..'),read=f=>fs.readFileSync(path.join(process.env.DP_OVERVIEW_TEST_SOURCE||root,f),'utf8');
function section(src,a,b){const i=src.indexOf(a),j=src.indexOf(b,i);assert.ok(i>=0&&j>i);return src.slice(i,j);}
// Execute the actual reset, paint and animation functions against a minimal DOM.
// In particular, do not emulate reset's field deletion or logo-reuse decisions.
function harness(){
 let now=Date.parse('2026-12-24T15:31Z'),created=0,logos=0,cacheReads=0;
 const matches=(el,s)=>s[0]==='.'?el.className.split(' ').includes(s.slice(1)):el.tag===s;
 class El{
  constructor(tag='div'){this.tag=tag;this.children=[];this.parent=null;this.dataset={};this.className='';this.textContent='';this.ariaDescription='';this.hidden=false;created++;this.classList={add:(...c)=>this.className=[...new Set([...this.className.split(' ').filter(Boolean),...c])].join(' '),remove:(...c)=>this.className=this.className.split(' ').filter(x=>!c.includes(x)).join(' '),toggle:c=>this.className.split(' ').includes(c)?this.classList.remove(c):this.classList.add(c)};}
  get firstChild(){return this.children[0]||null;}
  append(...rows){for(const r of rows){r.parent=this;this.children.push(r);}}
  replaceChildren(...rows){this.children=[];this.append(...rows);}
  replaceWith(el){this.parent.children[this.parent.children.indexOf(this)]=el;el.parent=this.parent;}
  querySelector(s){if(s.includes(',')){for(const x of s.split(',')){const found=this.querySelector(x);if(found)return found;}return null;}if(s.includes('>')){const [a,b]=s.split('>');return this.querySelector(a)?.children.find(c=>matches(c,b))||null;}for(const c of this.children){if(matches(c,s))return c;const found=c.querySelector(s);if(found)return found;}return null;}
  removeAttribute(s){if(s==='data-stale')delete this.dataset.stale;else if(s==='class')this.className='';else if(s==='aria-description')this.ariaDescription='';else throw Error('Unknown attribute '+s);}
 }
 const host=new El(), latest=new El(),cache={},logoCache=new Map(),elements={dpOverview:host,dpOverviewLatest:latest};
 const api={host,latest,cache,logoCache,stamp:()=>new Date(now).toISOString(),clock:()=>now,advance:ms=>now+=ms,counts:()=>({created,logos}),readCache:()=>{cacheReads++;return cache},cacheReads:()=>cacheReads,$(id){return elements[id];},createElement:t=>new El(t),logo(t){logos++;const el=new El('span');el.className='v908-logo';const failed=logoCache.get(t);if(failed?.url!==null||now-failed.at>=600000){const img=new El(t==='ETH/USD'?'svg':'img');el.append(img);}return el;}};
 const market=read('assets/js/market-intelligence.js'),journal=read('assets/js/journal.js');
 return new Function('api',`
 const Date=class extends globalThis.Date{constructor(v){super(v??api.clock())}static now(){return api.clock()}};
 const $=id=>api.$(id),document={createElement:api.createElement},dpLogo=api.logo,dpLogoCache=api.logoCache,app={hidden:false};
 const dpOverviewSelection=()=>[['SPY','Index'],['QQQ','Index 2'],['BTC/USD','Coin 1'],['ETH/USD','Coin 2']];
 let authorized=true;const dpWatchCacheRead=api.readCache,watchIsOn=()=>false,getWatchSymbols=()=>[],watchPrice=()=>null;
 const dpStockTime=new Intl.DateTimeFormat('en-US',{hour:'numeric',minute:'2-digit',timeZone:'UTC'}),dpStockStamp=new Intl.DateTimeFormat('en-US',{timeZone:'UTC'});
 const money=v=>v.toFixed(2),quoteText=q=>q.source+' '+q.asOf,txt=(id,s)=>$(id).textContent=s,dpSetUI=(el,p,v)=>{if(el[p]!==v)el[p]=v;};
 const window={};const dpPriceStates=new WeakMap();
 `+section(journal,'function dpAnimateQuote(','const watchRows =')+section(market,'let overviewSymbols=','async function refreshOverview(')+`
 return {...api,reset:clearOverview,paint:paintOverview,setAuthorized(v){authorized=v;},layout(rows){overviewSymbols=rows;},state:()=>({quotes:Object.assign({},overviewQuotes),times:Object.assign({},overviewTimes),gen:overviewGen})};`)(api);
}
const quote=(h,price=121,pc=100)=>({price,previousClose:pc,source:'Finnhub stock quote',asOf:h.stamp()});
function readout(h){return h.host.children.map(d=>({symbol:d.dataset.symbol,name:d.querySelector('.v904-market-label>small').textContent,price:d.querySelector('strong').textContent,priceClass:d.querySelector('strong').className,change:d.querySelector('.v902-change').textContent,changeClass:d.querySelector('.v902-change').className,hidden:d.querySelector('.v902-change').hidden,meta:d.querySelector('.dp-quote-meta').textContent,metaTitle:d.querySelector('.dp-quote-meta').ariaDescription,cardTitle:d.ariaDescription,stale:d.dataset.stale}));}
test('preserve overview nodes and images on identical layout across resets; reconstruct on actual change',()=>{
 const h=harness();h.reset();const cards=[...h.host.children],counts=h.counts();
 h.paint('SPY',quote(h)); h.advance(5);h.paint('SPY',quote(h,122));h.paint('BTC/USD',quote(h,20,null));
 assert.match(readout(h)[0].priceClass,/dp-price-up/);assert.equal(readout(h)[2].hidden,true);
 h.reset();cards.forEach((d,i)=>assert.equal(h.host.children[i],d));assert.deepEqual(h.counts(),counts);
 assert.equal(h.latest.textContent,'Quotes unavailable');assert.deepEqual(h.state().quotes,{});assert.deepEqual(h.state().times,{});
 for(const r of readout(h))assert.deepEqual([r.price,r.priceClass,r.change,r.changeClass,r.hidden,r.meta,r.metaTitle,r.cardTitle,r.stale],['—','','—','v902-change',false,'','','',undefined]);
 h.paint('SPY',quote(h,90));assert.equal(readout(h)[0].priceClass,'','must not flash against a previous account price');
 h.layout([['QQQ','Index 2'],['SPY','Changed name'],['BTC/USD','Coin 1'],['ETH/USD','Coin 2']]);h.reset();
 assert.deepEqual(readout(h).map(r=>[r.symbol,r.name]),[['QQQ','Index 2'],['SPY','Changed name'],['BTC/USD','Coin 1'],['ETH/USD','Coin 2']]);assert.equal(h.counts().logos,counts.logos+4);
});
test('restore the current scoped last-reported cache, never carry old cached quotes through an empty reset',()=>{
 const h=harness();h.reset();h.paint('SPY',quote(h,777));h.advance(180000);
 h.cache.QQQ={price:123,prevClose:100,source:'Finnhub stock quote',updatedAt:h.clock()-180000};h.reset();
 assert.equal(readout(h)[0].price,'—');assert.equal(readout(h)[1].price,'123.00');assert.equal(readout(h)[1].stale,'true');
 assert.match(readout(h)[1].meta,/Last reported/);assert.equal(Object.hasOwn(h.state().quotes,'SPY'),false);
 delete h.cache.QQQ;h.reset();assert.ok(readout(h).every(r=>r.price==='—'&&!r.cardTitle&&!r.metaTitle));assert.equal(h.counts().logos,4);
});
test('keep failed-logo retry TTL but avoid duplicate loaded or pending images',()=>{
 const h=harness();h.logoCache.set('QQQ',{url:null,at:h.clock()});h.reset();const old=h.host.children[1].querySelector('.v908-logo');
 h.advance(599999);h.reset();assert.equal(h.counts().logos,4);assert.equal(h.host.children[1].querySelector('.v908-logo'),old);
 h.advance(1);h.reset();assert.equal(h.counts().logos,5);assert.notEqual(h.host.children[1].querySelector('.v908-logo'),old);assert.ok(h.host.children[1].querySelector('img'));
 h.reset();assert.equal(h.counts().logos,5);
});

test('signed-out bootstrap and logout construct no quote cards or read the account cache, authorized restore is intact',()=>{
 const h=harness();h.setAuthorized(false);const counts=h.counts();h.cache.SPY={price:99,prevClose:98,source:'Finnhub stock quote',updatedAt:h.clock()};h.reset();assert.equal(h.host.children.length,0);assert.equal(h.cacheReads(),0);assert.deepEqual(h.counts(),counts);
 h.setAuthorized(true);h.reset();assert.equal(readout(h)[0].price,'99.00');assert.equal(h.counts().logos,4);assert.equal(h.cacheReads(),1);
 h.paint('SPY',quote(h,123));h.setAuthorized(false);h.reset();assert.equal(h.host.children.length,0);assert.equal(h.latest.textContent,'Quotes unavailable');assert.deepEqual(h.state().quotes,{});assert.equal(h.cacheReads(),1);
 h.setAuthorized(true);delete h.cache.SPY;h.reset();assert.ok(readout(h).every(c=>c.price==='—'&&!c.cardTitle));assert.equal(h.counts().logos,8);
});

test('minute labels preserve tick precision, ignore older quotes and roll forward',()=>{
 const h=harness();h.reset();
 const first=quote(h,101);h.paint('SPY',first);
 const label=h.latest.textContent;
 h.advance(59999);h.paint('SPY',quote(h,102));
 assert.equal(h.latest.textContent,label);
 assert.equal(h.state().times.SPY,h.clock());
 assert.equal(readout(h)[0].price,'102.00');
 h.paint('SPY',first);
 assert.equal(h.state().times.SPY,h.clock());
 assert.equal(readout(h)[0].price,'102.00');
 h.advance(1);h.paint('QQQ',quote(h,103));
 assert.notEqual(h.latest.textContent,label);
 h.reset();assert.equal(h.latest.textContent,'Quotes unavailable');
});
