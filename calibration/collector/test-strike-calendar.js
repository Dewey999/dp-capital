'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'../../index.html'),'utf8');
test('expiration calendar preserves original DTE contract and preset wiring',()=>{
 const match=html.match(/function dpSLDateDays\([^\n]+/);
 assert.ok(match);const ctx=vm.createContext({Date,Number});vm.runInContext(match[0],ctx);
 for(const [value,base,expected] of [['2026-12-31','2026-12-10',21],['2027-01-01','2026-12-31',1],['2027-03-15','2027-03-13',2],['2026-02-30','2026-02-27',null],['2026-12-10','2026-12-10',null],['2027-03-11','2026-12-10',null],['2027-03-10','2026-12-10',90]])assert.equal(ctx.dpSLDateDays(value,base),expected);
 assert.match(html,/id="dpDte" type="hidden"/);assert.match(html,/id="dpSLDateDialog"/);
 for(const d of ['',4,7,14,30])assert.ok(html.includes('data-sl-dte="'+d+'"'));
 assert.match(html,/dpSLSelectedDate=null;const input=\$\('dpDte'\);input.value=b.dataset.slDte/);
});
