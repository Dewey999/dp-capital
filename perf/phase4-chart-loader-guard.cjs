'use strict';
// Source-extracted request scheduling equivalence across impossible/eligible
// scopes. No network or browser layout; visibility reads are work witnesses.
const fs=require('node:fs'),assert=require('node:assert/strict');
function harness(file){
 const source=fs.readFileSync(file,'utf8');
 function section(a,b){const i=source.indexOf(a),j=source.indexOf(b,i);assert.ok(i>=0&&j>i);return source.slice(i,j)}
 const functions=section('function loadWeek(){','function reset(){')+section('function load(){','function sync(next){');
 const create=new Function('cfg',`
 const cfgNow=1e12,Date=class extends globalThis.Date{static now(){return cfgNow;}};
 let period=cfg.period,day='',source='',failed=false,flight=cfg.dayFlight?{}:null,weekFlight=cfg.weekFlight?{}:null,
  week=[],weekAttempt=cfg.recent?cfgNow-10:0,weekKey=cfg.recent?'fixture|'+Math.floor(cfgNow/1800000):'',
  bars=[],barRange=null,attempt=cfg.recent?cfgNow-10:0,events=[],reads=0,requested=[];
 const defer=()=>Promise.resolve({ticker:'TEST',day:'fixture',source:'mock'});
 const request=kind=>signal=>{requested.push(kind);assertAbort(signal);return cfg.reject?Promise.reject(Error('synthetic fault')):defer()};
 const assertAbort=s=>{if(!(s instanceof AbortSignal)||s.aborted)throw Error('invalid signal')};
 const s={scope:'owner/TEST',ticker:'TEST',feed:'iex',canLoad:cfg.canLoad,load:request('day'),loadWeek:cfg.hasWeek?request('week'):undefined};
 const root={dpExchange:{state:()=>({day:'fixture',market:'regular'})}},visible=()=>{reads++;return cfg.visible};
 const refs=()=>events.push('refs'),paint=()=>events.push('paint');
 const weekRows=()=>[{close:4}],intraday=()=>[{close:5}],range=()=>({low:4,high:5});
 ${functions}
 return {load,read:()=>({reads,requested,events,week,bars,barRange,day,source,failed,flight:!!flight,weekFlight:!!weekFlight,attempt,weekAttempt,weekKey})};
 `);
 return create;
}
async function replay(file){
 const factory=harness(file),rows=[];
 for(const period of ['1D','1W','1M'])for(const canLoad of [false,true])for(const visible of [false,true])for(const hasWeek of [false,true])for(const dayFlight of [false,true])for(const weekFlight of [false,true])for(const recent of [false,true])for(const reject of [false,true]){
  const config={period,canLoad,visible,hasWeek,dayFlight,weekFlight,recent,reject},h=factory(config);
  h.load();await new Promise(setImmediate);rows.push({config,...h.read()});
 }
 return rows;
}
module.exports={replay};
if(require.main===module)(async()=>{
 const [a,b]=await Promise.all(process.argv.slice(2).map(replay));
 assert.equal(a.length,b.length);
 const compare=rows=>rows.map(({reads,...semantic})=>semantic);assert.deepEqual(compare(a),compare(b));
 const summarize=rows=>({cases:rows.length,visibilityReads:rows.reduce((n,r)=>n+r.reads,0),requests:rows.reduce((n,r)=>n+r.requested.length,0),paints:rows.reduce((n,r)=>n+r.events.filter(e=>e==='paint').length,0),refs:rows.reduce((n,r)=>n+r.events.filter(e=>e==='refs').length,0)});
 assert.ok(b.every((x,i)=>x.reads<=a[i].reads));
 console.log(JSON.stringify({original:summarize(a),guarded:summarize(b),matched:a.length,limit:'Control-flow visibility-read counts, not forced style recalculations or timing. Actual canLoad/flight/cooldown predicates, mock responses, no network.'},null,2));
})().catch(e=>{console.error(e);process.exitCode=1});
