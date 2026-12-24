# Phase 5 final matched comparison

> **Deployment update (2026-12-24):** Owner subsequently explicitly waived the named native/live pre-deployment checks, accepted documented timing uncertainty, and authorized exact frozen P4 runtime. PR #72 merged, Pages run 51621510270 succeeded, actual public assets matched build `20261224.143550.415` (56/56). See [controlled deployment and rollback record](deployment/README.md). The historical qualification verdict and unavailable tests below remain as originally reported.

No runtime modifications justified. **Phase 5 candidate is exact frozen Phase 4**, public runtime `41f810a92c0994fb820035e1497206e066b90542`. Phase 5 evidence-only branch; P4 legacy test results remain attached to exact same bytes. Do not manufacture another Phase 5 benchmark column or pool different protocols. The table below is the previous definitive five-version matched study, with P5 explicitly aliasing P4. New targeted P5 startup/cold and zoom repeat results are reported separately. Production still cfd94a894113f879f390e5ab47fd94e3e2fc0492.

## Phase 4 exact five-version matched benchmark (reused, not rerun)

Actual Linux headless Chrome for Testing 151.0.7922.34, physically disconnected generated synthetic SDK/provider histories, six balanced matched blocks per mode, 36/36 valid each, identical History summaries. Medians / p95 / p99 (ms unless stated); tails withheld when <20/<100 pooled events; repeated interactions within pages dependent. P3 copy is identical A/A. [Phase 4 full statistical tables](../phase4/Qualification.md) include paired block uncertainty, resource counters, all negative results and full protocol. Neither native devices nor live providers represented. P5 has **no independently repeated broad runtime arm** because runtime is exactly P4.

### Sequential matched results

| Metric | Production | P1 | P2 | P3 | P4 = P5 retained | P3 A/A |
|---|---:|---:|---:|---:|---:|---:|
| Dashboard ready | 1,149.20 | 632.50 | 839.65 | 1,116.55 | 855.65 | 999.90 |
| Alpaca ready | 1,643.05 | 997.75 | 1,242.00 | 1,528.65 | 1,232.20 | 1,470.35 |
| Cold ticker | 293.30 | 255.10 | 285.55 | 285.90 | 279.25 | 294.60 |
| Cached ticker | 284.10 / 451.60 / — | 64.05 / 113.90 / — | 66.50 / 267.30 / — | 83.60 / 245.30 / — | 70.55 / 206.60 / — | 86.50 / 202.40 / — |
| First Historical Validation | 215.50 | 179.60 | 154.85 | 162.25 | 150.50 | 193.50 |
| Cached Historical Validation | 86.65 | 1.35 | 1.30 | 1.55 | 2.30 | 1.65 |
| Worker response | 44.80 / 355.50 / — | 26.50 / 309.00 / — | 22.60 / 326.30 / — | 26.40 / 321.80 / — | 33.90 / 264.10 / — | 17.30 / 335.10 / — |
| Watchlist DOM assignment | 20.30 / 103.30 / 292.10 | 20.60 / 106.30 / 182.40 | 21.50 / 119.80 / 240.60 | 21.40 / 105.80 / 213.60 | 21.20 / 52.90 / 205.20 | 21.20 / 92.90 / 154.30 |
| Timeframe frame | 18.55 / 72.80 / 138.30 | 21.45 / 43.80 / 121.70 | 17.40 / 43.10 / 121.50 | 21.25 / 67.50 / 132.90 | 17.90 / 50.10 / 146.40 | 17.40 / 34.80 / 65.20 |
| Hover frame | 22.50 / 57.40 / 123.40 | 18.80 / 46.80 / 97.30 | 19.00 / 59.60 / 117.00 | 17.80 / 39.10 / 75.70 | 18.20 / 39.30 / 92.90 | 18.35 / 47.00 / 81.00 |
| Zoom frame | 19.35 / 53.10 / 105.50 | 18.85 / 46.80 / 75.80 | 17.70 / 43.50 / 91.00 | 22.25 / 71.90 / 140.10 | 17.30 / 48.00 / 98.70 | 18.30 / 47.20 / 108.10 |
| Script duration (s) | 2.50 | 1.78 | 2.01 | 1.79 | 1.56 | 1.78 |
| Task duration (s) | 12.52 | 10.56 | 11.22 | 10.44 | 8.60 | 10.07 |
| Long tasks (count) | 45.00 | 33.50 | 48.00 | 42.50 | 23.00 | 36.50 |
| Ending JS heap (MiB) | 5.24 | 3.80 | 3.96 | 4.95 | 4.35 | 4.19 |
| Daily history calls | 9.00 | 3.00 | 3.00 | 3.00 | 3.00 | 3.00 |
| Selected quote calls | 3.00 | 3.00 | 3.00 | 3.00 | 3.00 | 3.00 |
| Timeframe DOM mutations | 750.00 | 270.00 | 270.00 | 270.00 | 90.00 | 270.00 |
| Same-history canvas draws | 30.00 | 0.00 | 0.00 | 0.00 | 0.00 | 0.00 |
| Same-history DOM mutations | 330.00 | 0.00 | 0.00 | 0.00 | 0.00 | 0.00 |

### Concurrent matched results

| Metric | Production | P1 | P2 | P3 | P4 = P5 retained | P3 A/A |
|---|---:|---:|---:|---:|---:|---:|
| Dashboard ready | 942.35 | 444.60 | 792.85 | 821.50 | 1,289.05 | 981.40 |
| Alpaca ready | 1,316.85 | 800.65 | 1,359.55 | 1,374.70 | 1,942.05 | 1,546.20 |
| Cold ticker | 274.80 | 292.50 | 365.05 | 309.35 | 364.85 | 334.05 |
| Cached ticker | 305.45 / 727.20 / — | 80.75 / 241.20 / — | 120.15 / 450.90 / — | 87.65 / 487.00 / — | 89.80 / 231.80 / — | 107.50 / 302.90 / — |
| First Historical Validation | 272.90 | 172.25 | 229.30 | 265.55 | 227.30 | 217.45 |
| Cached Historical Validation | 41.40 | 1.45 | 1.85 | 1.85 | 2.90 | 1.15 |
| Worker response | 26.40 / 312.70 / — | 26.80 / 210.80 / — | 32.00 / 589.00 / — | 42.30 / 556.90 / — | 33.00 / 361.10 / — | 27.20 / 350.80 / — |
| Watchlist DOM assignment | 41.40 / 138.30 / 253.10 | 36.30 / 105.50 / 231.50 | 41.30 / 151.50 / 347.60 | 46.00 / 158.60 / 292.20 | 40.00 / 142.30 / 242.60 | 43.30 / 144.20 / 256.70 |
| Timeframe frame | 37.40 / 107.20 / 197.40 | 28.40 / 58.00 / 96.30 | 38.45 / 128.50 / 169.80 | 40.65 / 111.30 / 277.60 | 30.55 / 86.90 / 165.20 | 38.90 / 107.90 / 250.70 |
| Hover frame | 37.35 / 112.80 / 220.80 | 35.15 / 92.30 / 164.70 | 37.25 / 103.70 / 200.70 | 41.10 / 123.40 / 233.90 | 36.50 / 123.60 / 197.40 | 39.75 / 107.70 / 189.10 |
| Zoom frame | 34.25 / 101.80 / 282.40 | 29.05 / 64.80 / 154.60 | 37.15 / 101.30 / 207.10 | 36.70 / 127.90 / 252.70 | 45.75 / 124.70 / 317.60 | 37.25 / 131.10 / 199.80 |
| Script duration (s) | 2.55 | 2.03 | 2.48 | 2.82 | 2.36 | 2.62 |
| Task duration (s) | 15.26 | 12.76 | 15.30 | 18.66 | 14.55 | 15.66 |
| Long tasks (count) | 77.50 | 58.00 | 79.50 | 110.00 | 78.50 | 85.50 |
| Ending JS heap (MiB) | 4.16 | 4.23 | 4.06 | 4.11 | 4.17 | 4.35 |
| Daily history calls | 9.00 | 3.00 | 3.00 | 3.00 | 3.00 | 3.00 |
| Selected quote calls | 4.00 | 4.00 | 4.00 | 4.00 | 4.00 | 4.00 |
| Timeframe DOM mutations | 750.00 | 270.00 | 270.00 | 270.00 | 90.00 | 270.00 |
| Same-history canvas draws | 30.00 | 0.00 | 0.00 | 0.00 | 0.00 | 0.00 |
| Same-history DOM mutations | 330.00 | 0.00 | 0.00 | 0.00 | 0.00 | 0.00 |
| Post-GC heap delta (bytes) | 1,404,472.00 | 1,458,654.00 | 1,476,128.00 | 1,481,302.00 | 1,486,670.00 | 1,489,116.00 |
| Post-GC node delta | 935.00 | 935.00 | 935.00 | 935.00 | 935.00 | 936.00 |
| Post-GC listeners delta | 3.00 | 3.00 | 3.00 | 3.00 | 3.00 | 3.00 |
| Synthetic quote records | 6,425.00 | 6,425.00 | 6,425.00 | 6,425.00 | 6,425.00 | 6,425.00 |

## Company Information, exact prior matched study (reused)

| Mode (median/p95 ms) | Production | P1 | P2 | P3 | P4 = P5 | P3 A/A |
|---|---:|---:|---:|---:|---:|---:|---:|
| Degraded earnings, cached SEC | 26.85/70.10 | 28.75/91.10 | 31.70/110.20 | 27.35/79.20 | 26.70/68.70 | 33.30/79.30 |
| Fully warm | 27.65/56.90 | 26.20/79.60 | 27.05/65.40 | 28.95/76.60 | 24.10/60.20 | 30.20/88.20 |

72/72 pages and 864/864 correct reopens in original P4 report; no repeated FI research. Full evidence [here](../phase4/FI-final2-qualification.md); strict nonregression inconclusive, no change to financial calculations/renderer.

## New Phase 5 targeted startup/cold matched study

| Metric (ms) | Production | P3 | P4/P5 | P4 identical copy | Paired P4−P3 median [95% descriptive CI] |
|---|---:|---:|---:|---:|---:|
| Dashboard-ready | 732.55 | 920.65 | 705.10 | 936.25 | −152.35 [−705.20,+190.30] |
| Alpaca-ready | 1198.40 | 1437.90 | 1070.55 | 1210.80 | −170.40 [−932.80,+2.60] |
| Cold page median (3 selections) | 294.30 | 273.90 | 292.60 | 353.40 | +17.45 [−104.20,+52.80] |
| Pooled cold median/p95 (24 events per arm) | 300.05/630.20 | 286.55/557.10 | 296.50/426.60 | 300.90/857.50 | p95 Δ −130.50 [−300.30,+117.50] |
| First cold, TEST | 433.95 | 405.70 | 300.85 | 427.20 | −73.10 [−252.70,−39.50] |
| Second cold, ABCD | 289.60 | 273.90 | 299.60 | 353.40 | −4.15 [−177.70,+52.80] |
| Third cold, WXYZ | 272.20 | 248.50 | 290.70 | 253.35 | +52.00 [+11.40,+102.00] |

32/32 fresh independent page processes, 8 balanced four-arm blocks, two fixed campaigns; exact adverse concurrent prefix but **before** later traffic, no additional stress workload. No startup native/real network claim. Prior P4 adverse startup/Alpaca/cold aggregate did not reproduce; identical copy shows substantial spread, including cold p95 857.50 vs candidate 426.60. Individual third cold paired adverse interval is exploratory/unadjusted; meets review trigger, copy third near P3, no stable causal regression identified. All three selected mock history/quote calls each exact per page. Pressure counters unavailable; no attribution to OS scheduling/GC without evidence. [Full stage, order, raw and uncertainty tables](startup/startup-prefix-results.md).

## New Phase 5 isolated zoom study

| Mode (median/p95/p99 ms) | P3A | P3B byte-identical | P4 = P5 |
|---|---:|---:|---:|
| Concurrent | 48.00 / 174.90 / 249.90 | 38.50 / 140.20 / 249.20 | 43.85 / 160.40 / 227.60 |
| Quiet median | 17.95 | 19.25 | 23.00 |

18/18 valid pages, 6 matched blocks, 360 quiet and 360 concurrent inputs per arm (2,160 measured total), plus two separately profiled diagnostic pages. P3A→P4 concurrent paired median −3.05 [−20.58,+12.30], p95 −2.15 [−127.75,+15.80]. P3B→P4 median +1.70 [−3.48,+16.98], p95 −5.70 [−69.35,+38.95]. Identical A/A median Δ−4.75 [−25.13,+3.35], p95 Δ−30.2 [−66.45,+18.65]. Quiet adverse median +2.23 [−0.33,+19.62] vs P3A and +3.05 [+0.80,+12.62] vs P3B; pooled quiet p95 +24.1ms vs P3A, paired +19.15 [−42.65,+67.4]. Quiet tail meets review trigger, remains inconclusive; do not guarantee nonregression. Exact geometry/data/reset/keyboard/raster and chronological 25-symbol quote receipts, exact 60 draws/120 mutations/group. Full setup call signature exact only 2/6 blocks because extra mock startup SPCX fallback batch occurred 0/6 P3A, 2/6 P3B, 4/6 P4; selected TEST calls identical. No claim exact all-request parity or causation from scheduling alone. [Full report, raw and profiles](Zoom-qualification.md).

## Resource and maintainability comparison

| Version | Raw bytes, 20 fingerprint assets | Local gzip-6 estimate |
|---|---:|---:|
| Production | 1,293,440 | 445,391 |
| P1 | 1,033,487 | 280,585 |
| P2 | 1,035,562 | 281,267 |
| P3 | 1,039,122 | 282,474 |
| P4 = P5 | 1,041,822 | 283,286 |

Exact frozen existing code ~19.45% smaller raw and ~36.40% smaller local gzip-6 vs main; P4 gzip +0.29% vs P3. Sum of individually compressed assets, not actual transfer. Phase 4 report uses gzip-9, so gzip values differ by method, not source. 26 separate lazy SEC pin index assets 266,561 raw /165,914 gzip-6, retained from P1; 4,377 SEC report bytes unchanged. Same three existing pinned Firebase SDK references; no new dependency, API key, subscription or service. P5 adds only research evidence and offline component tools; exact runtime has no changed code, hence no new maintenance burden. Prior injected concurrent stress post-GC listener/node counts stable, P4 heap size difference vs main documented in previous complete matched study; no real overnight native session claim. [Reproducible size/audit details](engine/README.md).

## Verdicts

- **Confirmed retained improvements** under offline benchmark: cached switching −75.2% and cached History −97.3% vs main sequential, 9→3 selected daily history calls (66.7% reduction in matched fixture), 750→90 timeframe DOM mutations (88%), redundant same-history redraw 30→0; exact V5.1.1 parity. Prior scope/portfolio/429 correctness fixes remain exact.
- **Startup/Alpaca/cold:** earlier aggregate adverse results not reproduced in exact-prefix study; uncertainty remains (not formal equivalence). Retain individual adverse third selection and same-byte variance; no evidence-backed new architecture.
- **Zoom:** adverse concurrent point does not consistently reproduce; quiet median/p95 unfavorable in targeted study, no direct code regression established. No material deterministic functional defect; maintain review risk and observe real device.
- **Provider/security/live/native:** archived offline tests and public read-only CORS only; actual authenticated candidate gate and native Edge/Safari/Dock/physical display still untested. No private account, no live provider POST or key. **Unavailable, not passed.**
- **Final decision: NO-GO for production pending remaining applicable gates.** Retain exact P4 runtime as P5 candidate; no further synthetic optimization cycles unless independent native/live evidence identifies real material problem. See [release and rollback plan](Release-Phase5.md).
