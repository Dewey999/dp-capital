/* V1.0.4: actual listed strike metadata is availability evidence only. */
(function(E){'use strict';
 E.matchListed=function(s,listing){const none={status:'unverified',put:[],call:[]};if(!s?.matched||!listing?.complete||listing.ticker!==s.ticker||listing.expiration!==s.inputs?.expiration||listing.dte!==s.inputs?.dte||!Array.isArray(listing.strikes?.put)||!Array.isArray(listing.strikes?.call))return none;const out={status:listing.strikes.put.length||listing.strikes.call.length?'verified':'no-expiration',put:[],call:[]};for(const side of ['put','call']){const r=s[side];if(!r||!s.quote?.fresh||!s.canEvaluate)continue;out[side]=[...new Set(listing.strikes[side].filter(k=>Number.isFinite(k)&&k>=r.low&&k<=r.high))].sort((a,b)=>a-b);}return out;};
})(globalThis.DPV9);

