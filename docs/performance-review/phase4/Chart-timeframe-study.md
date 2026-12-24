# Chart timeframe stabilization study — protocol

The locked Phase 3 research runtime is 9e1e30430e9832a326c74c6ed5cbf5dec9fa9325. Current historical comparison refs supplied by the owner: production cfd94a894113f879f390e5ab47fd94e3e2fc0492, Phase 1 ad7d0f20e9dc7f43bd538052fecde1b544ebfb7e and Phase 2 98d73c400ac5da4ca5106488bef8cc2ece130dfa. No real account, market provider, paid service, production modification or sealed holdout is involved in these tests.

## Why examine this

The preceding single-page concurrent DPR2 stress observed P2→P3 switch-frame median 26.85→47.50 ms and p95 88.00→123.10; chart draw medians 6.10→9.55, p95 24.1→25.4, with exactly 90 draws/810 subtree mutations per arm. The ordinary four-page-per-arm Phase 3 replay observed the opposite direction: switch-frame median 19.15→17.70, p95 54.6→41.3, draw median 5.2→4.4, p95 17.2→10.8. Neither the stress page nor ordinal differences between separately timed RAF and draw intervals identifies a root cause. See the unmodified Phase 3 raw archive and [saved reanalysis](results/chart-focus/phase3-saved-reanalysis.json).

Source inspection identifies one narrow redundant work site: each period activation assigns aria-pressed to all eight timeframe buttons even when only old/new active values differ. The candidate writes the attribute only when its value changes. Reset, load, same-period reactivation, zoom reset, native button activation, style/ARIA values and quote/history schedule remain unchanged. This is not a new framework, chart library, financial engine modification or network behavior change. No app MutationObserver listens specifically to the chart period's aria-pressed mutations. Existing desktop fit observer watches ancestor class/hidden/resize.

The source-extracted handler witness (perf/phase4-period-attr.cjs) matched all 100 semantic actions: 90 changing periods +10 repeated active-period clicks. Writes 720→180 and 80→0, respectively, with 180 real state changes and all 100 reset/load invocations preserved. The measured app-level timing and accessibility/visual results are separate release evidence.

## Matched browser focus protocol

A fresh Chromium 151.0.7922.34 Linux headless page per trial at DPR2, same viewport, real production dashboard entry and isolated synthetic identity and market data. Offline network namespace, SDK route remap and request/socket interception; no live calls. Each page loads identical generated 210-session bars and selected quote, populates a 25-symbol synthetic watchlist and warms controls; runs quiet and concurrent quote-batch periods (60 switches in each mode unless specified in protocol), alternates mode order by block. Each finishes on same 1Y chart, verifies correct selected symbol/period and final quote chronology. No intentional input-event skipping, forced timer changes or hidden elements. Fresh renderer and same source hash on P3A/P3B distinguish environmental spread from version changes.

The primary studied versions are P2, exact P3A, exact P3B A/A, and P3 plus only the period-attribute guard. Balanced Williams-square order is randomized by the frozen seed and retained in protocol. Main/P1/current integrated release remain in the wider five-version qualification study; do not merge these focused timing samples into a differently staged workload. Every attempted page retained with status; only valid complete blocks are used for paired page-level analysis. Pooled frame tails are descriptive, not independent page samples.

Each group measures before synthetic ingestion to next RAF callback; handler and ingestion subintervals, actual chart draw and watchlist paint time stamps, subgroup CDP duration and node/listener counts, and Long Task/Long Animation Frame entries where supported. RAF completion and software-canvas raster hashes do not measure actual physical presentation. Forced-GC snapshots use the same populated chart/layout after clearing measurement arrays, with keyboard Enter confirmation performed outside timed groups. The render trace may contain asynchronous activity; measured residual time does not attribute a stall to GC, compositor, worker or specific subsystem. CPU profiling, if collected, is separate from unprofiled qualification. Linux software raster/RAF is not native Edge/macOS Safari, Dock, GPU or physical 120Hz validation.

Reproduction inside offline namespace with exact historical checkouts and a separate guard chart file:
    
    DP_DISCONNECTED_FIXTURE=1 CHROMIUM=/path/to/chrome \
      unshare --user --map-root-user --net python perf/phase4-chart-matrix.py \
      /path/to/P2 /path/to/P3 /new/out --blocks 4 --frames 60 \
      --guard /path/to/guard/price-chart.js
    python perf/phase4-chart-summary.py /new/out/trials.jsonl

No claim of final performance or readiness is made by this protocol alone.

## Completed focused results

**16/16 fresh qualification pages valid, four complete paired blocks.** Both modes used 60 switching frames per page, for 240 observations per arm/mode (1,920 total). All modes end in the same populated 1Y selected chart. The first 9-frame pilot failed because the probe incorrectly attempted to read the application's inaccessible lexical dpLastPainted; the failure is retained. The corrected pilot observes the actual chart-level payload through its exposed sync entry point; 9/9+9/9 pilot succeeded, not pooled. Two separate profiled 30+30-frame diagnostic pages succeeded; not pooled.

| Per-mode metric (ms unless stated) | P2 | P3A | P3B (A/A) | Guard |
|---|---:|---:|---:|---:|
| Quiet RAF median | 25.40 | 20.90 | 20.60 | 18.10 |
| Quiet RAF p95 | 60.60 | 61.50 | 69.80 | 30.80 |
| Quiet RAF p99 | 126.10 | 95.10 | 123.90 | 47.00 |
| Quiet draw median / p95 | 6.80 / 16.90 | 6.50 / 20.90 | 5.65 / 15.70 | 5.45 / 11.60 |
| Concurrent RAF median | 51.15 | 49.25 | 44.45 | 43.55 |
| Concurrent RAF p95 | 140.00 | 138.10 | 126.80 | 128.60 |
| Concurrent RAF p99 | 293.80 | 267.80 | 215.30 | 260.20 |
| Concurrent draw median / p95 | 8.70 / 31.80 | 8.70 / 34.20 | 7.95 / 22.10 | 7.90 / 22.60 |
| Chart subtree mutation count (every page/mode) | 540 | 540 | 540 | 180 |
| Draw count (every page/mode) | 60 | 60 | 60 | 60 |
| Concurrent Long Animation Frames started, median per page | 21.5 | 22 | 13 | 20.5 |
| Concurrent sampled forced-style/layout ms in reported LoAF scripts, per-page median | 292.35 | 346.65 | 124.00 | 280.45 |
| Concurrent total CDP TaskDuration (s), per-page median, with settling | 4.086 | 4.101 | 3.253 | 3.745 |

Guard reduces real subtree mutations by **66.7% (360 per 60 transitions)** in every page/mode, with no skipped draw or selected quote update. Quiet pooled frame p95 is lower than either control by 30.7/39.0ms, but only four independent page blocks. Concurrent pooled p95 is lower by 9.5ms versus P3A and higher by 1.8ms versus P3B; do not hide this or the 44.9ms higher p99 than P3B. Guard concurrent p99 still below P3A by 7.6ms. The stress P2→P3 deterioration was not consistently reproduced. The current concurrent medians/p95 do not establish robust P3 superiority either.

### Page-clustered uncertainty

Median of paired **page-percentile differences** (ms), with descriptive 95% bootstrap intervals from four whole-page blocks. These are not the difference of the pooled percentiles above. Very small page sample; intervals should not be used as latency SLAs.

| Comparison | Concurrent median Δ | Concurrent p95 Δ |
|---|---:|---:|
| P2→P3A | +2.20 [−6.05,+7.90] | −18.25 [−93.60,+59.10] |
| P2→P3B | −1.48 [−25.75,+8.15] | −43.80 [−117.80,+31.60] |
| P3A→P3B identical-runtime | −0.45 [−31.65,+5.75] | −3.70 [−135.20,+39.80] |
| P3A→Guard | −10.13 [−39.10,+23.85] | −18.45 [−122.50,+53.40] |
| P3B→Guard | +6.28 [−39.35,+18.10] | +16.85 [−98.30,+61.40] |

Logger observes both faster and slower guard pages. The byte-identical controls exhibit large concurrent differences, including force-style/layout totals. Data cannot assign the prior single-page regression to the chart code, contention, browser scheduling or GC. In ordinary and targeted current benchmarks, P3 optimization stays acceptable; the old adverse raw result remains part of the record. No material guard regression is demonstrated, not a proof of strict non-regression.

### Visual, accessibility, chronology and lifecycle

Every page verified final accepted quote chronology for all 25 synthetic symbols in both measured modes. Native HTML button keyboard Enter activated 1M and 1Y, kept focus on the activated button, and preserved the sole aria-pressed=true state. Across 16/16 pages, the entire keyboard-visible signature (all timeframe buttons' texts, pressed states, tab indexes, disabled states, computed colors/borders/dimensions, selected identity, readout, stamp, chart dimensions and exact software-rendered canvas PNG hash) matched across both steps. This is deterministic Linux Chromium raster and keyboard evidence, not native Edge or Safari screenshots or actual screen reader output.

All pre/post forced-GC comparisons were collected on the same populated 1Y layout. Candidate and controls added 5–9 counted DOM nodes and exactly 13 listeners in every page; zero additional Documents/Frames. Retained JS heap increased approximately 1.0–1.1MB on every arm; guard ~1.008–1.063MB vs P3A ~1.050–1.067MB and P3B ~1.039–1.065MB. Instrumented renderer includes Playwright and fixture allocations, and this one before/after probe cannot attribute the common growth or establish no leak in genuine overnight operation. No differential persistent memory/listener growth observed for the guard. Earlier accelerated quote-handler and chart lifecycle witnesses remain intact.

### Separate CPU profile

One non-qualifying profiled page each over 30+30 transitions. Profile wall durations differed 3.57s guard versus 6.94s P3; V8 self-sample records included 52.44ms vs 65.43ms garbage-collector pseudo-frame, 154.46ms vs 595.29ms getClientRects and 132.05ms vs 259.90ms getPropertyValue, plus chart, journal, calendar, un-attributed JS, idle and native-program intervals. Sampling intervals on such differently timed pages are descriptive only, not evidence that GC or any one function caused the tails or that the attribute guard materially accelerates runtime. This separate profile reproduces substantial layout-query work and is consistent with the architecture lane's independent cold CPU profiles; no worker or compositor CPU inference.

### Separate chart loader predicate experiment

The architecture profile identified repeated visibility/layout queries inside the chart's loader even when no request was possible because of missing credentials, missing weekly method or active flight. Independently reorder those pure eligibility predicates before visible() while keeping visibility before cooldown clock, all subsequent request initiation/response guards and post-result rendering unchanged. Source-extracted test across 384 combinations of period, visible/hidden state, canLoad, weekly method, active daily/weekly flights, recent vs expired cooldown, success/failure produced exact request sequences/state/paint/refs in every case: visibility checks 512→112, request count 28→28, paints 32→32 and refs 24→24. These are removed **layout query opportunities**, not a count of actually forced layouts or measured elapsed savings. Independently reviewed for hidden transitions, late response and existing guards. It was explicitly kept out of this primary attribute-only benchmark. See [raw results](results/chart-focus/loader-short-circuit.json) and perf/phase4-chart-loader-guard.cjs. Any merged loader candidate must rerun final offline regression/traffic validation including concurrent rate-limit guard interactions. Do not add a third speculative scheduler.

### Verdict

Retain the isolated period-attribute guard in the integrated review candidate because it removes six redundant attribute writes and 360 actual DOM mutations in every 60-transition group, preserving all visible/accessibility/request semantics and showing no demonstrated material timing deterioration. No broader renderer rewrite, new DOM library, new canvas layer, increased data caching, or time-frame-specific financial change justified. The one-line visibility predicate reorder is a separate source-proven improvement, not an observed P4 timing gain; qualify only with the final merged candidate and scope tests. No unconditional production release: native-browser, actual display refresh/Chrome GPU/Safari Dock, live-provider and authenticated account checks remain unavailable.

Evidence: [balanced protocol](results/chart-focus/matrix/protocol.json), [raw compressed primary attempts](results/chart-focus/matrix/trials.jsonl.gz), [complete per-page and paired analysis](results/chart-focus/summary.json), [guard profile summary](results/chart-focus/profile-guard-summary.json), [P3 profile summary](results/chart-focus/profile-p3-summary.json), raw profile and pilot files in the same directory. Private lab absolute paths in the non-qualifying pilot stderr are normalized only; failure and stack facts preserved. No samples excluded for unfavorable duration.

## Final integrated local lock

Deterministic evidence repeated against actual integrated lock 1aae702340c244cbcc8cfef47c3308460c65d8f3; chart asset SHA-256 7850dfe8fbf92ab66356e3e1c415fdeeb2ac75c4c65cc4021560a7ec838d1c8e. This lock includes the independently approved period and loader guards; provider/other final changes remain separately qualified. The matched browser focus above was the isolated period-only candidate, not this final integrated runtime. No performance claim about the exact integrated five-version release is made from the focused results.

- [100/100 actual handler state and call trace](results/chart-focus/final-period-attr.json): 720→180 switching attributes, 80→0 same-period attributes; all actions still reset and load.
- [384/384 actual loader control-flow cases](results/chart-focus/final-loader-guard.json): 512→112 visibility reads; same 28 requested, 32 paints, 24 reference updates and identical other returned state. No artificial provider requests.
- [300/300 accelerated scope lifecycle cycles, 750 generated bars per selection](results/chart-focus/final-lifecycle-300.json): all cache resets, hidden owner reset, aborted old-response rejection, listeners 11→11, no outstanding flight after settled transition, max viewport rows 242 and selected-period rows 251 in the fixture, provider calls 303 including setup. This is actual chart entrypoint in isolated mock DOM, not a real-browser memory measurement or a 300-hour soak.
- [26/26 exact final chart targeted tests](results/chart-focus/final-chart-unit.tap): existing quote-only opening, geometry, date/price labels, chart preferences, Phase 2 invalidation and Phase 3 canvas equivalence (all 9 generated scenarios) and old lifecycle tests passed. The standalone Phase 4 actual period test ran separately because the specific new attr unit wrapper was not in the immutable lock. No regression test was weakened.

Reproduce longer lifecycle using the optional environment parameters with the updated diagnostic-only runner:

    DP_CHART_CYCLES=300 DP_CHART_DAILY_BARS=750 node perf/chart-cache-lifecycle.cjs /path/to/final-lock
    node perf/phase4-period-attr.cjs /path/to/P3/assets/js/price-chart.js /path/to/final/assets/js/price-chart.js
    node perf/phase4-chart-loader-guard.cjs /path/to/P3/assets/js/price-chart.js /path/to/final/assets/js/price-chart.js

The first focus pilot's zero-byte stdout and nonzero error status are retained as a failed fixture run. Diagnostic profile logs are retained separately. The primary trials file is compressed losslessly; decompression verified equal to original JSONL. No browser/login/live-provider test is implied by the final deterministic locks.
