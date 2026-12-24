# Phase 4 — Analytical snapshot and worker consistency

## Verdict

Retain the Phase 3 calendar improvement and **do not introduce another engine/worker architecture or mathematical change**. Both larger studies support lower first-computation median under matched synthetic conditions. The previous Phase 3 first-snapshot p95 reversal (160.78 to 320.32 ms) did not repeat in either measured computation path. However, the fresh-worker round-trip tail and warm timings show variation and unfavorable samples; they do not establish a universal browser responsiveness guarantee. The earlier result is not discarded or overwritten. Native browser and live provider gates remain separate.

The Phase 4 arm in these studies is the **byte-identical analytical component control** captured at 9d9a94b3e6c5b7d0c24a11da308519b2f7ebd331 during research, not an evaluation of all final Phase 4 dashboard code. Confirm the three component hashes against the final candidate before citing this as its analytical-path evidence.

## Protocol

Two independent serial studies of 60 blocks each, six arms per block, fixed seed and balanced randomized execution order. Each block has the same synthetic 750-session OHLC, clock, and quote for all arms; six clock cases cycle (DST/early/regular/closed). Direct VM uses new JS execution context per arm/block and measures first technicalSnapshot with source parse outside the timer, followed by a warm DTE change. Worker mode loads actual pinned browser worker JavaScript through a Node worker_threads VM/importScripts adapter; the first handler includes received dataset freezing and calculations through the point immediately before posting result. Round trip includes host thread creation, import/parse, main-to-worker transfer and worker-to-main result receipt. Warm job reuses the frozen dataset and changes DTE. All 720 snapshots per study matched the same production reference JSON byte-for-byte; separate strict worker replay is the numerical regression gate. No production data, API calls, accounts or holdout access.

Each arm has 60 observations per metric. P95 is nearest rank; retain maximum and every raw sample, no p99 claim with n<100, no outlier exclusion. Paired bootstrap gives 95% descriptive intervals for block-paired median differences (3,000 draws); p95 tail estimates have high uncertainty at 60. Phase 3 and P3 A/A + Phase 4 are byte-identical in engine, calendar and worker; their differences directly quantify observed same-source variability. Phase 1 and Phase 2 are also byte-identical for these components.

GC observer collects actual performance entries in the appropriate V8 isolate, with interval overlap reported, and records thread CPU and heap before/after. Observation callbacks are flushed after timers to avoid counting callback processing in measured snapshots. No explicit GC. Heap snapshots are not retained-dashboard or whole-process memory measurements. Wall time minus measured thread CPU is descriptive and does not prove contention. A brief ~2.5-second summary of the VM results was run while the worker study was still executing; other benchmark lanes were held, but host scheduling and that small possible contention mean this is not a perfectly isolated physical host experiment.

The two one-block pilots are retained separately and not pooled. All measured samples, GC entries, relative times and shuffled orders are available compressed in raw/ with SHA256 manifest.

## Timing results

Each cell is median / p95 in milliseconds; n=60 per arm, metric and mode. Phase4 component control is **not** a whole-dashboard metric.

### VM

| Metric | Production | Phase 1 | Phase 2 | Phase 3 | P3 A/A | Phase 4 component control |
|---|---:|---:|---:|---:|---:|---:|
| First snapshot handler | 83.32 / 195.71 | 88.29 / 223.64 | 89.88 / 218.74 | 44.39 / 101.72 | 47.18 / 120.24 | 48.47 / 89.96 |
| Warm snapshot handler | 9.95 / 22.02 | 10.75 / 43.33 | 11.20 / 29.80 | 10.67 / 34.37 | 10.41 / 29.31 | 10.56 / 22.31 |

Paired block median difference and 95% descriptive bootstrap interval vs Phase 2; negative means lower. Parenthetic percentages compare marginal medians/p95s (not ratio of block differences).

| Metric | P3−P2 paired delta [95%] | P3 changes median / p95 | P4−P2 paired delta [95%] | P4 changes median / p95 | A/A paired delta vs P3 [95%] |
|---|---:|---:|---:|---:|---:|
| First snapshot handler | -41.40 [-50.10, -35.19] | -50.6% / -53.5% | -39.24 [-49.14, -29.88] | -46.1% / -58.9% | 0.43 [-4.47, 3.35] |
| Warm snapshot handler | -0.30 [-2.19, 0.24] | -4.7% / +15.3% | -0.63 [-2.03, 0.17] | -5.7% / -25.1% | -0.44 [-2.31, 0.55] |

### VM memory and actual GC overlap (cold jobs only)

| Arm | Heap before/after median MiB | Median thread CPU ms | Median wall−thread CPU ms | GC overlaps jobs | Top 3 with GC | GC overlap sum ms |
|---|---:|---:|---:|---:|---:|---:|
| Production | 38.23/48.62 | 82.45 | 2.17 | 6/60 | 2/3 | 25.99 |
| Phase 1 | 44.12/53.30 | 85.03 | 2.81 | 9/60 | 1/3 | 39.48 |
| Phase 2 | 40.68/52.19 | 87.11 | 2.04 | 8/60 | 1/3 | 51.60 |
| Phase 3 | 49.09/54.58 | 42.55 | 1.60 | 3/60 | 0/3 | 25.54 |
| P3 A/A | 42.20/48.18 | 46.25 | 1.62 | 1/60 | 1/3 | 12.44 |
| Phase 4 component control | 42.46/47.63 | 45.95 | 1.87 | 2/60 | 1/3 | 19.10 |

### WORKER

| Metric | Production | Phase 1 | Phase 2 | Phase 3 | P3 A/A | Phase 4 component control |
|---|---:|---:|---:|---:|---:|---:|
| First snapshot handler | 106.55 / 337.88 | 111.05 / 262.09 | 109.55 / 233.62 | 67.51 / 198.57 | 71.16 / 226.77 | 65.99 / 182.81 |
| Warm snapshot handler | 12.98 / 43.04 | 13.30 / 36.27 | 11.44 / 29.92 | 13.29 / 34.46 | 13.70 / 41.49 | 13.50 / 46.26 |
| First worker round trip (incl. boot) | 262.97 / 535.07 | 267.47 / 641.18 | 268.75 / 541.26 | 212.47 / 526.42 | 232.80 / 724.79 | 208.60 / 572.77 |
| Warm worker round trip | 15.39 / 48.64 | 15.57 / 48.08 | 14.14 / 35.98 | 16.61 / 39.81 | 16.90 / 62.64 | 16.91 / 62.18 |
| Create to loaded worker | 140.12 / 261.10 | 140.10 / 326.04 | 133.29 / 395.75 | 138.55 / 346.10 | 143.88 / 467.21 | 131.46 / 374.60 |
| Worker source/import load | 6.22 / 17.11 | 6.24 / 20.60 | 5.55 / 14.67 | 6.33 / 16.60 | 6.13 / 23.53 | 5.74 / 21.40 |

Paired block median difference and 95% descriptive bootstrap interval vs Phase 2; negative means lower. Parenthetic percentages compare marginal medians/p95s (not ratio of block differences).

| Metric | P3−P2 paired delta [95%] | P3 changes median / p95 | P4−P2 paired delta [95%] | P4 changes median / p95 | A/A paired delta vs P3 [95%] |
|---|---:|---:|---:|---:|---:|
| First snapshot handler | -41.06 [-53.16, -23.39] | -38.4% / -15.0% | -44.06 [-49.67, -31.41] | -39.8% / -21.7% | 5.66 [-2.52, 20.28] |
| Warm snapshot handler | 1.99 [0.12, 4.29] | +16.2% / +15.2% | 1.24 [-0.48, 3.26] | +18.0% / +54.6% | 0.60 [-1.24, 2.14] |
| First worker round trip (incl. boot) | -34.24 [-43.20, -17.47] | -20.9% / -2.7% | -47.92 [-83.18, -23.92] | -22.4% / +5.8% | 13.72 [-17.13, 42.28] |
| Warm worker round trip | 2.05 [0.51, 4.40] | +17.5% / +10.6% | 1.48 [-0.61, 3.09] | +19.6% / +72.8% | 1.41 [-0.31, 3.17] |
| Create to loaded worker | 10.22 [0.63, 21.62] | +3.9% / -12.5% | 2.32 [-26.78, 22.29] | -1.4% / -5.3% | 3.17 [-17.87, 39.29] |
| Worker source/import load | 0.42 [-0.86, 1.22] | +14.1% / +13.2% | 0.38 [-0.63, 1.19] | +3.4% / +45.9% | 0.03 [-1.09, 1.40] |

### WORKER memory and actual GC overlap (cold jobs only)

| Arm | Heap before/after median MiB | Median thread CPU ms | Median wall−thread CPU ms | GC overlaps jobs | Top 3 with GC | GC overlap sum ms |
|---|---:|---:|---:|---:|---:|---:|
| Production | 10.38/12.77 | 104.22 | 3.09 | 60/60 | 3/3 | 450.87 |
| Phase 1 | 10.39/12.77 | 109.13 | 2.74 | 60/60 | 3/3 | 440.17 |
| Phase 2 | 10.39/12.78 | 106.79 | 2.50 | 60/60 | 3/3 | 458.97 |
| Phase 3 | 10.39/13.56 | 64.97 | 2.37 | 60/60 | 3/3 | 246.96 |
| P3 A/A | 10.39/13.57 | 70.59 | 2.29 | 60/60 | 3/3 | 280.57 |
| Phase 4 component control | 10.39/13.56 | 63.18 | 1.92 | 60/60 | 3/3 | 197.18 |

## Causal interpretation and remaining limitations

- Phase 3 calendar cold-work removal is the independently established cause of fewer date/time conversions; no arithmetic changed. The lower matched first-computation medians replicated both in direct VM and worker paths. No new code is needed here. The historical P3 p95 reversal did not reproduce, but the study does not retroactively diagnose those original outliers.
- Direct P3 VM: zero of its top three times had a measured overlapping GC, although GC occurred in some samples. This does not substantiate a blanket GC explanation. Worker mode: measured GC overlapped every cold compute in every arm, and all three slowest per arm; overlap alone does not show the GC caused the delay. P3's slowest worker samples varied in measured overlapping GC and were largely represented in thread CPU; P3AA has different tails despite identical component bytes. This is scoped evidence, not a claim that host scheduling or GC fully explain prior observations.
- P3/P4 cold worker round-trip medians improve against P2. The p95 of identical P3AA and P4 controls can be worse than P2/P3, and creation-to-loaded timing also varies. Warm worker median P3 is modestly slower than P2, with a paired interval above zero; the identical Phase 4 control interval includes zero, and warm p95 is worse. Retain these unfavorable observations. No proven material browser regression or transferable causal warm-path fix; the browser study is a separate gate.
- Short-lived worker heap snapshots do not establish a leak, retention, GPU memory, native UI smoothness or actual network scheduling. No live market or provider request measured.
- Rejected speculative worker startup/prewarming, extra result caching, relaxed quote/data validation and engine math changes. Phase 2 already scoped/reused idle workers. The proven improvement is retained; the data do not justify new architecture.

## Reproduction

From a complete local public Git checkout of the candidate, with current exact pinned public history already available:

```bash
# Run timing modes in separate isolated timing windows.
export GIT_NO_LAZY_FETCH=1 GIT_TERMINAL_PROMPT=0
export GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=protocol.allow GIT_CONFIG_VALUE_0=never
node phase4-compute-study.cjs /path/to/phase4 vm 1 117 > pilot-vm.json
node phase4-compute-study.cjs /path/to/phase4 worker 1 118 > pilot-worker.json
node phase4-compute-study.cjs /path/to/phase4 vm 60 426417 > vm-sixty.json
node phase4-compute-study.cjs /path/to/phase4 worker 60 426418 > worker-sixty.json
python summarize-compute.py /path/to/results > Compute-Worker-Review.md
```

Never combine timings from unrelated browser or VM protocols; labels remain different. Use original Phase 3 docs and raw data to reproduce the previous lower-powered run. Follow separate final regression and native release controls.

