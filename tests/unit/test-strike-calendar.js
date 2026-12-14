'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const html=require('./read-dashboard.cjs')(),cal=require('../../assets/js/exchange-calendar');
const ctx=vm.createContext({Date,Number,dpExchange:cal});
for(const name of ['dpSLDateOffset','dpSLDateDays','dpSLValidDte','dpSLDefaultDte']){
 const source=html.match(new RegExp('function '+name+'\\([^\\n]+(?:\\n(?: [^\\n]*\\n)*})?'));
 assert.ok(source,name);vm.runInContext(source[0],ctx);
}
test('date math and valid exchange session targets',()=>{
 for(const [value,base,expected] of [['2026-12-31','2026-12-10',21],['2027-01-01','2026-12-31',1],['2027-03-15','2027-03-13',2],['2026-02-30','2026-02-27',null],['2026-12-10','2026-12-10',null],['2027-03-11','2026-12-10',null],['2027-03-10','2026-12-10',90]])assert.equal(ctx.dpSLDateDays(value,base),expected);
 assert.equal(ctx.dpSLValidDte(1,'2026-12-14','2026-12-11'),true);
 assert.equal(ctx.dpSLValidDte(1,'2026-12-18','2026-12-18'),false);
 assert.equal(ctx.dpSLValidDte(1,'2026-12-24','2026-12-23'),false);
 assert.equal(ctx.dpSLValidDte(90,'2026-12-14','2026-12-11'),false);
 assert.equal(ctx.dpSLDefaultDte('2026-12-14','2026-12-11'),4);
 assert.equal(ctx.dpSLDefaultDte('2026-12-21','2026-12-18'),7);
 assert.equal(ctx.dpSLDefaultDte('2026-12-16','2026-12-15'),5);
 assert.equal(ctx.dpSLDefaultDte('2029-01-01',null),null);
});
test('preset wiring, no None button, default 4D, closed-date guard and shared structural strike rendering',()=>{
 assert.match(html,/id="dpDte" type="hidden"[^>]*value="4"/);assert.match(html,/id="dpSLDateDialog"/);
 for(const d of [1,4,7,14,30])assert.ok(html.includes('data-sl-dte="'+d+'"'));
 assert.ok(!html.includes('data-sl-dte=""'));
 assert.match(html,/b.disabled\|\|!dpSLValidDte/);
 assert.match(html,/dpSLSelectedDate=null;const input=\$\('dpDte'\);input.value=b.dataset.slDte/);
 assert.match(html,/Structural strike references/); assert.doesNotMatch(html,/shadow-client\.js|strike-baseline\.js/);
 assert.match(html,/optionInputs\(\).expiration===job.input.inputs.expiration/);
});
