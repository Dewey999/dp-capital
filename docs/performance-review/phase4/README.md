# DP Capital Terminal Performance Engineering — Phase 4

**Research complete. Production NO-GO pending native/live qualification and remaining cold/startup/interaction uncertainty.** Corrected locked runtime public checkpoint `41f810a92c0994fb820035e1497206e066b90542`, tree `d860647a484810578775a331517e483fa15da0da`, build `20261224.143550.415`, fingerprint `421c91c7a0910d8a9e479fd2b9e401b88c843f46e9782dcad1cc222da9852f21`. Preliminary P4 runtime `34a8115` preserved alongside Phase 3 `9e1e3043`, P2 `98d73c4`, P1 `ad7d0f2`, and still-current production rollback `cfd94a8` (all full identifiers in [qualification](Qualification.md)). Six Astra 6.2 Ultra specialists and the integrating lead completed the research. No production deployment, backend changes, login, new keys, paid calls or 2027 holdout access.

## Start here

- [Final five-version qualification, tables and verdict](Qualification.md)
- [Release and rollback plan / consolidated owner validation request](Release-Phase4.md)
- [Frozen protocols](PROTOCOL.md) and [checkpoint status](STATUS.md)
- [Phase 3 review](../phase3/README.md), [Phase 2 review](../phase2/README.md)

## Independent investigations and evidence

- [Cold startup](cold-startup/Cold-and-startup-review.md), complete stage/profile receipts and raw: 36/36 valid, 90/90 exact final signatures; unreliable cold/startup timings, directly sampled shared visibility work and actual timer overshoot. Preserve unfavorable results and A/A. No speculative initialization/prefetch.
- [Analytical snapshot and worker](engine/Compute-Worker-Review.md): 60 matched blocks per mode, exact components; first calculation improvement replicated, warm/roundtrip tail uncertainty remains. [Corrected final full unit/parity/archive checks](engine/final2-qualification/). No further mathematical change.
- [Provider and portfolio reliability](provider-scope/README.md): inherited stale credential dispatch/cooldown races, explicit 429 rate holdoff, and actual portfolio identity reset corrected. Separate red/green and forced timing receipts, exact original eight cases, browser witness, 100 accelerated reconnect cycles, source and regression commands. [Independent portfolio review](independent-review/Portfolio-identity-correction-review.md).
- [Chart/timeframe](Chart-timeframe-study.md), complete [raw results](results/chart-focus/): 16/16, 240 frames per arm/mode, 66.7% fewer DOM mutations with exact visuals/keyboard, skip impossible visibility checks, 300/300 lifecycle checks. No physical refresh claim.
- [FI rejected experiment](fi-targeted/FI-targeted-investigation.md), [final complete+degraded FI](FI-final2-qualification.md): 72/72 pages, 864/864 exact trusted reopens, unchanged finance outputs/requests; p95 favorable vs P3, strict timing inconclusive. Trace CPU reduction not sufficient to promote receipt/render experiment. All failed setup and adverse rows preserved.
- [Final corrected non-timed feature validation](Final2-offline-features.md); [raw safety receipts](results/final2-safety/), earlier preliminary [failure and control evidence](results/final-safety/).
- [Independent final static audit](independent-review/corrected-runtime-audit.json), [reproduction](REPRODUCE.md).

## Integrated market benchmark

- [Sequential complete statistical tables](results/market-final-sequential/Comparison.md) and [concurrent complete tables](results/market-final-concurrent/Comparison.md) include all five versions + P3 byte-identical A/A, observed medians/p95/p99, MAD, paired confidence intervals, workload/resource counters, tail-event counts and all raw data. 36/36 pages per mode, no invalids. Same History signatures throughout; concurrency one-loop fixed protocol separately from Phase3 three-loop stress.

All code, exact checkpoints, scripts, raw measurements and evidence live on this isolated GitHub review branch. No prior chat or ZIP download needed to resume. Do not repeat completed research unless new evidence warrants it; no automatic production deployment or Phase 5.
