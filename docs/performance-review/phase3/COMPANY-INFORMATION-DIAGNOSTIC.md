# Phase 3 Company Information: pre-candidate investigation

Historical replay froze production cfd94a8, Phase 1 ad7d0f2, Phase 2 98d73c4 and a second reference to the byte-identical production tree. Same Phase 2 probe and mock fixture, same Chrome for Testing 151.0.7922.34 SHA/MD5 verified transfer, Linux Debian 13, Playwright 1.62.0. The Windows/macOS release gates are distinct. Browser launched inside a disconnected OS namespace; mock SDK locally fulfilled; no network route, no user credentials, real account, live provider, or holdout data. Initial trial ran with the original Phase 2 probe; see independent strengthened check in the later run. Four balanced seeded matched blocks with 10 trusted reopens per fresh page; all 16 pages valid. Every recorded observation retained. p95 describes 40 correlated clicks in four pages; page-block bootstrap intervals are descriptive. p99 withheld below 100 underlying events.

| Build | Click→cached SEC DOM median | p95 | Clicks ≥150 ms | Paired page-median delta vs. main [descriptive 95% interval] |
|---|---:|---:|---:|---:|
| Main | 30.65 | 265.20 | 4 / 40 | baseline |
| Phase 1 | 33.15 | 81.90 | 1 / 40 | +2.22 [−18.70,+9.40] |
| Phase 2 | 24.90 | 93.40 | 0 / 40 | −3.30 [−7.55,+1.90] |
| Byte-identical main copy | 26.85 | 103.70 | 1 / 40 | −8.65 [−21.85,−2.40] |

Even the identical-build control exhibits a directional apparent gain, underscoring small-block host/scheduling variability. Phase 2's earlier unfavorable tail was not reproduced. The rerun is not proof of nonregression.

## Actual traced path and causal evidence

Compared source in all three historical trees: unchanged `earnOpen`, `earnRender`, `earnIdentity`, `earnPosition`, `earnDockAnchor`, `earnDefaultPosition`, `fiClear`, `fiQuarterRows`, `fiBalanceView`, `fiWarmCore`, `fiFetch`, `fiRender`, `fiDraw`, `fiPaintOverview`, `fiProfit`, `fiSameRender`, `fiStatementRows`, `fiLatestStatement`, `fiForeignRender`, `fiForeignQuarterRender`, `fiLatestHealth`, `fiSectorHealth`, `fiBreakdown`, `fiList`, `earnSourcesRender`, `earnDraw`, and `fiReactionUI`. Whole source diff in the FI section only removes a large embedded fallback dataset and introduces/guards its separate lazy history file loader, bypassed when accepted core/filing caches suffice.

Separate instrumented diagnostic (six clicks each, *not* added to timing sample) used live current-node checks with exact synthetic card values `$62B|$19B|$1.90|N/A|32.50×|$40B|$11B|$12.8B`, chart `Revenue · quarterly · USD`, eight bar labels `$20B|$26B|$32B|$38B|$44B|$50B|$56B|$62B`. Each preserved SEC values, three expanded disclosures and one core + one filing fixture request; no page errors. Chrome timeline user marks, synchronous function wrappers and event duration records are retained. These are inclusive/nested durations, not additive CPU work. Both builds executed 1 `earnOpen`, 1 `fiFetch`, 3 `earnRender`, 4 `fiRender`, 4 `fiDraw` and 67 `fiSameRender` calls per click (median counts). There is no candidate-specific additional render work in this replay.

| Trace diagnostic | Main | Phase 2 |
|---|---:|---:|
| click-to-valid DOM median | 41.15 | 23.15 |
| earnOpen sync inclusive median | 28.95 | 21.00 |
| earnDefaultPosition inclusive median | 15.90 | 13.25 |
| Layout timeline median within click→valid DOM | 12.69 | 8.00 |
| UpdateLayoutTree timeline median within click→valid DOM | 14.83 | 8.73 |
| GC event time inside measured click windows | 0 | 0 |

The old code unhides the report, then reads `earnPanel.getBoundingClientRect()` to position it after setting its max dock height. Layout and style recalc dominate some long events in both builds; Chrome trace cannot resolve actual CPU descheduling time. Production trace itself included 159.6 ms and 116.7 ms click-to-DOM outliers. No evidence of a new FI algorithm, extra cache miss, or additional SEC request regressions in Phase 2 was found. Do not remove synchronous geometry/viewport safety just to improve a synthetic timing.

## Newly identified benchmark limitation—not a production defect

The original `tests/smoke_fundamental.py` fixture forces `dpHasFinn()` true but its mock `dpMarket` falls back to `{}` for both `finn-earnings` and `finn-eps-history`. The production application correctly rejects those responses, so earnings cannot enter the complete cache. Reopening has warm SEC data, but earnings remains in the recovery path. Earlier "cached reopen" results measured this partially degraded route and counted only SEC core/filing calls, not the synthetic earnings attempts. This explains repeated `earnRender`/`fiRender` calls in *both* traces. It is not evidence of production provider entitlement, a candidate-specific regression, or a full-success cache hit. Prior numbers and failures remain unchanged.

Phase 3 extends the probe to independently assert current attached cards, exact known fixture values and bars, and record earnings request/cached state. Run a separate fully valid synthetic earnings scenario as well as the original degraded scenario; compare only matched arms within the same scenario and probe. No real provider requests or financial calculations change. This is not a remedy for provider failure and does not justify suppressing error recovery.

No FI runtime change recommended from the historical trace alone. Verify integrated Phase 3 candidate against all pinned arms, retain unfavorable tails and report remaining statistical/native/live limits.
