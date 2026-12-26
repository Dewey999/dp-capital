'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const read=p=>fs.readFileSync(path.join(__dirname,'../..',p));
test('startup preloads exactly match Firebase classic scripts and keep their dependency order',()=>{
 const html=read('index.html').toString();
 const preloads=[...html.matchAll(/<link rel="preload" as="script" href="([^"]+)">/g)].map(m=>m[1]);
 const firebase=[...html.matchAll(/<script[^>]*src="(assets\/vendor\/firebase\/10\.14\.1\/[^"]+)"/g)].map(m=>m[1]);
 assert.deepEqual(preloads.filter(p=>p.startsWith('assets/vendor/firebase/10.14.1/')),firebase);
 const local=preloads.filter(p=>!p.startsWith('https://'));
 assert.equal(new Set(local).size,local.length);
 const scripts=[...html.matchAll(/<script[^>]*src="([^"]+)"/g)].map(m=>m[1]);
 for(const url of local)assert.equal(scripts.filter(s=>s===url).length,1,'preload must match one exact script URL');
 assert.ok(local.includes(scripts.find(s=>s.startsWith('assets/js/journal.js?'))));
 assert.ok(local.includes(scripts.find(s=>s.startsWith('assets/js/market-intelligence.js?'))));
 assert.equal(firebase.length,3);
 const pinned={'firebase-app-compat.js': '2ac3f051aa8c357f050c18b6a8d57867f59ed85b61949acf21142139581f5cc4', 'firebase-auth-compat.js': '444be4c9e8bb4d16d2778177bb35fcad0f7b5b3927a81e6095a4978bad324572', 'firebase-database-compat.js': '57285c8b97aec997bf67714a169eee13d4e2bd37acaa03075793c01a9e20e415'};
 for(const asset of firebase){
  assert.equal(require('node:crypto').createHash('sha256').update(read(asset)).digest('hex'),pinned[path.basename(asset)]);
 }
 assert.doesNotMatch(html,/www\.gstatic\.com/);
 assert.match(firebase[0],/firebase-app-compat/);
 assert.match(firebase[1],/firebase-database-compat/);
 assert.match(firebase[2],/firebase-auth-compat/);
 assert.ok(html.indexOf(preloads[2])<html.indexOf('</head>'));
 assert.match(html,/<img class="dp-logo"[^>]*src="assets\/dp-login-logo\.webp\?v=1" loading="lazy" decoding="async"/);
 const image=read('assets/dp-login-logo.webp');
 assert.equal(image.toString('ascii',0,4),'RIFF');
 assert.equal(image.toString('ascii',8,12),'WEBP');
});
test('reused date formatter exactly matches independent formatting at DST, midnight and session boundaries',()=>{
 const s=read('assets/js/market-intelligence.js').toString();
 const fn=new Function(s.slice(s.indexOf('function dpSLMarketDate('),s.indexOf('function dpSLDateOffset('))+';return dpSLMarketDate')();
 const fmt=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'});
 for(const day of ['2025-03-09','2025-11-02','2026-03-08','2026-11-01','2026-12-31','2027-01-01']){
  for(let hour=0;hour<24;hour++){
   const now=new Date(Date.parse(day+'T00:00:00Z')+hour*3600000);
   const expected=Object.fromEntries(fmt().formatToParts(now).filter(p=>p.type!=='literal').map(p=>[p.type,p.value]));
   assert.deepEqual(fn(now),expected);
  }
 }
 const formatter=fn.formatter;fn(new Date('2026-12-15T23:59:00Z'));assert.equal(fn.formatter,formatter);
});
