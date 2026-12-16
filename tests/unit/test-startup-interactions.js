'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const read=p=>require('node:fs').readFileSync(require('node:path').join(__dirname,'../..',p),'utf8');
const journal=read('assets/js/journal.js');
test('early session notifications are gated on startup and only the latest is delivered',()=>{
 const src=journal.slice(journal.indexOf('let dpAuthReady='),journal.indexOf('if(!window.dpStartup.failed)auth.onAuthStateChanged'));
 const startup={failed:false,arm(){}},events=[];
 const api=new Function('window',src+';return {ready:dpStartAuth,notify:dpDeliverAuth}')({dpStartup:startup});
 api.notify(()=>events.push('obsolete'));
 api.notify(()=>events.push('last'));
 assert.deepEqual(events,[]);
 api.ready();api.ready();
 api.notify(()=>events.push('next'));
 assert.deepEqual(events,['last','next']);
 startup.failed=true;api.notify(()=>events.push('failed'));
 assert.deepEqual(events,['last','next']);
});
test('styles preload once and retain their actual stylesheet order',()=>{
 const html=read('index.html');
 const refs=pattern=>Array.from(html.matchAll(pattern),m=>m[1]);
 const urls=refs(/<link rel="preload" as="style" href="([^"]+)">/g);
 assert.deepEqual(urls,refs(/<link rel="stylesheet" href="([^"]+)">/g).slice(1));
 assert.equal(new Set(urls).size,urls.length);
});
test('repeated price flashes use identical keyframes without forced layout',()=>{
 const src=journal.slice(journal.indexOf('function dpAnimateQuote('),journal.indexOf('const watchRows ='));
 const animate=new Function('const dpPriceStates=new WeakMap();'+src+';return dpAnimateQuote')();
 const added=[],el={get offsetWidth(){throw Error('forced layout')},classList:{remove(){},toggle(){added.push('flip')},add(c){added.push(c)}}};
 for(const price of [100,101,102,101])animate(el,'SPY',price,1000+added.length+(price===100?0:1));
 assert.deepEqual(added,['flip','dp-price-up','flip','dp-price-up','flip','dp-price-dn']);
 const css=read('assets/css/base.css').split('\n');
 for(const name of ['dpPriceUp','dpPriceDown']){
  const frame=n=>css.find(s=>s.startsWith('@keyframes '+n+'{')).slice(n.length+12);
  assert.equal(frame(name),frame(name+'Alt'));
 }
});
