const test=require('node:test'),assert=require('node:assert'),fs=require('node:fs'),path=require('node:path');
const read=f=>fs.readFileSync(path.join(__dirname,'../..',f),'utf8');
test('price chart script loads exactly once',()=>{
 assert.equal((read('index.html').match(/src="assets\/js\/price-chart\.js/g)||[]).length,1);
});
test('display-only watchlist cache is never copied into live quotes',()=>{
 assert.doesNotMatch(read('assets/js/journal.js'),/quotes\[sym\]\s*=\s*(q|cached\[sym\])\b/);
});
test('last-reported prices persist across tabs and are removed by the sign-out path',()=>{
 const js=read('assets/js/journal.js');
 for(const op of ['getItem','setItem','removeItem'])assert.match(js,new RegExp(`localStorage\\.${op}\\('dpWatchLast:v2:'`));
 assert.match(js,/function lockDashboard\(\) \{[\s\S]{0,200}dpWatchCacheClear\(\);/);
});
