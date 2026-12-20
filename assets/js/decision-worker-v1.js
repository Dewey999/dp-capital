/* Decision Intelligence V1 — browser-only isolated worker.
 * Frozen approved 2026-12-19 package: SHA256SUMS verified before packaging.
 * Node filesystem/hash checks replaced by build-time checks and Web Crypto in this worker.
 * Production date guards defer to the shared verified exchange calendar, not historical research access.
 * No provider credentials, requests, persistence, research receipts or feedback into market engine.
 */
'use strict';
const process={env:{}},global=globalThis;
importScripts('exchange-calendar.js');
const productionCalendar=globalThis.dpExchange;
let fingerprint='';
const modules=Object.create(null),cache=Object.create(null);
const normalize=s=>{const parts=[];for(const p of s.split('/')){if(!p||p==='.')continue;if(p==='..')parts.pop();else parts.push(p);}return '/'+parts.join('/');};
const dirname=s=>s.slice(0,s.lastIndexOf('/'))||'/';
const path={join:(...p)=>normalize(p.join('/')),resolve:(...p)=>normalize(p.join('/'))};
function load(id){
 if(id==='/dpv52-tai/comparator/prior/frozen/assets/js/exchange-calendar.js')return productionCalendar;
 if(id==='node:path')return path;
 if(id==='node:fs'||id==='node:crypto')return Object.freeze({});
 if(cache[id])return cache[id].exports;
 if(!modules[id])throw Error('Unknown packaged module');
 const m={exports:{}};cache[id]=m;
 const req=p=>load(p.startsWith('node:')?p:normalize(p.startsWith('/')?p:dirname(id)+'/'+p));
 modules[id](req,m,m.exports,dirname(id));return m.exports;
}
modules["/dpdi-work/decision.cjs"]=(require,module,exports,__dirname)=>{
'use strict';
// Pure, read-only composition. Does not load either analysis engine.
const roles={call:'resistance',put:'support'};
const sideNames={call:'covered call',put:'cash-secured put'};
const finite=Number.isFinite;
const notice='Offline analytical context only. Not a trade recommendation, options listing, probability of profit, or model of assignment.';
const array=x=>Array.isArray(x)?x:[];
const clean=(x)=>typeof x==='string'&&x.length?x:null;
const iso=x=>typeof x==='string'&&/^\d{4}-\d\d-\d\d$/.test(x)&&x>='2023-01-01'&&Number.isFinite(Date.parse(x+'T00:00:00Z'))&&new Date(Date.parse(x+'T00:00:00Z')).toISOString().slice(0,10)===x;
function identity(q,t){
  if(t?.schema!=='dp-technical-v1-offline'||!t.output)return 'Technical output was not provided.';
  if(q.ticker!==t.ticker||q.issue!==t.issue||q.feed!==t.feed||q.adjustment!==t.adjustment||t.output.ticker!==q.ticker||t.output.issue!==q.issue||t.output.frozenProduction!==q.commit)
    return 'Source, ticker, issue, production baseline, or split basis does not match.';
  if(typeof q.sourceFingerprint!=='string'||!/^[a-f0-9]{64}$/.test(q.sourceFingerprint)||q.sourceFingerprint!==t.sourceFingerprint)return 'The admitted historical price and volume inputs do not match.';
  if(t.output.status!=='ok')return 'TAI did not admit the issue: '+(clean(t.output.reason)??'context unavailable');
  if(t.output.spot!==q.snapshot.spot)return 'Completed-close prices do not match.';
  if(t.output.analysis?.lifecycle?.asOf!==q.issue||t.output.analysis?.technicalFoundation?.date!==q.issue||t.output.analysis?.participation?.asOf!==q.issue)
    return 'Technical evidence is not from the same completed session.';
  return null;
}
const uncertaintyConditions={
  'higher-timeframes-disagree':'Higher-horizon trends disagree.',
  'boundary-event-opposes-higher-trend':'The local boundary event opposes the higher-horizon trend.',
  'short-horizon-opposes-established-direction':'The short horizon opposes the established trend.',
  'momentum-family-split':'Momentum signals conflict.',
  'rsi-stretch-alone-not-reversal':'A stretched RSI does not establish reversal.',
  'two-sided-volatility':'Volatility affects both sides and does not indicate direction.',
  'compressed-not-directional':'Compression does not indicate break direction.',
  'expansion-not-directional':'Expansion does not indicate break direction.',
  'consolidation-not-proof-of-accumulation':'Consolidation alone is not evidence of accumulation.'
};
const validZone=(z,role,spot)=>z&&[z.low,z.high,spot].every(finite)&&z.low>0&&z.high>=z.low&&(role==='support'?z.high<spot:z.low>spot);
const range=z=>({low:z.low,high:z.high});
function structuralAttention(q,t){
  const s=q.snapshot,spot=s.spot,exp=t?.structure?.experimental,life=t?.analysis?.lifecycle;
  const source=s.technical?.rankedLevels??{};
  const verified=exp?.status==='available'&&exp.asOf===q.issue;
  const retest=life?.boundaryEvidence;
  return Object.fromEntries(Object.values(roles).map(role=>[role,array(source[role]).map((z,i)=>{
    const geom=validZone(z,role,spot), discussion=[];
    if(i===0&&geom)discussion.push('First available native tier; watch whether the boundary holds or is accepted through.');
    if(t&&geom&&retest&&iso(retest.originDate)&&retest.originDate<=q.issue&&finite(retest.boundary)&&retest.boundary>=z.low&&retest.boundary<=z.high)
      discussion.push('TAI flags a dated price-path event inside this native zone. It does not establish future reliability.');
    const overlaps=verified&&geom?array(exp.reviewed?.[role]).filter(x=>validZone(x,role,spot)&&x.asOf===q.issue&&x.side===role&&x.phase==='held-retest'&&iso(x.birth)&&iso(x.confirmation)&&iso(x.latestRetest)&&x.birth<x.confirmation&&x.confirmation<x.latestRetest&&x.latestRetest<=q.issue&&x.low<=z.high&&x.high>=z.low)
      .map(x=>({...range(x),source:x.source??null,retestedOn:x.latestRetest})): [];
    if(overlaps.length)discussion.push('A dated experimental held-retest zone overlaps; the sources may share evidence and this does not raise a reliability estimate.');
    if(s.historyFallback)discussion.push('Native map uses limited or provisional history.');
    return {order:i,tier:z.tier??null,...range(z),nativeEvidence:z.status??z.kind??null,attention:discussion,experimentalOverlaps:overlaps,
      invalidation:geom?{reviewOnCompletedClose:role==='support'?'below':'above',price:role==='support'?z.low:z.high,meaning:'Review this native barrier hypothesis; an intraday probe alone does not establish acceptance.'}:null};
  })]));
}
function directionContext(t,side){
  if(!t)return 'unavailable';
  const l=t.analysis.lifecycle;
  if(l.status!=='available'||![-1,0,1].includes(l.diagnosticSign))return 'unavailable';
  if(l.diagnosticSign===0||array(l.conditions).some(x=>x==='higher-timeframes-disagree'||x==='boundary-event-opposes-higher-trend'))return 'unresolved';
  return l.diagnosticSign===(side==='call'?1:-1)?'toward-strike':'away-from-strike';
}
function coveredRisk(q,t,attention,side){
  const s=q.snapshot,role=roles[side],up=side==='call',spot=s.spot;
  const raw=array(s.strikes?.[side]), recovery=q.expiry!=null&&s.strikeRecovery?.horizon?.expirationDate===q.expiry?array(s.strikeRecovery.strikes?.[side]):[];
  const source=q.expiry==null?'native-undated':s.canEvaluate&&s.horizon?.expirationDate===q.expiry?'native-expiry':recovery.some(x=>finite(x?.price))?'native-strict-recovery':'unavailable';
  const strikes=source==='native-strict-recovery'?recovery:raw;
  const technicalRelation=directionContext(t,side);
  const between=K=>attention[role].filter(z=>validZone(z,role,spot)&&(up?z.high<K:K<z.low)).map(({tier,low,high})=>({tier,low,high}));
  const references=strikes.map((r,i)=>{
    if(!finite(r?.price))return null;
    return {row:i,tier:r.tier??r.label??null,price:r.price,technicalRelation,interveningNativeZones:between(r.price)};
  });
  const separatelySupplied=q.researchProbabilities?.status==='research-only'?array(q.researchProbabilities.bySide?.[side]):[];
  const researchReferenceContext=separatelySupplied.map(({target,reference})=>reference?{
    target,strike:reference.strike,technicalRelation,interveningNativeZones:between(reference.strike)
  }:{target,strike:null,technicalRelation:'unavailable',interveningNativeZones:[]});
  const foundation=t?.analysis.technicalFoundation?.directionalRisk?.[side];
  const referencesAvailable=references.some(Boolean);
  const relation=!referencesAvailable?'no-native-strike-reference':technicalRelation;
  let explanation=!referencesAvailable?'No native strike reference is available for this side.':
    relation==='unavailable'?'Comparable technical context is unavailable; no directional conclusion.':
    relation==='unresolved'?'Technical direction is unconfirmed or conflicting; no directional conclusion.':
    relation==='toward-strike'?'Observed technical direction conflicts with the no-crossing hypothesis, not with the validity of the calculation.':
    'Observed direction is consistent with the no-crossing hypothesis, but does not establish a reliable barrier or a safer strike.';
  return {side,hypothesis:up?'The underlying remains below the call reference.':'The underlying remains above the put reference.',
    strikeSource:source,references,researchReferenceContext,relation,explanation,technicalFlags:foundation?array(foundation.notes).slice():[],technicalCodes:foundation?array(foundation.codes).slice():[],
    adverseMove:up?'An upside move can put the underlying above a covered-call strike.':'A downside move can put the underlying below a cash-secured-put strike.',
    caution:'Direction and geometry are context only; no strike, terminal OTM probability or touch probability was revised.'};
}
function combine(quantitative,technical){
  const q=quantitative;
  if(q?.schema!=='dp-quantitative-v1-offline'||!q.snapshot||q.snapshot.ticker!==q.ticker||!iso(q.issue)||q.expiry!=null&&!iso(q.expiry))
    throw Error('Decision Intelligence requires an admitted quantitative output envelope');
  const reason=identity(q,technical),t=reason?null:technical.output;
  const snapshot=q.snapshot,h=t?.analysis?.lifecycle,foundation=t?.analysis?.technicalFoundation,attention=structuralAttention(q,t);
  const realized=snapshot.quantitative, forwardHorizon=realized&&snapshot.horizon;
  const expectedMove=forwardHorizon&&finite(realized.expectedMove)?{
    value:realized.expectedMove,lower:realized.lower,upper:realized.upper,expiry:forwardHorizon.expirationDate,
    statement:'Historical-volatility range reference, not a directional call or a calibrated coverage probability.',
    technicalRelation:'not-directionally-comparable',
    volatilityContext:foundation?.volatility?.state??null
  }:null;
  const conflicts=array(h?.conditions).map(x=>uncertaintyConditions[x]).filter(Boolean);
  for(const f of array(foundation?.conflicts)){const msg=clean(f?.reason)??clean(f?.detail)??clean(f?.text)??clean(f?.message)??clean(f);if(msg)conflicts.push(msg);}
  const invalidation=[clean(h?.invalidation)].filter(Boolean);
  if(!q.expiry)invalidation.push('If an expiry is selected, reassess against that exact supported horizon rather than reusing this undated context.');
  if(snapshot.historyFallback)invalidation.push('Reassess if completed history or the split basis changes.');
  const research=q.researchProbabilities;
  return {schema:'dp-decision-v1-offline',scope:notice,ticker:q.ticker,issue:q.issue,status:t?'combined':'quantitative-only',
    join:{status:t?'aligned':'withheld',reason},
    quantitativeReading:{
      priceBasis:snapshot.priceBasis??null,spot:snapshot.spot,historyStatus:snapshot.quality?.status??null,reason:snapshot.reason??null,
      volatility:snapshot.technical?.volatility??null,expectedMove,
      expirationStatus:!q.expiry?'not-requested':forwardHorizon?'native-dated-reference':snapshot.strikeRecovery?.horizon?.expirationDate===q.expiry?'native-strict-recovery-only':'unavailable',
      probabilities:research?.status??'not-supplied',
      probabilityPolicy:'Production structural and volatility references are not assigned probabilities. Any prior rolling receipt is shown independently at its own strike.'
    },
    technicalReading:t?{
      scenario:h.scenario,phase:h.phase,regime:foundation?.regime?.primary??null,horizons:{...h.horizons},
      direction:h.direction,dominantDirection:h.dominantDirection,momentum:foundation?.momentum?.state??null,
      volatility:foundation?.volatility?.state??null,participation:t.analysis.participation?.participation?.state??t.analysis.participation?.status??null,
      evidence:array(h.evidence).map(e=>({code:e?.code??null,detail:e?.detail??null})),confirmation:h.confirmation??null,invalidation:h.invalidation??null
    }:null,
    structuralAttention:attention,
    optionContext:Object.fromEntries(['call','put'].map(side=>[side,coveredRisk(q,t,attention,side)])),
    conflicts:[...new Set(conflicts)],invalidation,
    uncertainty:[...(reason?[reason]:[]),...array(h?.warnings).map(x=>x?.detail).filter(x=>typeof x==='string'),
      'Completed daily bars do not identify intraday sequencing, executable prices, premium or assignment.',
      'Breakout, retest and regime labels describe admitted observations, not validated forecasts.'
    ],
    invariants:{productionSnapshotChanged:false,pricesChanged:false,probabilitiesChanged:false}
  };
}
module.exports={combine};

};
modules["/dpdi-work/quantitative.cjs"]=(require,module,exports,__dirname)=>{
'use strict';
// Dependency lane: frozen production bundle and calendar only. No technical analyst is loaded.
const path=require('node:path');
const {production}=require('./paths.cjs');
const {calendar,envelope,date,quantitativeDates,sourceFingerprint,withFrozenGlobals}=require('./input.cjs');
const E=withFrozenGlobals(()=>require(path.join(production,'v9-engine-refactor.js')));
const commit='ef88586b7bc8689f46bdd9f9b69ae4ed32d56a82';
const targets=Object.freeze([.65,.70,.75,.80]);
function deepFreeze(x){
  if(!x||typeof x!=='object'||Object.isFrozen(x))return x;
  for(const v of Object.values(x))deepFreeze(v);
  return Object.freeze(x);
}
function observations(o,side,stamp){
  if(!o||typeof o!=='object'||o.ticker!==stamp.ticker||o.issue!==stamp.issue||o.expiry!==stamp.expiry||o.dte!==stamp.dte||o.spot!==stamp.spot||o.side!==side||o.source!=='prior-owner-review-rolling-control')
    throw Error('Quantitative reference does not match this symbol, issue, basis, side and horizon');
  if(date(o.lastMaturedExpiry)>=date(stamp.issue)||calendar.session(o.lastMaturedExpiry)!==true)
    throw Error('Quantitative training expiry is unmatured or unsupported');
  if(!Array.isArray(o.candidates)||!o.candidates.length)throw Error('Expected nonempty quantitative candidates');
  const sign=side==='call'?1:-1, seen=new Map();
  for(const r of o.candidates){
    if(!r||![r.strike,r.p_terminal_otm,r.p_touch].every(Number.isFinite)||r.strike<=0||sign*(r.strike-stamp.spot)<=0||r.p_terminal_otm<=0||r.p_terminal_otm>=1||r.p_touch<0||r.p_touch>1||r.p_touch+r.p_terminal_otm<1-1e-10)
      throw Error('Invalid frozen strike geometry or probabilities');
    if(seen.has(r.strike)&&(seen.get(r.strike).p_terminal_otm!==r.p_terminal_otm||seen.get(r.strike).p_touch!==r.p_touch))
      throw Error('Mismatched duplicate quantitative strike');
    seen.set(r.strike,r);
  }
  const ascending=[...seen.values()].sort((a,b)=>sign*(a.strike-b.strike));
  if(ascending.some((x,i)=>i>0&&(x.p_terminal_otm<ascending[i-1].p_terminal_otm-1e-10||x.p_touch>ascending[i-1].p_touch+1e-10)))
    throw Error('Nonmonotone quantitative reference strike ladder');
  return targets.map(target=>{
    const r=ascending.find(r=>r.p_terminal_otm>=target-1e-12&&r.p_touch+1e-12>=1-r.p_terminal_otm);
    const reference=r?{strike:r.strike,p_terminal_otm:r.p_terminal_otm,p_touch:r.p_touch,distance_pct:100*sign*(r.strike/stamp.spot-1),asOf:stamp.issue,contractVerified:false}:null;
    return {target,status:r?'selected':'no-quantitative-candidate',reference,suggestion:reference};
  });
}
function research(s,q,stamp){
  const supplied=s.quantitativeBySide;
  if(supplied==null)return {status:'not-supplied'};
  if(typeof supplied!=='object'||Array.isArray(supplied)||Object.keys(supplied).some(k=>!['call','put'].includes(k)))throw Error('Malformed quantitative receipt sides');
  const {expiry,dte,issue}=stamp;
  if(![4,7].includes(dte))throw Error('Offline probability receipts are supported at exact 4 or 7 DTE');
  for(let t=date(expiry)+864e5;new Date(t).getUTCDay()>=1&&new Date(t).getUTCDay()<=5;t+=864e5){
    if(calendar.session(new Date(t).toISOString().slice(0,10))===true)throw Error('Research expiry must be the final weekly exchange session');
  }
  if(!q.canEvaluate||q.horizon?.expirationDate!==expiry||q.strikeBasis!=='completed-close'||q.historyFallback||
     E.historyProblem(s.bars.slice(-750),calendar.closeTime(issue)+60000,s.ticker,'SIP',null))return {status:'withheld',reason:'Verified original completed-close basis was not available for this research receipt.'};
  const bySide=Object.fromEntries(['call','put'].map(side=>[side,supplied[side]==null?[]:observations(supplied[side],side,stamp)]));
  return {status:'research-only',source:'prior-owner-review-rolling-control',bySide,notice:'Probabilities carried from the retrospective research receipt; not production, contract listings or assignment probabilities.'};
}
function runQuantitative(input){
  const admitted=envelope(input),{ticker,issue,feed,adjustment,bars}=admitted,{expiry,dte}=quantitativeDates(input);
  const snapshot=withFrozenGlobals(()=>E.technicalSnapshot({
    ticker, bars:bars.slice(-750), quote:null, historySource:'Alpaca '+feed.toUpperCase()+' daily',
    inputs:expiry?{dte,expiration:expiry}:{}, includeBacktest:false
  },calendar.closeTime(issue)+60000));
  let researchProbabilities;
  try { researchProbabilities=withFrozenGlobals(()=>research(input,snapshot,{ticker,issue,expiry,dte,spot:snapshot.spot})); }
  catch(e){ researchProbabilities={status:'rejected',reason:e.message}; }
  return deepFreeze({schema:'dp-quantitative-v1-offline',ticker,issue,feed,adjustment,sourceFingerprint:sourceFingerprint(admitted),expiry,dte,commit,snapshot,researchProbabilities});
}
module.exports={runQuantitative};

};
modules["/dpdi-work/input.cjs"]=(require,module,exports,__dirname)=>{
'use strict';
const fs=require('node:fs'), crypto=require('node:crypto'), path=require('node:path');
const {production}=require('./paths.cjs');
const PIN=Object.freeze({'v9-engine-refactor.js':'d4c5f1f7a0af9893c27ded020ad1353607063a42ec9972ecccabd5ac068ad2d2','assets/js/exchange-calendar.js':'6d0b3ed2182bfa254c3ed9ebcaa726f694cda74001b8eca169c527ed1e6a7e25'});
const calendar=require(path.join(production,'assets/js/exchange-calendar.js'));
function date(d){
  if(typeof d!=='string'||!/^\d{4}-\d\d-\d\d$/.test(d)||d<'2023-01-01')throw Error('Expected a calendar-supported ISO market date');
  const t=Date.parse(d+'T00:00:00Z');
  if(!Number.isFinite(t)||new Date(t).toISOString().slice(0,10)!==d)throw Error('Invalid ISO market date');
  return t;
}
function envelope(input) {
  if(!input||typeof input!=='object'||Array.isArray(input))throw Error('Expected the completed-close input envelope');
  const {ticker,issue,atCompletedClose,feed,adjustment,bars}=input;
  date(issue);
  if(typeof ticker!=='string'||!/^[A-Z][A-Z0-9.-]{0,12}$/.test(ticker)||!['sip','iex'].includes(feed)||adjustment!=='split'||atCompletedClose!==true||calendar.session(issue)!==true)
    throw Error('Require one ticker and completed split-consistent SIP or IEX market-session data');
  if(!Array.isArray(bars)||!bars.length||bars.at(-1)?.date!==issue)throw Error('Expected last bar to be the completed issue close');
  let previous='';
  for(const b of bars){
    date(b?.date);
    if(b.date<=previous||b.date>issue||calendar.session(b.date)!==true||b.complete===false||b.completed===false||b.isComplete===false)throw Error('Unordered, future, or incomplete market history');
    if((b.ticker!==undefined&&b.ticker!==ticker)||(b.feed!==undefined&&b.feed!==feed)||(b.adjustment!==undefined&&b.adjustment!==adjustment))throw Error('Mixed symbol, feed or price basis');
    if(![b.open,b.high,b.low,b.close].every(x=>Number.isFinite(x)&&x>0)||b.low>Math.min(b.close,b.open)||b.high<Math.max(b.close,b.open)||
       (b.volume!=null&&(!Number.isFinite(b.volume)||b.volume<0)))throw Error('Invalid OHLCV');
    previous=b.date;
  }
  return {ticker,issue,atCompletedClose,feed,adjustment,bars};
}
function sourceFingerprint({ticker,issue,feed,adjustment,bars}){
  // Only the admitted input columns observed by the two lanes; no raw row
  // or storage identifier is emitted. Values are normalized to a fixed order.
  const tuple=bars.slice(-750).map(b=>[b.date,b.open,b.high,b.low,b.close,b.volume??null,b.symbol??null,b.ticker??null,b.feed??null,b.adjustment??null,b.basisId??null]);
  return fingerprint;
}
function withFrozenGlobals(action){
  // The frozen legacy bundles bind these global names during module load.
  // Restore their previous descriptors even if a dependency fails to load.
  const names=['dpExchange','DPV9'], descriptors=names.map(k=>Object.getOwnPropertyDescriptor(globalThis,k));
  try{
    globalThis.dpExchange=calendar;
    return action();
  }finally{
    names.forEach((k,i)=>descriptors[i]?Object.defineProperty(globalThis,k,descriptors[i]):delete globalThis[k]);
  }
}
function quantitativeDates(s){
  if(s.expiry==null)return {expiry:null,dte:null};
  const dte=(date(s.expiry)-date(s.issue))/864e5;
  if(!Number.isInteger(dte)||dte<1||dte>90||calendar.session(s.expiry)!==true)throw Error('Expected a verified exchange expiry 1–90 calendar days after the issue');
  return {expiry:s.expiry,dte};
}
module.exports={calendar,envelope,date,quantitativeDates,sourceFingerprint,withFrozenGlobals,PIN};

};
modules["/dpdi-work/paths.cjs"]=(require,module,exports,__dirname)=>{
'use strict';
const path=require('node:path');
const frozenV1=path.resolve(process.env.DP_TAI_V1_ROOT||path.join(__dirname,'../dpv52-tai'));
const frozenV2=path.resolve(process.env.DP_TAI_V2_ROOT||path.join(__dirname,'../dpv2-work'));
module.exports={frozenV1,frozenV2,production:path.join(frozenV1,'comparator/prior/frozen')};

};
modules["/dpdi-work/technical.cjs"]=(require,module,exports,__dirname)=>{
'use strict';
// Only this adapter imports frozen TAI V2; it does not read quantitative
// results, caller strike suggestions, forecasts, receipts or expiry.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {frozenV1,frozenV2}=require('./paths.cjs');
const {envelope,sourceFingerprint,withFrozenGlobals}=require('./input.cjs');
const pinsV2={
  'analyst/lifecycle.cjs':'d9e9bda96bb46c5b44680ee7f15ed574ba1828a106f8bc71bf18b76a7b74a0f5',
  'integration/context.cjs':'d93b67610cc2a80114c30ba8aa1da6626f6340449bdc22da974bc61c3d071f6f',
  'integration/engine.cjs':'e44cb288d5c83593e563d3d79dfcae2513c6f16bad9c19e5052fb64a79f5f6a4',
  'structure/structure.cjs':'c1698b15b6ea331a595105c9ffe8ced687faba1101722527e9003e571b1863f6',
  'volume/events.cjs':'4d5d761721cc10f9fd608a3343d81a577910ab600f4bad5e47129e7c92089729'
};
const pinsV1={
  'tai/engine.cjs':'e54fa889a9224f80ca2b1fd1debdb99dbfeecf44cf0a31d01af1b4e6be287b03',
  'tai/rules.cjs':'37c11802476d9a590365d4d7939aeab360669813dcf4094a79d363e9ed6a1a79',
  'tai/modules/trend.cjs':'213ebda8d58b86134207df048bf4a84884fed2eb05f781267beedc6825776918',
  'tai/modules/vol.cjs':'b649dcb6e3743b10286e22e28f0d2527dca5a51b1b89a366cb6683102bb92c57',
  'tai/modules/volume.cjs':'08b6e28ef1c4f00a7ea4a337a48e1d73032a172c1ca411057800093bf30e32a8',
  'tai/modules/structure.cjs':'f84ef4c21a4d7666317bc47bd862d023a671cda8ea7c61b05a91b03bf3ccb325',
  'tai/modules/strike-integration.cjs':'d1f57a21038c9c85be82d1eab03dcbef96eec2eeef6e83a4e30fe7df6481f309',
  'comparator/prior/candidates/technical-v2.cjs':'82365f326566ea09c60ff996ec38190383204c64e41219790ecc1b891dfa4155'
};
function verify(base,pins){
  for(const [file,want] of Object.entries(pins)){
    if(crypto.createHash('sha256').update(fs.readFileSync(path.join(base,file))).digest('hex')!==want)
      throw Error('TAI checkpoint source does not match its reviewed bytes: '+file);
  }
}
let verified=false;
function runTechnical(input){
  const x=envelope(input);
  const output=withFrozenGlobals(()=>{
    return require(path.join(frozenV2,'integration/engine.cjs')).analyzeTechnicalV2(x);
  });
  return {schema:'dp-technical-v1-offline',ticker:x.ticker,issue:x.issue,feed:x.feed,adjustment:x.adjustment,sourceFingerprint:sourceFingerprint(x),output};
}
module.exports={runTechnical};

};
modules["/dpv2-work/analyst/lifecycle.cjs"]=(require,module,exports,__dirname)=>{
'use strict';
/** Research only. Public low-level inputs must be independently admitted, completed and split-consistent. */
const path=require('node:path');
const PINNED=process.env.DP_TAI_V1_ROOT||path.resolve(__dirname,'../../dpv52-tai');
const calendar=require(path.join(PINNED,'comparator/prior/frozen/assets/js/exchange-calendar.js'));
const {computeTechnicalSeries}=require(path.join(PINNED,'comparator/prior/candidates/technical-v2.cjs'));
const finite=Number.isFinite,D=x=>x===1?'up':x===-1?'down':'neutral',S=x=>x==='up'?1:x==='down'?-1:0,sg=(v,e=0)=>v>e?1:v< -e?-1:0;
const P=Object.freeze({radius:3,lookback:64,divMaxAge:15,minimumSpacing:5,priceATR:.20,RSIPoints:3,histATR:.05,breakATR:.10});
const last=new Map;
function previous(d){if(!last.has(d)){let r=null;for(let k=1;k<=8;k++){const v=new Date(Date.parse(d)-k*864e5).toISOString().slice(0,10);if(calendar.session(v)){r=v;break;}}last.set(d,r);}return last.get(d);}
function checked(b,s,d,t,flow){
 if(!Array.isArray(b)||!Array.isArray(s)||!b.length||s.length!==b.length||typeof d!=='string'||b.at(-1)?.date!==d||d<'2023'||!calendar.session(d))throw Error('Expected a completed, aligned calendar-supported session prefix');
 if(t!=null&&t.date!==d||flow!=null&&flow.asOf!==d)throw Error('As-of context mismatch');
 let seg=0;
 for(let i=0;i<b.length;i++){
  const q=b[i],z=s[i];
  if(!q||!z||!/^\d{4}-\d\d-\d\d$/.test(q.date)||q.date<'2023'||q.date>d||!calendar.session(q.date)||q.date!==z.date||i&&b[i-1].date>=q.date||q.close!==z.close||!['open','close','high','low'].every(k=>finite(q[k])&&q[k]>0)||q.high<Math.max(q.close,q.open)||q.low>Math.min(q.close,q.open)||[q.complete,q.completed,q.isComplete,z.complete,z.completed,z.isComplete].includes(false))throw Error('Mixed/invalid price or indicator prefix');
  if(i&&(z.quality?.gapReset||previous(q.date)!==b[i-1].date))seg=i;
 } return seg;
}
function pivots(b,s,start){
 const hi=[],lo=[],r=P.radius,n=b.length;
 for(let i=Math.max(start+r,n-P.lookback);i<n-r;i++){
  const h=b[i].high,l=b[i].low;let high=true,low=true;
  for(let j=i-r;j<=i+r;j++)if(i!==j){if(b[j].high>=h)high=false;if(b[j].low<=l)low=false;}
  // An outside bar with both extremes does not disclose intraday sequence. Never use as either swing.
  if(high===low)continue;
  (high?hi:lo).push({i,when:b[i].date,confirmed:b[i+r].date,price:high?h:l,rsi:s[i].rsi14,hist:s[i].macdHistogram});
 }
 return {hi,lo};
}
function divergences(b,s,p){
 const n=b.length-1,out=[];
 for(const [turn,series,other] of [[-1,p.hi,p.lo],[1,p.lo,p.hi]]){
  const [a,c]=series.slice(-2);if(!a||!c||c.i-a.i<P.minimumSpacing||n-c.i-P.radius>P.divMaxAge)continue;
  const attr=s[c.i].atr14,z=-turn;
  if(!(attr>0)||![a.rsi,c.rsi,a.hist,c.hist].every(finite)||z*(c.price-a.price)<P.priceATR*attr||turn*(c.rsi-a.rsi)<P.RSIPoints||turn*(c.hist-a.hist)<P.histATR*attr)continue;
  const inside=other.filter(x=>x.i>a.i&&x.i<c.i);
  if(!inside.length)continue; // no intervening swing => same move, not two legs
  const neck=inside.reduce((u,v)=>turn<0?(u.price<v.price?u:v):(u.price>v.price?u:v));
  const line=neck.price,first=c.i+P.radius;
  // Expire a warning on a subsequent extension through its later extremum. Do not resurrect it.
  let invalidated=null,breakAt=null;
  for(let k=first;k<=n;k++){
   const at=s[k-1]?.atr14;if(!(at>0))continue;
   if(z*(b[k].close-c.price)>P.breakATR*at){invalidated=b[k].date;break;}
   if(turn*(b[k].close-line)>P.breakATR*at){if(!breakAt)breakAt=b[k].date;}else if(turn*(b[k].close-line)< -P.breakATR*at)breakAt=null;
  }
  out.push({side:D(turn),firstSwing:a.when,firstKnown:a.confirmed,secondSwing:c.when,knownAt:c.confirmed,neckDate:neck.when,neckPrice:line,extreme:c.price,firstPrice:a.price,deltaRSI:c.rsi-a.rsi,deltaHistogram:c.hist-a.hist,confirmedAt:breakAt,invalidatedAt:invalidated});
 }return out;
}
function core({bars:b,states:s,technical:t=null,asOf,participation:flow=null,structure=null}){
 const start=checked(b,s,asOf,t,flow),n=b.length-1,a=s[n],len=n-start+1,atr=a.atr14;
 const evidence=[],warnings=[],conditions=[],unknown=(name,message)=>warnings.push({code:name,detail:message});
 const row={schema:'dp-tai-v2-lifecycle/1',asOf,status:'available',scenario:'indeterminate',phase:'unresolved',direction:'neutral',dominantDirection:'neutral',evidence,warnings,conditions,
 horizons:{short:'unavailable',intermediate:'unavailable',long:'unavailable',weekly:'unavailable'},swings:[],confirmation:null,invalidation:null,diagnosticSign:0,
 policy:'Completed-session analytical description only. No terminal, touch or assignment probability; no strike change or exclusion.'};
 // Preserve 1-to-1 evidence to a dated, resolved structural observation. It contextualizes a
 // reading but is not another trend vote or a reason to change a strike. No prices invented.
 if(structure?.status==='available'){
  if(structure.asOf!==asOf)throw Error('As-of structural evidence mismatch');
  row.nearbyStructure={};
  for(const side of ['support','resistance']){
   const z=side==='support'?1:-1;
   const list=(structure.discovered?.[side]||[]).filter(q=>q?.side===side&&q.eligible===true&&q.phase==='held-retest'&&
    typeof q.confirmation==='string'&&q.confirmation<=asOf&&typeof q.latestRetest==='string'&&q.latestRetest>=q.confirmation&&q.latestRetest<=asOf&&
    finite(q.price)&&q.price>0&&z*(a.close-q.price)>0&&atr>0)
    .slice().sort((a,b)=>z*(b.price-a.price)||String(a.birth).localeCompare(String(b.birth)));
   const q=list[0];row.nearbyStructure[side]=q?{price:q.price,distanceATR:z*(a.close-q.price)/atr,confirmedAt:q.confirmation,lastHeldRetest:q.latestRetest,source:q.family}:null;
  }
 }
 const set=(sc,phase,d,code,detail,confirmation,invalidation,actionable=false)=>{
  Object.assign(row,{scenario:sc,phase,direction:D(d),confirmation,invalidation,diagnosticSign:actionable?d:0});
  evidence.push({code,asOf,detail});return row;
 };
 const inf='Additional completed sessions or confirming context is required.';
 if(!(atr>0)||len<25){row.status='insufficient'; return set('insufficient-history','insufficient',0,'history-gate','No positive ATR or fewer than 25 uninterrupted sessions.',inf,'Re-evaluate if input dates or price basis change.');}
 if(len<210)unknown('long-horizon-unavailable','A 200-session mean and 10-session slope require 210 contiguous sessions.');
 const ma=(last,k)=>{let c=0;for(let i=last-k+1;i<=last;i++)c+=b[i].close;return c/k;},trend=(px,mean,old)=>{if(![px,mean,old].every(finite))return null;const l=sg(px-mean,.10*atr),v=sg(mean-old,.10*atr);return l===v?l:0;};
 const st=len>=25?trend(a.close,a.ema20,s[n-5].ema20):null;
 const midMA=len>=55?ma(n,50):null, mid=len>=55?trend(a.close,midMA,ma(n-5,50)):null;
 const lt=len>=210?trend(a.close,a.sma200,s[n-10].sma200):null;
 const wk=len>=105&&a.quality?.weeklyWarmed&&[-1,0,1].includes(a.regime?.weeklyTrend)?a.regime.weeklyTrend:null;
 const map=x=>x===null?'unavailable':D(x),h={short:map(st),intermediate:map(mid),long:map(lt),weekly:map(wk)};row.horizons=h;
 const anchor=mid&&lt&&wk&&mid===lt&&lt===wk?lt:0;
 const momentum= t?.momentum??{}; // Used to explain disagreements, not to override structural evidence.
 const conflict=([mid,lt,wk].includes(1)&&[mid,lt,wk].includes(-1));
 if(conflict)conditions.push('higher-timeframes-disagree');
 if(st&&anchor&&st!==anchor)conditions.push('short-horizon-opposes-established-direction');
 if(momentum.state==='conflicting')conditions.push('momentum-family-split');
 if(a.rsi14>=70||finite(a.rsi14)&&a.rsi14<=30)conditions.push('rsi-stretch-alone-not-reversal');
 if(t?.volatility?.state==='volatile')conditions.push('two-sided-volatility');
 if(t?.volatility?.state==='compressed')conditions.push('compressed-not-directional');
 if(t?.volatility?.state==='expanding')conditions.push('expansion-not-directional');
 if(flow?.consolidation?.state==='consolidating')conditions.push('consolidation-not-proof-of-accumulation');
 if(flow?.participation?.state==='unavailable')unknown('participation-unavailable','Comparable volume is unavailable; a price-only observation is not volume confirmation.');
 row.dominantDirection=D(anchor);
 const p=pivots(b,s,start),dv=divergences(b,s,p);row.swings=dv;
 const active=dv.filter(x=>!x.invalidatedAt);
 const event=flow?.status==='ok'?flow?.event:null,ed=S(event?.direction),es=event?.state;
 const verified=ed&&typeof event?.originDate==='string'&&event.originDate<=asOf&&event.originDate>=b[start].date&&finite(event.boundary)&&event.boundary>0&&previous(event.originDate)&&calendar.session(event.originDate)&&(!event.confirmedAt||event.confirmedAt<=asOf&&event.confirmedAt>=event.originDate);
 if(es==='ambiguous')return set('ambiguous-boundary-event','unconfirmed',0,'unknown-intraday-sequence','Both boundaries were crossed on the same daily bar; their order is unknown.',
  'An unambiguous subsequent completed session is needed.','Do not infer a successful break from either wick.');
 const needsConfirmation=['accepted','retest','role-reversal'].includes(es);
 if(es&&es!=='none'&&es!=='inconclusive'&&(!verified||needsConfirmation&&(!event.confirmedAt||calendar.session(event.confirmedAt)!==true||event.confirmedAt===event.originDate))){
  return set('invalid-event-provenance','withheld',0,'boundary-evidence-ineligible','The event lacks a valid dated origin/acceptance, compatible direction or positive boundary.',
   'Provide a matching, completed-session event receipt.','Do not draw a directional inference from a malformed receipt.');
 }
 if(verified&&anchor&&ed!==anchor)conditions.push('boundary-event-opposes-higher-trend');
 const ef=verified&&['accepted','retest','role-reversal','failed-break'].includes(es);
 if(ef){
  row.boundaryEvidence={state:es,originalDirection:D(ed),boundary:event.boundary,originDate:event.originDate,confirmedAt:event.confirmedAt??null,participationAtBreak:event.participationAtBreak??'unavailable'};
  const label=ed>0?'breakout':'breakdown';if(event.participationAtBreak!=='confirmed')unknown('volume-not-confirming','A closed-price boundary event is observable; comparable volume did not independently confirm it or was unavailable.');
  if(es==='failed-break')return set('failed-'+label,'invalidated',0,'failed-closed-boundary','A prior boundary attempt returned inside. A failed move is not by itself an opposite-direction trade.',
    'A subsequent close outside, followed by renewed acceptance, creates a new hypothesis.','The original breakout/breakdown thesis has already failed.');
  if(es==='role-reversal'||es==='retest')return set(es==='role-reversal'?'confirmed-role-reversal':'boundary-retest','retest',ed,'prior-boundary-revisited','Price revisited a previously accepted boundary; role confirmation and a touch alone are distinct.',
    'Holding on subsequent completed closes provides follow-through.','A close accepted back through the original boundary negates the proposed role.',es==='role-reversal'&&!conflict&&(!anchor||anchor===ed));
 }
 const confirmed=active.filter(x=>x.confirmedAt);
 if(confirmed.length===1){
  const d=S(confirmed[0].side);return set('swing-reversal-confirmed','confirmed',d,'divergence-neck-breach','Two confirmed price swings diverged from RSI and MACD histogram, then price crossed the intervening reaction swing.',
   'Confirmation means the completed price-path conditions occurred, not a guaranteed trend change.','Reclaiming the reaction swing or extending the old extreme invalidates this reading.',!conflict);
 }
 if(ef&&es==='accepted'){
  return set(ed>0?'accepted-breakout':'accepted-breakdown','accepted',ed,'accepted-closed-boundary','A multi-close event accepted the previously known boundary; participation and higher-horizon conflict remain separate.',
   'Additional closes beyond the boundary or successful retest strengthen the reading.','Closing and holding back inside the original price boundary invalidates acceptance.',!conflict&&(!anchor||anchor===ed));
 }
 if(active.length===1){
  const d=S(active[0].side);return set('momentum-divergence-watch','unconfirmed',0,'regular-divergence','A new price extreme was not confirmed by two momentum measures from the same family. This is an exhaustion warning, not a reversal.',
   'A '+(d===1?'close above':'close below')+' the intervening confirmed swing is required.','A close extending the latest extreme cancels the warning.');
 }
 if(verified&&['probe','break-attempt'].includes(es)){
  const k=es==='ambiguous'?'ambiguous-boundary-event':'unconfirmed-boundary-attempt';
  return set(k,'unconfirmed',0,'acceptance-not-established','Price probed a boundary without confirmed acceptance. No direction is inferred.',
   'Wait for acceptance outside or a failed break back into the range.','A return inside negates the directional attempt.');
 }
 if(conflict||active.length>1)return set('conflicting-timeframes-or-swings','conflicted',0,'evidence-conflict','Higher-horizon trends or opposing swing hypotheses conflict. The system withholds a directional conclusion.',
  'A resolved swing break or aligned higher horizons is needed.','Renewed divergence supersedes any tentative direction.');
 const band=t?.volatility?.state;
 if(anchor){
  const z=anchor,prior=b[n-1],priorE=s[n-1].ema20,near=finite(a.ema20)&&Math.abs(a.close-a.ema20)<=.80*atr,
   high=b.slice(n-10,n).reduce((v,r)=>Math.max(v,z*r.close),-Infinity),draw=high-z*a.close,above=z*(a.close-midMA)>0,
   recovered=finite(priorE)&&z*(prior.close-priorE)<=0&&z*(a.close-a.ema20)>.10*atr&&z*(a.close-prior.close)>0;
  if(above&&recovered)return set('pullback-reclaim','recovering',z,'retracement-reclaim','The established trend retained its intermediate mean; price reclaimed its short mean after a pullback.',
   'Follow-through without losing the reclaimed mean strengthens recovery.','Failure back through the intermediate mean undermines continuation.',true);
  if(above&&draw>=.50*atr&&(near||st!==z))return set('orderly-pullback','watching',0,'countermove-with-trend-intact','Price retraced toward its short mean without breaking the established multi-horizon alignment. This is not yet a confirmed resumption.',
   'Reclaim the short mean with a new directional close.','Acceptance through the intermediate mean or a confirmed structural break undermines the intact trend.');
  if(st===z&&a.adx14>=25){const opposing=finite(a.macdHistogram)&&z*a.macdHistogram<-.01*atr&&finite(a.rsi14)&&z*(a.rsi14-50)<0;
   if(opposing)return set('trend-follow-through-weakening','deteriorating',0,'opposing-momentum','The price trend persists, but RSI and MACD direction jointly oppose it. No confirmed opposite swing break.',
    'A break of the intervening reaction swing would confirm structural deterioration.','Renewed aligned directional momentum cancels this warning.');
   return set(z===1?'established-uptrend':'established-downtrend','established',z,'multi-horizon-trend','Short, intermediate, long and completed-week directions agree; ADX describes strength, not direction.',
    'The trend remains intact while higher horizons and price structure align.','A contrary accepted boundary or loss of multi-horizon alignment weakens the thesis.',true);
  }
 }
 if(band==='compressed')return set('volatility-compression','waiting',0,'compression-without-direction','Range and volatility contracted; there is no independently confirmed directional break.',
  'Wait for a closed boundary break, acceptance and a review of participation.','Re-expansion without an accepted break ends the compression reading.');
 if(flow?.consolidation?.state==='consolidating'&&!anchor&&!['expanding','volatile'].includes(band)||t?.regime?.underlying==='ranging'||finite(a.adx14)&&a.adx14<=20&&!anchor&&!['expanding','volatile'].includes(band))
  return set('range-consolidation','balanced',0,'weak-trend-without-break','Compressed price travel or weak trend evidence without an accepted break supports a range reading, not proof of accumulation or distribution.',
   'Acceptance beyond a known boundary changes the range thesis.','Sustained directional expansion negates it.');
 if(band==='volatile'||band==='expanding')return set('volatility-expansion','uncertain',0,'variance-not-direction','Volatility expanded, but neither structure nor aligned trend established direction.',
  'A dated boundary acceptance can establish a directional thesis.','A return to normal range removes this uncertainty qualifier.');
 return set('transition-or-insufficient-confirmation','unresolved',0,'no-confirmed-thesis','Available evidence does not establish a trend, range, or reversal.',inf,'A newly accepted boundary or verified alignment supersedes this state.');
}
function evaluateIssue(input){
 const v1=require(path.join(PINNED,'tai/engine.cjs')),r=v1.analyzeTechnical(input);
 if(r.status!=='ok')return {asOf:input.issue,status:'withheld',scenario:'withheld-by-v1',reason:r.reason};
 const bars=input.bars.slice(-750),states=computeTechnicalSeries(bars,{asOfDate:input.issue});
 const {analyzeParticipation}=require('../volume/events.cjs');
 const participation=analyzeParticipation({bars,issue:input.issue,ticker:input.ticker,feed:input.feed,adjustment:input.adjustment,calendar});
 const {analyzeStructureV2}=require('../structure/structure.cjs'),structure=analyzeStructureV2({bars,marketMap:{levels:r.baselineGeometry},atr:r.technical.atr14});
 return core({bars,states,technical:r.technical,asOf:input.issue,participation,structure});
}
module.exports={analyzeLifecycle:core,evaluateIssue,P};
if(require.main===module){try{console.log(JSON.stringify(evaluateIssue(JSON.parse(require('node:fs').readFileSync(process.argv[2]||0,'utf8'))),null,2));}catch(e){console.error(e.message);process.exitCode=1;}}

};
modules["/dpv2-work/integration/context.cjs"]=(require,module,exports,__dirname)=>{
'use strict';

// Describe only exact between-price-and-strike geometry. Does not change
// either alternative geometry, K, forecast, or coverage. A zone's distance
// from a different strike is not used as evidence for this one.
function describeBarrier({side,spot,strike,issue,atr,structure,frozenBarriers=[],lifecycle}) {
  if (!['call','put'].includes(side) || ![spot,strike,atr].every(Number.isFinite) || !(atr>0) ||
      typeof issue!=='string'||issue>='2027'||lifecycle?.asOf!==issue) return null;
  const dir=side==='call'?1:-1, role=dir===1?'resistance':'support';
  if (dir*(strike-spot)<=0 || strike<=0 || spot<=0) return null;
  const ok=(lo,hi)=>[lo,hi].every(Number.isFinite)&&lo>0&&hi>=lo&&
    (dir===1?spot<lo && hi+0.10*atr<=strike:spot>hi && lo-0.10*atr>=strike);
  const nearer=(l,r)=>dir===1?r.high-l.high||r.low-l.low:l.low-r.low||l.high-r.high;
  const stable=frozenBarriers.filter(z=>z.side===role&&z.asOf===issue&&z.quality==='confirmed'&&z.status==='intact'&&ok(z.lower,z.upper))
    .map(z=>({low:z.lower,high:z.upper,source:z.source})).sort(nearer)[0]??null;
  const candidate=structure?.status==='available'&&structure.asOf===issue?(structure.reviewed?.[role]??[])
    .filter(z=>z.asOf===issue&&z.phase==='held-retest'&&['prior-gap-inventory','accepted-balance-boundary'].includes(z.source)&&
       typeof z.birth==='string'&&typeof z.confirmation==='string'&&typeof z.latestRetest==='string'&&
       z.birth<z.confirmation&&z.confirmation<z.latestRetest&&z.latestRetest<=issue&&ok(z.low,z.high))
    .map(z=>({low:z.low,high:z.high,latestRetest:z.latestRetest,source:z.source})).sort(nearer)[0]??null:null;
  const overlap=!!(stable&&candidate&&stable.low<=candidate.high&&candidate.low<=stable.high);
  return {
    asOf:issue, role, historical:stable, alternative:candidate, overlapping:overlap,
    // Overlap can come from one price event reported by multiple detectors.
    independence:overlap?'not-established':'not-claimed',
    finding: stable&&candidate?'historical-and-experimental-context':stable?'historical-context-only':candidate?'experimental-context-only':'no-admitted-intervening-zone',
    caution:'Geometry only. This does not estimate barrier reliability, change the strike, or adjust a probability.'
  };
}
module.exports={describeBarrier};

};
modules["/dpv2-work/integration/engine.cjs"]=(require,module,exports,__dirname)=>{
'use strict';
/** V2 research adapter, NOT a browser/dashboard entry point. */
const fs = require('node:fs');
const path = require('node:path');

const checkpoint = process.env.DP_TAI_V1_ROOT || path.resolve(__dirname, '../../dpv52-tai');
const V1 = require(path.join(checkpoint, 'tai/engine.cjs'));
const R = path.join(checkpoint, 'comparator/prior');
const E = require(path.join(R, 'frozen/v9-engine-refactor.js'));
const calendar = require(path.join(R, 'frozen/assets/js/exchange-calendar.js'));
const { computeTechnicalSeries } = require(path.join(R, 'candidates/technical-v2.cjs'));
const frozenProduction = 'ef88586b7bc8689f46bdd9f9b69ae4ed32d56a82';
const source = 'completed split-SIP daily OHLC, retrospective';
const TARGETS = Object.freeze([.65, .70, .75, .80]);
const { describeBarrier } = require('./context.cjs');
const notice = 'Offline technical interpretation. Not a calibrated probability, listed contract, or trading instruction.';

function prepare(s, dated) {
  const dte = V1.validate(s, dated);
  const bars = s.bars.slice(-750), now = calendar.closeTime(s.issue) + 60000;
  const head = { ticker:s.ticker, issue:s.issue, source:s.feed==='sip'?source:'completed split-IEX daily OHLC, single exchange', frozenProduction, dte:dated ? dte : undefined, expiry: dated ? s.expiry : undefined };
  const reason = E.historyProblem(bars, now, s.ticker, s.feed.toUpperCase(), null);
  if (reason) return { original: { ...head, status:'withheld', reason } };
  const ind = E.indicators(bars, now);
  if (!ind.quality?.ok || !(ind.atr > 0) || ind.price !== bars.at(-1).close) {
    return { original: { ...head, status:'withheld', reason:'Frozen price/history/ATR integrity gate withheld the reference' } };
  }
  const states = computeTechnicalSeries(bars, { asOfDate:s.issue });
  const marketMap = E.structuralMap(ind, bars, ind.price, now);
  const original = { ...head, ...V1.technicalFrom(s,bars,states,marketMap,ind.atr) };
  if (!dated) return { original, bars, states, marketMap, ind };
  const raw = E.technicalSnapshot({
    ticker:s.ticker, bars, quote:null, historySource:'Alpaca SIP daily',
    inputs:{dte,expiration:s.expiry}, includeBacktest:false
  }, now);
  original.native = Object.fromEntries(['call','put'].map(side=>[side,(raw.strikes?.[side]??[]).map(r=>r?.price??null)]));
  original.productionHorizon = raw.horizon;
  original.quantitativeProvenance = 'Copied, never estimated by Technical Analysis Intelligence. Native production price tiers do not carry calibrated probabilities.';
  original.strike = { status:'withheld', reason:'Exact, matched, matured offline calibration receipts were not supplied' };
  if (raw.canEvaluate && raw.horizon?.expirationDate === s.expiry && s.quantitativeBySide) {
    const stamp = { ticker:s.ticker, issue:s.issue, expiry:s.expiry, dte, spot:original.spot };
    const barriers = V1.asBarriers(original.structure,s.issue,original.spot), policy = V1.packageNames().strike;
    original.strike = { status:'research-only', bySide:{}, barriers };
    for (const side of ['call','put']) {
      const r=s.quantitativeBySide[side];
      if (r==null) { original.strike.bySide[side]=[]; continue; }
      const quantitative=V1.checkedQuant(r,side,stamp);
      original.strike.bySide[side]=TARGETS.map(target=>({target,
        observation:policy({side,dte,target,spot:original.spot,issueDate:s.issue,quantitative,technical:original.technical,barriers,mode:'observe'})
      }));
    }
  }
  return { original, bars, states, marketMap, ind };
}

function augment(s, { original, bars, states, marketMap, ind }) {
  const head = {
    schema: 'dp-tai-v2-offline', status: original.status,
    ticker: original.ticker, issue: original.issue, expiry: original.expiry,
    dte: original.dte, frozenProduction: original.frozenProduction, source: original.source,
    liveApproved: false, notice,
  };
  if (original.status !== 'ok') return { ...head, reason: original.reason };
  // Share one verified as-of technical series and frozen native market map.
  // No model fit, data fetch, lookahead, or browser write occurs here.
  const asOf = original.issue;
  const { analyzeParticipation } = require('../volume/events.cjs');
  const { analyzeStructureV2 } = require('../structure/structure.cjs');
  const { analyzeLifecycle } = require('../analyst/lifecycle.cjs');
  const participation = analyzeParticipation({ bars, issue: asOf, calendar, ticker: original.ticker, feed: s.feed, adjustment: s.adjustment });
  const structure = analyzeStructureV2({ bars, marketMap, atr: ind.atr });
  const lifecycle = analyzeLifecycle({ bars, states, technical: original.technical, asOf, participation, structure });
  const analysis = { lifecycle, participation, technicalFoundation: original.technical };
  const v1BySide = original.strike?.bySide;
  // Preserve even a missing selection, missing calibration, or rejected input.
  let strike = original.strike ? { status: original.strike.status, reason: original.strike.reason } : undefined;
  if (v1BySide) {
    const { explainReference } = require('../strike/index.cjs');
    strike = { status: 'research-explanation-only', bySide: {}, noDeferral: true, quantitativeProvenance: original.quantitativeProvenance };
    for (const side of ['call', 'put']) {
      strike.bySide[side] = (v1BySide[side] ?? []).map(({ target, observation }) => {
        const reference = observation.quantitativeReference ?? null;
        // Preserve the full known V1 object; pass a detached copy to the
        // experimental explanation specialist so it cannot alter the rails.
        const structuralContext = reference ? describeBarrier({
          side, spot:original.spot, strike:reference.strike, issue:asOf, atr:ind.atr,
          structure, lifecycle, frozenBarriers:original.strike.barriers
        }) : null;
        const advisory = explainReference({
          side, dte: original.dte, target, spot: original.spot, issueDate: asOf,
          observation: JSON.parse(JSON.stringify(observation)), analyst: lifecycle, structuralContext,
        });
        if (JSON.stringify(advisory.reference ?? null) !== JSON.stringify(reference)) throw Error('Advisory changed the quantitative reference');
        return { target, status: observation.status, reference, suggestion: observation.suggestion ?? null, structuralContext, advisory };
      });
    }
  }
  return { ...head, spot: original.spot, analysis,
    structure: { native: original.baselineGeometry, experimental: structure },
    native: original.native, productionHorizon: original.productionHorizon, strike };
}

function analyzeTechnicalV2(s) { return augment(s, prepare(s, false)); }
function evaluateV2(s) { return augment(s, prepare(s, true)); }

if (require.main === module) {
  try {
    const input = JSON.parse(fs.readFileSync(process.argv[2] ?? 0, 'utf8'));
    const out = input.expiry != null ? evaluateV2(input) : analyzeTechnicalV2(input);
    process.stdout.write(JSON.stringify(out) + '\n');
  } catch (e) {
    process.stderr.write(e.message + '\n'); process.exitCode = 1;
  }
}
module.exports = { analyzeTechnicalV2, evaluateV2 };

};
modules["/dpv2-work/structure/structure.cjs"]=(require,module,exports,__dirname)=>{
'use strict';
const keys=['support','resistance'], versions='dp-tai-structural-auction-v2';
const calendar=require('../../dpv52-tai/comparator/prior/frozen/assets/js/exchange-calendar.js');
const previous=new Map();
function priorDate(d){
 if(previous.has(d))return previous.get(d);
 if(calendar.session(d)!==true){previous.set(d,null);return null;}
 const t=Date.parse(d+'T00:00:00Z');let p=null;
 for(let k=1;k<=12;k++){const x=new Date(t-k*864e5).toISOString().slice(0,10);if(calendar.session(x)===true){p=x;break;}}
 previous.set(d,p);return p;
}
const obj=f=>Object.fromEntries(keys.map(x=>[x,f(x)]));
const iso=d=>typeof d==='string'&&/^20\d\d-\d\d-\d\d$/.test(d)&&d>='2023-01-01';
const zones=(a)=>Array.isArray(a)&&a.every(z=>Number.isFinite(z?.low)&&Number.isFinite(z?.high)&&z.low>0&&z.high>=z.low);
function inspect(b){
 if(!Array.isArray(b)||!b.length||!iso(b.at(-1)?.date))return 'Missing completed calendar-supported prefix';
 if(b.some((x,i)=>!x||!iso(x.date)||i&&b[i-1].date>=x.date||x.complete===false||x.completed===false||x.isComplete===false||
 ![x.low,x.high,x.close,x.open].every(v=>Number.isFinite(v)&&v>0)||x.low>Math.min(x.close,x.open)||x.high<Math.max(x.close,x.open)))return 'Unordered, incomplete or invalid OHLC';
 return null;
}
function born(b,i){
 // All geometrical thresholds below use the 20 sessions strictly before the break.
 if(i<21||!b[i+1])return [];
 const t=b[i],p=b[i-1],confirm=b[i+1];let u=0;
 for(let j=i-20;j<i;j++)u+=Math.max(b[j].high-b[j].low,Math.abs(b[j].high-b[j-1].close),Math.abs(b[j].low-b[j-1].close))/20;
 if(!(u>0))return [];
 const arr=[],add=(s,edge,source,scale,start)=>arr.push({side:s,price:edge,family:source,scale,referenceStart:b[start].date,birth:t.date,confirmation:confirm.date,unit:u});
 for(const [s,d] of [['support',1],['resistance',-1]]){
  const gap=d===1?t.low-p.high:p.low-t.high,edge=d===1?p.high:p.low;
  if(gap>=.25*u&&d*(confirm.close-edge)>0)add(s,edge,'gap',1,i-1);
  for(const n of [5,20]){
   const a=i-n;let v=b[a][d===1?'high':'low'],path=0;
   for(let j=a+1;j<i;j++){v=d===1?Math.max(v,b[j].high):Math.min(v,b[j].low);path+=Math.abs(b[j].close-b[j-1].close);}
   if(d*(t.close-v)<=0||d*(confirm.close-v)<=0||path===0||Math.abs(b[i-1].close-b[a].close)>.5*path)continue;
   let touches=0,near=false;
   for(let j=a;j<i;j++){const t=Math.abs(b[j][d===1?'high':'low']-v)<=.25*u;if(t&&!near)touches++;near=t;}
   if(touches>=2)add(s,v,'balance',n,a);
  }
 }
 return arr;
}
function mature(e,b,start){
 const d=e.side==='support'?1:-1,p=e.price,eps=.1*e.unit;
 let retests=0,latestRetest=null,invalidAt=null,wrong=0,pending=false,armed=true;
 for(let i=start;i<b.length;i++){
  const x=b[i],c=d*(x.close-p);
  wrong=c< -eps?wrong+1:0;
  if(wrong>=2){invalidAt=x.date;break;}
  const intersect=x.high>=p-eps&&x.low<=p+eps;
  if(intersect&&armed){pending=true;armed=false;}
  // A breach interrupts that attempted reaction even if price recovers later.
  if(c< -eps)pending=false;
  if(pending&&c>=.25*e.unit){retests++;latestRetest=x.date;pending=false;}
  if(!intersect&&c>=.25*e.unit)armed=true;
 }
 const pendingBreach=wrong>0,phase=invalidAt?'invalidated':pendingBreach?'adverse-close':pending?'unresolved-visit':retests?'held-retest':'accepted-untested';
 return {...e,retests,latestRetest,invalidAt,pendingBreach,phase};
}
function analyzeStructureV2({bars,marketMap,atr}={}){
 const base=obj(s=>marketMap?.levels?.[s]??[]), empty=obj(()=>[]),bad=inspect(bars), asOf=bars?.at?.(-1)?.date;
 const reject=reason=>({version:versions,status:'unavailable',reason,baseline:base,reviewed:base,alternatives:{balance:base,gap:base},ablation:base,discovered:empty});
 if(bad||!Number.isFinite(atr)||atr<=0||!keys.every(s=>zones(marketMap?.levels?.[s])))return reject(bad??'Missing native level map or issue ATR');
 // Only a contiguous run of verified exchange sessions may create or preserve an auction event.
 // Older histories can legally begin mid-series; no event or 20-session scale crosses a missing date.
 let start=0;
 if(calendar.session(bars[0].date)!==true)return reject('Unverified exchange session');
 for(let i=1;i<bars.length;i++){const prev=priorDate(bars[i].date);if(!prev)return reject('Unverified exchange session');if(prev!==bars[i-1].date)start=i;}
 if(start)bars=bars.slice(start);
 if(bars.length<23)return reject('Insufficient contiguous completed sessions after last gap');
 const spot=bars.at(-1).close,events=[];
 for(let i=Math.max(21,bars.length-127);i<bars.length-1;i++)for(const e of born(bars,i))events.push(mature(e,bars,i+2));
 const ranked=obj(side=>{
  const d=side==='support'?1:-1;const a=events.filter(e=>e.side===side);
  return a.map(e=>{
   // Same event/box at nested scales, or two touches from a single date, are not corroboration.
   const partner=a.find(other=>other.family!==e.family&&other.birth!==e.birth&&other.phase==='held-retest'&&Math.abs(other.price-e.price)<=.15*atr);
   return {...e,eligible:d*(spot-e.price)>0&&['held-retest','accepted-untested'].includes(e.phase),corroborated:!!partner,
    independentSource:partner?{birth:partner.birth,family:partner.family,price:partner.price}:null};
  });
 });
 const selected=(family,relaxed)=>obj(s=>{
  const sign=s==='support'?1:-1, near=z=>sign===1?z.high:z.low,far=z=>sign===1?z.low:z.high;
  const native=base[s],out=[];for(let j=0;j<native.length;j++){
   const z=native[j],center=(z.low+z.high)/2,w=z.high-z.low;
   const cands=ranked[s].filter(e=>e.eligible&&(family==='both'||e.family===family)&&(relaxed||e.phase==='held-retest')).map(e=>({...e,low:e.price-w/2,high:e.price+w/2})).filter(q=>
     Math.abs(q.price-center)<=.75*atr&&q.low>0&&sign*(spot-near(q))>0&&
     (!out.length||sign*(far(out.at(-1))-near(q))>0)&&(!native[j+1]||sign*(far(q)-near(native[j+1]))>0));
   cands.sort((a,b)=>(family==='both'&& !relaxed?+b.corroborated-+a.corroborated:0)||+(b.phase==='held-retest')-+(a.phase==='held-retest')||Math.abs(a.price-center)-Math.abs(b.price-center)||b.confirmation.localeCompare(a.confirmation)||a.family.localeCompare(b.family)||b.scale-a.scale);
   const q=cands[0];out.push(q?{low:q.low,high:q.high,value:q.price,price:q.price,tier:z.tier,kind:z.kind,side:s,asOf,
    source:q.family==='gap'?'prior-gap-inventory':'accepted-balance-boundary',birth:q.birth,confirmation:q.confirmation,latestRetest:q.latestRetest,phase:q.phase,corroborated:q.corroborated,referenceStart:q.referenceStart,scale:q.scale,independentSource:q.independentSource,reason:q.phase==='held-retest'?'Price revisited the confirmed boundary and closed back on its accepted side.':'Accepted boundary with no resolved retest; comparison only.'}:z);
  }return out;
 });
 return {version:versions,status:'available',asOf,reason:'Research-only alternatives; original slots remain authoritative.',baseline:base,reviewed:selected('both',false),alternatives:{balance:selected('balance',false),gap:selected('gap',false)},ablation:selected('both',true),discovered:ranked,uncertainty:'Daily bars cannot reconstruct intraday sequence or orders; no score is an OTM probability.'};
}
module.exports={analyzeStructureV2};

};
modules["/dpv2-work/volume/events.cjs"]=(require,module,exports,__dirname)=>{
'use strict';
// Offline TAI V2 event observation, independent of model prices/probabilities.
// Call at a completed market close only. Volume is observed not interpreted as order flow.
const DAY=864e5;
const RULES=Object.freeze({priorSessions:20,breakRangeFraction:.10,probeRangeFraction:0,maxConfirmationSessions:3,maxFollowSessions:10,expandedVolume:1.5,contractedVolume:.75,wideRange:1.5,narrowRange:.75,shortWindow:5,compactRatio:.60,lowPathEfficiency:.50});
const limitation='Completed daily OHLCV cannot order intraday touches or identify investor accumulation. No return, strike or probability is inferred.';
const finite=Number.isFinite;
function validDay(d){if(typeof d!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(d)||d<'2023-01-01')return false;const t=Date.parse(d+'T00:00:00Z');return finite(t)&&new Date(t).toISOString().slice(0,10)===d}
function validate(s){
 if(!s||!validDay(s.issue)||!Array.isArray(s.bars)||!s.bars.length||s.bars.at(-1).date!==s.issue)throw Error('Only a completed pre-cutoff bar prefix ending on the issue date is supported');
 if(s.atCompletedClose===false||s.adjustment!=null&&s.adjustment!=='split'||s.feed!=null&&!['sip','iex'].includes(s.feed))throw Error('Expected compatible completed session and split price basis');
 const C=s.calendar;if(!C||typeof C.session!=='function'||typeof C.hours!=='function')throw Error('Authoritative frozen session calendar is required');
 let last=null;
 for(const b of s.bars){if(!b||!validDay(b.date)||b.date>s.issue||last!==null&&b.date<=last||C.session(b.date)!==true||b.complete===false||b.completed===false||b.isComplete===false)throw Error('Invalid, incomplete, future or unordered session');
 if(['ticker','feed','adjustment'].some(k=>b[k]!=null&&b[k]!==s[k]))throw Error('Mixed row provenance');
 if(![b.open,b.high,b.low,b.close].every(x=>finite(x)&&x>0)||b.high<Math.max(b.open,b.close)||b.low>Math.min(b.open,b.close)||b.volume!=null&&(!finite(b.volume)||b.volume<0))throw Error('Invalid OHLCV');last=b.date;}
}
const cache=new WeakMap();
function sessionMeta(c,d){let m=cache.get(c);if(!m)cache.set(c,m=new Map());if(m.has(d))return m.get(d);
 let prev=null;for(let i=1;i<=10;i++){const k=new Date(Date.parse(d)-i*DAY).toISOString().slice(0,10);if(!validDay(k))break;const q=c.session(k);if(q==null)break;if(q){prev=k;break;}}
 const h=c.hours(d),t=h&&(h.close-h.open)/60000;const a={prev,duration:t===390||t===210?t:null};m.set(d,a);return a;}
const median=a=>{const z=a.slice().sort((x,y)=>x-y),n=z.length;return n%2?z[n>>1]:(z[n/2-1]+z[n/2])/2;};
function assessVolume(b,previous,pool,hours){const priorMean=pool.length===20&&pool.every(x=>x>0)?pool.reduce((a,x)=>a+x,0)/20:null;
 const ratio=priorMean>0&&b.volume>0?b.volume/priorMean:null,loc=b.high>b.low?(b.close-b.low)/(b.high-b.low):null;
 const state=ratio==null?'unavailable':ratio>=1.5?'expanded':ratio<=.75?'contracted':'ordinary';
 const direction=previous&&loc!=null?(b.close>previous.close&&loc>=.7?'up':b.close<previous.close&&loc<=.3?'down':'mixed'):'unknown';
 const evidence=state==='unavailable'?'unavailable':state!=='expanded'?'ordinary':direction==='up'||direction==='down'?'directional':'mixed';
 return {state,ratio,priorMean,matchedPrior:pool.length,sessionMinutes:hours,direction,evidence,
  source:'completed-volume / prior 20 same-duration positive session volumes; directional close location',reason:!hours?'unknown-session-duration':!(b.volume>0)?'missing-or-zero-volume':priorMean==null?'insufficient-positive-same-duration-history':null};}
function participationSeries(s){
 validate(s);const bars=s.bars;let seg=0,ranges=[],pools=new Map(),ep=null;
 const out=[];
 for(let i=0;i<bars.length;i++){
 const b=bars[i],originalPrev=bars[i-1],meta=sessionMeta(s.calendar,b.date),reset=!!originalPrev&&(meta.prev!==originalPrev.date?'calendar-gap':Math.abs(Math.log(b.open/originalPrev.close))>Math.log(2)?'large-price-discontinuity':false);
 if(reset){seg=i;ranges=[];pools=new Map();ep=null;}
 const p=i>seg?originalPrev:null,tr=p?Math.max(b.high-b.low,Math.abs(b.high-p.close),Math.abs(b.low-p.close)):b.high-b.low;
 const vp=meta.duration?(pools.get(meta.duration)||[]):[],pvol=assessVolume(b,p,vp,meta.duration);
 if(meta.duration){vp.push(b.volume>0?b.volume:null);if(vp.length>20)vp.shift();pools.set(meta.duration,vp);}
 const priorR=ranges.length===20?median(ranges):null,ratio=priorR>0?tr/priorR:null;
 const volatility={state:ratio==null?'unavailable':ratio>=1.5?'expanded':ratio<=.75?'contracted':'ordinary',ratio,priorMedianRange:priorR,source:'today true range / prior 20-session median true range'};
 const enough=i-seg>=20,after5=bars.slice(Math.max(seg,i-4),i+1),prior20=enough?bars.slice(i-20,i):[];
 let range=null;let consolidation={state:'unavailable',widthRatio:null,pathEfficiency:null};
 if(enough){
 const high=Math.max(...prior20.map(x=>x.high)),low=Math.min(...prior20.map(x=>x.low));range={low,high,from:prior20[0].date,to:prior20[19].date};
 const last20=prior20.slice(1).concat(b),w20=Math.max(...last20.map(x=>x.high))-Math.min(...last20.map(x=>x.low)),w5=Math.max(...after5.map(x=>x.high))-Math.min(...after5.map(x=>x.low));
 const path=after5.slice(1).reduce((acc,x,j)=>acc+Math.abs(x.close-after5[j].close),0);
 const eff=path>0?Math.abs(b.close-after5[0].close)/path:null,wr=w20>0?w5/w20:null;
 consolidation={state:eff==null||wr==null?'indeterminate':wr<=.6&&eff<=.5?'consolidating':wr<=.6?'narrow-directional':'not-consolidating',widthRatio:wr,pathEfficiency:eff};
 }
 let event={state:'none',direction:null,boundary:null,originDate:null,confirmedAt:null,participationAtBreak:null,reason:reset||(!enough?'insufficient-contiguous-prior-range':'no-active-break')};
 if(ep&&i-ep.i>RULES.maxFollowSessions)ep=null;
 function report(state,reason){return {state,direction:ep.dir,boundary:ep.k,originDate:ep.day,confirmedAt:ep.confirmedAt,participationAtBreak:ep.participation,ageSessions:i-ep.i,reference:ep.range,originTolerance:ep.eps,originRange:ep.scale,lastRetest:ep.retest?.date??null,reason};}
 if(ep){
 const sign=ep.dir==='up'?1:-1,dist=sign*(b.close-ep.k),near=ep.dir==='up'?b.low<=ep.k+ep.eps:b.high>=ep.k-ep.eps;
 if(b.high>ep.range.high&&b.low<ep.range.low){event=report('ambiguous','both-original-edges-crossed-intraday-sequence-unknown');ep=null;}
 else if(dist < -ep.eps){event=report('failed-break','material-close-through-frozen-boundary');ep=null;}
 else if(!ep.confirmedAt){
 if(dist>ep.eps){ep.streak++;}else ep.streak=0;
 if(ep.streak>=2){ep.confirmedAt=b.date;event=report('accepted','second-consecutive-material-close-beyond-frozen-boundary');}
 else if(i-ep.i>=RULES.maxConfirmationSessions){event=report('inconclusive','no-confirmation-within-three-subsequent-sessions');ep=null;}
 else event=report('break-attempt','awaiting-consecutive-material-close');
 }else if(ep.retest&&dist>ep.eps&&sign*(b.close-ep.retest.close)>ep.eps){event=report('role-reversal','later-close-extended-away-after-observed-retest');ep=null;}
 else if(near&&dist>=0){ep.retest={date:b.date,close:b.close};event=report('retest','later-range-revisited-boundary-and-close-held-new-side');}
 else event=report('accepted','accepted-break-no-new-role-reversal-evidence');
 }else if(enough&&priorR>0&&range.high>range.low){
 const eps=.1*priorR,both=b.high>range.high&&b.low<range.low;
 if(both){event={...event,state:'ambiguous',reference:range,reason:'both-prior-edges-crossed-intraday-sequence-unknown'};}
 else{
 const u=b.close>range.high+eps,d=b.close<range.low-eps,upProbe=b.high>range.high,loProbe=b.low<range.low;
 if(u||d){
 const dir=u?'up':'down',part=pvol.evidence==='unavailable'?'unavailable':pvol.evidence==='directional'?(pvol.direction===dir?'confirmed':'mixed'):pvol.evidence;
 ep={dir,k:u?range.high:range.low,eps,i,day:b.date,confirmedAt:null,range,scale:priorR,participation:part,streak:1,retest:null};event=report('break-attempt','first-material-close-beyond-prior-range');
 }else if(upProbe||loProbe){event={...event,state:'probe',direction:upProbe?'up':'down',boundary:upProbe?range.high:range.low,originDate:b.date,reference:range,reason:'edge-exceeded-without-material-close-beyond'};}
 }
 }
 // Open and close are ordered daily observations. High/low traversal order is not.
 let sessionPath={kind:'unresolved',overnightLogReturn:null,openToCloseLogReturn:null,referenceAsOf:null};
 if(p){sessionPath.overnightLogReturn=Math.log(b.open/p.close);sessionPath.openToCloseLogReturn=Math.log(b.close/b.open);}
 if(range&&priorR>0&&p){
   const pad=.1*priorR,upper=range.high+pad,lower=range.low-pad;
   const outsideOpen=b.open>upper?'up':b.open<lower?'down':null;
   const outsideClose=b.close>upper?'up':b.close<lower?'down':null;
   const kind=outsideOpen&&outsideClose&&outsideOpen!==outsideClose?'crossed-opposite-edges-open-to-close'
     :outsideOpen&&outsideClose?'opened-and-closed-beyond'
     :outsideOpen?'opened-beyond-not-held-at-close'
     :outsideClose?'finished-beyond-after-open-inside-material-band'
     :(b.high>range.high||b.low<range.low)?'edge-excursion-no-material-close':'inside-range';
   sessionPath={...sessionPath,kind,openSide:outsideOpen,closeSide:outsideClose,referenceAsOf:range.to,reference:'rolling prior 20-session range, not necessarily the active frozen episode',rangeIntradayOrderKnown:false};
 }
 out.push({schema:'tai-v2-range-event/1',status:enough&&priorR>0?'ok':'insufficient',asOf:b.date,reset:reset||null,participation:pvol,volatility,consolidation,event,sessionPath,limitations:limitation});
 ranges.push(tr);if(ranges.length>20)ranges.shift();
 }
 return out;
}
function analyzeParticipation(s){return participationSeries(s).at(-1);}
module.exports={RULES,analyzeParticipation,participationSeries};

};
modules["/dpv2-work/strike/index.cjs"]=(require,module,exports,__dirname)=>{
'use strict';
// No brokerage, options chain, external service or inference on the runtime path.
const TARGETS=Object.freeze([.65,.70,.75,.80]);
function validDay(x){return typeof x==='string'&&/^20\d\d-\d\d-\d\d$/.test(x)&&x<'2027-01-01'&&Number.isFinite(Date.parse(x+'T00:00:00Z'))&&new Date(x+'T00:00:00Z').toISOString().slice(0,10)===x;}
function decompose(p,t){
 if(![p,t].every(Number.isFinite)||p<0||p>1||t<0||t>1||p+t<1-1e-10)throw Error('Incoherent terminal/touch reference');
 const neverTouched=1-t,touchedNonOtm=Math.min(t,1-p),touchedRecovered=t-touchedNonOtm;
 return Object.freeze({neverTouched,touchedRecovered,touchedNonOtm,recoveryGivenTouch:t===0?null:touchedRecovered/t,source:'algebraic-partition-of-unmodified-model-estimates',notAdditionalCalibration:true});
}
function explainReference({side,dte,target,spot,issueDate,observation,analyst=null,structuralContext=null}={}){
 if(!['call','put'].includes(side)||![4,7].includes(dte)||!TARGETS.includes(target)||!Number.isFinite(spot)||spot<=0||!validDay(issueDate))throw Error('Invalid dated strike request');
 const ref=observation?.quantitativeReference??null;
 if(ref==null)return {status:'withheld-no-quantitative-reference',reference:null,suggestion:null,technicalNotes:[],scenario:null,riskDecomposition:null,quantitativeMutation:false,contractVerified:false};
 const dir=side==='call'?1:-1;
 if(ref.asOf!==issueDate||!Number.isFinite(ref.strike)||ref.strike<=0||dir*(ref.strike-spot)<=0||ref.p_terminal_otm+1e-12<target)throw Error('Invalid quantitative reference provenance, target or geometry');
 const riskDecomposition=decompose(ref.p_terminal_otm,ref.p_touch);
 const evidenceDate=analyst?.asOf??analyst?.issue??analyst?.date??analyst?.asOfDate;
 const sc=analyst?.scenario??analyst?.primaryState??analyst?.primary;
 const scenario=evidenceDate===issueDate&&typeof sc==='string'?sc:evidenceDate===issueDate&&typeof sc?.label==='string'?sc.label:null;
 const sign=evidenceDate===issueDate&&analyst?.status==='available'&&[-1,0,1].includes(analyst.diagnosticSign)?analyst.diagnosticSign:null;
 const alignment=sign==null?'unavailable':sign===0?'unresolved':sign===dir?'toward-strike':'away-from-strike';
 const sideNote=alignment==='toward-strike'?(side==='call'?'The confirmed upward scenario points toward this covered-call strike.':'The confirmed downward scenario points toward this cash-secured-put strike.'):alignment==='away-from-strike'?(side==='call'?'The confirmed downward scenario points away from this covered-call strike. It does not rule out an upside rebound.':'The confirmed upward scenario points away from this cash-secured-put strike. It does not rule out a downside reversal.'):'The analyst does not assert a confirmed direction for this side.';
 const lane=side==='call'?'resistance':'support';
 // Integration/context is the single authority for zone lifecycle, separation/ATR buffer and provenance.
 // Here only consume its per-strike receipt; never infer eligibility from a bare geometry.
 const cert=structuralContext?.asOf===issueDate&&structuralContext.role===lane&&['experimental-context-only','historical-and-experimental-context'].includes(structuralContext.finding)?structuralContext.alternative:null;
 const barrier=cert&&validDay(cert.latestRetest)&&cert.latestRetest<=issueDate&&Number.isFinite(cert.low)&&Number.isFinite(cert.high)&&cert.low>0&&cert.high>=cert.low&&(dir===1?spot<cert.low&&cert.high<ref.strike:ref.strike<cert.low&&cert.high<spot)&&['prior-gap-inventory','accepted-balance-boundary'].includes(cert.source)?{side:lane,low:cert.low,high:cert.high,source:cert.source,latestRetest:cert.latestRetest}:null;
 const barNote=barrier?'A previously retested experimental '+lane+' zone lies strictly between the stock and strike. It can fail; this does not change either forecast.':null;
 const note=observation.technicalDecision==='deferred'?'V1 warned about this side but its veto was not supported. This unchanged reference remains available.':observation.technicalDecision==='protected-at-unchanged-distance'?'The older analyst found an intervening zone; it does not alter the numerical forecast.':'No technical judgement changes or guarantees this dated quantitative reference.';
 return {status:'reference-preserved',reference:ref,suggestion:ref,directionalContext:alignment,interveningExperimentalZone:barrier,technicalNotes:[note,sideNote,...(barNote?[barNote]:[]),'Touching a strike and finishing at or beyond it are different outcomes.'],scenario,riskDecomposition,quantitativeMutation:false,contractVerified:false};
}
module.exports={explainReference,decompose,TARGETS};

};
modules["/dpv52-tai/comparator/prior/candidates/technical-v2.cjs"]=(require,module,exports,__dirname)=>{
'use strict';
/**
 * Research-only: one forward pass over completed, chronologically ordered daily OHLC,
 * consistent split basis. No provider, live feed, production registration or dependency.
 * Pass asOfDate (YYYY-MM-DD) for point-in-time slices; the caller is responsible for
 * asserting the origin is after that exchange session's close. A date alone is not a close.
 */
const finite=Number.isFinite;
const sum=a=>a.reduce((s,x)=>s+x,0),mean=a=>sum(a)/a.length;
const sd=(a,ddof=0)=>{const m=mean(a);return Math.sqrt(a.reduce((s,x)=>s+(x-m)**2,0)/(a.length-ddof))};
function smoother(n,ema=false){let count=0,s=0,v=null;return x=>{if(++count<=n){s+=x;if(count===n)v=s/n;}else v=ema?v+(x-v)*2/(n+1):(v*(n-1)+x)/n;return v;};}
function validDay(d){if(typeof d!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(d))return false;const m=Date.parse(d+'T00:00:00Z');return finite(m)&&new Date(m).toISOString().slice(0,10)===d;}
function week(d){const t=Date.parse(d+'T00:00:00Z'),wd=new Date(t).getUTCDay();return t-((wd+6)%7)*864e5;}
const sign=x=>Math.sign(x)||0;
function agree(...xs){return xs.every(x=>x===1)?1:xs.every(x=>x===-1)?-1:0;}
function computeTechnicalSeries(bars,opts={}){
 if(!Array.isArray(bars))throw TypeError('expected completed daily OHLC bars');
 if(opts.asOfDate!==undefined&&!validDay(opts.asOfDate))throw Error('invalid asOfDate');
 if(bars.length===0)return [];
 let result=[],close=[],returns=[],prior=null,priorDate=null,weekId=null,weekly=[],weekLast=null;
 let e12,e20,e26,s9,atr,wup,wdn,pdm,mdm,adx,xpv,xv,bad,prevHigh,prevLow,swingWin=[],volWin=[];
 const reset=()=>{e12=smoother(12,true);e20=smoother(20,true);e26=smoother(26,true);s9=smoother(9,true);
 atr=smoother(14);wup=smoother(14);wdn=smoother(14);pdm=smoother(14);mdm=smoother(14);adx=smoother(14);
 xpv=0;xv=0;bad=0;prevHigh=prevLow=null;swingWin=[];volWin=[];close=[];returns=[];weekly=[];weekId=null;weekLast=null;prior=null;};
 reset();
 for(let i=0;i<bars.length;i++){
  const b=bars[i];if(!b||!validDay(b.date)||b.date<=priorDate||opts.asOfDate&&b.date>opts.asOfDate||b.complete===false||b.completed===false||b.isComplete===false)throw Error('invalid, unordered, incomplete or post-origin daily bar at '+i);
  const {date,open,high,low,close:c,volume:v}=b;
  if(![open,high,low,c].every(x=>finite(x)&&x>0)||low>Math.min(open,c)||high<Math.max(open,c)||v!=null&&(!finite(v)||v<0))throw Error('invalid OHLC/volume at '+date);
  const gapReset=priorDate!==null&&Date.parse(date)-Date.parse(priorDate)>7*864e5;if(gapReset)reset();
  const volOK=finite(v)&&v>0, currHigh={i,date,high,low,xpv,xv,bad};
  // Unknown or zero volume makes anchored VWAP ineligible, not a zero-weight price observation.
  if(volOK){xpv+=(high+low+c)/3*v;xv+=v;}else bad++;
  const rel=volOK&&volWin.length===20&&volWin.every(x=>finite(x)&&x>0)?v/mean(volWin):null;
  volWin.push(volOK?v:null);if(volWin.length>20)volWin.shift();
  const wk=week(date);if(wk!==weekId){if(weekId!==null){weekly.push(weekLast);if(weekly.length>20)weekly.shift();}weekId=wk;}
  weekLast=c;
  const weekTrend=weekly.length===20?sign(mean(weekly.slice(-10))-mean(weekly)):0;
  let atr14=null,rsi14=null,adx14=null,plusDI=null,minusDI=null;
  if(prior){const tr=Math.max(high-low,Math.abs(high-prior.close),Math.abs(low-prior.close)),du=high-prior.high,dd=prior.low-low,chg=c-prior.close;
   atr14=atr(tr);const u=wup(Math.max(0,chg)),d=wdn(Math.max(0,-chg));
   if(u!==null)rsi14=d===0?(u===0?50:100):100-100/(1+u/d);
   const plus=pdm(du>dd&&du>0?du:0),minus=mdm(dd>du&&dd>0?dd:0);
   if(plus!==null){plusDI=atr14>0?100*plus/atr14:0;minusDI=atr14>0?100*minus/atr14:0;adx14=adx(plus+minus>0?100*Math.abs(plus-minus)/(plus+minus):0);}
   returns.push(Math.log(c/prior.close));if(returns.length>60)returns.shift();
  }
  const rv10=returns.length>=10?sd(returns.slice(-10),1):null,rv60=returns.length===60?sd(returns,1):null;
  const ratio=rv60!==null&&rv60>0?rv10/rv60:null;
  close.push(c);if(close.length>200)close.shift();
  const sma200=close.length===200?mean(close):null,e=e20(c),a=e12(c),z=e26(c),macd=z===null?null:a-z,signal=macd===null?null:s9(macd),hist=signal===null?null:macd-signal;
  const last20=close.slice(-20),bbMid=close.length>=20?mean(last20):null,bbSd=bbMid===null?null:sd(last20),bbLower=bbMid===null?null:bbMid-2*bbSd,bbUpper=bbMid===null?null:bbMid+2*bbSd;
  // Five bars on EACH side confirm pivots. Strict inequalities remove plateau ambiguity.
  swingWin.push(currHigh);if(swingWin.length>11)swingWin.shift();
  if(swingWin.length===11){const p=swingWin[5],rest=swingWin.filter(x=>x.i!==p.i);if(rest.every(y=>p.high>y.high))prevHigh={...p,confirm:date};if(rest.every(y=>p.low<y.low))prevLow={...p,confirm:date};}
  if(prevHigh&&i-prevHigh.i>126)prevHigh=null;if(prevLow&&i-prevLow.i>126)prevLow=null;
  const levels=[];
  function add(source,price,family,confirmationDate=date,anchorDate=null){if(finite(price)&&price>0)levels.push({source,price,family,confirmationDate,anchorDate});}
  add('ema20',e,'trend');add('sma200',sma200,'trend');add('bbLower',bbLower,'band');add('bbUpper',bbUpper,'band');
  if(prevHigh&&prevLow&&prevHigh.i!==prevLow.i&&prevHigh.high>prevLow.low){
   const hi=prevHigh.high,lo=prevLow.low,isUp=prevHigh.i>prevLow.i,first=isUp?prevLow:prevHigh,last=isUp?prevHigh:prevLow;
   for(const [k,p] of [['fib382',.382],['fib500',.5],['fib618',.618]])add(k,isUp?hi-(hi-lo)*p:lo+(hi-lo)*p,'fib',last.confirm,first.date);
  }
  function avwap(k,p){if(p&&bad===p.bad&&xv>p.xv)add(k,(xpv-p.xpv)/(xv-p.xv),'vwap',p.confirm,p.date);}
  avwap('avwapHigh',prevHigh);avwap('avwapLow',prevLow);
  const trend=sma200!==null&&e!==null?agree(sign(c-sma200),sign(c-e)):0;
  const momentum=rsi14!==null&&hist!==null?agree(sign(rsi14-50),sign(hist)):0;
  result.push({date,close:c,sma200,ema20:e,rsi14,macd,macdSignal:signal,macdHistogram:hist,bbMid,bbLower,bbUpper,atr14,adx14,plusDI,minusDI,relativeVolume20:rel,
    rv10,rv60,shortLongVolRatio:ratio,dynamicLevels:levels,
    regime:{trend,momentum,weeklyTrend:weekTrend,volatility:ratio===null?0:ratio>1.25?1:ratio<.8?-1:0,trendStrength:adx14===null?null:adx14>=25?'trending':adx14<=20?'ranging':'mixed'},
    quality:{gapReset,volumeAvailable:volOK,weeklyWarmed:weekly.length===20,sma200Warmed:sma200!==null}});
  prior=b;priorDate=date;
 }
 return result;
}
function computeTechnicalSnapshot(bars,opts){return computeTechnicalSeries(bars,opts).at(-1)??null;}
module.exports={computeTechnicalSeries,computeTechnicalSnapshot};

};
modules["/dpv52-tai/comparator/prior/frozen/assets/js/exchange-calendar.js"]=(require,module,exports,__dirname)=>{
(function(root){
'use strict';
// NYSE equity sessions. Includes the January 9, 2025 national day of mourning.
// Session list copied from the reviewed market clock, NYSE 2023–2028.
// Dates outside the published coverage fail closed; do not guess holidays.
const DAY=86400000;
const holidays=new Set([
 '2023-01-02','2023-01-16','2023-02-20','2023-04-07','2023-05-29','2023-06-19','2023-07-04','2023-09-04','2023-11-23','2023-12-25',
 '2024-01-01','2024-01-15','2024-02-19','2024-03-29','2024-05-27','2024-06-19','2024-07-04','2024-09-02','2024-11-28','2024-12-25',
 '2025-01-01','2025-01-09','2025-01-20','2025-02-17','2025-04-18','2025-05-26','2025-06-19','2025-07-04','2025-09-01','2025-11-27','2025-12-25',
 '2026-01-01','2026-01-19','2026-02-16','2026-04-03','2026-05-25','2026-06-19','2026-07-03','2026-09-07','2026-11-26','2026-12-25','2027-01-01','2027-01-18','2027-02-15','2027-03-26','2027-05-31','2027-06-18','2027-07-05','2027-09-06','2027-11-25','2027-12-24','2028-01-17','2028-02-21','2028-04-14','2028-05-29','2028-06-19','2028-07-04','2028-09-04','2028-11-23','2028-12-25']);
const early=new Set(['2023-07-03','2023-11-24','2024-07-03','2024-11-29','2024-12-24','2025-07-03','2025-11-28','2025-12-24','2026-11-27','2026-12-24','2027-11-26','2028-07-03','2028-11-24']);
const fmt=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
function parts(now){return Object.fromEntries(fmt.formatToParts(now).map(x=>[x.type,x.value]));}
function key(t){return new Date(t).toISOString().slice(0,10);}
function dateMs(s){
 if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s))return NaN;
 const t=Date.parse(s+'T00:00:00Z');return Number.isFinite(t)&&key(t)===s?t:NaN;
}
function session(day){
 const t=dateMs(day);if(!Number.isFinite(t)||day<'2023-01-01'||day>'2028-12-31')return null;
 const weekday=new Date(t).getUTCDay();
 return weekday!==0&&weekday!==6&&!holidays.has(day);
}
function easternInstant(day,minutes){
 const t=dateMs(day);if(!Number.isFinite(t))return NaN;
 const wall=t+minutes*60000;let guess=wall;
 for(let i=0;i<4;i++){const p=parts(guess),observed=Date.UTC(+p.year,+p.month-1,+p.day,+p.hour,+p.minute,+p.second),delta=wall-observed;if(!delta)return guess;guess+=delta;}
 return NaN;
}
// Cache only dates inside this schedule revision.
const schedule=new Map();
function hours(day){
 if(session(day)!==true)return null;
 if(!schedule.has(day))schedule.set(day,Object.freeze({open:easternInstant(day,570),close:easternInstant(day,early.has(day)?780:960)}));
 return schedule.get(day);
}
function closeTime(day){return hours(day)?.close??null;}
function state(now){
 if(!Number.isSafeInteger(now)||Math.abs(now)>8640000000000000)return {market:'unknown'};
 const p=parts(now),day=p.year+'-'+p.month+'-'+p.day,h=hours(day);
 return {day,market:!h?(session(day)===null?'unknown':'closed'):now<h.open?'premarket':now<h.close?'regular':'afterhours'};
}
function horizon(issueTimestamp,dte){
 const {day,market}=state(issueTimestamp);
 if(market!=='regular'||!Number.isInteger(dte)||dte<1||dte>90)return null;
 const expectedSessions=[];
 // Only full daily candles strictly after issue. Never silently substitute a different expiration.
 for(let i=1;i<=dte;i++){
  const date=key(dateMs(day)+DAY*i);
  if(session(date)===null)return null;
  if(session(date))expectedSessions.push(date);
 }
 if(!expectedSessions.length||expectedSessions.at(-1)!==key(dateMs(day)+DAY*dte))return null;
 return {issueSession:day,expirationDate:key(dateMs(day)+DAY*dte),expectedSessions};
}
function expectedCompleted(now,count=61){
 if(!Number.isFinite(now)||!Number.isSafeInteger(count)||count<1||count>750)return null;
 const p=parts(now),today=p.year+'-'+p.month+'-'+p.day,days=[];
 for(let t=dateMs(today);days.length<count;t-=DAY){
  const day=key(t),isSession=session(day);
  if(isSession===null)return null;
  if(isSession&&closeTime(day)<=now)days.push(day);
 }
 return days.reverse();
}
function inspectRecent(bars,now,count=61){
 const expected=expectedCompleted(now,count);
 if(!expected)return {ok:false,reason:'Session calendar coverage unavailable',expectedLast:null,missing:[]};
 const expectedLast=expected.at(-1);
 const no=(reason,missing=[])=>({ok:false,reason,expectedLast,missing});
 if(!Array.isArray(bars)||!bars.length)return no('No completed daily bars',expected);
 // Generic full-history OHLC and adjustment integrity checks still apply upstream.
 let previous='';
 for(const b of bars){
  if(!b||!Number.isFinite(dateMs(b.date))||b.date<=previous)return no('Invalid, duplicate or unordered history');
  previous=b.date;
 }
 if(bars.at(-1).date>expectedLast)return no('History contains a not-yet-completed or future session');
 const seen=new Set(bars.map(b=>b.date)),missing=expected.filter(day=>!seen.has(day));
 if(bars.at(-1).date!==expectedLast)return no('Latest completed session missing',missing);
 const recent=bars.filter(b=>b.date>=expected[0]).map(b=>b.date);
 if(missing.length)return no('Recent exchange sessions missing',missing);
 if(recent.length!==expected.length||recent.some((day,i)=>day!==expected[i]))return no('Unexpected non-session date in recent history');
 return {ok:true,reason:'Exact completed-session coverage verified',expectedLast,missing:[]};
}
const api={state,hours,horizon,session,closeTime,expectedCompleted,inspectRecent};
if(typeof module==='object'&&module.exports)module.exports=api;
else root.dpExchange=Object.freeze(api);
})(globalThis);

};
modules["/dpv52-tai/comparator/prior/frozen/v9-engine-refactor.js"]=(require,module,exports,__dirname)=>{
/* DP Capital V9 deterministic analytics. Browser services live in client-services.js. */
(function(root){'use strict';
const mean=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:NaN;
const sma=(a,n)=>a.length>=n?mean(a.slice(-n)):NaN;
const emaSeries=(a,n)=>{if(a.length<n)return[];let v=mean(a.slice(0,n)),out=[v];for(const x of a.slice(n)){v+=(x-v)*2/(n+1);out.push(v)}return out};
const wilder=(a,n)=>{if(a.length<n)return NaN;let v=mean(a.slice(0,n));for(const x of a.slice(n))v=(v*(n-1)+x)/n;return v};
const sd=a=>{const m=mean(a);return Math.sqrt(mean(a.map(x=>(x-m)**2)));};
function quality(a,now=Date.now()){
 if(!Array.isArray(a)||!a.length)return {ok:false,reason:'No completed bars'};
 let prior=0,maxGap=0;
 for(const b of a){const t=Date.parse(b.date);if(!/^\d{4}-\d{2}-\d{2}$/.test(b.date)||!Number.isFinite(t)||new Date(t).toISOString().slice(0,10)!==b.date||t<=prior||t>=now||![b.open,b.high,b.low,b.close,b.volume].every(Number.isFinite)||Math.min(b.open,b.high,b.low,b.close)<=0||b.high<Math.max(b.open,b.close,b.low)||b.low>Math.min(b.open,b.close,b.high)||b.volume<0)return{ok:false,reason:'Invalid, duplicate, unordered or future bar'};if(prior)maxGap=Math.max(maxGap,(t-prior)/864e5);prior=t;}
 const age=(now-prior)/864e5;
 return{ok:a.length>=60&&age<=7&&maxGap<=7,reason:a.length<60?'Fewer than 60 completed bars':age>7?'History stale (over 7 calendar days)':maxGap>7?'History gap exceeds 7 calendar days':'Basic history checks passed',ageDays:age,maxGapDays:maxGap};
}
// Bounded calendar-only memo shared by daily and weekly structural calculations.
const weekCache=new Map();
function weekKey(date){let key=weekCache.get(date);if(key!==undefined)return key;const d=new Date(date+'T00:00:00Z');d.setUTCDate(d.getUTCDate()-((d.getUTCDay()+6)%7));key=d.toISOString().slice(0,10);if(weekCache.size>=2048)weekCache.delete(weekCache.keys().next().value);weekCache.set(date,key);return key;}
function indicators(a,now=Date.now()){
 const q=quality(a,now),empty={quality:q,price:NaN,atr:NaN,rsi:NaN,vol:NaN,sma20:NaN,sma50:NaN,ema20:NaN,macd:NaN,support:[],resistance:[]};
 if(!a.length||q.ageDays==null)return empty;
 const c=a.map(b=>b.close),price=c.at(-1),tr=a.slice(1).map((b,i)=>Math.max(b.high-b.low,Math.abs(b.high-a[i].close),Math.abs(b.low-a[i].close))),atr=wilder(tr,14),changes=c.slice(1).map((v,i)=>v-c[i]),up=wilder(changes.map(x=>Math.max(0,x)),14),dn=wilder(changes.map(x=>Math.max(0,-x)),14),rsi=changes.length<14?NaN:dn===0?(up===0?50:100):100-100/(1+up/dn),ret=changes.map((_,i)=>Math.log(c[i+1]/c[i])).slice(-30),m=mean(ret),vol=ret.length===30?Math.sqrt(ret.reduce((s,r)=>s+(r-m)**2,0)/29)*Math.sqrt(252):NaN;
 const e12=emaSeries(c,12),e26=emaSeries(c,26),ml=e26.map((x,i)=>e12[i+14]-x),macd=ml.at(-1)??NaN,signal=emaSeries(ml,9).at(-1)??NaN,mid=sma(c,20),dev=c.length>=20?sd(c.slice(-20)):NaN;
 const levels=[];if(q.ok&&Number.isFinite(atr)&&atr>0){const pivots=[];for(let i=2;i<a.length-2;i++){const b=a[i],near=a.slice(i-2,i+3);if(near.every(x=>b.high>=x.high)&&near.some(x=>b.high>x.high))pivots.push({p:b.high,i});if(near.every(x=>b.low<=x.low)&&near.some(x=>b.low<x.low))pivots.push({p:b.low,i});}const tol=Math.max(atr*.5,price*.002),groups=[];for(const p of pivots.sort((a,b)=>a.p-b.p)){let g=groups.at(-1);if(g&&p.p-g[0].p<=tol)g.push(p);else groups.push([p]);}for(const g of groups){const distinct=new Set(g.map(x=>x.i));if(distinct.size<2)continue;const ps=g.map(x=>x.p),value=mean(ps);levels.push({value,count:distinct.size,low:Math.min(...ps),high:Math.max(...ps),score:Math.min(100,distinct.size*12+30*Math.max(...g.map(x=>x.i))/(a.length-1))});}}
 const support=levels.filter(g=>g.high<price).sort((a,b)=>b.value-a.value).slice(0,3),resistance=levels.filter(g=>g.low>price).sort((a,b)=>a.value-b.value).slice(0,3);
 const weekly=new Map(),currentWeek=weekKey(new Date(now).toISOString().slice(0,10));for(const b of a){const wk=weekKey(b.date);if(wk<currentWeek)weekly.set(wk,b.close);}const wc=[...weekly.values()],weeklyTrend=q.ok&&wc.length>=20?(sma(wc,10)>sma(wc,20)?'up':sma(wc,10)<sma(wc,20)?'down':'flat'):'unknown';
 const recent=a.slice(-60),lo=Math.min(...recent.map(x=>x.low)),hi=Math.max(...recent.map(x=>x.high));
 return{price,atr,rsi,vol,sma20:mid,sma50:sma(c,50),sma200:sma(c,200),ema20:emaSeries(c,20).at(-1)??NaN,macd,signal,macdHist:macd-signal,bbLower:mid-2*dev,bbUpper:mid+2*dev,fib:q.ok?[.236,.382,.5,.618,.786].map(r=>hi-(hi-lo)*r):[],support,resistance,levels,quality:q,weeklyTrend,weeklyBars:wc.length,trend:q.ok&&Number.isFinite(sma(c,50))?(mid>sma(c,50)?'up':mid<sma(c,50)?'down':'flat'):'unknown'};
}
root.DPV9={quality,indicators,weekKey};if(typeof module!=='undefined')module.exports=root.DPV9;
})(globalThis);

/* V9.0.3: conservative, per-analysis data quality. A rating is not a trade signal.
   Session boundaries use the versioned exchange calendar. */
(function(E){
 const rank={Good:0,Limited:1,Poor:2,Unavailable:3};
 const group=()=>({status:'Good',reasons:[]});
 function note(g,status,reason){if(rank[status]>rank[g.status])g.status=status;g.reasons.push(reason)}
 function stampAge(stamp,now){const t=Date.parse(stamp);return Number.isFinite(t)?(now-t)/60000:NaN}
 const cal=globalThis.dpExchange||(typeof require==='function'&&require('./assets/js/exchange-calendar.js'));
 const session=now=>cal?.state(now)?.market==='regular';
 E.assessQuality=function({ticker='',bars=[],ind,quote,chain,historySource='',warnings=[],optionError=''}={},now=Date.now()){
  const technical=group(),options=group();
  if(!ticker){note(technical,'Unavailable','Select a stock.');note(options,'Unavailable','Select a stock.');return{status:'Unavailable',technical,options}}
  const history=E.quality(bars,now);
  if(!bars.length)note(technical,'Unavailable','No matching completed daily history.');
  else if(history.ageDays==null||history.ageDays>7||history.maxGapDays>7)note(technical,'Poor',history.reason);
  else {
   if(!history.ok)note(technical,'Limited',history.reason+'; robust levels withheld.');
   else note(technical,'Good',`${bars.length} completed bars passed basic integrity and coverage checks.`);
   if(cal?.expectedCompleted(now,1)?.[0]!==bars.at(-1).date)note(technical,'Limited','The latest completed session is unverified.');
   if(!ind||['rsi','atr','vol','macd','signal','sma50'].some(k=>!Number.isFinite(ind[k])))note(technical,'Limited','Some technical indicators are not ready.');
   if(ind?.quality?.ok&&(!ind.support?.length||!ind.resistance?.length))note(technical,'Limited','One or both technical zones are not established.');
   if(!/Alpaca/i.test(historySource)||/user CSV|demo|fictional/i.test(historySource))note(technical,'Limited','History source is unverified or imported.');
   else if(/\bIEX\b/i.test(historySource))note(technical,'Limited','IEX is a single-exchange feed, not consolidated market coverage.');
   else if(!/\bSIP\b/i.test(historySource))note(technical,'Limited','History feed coverage is not verified.');
  }
  const age=stampAge(quote?.asOf,now),quoteValid=Number.isFinite(quote?.price)&&quote.price>0&&Number.isFinite(age)&&age>=-1;
  if(!quoteValid)note(technical,quote?'Poor':'Limited',quote?'Invalid or future quote timestamp/price.':'No matching timestamped quote; historical analysis only.');
  else if(age>20){note(technical,age>5760||session(now)?'Poor':'Limited',`Last reported quote is ${Math.floor(age)} minutes old; not a fresh quote.`)}
  else note(technical,'Good','Matching quote timestamp is within 20 minutes.');
  if(quoteValid&&Number.isFinite(ind?.atr)&&ind.atr>0&&Number.isFinite(ind.price)&&Math.abs(quote.price-ind.price)>3*ind.atr)note(technical,'Poor','Quote deviates by more than three ATR from completed history; review adjustment and market moves.');
  for(const w of warnings)if(typeof w==='string'&&w)note(technical,'Limited',w.slice(0,300));
  if(!chain){note(options,'Unavailable',optionError||'No matching option chain loaded.');}
  else if(chain.ticker!==ticker||!chain.complete||!Array.isArray(chain.contracts)){note(options,'Poor','Option chain is mismatched, incomplete or invalid.');}
  else{
   if(!Number.isInteger(chain.sessions)||chain.sessions<0)note(options,'Poor','Exchange calendar session count is unavailable.');
   const cAge=stampAge(chain.fetchedAt,now);if(!Number.isFinite(cAge)||cAge< -1||cAge>20)note(options,'Poor','Option chain retrieval timestamp is invalid or stale.');
   if(!quoteValid||age>20)note(options,'Poor','A fresh matching underlying quote is required for strike ranges.');
   if(!history.ok||technical.status==='Poor'||technical.status==='Unavailable'||/user CSV|demo|fictional/i.test(historySource))note(options,'Poor','Validated matching provider history is required for strike ranges.');
   if(chain.feed==='indicative')note(options,'Limited','Indicative options feed has modified quotes and delayed trades; Greeks are model-derived.');
   else if(chain.feed!=='opra')note(options,'Limited','Option feed coverage is not verified.');
   else note(options,'Good','OPRA feed; Greeks are model-derived, without an independent Greek timestamp.');
   if(!Number.isFinite(chain.minDelta)||!Number.isFinite(chain.maxDelta)||!(chain.minDelta>0&&chain.minDelta<=chain.maxDelta&&chain.maxDelta<1))note(options,'Poor','Invalid target delta bounds.');
   if(!chain.contracts.length)note(options,'Limited','No matching fresh contracts returned; do not infer strikes.');
   for(const c of chain.contracts){const a=stampAge(c.quoteAsOf,now);if(!Number.isFinite(c.strike)||c.strike<=0||!Number.isFinite(c.delta)||Math.abs(c.delta)<chain.minDelta||Math.abs(c.delta)>chain.maxDelta||!['put','call'].includes(c.side)||(c.side==='put'?c.delta>=0:c.delta<=0)||!Number.isFinite(a)||a< -1||a>20||!Number.isFinite(c.bid)||!Number.isFinite(c.ask)||c.bid<0||c.ask<=0||c.bid>c.ask){note(options,'Poor','At least one matching contract has invalid or stale strike, delta or quote evidence.');break;}}
   if(chain.contracts.some(c=>!Number.isFinite(c.iv)||c.iv<=0))note(options,'Limited','Implied volatility unavailable for some contracts.');
   for(const w of chain.warnings||[])if(typeof w==='string'&&w)note(options,'Limited',w.slice(0,300));
  }
  const status=technical.status==='Unavailable'&&options.status==='Unavailable'?'Unavailable':technical.status==='Poor'||options.status==='Poor'?'Poor':technical.status==='Good'&&options.status==='Good'?'Good':'Limited';
  return{status,technical,options};
 };
})(globalThis.DPV9);

// A change to this configuration requires a new reviewed build.
(function(E){'use strict';
 const policy={
  "schema": 1,
  "id": "distance-v1",
  "params": {
    "cluster": 0.35,
    "retestPreference": 0,
    "recency": 45,
    "reactionWeight": 0.5,
    "volumeWeight": 0.25,
    "breakMargin": 0.25,
    "retestWidth": 0.2,
    "reactionATR": 0.5,
    "volumeRatio": 1.25,
    "weeklyBonus": 0,
    "rankReach": 0
  }
};
 Object.freeze(policy.params);
 Object.defineProperty(E,'structuralPolicy',{value:Object.freeze(policy),enumerable:true});
})(globalThis.DPV9);
/* Calendar, input integrity and risk clock shared by worker, UI and offline replay. */
(function(E){
 'use strict';
 const calendar=globalThis.dpExchange||(typeof require==='function'&&require('./assets/js/exchange-calendar.js'));
 const positive=x=>Number.isFinite(x)&&x>0;
 const cache=new WeakMap();

 function historyProblem(bars,now,ticker,feed,proof){
  if(!calendar||!Array.isArray(bars)||bars.length<60||bars.length>750||!feed||!ticker)
   return 'Insufficient matching Alpaca history.';
  const last=calendar.expectedCompleted(now,1)?.[0];
  if(!last||last!==bars.at(-1)?.date)return 'Latest completed exchange session unavailable.';
  // Only reuse checks on immutable datasets. A day change invalidates them.
  const memo=cache.get(bars);
  if(memo?.last===last&&memo.ticker===ticker&&memo.feed===feed&&memo.proof===proof)return memo.problem;
  const check=calendar.inspectRecent(bars,now,bars.length);
  if(!check.ok)return check.reason;
  const quality=E.quality(bars,now);
  if(!quality.ok)return quality.reason;
  if(proof&&(proof.symbol!==ticker||proof.feed!==feed||proof.adjustmentBasis!=='split'||
     proof.verified!==true||!proof.basisId||proof.lastSession!==last||proof.lastClose!==bars.at(-1).close))
   return 'Unverified price basis or mismatched history.';
  const basis=bars[0].basisId??proof?.basisId;
  for(let i=0;i<bars.length;i++){
   const b=bars[i],prev=bars[i-1]?.close;
   if((b.symbol!=null&&b.symbol!==ticker)||(b.feed!=null&&b.feed!==feed)||
      (b.basisId??proof?.basisId)!==basis||(proof&&basis!==proof.basisId))
    return 'Inconsistent symbol, feed or price basis.';
   if(i&&[b.open,b.close].some(x=>Math.abs(Math.log(x/prev))>=Math.log(1.2)-1e-12)){
    const ref=proof?.corroboration?.[b.date];
    if(!ref||ref.previousClose!==prev||ref.open!==b.open||ref.close!==b.close)
     return 'Large price discontinuity requires independent adjustment verification.';
   }
  }
  if(!proof&&Object.isFrozen(bars)&&bars.every(Object.isFrozen))cache.set(bars,{last,ticker,feed,proof,problem:null});
  return null;
 }
 function regularQuote(quote,ticker,now){
  if(!quote||!ticker||quote.symbol!==ticker||!positive(quote.price)||
     !/^Finnhub stock (quote|trade)$/.test(quote.source))return null;
  const at=Date.parse(quote.asOf),session=calendar.state(now);
  return session.market==='regular'&&at>=calendar.hours(session.day).open&&at<=now&&now-at<=120000?quote:null;
 }
 function integratedVariance(profile,d){
  if(!Number.isInteger(d)||d<1||d>90||!profile)return null;
  let total=0;
  for(const [n,sigma] of [[Math.min(d,10),profile.short],
    [Math.max(0,Math.min(d-10,20)),profile.baseline],[Math.max(0,d-30),profile.long]]){
   if(!n)continue;
   if(!positive(sigma))return null;
   total+=n*sigma*sigma/365;
  }
  return positive(total)?total:null;
 }
 function distribution(spot,profile,d){
  const variance=integratedVariance(profile,d);
  if(!variance||!positive(spot))return null;
  // Identical historical band; no separate quantitative runtime.
  const sigma=Math.sqrt(variance),lower=spot*Math.exp(-variance/2-sigma),upper=spot*Math.exp(-variance/2+sigma);
  const band=positive(lower)&&positive(upper)?{lower,upper}:null,expectedMove=spot*sigma;
  if(!band||!positive(expectedMove)||!positive(spot+expectedMove))return null;
  return {variance,expectedMove,volatility:Math.sqrt(variance*365/d),
   lower:Math.max(0,spot-expectedMove),upper:spot+expectedMove,terminalBand:band,
   volatilityMethod:'Integrated historical variance, calendar-day approximation'};
 }
 function bracket(levels,spot,tier){
  const a=levels.support?.find(z=>z.tier===tier),b=levels.resistance?.find(z=>z.tier===tier);
  if(!(a?.high<spot&&spot<b?.low))return null;
  return {low:a.high,high:b.low,position:100*(spot-a.high)/(b.low-a.high),
   provisional:[a,b].some(z=>z.kind!=='confirmed')};
 }
 function outcome(zone,side,bars,atr){
  if(!['support','resistance'].includes(side)||!positive(atr)||!bars.length||
     !positive(zone.low)||!(zone.high>=zone.low))return null;
  const support=side==='support',outside=b=>support?b.close<zone.low:b.close>zone.high;
  const t=bars.findIndex(b=>support?b.low<=zone.high:b.high>=zone.low);
  if(t<0)return {event:'untested',reaction:null,held:null};
  const after=bars.slice(t),first=after[0],gap=first.high<zone.low||first.low>zone.high;
  const br=after.findIndex(outside);
  let reaction=null;
  if(!gap)for(let i=0;i<Math.min(3,after.length);i++){
   const b=after[i];
   if(outside(b)){reaction=false;break;}
   if(support?b.close>=zone.high+.5*atr:b.close<=zone.low-.5*atr){reaction=true;break;}
   if(i===2)reaction=false;
  }
  return {event:gap?'gap-through':'contact',offset:t,reaction,held:br<0,
   reclaimed:br>=0&&after.slice(br+1,br+4).some(b=>!outside(b)),
   penetrationATR:Math.max(0,...after.map(b=>support?zone.low-b.low:b.high-zone.high))/atr};
 }
 Object.assign(E,{historyProblem,regularQuote,integratedVariance,distribution,bracket,outcome});
 // Completed-close references outside regular trading; no fabricated live quote.
 E.completedStrikeHorizon=(now,dte,origin)=>{
  if(!calendar||!Number.isInteger(dte)||dte<1||dte>90)return null;
  const {day,market}=calendar.state(now);
  if(!['premarket','afterhours','closed'].includes(market)||!day||origin!==calendar.expectedCompleted(now,1)?.[0])return null;
  const modelDays=(Date.parse(day)-Date.parse(origin))/86400000+dte;
  if(!Number.isInteger(modelDays)||modelDays<1||modelDays>90)return null;
  const close=calendar.closeTime(origin);
  if(!Number.isFinite(close))return null;
  const dates=calendar.horizon(close-1,modelDays);
  const expiry=new Date(Date.parse(day)+dte*86400000).toISOString().slice(0,10);
  return dates?.expirationDate===expiry?{...dates,modelDays}:null;
 };
 E.expiryHorizon=(now,dte)=>{
  const dates=calendar.horizon(now,dte);
  return dates&&dates.expectedSessions.at(-1)===dates.expirationDate?dates:null;
 };
})(globalThis.DPV9);
/* V1.0.3: adaptive stock-only model. Existing v1 protocol stays available for rollback. */
(function(E){'use strict';
 const num=Number.isFinite, good=s=>s==='Good'||s==='Limited', mean=a=>a.reduce((s,x)=>s+x,0)/a.length;
 const sampleVar=a=>{const m=mean(a);return a.reduce((s,x)=>s+(x-m)**2,0)/(a.length-1)};
 const cache=new WeakMap();
 function evidence(ind,bars,now,factor){
  const cached=cache.get(ind);if(cached?.has(factor))return cached.get(factor);
  const zones=[],pts=[],n=bars.length,tol=factor===null?Math.max(ind.atr*.35,ind.price*.002):ind.atr*factor;
  // Completed daily pivots at two scales; include recent, not-yet-confirmed extremes separately.
  for(const radius of [2,5])for(let i=radius;i<n-radius;i++){const b=bars[i],near=bars.slice(i-radius,i+radius+1);if(near.every(x=>b.high>=x.high)&&near.some(x=>b.high>x.high))pts.push({p:b.high,i,scale:radius,role:"high"});if(near.every(x=>b.low<=x.low)&&near.some(x=>b.low<x.low))pts.push({p:b.low,i,scale:radius,role:"low"});}
  const weeks=new Map(),weekKey=E.weekKey;
  const currentWeek=weekKey(new Date(now).toISOString().slice(0,10));for(let i=0;i<n;i++){const b=bars[i],key=weekKey(b.date);if(key>=currentWeek)continue;let w=weeks.get(key);if(!w){w={high:b.high,low:b.low,hi:i,li:i};weeks.set(key,w);}if(b.high>w.high){w.high=b.high;w.hi=i;}if(b.low<w.low){w.low=b.low;w.li=i;}}
  const weekly=[...weeks.values()];for(let i=1;i<weekly.length-1;i++){const w=weekly[i],near=weekly.slice(i-1,i+2);if(near.every(x=>w.high>=x.high)&&near.some(x=>w.high>x.high))pts.push({p:w.high,i:w.hi,scale:7,role:"high"});if(near.every(x=>w.low<=x.low)&&near.some(x=>w.low<x.low))pts.push({p:w.low,i:w.li,scale:7,role:"low"});}
  const timeline=atrTimeline(bars);
  const groups=[];
  const roles=factor===null?[pts]:[pts.filter(x=>x.role==='low'),pts.filter(x=>x.role==='high')];
  for(const points of roles){
   let group=null,span=0;
   for(const pt of points.sort((a,b)=>a.p-b.p||a.i-b.i)){
    // Bound the entire cluster by the narrowest eligible event-time width.
    const width=factor===null?tol:factor*timeline[pt.i-1];
    if(factor!==null&&!(width>0))continue;
    if(!group||pt.p-group[0].p>Math.min(width,span)){
     group=[];groups.push(group);span=width;
    }
    group.push(pt);span=Math.min(span,width);
   }
  }
  for(const g of groups){
   const unique=[...new Set(g.map(x=>x.p))],low=Math.min(...unique),high=Math.max(...unique);
   // After a material close through a zone, require fresh role-specific touches to reconfirm it.
   // A broken level can still be a tentative reference, but cannot silently become a hard constraint.
   for(const role of ['low','high']){
    if(!g.some(p=>p.role===role))continue;
    let broken=-1;for(let i=n-1;i>=0;i--){
     const margin=factor===null?tol:factor*timeline[i-1];
     if(margin>0&&(role==='low'?bars[i].close<low-margin:bars[i].close>high+margin)){broken=i;break;}
    }
    const rolePoints=g.filter(x=>x.role===role&&x.i>broken);
    const distinct=[...new Set(rolePoints.map(x=>x.i))].sort((a,b)=>a-b),separated=[];
    for(const i of distinct){
     const last=separated.at(-1);
     if(last===undefined){separated.push(i);continue;}
     if(i-last<rules.minTouchSeparation)continue;
     // A multi-day consolidation inside the same zone counts once.
     const departed=bars.slice(last+1,i).some((b,k)=>{
      const width=timeline[last+k]*rules.retestATR;
      return role==='low'?b.close>high+width:b.close<low-width;
     });
     const prior=bars[i-1].close;
     if(departed&&(role==='low'?prior>high:prior<low))separated.push(i);
    }
    if(!rolePoints.length)continue;const values=[...new Set(rolePoints.map(x=>x.p))];zones.push({low:Math.min(...values),high:Math.max(...values),value:mean(values),count:separated.length,last:separated.at(-1),kind:separated.length>=2?'confirmed':'tentative',role,source:rolePoints.some(x=>x.scale===7)?'daily/weekly pivots':'daily pivots',evidencePoints:rolePoints.map(x=>({index:x.i,price:x.p,field:role})),touchIndices:separated,brokenIndex:broken});
   }
  }
  for(const window of [5,10,20,30,60,90,200]){if(n<window)continue;const recent=bars.slice(-window);for(const side of ['low','high']){let i=0;for(let j=1;j<recent.length;j++)if(side==='low'?recent[j].low<=recent[i].low:recent[j].high>=recent[i].high)i=j;const value=recent[i][side];zones.push({low:value,high:value,value,count:1,last:n-window+i,kind:'tentative',role:side,source:window+'-session '+side,evidencePoints:[{index:n-window+i,price:value,field:side}],touchIndices:[n-window+i]});}}
  // Recent one-session swings add provisional evidence only. A later material close through
  // the level invalidates it; these points never enter the confirmed pivot clusters.
  for(let i=Math.max(1,n-20);i<n-1;i++)for(const role of ['low','high']){
   const value=bars[i][role],a=bars[i-1][role],b=bars[i+1][role],isLow=role==='low';
   if(!(isLow?value<=a&&value<=b&&(value<a||value<b):value>=a&&value>=b&&(value>a||value>b)))continue;
   if(bars.slice(i+1).some(x=>isLow?x.close<value-tol:x.close>value+tol))continue;
   zones.push({low:value,high:value,value,count:1,last:i,kind:'tentative',role,source:'Recent daily swing '+role,evidencePoints:[{index:i,price:value,field:role}],touchIndices:[i]});
  }
  // Moving averages are dynamic references, not proven support/resistance.
  for(const [label,value] of [['SMA 20',ind.sma20],['SMA 50',ind.sma50],['SMA 200',ind.sma200],['EMA 20',ind.ema20]])if(num(value)&&value>0)zones.push({low:value,high:value,value,count:0,last:n-1,kind:'tentative',source:label});
  const out={zones};const entries=cached||new Map();entries.set(factor,out);cache.set(ind,entries);return out;
 }
 E.levelEvidence=function(z,bars=[],historical=false){
  if(!z)return null;
  const date=i=>Number.isInteger(i)&&i>=0&&i<bars.length?bars[i].date:null;
  const points=Array.isArray(z.evidencePoints)?z.evidencePoints:[], seen=new Set(), observed=[];
  for(const p of points){const b=bars[p.index],key=p.index+'|'+p.field;if(seen.has(key))continue;seen.add(key);if(b&&['low','high'].includes(p.field)&&num(p.price)&&num(b[p.field])&&Math.abs(b[p.field]-p.price)<1e-8)observed.push({date:b.date,price:p.price,field:p.field});}
  const expected=seen.size, verified=expected>0&&observed.length===expected;
  const dynamic=z.kind==='dynamic'||/^(SMA|EMA) /.test(z.source||'');
  const touches=(z.touchIndices||[]).map(date).filter(Boolean);
  return {source:z.source||'Unknown',lastDate:date(z.last),touchCount:z.count??null,touchDates:touches,observations:observed.sort((a,b)=>a.date.localeCompare(b.date)),match:dynamic?'dynamic':verified?'matched':'unverified',brokenDate:date(z.brokenIndex),breakoutDate:date(z.breakoutIndex),invalidatedDate:date(z.invalidatedIndex),observableDate:date(z.observableIndex),retestDates:(z.retestConfirmedIndices||[]).map(date).filter(Boolean),reason:historical?'Outside selected DTE relevance threshold; historical reference only.':z.relevant?'Highest-ranked eligible confirmed zone: recency, touches and distance. Eligible for technical constraints.':dynamic?'Nearby moving-average reference; not confirmed support or resistance.':'Highest-ranked eligible nearby provisional reference; not a hard constraint.'};
 };
 // V1.0.15: price structure independent of the optional horizon.
 const backtestCache=new WeakMap();
 function volProfile(bars){
  // All consumers use at most 60 returns. Retain the preceding close.
  const tailBars=bars.slice(-61);
  const r=tailBars.slice(1).map((b,i)=>Math.log(b.close/tailBars[i].close));
  const windows=Object.fromEntries([10,20,30,60].map(n=>[n,r.length>=n?Math.sqrt(252*sampleVar(r.slice(-n))):null]));
  const tail=r.slice(-60);let ew=null;if(tail.length>=30){let variance=sampleVar(tail.slice(0,20));for(const x of tail.slice(20))variance=.94*variance+.06*x*x;ew=Math.sqrt(252*variance);}
  const mix=(weights)=>{const pairs=weights.map(([k,w])=>[k==='ewma'?ew:windows[k],w]).filter(([v])=>num(v));const total=pairs.reduce((a,[,w])=>a+w,0);return total?Math.sqrt(pairs.reduce((a,[v,w])=>a+w*v*v,0)/total):null;};
  const values=[...Object.values(windows),ew].filter(v=>num(v)&&v>0);return {windows,ewma:ew,ratio:values.length>1?Math.max(...values)/Math.min(...values):null,baseline:mix([[20,.25],[30,.35],[60,.2],['ewma',.2]]),short:mix([[10,.25],[20,.35],[30,.15],['ewma',.25]]),long:mix([[20,.15],[30,.3],[60,.45],['ewma',.1]])};
 }
 E.volatilityProfile=volProfile;

 // V1.0.17 research rules: causal two-bar swing confirmation, Wilder ATR at event time.
 const structureCache=new WeakMap(),timelineCache=new WeakMap();
 const rules=Object.freeze({breakATR:.25,retestATR:.20,reactionATR:.5,gapATR:1,maxRetestBars:3,minTouchSeparation:3,lookback:180});
 E.structureRules=rules;
 function atrTimeline(bars){if(timelineCache.has(bars))return timelineCache.get(bars);let sum=0,atr=null;const series=bars.map((b,i)=>{if(!i)return null;const prev=bars[i-1].close,tr=Math.max(b.high-b.low,Math.abs(b.high-prev),Math.abs(b.low-prev));if(i<=14){sum+=tr;if(i===14)atr=sum/14;}else atr=(atr*13+tr)/14;return atr;});timelineCache.set(bars,series);return series;}
 function reversalCandidates(bars, params){
  const ruleKey=[params.breakMargin,params.retestWidth,params.reactionATR].join("/");
  if(!Array.isArray(bars)||bars.length<20)return [];
  const cached=structureCache.get(bars)||new Map();if(cached.has(ruleKey))return cached.get(ruleKey);
  const n=bars.length,atrs=atrTimeline(bars),out=[];
  for(let p=Math.max(14,n-1-rules.lookback);p<n-2;p++)for(const origin of ['high','low']){
   const v=bars[p][origin],sup=origin==='high',near=bars.slice(p-2,p+3);
   if(!near.every(b=>sup?v>=b.high:v<=b.low)||!near.some(b=>sup?v>b.high:v<b.low))continue;
   // The swing is observable only at p+2 close. Do not use the pivot before that time.
   let breakout=-1,breakAtr=null,pending=null,touches=[],invalidated=-1;
   for(let i=p+2;i<n;i++){
    const b=bars[i],atr=atrs[i-1];if(!num(atr)||atr<=0)continue;
    if(breakout<0){if(sup?b.close>v+params.breakMargin*atr:b.close<v-params.breakMargin*atr){breakout=i;breakAtr=atr;pending=null;touches=[];}continue;}
    // A failed breakout invalidates the candidate; a later fresh breakout can restart it.
    const margin=params.breakMargin*atr;
    if(sup?b.close<v-margin:b.close>v+margin){invalidated=i;breakout=-1;pending=null;touches=[];continue;}
    if(pending&&i-pending.i>=rules.maxRetestBars)pending=null;
    const separation=!touches.length||i-touches.at(-1).confirmed>=rules.minTouchSeparation;
    // A retest requires approach from the new side and contact with the level's tolerance band.
    const tol=params.retestWidth*atr,prev=bars[i-1];
    const contact=sup?b.low<=v+tol&&b.high>=v-tol:b.high>=v-tol&&b.low<=v+tol;
    const approach=sup?prev.close>v+tol:prev.close<v-tol;
    if(!pending&&separation&&contact&&approach)pending={i,atr,field:sup?'low':'high'};
    if(pending&&(sup?b.close>=v+params.reactionATR*pending.atr:b.close<=v-params.reactionATR*pending.atr)){
     touches.push({...pending,confirmed:i});pending=null;
    }
   }
   if(breakout<0)continue;
   const count=touches.length,kind=count>=2?'confirmed':count===1?'retested':'candidate',last=count?touches.at(-1).confirmed:breakout;
   const field=sup?'low':'high',evidencePoints=[{index:p,price:v,field:origin},...touches.map(t=>({index:t.i,price:bars[t.i][field],field}))];
   out.push({low:v,high:v,value:v,role:sup?'low':'high',kind,levelType:'role-reversal',source:sup?'Broken swing high':'Broken swing low',count,last,pivotIndex:p,observableIndex:p+2,breakoutIndex:breakout,breakoutATR:breakAtr,invalidatedIndex:invalidated,touchIndices:touches.map(t=>t.i),retestConfirmedIndices:touches.map(t=>t.confirmed),evidencePoints});
  }
  cached.set(ruleKey,out);structureCache.set(bars,cached);return out;
 }
 E.reversalCandidates=(bars,params=activePolicy.params)=>reversalCandidates(bars,params);
 function gapCandidates(ind,bars,spot,side,limit,params){
  const n=bars.length,sup=side==='support',role=sup?'low':'high',out=[],tol=params.breakMargin*ind.atr;
  const dist=v=>sup?spot-v:v-spot,eligible=v=>num(v)&&v>0&&dist(v)>0&&dist(v)<limit;
  for(let i=Math.max(1,n-60);i<n-1;i++){
   const v=bars[i][role],a=bars[i-1][role],b=bars[i+1][role];
   if(!eligible(v)||!(sup?v<=a&&v<=b&&(v<a||v<b):v>=a&&v>=b&&(v>a||v>b)))continue;
   if(bars.slice(i+1).some(b=>sup?b.close<v-tol:b.close>v+tol))continue;
   out.push({low:v,high:v,value:v,role,kind:'tentative',levelType:'nearby-swing',source:'Recent one-bar swing '+role,count:1,last:i,touchIndices:[i],evidencePoints:[{index:i,price:v,field:role}]});
  }
  const closes=bars.slice(-20).map(b=>b.close);
  for(const [source,v] of [['Previous completed close',bars.at(-1).close],['SMA 20',ind.sma20],['SMA 50',ind.sma50],['EMA 20',ind.ema20],[sup?'20-session lowest close':'20-session highest close',sup?Math.min(...closes):Math.max(...closes)]])if(eligible(v))out.push({low:v,high:v,value:v,role,kind:'dynamic',levelType:'dynamic-reference',source,count:0,last:n-1,touchIndices:[],evidencePoints:[]});
  return out;
 }
 // Only the checked-in, reviewed configuration is accepted by this release.
 const activePolicy=E.structuralPolicy;
 function checkedPolicy(value){
  const {params,id}=activePolicy;
  if(value?.schema!==1||value.id!==id||!value.params||
     Object.keys(value.params).length!==Object.keys(params).length||
     Object.keys(params).some(k=>value.params[k]!==params[k]))throw Error('Unexpected structural policy');
  return activePolicy;
 }
 Object.defineProperties(E,{
  levelPolicy:{enumerable:true,get:()=>activePolicy.id},
  levelParameters:{enumerable:true,get:()=>activePolicy.params}
 });
 function selectImmediate(zones,atr,params){
  const first=zones[0];if(!first)return;
  if(params.retestPreference && first.kind!=='confirmed'){
   const retest=zones.find(z=>z.kind==='confirmed'&&z.levelType==='role-reversal'&&z.distance<=first.distance+params.retestPreference*atr);
   if(retest)return retest;
  }
  if(!params.rankReach)return first;
  const close=zones.filter(z=>z.levelType!=='dynamic-reference'&&z.distance<=first.distance+params.rankReach*atr);
  return close.sort((a,b)=>b.strength-a.strength||a.distance-b.distance)[0]||first;
 }
 function rankedLevels(ind,bars,spot,now,factor,policy,pool=null){
  const params=policy.params;
  if(!ind?.quality?.ok||!num(spot)||spot<=0||!num(ind.atr)||ind.atr<=0||bars.length<60)return {};
  const {zones}=evidence(ind,bars,now,factor),n=bars.length,tol=ind.atr*factor,rev=reversalCandidates(bars,params);
  const pick=side=>{const sup=side==='support',dist=z=>sup?spot-z.high:z.low-spot;
   const traditional=zones.filter(z=>z.role===(sup?'low':'high')&&num(z.low)&&num(z.high)&&z.low>0&&z.high>=z.low&&dist(z)>0&&z.count>=1&&n-1-z.last<=180&&!(z.kind==='tentative'&&(n-1-z.last>60||bars.slice(z.last+1).some(b=>sup?b.close<z.low-tol:b.close>z.high+tol)))).map(z=>({...z,levelType:'traditional'}));
   const reversed=rev.filter(z=>z.role===(sup?'low':'high')&&dist(z)>0&&n-1-z.last<=180);
   const raw=[...traditional,...reversed];
   const nearest=Math.min(Infinity,...raw.map(dist)),gap=nearest>rules.gapATR*ind.atr;
   if(gap){const search=gapCandidates(ind,bars,spot,side,nearest,params);raw.push(...search.filter(z=>z.kind!=='dynamic'));const ref=search.filter(z=>z.kind==='dynamic'&&raw.every(x=>Math.abs(x.value-z.value)>tol)).sort((a,b)=>dist(a)-dist(b))[0];if(ref)raw.push(ref);}
   // Keep a separately labeled dynamic reference when structural intermediate evidence is sparse.
   if(raw.filter(z=>z.kind!=='dynamic').length<4){const refs=gapCandidates(ind,bars,spot,side,Infinity,params).filter(z=>z.kind==='dynamic'&&/SMA 50|20-session/.test(z.source));const r=refs.sort((a,b)=>dist(a)-dist(b)).find(z=>raw.every(x=>Math.abs(x.value-z.value)>tol));if(r)raw.push(r);}
   const timeline=atrTimeline(bars);
   const scored=raw.map(z=>{
    const touches=z.touchIndices||[],reversal=z.levelType==='role-reversal';
    const reactions=reversal?z.count:touches.filter(i=>{
     const atr=timeline[i-1];
     if(!(atr>0))return false;
     for(const b of bars.slice(i+1,i+4)){
      if(sup?b.close<z.low:b.close>z.high)return false;
      if(sup?b.close>=z.high+params.reactionATR*atr:b.close<=z.low-params.reactionATR*atr)return true;
     }
     return false;
    }).length;
    const volumeTouches=touches.filter(i=>{
     if(i<20)return false;
     const avg=mean(bars.slice(i-20,i).map(b=>b.volume));
     return avg>0&&bars[i].volume>=params.volumeRatio*avg;
    }).length;
    // A successful reversal retest already requires a reaction.
    const strength=2*Math.min(z.count,4)+2*Math.exp(-(n-1-z.last)/params.recency)
     +(z.kind==='confirmed'?2:0)+(reversal?0:params.reactionWeight*Math.min(reactions,3))
     +params.volumeWeight*Math.min(volumeTouches,3)+(z.source?.includes('weekly')?params.weeklyBonus:0)
     -(z.kind==='dynamic'?2:0);
    return {...z,distance:dist(z),strength,reactions,volumeTouches};
   });
   const unique=[],priority=z=>z.kind==='confirmed'?4:z.kind==='retested'?3:z.kind==='tentative'?2:z.kind==='candidate'?1:0;
   // Exact/near-duplicate levels: retain stronger evidence, but don't merge distinct new level types across a wide gap.
   const overlap=(a,b)=>{
    const sharedOrigin=a.touchIndices?.some(i=>b.touchIndices?.includes(i)||i===b.pivotIndex)
     ||b.touchIndices?.includes(a.pivotIndex);
    const pad=a.levelType===b.levelType||sharedOrigin?tol:0;
    return a.low<=b.high+pad&&a.high>=b.low-pad;
   };
   for(const z of [...scored].sort((a,b)=>a.distance-b.distance||priority(b)-priority(a)||b.strength-a.strength)){
    const matches=unique.filter(x=>overlap(x,z));
    if(matches.some(x=>priority(x)>priority(z)||(priority(x)===priority(z)&&x.strength>=z.strength)))continue;
    for(const x of matches)unique.splice(unique.indexOf(x),1);
    unique.push(z);
   }
   unique.sort((a,b)=>a.distance-b.distance);const first=selectImmediate(unique,ind.atr,params);
   const mid=unique.filter(z=>z!==first).slice(0,2);
   const near=first?[first,...mid]:mid;
   // Major must be a distinct confirmed zone beyond the outer edge of every nearer tier.
   const boundary=near.length?(sup?Math.min(...near.map(z=>z.low)):Math.max(...near.map(z=>z.high))):null;
   const major=boundary===null?null:unique.filter(z=>z.kind==='confirmed'&&!near.includes(z)&&(sup?z.high<boundary:z.low>boundary))
    .sort((a,b)=>b.strength-a.strength||a.distance-b.distance)[0];
   const chosen=[];if(first)chosen.push({...first,tier:'Immediate',major:false});
   mid.forEach((z,i)=>chosen.push({...z,tier:i?'Intermediate 2':'Intermediate',major:false}));
   if(major)chosen.push({...major,tier:'Major structural',major:true});
   const describe=z=>({...z,gapSearch:gap,evidence:E.levelEvidence(z,bars)});
   const displayed=chosen.map(describe);
   if(pool){
    pool[side]=unique.filter(z=>z.kind!=='dynamic').map(z=>
      displayed.find(x=>x.low===z.low&&x.high===z.high&&x.levelType===z.levelType)||
      describe({...z,tier:'Additional structural zone'}));
   }
   return displayed;
  };
  return {support:pick('support'),resistance:pick('resistance')};
 }
// Single-scale pivots, most recent cross, bounded price groups.
function shelf(E,b,ind){
 const {price,atr}=ind,n=b.length,levels={},pool={},groups={support:[],resistance:[]}
 for(let i=Math.max(2,n-180);i<n;i++)for(const field of ['high','low']){
  const v=b[i][field],sign=field==='high'?1:-1
  if(v===price||sign*(b[i-1][field]-v)>0||(i+1<n&&sign*(b[i+1][field]-v)>0))continue
  const d=Math.sign(v-price),side=d>0?'resistance':'support',flip=d!==sign
  let lastWrong=-1,retest=-1
  for(let j=n-1;j>i;j--){
   if(d*(b[j].close-v)>0){lastWrong=j;break}
   if(retest<0&&d*(b[j][side==='support'?'low':'high']-v)>=0&&d*(b[j-1].close-v)<0)retest=j
  }
  if(flip&&(lastWrong<i+2||lastWrong>=n-1))continue
  if(!flip&&lastWrong>=0&&retest<0)continue
  const event=lastWrong<0?i:retest
  groups[side].push({v,i,field,event,breakout:lastWrong+1,dist:Math.abs(v-price),mature:event>=0&&event<n-2})
 }
 for(const side of Object.keys(groups)){
  const z=[],rows=groups[side].sort((a,b)=>a.dist-b.dist||b.i-a.i)
  let found=false
  for(let i=0;i<rows.length&&(!found||z.length<12);){
   const first=rows[i],pts=[]
   while(i<rows.length&&rows[i].dist<=first.dist+.20*atr)pts.push(rows[i++])
   const events=pts.filter(x=>x.mature).map(x=>x.event)
   const confirmed=events.length>1&&Math.max(...events)-Math.min(...events)>=3
   if(confirmed&&z.length>=3)found=true
   if(z.length>=12&&!confirmed)continue
   const native=pts.some(x=>x.event>=0)
   const low=Math.min(first.v,pts.at(-1).v),high=Math.max(first.v,pts.at(-1).v)
   z.push({low,high,value:(low+high)/2,distance:first.dist,source:'shelf',
    role:side==='support'?'low':'high',kind:confirmed?'confirmed':native?'tentative':'candidate',
    levelType:native?'traditional':'role-reversal',breakoutIndex:native?undefined:first.breakout,
    last:Math.max(...pts.map(x=>x.event<0?x.breakout:x.event)),count:confirmed?2:+native,strength:confirmed?2:+native,
    touchIndices:[...new Set(events)],evidencePoints:pts.map(x=>({index:x.i,field:x.field,price:x.v}))})
  }
  const chosen=z.slice(0,3),major=z.slice(3).find(x=>x.kind==='confirmed')
  if(major)chosen.push(major)
  levels[side]=chosen;pool[side]=z.slice(0,12)
  if(major&&!pool[side].includes(major))pool[side][11]=major
  for(const x of pool[side]){
   x.tier=['Immediate','Intermediate','Intermediate 2','Major structural'][chosen.indexOf(x)]||'Additional structural zone'
   x.evidence=E.levelEvidence(x,b)
  }
 }
 return {levels,pool}
}


// Phase 4 display-only historical recovery; never contributes to the analytical map or strike pool.
// Shared optimized scan of the archived Phase 3/4 major and middle selectors.
function recoveryCandidates(b,ind,side,boundary,outer,confirmedOnly,lookback=500){
 const {price,atr}=ind,n=b.length,d=side==='support'?-1:1,points=[],start=Math.max(2,n-lookback);
 const suffix=new Float64Array(n);let e=d>0?-Infinity:Infinity;
 for(let i=n-1;i>=start;i--)suffix[i]=e=d>0?Math.max(e,b[i].close):Math.min(e,b[i].close);
 for(let i=start;i<n;i++)for(const field of ['high','low']){
  const v=b[i][field],sign=field==='high'?1:-1;
  if(d*(v-outer)>=0||d*(v-boundary)<=0||d*(v-price)<=0||sign*(b[i-1][field]-v)>0||(i+1<n&&sign*(b[i+1][field]-v)>0))continue;
  const flip=d!==sign;let lastWrong=-1,retest=-1,l=i+1,r=n-1;
  while(l<=r){const mid=(l+r)>>1;if(d*(suffix[mid]-v)>0){lastWrong=mid;l=mid+1;}else r=mid-1;}
  if(lastWrong>=0)for(let j=n-1;j>lastWrong;j--)if(d*(b[j][side==='support'?'low':'high']-v)>=0&&d*(b[j-1].close-v)<0){retest=j;break;}
  if(flip&&(lastWrong<i+2||lastWrong>=n-1))continue;
  if(!flip&&lastWrong>=0&&retest<0)continue;
  const event=lastWrong<0?i:retest;
  points.push({v,i,field,event,breakout:lastWrong+1,dist:Math.abs(v-price),mature:event>=0&&event<n-2});
 }
 const rows=points.sort((a,b)=>a.dist-b.dist||b.i-a.i),out=[];
 for(let i=0;i<rows.length;){
  const first=rows[i],pts=[];while(i<rows.length&&rows[i].dist<=first.dist+.2*atr)pts.push(rows[i++]);
  const events=[...new Set(pts.filter(p=>p.mature).map(p=>p.event))],confirmed=events.length>=2&&Math.max(...events)-Math.min(...events)>=3;
  if(!confirmed&&(confirmedOnly||events.length===0))continue;
  const low=Math.min(first.v,pts.at(-1).v),high=Math.max(first.v,pts.at(-1).v);
  out.push({low,high,value:(low+high)/2,distance:first.dist,source:'historical shelf recovery',role:side==='support'?'low':'high',kind:confirmed?'confirmed':'tentative',major:false,levelType:'traditional',last:Math.max(...pts.map(x=>x.event<0?x.breakout:x.event)),count:confirmed?2:1,strength:confirmed?2:1,touchIndices:events,evidencePoints:pts.map(x=>({index:x.i,field:x.field,price:x.v})),recovered:true});
 }
 return out;
}
function displayStructuralRecovery(ind,b,spot,base,expanded=false){
 const lookback=expanded?750:500;
 if(b.length<(expanded?60:181)||!Number.isFinite(spot)||spot<=0||!Number.isFinite(ind.atr)||ind.atr<=0)return base;
 const levels={...base},x={...ind,price:spot};
 for(const side of ['support','resistance']){
  const old=base[side]||[],d=side==='support'?-1:1;
  if(old.length===4)continue;
  let major=old.find(z=>z.tier==='Major structural'),near=old.filter(z=>z.tier!=='Major structural');
  const edge=near.length?(d<0?near.at(-1).low:near.at(-1).high):spot;
  if(!major){
   const boundary=near.length===3?edge:d>0?Math.max(edge,spot+2*ind.atr):Math.min(edge,spot-2*ind.atr);
   const z=recoveryCandidates(b,x,side,boundary,d*Infinity,true,lookback)[0];
   if(z)major={...z,tier:'Major structural',major:true,evidence:E.levelEvidence(z,b)};
  }
  if((expanded||near.length>0)&&near.length<3){
   const outer=d<0?(major?.high??-Infinity):(major?.low??Infinity),chosen=[...near];
   for(const z of recoveryCandidates(b,x,side,edge,outer,false,lookback)){
    if(chosen.length>=3)break;
    const prev=chosen.at(-1);if(prev&&d*(d<0?z.high-prev.low:z.low-prev.high)<=0)continue;
    chosen.push({...z,tier:['Immediate','Intermediate','Intermediate 2'][chosen.length],evidence:E.levelEvidence(z,b)});
   }
   near=chosen;
  }
  if(near.length+(major?1:0)>old.length)levels[side]=major?[...near,major]:near;
 }
 return levels;
}
E.displayStructuralRecovery=displayStructuralRecovery;

// Phase 5 presentation estimates are not analytical structure. Strictly positive
// ordered cents, no synthetic observations, no strike pool use.
const REFERENCE_TIERS=['Immediate','Intermediate','Intermediate 2','Major structural'];
const refCent=p=>Math.round(p*100)/100;
const referenceInnerEdge=(z,d)=>d<0?z.high:z.low;
const referenceOuterEdge=(z,d)=>d<0?z.low:z.high;

// Volatility-spaced reference prices, NOT observed S/R or expected-return forecasts.
// Use log-price geometry so support stays positive, and interpolate between already
// observed tiers only where there is room for distinct cents. No strike inputs.
function referenceGrid(spot,atr,historical){
 const out={support:[],resistance:[]};
 if(!Number.isFinite(spot)||spot<=0||!Number.isFinite(atr)||atr<=0)return out;
 const spacing=Math.log1p(atr/spot);
 if(!Number.isFinite(spacing)||spacing<=0)return out;
 for(const side of ['support','resistance']){
  const d=side==='support'?-1:1;
  const fixed=new Map((historical[side]||[]).map(z=>[REFERENCE_TIERS.indexOf(z.tier),z]));
  if(fixed.has(-1))continue;
  let inner=spot;
  for(let i=0;i<REFERENCE_TIERS.length;){
   if(fixed.has(i)){inner=referenceOuterEdge(fixed.get(i),d);i++;continue;}
   const from=i;while(i<REFERENCE_TIERS.length&&!fixed.has(i))i++;
   const next=fixed.get(i),outer=next?referenceInnerEdge(next,d):null;
   const gap=next?d*Math.log(outer/inner)/(i-from+1):spacing;
   if(!Number.isFinite(gap)||gap<=0)continue;
   let previous=inner;
   const batch=[];
   for(let j=from;j<i;j++){
    const p=refCent(inner*Math.exp(d*gap*(j-from+1)));
    if(!Number.isFinite(p)||p<=0||d*(p-previous)<=0||d*(refCent(p)-refCent(previous))<=0||d*(p-spot)<=0||(next&&(d*(outer-p)<=0||d*(refCent(outer)-p)<=0)))break;
    batch.push({tier:REFERENCE_TIERS[j],low:p,high:p,value:p,distance:Math.abs(p-spot),
      source:'Estimated price spacing (not historical structure)',kind:'estimated',estimated:true,referenceOnly:true,method:next?'interpolated-log-gap':'one-log-ATR-step'});
    previous=p;
   }
   // Leave unrepresentable tiny gaps empty; don't shift genuine prices or fabricate precision.
   if(batch.length===i-from)out[side].push(...batch);
  }
 }
 return out;
}
 E.referenceGrid=referenceGrid;
 function expandedReferenceDisplay(snapshot,ind,bars,spot,base){
  const historical=displayStructuralRecovery(ind,bars,spot,base,true);
  if(['support','resistance'].some(side=>(historical[side]||[]).length>(base[side]||[]).length))snapshot.expandedDisplayLevels=historical;
  const estimates=referenceGrid(spot,ind.atr,historical);
  if(estimates.support.length||estimates.resistance.length)snapshot.estimatedReferences=estimates;
 }


 function leanMap(ind,bars,spot,now){
  const map=shelf(E,bars,{...ind,price:spot});
  for(const side of ['support','resistance'])for(const z of map.pool[side]){
   const points=z.evidencePoints||[], native=side==='support'?'low':'high';
   const valid=points.length>0&&points.every(p=>Number.isInteger(p.index)&&p.index>=0&&p.index<bars.length&&['low','high'].includes(p.field)&&Number.isFinite(p.price)&&p.price>=z.low&&p.price<=z.high&&bars[p.index][p.field]===p.price);
   const traditional=points.some(p=>p.field===native), reversed=points.some(p=>p.field!==native);
   z.major=z.tier==='Major structural';
   z.presentation={anchorMatch:valid,origin:traditional&&reversed?'Mixed-origin':reversed?'Opposite-role':'Same-role',provisionalPivot:points.some(p=>p.index===bars.length-1),confirmationVerified:false};
   // Geometry verification is independent of the frozen ranking heuristic.
   if(!valid)z.evidence.match='unverified';
  }
  return map;
 }
 E.structuralMap=leanMap;
 E.rankedTechnicalLevels=(ind,bars,spot,now)=>leanMap(ind,bars,spot,now).levels;
 // References now appear in the same distance-ordered tiers (no duplicate reference row).
 function dynamicReferences(){return {};}
 function trendContext(ind,bars,spot){if(!num(spot)||!num(ind.atr)||bars.length<5)return null;const prev=bars.at(-1).close,delta=spot-bars.at(-4).close,live=spot-prev,threshold=.25*ind.atr;
  if(ind.trend==='up')return delta<=-threshold||live<=-threshold?'Bullish pullback':'Bullish';
  if(ind.trend==='down')return delta>=threshold||live>=threshold?'Bearish recovery':'Bearish';
  return ind.trend==='flat'?'Neutral':null;}
 // Walk forward on completed bars; nonoverlapping within each horizon, never pool horizons.
 function historicalCheck(ind,bars,factor,policy){const key=policy.id+"/"+factor,existing=backtestCache.get(ind);if(existing?.has(key))return existing.get(key);
  // The 5, 10 and 20 session windows share many identical issue dates.
  // Retain only the inputs needed to score each prefix across those horizons.
  const origins=new Map();
  const results={};for(const h of [5,10,20]){const bucket=()=>({eligible:0,gap:0,unresolved:0,touch:0,hold:0,reject:0,break:0,reclaim:0,followup:0});const out={windows:0,support:bucket(),resistance:bucket(),coverage:{eligible:0,terminal:0,path:0},byType:{},byTouches:{}};
   for(let end=60;end+h<=bars.length;end+=h){
    const future=bars.slice(end,end+h);
    if(!origins.has(end)){
     const past=bars.slice(0,end),asof=Date.parse(future[0].date+'T00:00:00Z');
     const indicators=E.indicators(past,asof),spot=past.at(-1).close;
     if(!indicators.quality?.ok||!num(indicators.atr)||indicators.atr<=0)continue;
     const levels=leanMap(indicators,past,spot,asof).levels;
     origins.set(end,{levels,spot,atr:indicators.atr,profile:volProfile(past)});
    }
    const {levels,spot,atr,profile}=origins.get(end);
    out.windows++;
    // This close-to-close check uses actual calendar distance for each session window.
    const d=(Date.parse(future.at(-1).date)-Date.parse(bars[end-1].date))/86400000;
    const band=E.distribution(spot,profile,d)?.terminalBand;
    if(band){
     out.coverage.eligible++;
     const close=future.at(-1).close;
     if(close>=band.lower&&close<=band.upper)out.coverage.terminal++;
     if(future.every(b=>b.low>=band.lower&&b.high<=band.upper))out.coverage.path++;
    }
    for(const side of ['support','resistance']){const sup=side==='support';for(const [j,z] of (levels[side]||[]).entries()){
     const type=side+' / '+z.presentation.origin+' / '+z.kind+' (heuristic) / '+z.tier,touchKey=side+' / '+String(z.count);const buckets=[out.byType[type]??=bucket(),out.byTouches[touchKey]??=bucket()];if(j===0)buckets.push(out[side]);
     const result=E.outcome(z,side,future,atr);
     for(const v of buckets){
      v.eligible++;
      if(!result||result.event==='untested')continue;
      if(result.event==='gap-through'){v.gap++;continue;}
      v.touch++;
      if(result.held)v.hold++;else v.break++;
      if(result.reclaimed)v.reclaim++;
      if(result.reaction===null)v.unresolved++;
      else {v.followup++;if(result.reaction)v.reject++;}
     }
    }}
   }results[h]=out;
  }const out={...results[10],horizons:results,historyBars:bars.length};const entries=existing||new Map();entries.set(key,out);backtestCache.set(ind,entries);return out;
 }
 // Offline research only: evaluate predeclared thresholds on supplied completed bars.
 E.validateStructuralHistory=function(bars,factor=.35,value=activePolicy){const policy=checkedPolicy(value);if(![.25,.35,.5,.75].includes(factor))throw Error('Unsupported research threshold');if(!Array.isArray(bars)||bars.length<65)throw Error('At least 65 completed bars required');const now=Date.parse(bars.at(-1).date+'T00:00:00Z')+86400000,ind=E.indicators(bars,now);if(!ind.quality?.ok)throw Error('Invalid history');return historicalCheck(ind,bars,factor,policy);};
 // The strict history contract remains unchanged (for structural strikes).
 // Structural-only recovery never bridges an uncorroborated price discontinuity.
 const verifiedIndicators=new WeakMap();
 const verifiedVolatility=new WeakMap();
 const recentHistoryCache=new WeakMap();
 // Descriptive technical analysis must distinguish a market move from a possible
 // change of price units. These heuristics are not a corporate-action certificate.
 // The strict historical contract and expiration gate remain intact.
 function structuralHistoryReview(bars,now,ticker,feed,provenance,problem){
  if(problem!=='Large price discontinuity requires independent adjustment verification.')return null;
  const last=bars.at(-1)?.date,immutable=Object.isFrozen(bars)&&bars.every(Object.isFrozen);
  const memo=recentHistoryCache.get(bars);
  if(immutable&&memo?.last===last&&memo.ticker===ticker&&memo.feed===feed&&memo.provenance===provenance)return memo.result;
  let cut=0;
  const events=[],basis=bars[0].basisId??provenance?.basisId;
  // Full calendar, OHLCV and provenance checks have already run in historyProblem.
  // Explicitly check EVERY row's identity, even those beyond the first flagged gap.
  for(let i=0;i<bars.length;i++){
   const b=bars[i],prev=bars[i-1]?.close;
   if((b.symbol!=null&&b.symbol!==ticker)||(b.feed!=null&&b.feed!==feed)||
      (b.basisId??provenance?.basisId)!==basis||(provenance&&basis!==provenance.basisId))return null;
   if(!i||![b.open,b.close].some(x=>Math.abs(Math.log(x/prev))>=Math.log(1.2)-1e-12))continue;
   const ref=provenance?.corroboration?.[b.date];
   if(ref&&ref.previousClose===prev&&ref.open===b.open&&ref.close===b.close)continue;
   const gap=b.open/prev,terminal=b.close/prev,absGap=Math.abs(Math.log(gap));
   // Screen common fractional split ratios and exceptional overnight gaps.
   // A large intraday move from a normally opening price is not by itself a split.
   const splitLike=absGap>=Math.log(1.12)&&[1.2,1.25,4/3,1.5,5/3,2,2.5,3,4,5,10].some(r=>
    Math.abs(absGap-Math.log(r))<=.018);
   const suspect=splitLike||absGap>=Math.log(1.4)||Math.abs(Math.log(terminal))>=Math.log(1.6);
   events.push({date:b.date,openGap:gap-1,closeMove:terminal-1,suspect});
   if(suspect)cut=i+1;
  }
  if(!events.length)return null;
  // Never bridge a possible split or exceptional gap. The normal indicator
  // initialization minimum remains 60 completed sessions.
  const suffix=cut?bars.slice(cut):bars;
  const retained=events.filter(e=>e.date>=suffix[0]?.date);
  const result={bars:null,excluded:cut,events,retained,firstSession:suffix[0]?.date};
  if(suffix.length>=60){
   const check=E.historyProblem(suffix,now,ticker,feed,provenance);
   if(!check||(check==='Large price discontinuity requires independent adjustment verification.'&&retained.length&&!retained.some(e=>e.suspect))){
    result.bars=cut&&immutable?Object.freeze(suffix):suffix;
   }
  }
  if(immutable&&!provenance)recentHistoryCache.set(bars,{last,ticker,feed,provenance,result});
  return result;
 }
 function eventDescription(e){return e.date+' (open '+(e.openGap*100).toFixed(1)+'%, close '+(e.closeMove*100).toFixed(1)+'%)';}
 function technicalSnapshot({ticker='',company='',bars=[],quote,historySource='',warnings=[],inputs={},fetchedAt=null,provenance=null,includeBacktest=true}={},now=Date.now(),value=activePolicy,baseOnly=false){
  const policy=checkedPolicy(value);
  const dte=Number.isInteger(inputs.dte)&&inputs.dte>=1&&inputs.dte<=90?inputs.dte:null;
  const feed=String(historySource).match(/Alpaca (IEX|SIP)\b/i)?.[1]?.toUpperCase();
  const originalBars=bars,problem=E.historyProblem(bars,now,ticker,feed,provenance);
  const review=structuralHistoryReview(bars,now,ticker,feed,provenance,problem);
  const fallback=review?.bars?review:null;
  if(fallback)bars=fallback.bars;
  else if(problem)bars=[];
  // Derive indicators from the validated rows in this execution context.
  // Never trust a caller-supplied indicator object from another symbol or basis.
  const immutable=Object.isFrozen(bars)&&bars.every(Object.isFrozen);
  const week=E.weekKey(new Date(now).toISOString().slice(0,10)),memo=immutable?verifiedIndicators.get(bars):null;
  const ind=memo?.week===week?memo.ind:E.indicators(bars,now);
  if(immutable&&memo?.week!==week)verifiedIndicators.set(bars,{week,ind});
  quote=E.regularQuote(quote,ticker,now);
  const quality=E.assessQuality({ticker,bars,ind,quote,historySource,warnings},now),tech=quality.technical;
  const age=now-Date.parse(quote?.asOf),live=!!quote;
  const historyOK=(!problem||!!fallback)&&ind.quality?.ok&&num(ind.price)&&ind.price>0&&num(ind.atr)&&ind.atr>0;
  const basisOK=live&&historyOK&&num(quote.previousClose)&&quote.previousClose>0&&Math.abs(quote.previousClose-ind.price)<=Math.max(.02,ind.price*.015)&&Math.abs(quote.price-ind.price)<=3*ind.atr;
  const spot=historyOK?(basisOK?quote.price:ind.price):null;
  const {levels,pool:zonePool}=historyOK?E.structuralMap(ind,bars,spot,now):{levels:{},pool:{}};
  const v=historyOK?(immutable&&verifiedVolatility.get(bars)||volProfile(bars)):null;
  if(immutable&&v)verifiedVolatility.set(bars,v);
  const status=!ticker?'Unavailable':!historyOK?'Poor':!!fallback||!basisOK||!provenance||age>60000||feed==='IEX'||tech.status!=='Good'||!levels.support?.length||!levels.resistance?.length||v?.ratio>2?'Limited':'Good';
  const reason=!ticker?'Select a stock.':!historyOK?(review?.events.length?'History withheld: possible split or exceptional gap '+eventDescription(review.events.filter(e=>e.suspect).at(-1)||review.events.at(-1))+'; fewer than 60 usable sessions or basis unresolved.':problem||'Insufficient validated completed Alpaca history.'):fallback?(fallback.retained.length?`Provisional technical data: ${fallback.retained.length} large move(s) not independently verified; ${bars.length} sessions used. Latest: ${eventDescription(fallback.retained.at(-1))}.${fallback.excluded?' '+fallback.excluded+' earlier rows excluded.':''}`:`Limited history: ${bars.length} completed sessions since ${fallback.firstSession}; ${fallback.excluded} earlier rows excluded after an unverified price discontinuity.`):!basisOK?'Historical close basis only; fresh consistent Finnhub price not established.':`Finnhub price / Alpaca ${feed} completed history; prior-close consistency passed.`;
  const liveHorizon=dte&&basisOK&&!fallback?E.expiryHorizon(now,dte):null;
  const closeHorizon=dte&&!basisOK&&historyOK&&!problem&&!fallback?E.completedStrikeHorizon(now,dte,bars.at(-1)?.date):null;
  const candidateHorizon=liveHorizon||closeHorizon;
  const horizon=candidateHorizon&&(inputs.expiration===undefined||inputs.expiration===candidateHorizon.expirationDate)?candidateHorizon:null;
  const quantitative=horizon?E.distribution(spot,v,closeHorizon?.modelDays??dte):null;
  const strikeBasis=quantitative?(closeHorizon?'completed-close':'live'):null;
  const relevance=quantitative?Object.fromEntries(['support','resistance'].map(side=>[side,(levels[side]||[]).map(z=>({tier:z.tier,distance:z.distance,expectedMoveRatio:z.distance/quantitative.expectedMove,withinBoundary:side==='support'?z.high>=quantitative.lower:z.low<=quantitative.upper,score:z.strength+3*Math.exp(-(bars.length-1-z.last)/Math.max(10,Math.min(90,dte*2)))-5*z.distance/quantitative.expectedMove})).sort((a,b)=>b.score-a.score).map((z,i)=>({...z,rank:i+1}))])):null;
  const diagnostics=historyOK?[`History: ${bars.length} completed sessions; ${fallback?.retained.length?'large moves provisional':'basic integrity checks passed'}.`,
   fallback?(fallback.retained.length?'Large market moves retained for descriptive technical analysis only; split adjustment not independently certified.':'Recent segment passed the strict history contract; earlier price basis remains unverified.'):provenance?'Split basis matched.':'Price basis screened for discontinuities. No independent split certificate.',
   feed==='IEX'?'IEX volume and price extremes may differ from consolidated data; cross-feed OHLC accuracy unverified.':'SIP history; independent OHLC accuracy unverified.',basisOK?`Prior-close difference: ${(Math.abs(quote.previousClose-ind.price)/ind.price*100).toFixed(3)}%; quote age ${Math.round(age/1000)}s.`:'Live quote basis not verified.',v?.ratio>1.5?'Volatility windows disagree materially; range is regime-sensitive.':'Volatility estimates are historical, not forward-calibrated.',ind.weeklyTrend!=='unknown'&&ind.trend!==ind.weeklyTrend?'Daily and weekly trend measures disagree; directional evidence is mixed.':'Trend measures are descriptive, not forecasts.']:[];
  const horizonReason=!dte?'Expiration analysis disabled; enter 1–90 calendar days.':fallback?'Expiration estimates withheld on limited or provisional history.':basisOK&&!horizon?'No verified exchange session on the selected date.':!quantitative?'Expiration analysis unavailable: valid expiration, volatility and fresh consistent regular-session price or latest completed close required.':strikeBasis==='completed-close'?'Historical-volatility reference from the latest completed close; not a live price or probability guarantee.':'Historical-volatility estimate, not implied volatility or a probability guarantee.';
  const metrics={};for(const k of ['rsi','atr','macd','signal','sma20','sma50','sma200','ema20','vol','price'])metrics[k]=historyOK&&num(ind[k])?ind[k]:null;metrics.trend=historyOK?ind.trend:null;metrics.weeklyTrend=historyOK?ind.weeklyTrend:null;metrics.trendContext=historyOK?trendContext(ind,bars,spot):null;metrics.vol=v?.baseline??null;metrics.support=levels.support?.[0]?.value??null;metrics.resistance=levels.resistance?.[0]?.value??null;
  const snapshot={matched:!!ticker,ticker,company,inputs:{dte},horizon,strikeBasis,
   ranges:{immediate:E.bracket(levels,spot,'Immediate'),intermediate:E.bracket(levels,spot,'Intermediate')},
   quote:basisOK?quote:null,spot,priceBasis:basisOK?'Live Finnhub price':'Completed daily close',reason,quantitative,relevance,canEvaluate:!!quantitative,historyFallback:fallback?{sessions:bars.length,excluded:fallback.excluded,firstSession:fallback.firstSession}:null,historyReview:review?.events??null,quality:{status,technical:{status,reasons:[reason,...diagnostics,...tech.reasons]},options:{status:!dte?'Unavailable':quantitative?'Limited':'Poor',reasons:[horizonReason]}},technical:{metrics,historySource,structuralLevels:{support:levels.support?.[0],resistance:levels.resistance?.[0]},rankedLevels:levels,dynamicReferences:historyOK?dynamicReferences(ind,bars,spot,levels):{},volatility:v?.baseline??null,volatilityMethod:v?'Adaptive variance blend of available 10/20/30/60-session sample volatility and EWMA (lambda .94); sqrt(252) annualization':null,volatilityProfile:v,volatilityRatio:v?.ratio??null,relativeVolume:historyOK&&bars.slice(-21,-1).length===20?(()=>{const avg=mean(bars.slice(-21,-1).map(b=>b.volume));return avg>0&&num(bars.at(-1).volume)?bars.at(-1).volume/avg:null;})():null,backtest:includeBacktest&&historyOK&&!fallback?.retained.length?historicalCheck(ind,bars,policy.params.cluster,policy):null},fetchedAt};
  // Only compact, selected strike rows cross the worker boundary.
  snapshot.strikes=E.strikeCandidates(snapshot,dte?zonePool:null);
  if(baseOnly)return snapshot; // Strict suffix needs only the analytical result.
  // Keep all original analytical and Phase 4 presentation fields unchanged.
  // Phase 5 supplements are separate, display-only fields.
  if(historyOK&&!fallback){
   snapshot.displayLevels=displayStructuralRecovery(ind,bars,spot,levels);
   expandedReferenceDisplay(snapshot,ind,bars,spot,snapshot.displayLevels);
  }else if(historyOK&&fallback&&problem==='Large price discontinuity requires independent adjustment verification.'&&review.events.length){
   // Do not certify the unverified move. Exclude it and ALL earlier rows from
   // the supplementary calculation. 61 sessions supply all 60 return windows.
   // structuralHistoryReview has already checked every original row's identity.
   const lastUnverified=review.events.at(-1).date,index=originalBars.findIndex(b=>b.date===lastUnverified);
   let recent=review.strictRecent??(index>0?originalBars.slice(index+1):[]);
   // The existing review memo is only reused with immutable matching history.
   if(!review.strictRecent&&Object.isFrozen(originalBars)&&originalBars.every(Object.isFrozen))review.strictRecent=recent=Object.freeze(recent);
   if(recent.length>=61&&!E.historyProblem(recent,now,ticker,feed,provenance)){
    const recentSnapshot=technicalSnapshot({ticker,bars:recent,quote,historySource,inputs,provenance,warnings,fetchedAt,includeBacktest:false},now,policy,true);
    // Both views must share the exact price basis. A strict suffix never enters
    // this branch recursively, because its history passed the original gate.
    if(!recentSnapshot.historyFallback&&recentSnapshot.spot===spot&&recentSnapshot.priceBasis===snapshot.priceBasis){
     expandedReferenceDisplay(snapshot,{atr:recentSnapshot.technical.metrics.atr},recent,spot,levels);
     if(dte&&!snapshot.canEvaluate&&recentSnapshot.canEvaluate&&recentSnapshot.horizon){
      snapshot.strikeRecovery={sessions:recent.length,excluded:index+1,firstSession:recent[0].date,lastUnverified,
       quote:recentSnapshot.quote,spot:recentSnapshot.spot,priceBasis:recentSnapshot.priceBasis,
       horizon:recentSnapshot.horizon,strikeBasis:recentSnapshot.strikeBasis,strikes:recentSnapshot.strikes};
     }
    }
   }
  }
  return snapshot;
 }
 E.technicalSnapshot=(input,now,value)=>technicalSnapshot(input,now,value);

 E.rangeMarkers=function(r,side){if(!r||![r.low,r.high].every(num)||r.low<=0||r.high<r.low)return null;return{conservative:side==='put'?r.low:r.high,middle:(r.low+r.high)/2,aggressive:side==='put'?r.high:r.low};};

})(globalThis.DPV9);

/* Pure wheel price references. No chain, premium or assignment assumptions. */
(function(E){'use strict';
function dpStrikeCandidates(s,poolBySide=null){
 const empty=reason=>({put:[null,null,null],call:[null,null,null],reason});
 const valid=n=>Number.isFinite(n)&&n>0;
 const spot=s?.spot,atr=s?.technical?.metrics?.atr,dte=s?.inputs?.dte;
 if(!s?.matched||!valid(spot)||!valid(atr)||!['Good','Limited'].includes(s.quality?.status))return empty('Insufficient validated price or historical data.');
 const move=s.quantitative?.expectedMove;
 const completed=s.strikeBasis==='completed-close'&&s.canEvaluate===true&&Number.isInteger(s.horizon?.modelDays)&&s.horizon.modelDays>=1&&s.horizon.modelDays<=90;
 if(dte&&((!s.quote&&!completed)||!valid(move)))return empty('Expiration estimates unavailable; clear DTE for structural levels.');
 const buffer=Math.max(.15*atr,dte?.10*move:0);
 const ranked=Number.isInteger(dte)&&dte>=1&&dte<=90;
 const get=side=>{
  const put=side==='support',direction=put?-1:1,zones=poolBySide?.[side]||s.technical.rankedLevels?.[side]||[];
  const strict=[],secondary=[];
  const round=n=>(put?Math.floor(n*100+1e-8):Math.ceil(n*100-1e-8))/100;
  for(const z of zones){
   if(z.evidence?.match!=='matched'||!valid(z.low)||!valid(z.high)||z.low>z.high||(put?z.high>=spot:z.low<=spot))continue;
   const primary=['confirmed','retested','tentative'].includes(z.kind)&&!(z.kind==='tentative'&&z.levelType==='role-reversal');
   const fallback=z.kind==='candidate'&&z.levelType==='role-reversal'&&!!z.evidence.breakoutDate;
   if(!primary&&!fallback)continue;
   const edge=put?z.low:z.high,price=round(edge+direction*buffer),distance=direction*(price-spot);
   if(!valid(price)||!valid(distance)||(dte&&!ranked&&distance<.5*move))continue;
   const item={price,pct:(price/spot-1)*100,edge,low:z.low,high:z.high,tier:z.tier,kind:z.kind,strength:Number.isFinite(z.strength)?z.strength:0,stage:primary&&(!ranked||z.kind!=='tentative')?1:2};
   if(ranked&&distance<.5*move)item.insideHalfMove=true;
   (primary?strict:secondary).push(item);
  }
  const byDistance=(a,b)=>Math.abs(a.pct)-Math.abs(b.pct);
  const byEvidence=(a,b)=>a.stage-b.stage||b.strength-a.strength||byDistance(a,b);
  const distinct=rows=>{const map=new Map();for(const x of rows.sort(byEvidence))if(!map.has(x.price))map.set(x.price,x);return [...map.values()].sort(byDistance);};
  const primary=distinct(strict);
  const pool=primary.length>=3?primary:distinct([...primary,...secondary]);
  if(ranked){
   // DTE relevance bands are expected-move heuristics, NOT calibrated
   // probability constraints. Keep matched structure first within each band.
   // Preserve the existing volatility targets and outward cent rounding.
   const targets=[1.5,1,.5],bands=[[1.15,2.1],[.75,1.35],[.35,.85]];
   const minGap=Math.max(.01,.1*atr,.1*move),dist=x=>direction*(x.price-spot);
   const structural=distinct([...primary,...secondary]);
   const estimates=targets.map(multiplier=>{
    const price=round(spot+direction*move*multiplier);
    return {price,pct:(price/spot-1)*100,kind:'volatility-estimate',tier:'Historical volatility target',stage:4,multiplier};
   }).filter(x=>valid(x.price)&&valid(dist(x)));
   const options=distinct([...structural,...estimates].map(x=>({...x,strength:x.strength??0})));
   const eligible=(x,i)=>{const ratio=dist(x)/move;return ratio>=bands[i][0]-1e-8&&ratio<=bands[i][1]+.01/move+1e-8;};
   const perTier=bands.map((_,i)=>options.filter(x=>eligible(x,i)));
   // Prefer confirmed evidence in bounds, then separated coverage and
   // proximity to the existing risk targets. Never fabricate
   // a structural level or force an ineligible price to fill an empty slot.
   let best=[null,null,null],bestScore=null;
   const better=(a,b)=>{if(!b)return true;for(let i=0;i<a.length;i++)if(Math.abs(a[i]-b[i])>1e-9)return a[i]>b[i];return false;};
   const visit=(i,selected,lastDistance)=>{
    if(i===3){
     const filled=selected.filter(Boolean);
     const score=[filled.filter(x=>x.stage===1).length,filled.length,filled.filter(x=>x.stage<=2).length,
      -filled.filter(x=>x.stage<=2&&x.insideHalfMove).length,
      -selected.reduce((n,x,j)=>n+(x?Math.abs(dist(x)/move-targets[j]):0),0),filled.reduce((n,x)=>n+(x.strength||0),0)];
     if(better(score,bestScore)){bestScore=score;best=selected.slice();}return;
    }
    visit(i+1,[...selected,null],lastDistance);
    for(const x of perTier[i]){
     const distance=dist(x);
     if(distance<=lastDistance-minGap+1e-8)visit(i+1,[...selected,x],distance);
    }
   };
   visit(0,[],Infinity);return best;
  }
  // No expiration: retain the original structural-only behavior.
  if(!pool.length)return [null,null,null];
  if(pool.length===1){
   const x=pool[0],distance=Math.abs(x.price-spot),far=distance>=Math.max(3*atr,dte?2*move:0);
   return x.tier==='Major structural'||far?[x,null,null]:x.tier==='Immediate'?[null,null,x]:[null,x,null];
  }
  const near=pool[0],far=pool.at(-1);
  if(pool.length>=3){
   const inner=pool.slice(1,-1).sort(byEvidence);
   return [far,inner[0],near];
  }
  const midpoint=round((near.price+far.price)/2),minGap=Math.max(.01,.1*atr);
  const estimate=valid(midpoint)&&Math.abs(midpoint-near.price)>=minGap&&Math.abs(midpoint-far.price)>=minGap&&(!dte||Math.abs(midpoint-spot)>=.5*move)
   ?{price:midpoint,pct:(midpoint/spot-1)*100,kind:'estimated',tier:'Interpolated target',stage:3,anchors:[near.price,far.price]}:null;
  return [far,estimate,near];
 };
 return {put:get('support'),call:get('resistance'),reason:(s.quote?'Validated quote':'Historical close only')+' · '+(dte?dte+'D historical volatility '+(ranked?'ranking (puts and calls)':'filter'):'Structural levels only')+(s.quality.status==='Limited'?' · Limited data':'')};
}
E.strikeCandidates=dpStrikeCandidates;
})(globalThis.DPV9);

};
modules["/dpv52-tai/tai/rules.cjs"]=(require,module,exports,__dirname)=>{
'use strict';
// Deterministic descriptive tree. Never produces a calibrated probability or numerically summed sentiment.
const dir=x=>x==='up'||x==='down',contra=(a,b)=>dir(a)&&dir(b)&&a!==b;
const neutralVolume={status:'unavailable',direction:'unavailable',confirmation:'unavailable'};
const qual=(code,reason)=>({code,reason});
function confirmed(v,d){return v?.direction===d && (['confirmed','supports','confirming','breakout-confirmed','breakdown-confirmed',d==='up'?'confirms-up':'confirms-down'].includes(v.confirmation)||v.confirmation?.supports===true);}
function compose({date,trend={},momentum={},volatility={},volume=neutralVolume,structure=null,warnings=[]}){
 const td=trend.direction??'unavailable',md=momentum.direction??'unavailable',sd=trend.shortTerm??'unavailable',ld=trend.longTerm??'unavailable',wd=trend.confirmedWeekly??'unavailable';
 const conflict=[], rationale=[], info=[];
 const stress=volatility.status==='ok'&&volatility.state==='volatile';
 const expansion=volatility.status==='ok'&&['expanding','volatile'].includes(volatility.state);
 const compression=volatility.status==='ok'&&volatility.state==='compressed';
 const above=Number.isFinite(momentum.rsi)&&momentum.rsi>70,below=Number.isFinite(momentum.rsi)&&momentum.rsi<30;
 const disagreement=contra(td,md)||contra(sd,ld)||contra(sd,wd)||trend.sustainability==='conflicted'||momentum.state==='conflicting';
 if(contra(sd,ld)) conflict.push(qual('daily-horizons-diverge','Short- and long-horizon price trend disagree.'));
 if(contra(sd,wd)) conflict.push(qual('daily-weekly-conflict','Completed weeks do not support the short-term trend.'));
 if(contra(td,md)||momentum.state==='conflicting') conflict.push(qual('momentum-conflicts','Momentum is not confirming the established trend.'));
 if(volatility.status!=='ok') info.push(qual('volatility-unavailable','Not enough verified volatility history; no risk conclusion is inferred from it.'));
 if(volume.status==='unavailable'||volume.status==='missing') info.push(qual('volume-unavailable','No valid trailing volume comparison; no volume penalty or confirmation is imputed.'));
 const volDirection=confirmed(volume,'up')?'up':confirmed(volume,'down')?'down':null;
 if(volDirection&&contra(volDirection,td))conflict.push(qual('volume-conflict','Directional volume confirmation is against the prevailing trend.'));
 let underlying='unavailable';
 const hasTrend=td!=='unavailable'||sd!=='unavailable'||ld!=='unavailable';
 if(hasTrend){
  if(disagreement||volDirection&&contra(volDirection,td)) {
   underlying='transitioning';rationale.push(qual('confirmation-diverges','Existing trend and independent confirmation have separated; prioritize conflicting evidence.'));
  } else if(dir(td)&&trend.strength==='strong'&&trend.sustainability==='supported'&&(wd===td||ld===td)){
   underlying='trending';rationale.push(qual('trend-established','Established direction has stronger ADX context, aligned long or completed weekly trend, and supported momentum.'));
  } else if(trend.strength==='weak'&&!expansion&&(!dir(td)||compression)){
   underlying='ranging';rationale.push(qual('weak-direction','Weak trend context, no confirmed expansion, and either no prevailing direction or confirmed compression.'));
  } else {
   underlying='transitioning';rationale.push(qual('confirmation-incomplete','The evidence has not confirmed either a persistent trend or a settled range.'));
  }
 }
 const primary=stress?'volatile':underlying;
 if(stress) rationale.push(qual('volatility-overlay','Current range or return variability is unusually elevated versus its trailing spread; direction remains separate.'));
 if(compression) rationale.push(qual('compressed-not-directional','Compression is not a directional forecast; wait for same-direction evidence.'));
 if(above||below){
   const same=above?'up':'down';
   const txt=td===same&&trend.strength==='strong'&&md===same
      ?'Extreme RSI agrees with a strong trend and aligned momentum; not a reversal signal.'
      : 'Extreme RSI is stretch, not a reversal. Reversal requires deteriorating follow-through plus opposed structural or volume evidence.';
   rationale.push(qual('rsi-stretch-context',txt));
 }
 const risks={call:{elevation:'balanced',codes:[],notes:[]},put:{elevation:'balanced',codes:[],notes:[]}};
 const set=(side,code,note)=>{
  if(!risks[side].codes.includes(code)){risks[side].codes.push(code); risks[side].notes.push(note);}
  risks[side].elevation='elevated';
 };
 const key=d=>d==='up'?'call':'put';
 if(!hasTrend){
    risks.call.elevation=stress?'elevated':'unavailable';risks.put.elevation=stress?'elevated':'unavailable';
 }
 if(stress) ['call','put'].forEach(side=>set(side,'two-sided-volatile','Wide underlying variability increases two-sided risk; the direction is not implied.'));
 const levels=structure?.levels;
 function flags(side){
   if(!Array.isArray(levels?.[side]))return [];
   // Use the structured alert emitted by an audited geometry module, not unparsed narrative.
   return levels[side].filter(l=>l&&(['confirmed-break','breakout-confirmed','breakdown-confirmed'].includes(l.status??l.interpretation)||l.quality==='failed-retest'&&l.path?.lastBreach===date));
 }
 const brokenUp=flags('resistance').length>0,brokenDown=flags('support').length>0;
 const potential=(d,broken)=>{
   if(td===d&&md===d&&trend.strength==='strong'&&momentum.state==='accelerating'&&(expansion||confirmed(volume,d)||broken))
     set(key(d),'trend-continuation-adverse',d==='up'?'Increasing upside momentum threatens covered-call headroom.':'Increasing downside momentum threatens cash-secured-put distance.');
   if((broken||volatility.bandPosition==='above-upper'&&d==='up'||volatility.bandPosition==='below-lower'&&d==='down') && (confirmed(volume,d)||md===d&&expansion))
     set(key(d),d==='up'?'upside-breakout-evidence':'downside-breakdown-evidence','Price path evidence aligns with either directional volume or expanding momentum.');
 };
 potential('up',brokenUp);potential('down',brokenDown);
 if(dir(td)&&(momentum.state==='deteriorating'||momentum.state==='conflicting')){
   const rev=td==='up'?'down':'up',structureBreak=rev==='up'?brokenUp:brokenDown;
   if(structureBreak||confirmed(volume,rev))set(key(rev),'reversal-evidence','Trend follow-through deteriorated and opposite structural or directional volume evidence is present; not a confirmed reversal probability.');
   else info.push(qual('deterioration-without-confirmation','Momentum deteriorated; no contradictory structural/volume confirmation to label a reversal threat.'));
 }
 return {date,regime:{primary,underlying,trend:td,qualifiers:rationale.map(x=>x.code)},trend,momentum,volatility,volume,directionalRisk:risks,conflicts:conflict,warnings:[...warnings,...info],rationale,
  probabilityPolicy:'These are technical judgments, not terminal OTM, risk-neutral probabilities, assignment or stored brokerage data.'};
}
module.exports={compose};

};
modules["/dpv52-tai/tai/engine.cjs"]=(require,module,exports,__dirname)=>{
'use strict';
const fs=require('node:fs'), path=require('node:path'),crypto=require('node:crypto');
const P=path.resolve(__dirname,'../comparator/prior'),M=path.join(__dirname,'modules');
const pin='ef88586b7bc8689f46bdd9f9b69ae4ed32d56a82',DAY=864e5;
const C=global.dpExchange=require(path.join(P,'frozen/assets/js/exchange-calendar.js')),E=require(path.join(P,'frozen/v9-engine-refactor.js'));
const {computeTechnicalSeries}=require(path.join(P,'candidates/technical-v2.cjs')), {compose}=require('./rules.cjs');
const standardSession=new Map(), prevSession=new Map();
const targets=[.65,.70,.75,.80],finite=Number.isFinite;
function asDate(s){
 if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s)||s<'2023')throw Error('Only verified calendar-supported session dates can be considered.');
 const d=Date.parse(s+'T00:00:00Z');if(!finite(d)||new Date(d).toISOString().slice(0,10)!==s)throw Error('Invalid ISO market date');return d;
}
function validate(s,dated=false){
 const tm=asDate(s.issue);if(!/^[A-Z][A-Z0-9.-]{0,12}$/.test(s.ticker??'')||s.adjustment!=='split'||(dated?s.feed!=='sip':!['sip','iex'].includes(s.feed))||s.atCompletedClose!==true||!C.session(s.issue))throw Error('A declared completed close, matching symbol identity, split-consistent verified provider series and real exchange date are required.');
 const bars=s.bars;
 if(!Array.isArray(bars)||!bars.length||bars.at(-1)?.date!==s.issue)throw Error('Only bars through the completed issue close are allowed');
 bars.forEach((b,i)=>{
  asDate(b?.date);if(i&&b.date<=bars[i-1].date||b.date>s.issue||!C.session(b.date)||b.complete===false||b.completed===false||b.isComplete===false)throw Error('Future, unordered or incomplete market history');
  if(b.ticker!==undefined&&b.ticker!==s.ticker||b.feed!==undefined&&b.feed!==s.feed||b.adjustment!==undefined&&b.adjustment!==s.adjustment)throw Error('Mixed symbol/feed/price basis');
  if(![b.open,b.high,b.low,b.close].every(x=>finite(x)&&x>0)||b.low>Math.min(b.open,b.close)||b.high<Math.max(b.open,b.close)||b.volume!=null&&(!finite(b.volume)||b.volume<0))throw Error('Invalid completed OHLCV history');
 });
 if(!dated)return null;
 const e=asDate(s.expiry),h=(e-tm)/DAY;if(![4,7].includes(h)||!C.session(s.expiry))throw Error('Only exact 4/7 DTE weekly equity expiry sessions are supported');
 for(let t=e+DAY,wd=new Date(t).getUTCDay();wd>=1&&wd<=5;t+=DAY,wd=new Date(t).getUTCDay()){
    if(C.session(new Date(t).toISOString().slice(0,10)))throw Error('Expiry must be the week’s last exchange session');
 }
 return h;
}
function packageNames(){return {trend:require('./modules/trend.cjs').trend,volatility:require('./modules/vol.cjs').volatility, volume:require('./modules/volume.cjs').volume,volumeCalendar:require('./modules/volume.cjs').calendarOptions,structure:require('./modules/structure.cjs').analyzeStructure,strike:require('./modules/strike-integration.cjs').selectStrike};}
function volumeOptions(ctx) {
 const native=ctx.volumeCalendar(C);
 return {sessionMeta(d){if(!standardSession.has(d))standardSession.set(d,native.sessionMeta(d));return standardSession.get(d);},
  previousSession(d){if(!prevSession.has(d))prevSession.set(d,native.previousSession(d));return prevSession.get(d);}};
}
function technicalFrom({ticker,issue},bars,states,map,atr,volContext=null){
 const ctx=packageNames(),t=ctx.trend(states),v=ctx.volatility(states,{asOfDate:issue}),flow=volContext??ctx.volume(states,bars,{asOf:issue,...volumeOptions(ctx)}),vol=Array.isArray(flow)?flow.at(-1):flow;
 const view={date:issue,trend:t?.trend??{},momentum:t?.momentum??{},volatility:v,volume:vol??{},warnings:t?.warnings??[]};
 const provisional=compose(view);
 const shared=states.at(-1), av=Array.isArray(vol?.avwap)?vol.avwap:[];
 const structuralInput={...shared,relativeVolume20:vol?.status==='available'?vol.relativeVolume:null,
   dynamicLevels:shared.dynamicLevels.filter(z=>!z.source.startsWith('avwap')||av.some(a=>a.source===z.source&&a.anchorDate===z.anchorDate&&a.confirmationDate===z.confirmationDate&&a.status==='daily-proxy'))};
 const structure=ctx.structure({bars,technical:structuralInput,marketMap:map,atr,context:{...provisional,spot:bars.at(-1).close}});
 const technical={...compose({...view,structure}),atr14:atr};
 return {status:'ok',ticker,issue,spot:bars.at(-1).close,technical,structure,baselineGeometry:map.levels,indicatorEvidence:t?.evidence??[]};
}
function prepare(s,dated=false){
 const h=validate(s,dated),now=C.closeTime(s.issue)+60000,b=s.bars.slice(-750),source='Alpaca '+s.feed.toUpperCase()+' daily',reason=E.historyProblem(b,now,s.ticker,s.feed.toUpperCase(),null);
 const base={schema:'dp-tai-v1-offline',ticker:s.ticker,issue:s.issue,source:'completed split-SIP daily OHLC, retrospective',liveApproved:false,frozenProduction:pin};
 if(reason)return {base:{...base,status:'withheld',reason},h};
 const ind=E.indicators(b,now);
 if(!ind.quality?.ok||!(ind.atr>0)||ind.price!==b.at(-1).close)return {base:{...base,status:'withheld',reason:'Frozen price/history/ATR integrity gate withheld the reference'},h};
 // Shared states and volume context use one admitted prefix only. No agent can consume an expiry bar here.
 const states=computeTechnicalSeries(b,{asOfDate:s.issue}),map=E.structuralMap(ind,b,ind.price,now);
 return {base,b,h,states,map,atr:ind.atr,now,source};
}
function analyzeTechnical(s){
 const c=prepare(s);
 if(c.base.status)return c.base;
 return {...c.base,...technicalFrom(s,c.b,c.states,c.map,c.atr)};
}
const sideSign=s=>s==='call'?1:-1;
function checkedQuant(o,side,stamp){
 if(!o||typeof o!=='object'||o.ticker!==stamp.ticker||o.issue!==stamp.issue||o.expiry!==stamp.expiry||o.dte!==stamp.dte||o.spot!==stamp.spot||o.side!==side||o.source!=='prior-owner-review-rolling-control')throw Error('Quantitative reference does not match this symbol, issue, basis, side and horizon');
 if(o.lastMaturedExpiry==null||asDate(o.lastMaturedExpiry)>=asDate(stamp.issue))throw Error('Quantitative training expiry is unmatured or unsupported');
 if(!Array.isArray(o.candidates)||!o.candidates.length)throw Error('Empty candidate set must be withheld, not accepted');
 const sign=sideSign(side),seen=new Map;
 for(const r of o.candidates){
   if(!r||![r.strike,r.p_terminal_otm,r.p_touch].every(finite)||r.strike<=0||sign*(r.strike-stamp.spot)<=0||r.p_terminal_otm<=0||r.p_terminal_otm>=1||r.p_touch<0||r.p_touch>1||r.p_touch+r.p_terminal_otm<1-1e-10)throw Error('Invalid frozen strike geometry or probabilities');
   if(seen.has(r.strike)&& (seen.get(r.strike).p_terminal_otm!==r.p_terminal_otm ||seen.get(r.strike).p_touch!==r.p_touch))throw Error('Mismatched duplicate quantitative strike');
   seen.set(r.strike,r);
 }
 const ordered=Array.from(seen.values()).sort((a,b)=>sign*(a.strike-b.strike));
 if(ordered.some((x,i)=>i>0&&(x.p_terminal_otm<ordered[i-1].p_terminal_otm-1e-10||x.p_touch>ordered[i-1].p_touch+1e-10)))throw Error('Nonmonotone quantitative reference strike ladder');
 return Object.freeze(ordered.map(r=>Object.freeze({strike:r.strike,p_terminal_otm:r.p_terminal_otm,p_touch:r.p_touch,distance_pct:100*sign*(r.strike/stamp.spot-1),asOf:stamp.issue,contractVerified:false})));
}
function asBarriers(s,issue,spot){
 if(!s||s.status!=='available'||s.asOfDate!==issue)return [];
 return ['support','resistance'].flatMap(side=>(s.levels?.[side]??[]).flatMap(z=>{
   if(!z||!['confirmed-role-reversal','repeated-rejections','corroborated-retest'].includes(z.quality)||
       z.observedAt!==issue||!z.path?.lastRejection||z.path.lastRejection>issue||
       z.path.pendingReaction||z.path.lastBreach&&z.path.lastBreach>=z.path.lastRejection||
       ![z.low,z.high].every(finite)||z.low<=0||z.high<z.low||
       (side==='support'?z.high>=spot:z.low<=spot))return [];
   return [{side,lower:z.low,upper:z.high,quality:'confirmed',status:'intact',asOf:issue,source:z.id??'unchanged-v51-level-reviewed-context'}];
 }));
}
function evaluate(s){
 const c=prepare(s,true),head={...c.base,dte:c.h,expiry:s.expiry};
 if(c.base.status)return head;
 const value=technicalFrom(s,c.b,c.states,c.map,c.atr),spot=value.spot;
 const raw=E.technicalSnapshot({ticker:s.ticker,bars:c.b,quote:null,historySource:c.source,inputs:{dte:c.h,expiration:s.expiry},includeBacktest:false},c.now);
 const native=Object.fromEntries(['call','put'].map(side=>[side,(raw.strikes?.[side]??[]).map(r=>r?.price??null)]));
 const result={...head,...value,native,productionHorizon:raw.horizon,
   quantitativeProvenance:'Copied, never estimated by Technical Analysis Intelligence. Native production price tiers do not carry calibrated probabilities.',
   strike:{status:'withheld',reason:'Exact, matched, matured offline calibration receipts were not supplied'}};
 if(!raw.canEvaluate||raw.horizon?.expirationDate!==s.expiry||!s.quantitativeBySide)return result;
 const stamp={ticker:s.ticker,issue:s.issue,expiry:s.expiry,dte:c.h,spot},ctx=packageNames(),barriers=asBarriers(value.structure,s.issue,spot);
 result.strike={status:'research-only',bySide:{},barriers};
 for(const side of ['call','put']){
  const o=s.quantitativeBySide[side];
  if(o==null){result.strike.bySide[side]=[];continue;}
  const quantitative=checkedQuant(o,side,stamp);
  result.strike.bySide[side]=targets.map(target=>{
    const input={side,dte:c.h,target,spot,issueDate:s.issue,quantitative,technical:value.technical,barriers};
    return {target,observation:ctx.strike({...input,mode:'observe'}),experimental:ctx.strike({...input,mode:'experimental'})};
  });
 }
 return result;
}
if(require.main===module){try{const s=JSON.parse(fs.readFileSync(process.argv[2]||0,'utf8'));process.stdout.write(JSON.stringify(s.expiry?evaluate(s):analyzeTechnical(s))+'\n');}catch(e){process.stderr.write(e.message+'\n');process.exitCode=1;}}
module.exports={analyzeTechnical,evaluate,technicalFrom,validate,checkedQuant,asBarriers,packageNames,volumeOptions};

};
modules["/dpv52-tai/tai/modules/volume.cjs"]=(require,module,exports,__dirname)=>{
'use strict';
/** Offline completed-day volume interpretation. Not an independently calibrated statistic. */
const VALID_DATE=/^\d{4}-\d{2}-\d{2}$/;
const LEVEL_THRESHOLDS=Object.freeze({previousSessions:20,expanded:1.50,contracted:0.75,upCloseLocation:0.70,downCloseLocation:0.30});
const validDay=d=>typeof d==='string'&&VALID_DATE.test(d)&&Number.isFinite(Date.parse(d+'T00:00:00Z'))&&new Date(d+'T00:00:00Z').toISOString().slice(0,10)===d;
const finite=Number.isFinite;
const pos=x=>finite(x)&&x>0;
function validate(b,last){
 if(!b||!validDay(b.date)||last&&b.date<=last||b.complete===false||b.completed===false||b.isComplete===false)
  throw Error('expected sorted and unique completed pre-cutoff daily bars');
 if(![b.open,b.high,b.low,b.close].every(pos)||b.high<Math.max(b.open,b.close)||b.low>Math.min(b.open,b.close))
  throw Error('invalid positive OHLC day');
 if(b.volume!=null&&(!finite(b.volume)||b.volume<0))throw Error('invalid daily volume');
}
function labelDirection(b,previous){
 const range=b.high-b.low;
 if(!previous||!(range>0))return {trend:'unavailable',loc:null};
 const loc=(b.close-b.low)/range;
 if(b.close>previous.close&&loc>=LEVEL_THRESHOLDS.upCloseLocation)return {trend:'up',loc};
 if(b.close<previous.close&&loc<=LEVEL_THRESHOLDS.downCloseLocation)return {trend:'down',loc};
 return {trend:'mixed',loc};
}
function boundary(s){return s?.sessionMinutes===210||s?.sessionClass==='early-close'?'early-close':s?.sessionMinutes===390||s?.sessionClass==='regular'?'regular':null;}
function standardMeta(m){
 if(!m||m.eligible===false)return null;
 if(m.minutes!=null&&m.minutes!==210&&m.minutes!==390)return null;
 return boundary(m)||boundary({sessionMinutes:m.minutes});
}
function volume(states,bars,opts={}){
 if(!Array.isArray(bars)||!Array.isArray(states)||states.length!==bars.length)throw Error('aligned daily bars and shared states required');
 if(opts.asOf!=null&&(!validDay(opts.asOf)))throw Error('invalid research as-of');
 const indexed=new Map();let prev=null,segment=0,segStart=0;
 const sumsPV=[0],sumsV=[0],bad=[0],unknownHours=[0],segments=[],slots=new Map(),out=[];
 const metaFn=typeof opts.sessionMeta==='function'?opts.sessionMeta:null;
 for(let i=0;i<bars.length;i++){
  const b=bars[i],t=states[i];
  validate(b,prev?.date);if(opts.asOf&&b.date>opts.asOf)throw Error('bar after requested issue');
  if(t?.date!==b.date)throw Error('bar and indicator day mismatch');
  const expectedPrev=typeof opts.previousSession==='function'?opts.previousSession(b.date):null;
  const gap=prev&&((Date.parse(b.date)-Date.parse(prev.date))>7*864e5||Boolean(expectedPrev&&expectedPrev!==prev.date));
  if(gap){segment++;segStart=i;slots.clear();}
  const explicit=metaFn?standardMeta(metaFn(b.date,b)):boundary(b);
  const category=explicit||(!metaFn?'duration-unverified':null);
  const positive=pos(b.volume);const HLC3=(b.high+b.low+b.close)/3;
  sumsPV.push(sumsPV[i]+(positive?b.volume*HLC3:0));
  sumsV.push(sumsV[i]+(positive?b.volume:0));
  bad.push(bad[i]+Number(!positive));
  unknownHours.push(unknownHours[i]+Number(!explicit));
  indexed.set(b.date,i);segments.push(segment);
  const sample=category?(slots.get(category)||[]):[];
  const previous=sample.slice(-LEVEL_THRESHOLDS.previousSessions);
  const priorMean=previous.length===LEVEL_THRESHOLDS.previousSessions&&previous.every(pos)?previous.reduce((s,x)=>s+x,0)/previous.length:null;
  const comparable=explicit!==null&&pos(priorMean);
  const rvol=positive&&pos(priorMean)?b.volume/priorMean:null;
  const d=labelDirection(b,gap?null:prev);
  let status='unavailable',participation='unavailable',confirmation='unavailable',why='insufficient-comparable-volume';
  if(!positive)why='missing-or-zero-current-volume';
  else if(metaFn&&!category)why='session-duration-not-confirmed';
  else if(rvol!==null){
   status=comparable?'available':'provisional';
   participation=rvol>=LEVEL_THRESHOLDS.expanded?'expanded':rvol<=LEVEL_THRESHOLDS.contracted?'contracted':'ordinary';
   if(!comparable){confirmation='unavailable';why='session-duration-not-confirmed';}
   else if(participation==='expanded'&&['up','down'].includes(d.trend)){confirmation=d.trend==='up'?'confirms-up':'confirms-down';why='expanded-volume-and-directional-close-location';}
   else{confirmation='not-confirmed';why=participation==='expanded'?'expanded-volume-but-mixed-price-response':participation==='contracted'?'contracted-participation':'ordinary-participation';}
  }
  if(category){sample.push(positive?b.volume:null);if(sample.length>LEVEL_THRESHOLDS.previousSessions)sample.shift();slots.set(category,sample);}
  const avwap=[];
  const anchors=Array.isArray(t?.dynamicLevels)?t.dynamicLevels.filter(x=>x&&/^avwap(?:High|Low)$/.test(x.source)):[]; 
  for(const a of anchors){
   const j=indexed.get(a.anchorDate),confirmed=indexed.get(a.confirmationDate);
   const asof=validDay(a.confirmationDate)&&validDay(a.anchorDate)&&a.anchorDate<a.confirmationDate&&a.confirmationDate<=b.date;
   const usable=asof&&j>=segStart&&Number.isInteger(confirmed)&&confirmed>=j&&segments[j]===segment&&bad[i+1]===bad[j]&&sumsV[i+1]>sumsV[j];
   const v=usable?(sumsPV[i+1]-sumsPV[j])/(sumsV[i+1]-sumsV[j]):null;
   avwap.push({source:a.source,anchorDate:a.anchorDate??null,confirmationDate:a.confirmationDate??null,
     price:pos(v)?v:null,status:pos(v)?'daily-proxy':'unavailable',
     proxy:'completed-session HLC3 × daily volume / summed daily volume',independentIntradayVWAP:false,
     durationVerified:Boolean(usable&&unknownHours[i+1]===unknownHours[j]),
     reason:!asof?'anchor-not-confirmed-as-of-issue':!usable?'unknown-volume-calendar-gap-or-unavailable-anchor':null});
  }
  out.push({date:b.date,status,priorMeanVolume20:priorMean,relativeVolume:rvol,ratio:rvol,participation,direction:d.trend,closeLocation:d.loc,
   confirmation,reason:why,comparableSessions:previous.length,sessionClass:explicit,volatilityInference:false,avwap});
  prev=b;
 }
 return out;
}
function calendarOptions(calendar){
 if(!calendar||typeof calendar.session!=='function'||typeof calendar.hours!=='function')throw Error('frozen exchange calendar required');
 return {sessionMeta(d){
  const h=calendar.hours(d);
  return h&&Number.isFinite(h.open)&&Number.isFinite(h.close)?{minutes:(h.close-h.open)/60000}:null;
 },previousSession(d){
  for(let k=1;k<=8;k++){
   const x=new Date(Date.parse(d+'T00:00:00Z')-k*864e5).toISOString().slice(0,10);
   const is=calendar.session(x);
   if(is===true)return x;if(is===null)return null;
  }
  return null;
 }};
}
module.exports={volume,LEVEL_THRESHOLDS,calendarOptions};


};
modules["/dpv52-tai/tai/modules/trend.cjs"]=(require,module,exports,__dirname)=>{
'use strict';
// Deterministic, non-probabilistic context. Input is trusted chronological output of
// the shared Technical Intelligence layer, NOT unverified raw/current intraday data.
const finite=Number.isFinite, sign=(v,t=0)=>finite(v)?(v>t?1:v< -t?-1:0):null;
const dir=n=>n===1?'up':n===-1?'down':n===0?'neutral':n==='x'?'mixed':'unavailable';
const directional=n=>n===1||n===-1;
function paired(a,b){return a===null||b===null?null:a===0||b===0?0:a===b?a:'x';}
function diff(a,b){return finite(a)&&finite(b)?a-b:null;}
const delta=(x,y)=>diff(x,y);
function trend(states){
 if(!Array.isArray(states))throw TypeError('expected validated shared technical series');
 const a=states.at(-1), evidence=[], warnings=[];
 if(!a)return {date:null,trend:{shortTerm:'unavailable',longTerm:'unavailable',confirmedWeekly:'unavailable',direction:'unavailable',strength:'unavailable',sustainability:'unavailable'},momentum:{direction:'unavailable',state:'unavailable',rsi:null,macd:null,signal:null,histogram:null},evidence,warnings};
 // Check every snapshot used, including a reset boundary. The shared layer checks full input.
 const recent=states.slice(-11);
 if(recent.some((x,i)=>!x||typeof x.date!=='string'||i&&recent[i-1].date>=x.date))throw Error('invalid technical snapshot order');
 function prior(n){return states.length>n&&!recent.slice(-n).some(x=>x.quality?.gapReset)?states.at(-1-n):null;}
 const p3=prior(3),p5=prior(5),p10=prior(10);
 const tol=finite(a.atr14)&&a.atr14>0?a.atr14*.10:0;
 const add=(code,family,reading,reason)=>evidence.push({code,family,reading,reason});
 const warn=(code,side,reason)=>warnings.push({code,side,reason});
 function ma(key,p,lag,label){
  const px=diff(a.close,a[key]), slope=diff(a[key],p?.[key]);
  const n=paired(sign(px,tol),sign(slope,tol));
  add(key.toUpperCase()+'_LOCATION_SLOPE','trend', {state:dir(n),level:finite(a[key])?a[key]:null,closeToAverage:px,averageChange:slope,slopeSessions:lag,deadband:tol},
    label+' uses both the close relative to the average and the completed-session slope. If they disagree, directional conviction is withheld.');
  return n;
 }
 const st=ma('ema20',p5,5,'Short-term trend (EMA20)'), lt=ma('sma200',p10,10,'Long-term trend (SMA200)');
 const wk=a.quality?.weeklyWarmed&&[-1,0,1].includes(a.regime?.weeklyTrend)?a.regime.weeklyTrend:null;
 if(wk!==null)add('CONFIRMED_WEEKLY_TREND','timeframe',dir(wk),'Compares 10 and 20 previous completed week closes from the shared layer. The current week is excluded.');
 else add('WEEKLY_UNAVAILABLE','timeframe','unavailable','Fewer than 20 completed prior weeks or an unavailable weekly state; no weekly confirmation.');
 const known=[st,lt].filter(directional);
 let primary=known[0]??(st===null&&lt===null?null:0);
 const dailyConflict=st==='x'||lt==='x'||known.length===2&&known[0]!==known[1];
 const weeklyConflict=directional(primary)&&directional(wk)&&primary!==wk;
 if(dailyConflict||weeklyConflict)primary='x';
 if(dailyConflict||weeklyConflict)warn('TREND_CONFLICT','both',dailyConflict?'Short and long trend location/slope evidence does not agree.':'Daily direction conflicts with confirmed weekly structure.');
 const adx=finite(a.adx14)?a.adx14:null, adxD=diff(adx,p5?.adx14);
 const strength=adx===null?'unavailable':adx>=25?'strong':adx<=20?'weak':'intermediate';
 const strengthChange=adxD===null?'unavailable':adxD>2?'strengthening':adxD< -2?'weakening':'stable';
 add('ADX_TREND_STRENGTH','strength',{state:strength,adx14:adx,change5:adxD,changeState:strengthChange},
  'ADX describes directional movement strength, not which way price is moving. 20/25 are descriptive regime thresholds, not probabilities.');
 const rsi=finite(a.rsi14)?a.rsi14:null,macd=finite(a.macd)?a.macd:null,signal=finite(a.macdSignal)?a.macdSignal:null,hist=finite(a.macdHistogram)?a.macdHistogram:null;
 const rsiDir=sign(diff(rsi,50)), histDir=sign(hist,tol*.10), md=paired(rsiDir,histDir);
 const rs=sign(delta(rsi,p3?.rsi14),1), hs=sign(delta(hist,p3?.macdHistogram),tol*.10);
 let mstate=md===null?'unavailable':md==='x'?'conflicting':md===0?'neutral':
   rs===null||hs===null?'unavailable':rs===md&&hs===md?'accelerating':rs===-md&&hs===-md?'deteriorating':directional(rs)&&directional(hs)&&rs!==hs?'conflicting':'steady';
 const zeroLine=sign(macd), linePhase=directional(md)&&directional(zeroLine)&&md!==zeroLine?'against-macd-zero-line':zeroLine===null?'unavailable':'not-opposed';
 add('MOMENTUM_RELATION','momentum',{direction:dir(md),change:mstate,rsi14:rsi,macd,signal,histogram:hist,
  macdZeroLine:dir(zeroLine),linePhase,rsiThreeSessionChange:delta(rsi,p3?.rsi14),histogramThreeSessionChange:delta(hist,p3?.macdHistogram)},
  'RSI relative to 50 and MACD relative to its signal define the momentum relationship. Recent shifts refine acceleration. MACD and histogram are one related family, not two votes.');
 if(rsi!==null&&(rsi>=70||rsi<=30)){
  const tag=rsi>=70?'high':'low', follow=(rsi>=70?primary===1:primary===-1)&&md===primary&&strength==='strong';
  warn('RSI_STRETCHED','both',follow?'RSI is '+tag+' within an aligned strong trend and confirming momentum. It can stay stretched; this is not a reversal.':'RSI is '+tag+'. It describes extension, not a reversal. Require independent deterioration or structural confirmation.');
 }
 let sustainability=primary===null?'unavailable':primary==='x'?'conflicted':'unconfirmed';
 if(directional(primary)){
  const opp=md===-primary;
  const vuln=opp||(md===primary&&mstate==='deteriorating'&&strengthChange==='weakening');
  if(vuln){sustainability='vulnerable';warn('TREND_FOLLOW_THROUGH_WEAK',primary===1?'downside':'upside',opp?
   'Momentum disagrees with the daily direction. Treat follow-through as vulnerable; do not declare a reversal without structure.':
   'Aligned momentum and ADX are both weakening. Trend deterioration is configured as a warning, not a reversal or probability.');}
  else if(st===primary&&lt===primary&&wk===primary&&md===primary&&strength==='strong'&&strengthChange!=='weakening'&&strengthChange!=='unavailable'&&mstate!=='deteriorating'&&mstate!=='conflicting'&&mstate!=='unavailable'&&linePhase!=='against-macd-zero-line')
    sustainability='supported';
  else if(md==='x'){sustainability='conflicted';warn('MOMENTUM_CONFLICT','both','RSI and MACD signal relationship disagree. Directional momentum is not confirmed.');}
 }
 return {date:a.date,trend:{shortTerm:dir(st),longTerm:dir(lt),confirmedWeekly:dir(wk),direction:dir(primary),strength,sustainability},
  momentum:{direction:dir(md),state:mstate,rsi,macd,signal,histogram:hist},warnings,evidence};
}
module.exports={trend};

};
modules["/dpv52-tai/tai/modules/strike-integration.cjs"]=(require,module,exports,__dirname)=>{
'use strict';
const TARGETS=Object.freeze([.65,.70,.75,.80]);
const EPS=1e-12;
const validDate=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d+'T00:00:00Z').toISOString().slice(0,10)===d;
const finite=Number.isFinite;
function missing(why,mode){
 return {status:'no-quantitative-candidate',mode,suggestion:null,quantitativeReference:null,
  technicalDecision:'not-evaluated',reasons:[why],contextCodes:[],protectiveBarrier:null,researchOnly:true};
}
function plausible(k,s,spot,target,issueDate){
 if(!k||!finite(k.strike)||k.strike<=0||!(s*(k.strike-spot)>0)||!finite(k.p_terminal_otm)||
  k.p_terminal_otm<target-EPS||k.p_terminal_otm>1)return false;
 if(k.asOf!=null&&k.asOf!==issueDate)return false;
 if(k.p_touch!=null&&(!finite(k.p_touch)||k.p_touch<0||k.p_touch>1||k.p_touch+EPS<1-k.p_terminal_otm))return false;
 return true;
}
function protective(z,s,spot,strike,buffer,date){
 if(!z||!finite(z.lower)||!finite(z.upper)||z.lower<=0||z.lower>z.upper||
  z.quality!=='confirmed'||z.status!=='intact'||z.asOf!==date||typeof z.source!=='string'||!z.source)return false;
 // Every part of the protection must be between spot and K. Ignore barriers around spot,
 // stale/tentative zones, already crossed levels and a far-side anchor beyond the strike.
 return s===1?z.side==='resistance'&&spot<z.lower&&strike>=z.upper+buffer-EPS:
               z.side==='support'&&z.upper<spot&&strike<=z.lower-buffer+EPS;
}
function selectStrike({side,dte,target,spot,issueDate,quantitative=[],technical=null,barriers=[],mode='observe'}={}){
 if(!['call','put'].includes(side)||![4,7].includes(dte)||!TARGETS.some(q=>Math.abs(q-target)<=EPS)||!finite(spot)||spot<=0||
  !validDate(issueDate)||issueDate>='2027-01-01'||!['observe','experimental'].includes(mode))throw Error('invalid offline research strike inputs');
 if(!Array.isArray(quantitative)||!Array.isArray(barriers))throw Error('array of quantitative candidates and barriers required');
 const sign=side==='call'?1:-1;
 const q=quantitative.filter(k=>plausible(k,sign,spot,target,issueDate)).sort((a,b)=>sign*(a.strike-b.strike)||a.p_terminal_otm-b.p_terminal_otm);
 if(!q.length)return missing('No unchanged quantitative 4/7 DTE candidate clears the requested OTM target with valid provenance.',mode);
 const reference=q[0];let suggestion=reference,decision='retained',guarded=null;
 const reasons=[];
 const claim={mode,researchOnly:true,quantitativeReference:reference};
 const e=technical?.date===issueDate?technical.directionalRisk?.[side]:null;
 const codes=Array.isArray(e?.codes)?e.codes.filter(x=>typeof x==='string').slice(0,20):[];
 if(!e||!['elevated','balanced'].includes(e.elevation)){
  decision='not-evaluated';
  reasons.push('Same-session technical evidence is incomplete or unavailable; no technical confirmation is asserted.');
  // Optional advisory mode does not invent a stronger reason to change an existing calibrated forecast.
 }else if(e.elevation==='elevated'){
  const atr=technical?.volatility?.atr??technical?.volatility?.atr14??technical?.atr14;
  const width=finite(atr)&&atr>0 ? .10*atr : null;
  if(width!==null){
   const valid=barriers.filter(z=>protective(z,sign,spot,reference.strike,width,issueDate));
   // Closest intact protective structure to K, deterministic tie-break. This never raises pOTM.
   valid.sort((a,b)=>sign===1?b.upper-a.upper||b.lower-a.lower||String(a.source).localeCompare(String(b.source)):
                               a.lower-b.lower||a.upper-b.upper||String(a.source).localeCompare(String(b.source)));
   guarded=valid[0]||null;
  }
  if(guarded){
   decision='protected-at-unchanged-distance';
   reasons.push(sign===1?
    'Elevated upside risk: the unchanged call reference sits beyond a confirmed intact resistance zone plus the analytical ATR margin.':
    'Elevated downside risk: the unchanged put reference sits below confirmed intact support minus the analytical ATR margin.');
   reasons.push('This is geometric context only; the barrier can fail, and neither model probability was changed.');
  }else{
   decision='deferred';
   reasons.push(sign===1?
    'Elevated upside risk: there is no verified intact resistance protecting the unchanged covered-call reference.':
    'Elevated downside risk: there is no verified intact support protecting the unchanged cash-secured-put reference.');
   if(width===null)reasons.push('ATR is unavailable, so no barrier clearance could be validated.');
   reasons.push('The experiment defers rather than move the strike farther or raise the probability estimate.');
   if(mode==='experimental')suggestion=null;
  }
 }else{
  reasons.push(sign===1?'Technical context does not flag elevated upside risk for this covered call.':'Technical context does not flag elevated downside risk for this cash-secured put.');
 }
 return {...claim,status:suggestion?'selected':'deferred',suggestion,technicalDecision:decision,reasons,contextCodes:codes,
         protectiveBarrier:guarded,unchangedProbabilities:true,technicalProbability:null,contractAvailability:'not-verified-by-technical-rules'};
}
module.exports={selectStrike,TARGETS,protective};


};
modules["/dpv52-tai/tai/modules/structure.cjs"]=(require,module,exports,__dirname)=>{
'use strict';
/* Deterministic explanatory sidecar. Historical prices are not forecasts; words
 * like "confirmed" describe evidence already observed and do not imply a probability. */
const SCHEMA='tai-structure/1',SIDES=['support','resistance'];
const d=s=>s==='support'?1:s==='resistance'?-1:0, near=(z,s)=>s==='support'?z.high:z.low, far=(z,s)=>s==='support'?z.low:z.high;
const valid=z=>z&&Number.isFinite(z.low)&&z.low>0&&Number.isFinite(z.high)&&z.high>=z.low;
const FAMILIES=Object.freeze({ema20:'moving_average',sma200:'moving_average',bbLower:'volatility_band',bbUpper:'volatility_band',fib382:'swing_retracement',fib500:'swing_retracement',fib618:'swing_retracement',avwapHigh:'swing_volume_proxy',avwapLow:'swing_volume_proxy'});
const descriptions={
 ema20:'20-session exponential moving average — short-term trend reference',sma200:'200-session simple moving average — long-term trend reference',
 bbLower:'lower Bollinger envelope — conditional range reference, not a hard floor',bbUpper:'upper Bollinger envelope — conditional range reference, not a hard ceiling',
 fib382:'38.2% retracement of a confirmed prior swing',fib500:'50% retracement of a confirmed prior swing',fib618:'61.8% retracement of a confirmed prior swing',
 avwapHigh:'confirmed high-anchored daily HLC3-volume proxy; not intraday VWAP',avwapLow:'confirmed low-anchored daily HLC3-volume proxy; not intraday VWAP',
 daily_pivot:'confirmed daily pivot',weekly_pivot:'confirmed completed-week pivot'
};
const kth=(s,n)=>s.slice(0,n),wk=x=>Math.floor((Date.parse(x+'T00:00:00Z')/86400000+3)/7);
function confirmedPivots(bars){
 const result=[],weeks=[],start=Math.max(0,bars.length-315);
 for(let i=start+3;i+3<bars.length;i++)for(const [key,sign] of [['high',1],['low',-1]]){
  const p=bars[i][key];let ok=true;for(let j=i-3;j<=i+3;j++)if(i!==j&&sign*(p-bars[j][key])<=0){ok=false;break;}
  if(ok)result.push({source:'daily_pivot',price:p,anchorDate:bars[i].date,confirmationDate:bars[i+3].date,originalRole:sign===1?'resistance':'support',family:'observed_pivot',confirm:i+3});
 }
 for(let i=start;i<bars.length;i++){const cur=bars[i],week=wk(cur.date);let w=weeks.at(-1);if(!w||w.week!==week){w={week,high:i,low:i,last:i};weeks.push(w);}if(cur.high>bars[w.high].high)w.high=i;if(cur.low<bars[w.low].low)w.low=i;w.last=i;}
 // Do not infer weekly confirmation from the current or first truncated week.
 for(let j=2;j+2<weeks.length;j++)for(const [key,sgn] of [['high',1],['low',-1]]){
  const i=weeks[j][key],c=weeks[j+1].last,p=bars[i][key];
  if(sgn*(p-bars[weeks[j-1][key]][key])>0&&sgn*(p-bars[weeks[j+1][key]][key])>0)
    result.push({source:'weekly_pivot',price:p,anchorDate:bars[i].date,confirmationDate:bars[c].date,originalRole:sgn===1?'resistance':'support',family:'observed_pivot',confirm:c});
 }
 return result;
}
function pathEvidence(bars,zone,side,atr,{from=0,anchorRole=null}={}){
 const s=d(side),n=bars.length,nn=near(zone,side),ff=far(zone,side);
 // One-third of current ATR is used only as a scale for re-examining the fixed price today.
 // This is historical compatibility of the price, NOT an as-issued historical estimate.
 const wrong=b=>s*(b.close-ff)<0,clear=b=>s*(b.close-nn)>.15*atr,hit=b=>s===1?b.low<=nn:b.high>=nn;
 let approaching=false,beyond=0,good=0,latestTest=null,latestBreach=null,latestGood=null,
     turned=anchorRole&&anchorRole!==side?false:true,reversed=null,pending=null,lastIndex=-Infinity,provisional=false;
 for(let i=Math.max(2,n-126,from);i<n;i++){
  const a=bars[i],w=wrong(a);
  if(w){pending=null;if(++beyond===2){latestBreach=a.date;turned=false;approaching=false;good=0;latestGood=null;lastIndex=-Infinity;reversed=null;}continue;}
  const genuinelyInside=s===1?a.high>=ff:a.low<=ff;
  if(beyond>=2&&clear(a))pending={date:a.date};else if(beyond>=2)pending=null;
  beyond=0;
  if(pending&&pending.date!==a.date){if(clear(a)){turned=true;reversed={crossDate:pending.date,settledDate:a.date,retestDate:null};}pending=null;}
  if(genuinelyInside&&hit(a)&&approaching&&i>lastIndex+4&&turned){
    latestTest=a.date;lastIndex=i;let reaction=null,k=i;for(;k<Math.min(n,i+3);k++){
     const f=bars[k];if(wrong(f)){reaction=false;break;}if(s*(f.close-nn)>=.35*atr){reaction=true;break;}}
    if(reaction){good++;latestGood=bars[k].date;if(reversed&&!reversed.retestDate)reversed.retestDate=bars[k].date;}
    else if(reaction===null&&k>=n)provisional=true;
    approaching=false;
  }else if(clear(a)&&!hit(a))approaching=true;
 }
 return {rejections:good,lastRejection:latestGood,lastTest:latestTest,lastBreach:latestBreach,reversal:reversed?.retestDate?reversed:null,pendingReaction:provisional};
}
function describe(z,side,c,cfg){
 const {bars,atr,ctx,all}=cfg,at=bars.at(-1).date,spot=bars.at(-1).close;
 const a=pathEvidence(bars,z,side,atr,{from:c?.confirm??0,anchorRole:c?.originalRole??null});
 const distance=d(side)*(spot-near(z,side))/atr;
 const others=all.filter(x=>x.price>=z.low-.12*atr&&x.price<=z.high+.12*atr&&x!==c);
 const tags=[...new Set([...others.map(x=>x.family),...(c?[c.family]:[])])];
 const anchorKeys=[...new Set(others.filter(x=>x.family==='observed_pivot').map(x=>x.anchorDate))];
 const tf=[...new Set(others.filter(x=>x.family==='observed_pivot').map(x=>x.source==='weekly_pivot'?'weekly':'daily'))];
 const trend=ctx.trend?.direction??'unavailable',strength=ctx.trend?.strength, momentum=ctx.momentum?.direction??'unavailable';
 const regimeVal=ctx.volatility?.state??ctx.volatility?.regime??ctx.regime??'unavailable';
 const expanding=['expanding','elevated','volatile','high'].includes(regimeVal);
 const against=side==='support'?'down':'up';
 const heavy=ctx.volume?.status==='available'&&['regular','early-close'].includes(ctx.volume?.sessionClass)&&ctx.volume?.comparableSessions>=20&&ctx.volume?.confirmation===('confirms-'+against);
 // Shared cause families (fib + swing-anchored VWAP) do not provide independent votes.
 const staticCorroboration=anchorKeys.length>0;
 const fastPressure=distance<=.6&&trend===against&&momentum===against&&(strength==='strong'||expanding)&&heavy;
 const isBand=c?.family==='volatility_band';
 let state='reference-only',reason='No completed rejection or same-price structure confirmation.';
 if(a.reversal&&!c?.dynamic){state='confirmed-role-reversal';reason='Fixed band crossed, settled, then retested from its new side with completed close rejection.';}
 else if(a.rejections>=2&&(!c?.dynamic||staticCorroboration)){state='repeated-rejections';reason=c?.dynamic?'The current reference price overlaps a confirmed fixed pivot with repeated completed close rejections; not a historical retest of the moving indicator.':'At least two separated, completed historical rejections at this fixed price since latest confirmed invalidation.';}
 else if(a.rejections>=1&&staticCorroboration){state='corroborated-retest';reason='A completed close rejection aligns with a confirmed historical pivot at the same price.';}
 else if(staticCorroboration){state='corroborated-reference';reason='At least one confirmed historical pivot overlaps; insufficient resolved retests.';}
 if(isBand&&(expanding||strength==='strong')){state='under-pressure';reason='An expanding or trending Bollinger envelope is not a confirmed price barrier.';}
 else if(fastPressure){state='under-pressure';reason='Aligned opposing trend and momentum with participation make this nearby reference vulnerable.';}
 else if(a.lastBreach&&(!a.lastRejection||a.lastBreach>a.lastRejection)&&!a.reversal){state='failed-retest';reason='A confirmed closing cross invalidated old evidence without a confirmed rejection after reclaim.';}
 return {quality:state,reason,distanceATR:distance,rawDistance:distance*atr,path:c?.dynamic?{...a,reversal:null,fixedPriceCrossAndRetest:a.reversal}:a,confluence:{families:tags,anchorDates:anchorKeys,timeframes:tf,meaning:'Shared-origin families and derived levels are overlap context, not independent votes.'},
  warnings:[...(c?.dynamic?['Indicator price is the current value; historical path evidence checks that fixed price, not historical moving-indicator values.']:[]),...(a.pendingReaction?['Recent reaction still resolving at issue.']:[]),...(cfg.rv==null?['Relative-volume evidence unavailable.']:[])],observedAt:at};
}
const rank=Object.freeze({'confirmed-role-reversal':0,'repeated-rejections':1,'corroborated-retest':2,'corroborated-reference':3,'reference-only':4,'under-pressure':5,'failed-retest':6});
function analyzeStructure({bars,technical,marketMap,atr,context={}}){
 const baseline={support:[...(marketMap?.levels?.support??[])],resistance:[...(marketMap?.levels?.resistance??[])]};
 const fail=reason=>({schema:SCHEMA,status:'unavailable',reason,baseline,levels:baseline,reviewed:baseline,ablation:baseline,discovered:{support:[],resistance:[]},ranked:{support:[],resistance:[]},decisions:[],rejected:[],barriers:{support:null,resistance:null}});
 if(!Array.isArray(bars)||bars.length<35||!(Number.isFinite(atr)&&atr>0))return fail('Insufficient completed bars or issue ATR.');
 if(bars.some((b,i)=>!b||!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(b.date)||b.complete===false||b.completed===false||b.isComplete===false||(i&&b.date<=bars[i-1].date)||!(b.low>0&&b.close>=b.low&&b.high>=b.close&&Number.isFinite(b.high))))return fail('Incomplete, unordered, or invalid daily input.');
 const origin=bars.at(-1).date,spot=bars.at(-1).close;if(technical?.date&&technical.date!==origin)return fail('Technical snapshot date disagrees with last completed bar.');
 const all=confirmedPivots(bars),rejected=[],dates=new Set(bars.map(x=>x.date)),rv=context.volume?.status==='available'&&Number.isFinite(context.volume.relativeVolume)?context.volume.relativeVolume:null;
 for(const input of technical?.dynamicLevels??[]){let why;const x={...input};
  if(!Object.prototype.hasOwnProperty.call(FAMILIES,x.source))why='Unknown technical source.';
  else if(!dates.has(x.confirmationDate)||x.confirmationDate>origin||(x.anchorDate&&(!dates.has(x.anchorDate)||x.anchorDate>=x.confirmationDate)))why='Source confirmation is not proven on or before issue.';
  else if(!(x.price>0&&Number.isFinite(x.price)&&x.price!==spot))why='Source priced on spot or unavailable.';
  else if(x.source.startsWith('avwap')){const a=context.volume?.avwap?.find(a=>a.source===x.source&&a.anchorDate===x.anchorDate&&a.confirmationDate===x.confirmationDate&&a.status==='daily-proxy'&&a.durationVerified===true&&Number.isFinite(a.price)&&a.price>0);if(!a)why='Volume module could not verify the same proxy anchor and session coverage.';else x.price=a.price;}
  if(why){rejected.push({source:x.source,reason:why});continue;}
  all.push({...x,family:FAMILIES[x.source],dynamic:true});
 }
 const cfg={bars,atr,ctx:context,all,rv};
 const levels={support:[],resistance:[]},reviewed={support:[],resistance:[]},ablation={support:[],resistance:[]},
 discovered={support:[],resistance:[]},ranked={support:[],resistance:[]},decisions=[];
 for(const s of SIDES){
  const dir=d(s), base=baseline[s],candidates=all.filter(x=>dir*(spot-x.price)>0 && dir*(spot-x.price)<=5*atr);
  // Cap reported raw pivots by proximity; all causal pivots are still used for independent overlap/early role verification.
  const cs=[...candidates.filter(x=>x.dynamic),...kth(candidates.filter(x=>!x.dynamic).sort((a,b)=>Math.abs(a.price-spot)-Math.abs(b.price-spot)),18)];
  const describeSide=(z,c)=>describe(z,s,c,cfg);
  for(const c of cs){const z={low:c.price,high:c.price};const ev=describeSide(z,c);
   if(c.originalRole&&c.originalRole!==s&&!ev.path.reversal){rejected.push({source:c.source,price:c.price,anchorDate:c.anchorDate,reason:'Opposite-role pivot has no settled crossing and confirmed retest.'});continue;}
   discovered[s].push({id:`${s}:${c.source}:${c.anchorDate??origin}`, price:c.price,side:s,source:c.source,family:c.family,anchorDate:c.anchorDate,confirmationDate:c.confirmationDate,
    description:descriptions[c.source],...ev});
  }
  for(const [i,z] of base.entries()){
   const id=`v51:${s}:${i+1}`;
   if(!valid(z)||dir*(spot-near(z,s))<=0){levels[s].push({...z,id,quality:'failed-retest',reason:'Invalid normalized frozen geometry.'});continue;}
   levels[s].push({...z,id,...describeSide(z)});
  }
  function choose(strict,out){
   for(const [j,z] of base.entries()){
    const old=levels[s][j], w=z.high-z.low, mid=(z.high+z.low)/2, alt=[];
    for(const raw of discovered[s]){
     if(Math.abs(mid-raw.price)>.20*atr||Math.abs(mid-raw.price)<1e-8||rank[raw.quality]>2)continue;
     const candidate={low:raw.price-w/2,high:raw.price+w/2,value:raw.price,price:raw.price,tier:z.tier,kind:z.kind,
      source:'tai-experimental',basis:raw.source,side:s,id:old.id};
     if(!valid(candidate)||dir*(spot-near(candidate,s))<=0)continue;
     if(j>0&&dir*(far(out[j-1],s)-near(candidate,s))<=0)continue;
     if(base[j+1]&&dir*(far(candidate,s)-near(base[j+1],s))<=0)continue;
     const c=cs.find(x=>x.source===raw.source&&x.price===raw.price&&x.anchorDate===raw.anchorDate),v=describeSide(candidate,c);
     // Both versions demand an actual settled/rejection improvement and no risk
     // warning at the emitted band. Strict demands actual directional compatibility.
     if(rank[v.quality]>=rank[old.quality]||rank[v.quality]>2)continue;
     if(c?.originalRole&&c.originalRole!==s&&!v.path.reversal)continue;
     if(strict){
      const direction=ctxDirection(cfg.ctx.trend?.direction);
      if(direction!=null&&direction!==(s==='support'?'up':'down'))continue;
      if(v.path.rejections<2&&!v.path.reversal)continue;
     }
     alt.push({...candidate,...v,enteredAt:raw.confirmationDate});
    }
    alt.sort((a,b)=>rank[a.quality]-rank[b.quality]||Math.abs(a.price-mid)-Math.abs(b.price-mid)||a.price-b.price);
    out.push(alt[0]??old);
    if(strict)decisions.push({id:old.id,side:s,tier:j+1,decision:alt[0]?'experimental-recenter':'retain',why:alt[0]?alt[0].reason:'No better same-width neighbor with resolved evidence and compatible trend.',old:{low:z.low,high:z.high},candidate:alt[0]&&{low:alt[0].low,high:alt[0].high,basis:alt[0].basis}});
   }
  }
  choose(true,reviewed[s]);choose(false,ablation[s]);
  ranked[s]=[...levels[s],...discovered[s]].sort((a,b)=>rank[a.quality]-rank[b.quality]||a.distanceATR-b.distanceATR||a.id.localeCompare(b.id));
 }
 const barriers=Object.fromEntries(SIDES.map(s=>[s,levels[s].filter(z=>rank[z.quality]<=2&&z.path?.lastRejection&&!z.path.pendingReaction&&(!z.path.lastBreach||z.path.lastBreach<z.path.lastRejection)).sort((a,b)=>a.distanceATR-b.distanceATR)[0]??null]));
 return {schema:SCHEMA,status:'available',asOfDate:origin,baseline,levels,reviewed,ablation,discovered,ranked,decisions,rejected,barriers};
}
function ctxDirection(x){return x==='up'||x==='down'?x:null;}
module.exports={analyzeStructure,pathEvidence,confirmedPivots};

};
modules["/dpv52-tai/tai/modules/vol.cjs"]=(require,module,exports,__dirname)=>{
'use strict';
// TAI V1.0 descriptive volatility context, not a return forecast or probability.
const RULES=Object.freeze({lookback:60,minPrior:20,changeSessions:5,tailLow:.25,tailHigh:.80,phaseChange:.10});
const finite=Number.isFinite, day=d=>{if(typeof d!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(d))return null;const n=Date.parse(d+'T00:00:00Z');return finite(n)&&new Date(n).toISOString().slice(0,10)===d?n:null;};
function read(row){if(!row||row.complete===false||row.completed===false||row.isComplete===false)return null;
 const {close,atr14,bbMid,bbLower,bbUpper}=row;
 if(![close,atr14,bbMid,bbLower,bbUpper].every(finite)||close<=0||atr14<0||bbMid<=0||bbLower>bbMid||bbUpper<bbMid)return null;
 const atr=atr14/close,bbw=(bbUpper-bbLower)/bbMid;
 return finite(atr)&&finite(bbw)?{atr,bbw}:null;
}
function rank(x,a){let low=0,ties=0;for(const v of a){if(v<x)low++;else if(v===x)ties++;}return (low+.5*ties)/a.length;}
function direction(x,old,threshold){if(!(old>0))return x>0?1:0;return x>old*(1+threshold)?1:x<old*(1-threshold)?-1:0;}
const pctChange=(x,v)=>v>0?x/v-1:null;
const narrow=k=>k<=RULES.tailLow,wide=k=>k>=RULES.tailHigh;
function volatility(states,options={}){
 if(!Array.isArray(states))throw TypeError('expected chronological completed technical snapshots');
 const r=states.at(-1)??null,t=r?day(r.date):null;
 const asOf=options.asOfDate===undefined?t:day(options.asOfDate);
 const fail=(code,msg)=>({status:'unavailable',state:'unknown',phase:'unknown',bandPosition:'unknown',metrics:null,evidence:[msg],reason:code,observedAt:t===null?null:r.date});
 if(r===null)return fail('no-input','No completed technical snapshot.');
 if(asOf===null||t!==asOf)return fail('issue-mismatch','The latest completed technical snapshot does not match the requested analysis date.');
 const latest=read(r);
 if(!latest)return fail('invalid-indicators','ATR or Bollinger Bands are unavailable or not well formed.');
 const prior=[];let next=t;
 // Only observe the completed snapshots strictly before the latest one. Don't bridge known gaps.
 for(let j=states.length-2;j>=Math.max(0,states.length-RULES.lookback-1);j--){
  if(states[j+1]?.quality?.gapReset===true)break;
  const q=states[j],sd=day(q?.date);
  if(sd===null||sd>=next)return fail('history-order','Historical technical snapshots are invalid or out of order.');
  if(next-sd>7*864e5)break;
  const v=read(q);
  if(!v)break;
  prior.push(v);next=sd;
 }
 if(prior.length<RULES.minPrior)return fail('history-insufficient','Not enough uninterrupted prior completed ATR and Bollinger observations to label volatility.');
 const ar=rank(latest.atr,prior.map(q=>q.atr)),br=rank(latest.bbw,prior.map(q=>q.bbw));
 const old=prior[RULES.changeSessions-1],ad=direction(latest.atr,old.atr,RULES.phaseChange),bd=direction(latest.bbw,old.bbw,RULES.phaseChange);
 const bandPosition=r.close>r.bbUpper?'above-upper':r.close<r.bbLower?'below-lower':r.close===r.bbUpper&&r.close===r.bbLower?'flat-band':r.close===r.bbUpper?'at-upper':r.close===r.bbLower?'at-lower':'inside';
 const phase=ad===bd?(ad>0?'expanding':ad<0?'compressing':'stable'):'mixed';
 let state='normal',evidence=[];
 if(wide(ar)&&wide(br)){state='volatile';evidence.push('Both the normalized daily range and Bollinger Band width are high against prior observations.');}
 else if(phase==='expanding'){state='expanding';evidence.push('Normalized daily range and Bollinger Bands both widened over five completed sessions.');}
 else if(narrow(ar)&&narrow(br)){state='compressed';evidence.push('Both the normalized daily range and Bollinger Band width are low against prior observations.');}
 else if(ad*bd<0||narrow(ar)&&wide(br)||wide(ar)&&narrow(br)){state='mixed';evidence.push('Normalized daily range and Bollinger Bands do not give a common volatility reading.');}
 else{evidence.push('Daily range and band width do not jointly flag unusual volatility.');}
 if(phase==='compressing')evidence.push('Both measures narrowed over five completed sessions.');
 if(phase==='mixed')evidence.push(ad*bd<0?'The two measures moved in opposite directions over five completed sessions.':'Only one measure changed substantially over five completed sessions; the move is unconfirmed.');
 if(phase==='expanding'&&state==='volatile')evidence.push('Both measures also widened over five completed sessions.');
 if(bandPosition==='above-upper'||bandPosition==='below-lower')evidence.push('Price is outside a Bollinger Band; trend, structure and volume must confirm the interpretation.');
 if(bandPosition==='flat-band')evidence.push('The Bollinger Bands currently coincide; band position is not directional evidence.');
 return {status:'ok',state,phase,bandPosition,metrics:{normalizedATR:latest.atr,normalizedBandWidth:latest.bbw,atrHistoricalRank:ar,bandWidthHistoricalRank:br,atrChange5:pctChange(latest.atr,old.atr),bandWidthChange5:pctChange(latest.bbw,old.bbw),priorObservations:prior.length},evidence,reason:null,observedAt:r.date};
}
module.exports={volatility,RULES};

};

const {calendar}=load('/dpdi-work/input.cjs');
const {runQuantitative}=load('/dpdi-work/quantitative.cjs');
const {runTechnical}=load('/dpdi-work/technical.cjs');
const {combine}=load('/dpdi-work/decision.cjs');
async function evaluateLive(payload){
 const {ticker,issue,expiry,rows,now,feed}=payload;
 if(!['sip','iex'].includes(feed))throw Error('Verified Alpaca SIP or IEX history is required.');
 if(!Number.isSafeInteger(now)||Math.abs(Date.now()-now)>120000||calendar.session(calendar.state(now)?.day)===null)throw Error('Current exchange calendar coverage or capture freshness unavailable.');
 if(!Array.isArray(rows)||rows.length<61||rows.length>750||issue!==calendar.expectedCompleted(now,1)?.[0]||now-calendar.closeTime(issue)<60000||!calendar.inspectRecent(rows,now,rows.length).ok)throw Error('Latest completed exchange history unavailable.');
 const input={ticker,issue,expiry,feed,adjustment:'split',atCompletedClose:true,bars:rows};
 const tuple=rows.map(b=>[b.date,b.open,b.high,b.low,b.close,b.volume??null,b.symbol??null,b.ticker??null,b.feed??null,b.adjustment??null,b.basisId??null]);
 fingerprint=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify([ticker,issue,feed,'split',tuple])))),b=>b.toString(16).padStart(2,'0')).join('');
 const q=runQuantitative(input),t=runTechnical(input),decision=combine(q,t);
 return {decision,meta:{expiry,feed,source:'Alpaca '+feed.toUpperCase()+' daily · completed close'+(feed==='iex'?' · single exchange':'')}};
}
let started=false;
globalThis.onmessage=async ({data})=>{
 if(started)return;started=true;
 try{globalThis.postMessage({id:data.id,ok:true,result:await evaluateLive(data.input)});}
 catch(e){globalThis.postMessage({id:data.id,ok:false,reason:String(e.message||'Technical context unavailable.').slice(0,240)});}
};
