# Phase 3 final engineering review — locked candidate

## Frozen scope and accepted work

Six independent specialists plus integration reviewed current production, Phase 1, Phase 2 and Phase 3. Exact deployed static baseline verified by [eleven public-byte checks](results/public-baseline.txt). Same production engine source/bundle, protected SEC report tree and existing backend/provider configuration. Locked runtime 81c4674 (public exact tree checkpoint 01fcf08). The independent asset audit checked the actual HTML preload/script and nested Worker/calendar keys across all four trees. No stale mixed build token, no source or API dependency expansion. No real account login, holdout, real market observation, new paid provider or backend change.

| Deterministic causal work (same source fixture) | Current/P1/P2 references | Phase 3 |
|---|---:|---:|
| 750-session first lookup Intl.formatToParts | 3,005 calls in each | 5 |
| 61-session first lookup | 249 calls in each | 5 |
| 120 historical hover frames repeated full history visits | 90,000 in each | 0 |
| Same hover viewport array constructions | 120 in each | 0 |
| Geometry-identical fresh engine snapshot raster draws (60 events) | 60 in each | 0 |
| 242 live intraday render timestamp formats | 3,144 in each | 443; all frames still drawn |
| Snapshot data/visual witness | same synthetic data | all nine four-arm canvas+visible-state hashes exact |
| 30 chart account/ticker cycle lifecycle | bounded expected state | exact reset 30/30, no listener growth, no stale accepted late owner response |
| Authorized overview card additions (two initial paths) | P2: 16 per startup | 4 |
| Same-layout credential resets, card additions | P2: 8 across two | 0 |
| Unauthorized bootstrap logo requests in fixture | P2: 3 | 0 |
| Logout old overview quote nodes | P2 retained hidden old data in 2/2 cases | cleared in 2/2; next scoped account restores only its own cached quotes |

The calendar work witness includes malformed/outside-calendar time, reversed clocks, DST, early-close and defensive-copy controls; 3,042 exact matched comparisons and 302 mutation safety checks. These count removed actual operations, not 600× end-to-end acceleration. Calendar source dates and thresholds remain identical. Chart memo is one active selection/viewport/overlay, weak keyed time labels, exact effective-time check and scope reset; no persistent credential/market store. Overview only affects public card DOM and hidden quote cleanup, not authentication or provider transport. Earlier overview browser witness intercepted HTTP/WS and blocked DNS; it did not prove OS physical isolation. No signed-in logo wire reduction claimed. Review [specific source/test evidence](README.md).

## Independent cold/startup/architecture decisions

Both cold selection alternatives were tested and rejected. Input coalescing removed one empty engine+two chart sync calls but 750-row synthetic verified-ready point estimates worsened 747→1,240 ms, 210-row slow quote 656→823 ms with wide matched uncertainty and strong same-byte control noise. Simpler blank-chart duplication experiment 64→46 calls in a single functional pair, no reliable end-to-end timing, exceptional reset-safety complexity. Preserve exact raw controls, failures and patches in [cold experiments](cold-experiments/Cold-path-review.md). Vault idempotence removed 530 setter calls across 26 contrived hidden-settings render transitions, not proven useful to real startup. Do not promote. Speculative worker prewarming, weakening defensive identity polling, persistent-cache/representation rewrites and framework additions screened out absent evidence. No UI or financial-methodology redesign.

## Company Information investigation and matched four-arm qualification

The Phase 2 timing tail replicated in neither a later historical repetition nor byte-identical controls consistently. Traces on both historical versions showed identical call counts (four FI render passes per degraded request) and shared layout work; source for the entire cached FI render path unchanged. The old fixture passed empty/invalid Finnhub earnings responses, so it was measuring warm SEC but live earnings recovery. New complete-warm and separately degraded scenarios use an independent expected eight-card/bar/consensus values witness, actual connected nodes and request counters. All 32 fresh pages, 320 trusted measured reopens, correct output. Zero new request during complete-warm opens; failed EPS history one expected retry per degraded reopen, unchanged across arms.

| Click→matching cached DOM (ms) | Main median / p95 | Phase 1 | Phase 2 | Phase 3 |
|---|---:|---:|---:|---:|
| Fully warm SEC + earnings | 32.05 / 102.8 | 34.05 / 112.4 | 39.10 / 72.0 | 31.70 / 83.5 |
| Warm SEC, earnings failure/recovery | 27.15 / 93.2 | 24.45 / 65.5 | 30.80 / 63.9 | 34.40 / 99.2 |

Phase3−Phase2 paired medians complete −4.80 ms [−12.0,+4.4], degraded +3.35 ms [−5.85,+39.65]; both inconclusive. Degraded candidate two ≥150ms DOM events, P2 zero; tail nonregression unproven. Earlier historical A/A copy main apparent −8.65ms paired despite identical bytes. No causal candidate-specific new financial render work, no FI runtime edit or fabrication. See [complete raw qualification](FI-qualification.md); do not claim all FI tail risk resolved.

## Matched market replay (all four versions)

[Complete tables](results/market-four-arm/Comparison.md), [fixed protocol](results/market-four-arm/protocol.json), losslessly compressed raw pages (`trials.jsonl.gz`). All 16/16 fresh pages valid, four balanced blocks, identical History summaries. All mock history/quote and archive guards remain active. Actual visible-chart input/frame callbacks and static synthetic quote data; do not call this native physical display time or live market latency. The same fixed sequential replay scenario across all four versions is distinct from the later concurrent stress scenario. Pooled medians, tails and matched exploratory intervals for every metric retained in the detailed table.

| Metric median (ms unless labeled) | Production | Phase 1 | Phase 2 | Phase 3 | P3 vs P2 |
|---|---:|---:|---:|---:|---:|
| Cold selection to usable chart | 249.15 | 328.25 | 323.60 | 294.70 | −8.9%, paired +0.90 [−131.50,+64.30] ms |
| Cached selection | 277.30 | 98.95 | 103.50 | 62.70 | −39.4%; paired −55.13 [−74.40,+33.70] |
| Cached selection p95 | 516.80 | 257.00 | 254.20 | 105.10 | −58.7% (24 clicks per arm) |
| First Historical Validation | 282.90 | 232.45 | 224.40 | 137.90 | −38.5%, paired −86.50 [−213.60,−47.60] |
| Cached Historical Validation | 47.40 | 3.00 | 9.60 | 1.20 | −87.5%, paired −5.90 [−24.10,−0.90] |
| Worker response | 41.60 | 32.20 | 47.30 | 19.80 | −58.1%, paired −36.28 [−127.40,−8.65] |
| Mock body dashboard-ready | 676.05 | 886.15 | 655.20 | 741.95 | +13.2%, paired +52.70 [−94.80,+248.40] |
| Mock Alpaca ready | 997.60 | 1316.25 | 1010.90 | 1210.45 | +19.7%, paired +199.55 [−94.00,+421.80] |
| Watchlist DOM assignment p95 / p99 | 99.9 /268.2 | 127.9 /245.0 | 82.5 /298.9 | 98.5 /191.4 | mixed; p95 +16 ms, p99 −107.5 ms |
| Repeated daily history calls | 9 | 3 | 3 | 3 | exact preserved |
| Selected quote calls | 3 | 3 | 3 | 3 | exact preserved |
| Identical-history canvas draws / DOM mutations | 30/330 | 0/0 | 0/0 | 0/0 | exact preserved |
| Main-thread script time (seconds) | 1.90 | 2.19 | 2.10 | 1.58 | −25.1%, interval includes zero |
| Long tasks per page | 33.5 | 55.5 | 36.0 | 28.5 | −20.8%, interval includes zero |
| Main JS heap ending MiB (not total) | 4.81 | 5.01 | 4.39 | 4.73 | +7.8%, uncertain |

The strongest matched gains versus production are cached selection (−77.4%; paired −213.10 [−358.15,−191.45] ms), reduced request counts and unchanged-history draws, and History reopening. Versus Phase 2, lower worker/History latencies accompany causal calendar/geometry work removal; the ordinary cold and startup endpoints remain inconclusive, including unfavorable startup point estimates. Watchlist p95 and timeframe p99 do not universally improve, while hover median and script work have favorable point estimates. Nodes delta before explicit collection is 763→1,254 P2/P3 (paired +465.5 [200,669]); this is a real diagnostic concern, but counts include unreclaimed DOM and are not evidence of a leak by themselves. Dedicated concurrent stress post-GC evidence is separate; report unfavorable memory findings. Absolute and relative all-arm contrasts are in the unabridged table. Small page blocks and shared-host scheduling preclude hard latency or refresh-rate SLAs.

## Dedicated 24-block local compute replay

All 24 matched, interleaved fresh Node VM blocks reproduced exact synthetic 750-bar analytical snapshots across each of the four builds. See [raw measurements](results/engine/calendar-compute-bench.json), exact operation-count [calendar replay](results/engine/final-calendar-cold.json) and scripts. No other timing workloads concurrent. These are local computation, not provider/network/browser latency.

| Local operation median ms | Production | Phase 1 | Phase 2 | Phase 3 |
|---|---:|---:|---:|---:|
| Cold calendar sequence (1 then 750 sessions) | 50.70 | 41.18 | 54.51 | 7.71 |
| First 750-bar synchronous technicalSnapshot | 113.53 | 86.76 | 88.28 | 50.26 |

Phase3−Phase2 calendar paired median −39.58 ms [−54.75,−34.60]; p95 113.82→31.80 ms. First complete snapshot paired −35.84 [−41.45,−29.73]; **snapshot p95 worsened 160.78→320.32 ms** (two early candidate observations 320.32 and 436.09 ms, retained, cause not established). Warm calendar median 0.028→0.088 ms, paired +0.057 [0.051,0.067], p95 0.078→2.136 ms. The warm absolute work count did not change; prior Phase1/2 calendar bytes are identical, so do not attribute the warm difference to a new deterministic operation. P99 withheld (24 samples per arm). Raw orders and all unfavorable results retained; no causal GC/scheduler attribution without trace. This supports a substantial first-path calendar gain and lower snapshot median, not universal latency nonregression.

## Concurrent quote/update and interaction stress

[Full four-arm stress table](results/market-stress/Comparison.md), [protocol](results/market-stress/protocol.json) and lossless `trials.jsonl.gz`. One fresh DPR2 page per revision (descriptive, not matched statistical inference). After admitting the three cold selected quotes, expanded watchlist and streamed fixed batches during repeated selections, hover/zoom/timeframe changes, History and menus. All 4/4 valid pages, **725 batches ×25 =18,125 synthetic quote records per revision**, identical final accepted timestamp for every watchlist ticker and identical History summaries. The UI intentionally coalesces visual assignments, not every intermediate event appears in the DOM. Scope correctness remains protected separately through distinct-symbol fixtures. No real market data or physical display claim.

| Stress observation | Main | Phase 1 | Phase 2 | Phase 3 |
|---|---:|---:|---:|---:|
| Repeated ticker median ms (18 observations each) | 353.35 | 85.95 | 118.90 | 54.95 |
| Hover frame median / p95 ms | 35.80/90.10 | 37.25/105.80 | 37.65/116.00 | 30.40/83.50 |
| Timeframe switch frame median/p95 ms | 28.95/57.60 | 49.40/114.40 | 26.85/88.00 | **47.50/123.10** |
| Daily/quote requests in selection window | 21/4 | 3/4 | 3/4 | 3/4 |
| Main-thread long tasks | 195 | 252 | 227 | 180 |
| Forced-GC end renderer JS heap bytes | 4,082,336 | 3,768,856 | 3,746,628 | 3,750,560 |
| Forced-GC end DOM nodes | 3,722 | 3,724 | 3,724 | 3,724 |
| Forced-GC end event listeners | 326 | 326 | 326 | 326 |

Stress startup/end differ in populated UI, so heap deltas are not same-state leak estimates. On this single concurrent run all arms added exactly 935 post-GC nodes and 3 listeners (populated UI/fixture work), no extra frames/documents; P3 end heap +3,932 bytes vs P2. Larger uncollected pre-GC node counts in P3 are thus not demonstrated persistent node growth in this probe. Combined with 30 scope changes lifecycle test, evidence supports bounded cache behavior under tested transitions; not a real-hours browser/GPU/backend soak. Timeframe-switch tail and median in concurrent stress are worse than P2; preserve as unresolved descriptive concern rather than conceal or blame unmeasured cause. Native 60/120/144Hz physical refresh/display not available; only headless RAF opportunities measured. A separate stress pilot passed and is not pooled.

## Final numerical, source and scope gates

Full exact locked runtime Node suite **196/196 passed**, 0 failures/cancellations/skips/todo. Independently rechecked 150/150 complete synthetic snapshots per Phase 1, Phase 2 and Phase 3 against production in sync and actual browser worker script under Node worker message transport, plus 5/5 malformed protocol rejections per phase. Additional original 120/120 Phase 3 snapshot replay passed (270/270 Phase 3 exact analytical comparisons), 20,820 calendar exhaustive matches, 3,042 boundary comparisons, 16/16 reopen guards. Exact Shelf Lean bundle SHA-256 `bff98ef9daf576271ac1c963aa7242d81022dda69fbd6b9b360db3f401afdb27` across four arms. Generator and software update release fingerprint checks pass. No sealed holdout or real market input read. See [full unit TAP](results/engine/final-unit.tap), [four-way engine evidence](results/engine/), and [independent static lock audit](Independent-Lock-Review.md).

Final P2 vs P3 separate non-timed distinct-symbol browser functional control: 2/2 pages passed, six selections per arm with disjoint 750/210-session synthetic prices, histories, volumes and deliberate superseded response; checked selected history, quote, level/strike and chart scope signatures, same-symbol reset and typing/disconnection. Keep raw logs including timing under concurrent test load, not benchmark estimates. The integrated candidate also passed all three physically disconnected overview cases (signed-out empty, same and changed layout reset, cached new synthetic UID restore); signed-out mock logo and provider requests zero. No real login; prior early intercepted-only witness limitation retained. See [final safety receipts](results/final-safety/).

In the separate distinct-ticker functional control all six visible signatures matched exactly P2/P3. Request multiset differed by one observed intraday request on the intentionally superseded `SLOW1` symbol (40→41 aggregate, no other route change). The same canceled request varied in earlier controls; do not claim universal request reduction or strict no-extra-event parity in race cases. Standard 16-page replay and concurrent stress matched selected quote/history counts across successive candidates; the production quote rate-limit and generation guards remain intact. No accepted old-symbol history or erroneous price observed.

The eight-hour accelerated fixed-clock handler replay was separately repeated for all three research revisions versus production (same synthetic two-symbol quote input; 115,200 accepted and 115,200 older rejected updates per arm). All passed. P3 final forced-GC handler heap remained approximately 7.28–7.30 MB across eight sampled hours; P2 approximately 7.27–7.29 MB. This is accelerated handler-only data without actual DOM/browser overnight exposure; runs executed concurrently with other non-timed checks, so elapsed CPU time is not a performance claim. Full receipts under `results/final-safety/`. Foreign annual/quote/valuation 6/6 and reviewed rules 4/4 Python tests passed. All work used existing free development tools, no subscriptions, keys, cloud changes or user machine setup.

## Final original feature and account-scope evidence

All four original fully disconnected Chromium feature suites passed against exact locked P3: Fundamental Intelligence popup, SEC fallback with issuer mismatch/one-day window, Market Calendar and retired Observation panel. Separate Journal keyboard pagination loaded all 25 expected titles and all unchanged downstream CRUD, pin, account isolation, mobile viewport and error assertions passed. The original pointer-action witness reproduced the prior issue (auto-scroll loads all notes and removes the exhausted button before the action, so the pointer click times out); original failure is retained, not reclassified as a pointer pass. This is not failed data pagination in the witnessed app state. Two-tab same-context quote chronology, independent replay prices and disconnected/reconnect simulation passed after correcting a pre-browser fixture delimiter error; both attempts retained. No real token, account or provider calls. All six non-login functional suites passed; see [feature qualification](Final-offline-features.md), [raw output](results/final-offline-features/) and reproducible scripts. Absolute local checkout/runtime paths in copied human-readable failure logs are normalized; error/status/timing facts preserved. Native Chrome on macOS/Windows is not inferred from Linux Chromium.

## Final production verdict: **NO-GO**

Phase 3 has stronger verified computational efficiency and meaningful cached ticker/History responsiveness, while preserving Shelf Lean V5.1.1 and all public SEC archives. Exact source/runtime parity and 196 unit tests plus synthetic feature/semantic checks passed. However, **startup/cold point estimates and multiple interaction tails remain inconclusive or unfavorable** (degraded FI p95, concurrent timeframe switches, first-snapshot p95). The standard market and concurrency witnesses do not establish causal universal nonregression. No additional arbitrary runtime change is justified without isolating those causes. Retain the locked Phase 3 candidate; do not replace it with either rejected experiment or reopen FI financial research. Owner conditional release authorization is not a waiver of these results.

The remaining owner-dependent validation is consolidated in [release and rollback plan](Release-Phase3.md). Native Windows Edge/macOS Safari/Dock and authenticated live-provider/Vault/account smoke were unavailable; a physical 60/120/144Hz display test was not possible. No account was logged in by this project, no real provider request or backend change was required, no production deployment. Remain at verified production cfd94a8. The completed research, raw evidence, exact hashes, rejected experiments and portable reproduction scripts are on `perf/terminal-phase3`.
