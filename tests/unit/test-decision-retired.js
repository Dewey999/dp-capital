const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const read = f => fs.readFileSync(path.join(__dirname, '../..', f), 'utf8');
test('retired Decision Intelligence cannot be reached from dashboard entry points', () => {
  const html = read('index.html');
  const js = read('assets/js/market-intelligence.js');
  for (const s of [html,js]) assert.doesNotMatch(s,/v122DiTab|dpDiContent|decision-(?:intelligence|worker-v1|panel-v1)|\bdpDI(?:Active|Reset|Job|Render|SafeRefresh)/);
  assert.match(html, /id="v122TechTab" role="tab" aria-selected="true" aria-controls="v122Tech"/);
  assert.match(html, /id="v122ArTab" role="tab" aria-selected="false" aria-controls="arPanel"/);
  assert.match(js, /if\(arReady&&mode==='research'\)arRefresh\(\);/);
  assert.equal([...html.matchAll(/market-intelligence\.js\?v=retire-di1/g)].length,2);
  for (const f of ['assets/css/decision-intelligence.css','assets/js/decision-worker-v1.js','assets/js/decision-panel-v1.js','integrations/build_decision_worker.py']) assert(!fs.existsSync(path.join(__dirname,'../..',f)));
});
