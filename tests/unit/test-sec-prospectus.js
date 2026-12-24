const test=require('node:test'), assert=require('node:assert/strict');
const fs=require('node:fs'), crypto=require('node:crypto');
const src=fs.readFileSync('assets/js/market-intelligence.js','utf8');
const code=src.slice(src.indexOf('const fiReviewPins='),src.indexOf('async function fiSupplement('));
const {pins,apply}=new Function(
 src.match(/function fiSecLink.*$/m)[0]+src.match(/function fiDateKey.*$/m)[0]+code+
 'return {pins:fiReviewPins,apply:fiReviewedCore}')();
for(const ticker of ['SPCX','ANT']){
 const raw=fs.readFileSync('assets/sec/'+ticker+'.json'), p=JSON.parse(raw);
 const base={ticker,source:'SEC EDGAR',partial:false,identityVerified:true,asOf:p.asOf,quarterly:[],annual:[],
  statementFreshness:p.freshness||undefined,filings:[{url:p.annual[0].provenance.revenue.facts[0].url}]};
 test(ticker+' reviewed digest, history and filing scope',()=>{
  assert.equal('sha256-'+crypto.createHash('sha256').update(raw).digest('base64'),pins[ticker]);
  const r=apply(base,p);
  assert.equal(r.reviewHistory.quarterly.length,ticker==='ANT'?7:2);
  assert.equal(r.reviewHistory.annual.length,3);
  assert.equal(r.ttm,undefined);
  assert.equal(r.annual.length,0);
  for(const row of [...p.annual,...p.quarterly]){
   assert.ok(row.start<row.end&&row.end<row.filed);
   for(const item of Object.values(row.provenance))assert.ok(item.facts[0].url.startsWith('https://www.sec.gov/Archives/edgar/data/'+p.cik+'/'+row.accession.replaceAll('-','')+'/'));
  }
 });
 test(ticker+' rejects mismatches, overlaps and incomplete responses',()=>{
  for(const change of [{identityVerified:false},{ticker:'OTHER'},{partial:true},{filings:[]},{asOf:'2025-01-01'},
   {annual:[{}]},{quarterly:[p.quarterly[0]]},{statementFreshness:{latestPeriodicFiling:{accession:'changed'}}}]){
   const c={...base,...change};
   assert.equal(apply(c,p),c);
  }
 });
}
