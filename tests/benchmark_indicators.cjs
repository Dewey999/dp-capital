'use strict';
// Run with a baseline checkout. Compare every field, including NaN and tied pivots.
const assert = require('node:assert/strict');
const path = require('node:path');
const old = require(path.resolve(process.argv[2], 'engine-src/indicators.js')).indicators;
const next = require('../engine-src/indicators.js').indicators;
const start = Date.UTC(2020, 0, 1);
const day = 86400000;
const bars = Array.from({length: 1000}, (_, i) => {
  const close = 80 + Math.sin(i / 5) * 12 + i / 100;
  return {date: new Date(start + i * day).toISOString().slice(0, 10),
    open: close, high: close + 1, low: close - 1, close, volume: 1000};
});
let checks = 0;
for (const rows of [bars, bars.map(b => ({...b, open:100, close:100, high:101, low:99}))]) {
  for (const n of [...Array.from({length: 202}, (_, i) => i), 252, 500, 1000]) {
    const data = rows.slice(0, n), now = start + n * day;
    assert.deepStrictEqual(next(data, now), old(data, now));
    checks++;
  }
}
console.log(checks, 'exact indicator comparisons passed');
for (const n of [60, 252, 1000]) {
  const data = bars.slice(0, n), now = start + n * day;
  const results = [[], []];
  for (let round = 0; round < 10; round++) {
    for (const index of round % 2 ? [1,0] : [0,1]) {
      const fn = [old, next][index], t = performance.now();
      for (let i = 0; i < 100; i++) fn(data, now);
      if (round) results[index].push(performance.now() - t);
    }
  }
  console.log(n, 'bars, median ms per 100 calls (baseline, candidate)',
    results.map(times => times.sort((a,b) => a-b)[4].toFixed(2)));
}
