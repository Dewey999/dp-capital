/* Validated user preferences. */
(function(E){'use strict';
 const n=Number.isFinite,obj=x=>!!x&&typeof x==='object'&&!Array.isArray(x);
 E.optionPreferences=function(x){return obj(x)&&Number.isInteger(x.dte)&&x.dte>=1&&x.dte<=90&&n(x.minDelta)&&n(x.maxDelta)&&x.minDelta>=.01&&x.maxDelta<=.99&&x.minDelta<=x.maxDelta?{dte:x.dte,minDelta:x.minDelta,maxDelta:x.maxDelta}:null;};
})(globalThis.DPV9);
