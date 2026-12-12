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
