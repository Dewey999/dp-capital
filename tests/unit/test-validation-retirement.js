'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'../..'),read=p=>fs.readFileSync(path.join(root,p),'utf8');
test('retired prospective panel has no active frontend asset or company-name hook',()=>{
 const html=read('index.html'),scripts=fs.readdirSync(path.join(root,'assets/js')).filter(x=>x.endsWith('.js')).map(x=>read('assets/js/'+x));
 assert.doesNotMatch(html,/observation-panel|dpObservation/);
 for(const s of scripts)assert.doesNotMatch(s,/dpObservation|dp-observation-status/);
 assert.equal(fs.existsSync(path.join(root,'assets/css/observation-panel.css')),false);
 assert.equal(fs.existsSync(path.join(root,'assets/js/observation-panel.js')),false);
 assert.equal((html.match(/account-and-watchlist\.js\?v=retire-validation1/g)||[]).length,2);
});
test('ordinary technical historical validation, strike levels and independent research remain present',()=>{
 const html=read('index.html');
 for(const id of ['dpBacktestSummary','dpBacktest','dpStrikeLevels','arRun','dpPcCanvas'])assert.match(html,new RegExp('id="'+id+'"'));
});
