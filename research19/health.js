const fs=require('node:fs');
const src=fs.readFileSync(__dirname+'/../assets/js/market-intelligence.js','utf8');
const fn=src.slice(src.indexOf('function fiHealthOverlay('),src.indexOf('function fiReportedBorrowing('));
const run=new Function('h','e',src.match(/const fiNum=.*$/m)[0]+src.match(/function fiSecLink.*$/m)[0]+fn+'return fiHealthOverlay(h,e)');
process.stdout.write(JSON.stringify(run(...JSON.parse(fs.readFileSync(0,'utf8')))));
