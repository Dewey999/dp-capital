# Recorded performance checkpoints

Each cell gives median, p95 when n ≥ 20, p99 when n ≥ 100, then sample count. Tails use nearest ranks. Deltas compare the last column of measurements with the first and, where applicable, the preceding candidate. Negative means lower. Counts and bytes have no time unit. TaskDuration, ScriptDuration and LayoutDuration are CDP seconds per scenario. Heap delta is bytes. Other times are milliseconds. Samples are pooled within each experiment and correlated within pages. Percentiles of a few runs are descriptive only.

## Final paired run

control is production. rc includes the calendar and grid changes. The date picker dialog was visible. Each pair used fresh contexts and the order alternated.
| Metric | control | rc | Δ first | Δ previous |
|---|---|---|---|---|
| ready | 955.9 (4) | 971.3 (4) | +1.6% | — |
| cold | 218.65 (12) | 231.05 (12) | +5.7% | — |
| repeat | 216.85 / 228.8 (24) | 22.45 / 91.8 (24) | -89.6% | — |
| marketCalls | 9 (4) | 3 (4) | -66.7% | — |
| quoteCalls | 3 (4) | 3 (4) | +0.0% | — |
| hover | 16.6 / 27.2 / 53.2 (480) | 16.8 / 30.1 / 64.8 (480) | +1.2% | — |
| zoom | 16.65 / 20.5 / 32.8 (120) | 16.8 / 43.5 / 58.1 (120) | +0.9% | — |
| switchFrame | 16.7 / 18.5 / 21 (120) | 16.7 / 47 / 68.9 (120) | +0.0% | — |
| watch | 9.3 / 39.9 / 83.7 (404) | 11.7 / 39.5 / 117.2 (389) | +25.8% | — |
| ingest | 0.1 / 0.4 / 1.7 (480) | 0.1 / 0.5 / 1.8 (480) | +0.0% | — |
| workers | 9 (4) | 1.5 (4) | -83.3% | — |
| menu | 16.7 / 20.7 (80) | 16.7 / 55 (80) | +0.0% | — |
| gridWrites | 10 (4) | 1 (4) | -90.0% | — |
| firstValidation | 48 (4) | 49.45 (4) | +3.0% | — |
| reopen | 15.75 (8) | 0.8 (8) | -94.9% | — |
| workerResponse | 61.5 / 76.4 (52) | 8.85 / 73.8 (54) | -85.6% | — |
| sameDraws | 30 (4) | 0 (4) | -100.0% | — |
| sameMutations | 330 (4) | 0 (4) | -100.0% | — |
| sameDrawMs | 1 / 2.2 / 9.3 (120) | — | — | — |
| hoverDraws | 120 (4) | 120 (4) | +0.0% | — |
| hoverMutations | 1217 (4) | 367 (4) | -69.8% | — |
| hoverDrawMs | 2.3 / 5.9 / 9.8 (480) | 2.3 / 10.1 / 25.3 (480) | +0.0% | — |
| zoomDraws | 30 (4) | 30 (4) | +0.0% | — |
| zoomMutations | 496 (4) | 64 (4) | -87.1% | — |
| zoomDrawMs | 1.9 / 5.2 / 8.3 (120) | 1.8 / 8.5 / 45.7 (120) | -5.3% | — |
| switchFrameDraws | 30 (4) | 30 (4) | +0.0% | — |
| switchFrameMutations | 750 (4) | 270 (4) | -64.0% | — |
| switchFrameDrawMs | 1.9 / 3.4 / 6.1 (120) | 1.7 / 8.5 / 46.9 (120) | -10.5% | — |
| LayoutCount | 463.5 (4) | 445 (4) | -4.0% | — |
| RecalcStyleCount | 1694.5 (4) | 1252 (4) | -26.1% | — |
| TaskDuration | 4.178 (4) | 5.133 (4) | +22.9% | — |
| ScriptDuration | 0.644 (4) | 0.67 (4) | +4.1% | — |
| LayoutDuration | 0.469 (4) | 0.742 (4) | +58.2% | — |
| JSHeapUsedSize | 1666246 (4) | 2060866 (4) | +23.7% | — |
| Nodes | 2063 (4) | 1246 (4) | -39.6% | — |
| heapMiB | 4.452 (4) | 4.479 (4) | +0.6% | — |
| longTasks | 5.5 (4) | 17 (4) | +209.1% | — |
| mockRequests | 7 (4) | 7 (4) | +0.0% | — |

## First trials, identical scenario within this table

| Metric | baseline | cache | render | Δ first | Δ previous |
|---|---|---|---|---|---|
| ready | 930.95 (2) | 1007.65 (2) | 1069.35 (2) | +14.9% | +6.1% |
| cold | 219.95 (6) | 215.35 (6) | 229.3 (6) | +4.3% | +6.5% |
| repeat | 214.9 (12) | 23.95 (12) | 32 (12) | -85.1% | +33.6% |
| marketCalls | 9 (2) | 3 (2) | 3 (2) | -66.7% | +0.0% |
| quoteCalls | 3 (2) | 3 (2) | 3 (2) | +0.0% | +0.0% |
| hover | 16.7 / 21.1 / 49.5 (240) | 16.7 / 20.5 / 27.4 (240) | 16.7 / 21.2 / 38.1 (240) | +0.0% | -0.0% |
| zoom | 16.6 / 18.5 (60) | 16.7 / 18.3 (60) | 16.7 / 19.2 (60) | +0.6% | +0.0% |
| switchFrame | 16.6 / 17.4 (60) | 16.7 / 19.3 (60) | 16.6 / 19.2 (60) | -0.0% | -0.6% |
| watch | 9.5 / 29.5 / 54.2 (215) | 9.4 / 25 / 73.4 (211) | 10.6 / 29 / 59.2 (212) | +11.6% | +12.8% |
| ingest | 0.1 / 0.3 / 0.9 (240) | 0.1 / 0.3 / 0.7 (240) | 0.1 / 0.5 / 3.2 (240) | +0.0% | +0.0% |
| menu | — | — | — | — | — |
| sameDraws | 30 (2) | 30 (2) | 0 (2) | -100.0% | -100.0% |
| sameMutations | 330 (2) | 330 (2) | 0 (2) | -100.0% | -100.0% |
| sameDrawMs | 0.9 / 1.9 (60) | 0.9 / 2.6 (60) | — | — | — |
| hoverDraws | 120 (2) | 120 (2) | 120 (2) | +0.0% | +0.0% |
| hoverMutations | 1217 (2) | 1217 (2) | 367 (2) | -69.8% | -69.8% |
| hoverDrawMs | 2.2 / 4.4 / 11 (240) | 2.3 / 4.9 / 8.8 (240) | 2.2 / 5.4 / 8.1 (240) | +0.0% | -4.3% |
| zoomDraws | 30 (2) | 30 (2) | 30 (2) | +0.0% | +0.0% |
| zoomMutations | 496 (2) | 496 (2) | 64 (2) | -87.1% | -87.1% |
| zoomDrawMs | 1.7 / 2.6 (60) | 2.1 / 3.4 (60) | 1.7 / 2.7 (60) | -0.0% | -19.0% |
| switchFrameDraws | 30 (2) | 30 (2) | 30 (2) | +0.0% | +0.0% |
| switchFrameMutations | 750 (2) | 750 (2) | 270 (2) | -64.0% | -64.0% |
| switchFrameDrawMs | 1.85 / 2.6 (60) | 1.8 / 4.6 (60) | 1.7 / 3.3 (60) | -8.1% | -5.6% |
| LayoutCount | 439 (2) | 420 (2) | 423 (2) | -3.6% | +0.7% |
| RecalcStyleCount | 1619.5 (2) | 1575.5 (2) | 1200 (2) | -25.9% | -23.8% |
| TaskDuration | 3.461 (2) | 3.593 (2) | 3.808 (2) | +10.0% | +6.0% |
| ScriptDuration | 0.531 (2) | 0.535 (2) | 0.538 (2) | +1.3% | +0.6% |
| LayoutDuration | 0.426 (2) | 0.458 (2) | 0.514 (2) | +20.6% | +12.2% |
| JSHeapUsedSize | 1738572 (2) | 2056002 (2) | 1991416 (2) | +14.5% | -3.1% |
| Nodes | 585.5 (2) | 744 (2) | 751.5 (2) | +28.4% | +1.0% |
| heapMiB | 4.631 (2) | 4.882 (2) | 4.88 (2) | +5.4% | -0.0% |
| longTasks | 3.5 (2) | 3.5 (2) | 6.5 (2) | +85.7% | +85.7% |
| mockRequests | 7 (2) | 7 (2) | 7 (2) | +0.0% | +0.0% |

## Rejected raster trial

| Metric | baseline | render | raster | Δ first | Δ previous |
|---|---|---|---|---|---|
| ready | 930.95 (2) | 1069.35 (2) | 879.45 (2) | -5.5% | -17.8% |
| cold | 219.95 (6) | 229.3 (6) | 218.55 (6) | -0.6% | -4.7% |
| repeat | 214.9 (12) | 32 (12) | 21.75 (12) | -89.9% | -32.0% |
| marketCalls | 9 (2) | 3 (2) | 3 (2) | -66.7% | +0.0% |
| quoteCalls | 3 (2) | 3 (2) | 3 (2) | +0.0% | +0.0% |
| hover | 16.7 / 21.1 / 49.5 (240) | 16.7 / 21.2 / 38.1 (240) | 16.7 / 20.4 / 24.3 (240) | +0.0% | +0.0% |
| zoom | 16.6 / 18.5 (60) | 16.7 / 19.2 (60) | 16.7 / 21.5 (60) | +0.6% | +0.0% |
| switchFrame | 16.6 / 17.4 (60) | 16.6 / 19.2 (60) | 16.6 / 19.8 (60) | -0.0% | +0.0% |
| watch | 9.5 / 29.5 / 54.2 (215) | 10.6 / 29 / 59.2 (212) | 9.1 / 23.3 / 66.7 (213) | -4.2% | -14.2% |
| ingest | 0.1 / 0.3 / 0.9 (240) | 0.1 / 0.5 / 3.2 (240) | 0.1 / 0.3 / 1.4 (240) | +0.0% | +0.0% |
| menu | — | — | — | — | — |
| sameDraws | 30 (2) | 0 (2) | 0 (2) | -100.0% | — |
| sameMutations | 330 (2) | 0 (2) | 0 (2) | -100.0% | — |
| sameDrawMs | 0.9 / 1.9 (60) | — | — | — | — |
| hoverDraws | 120 (2) | 120 (2) | 120 (2) | +0.0% | +0.0% |
| hoverMutations | 1217 (2) | 367 (2) | 367 (2) | -69.8% | +0.0% |
| hoverDrawMs | 2.2 / 4.4 / 11 (240) | 2.2 / 5.4 / 8.1 (240) | 1.9 / 3.8 / 6.1 (240) | -13.6% | -13.6% |
| zoomDraws | 30 (2) | 30 (2) | 30 (2) | +0.0% | +0.0% |
| zoomMutations | 496 (2) | 64 (2) | 64 (2) | -87.1% | +0.0% |
| zoomDrawMs | 1.7 / 2.6 (60) | 1.7 / 2.7 (60) | 1.75 / 3.9 (60) | +2.9% | +2.9% |
| switchFrameDraws | 30 (2) | 30 (2) | 30 (2) | +0.0% | +0.0% |
| switchFrameMutations | 750 (2) | 270 (2) | 270 (2) | -64.0% | +0.0% |
| switchFrameDrawMs | 1.85 / 2.6 (60) | 1.7 / 3.3 (60) | 1.9 / 4.9 (60) | +2.7% | +11.8% |
| LayoutCount | 439 (2) | 423 (2) | 430.5 (2) | -1.9% | +1.8% |
| RecalcStyleCount | 1619.5 (2) | 1200 (2) | 1217.5 (2) | -24.8% | +1.5% |
| TaskDuration | 3.461 (2) | 3.808 (2) | 3.205 (2) | -7.4% | -15.8% |
| ScriptDuration | 0.531 (2) | 0.538 (2) | 0.491 (2) | -7.5% | -8.6% |
| LayoutDuration | 0.426 (2) | 0.514 (2) | 0.46 (2) | +8.1% | -10.4% |
| JSHeapUsedSize | 1738572 (2) | 1991416 (2) | 2037916 (2) | +17.2% | +2.3% |
| Nodes | 585.5 (2) | 751.5 (2) | 774 (2) | +32.2% | +3.0% |
| heapMiB | 4.631 (2) | 4.88 (2) | 4.929 (2) | +6.4% | +1.0% |
| longTasks | 3.5 (2) | 6.5 (2) | 4.5 (2) | +28.6% | -30.8% |
| mockRequests | 7 (2) | 7 (2) | 7 (2) | +0.0% | +0.0% |

## Validation and index trial

Discard menu here because the dialog was closed. original is production. final is the pre-calendar build.

| Metric | original | final | Δ first | Δ previous |
|---|---|---|---|---|
| ready | 1246.5 (3) | 1207.6 (3) | -3.1% | — |
| cold | 239 (9) | 243.8 (9) | +2.0% | — |
| repeat | 224.55 (18) | 22.25 (18) | -90.1% | — |
| marketCalls | 9 (3) | 3 (3) | -66.7% | — |
| quoteCalls | 3 (3) | 3 (3) | +0.0% | — |
| hover | 16.5 / 24.5 / 43.2 (360) | 16.7 / 20.8 / 26.7 (360) | +1.2% | — |
| zoom | 16.5 / 25.5 (90) | 16.7 / 18.6 (90) | +1.2% | — |
| switchFrame | 16.6 / 27.3 (90) | 16.65 / 19.4 (90) | +0.3% | — |
| watch | 16.6 / 51.6 / 106.9 (285) | 12.4 / 32.7 / 77.4 (298) | -25.3% | — |
| ingest | 0.1 / 0.9 / 4.1 (360) | 0.1 / 0.7 / 2.1 (360) | -0.0% | — |
| workers | 9 (3) | 3 (3) | -66.7% | — |
| menu | 16.6 / 21.6 (60) | 16.6 / 47.1 (60) | +0.0% | — |
| firstValidation | 57.6 (3) | 123.8 (3) | +114.9% | — |
| reopen | 17.1 (6) | 1.6 (6) | -90.6% | — |
| workerResponse | 9.6 / 94.7 (23) | 8.7 / 71.7 (40) | -9.4% | — |
| sameDraws | 30 (3) | 0 (3) | -100.0% | — |
| sameMutations | 330 (3) | 0 (3) | -100.0% | — |
| sameDrawMs | 1 / 2.6 (90) | — | — | — |
| hoverDraws | 120 (3) | 120 (3) | +0.0% | — |
| hoverMutations | 1217 (3) | 367 (3) | -69.8% | — |
| hoverDrawMs | 3.1 / 8.3 / 16.9 (360) | 2.5 / 6.2 / 7.7 (360) | -19.4% | — |
| zoomDraws | 30 (3) | 30 (3) | +0.0% | — |
| zoomMutations | 496 (3) | 64 (3) | -87.1% | — |
| zoomDrawMs | 2.1 / 5.3 (90) | 1.9 / 4.3 (90) | -9.5% | — |
| switchFrameDraws | 30 (3) | 30 (3) | +0.0% | — |
| switchFrameMutations | 750 (3) | 270 (3) | -64.0% | — |
| switchFrameDrawMs | 2.85 / 8.4 (90) | 1.8 / 3.7 (90) | -36.8% | — |
| LayoutCount | 418 (3) | 422 (3) | +1.0% | — |
| RecalcStyleCount | 1623 (3) | 1247 (3) | -23.2% | — |
| TaskDuration | 5.88 (3) | 4.535 (3) | -22.9% | — |
| ScriptDuration | 0.886 (3) | 0.661 (3) | -25.5% | — |
| LayoutDuration | 0.709 (3) | 0.579 (3) | -18.4% | — |
| JSHeapUsedSize | 2216600 (3) | 2866636 (3) | +29.3% | — |
| Nodes | 2454 (3) | 1596 (3) | -35.0% | — |
| heapMiB | 5.1 (3) | 5.268 (3) | +3.3% | — |
| longTasks | 13 (3) | 9 (3) | -30.8% | — |
| mockRequests | 7 (3) | 7 (3) | +0.0% | — |

## DPR 2 extended replay, pre-calendar build

Discard menu here for the same reason.

| Metric | original-stress | final-stress | Δ first | Δ previous |
|---|---|---|---|---|
| ready | 827.4 (1) | 941.6 (1) | +13.8% | — |
| cold | 219.9 (3) | 210.4 (3) | -4.3% | — |
| repeat | 214.7 (18) | 20.5 (18) | -90.5% | — |
| marketCalls | 21 (1) | 3 (1) | -85.7% | — |
| quoteCalls | 3 (1) | 3 (1) | +0.0% | — |
| hover | 16.7 / 19.3 / 40.6 (360) | 16.65 / 18.9 / 25.5 (360) | -0.3% | — |
| zoom | 16.7 / 19 (90) | 16.7 / 18.6 (90) | +0.0% | — |
| switchFrame | 16.6 / 20.1 (90) | 16.6 / 19.8 (90) | -0.0% | — |
| watch | 9.1 / 20.2 / 29.5 (315) | 10.75 / 25.5 / 62.8 (308) | +18.1% | — |
| ingest | 0.1 / 0.3 / 0.7 (360) | 0.1 / 0.3 / 1.9 (360) | +0.0% | — |
| workers | 21 (1) | 2 (1) | -90.5% | — |
| menu | 16.7 / 18.4 (20) | 16.7 / 36.6 (20) | +0.0% | — |
| firstValidation | 46.4 (1) | 152.5 (1) | +228.7% | — |
| reopen | 14.35 (2) | 0.8 (2) | -94.4% | — |
| workerResponse | 63.1 / 72.7 (25) | 9.6 / 61.8 (28) | -84.8% | — |
| sameDraws | 90 (1) | 0 (1) | -100.0% | — |
| sameMutations | 990 (1) | 0 (1) | -100.0% | — |
| sameDrawMs | 0.9 / 2.3 (90) | — | — | — |
| hoverDraws | 360 (1) | 360 (1) | +0.0% | — |
| hoverMutations | 3634 (1) | 1082 (1) | -70.2% | — |
| hoverDrawMs | 2 / 4.3 / 8.5 (360) | 2 / 4 / 6.6 (360) | +0.0% | — |
| zoomDraws | 90 (1) | 90 (1) | +0.0% | — |
| zoomMutations | 1486 (1) | 183 (1) | -87.7% | — |
| zoomDrawMs | 1.6 / 2.9 (90) | 1.3 / 1.9 (90) | -18.7% | — |
| switchFrameDraws | 90 (1) | 90 (1) | +0.0% | — |
| switchFrameMutations | 2250 (1) | 810 (1) | -64.0% | — |
| switchFrameDrawMs | 1.8 / 5.1 (90) | 1.4 / 2.6 (90) | -22.2% | — |
| LayoutCount | 1234 (1) | 1199 (1) | -2.8% | — |
| RecalcStyleCount | 4560 (1) | 3424 (1) | -24.9% | — |
| TaskDuration | 9.256 (1) | 9.442 (1) | +2.0% | — |
| ScriptDuration | 1.438 (1) | 1.354 (1) | -5.9% | — |
| LayoutDuration | 0.992 (1) | 1.109 (1) | +11.8% | — |
| JSHeapUsedSize | 3901452 (1) | 3090204 (1) | -20.8% | — |
| Nodes | 2373 (1) | 1554 (1) | -34.5% | — |
| heapMiB | 6.697 (1) | 5.32 (1) | -20.6% | — |
| longTasks | 2 (1) | 6 (1) | +200.0% | — |
| mockRequests | 7 (1) | 7 (1) | +0.0% | — |

## Isolated repeat of the final paired run

Same source and scenario. No simultaneous browser test jobs.

| Metric | serial/control | serial/rc | Δ first | Δ previous |
|---|---|---|---|---|
| ready | 940.75 (4) | 952.8 (4) | +1.3% | — |
| cold | 225.05 (12) | 221.4 (12) | -1.6% | — |
| repeat | 215.3 / 251.5 (24) | 20.95 / 36.1 (24) | -90.3% | — |
| marketCalls | 9 (4) | 3 (4) | -66.7% | — |
| quoteCalls | 3 (4) | 3 (4) | +0.0% | — |
| hover | 16.6 / 20 / 28.5 (480) | 16.6 / 20.6 / 35.9 (480) | +0.0% | — |
| zoom | 16.65 / 19.2 / 40.4 (120) | 16.7 / 18.7 / 33.4 (120) | +0.3% | — |
| switchFrame | 16.6 / 20.3 / 36.4 (120) | 16.6 / 18.3 / 20.4 (120) | +0.0% | — |
| watch | 8.9 / 23.8 / 72.1 (399) | 9.4 / 23.3 / 64.4 (414) | +5.6% | — |
| ingest | 0.1 / 0.3 / 2.2 (480) | 0.1 / 0.4 / 1.2 (480) | +0.0% | — |
| workers | 9 (4) | 2 (4) | -77.8% | — |
| menu | 16.65 / 19.4 (80) | 16.7 / 17 (80) | +0.3% | — |
| gridWrites | 10 (4) | 1 (4) | -90.0% | — |
| firstValidation | 47.15 (4) | 51.2 (4) | +8.6% | — |
| reopen | 12.95 (8) | 0.8 (8) | -93.8% | — |
| workerResponse | 61.7 / 75.5 (51) | 8.75 / 64.3 (56) | -85.8% | — |
| sameDraws | 30 (4) | 0 (4) | -100.0% | — |
| sameMutations | 330 (4) | 0 (4) | -100.0% | — |
| sameDrawMs | 1.1 / 2.3 / 5.5 (120) | — | — | — |
| hoverDraws | 120 (4) | 120 (4) | +0.0% | — |
| hoverMutations | 1217 (4) | 367 (4) | -69.8% | — |
| hoverDrawMs | 2.3 / 5 / 9 (480) | 2.2 / 4.9 / 8.4 (480) | -4.3% | — |
| zoomDraws | 30 (4) | 30 (4) | +0.0% | — |
| zoomMutations | 496 (4) | 64 (4) | -87.1% | — |
| zoomDrawMs | 1.8 / 2.9 / 5.3 (120) | 1.7 / 2.4 / 4 (120) | -5.6% | — |
| switchFrameDraws | 30 (4) | 30 (4) | +0.0% | — |
| switchFrameMutations | 750 (4) | 270 (4) | -64.0% | — |
| switchFrameDrawMs | 1.8 / 4.6 / 12.8 (120) | 1.7 / 3 / 5.8 (120) | -5.6% | — |
| LayoutCount | 457.5 (4) | 451 (4) | -1.4% | — |
| RecalcStyleCount | 1675.5 (4) | 1271 (4) | -24.1% | — |
| TaskDuration | 3.807 (4) | 3.732 (4) | -2.0% | — |
| ScriptDuration | 0.605 (4) | 0.545 (4) | -10.0% | — |
| LayoutDuration | 0.467 (4) | 0.503 (4) | +7.6% | — |
| JSHeapUsedSize | 1934356 (4) | 2225158 (4) | +15.0% | — |
| Nodes | 1999 (4) | 967 (4) | -51.6% | — |
| heapMiB | 4.77 (4) | 4.631 (4) | -2.9% | — |
| longTasks | 5.5 (4) | 6 (4) | +9.1% | — |
| mockRequests | 7 (4) | 7 (4) | +0.0% | — |
