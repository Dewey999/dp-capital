# Engineering review and decision log

**Recommendation** — Keep this build isolated for a controlled review. Repeat selections and validation reopening improve substantially. Full live acceptance still requires authorized provider traffic and native desktop testing. The two benchmark series disagree on several tails. No median should be used as an SLA.

## Primary paired comparison

Four fresh pages per revision, alternating order, with no competing browser test jobs. Times are milliseconds. The underlying runs, the less favorable first series and the earlier variants are all in [Measurements.md](Measurements.md). The [method](README.md) defines timing boundaries. Numbers below are observations on one Linux machine.

| Interactive operation | Production median | Candidate median | Change | Production p95 | Candidate p95 |
|---|---:|---:|---:|---:|---:|
| Cached selection | 215.30 | 20.95 | −90.3% | 251.5 | 36.1 |
| Uncached selection | 225.05 | 221.40 | −1.6% | — | — |
| Quote receipt to watchlist DOM | 8.90 | 9.40 | +5.6% | 23.8 | 23.3 |
| Worker response | 61.70 | 8.75 | −85.8% | 75.5 | 64.3 |
| First validation open | 47.15 | 51.20 | +8.6% | — | — |
| Validation reopen | 12.95 | 0.80 | −93.8% | — | — |
| Visible date picker toggle | 16.65 | 16.70 | +0.3% | 19.4 | 17.0 |
| Crosshair frame | 16.60 | 16.60 | 0% | 20.0 | 20.6 |
| Zoom frame | 16.65 | 16.70 | +0.3% | 19.2 | 18.7 |
| Timeframe frame | 16.60 | 16.60 | 0% | 20.3 | 18.3 |

The isolated series had 24 repeat observations per build. In the first series, cached p95 was 91.8 ms and one repeat took longer than 100 ms. Watchlist p99 was 64.4 ms isolated and 117.2 ms in the first series. The first series also had slower chart tails and 22.9% higher median main-thread task time. One candidate page had a 64 ms p95 hover interval while the other three were around 20–23 ms. Those observations remain part of the evidence. There is no measured guarantee of 120 Hz or a sub-50-ms worst case.

## 1. Baseline and architecture

The deployed Pages revision serves an HTML shell, JavaScript, a worker and same-origin financial data. Firebase Authentication and Realtime Database handle browser identity and journal state. The browser uses managed provider endpoints and a relay. Some server sources in this repository are offline installers. Their presence does not establish the revision running in Google Cloud.

On the baseline each of nine selections fetched daily history even when returning within seconds. The 180 ms fixture delay dominated repeats. Existing code already kept quotes and history independent, reused keyed watch rows and batched accepted trades. The largest blocking asset investigated was market-intelligence.js, including 4,377 public SEC integrity strings. Three real public probes returned 264,889 encoded bytes for that script. Public probe timings include the Cloud egress path and say nothing about authenticated API cold starts.

## 2. Real-time rendering

Kept ingestion, chronology, REST correction, subscription repair, provider budgets and the existing 4 ms trade batch and 80 ms analytical notification policy. Only the price flash class update changed. Repeated same-direction ticks alternate animation keyframes without removing and restoring the same direction. The existing visible-value checks and stale timers still run. A dirty-symbol-only shortcut risks losing minute changes, previous-close repairs or changed account notes. No new event bus was justified.

The separate 25-row traffic trial measured 0.7 to 0.6 ms median row work and 14.5 to 14.2 ms median delivery, but p95 worsened from 22.8 to 35.1 ms. The larger paired tests suggest the greatest benefit comes from work removed elsewhere. Keep monitoring the tails.

## 3. Chart trials

The existing canvas preserves session slots, quote-only previews, missing-bar gaps, overlays, volume, theme and keyboard interaction. Retained changes guard identical DOM writes and avoid repainting unchanged historical views. Intraday updates, reference fields, range checks, theme, resize, session changes, selection, panning and zoom still invalidate their respective outputs. Thirty identical syncs on a populated daily chart went from 30 draws and 330 mutations to zero of both. During 120 pointer moves the same chart produced 367 mutations instead of 1,217. Median pointer draw time fell from 2.3 to 2.2 ms.

A second canvas experiment copied the static price layer before crosshair rendering. Its median hover draw was 1.9 ms versus 2.2 ms in the preceding trial. The small gain required an extra bitmap, up to about 8.8 MB at the trial cap, copies, and invalidation rules for volume emphasis and theme. Discarded that variant. The measurements remain under raster.

TradingView Lightweight Charts 5.4.0 loaded a 750-candle series, volume and two price lines on a separate 800 × 260 surface. One cold initialization including imports and two frames took 399 ms. Simulated hover, last-bar updates, logical range changes and dataset replacement reached median next-frame intervals of 16.7, 16.6, 16.6 and 16.55 ms. There was no demonstrated frame-cadence advantage. This is a screening benchmark, with simpler overlays and different geometry. It does not validate a drop-in replacement. Retaining canvas avoids duplicating session semantics, precise label rails, hit testing and custom zones. No new runtime chart library.

## 4. Worker and computation

Previously a ticker or dataset change destroyed the analysis worker. Now an idle same-account worker takes a fresh frozen dataset and the new policy-checked job. A busy worker with mismatched data is terminated. Generation checks, job IDs, currency of the quote and synchronous fallbacks remain. Median worker creations dropped from nine to two. Work remains single-flight plus the latest pending job. A shared worker would increase cross-account state and lifecycle complexity. Transferring ownership of the original arrays could detach data used for charting or synchronous recovery. No change to arithmetic or precision was justified.

The unchanged V5.1.1 engine matched the original on 120 exact complete snapshots across ticker changes, repeated datasets, 1–90 day selections, gaps, missing quotes, short series, daylight-saving and early-close inputs. Of those 41 were evaluable and 12 included descriptive backtests. The rest include legitimate unavailable cases. No holdout data was used.

## 5. Caching and request policy

The new in-memory daily cache holds at most 12 symbols, 1,500 bars per entry and 120 seconds from provider fetch. It rejects bad timestamps, clock reversal, unexpected feeds and recovery responses. It only records ordinary passed responses. Reuse reruns the same structural validation, including completed-session checks. Account, credential, Alpaca generation and feed partition it. It never stores quotes. Quotes continue to refresh independently. Nine daily requests became three, while three quote calls remained three. No added prefetch, browser persistence of provider candles, cross-tab sharing, rate-limit exceptions or fabricated data.

Historical Validation can show its existing body on reopen only with the same immutable window, authenticated user, ticker, credential generations, provenance, day, policy and current session coverage. The worker still recalculates or reuses its validated result. An initial open remains dependent on calculation. No change to earnings, news, calendar or valuation TTLs. Existing private research state and live/history distinctions are preserved.

## 6. Independent panels and startup

Instead of shipping all SEC pins at startup, the market script authenticates 26 small public JSON indexes. Only the relevant letter is loaded when needed, with an integrity check on both index and report. A successful index is held in tab memory. The same abort signal and timeout cover both requests. The cost is one extra request for a previously unseen prefix. No SEC receipt was removed. The builder and unit test verify all 4,377 report pins. In Chromium, delayed core data and a failed filing request still showed saved NBIS, TOST and PLTR statements in 35, 50 and 50 ms in one local trial. Slow or offline first access may not load a missing index. Network errors never turn into zero financial values.

Across the seven changed runtime files, raw bytes dropped from 879,180 to 619,264 and local gzip estimates dropped from 342,703 to 177,915 (−48.1%). These are changed-file totals, not an entire page transfer. The journal startup trial improved from 661 to 616 ms, while the isolated provider-ready median rose 1.3%. Same-context reload to mock Alpaca readiness fell from 454 to 418 ms in three pre-calendar samples. App startup depends heavily on network and authentication. The extra panel fetch and varied readiness data rule out a general startup-speed claim.

## 7. Backend and infrastructure

Inspected available request routing, transport limits, single-flight locking, SEC extraction, credential handling, journal and provider initialization. No authenticated production runtime access, actual provider request, live cost data, CPU allocation, concurrency setting, Firestore operation count or service cold/warm trace was available. Browser code shows Realtime Database, which is distinct from Firestore. Do not infer a Firestore cost saving. Google Cloud CLI and an authenticated project were absent. No login was attempted.

The isolated cache.patch records a conservative earliest expiry and skips a full locked cache scan while no item can be expired. TTL checks, cancellation semantics, per-call JSON decoding, bounded eviction and access budgets are preserved. With 128 entries, median hit time went from 8.73 to 2.20 microseconds for small records and 71.89 to 50.12 microseconds at 32 KiB. Concurrent readers shared one load and received independent objects. This is a local Python microbenchmark. Its absolute savings are small compared with network time. The change stays outside Phase 19 and production. Pooling, compression of dynamic authenticated replies, instance minimums, concurrency and retries should be decided from service traces. A process-local SEC governor cannot enforce aggregate limits across scaled instances. No new paid service, recurring expense or cloud write.

## 8. Integrated performance and technology decisions

Isolated main-thread task time was 3.81 versus 3.73 seconds per scenario, script time 0.605 versus 0.545 seconds, style recalculations 1,676 versus 1,271 and ending main JS heap 4.77 versus 4.63 MiB. Layout duration increased 7.6%, long-task count rose from 5.5 to 6 and heap growth during measurement rose 15%. GC timing, initial heap and worker memory are uncontrolled. Four pages are insufficient to resolve small differences. The earlier combined trial had larger negative swings. The directory split and cache gains are stronger evidence than these CPU totals.

| Candidate | Measurement and tradeoff | Decision |
|---|---|---|
| Native performance APIs and dedicated workers | CDP, PerformanceObserver, requestAnimationFrame and mutation counts work in the lab. Instrumentation adds load. Native fallback and existing CSP remain intact. | Tools stay outside the dashboard. Retain idle-worker reuse. |
| Lightweight Charts 5.4.0 | About 200 KB standalone before compression, 4.49 MB observed JS heap growth in the trial. Apache-2.0. Integration requires license, notices and TradingView attribution/link review. | Reject replacement pending full-feature parity and device advantage. |
| Perspective client, viewer and datagrid 5.13.1 | Indexed 25-symbol updates to flush took 5.65 ms median and 25.3 ms p95. Setup 1.54 s. Resource Timing observed 5.16 MB in the page, excluding worker-only fetches. Heap growth 3.39 MB excluding workers. Apache-2.0. | No advantage over keyed native rows. Extra Wasm startup, worker policy, formatting, accessibility and mobile testing costs. The deprecated FINOS packages were removed. |
| DuckDB 1.4.3 | Local single-thread in-memory Python trial. Import and setup 572 ms. Median sum of 750 integer volumes 0.60 ms. MIT. | No deployed database or native extension. A batch research engine might benefit from columnar execution at much larger scales. |
| DuckDB-Wasm 1.32.0 | Setup 2.23 s, integer sum 2.25 ms median against native JS below timer resolution at median. The MVP Wasm alone is roughly 38 MiB uncompressed. Worker transfers are absent from page byte and heap counters. MIT. | Reject for small hot-path datasets. No financial engine port. Floating-point, missing-value, CSP and browser worker semantics would need separate validation. |
| IndexedDB, Shared Workers and prefetch | No demonstrated need after repeat selection met the median target. Extra invalidation, private-state persistence, browser lifecycle and upstream load risks. | Leave existing storage and subscriptions alone. No shadow networking. |

The bench uses exact npm versions and a lockfile, esbuild 0.25.12 and loopback files only. No candidate library runs in production. Library-level browser compatibility, sustained GPU cost and memory were not certified. Supply-chain, notices and privacy reviews must precede any later inclusion. The index files increase the asset count by 26 while reducing mandatory startup bytes. Maintenance now includes the sharded builder, scoped cache, worker lifecycle and regression tests.

## 9. Stress, compatibility and regression

* All 185 Node tests, engine bundle check, release fingerprint and available offline Python contract suites passed. The first dashboard test expected an obsolete automatic earnings popup on both production and candidate. The updated check opens and closes it explicitly. A calendar fixture now uses an ISO timestamp. The provider fixture no longer collides with the application's database binding and correctly schedules async socket responses and enables the Market watchlist. No production authentication was changed.
* Chromium covered mock auth, tabs, vault, funds, earnings, SEC failures, journal notes, market calendar, responsive charts, overlays, custom strikes and retired observation UI. One concurrent Journal Notes trial timed out when the browser intercepted a Load more click. Three independent retries passed. A timing-sensitive issue remains possible. There is no claim that every run passed.
* Linux Playwright WebKit passed the dashboard, mock login and controlled provider checks. In the mixed profile WebKit readiness slowed 974 to 1,095 ms. In uniform it improved 1,315 to 776 ms. Chromium mixed was 1,014 to 1,008 ms and uniform 1,114 to 824 ms. Two runs per profile were made with overlapping test activity. Each side had one vault, three Finnhub quote requests for 18 symbols and one snapshot request. No native Windows Edge, macOS Safari, physical mobile device or hardware high-refresh testing was available.
* Two simultaneous same-context pages retained separate replay prices after older events and offline/online toggles. This tests client state, not a physical relay outage. Unit tests cover stale responses, aborts, disconnected sockets, repair and five minutes of simulated polling budget. The eight-hour accelerated handler trial made 115,200 successful two-symbol updates per revision plus 115,200 older rejected events per revision. The candidate heap after forced collection stayed between 4.56 and 4.58 MB. This excludes DOM, real time, market transitions, GPU and backend. Handler harness elapsed time varied from 2.45 s baseline to 3.12 s candidate despite unchanged ingestion code. No claim of socket CPU savings.
* At DPR 2 the extended candidate trial sent 18,000 quote records in 720 batches. All last timestamps matched. It produced 596 displayed SPY updates, 10.15 ms median and 26.7 ms p95. The 720 crosshair frames had median 16.6 ms and p95 19.4 ms. Thirty-six repeat selections had median 21.7 ms and p95 31.7 ms. Two workers handled 47 returned jobs. The screenshot was inspected at desktop width. This is a deterministic workload, not a day-long browser soak.
* Missing private source prevented five version-specific research.py patch tests, the deployed market.py integration test and Phase 19 replay tests requiring receipts.json and cells.csv. The standalone reviewed rules did run. Neither the private research inputs nor the sealed 2027 holdout were accessed. Real account, vault and paid research operations were not performed.

## 10. Refinement and residual risk

The repeated calendar traversal was measurable in both worker and browser paths. The candidate retains a single completed-session window keyed to New York day and the exact close boundary, returning a fresh copy. A repeated 750-session lookup dropped from 3.025 to 0.0063 ms median. All 20,820 generated comparison windows matched, including calendar boundaries, changing lengths, early closes, mutated returned arrays and reversed time. Public exchange dates were used. No holdout prices were involved.

Ten repeated date picker openings now replace the grid once rather than ten times, keyed by selected date, month, exchange day and origin. The original menu benchmark mistakenly toggled a hidden dialog. Only the corrected paired runs count. Other rejected directions include full persistent quote caching, concurrent provider fan-out and changing precision. Users still wait on uncached providers. First validation time, hover tails, journal pagination, non-native browser differences and readiness variability warrant more observation.

## 11. Release candidate

Use [Release.md](Release.md) for rollback, approval gates and cloud inspection. An owner-authorized live trial should measure provider timestamps separately from first byte, API handling, event-to-frame and actual paint. Collect native frame traces on 60 and 120 Hz devices, examine account switching, replay the journal timeout and monitor the first SEC request over a slow link. No production traffic switch occurred. Phase 19 remained on its own branch at f00773918c5da98051bbef716bba71bb8242635e.
