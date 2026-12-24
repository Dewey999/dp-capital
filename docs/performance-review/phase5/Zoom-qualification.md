# Phase 5 concurrent zoom qualification (frozen runtime)

No new architecture, runtime changes or genuine user/provider data are proposed in this investigation. Frozen Phase 4 runtime 41f810a92c0994fb820035e1497206e066b90542 and Phase 3 9e1e30430e9832a326c74c6ed5cbf5dec9fa9325 are the measured code references. The prior broad five-version benchmark, including production and Phases 1–2, is retained, not repeated to manufacture new favorable results.

## Remaining adverse observation

The Phase 4 concurrent six-page-per-arm replay (180 synthetic zoom frames per arm) recorded P3→P4 median 36.70→45.75 ms, p95 127.90→124.70 and p99 252.70→317.60. P3's exact A/A control median/p95/p99 37.25/131.10/199.80. Draw durations P3→P4 median 6.60→8.30 and p95 26.20→22.10. Every page drew all 30 frames and recorded exactly 64 chart mutations. Pooled median of the ordinal frame/draw difference 30.15→36.70 ms; this descriptive residual is not attribution to GC, main thread, network or display scheduling. Opposite direction in the prior six-page sequential protocol: P3→P4 median 22.25→17.30 and p95 71.90→48.00, draw 6.10→4.30 median. The old adverse p99 and all old favorable samples remain in the record. See [lossless saved-matrix reanalysis](results/zoom-focus/phase4-saved-zoom.json).

Source comparison confirms **zoom(), wheel/keyboard event handlers, canvas draw routine and viewport reuse code are byte-identical in P3 and P4**. The chart asset differs only in the previously validated loader visibility guard and timeframe attribute guard (see Phase 4 documentation). The provider and portfolio changes outside the chart likewise require retention for correctness. A direct zoom-loop code regression is not evident statically; interaction effects with scheduling/layout/other workloads still possible. No speculative renderer change.

## Focused matched experiment design

Fresh exact P3A/P3B identical and frozen P4 pages, Linux Chromium 151.0.7922.34 headless shell, DPR2, fixed viewport. Exact release fingerprints match the previously measured 20 runtime assets, all hashed; one isolated synthetic dashboard identity and provider fixture, strict loopback-only namespace and offline route/socket mock. No account sign-in, API credentials, real requests, cloud writes, production updates or holdout access. Synthetic selected 210 completed daily sessions and 25 watchlist symbols. Actual dashboard and admitted data are used (not a separate visual mock).

Six randomized blocks, each of the three labels in every position equally; all six order permutations. A/A same files, new process/context. Each page warms a populated 1Y chart/watchlist, then alternates 60 zoom-in/out events in quiet mode and 60 in concurrent mode (one new batch of 25 synthetic quotes per measured input), order balanced by block. Exact wheel event ctrl modifier, consumed by existing handler; one rendered viewport per measured event. Chart selected bars are checked row-wise against generated fixture. Count, first/last date/close, plot dimensions, offset, zoom limit, reset button state and selected identity captured per zoom frame. Compare watchlist chronology and all 25 accepted prices/timestamps. One separate real keyboard =/- check preserves canvas focus, zoom geometry and restored canvas PNG hash, outside timing. No timeframe study repeated. CDP renderer work and post-GC counters plus Long Animation Frame/Long Task and timestamped chart/watch work collected; actual physical paint, GPU/native Edge/Safari/Dock 60/120Hz or screen reader certification unavailable. Separate CPU-profile pages if time, not pooled with qualification.

All valid complete pages retained, including adverse times; any failed pilot or matrix page recorded separately with reason. Page-clustered intervals from whole matched blocks; pooled frame p95/p99 are descriptive, not independent trials. No duration-based exclusion, no adaptive re-timing. Controls measure scheduling/environment spread but cannot certify exact equivalence or native latency.

### Reproduce

    DP_DISCONNECTED_FIXTURE=1 CHROMIUM=/path/to/chrome \
      unshare --user --map-root-user --net python perf/phase5-zoom-matrix.py \
      /path/to/P3 /path/to/P4 /new/out --blocks 6 --frames 60
    python perf/phase5-zoom-summary.py /new/out/trials.jsonl

This protocol is only a bounded final qualification probe. Do not repeatedly optimize if no material reproducible regression is found.

## Completed targeted results

**18/18 fresh qualification pages passed; all six matched blocks complete.** 60 quiet and 60 concurrent alternating zooms per page; 360 observations/arm/mode, 2,160 measured zoom interactions overall. Exactly 60 chart draws and 120 chart subtree mutations in **every** group. All wheel events consumed by existing handler. One separate 8+8-frame pilot passed, retained but not pooled. Both separate 30+30-frame CPU-profile pages passed; not pooled.

| Metric (ms unless stated) | P3A | P3B identical A/A | Frozen P4 |
|---|---:|---:|---:|
| Quiet frame median | 17.95 | 19.25 | 23.00 |
| Quiet frame p95 | 52.90 | 54.80 | 77.00 |
| Quiet frame p99 | 117.40 | 130.80 | 127.80 |
| Quiet chart draw median / p95 | 5.20 / 16.70 | 5.30 / 13.40 | 6.40 / 20.70 |
| Quiet input handler median | 0.30 | 0.30 | 0.30 |
| Concurrent frame median | 48.00 | 38.50 | 43.85 |
| Concurrent frame p95 | 174.90 | 140.20 | 160.40 |
| Concurrent frame p99 | 249.90 | 249.20 | 227.60 |
| Concurrent chart draw median / p95 | 8.40 / 34.70 | 7.10 / 28.70 | 7.60 / 29.50 |
| Concurrent input handler median | 0.20 | 0.20 | 0.20 |
| Draws / chart mutations, every group | 60 / 120 | 60 / 120 | 60 / 120 |
| Concurrent CDP TaskDuration, page median seconds incl. settle | 3.647 | 3.434 | 3.159 |
| Concurrent LayoutCount, page median | 77.0 | 75.5 | 76.5 |
| Concurrent Long Animation Frames, page median | 17.0 | 16.0 | 13.5 |

These are pooled timing descriptions, not independent page observations. P4 concurrent point medians and p95 fall **between both byte-identical P3 controls**; p99 is descriptively lower than both. Prior broader concurrent zoom regression was **not consistently reproduced**. However, P4 quiet median is 5.05ms higher (+28.1%) than P3A and 3.75ms higher (+19.5%) than P3B. Quiet p95 is +24.10/+22.20ms higher; p99 +10.40/−3.00ms. This adverse quiet observation must remain visible. It does not justify discarding the established reliability/accuracy corrections.

### Whole-page paired uncertainty

Median of paired **page-percentile differences**, descriptive 95% bootstrap intervals from six whole blocks (not subtraction of the pooled table above). All measurements kept; no timing outliers excluded.

| Comparison | Quiet median Δ | Quiet p95 Δ | Concurrent median Δ | Concurrent p95 Δ |
|---|---:|---:|---:|---:|
| P3A→P3B A/A | +1.23 [−3.18,+7.00] | +9.60 [−47.15,+48.40] | −4.75 [−25.13,+3.35] | −30.20 [−66.45,+18.65] |
| P3A→P4 | +2.23 [−0.33,+19.62] | +19.15 [−42.65,+67.40] | −3.05 [−20.58,+12.30] | −2.15 [−127.75,+15.80] |
| P3B→P4 | +3.05 [+0.80,+12.62] | +4.50 [−10.70,+39.25] | +1.70 [−3.48,+16.98] | −5.70 [−69.35,+38.95] |

The quiet median increase against P3B is consistently adverse in all six pairs, with descriptive bootstrap interval excluding zero. It is small at the median (3.05ms paired), but this result must not be relabeled a speed gain or strict non-regression. Against the identical P3A control, the interval crosses zero; the quiet tails and all concurrent timing intervals cross zero. A/A has substantial spread even on identical bytes. The workload's p95/p99 do not establish a device SLA. Native high-refresh responsiveness remains unqualified.

### Correctness and actual rendered geometry

All **6/6 complete blocks** match exact admitted 210-bar financial fields; per-frame zoom alternated 196↔157 rendered bars with identical date/close endpoints, plot geometry, zoom limit and offset, reset button values, selected ticker and readout. All 2,160 measured frames rendered. Every group verified chronology and final prices/timestamps for all 25 mock watchlist symbols, and all 18 pages completed real canvas keyboard =/- zooming, retaining focus and resetting to identical full-chart raster. The entire keyboard computed-control/software-raster signature matches across arms. This is Linux Chromium software-rendered evidence, not native GPU/physical display or actual screen-reader evidence.

The setup request signature is exactly matched in only **2/6 blocks when including every logged warm-up mock batch**. Explicit selected TEST daily history and quote calls are one each on all 18 pages. An additional mock Finnhub batch whose first symbol was SPCX appeared before the measured groups in 4/6 P4, 2/6 P3B and 0/6 P3A pages. The fixture logs the first requested symbol, not full batch membership and does not instrument additional setup-closure calls after its initial receipt; it is not a complete live request-count study. This variable background watchlist warm-up call is recorded transparently and occurs even in the identical P3 controls. No attribution to a particular P4 guard or claim of universal request parity from this targeted zoom fixture. Actual selected data, displayed geometry, dates, prices, keyboard raster and final watchlist chronology are exact in **6/6** blocks regardless of this setup variation. Earlier complete P4 provider rate-limit and request-contract qualification is retained unchanged.

### Resource diagnostics and cause

Per-frame complete-draw-residual median (frame elapsed minus chart draw intervals contained in it) P3A/P3B/P4 quiet 13.30/13.95/16.10ms, concurrent 39.45/30.50/34.30ms. This records un-attributed elapsed time; it is **not** a causal network, GC or CPU breakdown. Concurrent page median force-style/layout milliseconds reported in Long Animation Frame scripts 250.20/193.75/165.60; quiet 48.85/9.25/4.35. Concurrent watchlist assignment wrapper work median 1.3/1.2/1.3ms and p95 8.8/9.0/9.7. Draw and layout work remains present irrespective of build. No direct zoom-loop code change or measurable extra per-input handler work.

Separate descriptive main renderer CPU profiles in two successful fresh pages (30+30 each): P3 4.932s wall, 3,041 samples; P4 4.599s wall, 2,902 samples. Sampled chart self work 125.686/101.551ms and journal 84.203/76.303ms; garbage-collector pseudo-frame self 26.122/26.233ms. Idle/native-program/unattributed intervals are substantial. Profiles are differently timed single pages with profiler overhead, not an independent A/B performance proof. The data do not implicate GC as the cause of the old adverse concurrent point or the new quiet variability.

Same populated-layout forced-GC probes after measurement instrumentation reset and outside-timing keyboard steps: P3A/P3B/P4 retained JS heap changes all ~1.0–1.08MB, node count changes 5–9/8–9/5–9, listeners +13 in every page, no additional Documents or Frames. Common instrumentation/browser fixture growth is unattributed; no distinct retained-memory or listener growth demonstrated for P4. This short controlled witness is not an overnight/GPU leak certification.

## Qualification verdict

**Retain the exact frozen Phase 4 runtime; no Phase 5 chart code modifications.** Direct zoom code unchanged, all data/geometry/raster and control semantics verified, concurrent adverse observation did not consistently reproduce and focused points lie within or near A/A spread. The small quiet median penalty is retained in the report and warrants native review; strict universal latency equivalence is not established. Do not repeat this experiment solely to eliminate inconclusive milliseconds, rewrite the chart, weaken rate guards, or remove proven functionality.

This focused offline result supports retaining P4 as the strongest review candidate, **not unconditional production GO**. Native Windows Edge, macOS Safari including Safari Dock, physical high-refresh interactions, live-provider and authenticated-account release tests remain subject to the owner's consolidated qualification. No production or account change performed.

Evidence and reproducibility: [frozen direct source hashes](results/zoom-focus/chart-direct-path-identity.json), perf/phase5-zoom-source-check.py; [balanced protocol](results/zoom-focus/matrix/protocol.json), [all raw timing attempts](results/zoom-focus/matrix/trials.jsonl.gz), [attempt ledger](results/zoom-focus/matrix/attempts.jsonl), [per-page/paired and semantic summary](results/zoom-focus/summary.json), [P3 CPU profile summary](results/zoom-focus/profile-p3-summary.json), [P4 CPU profile summary](results/zoom-focus/profile-p4-summary.json), separately retained raw profile pages and compressed profiles. No failed matrix pages and no adverse samples discarded.
