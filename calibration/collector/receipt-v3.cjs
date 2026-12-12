'use strict';
const crypto=require('node:crypto'),fs=require('node:fs');
const calendar=require('./session-quality-candidate.cjs');
const {checkPath}=require('./session-snapshot-candidate.cjs');
const hash=data=>crypto.createHash('sha256').update(data).digest('hex');
const calculationVersion=hash(['../../v9-engine-refactor.js','../../quant-layer.js','./policies.js',
 './selector-v3.cjs','../../assets/js/exchange-calendar.js','./session-quality-candidate.cjs','./session-snapshot-candidate.cjs',
 './horizon-variance-candidate.cjs','./receipt-v3.cjs'].map(p=>hash(fs.readFileSync(require.resolve(p)))).join(':'));
function freeze(x){
 if(x&&typeof x==='object'){Object.values(x).forEach(freeze);Object.freeze(x);}
 return x;
}
function issue(s){
 const dte=s?.inputs?.dte,dates=calendar.horizon(s?.issueTimestamp,dte);
 if(!dates||!s.canEvaluate||s.market!=='regular'||!s.basisId||!s.policyVersion)return null;
 const result=require('./horizon-variance-candidate.cjs').challenger(s,require('./selector-v3.cjs'));
 if(!result)return null;
 const atr=s.technical.metrics.atr,zones=[];
 for(const side of ['support','resistance'])for(const z of s.technical.rankedLevels[side]||[]){
  zones.push({side,low:z.low,high:z.high,tier:z.tier,kind:z.kind,type:z.levelType,
   touches:z.count,age:s.historyLength-1-z.last,volume:z.volumeTouches,reactions:z.reactions,
   distanceATR:z.distance/atr,widthATR:(z.high-z.low)/atr,regime:s.technical.volatilityRatio});
 }
 const payload=JSON.parse(JSON.stringify({calculationVersion,policyVersion:s.policyVersion,symbol:s.ticker,
  issueTimestamp:s.issueTimestamp,...dates,dte,spot:s.spot,feed:s.feed,adjustmentBasis:s.adjustmentBasis,
  basisId:s.basisId,volatility:s.quantitative.volatility,atr,zones,result,releaseEligible:false}));
 return freeze({...payload,id:hash(JSON.stringify(payload))});
}
function valid(receipt,settlement){
 if(!receipt||!settlement)return false;
 const {id,...p}=receipt,{bars,asOf}=settlement;
 if(id!==hash(JSON.stringify(p))||p.calculationVersion!==calculationVersion||
  !['id','symbol','basisId','adjustmentBasis','feed','expirationDate'].every(k=>receipt[k]===settlement[k])||
  settlement.verified!==true||!Number.isSafeInteger(asOf)||!Array.isArray(bars))return false;
 const dates=calendar.horizon(p.issueTimestamp,p.dte);
 if(!dates||p.issueSession!==dates.issueSession||p.expirationDate!==dates.expirationDate||
    JSON.stringify(dates.expectedSessions)!==JSON.stringify(p.expectedSessions))return false;
 return bars.length===p.expectedSessions.length&&bars.every((b,i)=>b&&b.date===p.expectedSessions[i]&&
   b.symbol===p.symbol&&b.feed===p.feed&&b.basisId===p.basisId&&calendar.closeTime(b.date)<=asOf)&&
   checkPath(bars,p.spot,settlement.corroboration);
}
module.exports={calculationVersion,issue,valid};
