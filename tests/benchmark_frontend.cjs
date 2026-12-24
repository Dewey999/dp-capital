'use strict';
// Compare exact checked-out production and candidate; no provider or browser traffic.
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{performance}=require('node:perf_hooks');
const root=path.resolve(__dirname,'..'),baseline=path.resolve(process.argv[2]||'');
assert.ok(process.argv[2],'Usage: node tests/benchmark_frontend.cjs /path/to/baseline');
const read=(r,p)=>fs.readFileSync(path.join(r,p));
function dateFn(r){
 const s=read(r,'assets/js/market-intelligence.js').toString();
 return new Function(s.slice(s.indexOf('function dpSLMarketDate('),s.indexOf('function dpSLDateOffset('))+';return dpSLMarketDate')();
}
const old=dateFn(baseline),next=dateFn(root);
const times=Array.from({length:2000},(_,i)=>new Date(Date.UTC(2023,0,1)+i*96311659));
for(const t of times)assert.deepEqual(old(t),next(t));
function run(fn){let sum=0;const start=performance.now();for(const t of times)sum+=Number(fn(t).day);return {ms:performance.now()-start,sum};}
const a=[],b=[];
for(let i=0;i<5;i++){const rows=i%2?[[next,b],[old,a]]:[[old,a],[next,b]];for(const [fn,out] of rows)out.push(run(fn));}
assert.equal(new Set([...a,...b].map(x=>x.sum)).size,1);
const median=rows=>rows.map(x=>x.ms).sort((a,b)=>a-b)[2];
const html0=read(baseline,'index.html'),html1=read(root,'index.html');
const inline=html0.toString().match(/data:image\/webp;base64,([^"]+)/);
const image=inline?Buffer.from(inline[1],'base64'):read(baseline,'assets/dp-login-logo.webp');
assert.deepEqual(image,read(root,'assets/dp-login-logo.webp'));
const sizes=buf=>({raw:buf.length,gzip:zlib.gzipSync(buf).length});
console.log(JSON.stringify({dateParity:times.length,calendarFormatMedianMs:{baseline:median(a),candidate:median(b)},initialHtmlBytes:{baseline:sizes(html0),candidate:sizes(html1)},loginLogoBytes:image.length},null,2));
console.log('PASS exact formatting and image parity; microbenchmark, not browser startup timing.');
