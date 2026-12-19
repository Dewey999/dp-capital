'use strict';
// Offline, isolated scorer. Never writes forecasts, provider accounts or engine state.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {gunzipSync}=require('node:zlib');
const ENGINE='a1bff77417fc6c7ad23a7ab7c5f2a877cd402891';
const PROTOCOL='v1-2026-pilot';
const CUTOFF='2026-12-31'; // 2027 remains sealed: neither origins nor outcome dates are eligible.
const DTE=[1,4,7,14,30], TIERS={'Immediate':1,'Intermediate':5,'Intermediate 2':10,'Major structural':20};
const SIDES=['support','resistance'], OPTIONS=['put','call'];
const hash=x=>crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex');
const rawHash=x=>crypto.createHash('sha256').update(x).digest('hex');
const positive=x=>Number.isFinite(x)&&x>0;
const day=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x+'T00:00:00Z'))&&new Date(x+'T00:00:00Z').toISOString().slice(0,10)===x;
const add=(d,n)=>new Date(Date.parse(d+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
function frozen(root){
 const files={'v9-engine-refactor.js':'557d9cb1237d47ec70debbb3c0e373b23b713ae91bf1746c9941148055f37253','assets/js/exchange-calendar.js':'6d0b3ed2182bfa254c3ed9ebcaa726f694cda74001b8eca169c527ed1e6a7e25'};
 for(const [f,h] of Object.entries(files))if(rawHash(fs.readFileSync(path.resolve(root,f)))!==h)throw Error('frozen engine digest mismatch');
 return {E:require(path.resolve(root,'v9-engine-refactor.js')),C:require(path.resolve(root,'assets/js/exchange-calendar.js'))};
}
function sessions(C,start,end){
 if(!day(start)||!day(end)||end<start||end>CUTOFF)return null;
 const out=[];
 for(let d=start;d<=end;d=add(d,1)){
  const s=C.session(d);if(s===null)return null;if(s)out.push(d);
 }
 return out;
}
function horizon(C,start,n){
 for(let end=start;end<=CUTOFF;end=add(end,1)){
  const dates=sessions(C,start,end);if(!dates)return null;if(dates.length===n)return dates;
 }
 return null;
}
function validateBatch(bytes,{C,universe}){
 const x=JSON.parse(gunzipSync(bytes,{maxOutputLength:64*1024*1024})),r=x.record;
 if(!r||x.sha256!==hash(r)||r.engineCommit!==ENGINE||r.schema!==1||r.mode!=='prospective-unscored'||!day(r.issueSession)||r.issueSession>CUTOFF||!Array.isArray(r.results)||r.results.length!==universe.length)throw Error('invalid or sealed archive');
 const s=C.state(Date.parse(r.startedAt)),f=C.state(Date.parse(r.finishedAt)),h=C.hours(r.issueSession);
 if(!h||s.day!==r.issueSession||f.day!==r.issueSession||s.market!=='premarket'||f.market!=='premarket'||Date.parse(r.startedAt)<h.open-30*60000||Date.parse(r.finishedAt)<Date.parse(r.startedAt)||Date.parse(r.finishedAt)>=h.open||r.expectedLast!==C.expectedCompleted(Date.parse(r.startedAt),1)?.[0])throw Error('invalid batch timestamps');
 const seen=new Set();
 for(const v of r.results){
  if(!universe.includes(v.ticker)||seen.has(v.ticker)||!['captured','engine-rejected','failed','snapshot-unavailable','deadline-missed'].includes(v.status))throw Error('invalid universe row');
  seen.add(v.ticker);if(v.status!=='captured')continue;
  const a=v.snapshot,q=a?.record,t=Date.parse(q?.issuedAt);
  if(!q||a.sha256!==hash(q)||q.schema!==1||q.engineCommit!==ENGINE||q.issueSession!==r.issueSession||q.ticker!==v.ticker||a.key!=='v1/'+ENGINE+'/'+r.issueSession+'/'+v.ticker+'.json'||v.scoringStatus!=='basis-unverified'||!Number.isFinite(t)||t<Date.parse(r.startedAt)||t>Date.parse(r.finishedAt)||!Array.isArray(v.history)||hash(v.history)!==q.historyHash||q.lastSession!==r.expectedLast||v.history.at(-1)?.date!==q.lastSession||q.priceBasis!=='Completed daily close'||q.referencePrice!==v.history.at(-1)?.close||!Array.isArray(q.zones)||q.zones.length!==8||!Array.isArray(q.strikes)||q.strikes.length!==5)throw Error('invalid snapshot');
  const keys=new Set();for(const z of q.zones){const k=z.side+'/'+z.tier;if(!SIDES.includes(z.side)||TIERS[z.tier]!==z.horizonSessions||keys.has(k))throw Error('invalid zone slots');keys.add(k);}
  if(q.strikes.some((z,i)=>z.dte!==DTE[i]||OPTIONS.some(side=>!Array.isArray(z[side])||z[side].length!==3)||(z.horizon?.expirationDate&&z.horizon.expirationDate!==add(r.issueSession,z.dte))))throw Error('invalid strike slots');
 }
 return x;
}
const priceFields=['open','high','low','close'];
function validBar(b,ticker){
 return b&&day(b.date)&&b.symbol===ticker&&priceFields.every(k=>positive(b[k]))&&b.high>=Math.max(b.open,b.close)&&b.low<=Math.min(b.open,b.close)&&b.high>=b.low;
}
function sameBar(a,b){
 // Fail closed on any normalized OHLC discrepancy; do not resolve disagreements by choosing a convenient feed.
 return priceFields.every(k=>a[k]===b[k]);
}
function verifiedRows(v,e,dates,asOf,C,batchHash){
 const q=v.snapshot.record,anchor=v.history.at(-1),end=dates?.at(-1);
 if(!dates?.length)return {status:'sealed-or-unavailable'};
 if(C.closeTime(end)>asOf)return {status:'pending'};
 if(!e||e.ticker!==v.ticker||e.batchSha256!==batchHash||e.snapshotSha256!==v.snapshot.sha256)return {status:'basis-unverified'};
 // Independent evidence must be retrieved by a separately authorized operator/adapter,
 // never inferred from the archive, and must cover the exact anchor and outcome window.
 if(e.primary?.source!=='Alpaca SIP'||e.independent?.source!=='Finnhub'||e.primary.adjustment!=='split'||e.independent.adjustment!=='split'||
    e.actionReview?.source!=='independent corporate-action review'||e.actionReview.from!==q.lastSession||!day(e.actionReview.through)||e.actionReview.through<end||e.actionReview.through>CUTOFF||!Array.isArray(e.actionReview.splitEvents)||e.actionReview.splitEvents.length!==0)return {status:'basis-unverified'};
 const needed=[q.lastSession,...dates],maps=[];
 for(const series of [e.primary,e.independent]){
  if(!Array.isArray(series.bars)||series.bars.some((b,i)=>!validBar(b,v.ticker)||b.date>CUTOFF||C.session(b.date)!==true||C.closeTime(b.date)>asOf||(i&&b.date<=series.bars[i-1].date)))return {status:'basis-unverified'};
  maps.push(new Map(series.bars.map(b=>[b.date,b])));
 }
 for(const d of needed){
  const a=maps[0].get(d),b=maps[1].get(d);
  if(!a||!b)return {status:'basis-unverified'};
  if(!sameBar(a,b))return {status:'basis-unverified'};
 }
 if(!sameBar(anchor,maps[0].get(q.lastSession)))return {status:'basis-unverified'};
 return {status:'evaluated',rows:dates.map(d=>maps[0].get(d))};
}
const empty=()=>({opportunities:0,unavailable:0,pending:0,unverified:0,sealed:0,evaluated:0,contact:0,gapThrough:0,held:0,reaction:0,reactionKnown:0,otm:0,atm:0,touched:0,distanceSum:0});
function addResult(b,status){b.opportunities++;const keys={'basis-unverified':'unverified','sealed-or-unavailable':'sealed'};b[keys[status]||status]++;}
function report({batches,evidence,asOf,universe,E,C}){
 if(!Number.isFinite(asOf)||!Array.isArray(batches)||!Array.isArray(evidence)||!Array.isArray(universe)||hash(universe)!=='13a18d060cc6660c8dc4e3c1cfabb2fab0cf95932c36727a99365b1c01f7f798')throw Error('invalid scoring input');
 const zones=Object.fromEntries(Object.keys(TIERS).flatMap(t=>SIDES.map(s=>[t+'/'+s,empty()]))),strikes=Object.fromEntries(DTE.flatMap(d=>OPTIONS.flatMap(s=>[0,1,2].map(i=>[d+'/'+s+'/'+i,empty()]))));
 const records=new Map(),days=new Set(),evaluatedDays=new Set();let captured=0,missing=0;
 for(const e of evidence){if(!e||typeof e.snapshotSha256!=='string'||records.has(e.snapshotSha256)||[e.primary,e.independent].some(s=>s?.bars?.some(b=>b.date>CUTOFF))||e.actionReview?.through>CUTOFF)throw Error('duplicate or invalid evidence');records.set(e.snapshotSha256,e);}
 for(const bytes of batches){
  const x=validateBatch(bytes,{C,universe}),r=x.record;
  if(days.has(r.issueSession))throw Error('duplicate archive session');days.add(r.issueSession);
  for(const v of r.results){
   if(v.status!=='captured'){missing++;for(const b of [...Object.values(zones),...Object.values(strikes)])addResult(b,'unavailable');continue;}captured++;
   const q=v.snapshot.record,e=records.get(v.snapshot.sha256);
   for(const z of q.zones){
    const b=zones[z.tier+'/'+z.side];
    if(!z.zone||!positive(q.atr)||!positive(z.zone.low)||!positive(z.zone.high)||z.zone.high<z.zone.low){addResult(b,'unavailable');continue;}
    const w=verifiedRows(v,e,horizon(C,r.issueSession,z.horizonSessions),asOf,C,x.sha256);
    if(w.status!=='evaluated'){addResult(b,w.status);continue;}
    const o=E.outcome(z.zone,z.side,w.rows,q.atr);
    if(!o){addResult(b,'unavailable');continue;}
    addResult(b,'evaluated');evaluatedDays.add(r.issueSession);
    if(o.event!=='untested'){b.contact++;if(o.event==='gap-through')b.gapThrough++;if(o.held===true)b.held++;if(typeof o.reaction==='boolean'){b.reactionKnown++;if(o.reaction)b.reaction++;}}
   }
   for(const s of q.strikes)for(const side of OPTIONS)for(let i=0;i<3;i++){
    const b=strikes[s.dte+'/'+side+'/'+i],k=s[side][i],expiry=s.horizon?.expirationDate;
    if(!k||!positive(k.price)||!expiry){addResult(b,'unavailable');continue;}
    if(expiry>CUTOFF){addResult(b,'sealed-or-unavailable');continue;}
    const dates=sessions(C,r.issueSession,expiry);
    if(!dates||dates.at(-1)!==expiry){addResult(b,'unavailable');continue;}
    const w=verifiedRows(v,e,dates,asOf,C,x.sha256);
    if(w.status!=='evaluated'){addResult(b,w.status);continue;}
    const close=w.rows.at(-1).close;addResult(b,'evaluated');evaluatedDays.add(r.issueSession);
    if(side==='put'?close>k.price:close<k.price)b.otm++;
    if(close===k.price)b.atm++;
    if(w.rows.some(x=>side==='put'?x.low<=k.price:x.high>=k.price))b.touched++;
    b.distanceSum+=Math.abs(k.price-q.referencePrice)/q.referencePrice;
   }
  }
 }
 const record={schema:1,engineCommit:ENGINE,protocol:PROTOCOL,cutoff:CUTOFF,asOf:new Date(asOf).toISOString(),sessions:days.size,evaluatedSessions:evaluatedDays.size,captured,missing,zones,strikes,uncertainty:'not estimated: overlapping horizons and correlated securities; descriptive counts only'};
 return {record,sha256:hash(record)};
}
if(require.main===module){
 // This command performs no network calls and only creates a new report file.
 // Never point the archive directory to a 2027 holdout; reject dates before reading bytes.
 try{
  const [root,manifest,dir,evidenceFile,out]=process.argv.slice(2);
  if(!root||!manifest||!dir||!evidenceFile||!out||process.argv.length!==7)throw Error('usage: node score.cjs FROZEN_ROOT UNIVERSE_JSON ARCHIVE_DIR EVIDENCE_JSON REPORT_JSON');
  const {E,C}=frozen(root),universe=JSON.parse(fs.readFileSync(manifest,'utf8'));
  const names=fs.readdirSync(dir).filter(n=>/^\d{4}-\d{2}-\d{2}\.json\.gz$/.test(n)&&n.slice(0,10)<=CUTOFF);
  const batches=names.map(n=>fs.readFileSync(path.join(dir,n))),evidence=JSON.parse(fs.readFileSync(evidenceFile,'utf8'));
  const x=report({batches,evidence,asOf:Date.now(),universe,E,C});
  fs.writeFileSync(out,JSON.stringify(x),{flag:'wx',mode:0o600});
  console.log(JSON.stringify({sessions:x.record.sessions,evaluatedSessions:x.record.evaluatedSessions,captured:x.record.captured,missing:x.record.missing,sha256:x.sha256}));
 }catch(e){console.error('scoring failed: '+e.message);process.exitCode=1;}
}
module.exports={frozen,report,validateBatch,verifiedRows,ENGINE,PROTOCOL,CUTOFF,hash};
