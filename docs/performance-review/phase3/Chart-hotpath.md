# Chart hot path: Phase 3

Preserves the Phase 2 history cache, actual quote admission rules, dashboard integration and exact engine inputs. In the Phase 2 source, historical redraw invalidation uses levels identity; a completed new worker snapshot with the same geometry nevertheless schedules a canvas draw. The draw also filters the entire daily history on every frame, slices the visible window and filters it separately for the bounds and maximum volume, even if the user merely moves the pointer. Intraday axis labels repeatedly convert identical timestamps to localized New York time.

The isolated patch compares the exact level fields consumed by canvas geometry (tier, side/order, bounds and recovered/estimated/kind qualifiers) while still updating reference distances on every sync. It uses a single active-period/day selection, a single viewport slice with fused observed bounds and maximum volume, one active developing-candle array, and weak bar-keyed time labels. New daily arrays, validated intraday/weekly replacements, period/day changes, viewport changes and account scopes invalidate the relevant entries. Only rows admitted by the old validator are cached. Provider request schedule, live quote age checks, developing quote freshness, source selection, canvas drawing commands, volume emphasis and interaction handling remain unchanged. No additional canvas buffer or persistent financial-data store. At most one extra selection/viewport/overlay array is retained at any time; all are reset on chart scope change.

## Work witnesses

In a VM, executing each version's actual chart entrypoint with generated histories and identical mocked canvas/DOM, all nine scenario hashes of canvas commands and visible user values exactly match production, Phase 1, Phase 2 and Phase 3. See [raw result](results/chart-hotpath.json) and [tests](results/chart-hotpath-tests.txt).

| Matched workload | Counter | Production | Phase 1 | Phase 2 | Phase 3 |
|---|---|---:|---:|---:|---:|
| 120 historical hover frames | full history rows visited during selection | 90,000 | 90,000 | 90,000 | 0 |
| 120 historical hover frames | viewport allocations | 120 | 120 | 120 | 0 |
| 120 historical hover frames | plot-filter/fused bounds-and-volume visits | 58,080 | 58,080 | 58,080 | 0 |
| 60 new non-geometric worker-level outputs | canvas draws | 60 | 60 | 60 | 0 |
| 40 zoom/pan frames | full history rows revisited | 60,000 | 60,000 | 60,000 | 0 |
| 40 zoom/pan frames | viewport allocations | 40 | 40 | 40 | 25 |
| 242 live intraday frames | clock format calls | 3,144 | 3,144 | 3,144 | 443 |
| 81 weekly provider/hover frames | plot-filter/fused bounds-and-volume visits | 10,530 | 10,530 | 10,530 | 65 |
| 81 weekly provider/hover frames | viewport allocations | 81 | 81 | 81 | 1 |
| Exceptional 1W quote flag | exact clock label and canvas draw | match | match | match | match |
| All 9 scenarios | fixture provider calls | 8 | 8 | 8 | 8 |

The fresh worker-level outputs simulate successive immutable snapshots changing distance and source only; they are not a prediction that every real worker job can skip a draw. Meaningful geometry changes still paint. The reference plotScans counter excludes the baseline's additional range and volume-map passes; it is a conservative source work count, not a proxy for elapsed time. Live quote processing and rendering are not deferred. The final scenarios explicitly exercise corrected history, daily rollover, changing symbols/accounts and 1D quote expiry. All 26 targeted tests passed, including Phase 2 chart invalidation and existing opening-chart/price-chart tests. CPU, wall timing, native refresh rates and physical paint remain unqualified by these deterministic tests.

Reproduce with node perf/chart-hotpath.cjs /path/to/production /path/to/phase1 /path/to/phase2 . and node --test tests/unit/test-chart-hotpath.js tests/unit/test-chart-invalidation.js tests/unit/opening-chart.test.js tests/unit/test-price-chart.js tests/unit/test-chart-type-preference.js.

## Lifecycle and defensive edge case

The cached clock label now associates the exact timestamp (1D quote-only asOf, always bar.t in 1W) with the bar. This preserves even a provider weekly row carrying an unexpected quoteOnly marker and unrelated asOf, as verified by all four exact synthetic traces. The explicit lifecycle fixture uses 30 sequential account/ticker loops, including hidden owner change and an aborted old response delivered after a new owner’s data. All 30 cache reset checks pass, prior response cannot publish, listener count is 11→11, and no in-flight request remains after settlement. This establishes bounded added cache/lifecycle behavior, not real memory or OS/GPU/browser soak. See [chart-cache-lifecycle.json](results/chart-cache-lifecycle.json). Reproduce with node perf/chart-cache-lifecycle.cjs .
