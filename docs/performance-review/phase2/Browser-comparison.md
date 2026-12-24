# Phase 2 independent browser replay

Two separate alternating paired series, each with fresh browser processes and contexts: (A) the actual branch against its production parent, (B) the locked integrated runtime against the same frozen production parent. Do not treat the two production-control series as interchangeable or compare A-candidate directly with B-candidate as if paired. Pilot pages are separate, never pooled. No trials were rejected for slow timing. The artifacts retain nonzero exits and supporting metadata.

The production entrypoint runs as local files under Playwright request interception, synthetic identity, controlled provider and market clock, real JavaScript/DOM/worker scheduling. It performs ticker selections, 25-row stream, chart hover/zoom/period, History and calendar menu interactions at DPR 1. Native Edge/macOS Safari/Dock, compositing to physical pixels, real provider RTT, live wallet or Firebase access, and true wire-cache hit times are **not** measured. Browser = Google Chrome for Testing **Headless Shell 151.0.7922.34** on Debian Linux, Playwright 1.62.0; Codex originally used Chromium 156, not this binary.

Main: `cfd94a894113f879f390e5ab47fd94e3e2fc0492`. Original branch checkpoint: `ad7d0f20e9dc7f43bd538052fecde1b544ebfb7e`. Locked final runtime: `3903a8230030e8111c0d1b29de1f6a408d8cfc78`; individual input asset hashes in each environment.jsonl. Data relative to earlier saved Codex numbers are explicitly a replication on a different host. Numeric engine parity is established separately, not inferred from this fixture.

**Reading the tables:** cells are pooled median / p95 / p99 (observation count). The table suppresses unstable tails below 20/100 samples; page-level paired delta and seeded bootstrap bounds are from complete paired browser pages only, not treated as independent frames. At four pairs this is descriptive uncertainty, not a production SLA. Main-thread task duration in seconds; heap is main JS heap only; other timing metrics in milliseconds. Tab-level/revision-level median or counts include one observation per page when appropriate. Menu, watch and draw callbacks reflect assignment or RAF, not physical display latency. Cache requests are fixture counts, not billed requests.

## A. Independently reproduce Codex checkpoint

4 complete matched blocks; 8 attempts, 0 failed; History summary identical across valid pages: True.

| Metric | Production median/p95/p99 | Candidate median/p95/p99 | Paired Δ, bootstrap interval |
|---|---:|---:|---:|
| ready | 1,675.05/—/— (n=4) | 1,407.5/—/— (n=4) | -276.75 [-2,480.4, 569.9] |
| cold | 387.9/—/— (n=12) | 297.15/—/— (n=12) | -95.6 [-233, 21.7] |
| repeat | 301.55/524.2/— (n=24) | 108.05/275.1/— (n=24) | -180.52 [-194.95, -175.85] |
| firstValidation | 201.4/—/— (n=4) | 183.2/—/— (n=4) | 52.85 [-104.7, 208.5] |
| cachedValidation | 39.45/—/— (n=8) | 2.15/—/— (n=8) | -34.35 [-59, -25.4] |
| watch | 27.2/173.4/278.5 (n=340) | 24.65/202.9/409.1 (n=322) | 0.27 [-5.8, 5.7] |
| ingest | 0.2/1.7/3.9 (n=480) | 0.2/2.1/6.5 (n=480) | 0 [-0.1, 0.1] |
| hover | 28.85/115.2/263.6 (n=480) | 22.35/93.3/220.1 (n=480) | -3.12 [-24, 12.25] |
| zoom | 22.7/72.5/120.9 (n=120) | 19.05/47.1/73.4 (n=120) | -6.9 [-24.4, 11.35] |
| switchFrame | 20.9/48.5/210.7 (n=120) | 18/56.4/124.1 (n=120) | -2.2 [-9.45, 6.95] |
| menu | 25.65/79.1/— (n=80) | 17.45/79.1/— (n=80) | -1.2 [-18.95, 22.75] |
| marketCalls | 9/—/— (n=4) | 3/—/— (n=4) | -6 [-6, -6] |
| quoteCalls | 3/—/— (n=4) | 3/—/— (n=4) | 0 [0, 0] |
| mockRequests | 7/—/— (n=4) | 7/—/— (n=4) | 0 [0, 0] |
| workers | 9/—/— (n=4) | 9/—/— (n=4) | 0 [0, 0] |
| workerResponseMs | 36.95/613.1/— (n=32) | 18.75/475.1/— (n=32) | -18.08 [-22.05, 4.8] |
| gridWrites | 10/—/— (n=4) | 1/—/— (n=4) | -9 [-9, -9] |
| sameMutations | 330/—/— (n=4) | 0/—/— (n=4) | -330 [-330, -330] |
| hoverMutations | 1,186/—/— (n=4) | 367/—/— (n=4) | -819 [-912, -788] |
| zoomMutations | 496/—/— (n=4) | 64/—/— (n=4) | -432 [-432, -432] |
| switchFrameMutations | 750/—/— (n=4) | 270/—/— (n=4) | -480 [-480, -480] |
| sameDraws | 30/—/— (n=4) | 0/—/— (n=4) | -30 [-30, -29] |
| hoverDrawMs | 9.1/37.1/85.3 (n=480) | 6.8/37.2/68.4 (n=480) | -2.62 [-6.05, 3.45] |
| zoomDrawMs | 7.3/26.9/52.7 (n=120) | 5.35/10.8/20 (n=120) | -2.73 [-7.2, 1.8] |
| switchFrameDrawMs | 7.35/14.8/143.4 (n=120) | 5.05/16.5/37.9 (n=120) | -1.73 [-5, 2.35] |
| longestMainTaskMs | 455/—/— (n=4) | 349.5/—/— (n=4) | 9 [-185, 83] |
| mainLongTasks | 78.5/—/— (n=4) | 63.5/—/— (n=4) | -17.5 [-37, -11] |
| mainBlockingIndicatorMs | 4,314/—/— (n=4) | 3,006/—/— (n=4) | -1,163 [-1,420, 2,302] |
| TaskDuration | 16.49/—/— (n=4) | 13.04/—/— (n=4) | -2.59 [-4.82, -0.37] |
| LayoutCount | 416.5/—/— (n=4) | 408/—/— (n=4) | -10 [-35, 8] |
| RecalcStyleCount | 1,560/—/— (n=4) | 1,140.5/—/— (n=4) | -433.5 [-453, -405] |
| mainHeapMiB | 5.09/—/— (n=4) | 4.57/—/— (n=4) | -0.35 [-1.46, 0.04] |
| Nodes | 2,116.5/—/— (n=4) | 1,065.5/—/— (n=4) | -819 [-2,078, -581] |

## B. Production vs integrated Phase 2 candidate

4 complete matched blocks; 8 attempts, 0 failed; History summary identical across valid pages: True.

| Metric | Production median/p95/p99 | Candidate median/p95/p99 | Paired Δ, bootstrap interval |
|---|---:|---:|---:|
| ready | 1,624.05/—/— (n=4) | 1,287.05/—/— (n=4) | -440.25 [-2,225.2, 287.4] |
| cold | 365.2/—/— (n=12) | 359.45/—/— (n=12) | 33.05 [-151.7, 127.7] |
| repeat | 281.2/434.3/— (n=24) | 69.9/166.3/— (n=24) | -225.77 [-274.05, -194.6] |
| firstValidation | 354.45/—/— (n=4) | 224.95/—/— (n=4) | -75.6 [-302.9, 219.1] |
| cachedValidation | 69.8/—/— (n=8) | 7/—/— (n=8) | -57.58 [-219.65, -43.5] |
| watch | 21.9/144.8/306.9 (n=330) | 21.65/126.2/312.8 (n=350) | -1.5 [-3.5, 1.75] |
| ingest | 0.2/1.8/5.4 (n=480) | 0.2/1.5/3.7 (n=480) | 0 [0, 0.1] |
| hover | 20.75/60.2/121.7 (n=480) | 19/55/102.6 (n=480) | -1.48 [-2.9, -0.4] |
| zoom | 28.55/68.5/87.1 (n=120) | 16.95/25.5/51.6 (n=120) | -13.78 [-20.6, -0.95] |
| switchFrame | 24.85/72.1/166.7 (n=120) | 17.25/30.3/51.8 (n=120) | -8.65 [-17.25, -3.2] |
| menu | 17.15/90.5/— (n=80) | 22.3/107.2/— (n=80) | 0.32 [-33.4, 9.8] |
| marketCalls | 9/—/— (n=4) | 3/—/— (n=4) | -6 [-6, -6] |
| quoteCalls | 3/—/— (n=4) | 3/—/— (n=4) | 0 [0, 0] |
| mockRequests | 7/—/— (n=4) | 7/—/— (n=4) | 0 [0, 0] |
| workers | 9/—/— (n=4) | 9/—/— (n=4) | 0 [0, 0] |
| workerResponseMs | 30.9/387.2/— (n=32) | 24.4/430.8/— (n=31) | -0.98 [-28.5, 58.55] |
| gridWrites | 10/—/— (n=4) | 1/—/— (n=4) | -9 [-9, -9] |
| sameMutations | 330/—/— (n=4) | 0/—/— (n=4) | -330 [-330, -330] |
| hoverMutations | 1,217/—/— (n=4) | 367/—/— (n=4) | -850 [-912, -850] |
| zoomMutations | 496/—/— (n=4) | 64/—/— (n=4) | -432 [-432, -432] |
| switchFrameMutations | 750/—/— (n=4) | 270/—/— (n=4) | -480 [-480, -480] |
| sameDraws | 30/—/— (n=4) | 0/—/— (n=4) | -30 [-30, -29] |
| hoverDrawMs | 7.6/23.1/42 (n=480) | 6.05/16.8/32.4 (n=480) | -1.45 [-3.2, -0.25] |
| zoomDrawMs | 7.4/20/36.6 (n=120) | 4.05/9.5/15 (n=120) | -4.35 [-4.4, 0.6] |
| switchFrameDrawMs | 7.65/19.1/39.9 (n=120) | 4.4/12/22.2 (n=120) | -2.95 [-4.7, -1.55] |
| longestMainTaskMs | 375/—/— (n=4) | 303.5/—/— (n=4) | -115 [-130, 60] |
| mainLongTasks | 60.5/—/— (n=4) | 49/—/— (n=4) | -9 [-38, 16] |
| mainBlockingIndicatorMs | 3,325.5/—/— (n=4) | 2,062.5/—/— (n=4) | -1,280 [-2,106, 590] |
| TaskDuration | 13.89/—/— (n=4) | 11.54/—/— (n=4) | -1.39 [-5.41, -0.12] |
| LayoutCount | 429.5/—/— (n=4) | 414/—/— (n=4) | -16.5 [-39, 3] |
| RecalcStyleCount | 1,544/—/— (n=4) | 1,151/—/— (n=4) | -385 [-471, -351] |
| mainHeapMiB | 4.65/—/— (n=4) | 4.87/—/— (n=4) | 0.26 [-0.9, 0.67] |
| Nodes | 2,372/—/— (n=4) | 996/—/— (n=4) | -1,236 [-1,777, -485] |

## Interpretation and scope

Identical chart-sync input, date-menu grid writes, final quote timestamps, and provider request counts are acceptance signals independent of millisecond noise. The original worker creation reduction is host/scheduling dependent: this run did not reproduce it when replaying the original checkpoint. Under the fixed 65 ms dwell on this slower host a still-busy worker may legitimately be replaced on the next selection; no stale-work policy should be relaxed to improve that count. Warm-repeat timing cannot be interpreted as first selection latency. Any worsened p95/p99, first-open loading or shared-host variance remains visible above. No inference to live accounts, external providers, native Edge or native Safari is authorized by these measurements.

## Reproduction

Use a disposable full checkout, pin the two control refs and the candidate runtime, make `CHROMIUM` point to the stated Chrome-for-Testing binary, then run the accompanying `run-pairs.py HARNESS BASELINE CANDIDATE OUTPUT --pairs 4` followed by `summarize-pairs.py OUTPUT` (redirect to `OUTPUT/summary.json`). HARNESS must be the pinned original review checkout. Repeat with each candidate. For the compact table, use `review-browser.py ROOT` with matched output folders named `original` and `final`. Build manifests, raw per-interaction samples, trial order, timing, failures and checksums are in the sibling result folders. No keys, login, or production data are needed. CPU-steal and cloud scheduling may change absolute results.

