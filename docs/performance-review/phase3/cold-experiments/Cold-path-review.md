# Cold ticker critical-path experiments (NO runtime change)

## Protocol and limitations
- Frozen Phase 2 control `98d73c400ac5da4ca5106488bef8cc2ece130dfa`; candidate A changes only `assets/js/market-intelligence.js`, and candidate B changes only the same file, separately. All other traced assets have exact matching digests. Neither experiment is integrated into Phase 3 runtime. Keep baseline input/reset/chart ordering; both proposals are archived as rejected experiments.
- Linux Chrome for Testing Headless Shell 151.0.7922.34, Playwright 1.62.0, fresh offline browser contexts, blocked service workers, no external interface or network route (unshare user+network namespace), fixture-only SDK/provider traffic; stock HTML preconnect/dns-prefetch hints removed identically. No real authentication, owner account, live provider, private market data or holdout data. No changes to engine, backend or dependencies. Contexts reused one browser process, AB/BA alternated; identical A/A control pairs interleaved at blocks 1 and 3. No sample exclusion after the frozen run.
- All provider values and histories are synthetic, with different symbols, prices, row lengths, volume and ticker tags. The mock waits 180 ms for normal market history, 120 ms for a fast quote and 360 ms for a slow quote. The historical sequence is generated from the frozen public exchange-calendar function; it is not market history. The fixture's viewport is 1540×950, DPR 1. The actual production entry point `dpResearchSelect`, normal request/response JSON parsing, chart-sync, and worker paths run. Distinguish local scheduling from provider network delay: mocked response intervals include timer delivery, browser transport and route callback overhead. `response.json()` elapsed includes body read and parse scheduling, not isolated CPU parse. Worker response includes dispatch, import/worker scheduling, calculation, structured clone and message delivery. Chart-sync elapsed is observed callback execution time, not GPU/display latency. First-ready stopwatch uses the first frame opportunity after a verified live-basis worker result, correct ticker/quote/history and visible validated-reference label; no physical-pixel measurement.
- 4 AB and 2 AA pairs, 12/12 matched timing pages passed; all 18 selections per arm-pair collection (12 AB and 6 AA comparisons) had exact final UI signatures and matched complete per-page route/symbol multisets. Per-metric n is four matched pages for AB, two for AA; no p95/p99 claimed for such small samples. Bootstrap interval resamples paired page deltas, seed 20261224, 12,000 draws, descriptive rather than powered non-regression proof. All unfavourable results retained.
- Initial unlocked functional pilot was contaminated by concurrent edits in the provisional control worktree; no timing or baseline claim relies on it. It is retained, explicitly excluded before the frozen worktree run. `unshare -n` initially failed permission; isolated `--user --map-root-user --net` succeeded. First network assertion was overly strict about an empty IPv4 route table; corrected to reject all non-loopback interfaces/routes, then frozen run executed. No actual user/provider traffic on these disconnected final runs.

## A: coalesce transient input work (rejected)

Actual path on a resolved click: watchlist/search invokes `chooseSuggestion` → synthetic input listener clears old state and cancels old selection → blank synchronous `renderWorkspace`/engine/chart → autocomplete (immediately closed) → `retrieveMarket` sets selected ticker and renders with no history → concurrent quote/history and display-only work → history independently publishes, worker calculates → current quote is verified and repainted. This is not a backend-provider optimization. It reduces one transient empty-data engine invocation and two chart-sync invocations per eligible idle new-symbol selection while preserving all input resets and other listeners. Busy/typing/disconnected/same-ticker interactions retain their original path. Runtime patch `cold-input-experiment.patch` is archived rather than applied. The extra state flag and transitions are not justified by the measured cold results.

|Selection|Endpoint|Phase 2 p50 ms|Experiment A p50 ms|Paired Δ ms, 95% descriptive interval|
|---|---|---:|---:|---:|
|Cold 750 rows (quote fast)|synchronous selection entry|72.5|84.4|-3.6 [-10.7, 147.1]|
|Cold 750 rows (quote fast)|first validated history supplied to chart|459.3|723.2|190.3 [-208.5, 490.4]|
|Cold 750 rows (quote fast)|first chart sync with correct history + quote|459.3|723.2|190.3 [-208.5, 490.4]|
|Cold 750 rows (quote fast)|first live-basis worker response|731.8|1224.3|362.5 [-17.7, 1332.8]|
|Cold 750 rows (quote fast)|first verified ready frame opportunity|747.3|1239.9|364.0 [-21.6, 1359.8]|
|Cold 210 rows (quote slow)|synchronous selection entry|44.5|38.2|14.9 [-145.4, 46.4]|
|Cold 210 rows (quote slow)|first validated history supplied to chart|319.7|439.5|145.2 [-718.3, 444.6]|
|Cold 210 rows (quote slow)|first chart sync with correct history + quote|621.6|756.0|142.8 [-678.6, 655.1]|
|Cold 210 rows (quote slow)|first live-basis worker response|644.9|804.8|164.8 [-698.6, 1005.4]|
|Cold 210 rows (quote slow)|first verified ready frame opportunity|656.0|822.8|172.0 [-698.9, 1010.7]|
|Cached 750 rows repeat|synchronous selection entry|41.1|34.1|-4.9 [-49.5, 30.9]|
|Cached 750 rows repeat|first validated history supplied to chart|45.3|39.1|-3.7 [-49.1, 39.6]|
|Cached 750 rows repeat|first chart sync with correct history + quote|45.3|39.1|-3.7 [-49.1, 39.6]|
|Cached 750 rows repeat|first live-basis worker response|96.0|99.5|15.9 [-17.0, 134.0]|
|Cached 750 rows repeat|first verified ready frame opportunity|131.3|118.3|-10.8 [-31.3, 175.9]|

Stage decomposition (descriptive median elapsed ms, 4 pages per arm; timing endpoints are not pure CPU):

|Selection|Stage|Phase 2|Experiment A|
|---|---|---:|---:|
|Cold 750|market fetch begins after select|74.2|85.5|
|Cold 750|mock wait + fetch response|283.5|435.6|
|Cold 750|response to JSON completed|12.2|22.6|
|Cold 750|JSON complete to first history chart sync|100.7|139.2|
|Cold 750|first worker job response|276.9|469.7|
|Cold 750|cumulative chart sync elapsed|94.6|165.8|
|Cold 210|market fetch begins after select|45.8|39.0|
|Cold 210|mock wait + fetch response|255.3|350.8|
|Cold 210|response to JSON completed|4.4|40.8|
|Cold 210|JSON complete to first history chart sync|14.8|26.6|
|Cold 210|first worker job response|111.5|82.7|
|Cold 210|cumulative chart sync elapsed|80.9|128.7|
|Cached 750|market fetch begins after select|—|—|
|Cached 750|mock wait + fetch response|—|—|
|Cached 750|response to JSON completed|—|—|
|Cached 750|JSON complete to first history chart sync|—|—|
|Cached 750|first worker job response|31.3|65.1|
|Cached 750|cumulative chart sync elapsed|42.9|37.9|

Every AB paired run had exactly one fewer synchronous empty snapshot and two fewer chart syncs for all three selections. Worker job count remained the same. Cached return did not request new daily history. The cold elapsed median nevertheless worsened on both rows and CIs are very wide. In the AA controls, byte-identical builds vary substantially; this undermines attribution to the transient-input change, not the real user requirement. The cheaper synchronous work is proven, but meaningful end-to-end speed improvement is not. Do not promote A.

|AA byte-identical control, n=2 pairs|First-ready frame opportunity p50 A|p50 B|Paired delta range|
|---|---:|---:|---:|
|Cold 750 rows|1655.9|1106.9|[-906.1, -192.1]|
|Cold 210 rows|735.4|622.6|[-232.7, 7.1]|
|Cached repeat|206.5|86.0|[-198.4, -42.8]|

## B: no-history duplicate chart-sync guard (rejected)

The no-history `renderOptions` path is synchronous and invokes `dpPaintOptions`, which syncs the chart. The quote-invalid early path invokes `dpStrikePending`, whose default reset argument is true and therefore also syncs the chart immediately. The original `renderWorkspace` first syncs the chart anyway, duplicating this work. One-line `cold-simple.patch` skips the pre-analysis chart sync only without selected rows. A focused functional pair against the frozen control passed both pages, with exact six selection signatures, including delayed/uncancellable superseded history response, valid cached repeat, same-ticker reset, popup selection, real typing and disconnected selection. No mixed ticker history/quote, no stale old rows on the simulated superseded selection. This is a fixture witness of submitted/accepted chart input, not a physical pixel-staleness test. The simple alternative retains all original input-reset and autocomplete logic.

|Case|Phase 2 chart sync calls|B chart sync calls|Phase 2 ready ms|B ready ms|
|---|---:|---:|---:|---:|
|Cold 750|11|8|793.4|646.3|
|Cold 210|11|9|1499.2|742.9|
|Cached repeat|9|6|95.6|83.4|
|Superseding selection|13|9|1167.3|728.0|
|Same-ticker reset|9|6|60.0|41.1|
|Selection with Company Information open|11|8|383.5|377.5|

Chart-sync calls 64→46 (−28.1%); synchronous engine calls and worker jobs matched. Per-selection route counts matched. Overall 41→40 request events due solely to an absent intraday request for the deliberately canceled old synthetic ticker; no provider-budget or live-wire improvement claimed. These are operation counts and one functional-pair timing, not statistical speed evidence. Unexpected exceptions before `dpPaintOptions` could skip the original synchronous scope reset; a catch/fallback could retain that safety at the cost of more logic. Given absence of stable user-facing timing evidence and the existing broader Phase 3 chart improvements, do not integrate this proposed runtime change. Retain original Phase 2 history, quote, account/credential and chart-scope reset behavior.

## Reproduction and disposition

Apply each archived patch independently to separate immutable copies of the Phase 2 control. **Never apply either to production or stack them.** Build A validation: run `unshare --user --map-root-user --net env CHROMIUM=/path/to/chrome-headless-shell python3 cold-selection-trace.py /path/to/phase2 /path/to/A --pairs 4 --aa 2 --output cold-input-coalescing-ab-aa.jsonl`. Build B: same command with B path, `--pairs 1 --functional-only --output cold-no-history-dedup-functional.jsonl`. Check exact signatures, route/symbol multisets for A, and per-selection request counts (plus canceled-request distinction) for B. Raw compressed traces are byte-preserving. Keep network disconnected; no live-provider or login behavior is part of this protocol. Native Windows Edge, macOS Safari, refresh-rate physical display, live latency, and user account are untested. Runtime change **NOT integrated**; no push, deployment, backend or credential access from this lane. Continue with the independently tested calendar and chart optimizations and final integrated qualification; do not infer a cold speed claim from rejected experiments.
