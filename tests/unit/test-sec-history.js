const test=require('node:test'), assert=require('node:assert/strict');
const fs=require('node:fs'),crypto=require('node:crypto');
const src=fs.readFileSync('assets/js/market-intelligence.js','utf8');
const {pins:index,use}=new Function(src.match(/function fiDateKey.*$/m)[0]+src.match(/const fiNum=.*$/m)[0]+
 src.slice(src.indexOf('const fiHistoryPins='),src.indexOf('async function fiPublicHistory('))+
 'return {pins:fiHistoryPins,use:fiUseHistory}')();
const pins={};
for(const [letter,digest] of Object.entries(index)){
 const raw=fs.readFileSync('assets/sec/pins/'+letter+'.json');
 assert.equal('sha256-'+crypto.createHash('sha256').update(raw).digest('base64'),digest);
 const shard=JSON.parse(raw);
 assert.ok(Object.keys(shard).every(k=>k[0]===letter));
 Object.assign(pins,shard);
}
test('every reviewed issuer has a pinned, public SEC history file',()=>{
 assert.ok(pins.TOST && pins.PLTR && pins.NBIS);
 assert.deepEqual(Object.keys(pins).sort(),fs.readdirSync('assets/sec/history').map(name=>name.replace('.json','')).sort());
 for(const [ticker,integrity] of Object.entries(pins)){
  const raw=fs.readFileSync('assets/sec/history/'+ticker+'.json');
  assert.equal('sha256-'+crypto.createHash('sha256').update(raw).digest('base64'),integrity);
  const c=JSON.parse(raw);
  assert.equal(c.ticker,ticker);
  assert.ok(use(c,null,null,ticker));
  assert.ok(use(c,{source:c.source,ticker,partial:true,quarterly:[]},null,ticker));
  assert.ok(!use(c,c,null,ticker));
  assert.ok(!use(c,null,{identityVerified:false},ticker));
  assert.ok(!use(c,null,null,'DIFFERENT'));
  assert.ok(c.asOf>='2026-12-23' && c.asOf<=new Date().toISOString().slice(0,10));
  assert.ok(!c.insiders&&!c.ownership&&!c.filings);
  const q=c.quarterly.concat(c.reviewHistory?.quarterly||[]);
  if(ticker==='NBIS')assert.equal(q.length,0);
  const rows=q.length?q:c.annual;
  assert.ok(rows.length && rows.length<=8);
  for(const r of rows){
   assert.ok(r.end<=c.asOf&&r.start<r.end&&Number.isFinite(r.revenue));
   assert.ok(r.provenance.revenue.facts.every(f=>f.url.startsWith('https://www.sec.gov/Archives/edgar/data/')));
  }
 }
});
test('never replace populated live results or a different reporting source',()=>{
 const c=JSON.parse(fs.readFileSync('assets/sec/history/PLTR.json'));
 for(const item of [{identityVerified:false},{ticker:'SOME'},{quarterly:[{netIncome:0}]},{health:{cash:0}},{ttm:{revenue:0}},{statementFreshness:{latestPeriodicFiling:{url:'changed'}}}]){
  assert.equal(use(c,{ticker:'PLTR',source:c.source,partial:true,...item},null,'PLTR'),false);
 }
});
test('legacy complete but empty responses must match the annual filing exactly',()=>{
 const saved=JSON.parse(fs.readFileSync('assets/sec/history/NBIS.json'));
 const empty={ticker:'NBIS',identityVerified:true,partial:false,source:'SEC EDGAR',statementFreshness:saved.statementFreshness};
 assert.ok(use(saved,empty,null,'NBIS'));
 assert.ok(!use(saved,{...empty,statementFreshness:null},null,'NBIS'));
 assert.ok(!use(saved,{...empty,identityVerified:null},null,'NBIS'));
 assert.ok(!use(saved,{...empty,annual:[{revenue:1}]},null,'NBIS'));
});
