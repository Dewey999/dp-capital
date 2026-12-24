# Phase 4: Investigating degraded Company Information tail latency

## Decision: reject the guarded render experiment; preserve Phase 3 FI behavior

The scoped experiment demonstrably removes duplicate deterministic rendering and passes 19 matched lifecycle/account-scope/focus/geometry/clock controls. It does **not** establish a material end-to-end latency improvement over Phase 3 or its identical-runtime control. In view of the user's maintainability and genuine-response requirements, the recommended production candidate keeps the exact Phase 3 FI path; the experimental source and all unfavorable results are retained. Do not claim a resolved performance regression, deploy the experiment, weaken recovery, or modify financial/SEC source selection to change a benchmark. Final integrated comparison is a separate gate.

## Historical finding and CPU cause

Phase 3 degraded earnings (not fully cached earnings) had pooled DOM p95 63.90→99.20 ms from Phase 2 to Phase 3. Its 4 matched page pairs and earlier A/A variation did not isolate a causal source change. Phase 3 had no FI calculation change; exact warm-cache position/render functions remained identical. The degraded benchmark provides warm SEC core and filings but intentionally invalid synthetic upcoming/history earnings responses; one EPS history attempt per explicitly reopened panel is expected and must **not** be suppressed.

Reanalysis of the preserved Phase 3 Chrome trace discovered renderer EventDispatch `tdur` thread-CPU evidence. On two unchanged-production outlying clicks, DOM marks 159.62 and 116.72 ms occurred within enclosing click-dispatch events of wall/CPU 162.59/162.50 and 118.96/118.92 ms. These were actual renderer work during dispatch, not primarily descheduling; trace overlapped substantial layout/style recalc. No general inference to live provider latency, GPU/compositor/display or OS contention. See `phase3-retrospective-thread-cpu.json`. No new root-cause claim merely from statistical noise.

## Proposed small experiment and independent TTL protection

When SEC core and filings are complete/fresh and earnings cache is missing, `earnOpen` ordinarily calls `fiFetch()` then synchronously `earnRender(true)`. The first call paints FI and earnings history, and the latter paints them again, before the earnings attempts settle. Existing `fiFetch(true)` shortcut is already used when earnings cache itself hits; only proven fresh, source-pinned matching SEC core+filings+history may skip the duplicate synchronous paint. Reuse it at the second caller, then recheck the existing `fiAttemptReceipt()` after actual retained render under the same active key, no flight, both cached statuses. This post-render receipt recheck is required: without it the existing shortcut could report success if the cache TTL crosses during rendering and delay recovery. The independent reviewer challenged that boundary. No other runtime file changed in the local candidate; accounting/normalizer, rate limits, provider routes, scheduled recovery, layout geometry and authorization were intentionally unchanged. The candidate source was served through the actual local entrypoint only in the named experimental arm; overlay verifies the exact base SHA and intended source substitution, not a different engine or hidden runtime rewrite.

## Functional correctness (not timed)

The same real local app entrypoint with synthetic source records and a physically disconnected browser was checked under P3 and the guarded candidate. 19/19 case-level visible outputs, current data/cache/receipt states, request counts/deltas, recorded geometry, and focus/aria state matched exactly, no page errors. Cases:

- Prime and degraded warm (one expected EPS history retry, 0 new SEC or upcoming calls), successful provider recovery, then complete cache (0 further requests).
- Warm core with expired filing, deterministic pending promise, failure and next reopen recovery; stale core fallback explicitly marked, recovery and fresh cache witness.
- Delayed stale filing response in prior credential generation aborted on close; distinct negative segment fixture response released after new normal generation, verified not visible. Current cache and valuation-source scope matched; fresh valid valuation displays exact 32.50× otherwise N/A. No account or credential accessed.
- Expanded popup geometry, horizontal overflow and Escape/keyboard focus at 1440×900, 390×844, 1024×768, light/dark; all card and bar values unchanged.
- Exactly expired TTL before render, backwards-clock age <0 requiring new source request, exact 900,000ms TTL crossing inside first retained actual render after opening. Both reached identical `ok:false` receipt timestamp and 300,000ms failure recovery threshold; no SEC request was added at the warm moment, no expiry silently renewed.

Fixture totals unchanged: 6 core, 8 filings, 7 upcoming, 20 history requests (all synthetic). On degraded warm path fiRender and earnDraw counts each fell 4→3, earnRender stayed 3 and fiFetch 1; complete warm remained 1 each and no requests. During all cases we used current-state, exact-known-source P/E or N/A assertions rather than treating a legitimately missing or delayed valuation as valid by default. The first unchanged-control case run expected permanent N/A after changing generation, even when a newly validated mock valuation legitimately returned 32.50×; preserved the original failure and corrected the expectation using independently witnessed current-scoped fresh exact source receipt before running either scored pair. Both subsequent complete runs are in `guards-{p3,fx}.json` and all original failure logs retained. No application acceptance gates were relaxed.

## Separate trace-only diagnostic

Three separate pages, 12 strict synthetic reopen clicks per arm. These wrapper/Chrome tracing samples are not pooled with timed qualification. Nested function and trace durations are inclusive, **not additive**. Main-thread EventDispatch thread CPU is directly recorded, with wall duration from same enclosing event. Host process resource counters are not physical display measures.

| Trace median | Phase 2 | Phase 3 | Guarded experiment |
|---|---:|---:|---:|
| Click→valid DOM mark (ms) | 24.35 | 23.70 | 19.12 |
| Enclosing EventDispatch wall (ms) | 28.23 | 25.97 | 20.97 |
| Enclosing EventDispatch thread CPU (ms) | 28.18 | 25.93 | 20.80 |
| Wall minus thread CPU (median per event ms) | 0.035 | 0.036 | 0.039 |
| Layout (ms) | 10.67 | 8.58 | 8.40 |
| UpdateLayoutTree (ms) | 7.10 | 10.09 | 6.72 |
| Minor/Major GC in click windows (median ms) | 0/0 | 0/0 | 0/0 |
| earnDefaultPosition (ms) | 14.90 | 14.05 | 13.65 |
| fiRender invocations | 4 | 4 | 3 |
| earnDraw invocations | 4 | 4 | 3 |
| fiSameRender memo checks | 67 | 67 | 52 |
| Memo misses | 2 | 2 | 2 |

All strict value and exact request checks pass. Root cause of redundant work verified. Actual CPU reduction in this trace sample is consistent with removing duplicate rendering, but these are three independent trace pages, not enough to infer the distribution of end-to-end delays. The shared synchronous viewport placement/geometry read still dominates portions of renderer CPU; no safe simple geometry alternative was shown. No speculative CSS/layout rewrite.

## Balanced degradation timing (unfavorable observations retained)

Frozen protocol four Williams-balanced blocks × four arms ×15 trusted reopens/fresh process, order/seed/hash predeclared. Actual Google Chrome for Testing 151.0.7922.34 Linux Debian 13 Playwright 1.62.0. Physically disconnected OS namespace, offline context, blocked service workers, local fixture SDK. 16 attempts, 15 complete valid pages (225 measured clicks); the initial Phase 3 page was *invalid before timed clicks* because P/E was N/A when exact visible 32.50× required. SEC cards/bar data were correct, but the prior setup did not wait specifically for fixture valuation readiness. Retain that failure, do not drop or replace the attempt. The final qualification uses an explicit bounded pre-timing valuation-ready prerequisite, still requiring every exact field. This is a different setup gate and must not be retroactively treated as the original protocol.

| Arm | DOM median / p95 (ms) | ≥150ms DOM | First ready RAF median / p95 (ms) | Valid pages |
|---|---:|---:|---:|---:|
| Phase 2 | 25.40 / 70.10 | 0/60 | 34.60 / 111.60 | 4/4 |
| Phase 3 | 30.20 / 72.50 | 0/45 | 44.30 / 115.10 | 3/4 |
| Identical Phase 3 control | 27.60 / 91.10 | 2/60 | 39.90 / 113.70 | 4/4 |
| Guarded experiment | 28.55 / 78.20 | 0/60 | 41.55 / 98.90 | 4/4 |

Each valid page had exact one SEC core + one filings during setup, no further SEC/upcoming requests, exactly one failed synthetic EPS history attempt per measured reopen. No extra billable requests. P99 suppressed (<100 clicks per arm), and small-cluster p95 intervals are descriptive. Direct matched contrast uses complete block pairs for that contrast (not pooling different page counts). Page-pair bootstrap for p95 resamples whole paired pages with all within-page clicks.

| Matched contrast | Median-page delta [descriptive 95% CI] (ms) | Paired pooled p95 delta [descriptive 95% CI] (ms) | n page pairs |
|---|---:|---:|---:|
| P2→P3 | −0.10 [−5.40, +10.70] | −13.30 [−77.60, +52.20] | 3 |
| P3→identical P3 | −4.10 [−11.60,+0.10] | +62.30 [−57.20,+160.50] | 3 |
| P3→experiment | +6.00 [−14.50,+6.50] | +7.00 [−53.00,+32.10] | 3 |
| Identical P3→experiment | +1.75 [−9.00,+10.10] | −12.90 [−82.00,+34.20] | 4 |

The exact same-runtime control can appear better at page medians and substantially worse at p95; this demonstrates high variance in this limited experiment, not an upper bound on all scheduling/workload noise. The Phase 3 degraded p95 regression is not reproducibly isolated in this repeat. The guarded candidate shows real work removal but **not a reproducible material end-to-end gain**, with unfavorable paired point estimates against P3. Do not promote the patch on trace-only wins or tune it against these few tail points. Freeze the best validated Phase 3 FI and perform final five-version matched comparison. Native/live/actual-display checks remain separate and not waived.
