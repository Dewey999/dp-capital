const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const source=fs.readFileSync(path.resolve(__dirname,'../../assets/js/market-intelligence.js'),'utf8');
const start=source.indexOf('function fiAxisTicks('),end=source.indexOf('function fiDraw(',start);
const ticks=new Function(source.slice(start,end)+'\nreturn fiAxisTicks;')();
function check(hi,lo){const y=v=>30+(hi-v)*140/(hi-lo||1),a=ticks(hi,lo,y);assert(a.includes(0));assert(a.every(v=>v>=lo&&v<=hi));for(let i=1;i<a.length;i++)assert(y(a[i])-y(a[i-1])>=12);return a}
test('fundamental axis ticks separate zero from tiny negative or positive extremes without altering exact chart values',()=>{assert.deepEqual(check(716924000000,-2722000000),[716924000000,357101000000,0]);check(2,-10000);check(100,-100);check(100,0);check(0,-100);assert.deepEqual(check(0,0),[0]);});
