'use strict';
// Offline integration harness only. Keep the current browser artifact and
// frozen evaluator intact until the new contract and provenance are reviewed.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const {createRequire}=require('node:module');
const sessions=require('./session-quality-candidate.cjs');
const file=path.resolve(__dirname,'../../v9-engine-refactor.js');
let source=fs.readFileSync(file,'utf8');
function replace(before,after){
 assert.equal(source.split(before).length,2,'Reviewed calculation source changed; revisit candidate integration');
 source=source.replace(before,after);
}
replace("  const historyOK=!!ticker&&!!feed&&ind.quality?.ok&&ind.quality.ageDays<=4&&recent.length===31",
`  const coverage=sessionCalendar.inspectRecent(bars,now);
  const expectedLast=sessionCalendar.expectedCompleted(now,1)?.[0];
  const last=bars.at(-1)?.date;
  const completed=!!last&&(!expectedLast||(last<=expectedLast&&sessionCalendar.session(last)===true));
  const historyOK=!!ticker&&!!feed&&ind.quality?.ok&&completed&&recent.length===31`);
replace("const basisOK=live&&historyOK&&num(quote.previousClose)",
 "const basisOK=live&&historyOK&&coverage.ok&&num(quote.previousClose)");
replace("'Historical close basis only; fresh consistent Finnhub price not established.'",
 "'Historical close basis only; '+(!coverage.ok?coverage.reason:'fresh consistent Finnhub price not established.')");
replace("`History: ${bars.length} completed sessions; ${recent.length}/${weekdays} recent weekday slots (holidays not independently verified).`",
 "`History: ${bars.length} daily bars; ${coverage.reason}.`");
const env={console,TextEncoder,TextDecoder,module:{exports:{}},require:createRequire(file),sessionCalendar:sessions};
vm.runInNewContext(source,env,{filename:file});
module.exports=env.module.exports;
