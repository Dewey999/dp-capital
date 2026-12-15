'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const html=require('./read-dashboard.cjs')(),cal=require('../../assets/js/exchange-calendar');
const ctx=vm.createContext({Date,Number,dpExchange:cal});
for(const name of ['dpSLDateOffset','dpSLDateDays','dpSLValidDte','dpSLPresetDte','dpSLDefaultDte']){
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
 assert.equal(ctx.dpSLDefaultDte('2026-12-21','2026-12-18'),3);
 assert.equal(ctx.dpSLDefaultDte('2026-12-16','2026-12-15'),2);
 assert.equal(ctx.dpSLDefaultDte('2029-01-01',null),null);
});
test('weekly anchors, holiday roll, next session and distinct monthly target',()=>{
 const p=ctx.dpSLPresetDte;
 for(const [date,d] of [['2026-12-14',4],['2026-12-15',3],['2026-12-16',2],['2026-12-17',1],['2026-12-18',6],['2026-12-19',5],['2026-12-20',4],['2026-12-21',3],['2026-12-24',7]])assert.equal(p('this-week',date,null),d,date);
 assert.equal(p('next-week','2026-12-15',null),9);
 assert.equal(p('next-day','2026-12-18',null),3);
 assert.equal(p('monthly','2026-12-15',null),31);
 assert.equal(p('monthly','2027-03-15',null),32);
 assert.equal(p('this-week','2029-01-01',null),null);
});
test('preset wiring, custom calendar and shared structural strike rendering',()=>{
 assert.match(html,/id="dpDte" type="hidden"/);assert.match(html,/id="dpSLDateDialog"/);
 for(const d of ['next-day','this-week','next-week','monthly'])assert.ok(html.includes('data-sl-preset="'+d+'"'));
 assert.doesNotMatch(html,/data-sl-dte=/);
 assert.match(html,/id="dpSLDate" type="hidden"/);assert.match(html,/id="dpSLDateGrid"/);
 assert.match(html,/button.disabled\|\|!dpSLValidDte/);
 assert.match(html,/dpSLSelectedDate=null;dpSLPreset=b.dataset.slPreset/);
 assert.match(html,/Structural strike references/); assert.doesNotMatch(html,/shadow-client\.js|strike-baseline\.js/);
 assert.match(html,/optionInputs\(\).expiration===job.input.inputs.expiration/);
});
