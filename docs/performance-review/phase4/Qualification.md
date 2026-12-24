# Phase 4 final qualification — corrected locked runtime

**Production verdict: NO-GO (retain as best verified isolated review candidate).** All available offline correctness gates passed, substantial causal work reductions and inherited reliability fixes are verified. Native Windows Edge, macOS Safari/Dock, physical display and authenticated live-provider qualification remain unavailable. Cold/startup and several concurrent endpoints have adverse/inconclusive observations; the conditional deployment authority does not waive them. No production or backend changes.

## Exact frozen scope

Production `cfd94a894113f879f390e5ab47fd94e3e2fc0492`, Phase 1 `ad7d0f20e9dc7f43bd538052fecde1b544ebfb7e`, Phase 2 `98d73c400ac5da4ca5106488bef8cc2ece130dfa`, Phase 3 `9e1e30430e9832a326c74c6ed5cbf5dec9fa9325`, corrected P4 runtime `41f810a92c0994fb820035e1497206e066b90542`, tree `d860647a484810578775a331517e483fa15da0da`, build `20261224.143550.415`, fingerprint `421c91c7a0910d8a9e479fd2b9e401b88c843f46e9782dcad1cc222da9852f21`. Exact local lock `c67ec248`; published tree independently verified. Preserve first P4 lock `34a8115` and its unfavorable account test. No live login, credentials, paid requests, sealed holdout or new provider/dependency.

## Five-version matched integrated browser results

Actual Linux Chrome for Testing 151.0.7922.34; physically isolated network namespace, generated histories and mock SDK/providers, not native/real market. Six randomized Williams blocks × six arms per mode, P3-copy byte-identical. 36/36 valid each, 72/72 total, exact History summary every page. No discarded outliers or failed pages. Cells are pooled median / p95 / p99 (ms unless specified); p95 withheld below 20 events, p99 below 100. Startup/cold and first-History page counts are small; page block is inference unit. Full tables include MAD/min/max, tail threshold counts, sample sizes, paired differences vs every reference and exploratory block confidence intervals. No noise subtraction or equivalence inference. The concurrent one-loop DPR2 workload is separately matched, shorter than historic P3 three-loop stress.

### Sequential replay

[Full statistical tables](results/market-final-sequential/Comparison.md) and raw protocol/ledger.

| Metric | Production | Phase 1 | Phase 2 | Phase 3 | Phase 4 | P3 A/A | P4 vs main median | P4 vs P3 median |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Dashboard ready | 1,149.20 | 632.50 | 839.65 | 1,116.55 | 855.65 | 999.90 | -293.55 (-25.5%) | -260.90 (-23.4%) |
| Alpaca readiness | 1,643.05 | 997.75 | 1,242.00 | 1,528.65 | 1,232.20 | 1,470.35 | -410.85 (-25.0%) | -296.45 (-19.4%) |
| Cold ticker | 293.30 | 255.10 | 285.55 | 285.90 | 279.25 | 294.60 | -14.05 (-4.8%) | -6.65 (-2.3%) |
| Cached ticker | 284.10 / 451.60 / — | 64.05 / 113.90 / — | 66.50 / 267.30 / — | 83.60 / 245.30 / — | 70.55 / 206.60 / — | 86.50 / 202.40 / — | -213.55 (-75.2%) | -13.05 (-15.6%) |
| First Historical Validation | 215.50 | 179.60 | 154.85 | 162.25 | 150.50 | 193.50 | -65.00 (-30.2%) | -11.75 (-7.2%) |
| Reopen Historical Validation | 86.65 | 1.35 | 1.30 | 1.55 | 2.30 | 1.65 | -84.35 (-97.3%) | +0.75 (+48.4%) |
| Worker response | 44.80 / 355.50 / — | 26.50 / 309.00 / — | 22.60 / 326.30 / — | 26.40 / 321.80 / — | 33.90 / 264.10 / — | 17.30 / 335.10 / — | -10.90 (-24.3%) | +7.50 (+28.4%) |
| Watchlist DOM assignment | 20.30 / 103.30 / 292.10 | 20.60 / 106.30 / 182.40 | 21.50 / 119.80 / 240.60 | 21.40 / 105.80 / 213.60 | 21.20 / 52.90 / 205.20 | 21.20 / 92.90 / 154.30 | +0.90 (+4.4%) | -0.20 (-0.9%) |
| Timeframe switch frame | 18.55 / 72.80 / 138.30 | 21.45 / 43.80 / 121.70 | 17.40 / 43.10 / 121.50 | 21.25 / 67.50 / 132.90 | 17.90 / 50.10 / 146.40 | 17.40 / 34.80 / 65.20 | -0.65 (-3.5%) | -3.35 (-15.8%) |
| Hover frame | 22.50 / 57.40 / 123.40 | 18.80 / 46.80 / 97.30 | 19.00 / 59.60 / 117.00 | 17.80 / 39.10 / 75.70 | 18.20 / 39.30 / 92.90 | 18.35 / 47.00 / 81.00 | -4.30 (-19.1%) | +0.40 (+2.2%) |
| Zoom frame | 19.35 / 53.10 / 105.50 | 18.85 / 46.80 / 75.80 | 17.70 / 43.50 / 91.00 | 22.25 / 71.90 / 140.10 | 17.30 / 48.00 / 98.70 | 18.30 / 47.20 / 108.10 | -2.05 (-10.6%) | -4.95 (-22.2%) |
| Script duration (s) | 2.50 | 1.78 | 2.01 | 1.79 | 1.56 | 1.78 | -0.94 (-37.6%) | -0.24 (-13.1%) |
| Task duration (s) | 12.52 | 10.56 | 11.22 | 10.44 | 8.60 | 10.07 | -3.92 (-31.3%) | -1.84 (-17.6%) |
| Long tasks (count) | 45.00 | 33.50 | 48.00 | 42.50 | 23.00 | 36.50 | -22.00 (-48.9%) | -19.50 (-45.9%) |
| Ending JS heap (MiB) | 5.24 | 3.80 | 3.96 | 4.95 | 4.35 | 4.19 | -0.89 (-17.0%) | -0.60 (-12.2%) |
| Daily history calls | 9.00 | 3.00 | 3.00 | 3.00 | 3.00 | 3.00 | -6.00 (-66.7%) | +0.00 (+0.0%) |
| Selected quote calls | 3.00 | 3.00 | 3.00 | 3.00 | 3.00 | 3.00 | +0.00 (+0.0%) | +0.00 (+0.0%) |
| Timeframe DOM mutations | 750.00 | 270.00 | 270.00 | 270.00 | 90.00 | 270.00 | -660.00 (-88.0%) | -180.00 (-66.7%) |
| Same-history raster draws | 30.00 | 0.00 | 0.00 | 0.00 | 0.00 | 0.00 | -30.00 (-100.0%) | +0.00 (—) |
| Same-history DOM mutations | 330.00 | 0.00 | 0.00 | 0.00 | 0.00 | 0.00 | -330.00 (-100.0%) | +0.00 (—) |

Selected paired P4 minus P3 95% exploratory block intervals (ms/units as above). Intervals crossing zero do not prove nonregression.

| Metric | Median-difference interval | Pooled p95 difference interval |
|---|---:|---:|
| Dashboard ready | [-749.45, 452.85] | — |
| Alpaca readiness | [-1,036.75, 585.65] | — |
| Cold ticker | [-42.35, 29.75] | — |
| Cached ticker | [-59.32, 19.80] | [-209.30, 24.70] |
| First Historical Validation | [-108.25, 95.70] | — |
| Reopen Historical Validation | [-0.40, 8.48] | — |
| Worker response | [-1.95, 26.38] | [-193.80, -34.30] |
| Watchlist DOM assignment | [-6.10, 2.50] | [-72.90, -32.30] |
| Timeframe switch frame | [-10.88, 0.62] | [-35.00, 25.90] |
| Hover frame | [-2.80, 3.22] | [-12.00, 16.00] |
| Zoom frame | [-19.85, 0.90] | [-101.20, 24.00] |
| Script duration (s) | [-0.60, -0.04] | — |
| Task duration (s) | [-2.78, -0.87] | — |
| Long tasks (count) | [-31.00, -3.50] | — |
| Ending JS heap (MiB) | [-0.96, 0.13] | — |
| Daily history calls | [0.00, 0.00] | — |
| Selected quote calls | [0.00, 0.00] | — |
| Timeframe DOM mutations | [-180.00, -180.00] | — |
| Same-history raster draws | [-0.50, 0.00] | — |
| Same-history DOM mutations | [0.00, 0.00] | — |

### Concurrent replay

[Full statistical tables](results/market-final-concurrent/Comparison.md) and raw protocol/ledger.

| Metric | Production | Phase 1 | Phase 2 | Phase 3 | Phase 4 | P3 A/A | P4 vs main median | P4 vs P3 median |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Dashboard ready | 942.35 | 444.60 | 792.85 | 821.50 | 1,289.05 | 981.40 | +346.70 (+36.8%) | +467.55 (+56.9%) |
| Alpaca readiness | 1,316.85 | 800.65 | 1,359.55 | 1,374.70 | 1,942.05 | 1,546.20 | +625.20 (+47.5%) | +567.35 (+41.3%) |
| Cold ticker | 274.80 | 292.50 | 365.05 | 309.35 | 364.85 | 334.05 | +90.05 (+32.8%) | +55.50 (+17.9%) |
| Cached ticker | 305.45 / 727.20 / — | 80.75 / 241.20 / — | 120.15 / 450.90 / — | 87.65 / 487.00 / — | 89.80 / 231.80 / — | 107.50 / 302.90 / — | -215.65 (-70.6%) | +2.15 (+2.5%) |
| First Historical Validation | 272.90 | 172.25 | 229.30 | 265.55 | 227.30 | 217.45 | -45.60 (-16.7%) | -38.25 (-14.4%) |
| Reopen Historical Validation | 41.40 | 1.45 | 1.85 | 1.85 | 2.90 | 1.15 | -38.50 (-93.0%) | +1.05 (+56.8%) |
| Worker response | 26.40 / 312.70 / — | 26.80 / 210.80 / — | 32.00 / 589.00 / — | 42.30 / 556.90 / — | 33.00 / 361.10 / — | 27.20 / 350.80 / — | +6.60 (+25.0%) | -9.30 (-22.0%) |
| Watchlist DOM assignment | 41.40 / 138.30 / 253.10 | 36.30 / 105.50 / 231.50 | 41.30 / 151.50 / 347.60 | 46.00 / 158.60 / 292.20 | 40.00 / 142.30 / 242.60 | 43.30 / 144.20 / 256.70 | -1.40 (-3.4%) | -6.00 (-13.0%) |
| Timeframe switch frame | 37.40 / 107.20 / 197.40 | 28.40 / 58.00 / 96.30 | 38.45 / 128.50 / 169.80 | 40.65 / 111.30 / 277.60 | 30.55 / 86.90 / 165.20 | 38.90 / 107.90 / 250.70 | -6.85 (-18.3%) | -10.10 (-24.8%) |
| Hover frame | 37.35 / 112.80 / 220.80 | 35.15 / 92.30 / 164.70 | 37.25 / 103.70 / 200.70 | 41.10 / 123.40 / 233.90 | 36.50 / 123.60 / 197.40 | 39.75 / 107.70 / 189.10 | -0.85 (-2.3%) | -4.60 (-11.2%) |
| Zoom frame | 34.25 / 101.80 / 282.40 | 29.05 / 64.80 / 154.60 | 37.15 / 101.30 / 207.10 | 36.70 / 127.90 / 252.70 | 45.75 / 124.70 / 317.60 | 37.25 / 131.10 / 199.80 | +11.50 (+33.6%) | +9.05 (+24.7%) |
| Script duration (s) | 2.55 | 2.03 | 2.48 | 2.82 | 2.36 | 2.62 | -0.19 (-7.4%) | -0.47 (-16.5%) |
| Task duration (s) | 15.26 | 12.76 | 15.30 | 18.66 | 14.55 | 15.66 | -0.71 (-4.6%) | -4.11 (-22.0%) |
| Long tasks (count) | 77.50 | 58.00 | 79.50 | 110.00 | 78.50 | 85.50 | +1.00 (+1.3%) | -31.50 (-28.6%) |
| Ending JS heap (MiB) | 4.16 | 4.23 | 4.06 | 4.11 | 4.17 | 4.35 | +0.02 (+0.4%) | +0.06 (+1.5%) |
| Daily history calls | 9.00 | 3.00 | 3.00 | 3.00 | 3.00 | 3.00 | -6.00 (-66.7%) | +0.00 (+0.0%) |
| Selected quote calls | 4.00 | 4.00 | 4.00 | 4.00 | 4.00 | 4.00 | +0.00 (+0.0%) | +0.00 (+0.0%) |
| Timeframe DOM mutations | 750.00 | 270.00 | 270.00 | 270.00 | 90.00 | 270.00 | -660.00 (-88.0%) | -180.00 (-66.7%) |
| Same-history raster draws | 30.00 | 0.00 | 0.00 | 0.00 | 0.00 | 0.00 | -30.00 (-100.0%) | +0.00 (—) |
| Same-history DOM mutations | 330.00 | 0.00 | 0.00 | 0.00 | 0.00 | 0.00 | -330.00 (-100.0%) | +0.00 (—) |
| Post-GC heap delta (bytes) | 1,404,472.00 | 1,458,654.00 | 1,476,128.00 | 1,481,302.00 | 1,486,670.00 | 1,489,116.00 | +82,198.00 (+5.9%) | +5,368.00 (+0.4%) |
| Post-GC node delta | 935.00 | 935.00 | 935.00 | 935.00 | 935.00 | 936.00 | +0.00 (+0.0%) | +0.00 (+0.0%) |
| Post-GC listener delta | 3.00 | 3.00 | 3.00 | 3.00 | 3.00 | 3.00 | +0.00 (+0.0%) | +0.00 (+0.0%) |
| Mock quote records | 6,425.00 | 6,425.00 | 6,425.00 | 6,425.00 | 6,425.00 | 6,425.00 | +0.00 (+0.0%) | +0.00 (+0.0%) |

Selected paired P4 minus P3 95% exploratory block intervals (ms/units as above). Intervals crossing zero do not prove nonregression.

| Metric | Median-difference interval | Pooled p95 difference interval |
|---|---:|---:|
| Dashboard ready | [-137.95, 581.80] | — |
| Alpaca readiness | [-267.70, 819.50] | — |
| Cold ticker | [-183.50, 169.65] | — |
| Cached ticker | [-94.43, 51.07] | [-362.50, 203.20] |
| First Historical Validation | [-86.05, 130.10] | — |
| Reopen Historical Validation | [-27.40, 7.60] | — |
| Worker response | [-55.55, 10.00] | [-772.90, 307.60] |
| Watchlist DOM assignment | [-23.10, 16.80] | [-52.80, 10.20] |
| Timeframe switch frame | [-30.10, -0.78] | [-49.00, 6.20] |
| Hover frame | [-29.63, 25.83] | [-77.30, 43.90] |
| Zoom frame | [-21.52, 45.93] | [-64.20, 112.10] |
| Script duration (s) | [-1.11, 0.58] | — |
| Task duration (s) | [-5.89, 5.40] | — |
| Long tasks (count) | [-71.00, 61.50] | — |
| Ending JS heap (MiB) | [-0.42, 0.46] | — |
| Daily history calls | [0.00, 0.00] | — |
| Selected quote calls | [-0.50, 0.00] | — |
| Timeframe DOM mutations | [-180.00, -180.00] | — |
| Same-history raster draws | [-0.50, 0.00] | — |
| Same-history DOM mutations | [0.00, 0.00] | — |
| Post-GC heap delta (bytes) | [-14,584.00, 43,864.00] | — |
| Post-GC node delta | [-1.00, 1.00] | — |
| Post-GC listener delta | [0.00, 0.00] | — |
| Mock quote records | [0.00, 0.00] | — |

## Material category verdicts

| Category | Verdict and evidence |
|---|---|
| Cached ticker / Historical Validation | **Confirmed benefit vs production**. Sequential median 284.10→70.55 ms (−75.17%) and 86.65→2.30 ms (−97.35%); paired CIs vs main exclude zero. Concurrent 305.45→89.80 ms and 41.40→2.90 ms. Small adverse differences vs P3 on cached History (absolute +0.75/1.05 ms) and concurrent ticker (+2.15 ms), inconclusive. Daily history calls median 9→3; retained same-session integrity. |
| Startup / mock Alpaca readiness | **Inconclusive with adverse concurrent arm**. Sequential P3→P4 ready 1116.55→855.65 and Alpaca 1528.65→1232.20, while concurrent mode startup (measured before injected traffic) 821.50→1289.05 and Alpaca 1374.70→1942.05; both worsened vs main in that mode. Paired intervals include zero; A/A also varies. Separate cold profiles identified shared layout reads and direct timer overshoot, but no candidate-specific causal source. No broad startup delay, prewarming, or weakening readiness admitted. |
| Cold ticker | **Inconclusive / adverse concurrent point**. Sequential 293.30→279.25 ms vs main, concurrent 274.80→364.85; against P3 285.90→279.25 and 309.35→364.85. Paired intervals include zero. Dedicated distinct-symbol cold study P3 improved descriptive points, all exact. Do not call cold ticker universally faster. |
| Timeframe switching | **Confirmed work reduction, favorable concurrent median vs P3**. Same 30 draws, 270→90 mutations per page; exact keyboard/raster. Concurrent median 40.65→30.55 paired CI [−30.10,−0.78]; p95 111.30→86.90 but CI crosses zero. Sequential p99 132.9→146.4 adverse. Dedicated larger targeted 16-page matrix confirms 540→180 mutations per 60 transitions. |
| Chart hover / zoom / watchlist | **Mixed**. Sequential watch p95 105.8→52.9 paired tail interval [−72.9,−32.3], but p99 213.6→205.2 vs P3 and 154.3 A/A. Concurrent watch p95 158.6→142.3; hover median improves 41.1→36.5 but p95 123.4→123.6; zoom median 36.7→45.75 and p99 252.7→317.6 adverse, interval includes zero. No physical frame-rate claim. |
| First analytical snapshot / worker | **Confirmed local cold computation gain retained; end-to-end worker mixed**. 60-block VM first median/p95 P2 89.88/218.74→P3 44.39/101.72. Exact P4 component control 48.47/89.96. Worker handler first median 109.55→67.51 (P3); P4 65.99; cold roundtrip and warm tail mixed, no universal improvement. Final browser sequential worker median 26.4→33.9 but p95 321.8→264.1; concurrent 42.3→33.0 p95 556.9→361.1, uncertain tail. No engine modifications. |
| Company Information | **Functional PASS; earlier adverse p95 not reproduced; strict timing inconclusive**. 72/72 pages, 864/864 correct measured reopens. Direct production/P1/P2/P3/P4 degraded median/p95 26.85/70.10, 28.75/91.10, 31.70/110.20, 27.35/79.20, 26.70/68.70. Complete warm 27.65/56.90, 26.20/79.60, 27.05/65.40, 28.95/76.60, 24.10/60.20. Complete p95 +3.3 versus main; intervals include zero. Reject extra warm-render receipt patch despite 19/19 semantic cases, one fewer render and lower trace CPU; not sufficient end-to-end advantage. FI financial source selection, normalizer, layouts, caching and recovery preserved. |
| Memory / session stability | **Bounded in tested scenarios, not real-hours proof**. Six stress pages/arm all yield +3 post-GC listeners, +935 nodes (populated UI vs startup), no extra frames/documents; P4 heap delta 1,486,670 vs P3 1,481,302 and main 1,404,472 bytes, +5.9% descriptive vs main, actual retained diagnosis not leak evidence. 300 chart scope cycles, 100 accelerated reconnects plus owner rotations per build, eight-hour accelerated handler synthetic accepted/rejected stream and heap records; no assertion of true market-hours browser/GPU stability. |
| Provider accuracy / recovery | **Verified inherited correctness fixes.** Old credential dispatch prevented before transport, stale and same-time cooldown ownership protected, accepted explicit 429 holdoff maintained across same-scope transient recreation. Physically disconnected exact provider witness two old/new dispatches→one, 429 four→two. Actual portfolio interleavings before/during/after previously failed 2/3 P3 and preliminary P4; corrected all 3/3, expected 2 history reads and no old rows; eight original scope cases and 4 additional cases pass. No rate-budget/entitlement bypass, cross-account data sharing, extra keys or provider fees. |

## Resource and source size

All five versions use the same 20 release-fingerprint assets. Sum of uncompressed file bytes and sum of separate gzip -9 encodings (not actual network transfer):

| Version | Raw bytes | Gzip bytes |
|---|---:|---:|
| main | 1,293,440 | 444,691 |
| p1 | 1,033,487 | 279,936 |
| p2 | 1,035,562 | 280,622 |
| p3 | 1,039,122 | 281,834 |
| p4 | 1,041,822 | 282,651 |

P4 compared with P3 +2,700 raw bytes / +817 gzip; compared with main −251,618 raw / −162,040 gzip. No new runtime dependency or backend service. Final sequential script time 2.50→1.56 s vs main, P3 1.79→1.56; long tasks 45→23 and P3 42.5→23. Concurrent CPU and zoom/startup not universally favorable; all distributions and A/A controls in full tables.

## Exact corrected engineering/functional validation

- 207/207 unit tests, 270/270 exact Shelf Lean V5.1.1 synthetic snapshots, 150 exact sync + worker comparisons per each P1/P2/P3/P4 vs production (same fixture, not independent real market predictions), 5 malformed worker rejections each, 20,820 calendar comparisons, 3,042 calendar boundaries, 16 History reopening checks. Release fingerprint recomputed; engine bundle and actual protected financial/SEC history bytes unchanged (4,377 reports +26 pin shards preserved; only authorized historical manifest sharding from earlier phase). No sealed data accessed.
- Six existing offline functional suites pass on corrected exact lock (FI, SEC history, Calendar, retired panel, Journal keyboard CRUD, two-tab chronology/reconnect); original notes pointer witness still times out after auto pagination correctly loaded all 25 titles and removes button. Retained as diagnostic, not misclassified as pointer pass. All 8 history-scope cases corrected, selected quote wrong-symbol withheld, overview account cache isolation/signed-out card behavior pass. Earlier preliminary lock failed one account fixture; separate controlled P3/P4 interleavings reproduced inherited race and verified corrected variant; retain raw failures. No non-timed feature result interpreted as hardware latency.
- All integrated concurrent pages ingest 6,425 generated records per arm per page (257 ×25), 38,550 per arm across six pages, 231,300 across all six arms. Exact latest stamps and History summaries; intentional UI coalescing does not render every intermediate record. Mock watch assignment counts and isolated canceled requests vary; no blanket network reduction claim. 72 full integrated fresh pages plus 72 FI pages, 36 startup pages, 16 chart-focused pages, 15/16 targeted FI experiment valid; failed prime retained. Local direct/worker studies passed same synthetic computations; full logs archived.
- Independent static final lock audit verifies exact public tree, approved patches only, 20 release asset fingerprint, correct cache URLs, protected independent FI/SEC/engine/Vault/account/Software Update code, unchanged main. The portfolio correction retains existing authorized same-UID reset, auth listener and 300ms poll fallback; not a claim all possible account mutations dispatch a new event. No owner sign-in or actual provider entitlement verified.

## Decision and remaining owner-dependent gate

**NO-GO for production now.** Prefer corrected P4 as the best tested research candidate, not an auto-release. Remaining cold/startup concurrent adverse points, mixed zoom and worker warm tails and strict nonregression uncertainty cannot be erased or conclusively attributed. Some earlier Phase3 concerns did not replicate; avoid statistically insignificant optimization cycles. No material numerical or data accuracy regression in admitted fixtures, but native and authenticated live gates remain untested. Preserve main and rollback. See [release/rollback and single consolidated owner validation request](Release-Phase4.md). No production merge, Pages push, Cloud Shell, backend or account access.
