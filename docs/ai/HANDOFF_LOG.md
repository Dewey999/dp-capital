# AI handoff log

Append a dated entry for every meaningful project checkpoint. Keep verified facts distinct from reported history and proposed work. Do not include secrets or personal data.

## 2026-12-14 — Cross-agent documentation foundation
- Inspected main at 477d803df516302d3b0f7a6aa2f1e6226b6b096b; compared with a1bff77417fc6c7ad23a7ab7c5f2a877cd402891 (eight later commits, UI files only).
- Reviewed root README, engine README/build, adaptive structure, strike selector, preset test and observational-validation README.
- Canonical AGENTS.md and vendor entry points created with context, engine/research history, and release guidance. Documentation only; no runtime changes. Current live deployment and test results were not independently reverified during this documentation task.
- Next: owner review of the documentation PR. Later, resume the separate observational validation branch (cloud activation pending). Preserve Shelf Lean as frozen baseline unless explicitly superseded.

## Entry template
Date / task:
Baseline and branch:
Changed files and behavior:
Tests and reproducible evidence (include omissions):
Release status / verified revision:
Risks, unresolved issues, and next step:


## 2026-12-14 — server-side account vault opt-in frontend preview
- Baseline: `3c8481e25019b0f24cd3b03b7416c3ec28f070c5`; engine bundle untouched. Branch `feature/account-vault-preview` is not merged or published.
- Preview flag `?vault=pilot` restores all three existing saved connections via authenticated metadata; stored keys are not returned to the frontend. The Finnhub relay waits for authenticated `ready` before subscribing. Normal URLs retain existing device-vault behavior. Preview is read-only (no save/replace/forget/disconnect controls), and deliberately does not erase old device credentials. It requires all three provider credentials already saved for an allowlisted pilot account. No private UID or credentials are in this change.
- Evidence: owner-provided staging console results show authenticated vault status, all three saved-provider requests passing and one live crypto trade received through the relay. JavaScript syntax parsing and six isolated mocked routing/account-scope checks passed. Full repository regression, authenticated browser preview, two-device/account isolation, mutation and cost/latency checks remain release gates. Public rollout and frontend mutation controls not implemented.
- Next: run repository regressions on this branch; review a restricted preview deployment on the existing approved origin, then complete account key management before production release. Existing production backend and main dashboard not changed by this branch. Keep saved credentials and old deployment for rollback.


## 2026-12-14 — managed account vault (release candidate)
- Base: ae0bf833895ada87a1d54884d1bce9cc84f1654b. Owner confirmed default-preview login from a fresh private session and authorized the account-storage release. No engine or production API calculations changed.
- Branch feature/account-vault-managed probes the authenticated vault on the normal URL, accepts partial saved-provider state, restores connections without exposing keys, and adds explicit verified save/replace, session disconnect, account forget and forget-all controls. Device-only rollback remains available with ?vault=device; unprovisioned users retain device storage after explicit backend ineligibility, and a transient failure does not silently restore local secrets. Existing device-local backups are not erased remotely. The server-side vault remains restricted to pre-provisioned accounts; do not expand the allowlist or cloud privileges indiscriminately.
- Evidence: prior preview passed 31 repository tests, browser smoke, all three authenticated provider checks and relay live trade; owner verified fresh browser preview. New branch syntax parsed and 13 isolated mocked lifecycle cases passed. Added persistent unit and browser mutation smoke tests; full candidate regression and browser execution are pending (requires full checkout/Playwright). Do not use real saved keys in destructive smoke tests. Account enrollment for additional users requires separate least-privilege provisioning of their secrets and server allowlist; no automatic public enrollment in this release.
- Release gate: test the exact candidate in Cloud Shell, then merge only tested head. Verify normal URL on a fresh session, maintain previous preview and production backend as rollback. Actual cloud relay/provider costs, concurrent connections and server-side mutation behavior are not fully live-tested. No secret values or personal user identifiers in repo.

## 2026-12-14 — prospective collector activated; owner status panel candidate
- Collector deployment and scheduler enabled by owner in Cloud Shell; 39/39 tests and three-symbol cloud smoke passed, create/duplicate/read guards returned 200/412/403. Old evaluator remains paused; first real capture and all scoring remain unverified. See OBSERVATIONAL_VALIDATION.md for contracts and outstanding exceptions.
- Main baseline fbb7857fada94ea89aa5d4ad5d527b8e8c684062; feature/owner-observation-panel adds a profile-menu modal and separate authenticated aggregate status reader. No engine, journal or provider routing modifications. Canonical AGENTS.md updated; Claude and Gemini already reference it. No personal data or credentials committed.
- Status-service authorization/integrity tests added but not yet run in Cloud Shell. Full repository and browser regression, dependency lock/review, actual service URL, owner/nonowner live access, account switching, and responsive UI remain release gates. New status service not deployed and feature branch not merged. Rollback is previous main baseline. Obtain explicit approval for new cloud resources and release; leave collector schedule unchanged.

## 2026-12-14 — owner status service release verification
- Runtime candidate `67929504885811310d59d2b096e15229bd058b56` passed 32 repository tests, 3 status-service tests, and all three browser smoke suites; frozen engine diff/build checks passed. The owner authorized publication. Only documentation changed after the tested runtime commit.
- Read-only status service deployed and serving 100% traffic on `dp-observation-status-00002-dkg`. Missing/invalid token HTTP 401; live owner browser HTTP 200 with the expected frozen engine, 127-symbol universe and no archived sessions yet. Valid nonowner denial is mock-tested, not live-tested. No changes to collector schedule or production engine. IAM propagation and non-root package file permissions resolved; eight moderate transitive dependency findings remain, no high/critical audit failure.
- Approved to merge PR #17; actual Pages delivery and owner UI still require verification. Previous main rollback baseline `fbb7857fada94ea89aa5d4ad5d527b8e8c684062`. First real scheduled capture, independent outcome scoring, historical data exceptions and dependency review remain open. Do not mistake status counts for accuracy.

## 2026-12-14 — Startup polish and history outage diagnostics (candidate)
- Base main `cf851b209a036f3efe0cce6c77cb9d2111750452`. Owner confirmed the validation menu is visible; screenshot shows TSLA historical references unavailable and saved-account market request HTTP 503. This is not explained by exchange closure alone. Exact failure and strict history audit remain unverified; do not bypass data quality, switch credential storage silently or modify production engine.
- Branch feature/startup-performance-polish aligns the validation menu with adjacent actions, constructs its dialog only when first opened by the owner, replaces the 700 ms vault-account poll with auth lifecycle events and preserves HTTP status codes for failed ordinary/recovery requests. Asset versions bumped. Existing vault and validation browser fixtures updated; no engine, cloud, collector, or credential contract changes.
- Release pending full unit and browser regression and startup timing comparison. Further optimization of hidden journal rendering and request sequencing requires measured evidence and focused regressions. No claimed speedup or backend fix yet. Rollback is the base main commit. Investigate the failing market service separately using sanitized diagnostics.

## 2026-12-14 Mountain Time — Completed-session backend fix and frontend optimization candidate
- Owner-provided Cloud Shell audit found both ordinary and recovery historical requests excluded the current exchange date after close. A private candidate used the frozen engine exchange calendar (1505 sessions, 2023–2028), completed-session end boundaries and session-aware cache keys; missing latest bars are not cached. Passed 12 calendar/filter cases, two cache cases, 12 mocked integration cases and 15 existing account-vault cases. With explicit owner approval the existing vault backend deployed revision `dpcapitalvaultpilot-00002-com` (100% traffic; compared service config/runtime/entrypoint preserved). Original source retained privately for rollback. Owner browser verified ordinary history freshness for two symbols and showed populated after-hours structural references. Next regular-to-after-hours transition and wider live symbol coverage remain unverified. No engine or collector changes.
- Frontend candidate: deferred hidden-journal cloud calculations (flush on first open/visibility), lazy owner validation dialog, matching profile row style, immediate auth lifecycle restoration with synchronized research identity, cached exact symbol lookups, reuse of accepted connection-test quote, reduce hidden research polling, refresh invalid cached history before recovery, preserve sanitized HTTP statuses and guard malformed market responses, local favicon. Keep the existing quote/session/price-basis gates. No changes to provider contracts, engine sources/bundle, collector, cloud configuration or dependencies. The single-concurrency vault backend is not a reason to increase parallel startup traffic.
- Tests: changed JS syntax compiled and three focused regression cases plus 13 vault-management cases passed in an isolated JavaScript runner. Full Node suite, mocked Chromium suites and synthetic startup benchmark have not yet run; no measured end-to-end speed claim. Added tests/unit/test-startup-performance.js, browser assertions and tests/benchmark_startup.py (baseline and candidate, synthetic journal only). Review test output, then seek separate explicit release approval. Main rollback remains `cf851b209a036f3efe0cce6c77cb9d2111750452`; engine frozen at `a1bff77417fc6c7ad23a7ab7c5f2a877cd402891`.
- Follow-up verification: owner Cloud Shell ran the initial candidate `6e334d033a98298bd46f1eebb6d5982c60c4ff7d`: engine build passed, 34 of 35 unit tests passed, browser/benchmark stages stopped on the recovery regression. The candidate had refreshed every invalid cached history, which could replace the original ordinary history with a malformed response. Corrected to refresh only on a completed-session mismatch, preserve the original on a wrong ticker or recovery-shaped ordinary response, and otherwise retain the original verified recovery routing. Four focused startup and all four existing history-recovery tests passed in an isolated JS runner using the actual frozen engine and exchange calendar. Full Cloud Shell regression and benchmark still pending; no production changes.
- Release-gate evidence: owner Cloud Shell tested exact runtime commit `9b8ba49815c526d35d19b721f5d6be7117bc5ee9`. Engine build integrity passed, all 36 unit tests passed, and all three mocked Chromium smoke suites passed. Three-run synthetic startup benchmark (2,000 synthetic journal entries; no real provider traffic): median dashboard-ready 228.5→216.3 ms, auth-to-vault request 616.6→4.2 ms, hidden journal renders 1→0 (2.9→0 ms), total journal rendering 2.9→2.7 ms. Journal hero summary identical in fixture; nonowner dialog not constructed. These are synthetic timings and not a live-network or production performance claim. PR #18 remains pending explicit owner approval and live browser verification. No frontend merge/deploy or backend change performed in this step.

## 2026-12-15 — price chart candidate
- Baseline 93670647b57ae585432d55c9e9c229f1387843fc. Horizontal price references and display-only canvas chart replace Immediate Trading Range. Existing daily bars and intraday endpoint; quote marker separate from completed bars. MAX is available history only; ATH omitted until verified full coverage. Engine, worker and provider settings unchanged.
- Tests added; unit, browser and authenticated provider checks not executed in connector-only environment. Verify intraday timestamp/coverage contract and responsive alignment before release. Candidate only; production unchanged.


## 2026-12-15 — compact chart polish
- Base 70050c4a9e0ce3053e03ea6ef81794b4e6b83448. Owner feedback after actual production chart use: excessive height and whitespace, missing cursor price, colorless reference endpoints. Bound the normal canvas height independently of intrinsic size; preserve expanded view. Add two-axis cursor with price and time labels, smaller volume allocation, and theme-derived range colors. No engine or provider changes. Added geometry and browser regression coverage. New tests pending execution; prior chart release passed 38 unit tests and mock browser checks, and owner verified live provider schema.

- Targeted verification: actual chart module parsed and all 3 chart unit assertions passed in V8; mocked canvas interaction passed loading, hover price/time, vertical cursor changes, and clearing. Isolated Chromium layout assertions completed at 3840×2160, 1920×1080, 1280×720 and 390×844 (compact plot 280/237.6/190/210 CSS px; expanded view larger; no overflow or intrinsic growth); Chromium teardown timed out. Full checkout suite not rerun due to inaccessible GitHub from local shell. Owner explicitly approved pushing this UI-only revision. Full-dashboard visual verification and Pages delivery remain pending.


## 2026-12-15 — range marker and structural card density
- Base 3bf9ac65938df789739fe597ae905f039bf3600a. Fixed hidden range tracks when current quote exceeds the bounds of completed observations, or quote is unavailable. Preserve historical endpoints; pin out-of-range markers with an explicit label rather than inventing a new high or low. Support and Resistance cards use content-sized height and tighter tier spacing, without changing structural calculations. Added range-marker edge cases and browser regressions. No API, engine or provider changes.


## 2026-12-15 — chart axis and reset polish
- Base 16ce2ed58a10823c26af54cff19df9993ce4f99d. Owner authorized chart-only alignment: unified price label rail and baseline, collision suppression, time labels clamped to plot, consistent numeric readout, and Reset view enabled only for a changed viewport. No engine, market data, structural cards or provider changes. Added pure geometry and browser regression assertions; full checkout tests pending.


## 2026-12-15 — chart and structural presentation refinement
- Base e38fdbe8d10ac8bd33b1740e74a781d31b60c343. Owner requested toolbar cleanup, candle spacing, unclipped axes, exact volume hover, and previously agreed equal-height four-tier S/R layout with live percentage distances. Display-only changes. Existing structural engine and strike calculations untouched. New chart and layout assertions added; full browser validation pending.

- Validation: both updated JavaScript files parsed successfully, all seven chart unit assertion groups passed, all eight structural value/status/distance IDs were checked for uniqueness, and eleven mocked chart integration assertions passed (volume, crosshair, chart type, missing levels, live distances). Full real-browser regression not run in this environment. Cache-busted all three changed client assets.


## 2026-12-15 — approved Option A expiration presets and custom calendar
- Replaced fixed DTE presets with 1D (next eligible session), This Week (default, last eligible session of week, rolls forward after target day), Next Week, Monthly (next standard monthly target distinct from current weekly target, shifted for exchange holidays). Actual calendar DTE continues to be passed to the existing structural selector; dates are exchange-session targets, not verified option listings.
- Existing expiration dialog and Apply/Cancel retained; only native date selection replaced with themed custom month grid. No provider requests, engine math or dependencies changed. Added date and UI regressions; full browser suite pending.

- Owner additionally requested price-line alignment. Use actual bitmap/CSS dimensions for canvas transforms, extend the line to the tag edge, and center price labels at the exact shared plot coordinate. Added browser assertion; full browser run remains pending.


## 2026-12-15 — subtle chart structural labels
- Owner approved plain text on left above S/R lines, no chips. Visible labels retain exact tier identity; collision suppression favors nearer tiers. Auto-scale includes nearby Immediate levels within a bounded half-span extension per side when S/R is enabled and not panned; no distant major levels forced into the scale. Unavailable levels show neutral 'No eligible level' rather than colored dashes when structural results exist. No engine or data changes. Full browser validation pending.


## 2026-12-15 — neutral watchlist selection
- Owner requested TradingView-style neutral selected-row outline without green fill or accent strip. Use the theme's muted color with an inset 1px ring so row dimensions remain unchanged. Keep quote colors, keyboard focus, edit mode and watchlist logic unchanged. CSS-only presentation update with cache version bump; real-browser verification pending.


## 2026-12-15 — separate watchlist change columns
- Owner requested separate CHG and CHG% columns. Normal watchlist now presents Symbol, Price, Chg, Chg% in four aligned grid columns using existing quote nodes. Edit mode retains its prior three-column quote layout and remove controls. Preserve neutral selected outline, quote direction colors and quote data/update logic. Narrow container styling reduces padding, logo and numeric sizes. CSS and header markup only, cache version bumped; full browser verification pending.


## 2026-12-15 — quote-synchronized chart endpoint
- Owner approved a neutral latest-price guide and provisional display of incoming quote observations. The 1D chart adds a hollow quote-only candle or dotted line extension from completed bars when the latest quote is fresh and in a later five-minute bucket; observed prices only, no invented volume, no fabricated intervening bars. Provider OHLCV arrays and analytical engine unchanged. The overlay disappears when provider bars cover its bucket, on stale/invalid quotes, or after the regular session. Footer/readout distinguish provisional quote data. No additional requests. Browser verification pending.


## 2026-12-15 — continuous quote endpoint appearance
- Owner requested removal of the dotted endpoint and white dot and a solid, slightly translucent developing candle. Line mode now uses one continuous path including the eligible quote-only point; candle mode uses the existing filled body/wick renderer at 65% opacity for the provisional observation only. Neutral current-price guide, quote-only disclosure, missing-volume guard, reconciliation and analytical data unchanged. No extra requests. Targeted tests and simulated rendering checks; real-browser verification pending.


## 2026-12-15 — compact chart and strike disclosures
- Owner requested removal of verbose persistent footer text. Move full chart and structural strike details to small accessible disclosure controls, keep transient OHLC hover readout and a compact Developing status. Existing quote and strike data/logic unchanged; no API changes. Source checks and chart unit tests; real browser verification pending.


## 2026-12-15 — Phase 4 historical display recovery candidate
- Owner approved validated coverage improvements as display-only; archive methodology: independent confirmed-heuristic major and mature intermediate references, optimized suffix scan, up to 500 sessions, preserve every existing tier and analytical strike pool. Distinguish references on cards, chart and evidence panel. Do not apply to provisional history. No extra API calls, no new dependencies, no unsuccessful exploratory reaction filter. Production merge gated on regression/browser validation.


## 2026-12-15 — Phase 5 universal coverage candidate
- Owner requested a universal fix, not ticker-specific rules. Frozen production 31d85840a65f4ff811103be08dfefd8bebbbf932. Research branch research/phase5-universal-coverage; feature branch feature/phase5-universal-coverage. Current private 128-symbol two-feed market-only dataset verified, 266,428 rows. On 256 recent stock-feed origins: historical coverage 1,853/2,048 -> 1,888/2,048; all displayed references including explicit estimates 1,966/2,048. Dated strike availability 1,134/1,536 -> 1,452/1,536. The five diagnostic examples replayed fully populated, but screenshot-derived quote references are approximate and direct data lacks existing proxy verification; not a live-page measurement. 3,842 comparisons preserved original analytical fields exactly, verified independent suffix strike results and checked ordered references. 61-session minimum chosen to retain all 60-return volatility windows, no relaxed integrity or expiry gates. Added neutral dotted chart estimate labels, explicit estimate tier text, strike recent-history disclosure and worker freshness validation; cache versions updated. Source bundle check, 22 targeted groups (17 existing + 5 new), and 11 other unified groups passed locally; full Git-history-dependent and browser tests pending owner Cloud Shell. No production merge, provider changes, API cost increase or cloud mutation. Rollback reference: frozen production above. Do not publish until full regression and explicit owner approval.

## 2026-12-15 — frontend responsiveness candidate
- Frozen main/rollback: `310b71ee3949fe97f89e55a3dcc335845bd805a0` (Phase 5). Owner authorized verified release, not unverified deployment. Candidate moves the existing identical login WebP out of HTML, marks it lazy/async, preloads the three existing Firebase classic scripts in the head while retaining script execution order and auth gate, and lazily reuses the three explicit-locale/time-zone calendar formatters without caching timestamps or changing DTE logic. Cache-busted market script. No engine source, generated bundle, worker, chart, CSS, provider or polling change.
- Local `node engine-src/build.cjs --check` passed; all 57 Node unit tests passed (55 baseline plus two new groups). Exact engine, worker, chart and client-service SHA-256 parity. `node tests/benchmark_frontend.cjs ../baseline`: 2,000 calendar dates exactly equal; five alternating 2,000-call batches medians 100.09 ms baseline / 9.20 ms candidate. Initial HTML 110,315 -> 94,419 bytes raw, 35,418 -> 22,634 gzip. Same 12,196-byte logo now separate, only loads when needed. These are payload and Node microbenchmark measurements, not browser startup or live network performance. Existing isolated browser startup benchmark now accepts already-optimized baseline.
- Chromium executable unavailable in execution environment; Playwright install rejected by network policy. Browser smoke, startup benchmark and authenticated live checks pending. Do not merge until appropriate browser and live verification pass. Production unchanged; no cloud changes.

## 2026-12-15 chart overlay layout

Rollback commit 493714b3a6890e36b5bc3c0edfb1baff94960c9a. The price chart reserves a right-hand column for visible structural labels, reduces zone opacity to 6% (3.5% for historical references), and uses 0.75 CSS pixel boundaries. The price axis retains its own column. Engine integrity, 57 unit tests, and Chromium dashboard smoke passed on the candidate. Release verification follows the merge.

## 2026-12-15 — watchlist startup responsiveness
- Branch perf/watchlist-startup. Deferred non-critical scripts (exchange-calendar, client-services, price-chart, observation-panel) with defer. Market-intelligence.js now loads after dashboard-ready event or short timeout instead of blocking initial parse. Early hydrate of sessionStorage cached quotes into the watchlist paint path so last-known prices appear immediately on reload while live Finnhub refresh continues in background. No engine, provider contract, or auth changes.
- Evidence: local syntax check pending. Full unit/browser regression and live timing measurement still required before merge. Rollback is previous main (db6d0d9).

## 2026-12-15 — watchlist load and reload fix
- Baseline and rollback: main `1df6794465a7b37f8fe8108b18e88a2c8b967a75`. Owner asked for faster dashboard/watchlist and explicitly authorized a live push.
- Changes: the Finnhub connection check now requests the visible symbols with SPY (parallel batches of 12) instead of SPY alone; account-vault reconnect keeps the labelled last-reported prices instead of blanking them; removed the duplicate `price-chart.js` tag from `1df6794` (it broke chart expand in browser smoke); removed the `33a4399` copy of the display-only cache into live `quotes`; added preconnect to the two API hosts; bumped journal and market script versions. No engine, worker, CSS, backend or polling-interval change.
- Evidence: engine bundle check; unit tests including two new ones; browser smoke passed (it failed on the baseline at chart expand). Mock benchmark, 20 symbols, 600 ms simulated API latency, 4x CPU throttle, median of 5: all watchlist prices 2620 -> 1926 ms; dashboard reveal about 0.9 s on both (difference within noise). Synthetic timings, not live measurements. Authenticated live verification pending owner check.

## 2026-12-15 — last-reported prices on reopening (desktop)
- Baseline and rollback: main `4fe5eec06dffae3017a9f005928741e01a0a234c`. Owner reported desktop web still waits on connection before data shows; live push authorized earlier the same day.
- Change: the account-scoped, display-only quote cache moved from sessionStorage to localStorage (kept across tabs until sign-out, 7-day maximum age, 30 symbols) and now also covers the market overview stock cards. Cached values keep their timestamp and are replaced by live quotes; they are not fed to the quote or research engine. Note: they remain on the device after closing the browser unless the user signs out. No engine, backend or polling change.
- Evidence: 60 unit tests and browser smoke passed. Mock new-tab check with 1500 ms API latency: watchlist prices 3328 -> 462 ms, overview cards 3328 -> 291 ms; cache removed by sign-out path. Synthetic, not live. Desktop cause is a hypothesis pending owner confirmation.

## 2026-12-16 — Provider cold-start candidate
- Baseline/rollback: main `28a1e0241dcee53e1d5c6202850329653c550be3`; feature branch `feature/provider-cold-start`. Owner explicitly authorized verified optimization and deployment.
- Parallel saved Finnhub relay handshake with existing quote verification. No subscription before REST success, no new quote batches, failed REST closes pending relay. Shared in-flight Firebase ID-token lookup (no persisted token), earlier connection hints/local dependency preloads, remove redundant provider resets during account restore.
- Fix provider description overflow by using real grid text separate from status pulse; clamp popover position to viewport. Cache-bust changed JS/CSS. Added responsive vault smoke assertions and synthetic timing/failure/account token tests.
- Engine source, generated bundle, worker, chart code and client services byte-identical. No provider API changes, no paid model generation or new cloud configuration.
- Verified: `node engine-src/build.cjs --check`; `DP_STARTUP_BASELINE=../baseline node --test tests/unit/*.js` 66 passed, 0 failed. Deterministic mock with REST 800 ms and saved relay 400 ms: connected 1200 ms -> 800 ms, same socket and quote request counts. Not measured live latency. Browser smoke could not launch: Chromium executable absent; browser download blocked. Python smoke syntax compiled. Live authentication, Safari/Edge and responsive visual checks remain pending.
- Deployment: candidate only; no production changes. Run all browser smoke tests and authenticated checks before release; use existing deployment process. If startup remains slow, profile backend vault-status secret resolution, Alpaca SPY history verification, Claude model verification and relay cold starts separately before any backend changes. Do not bypass verification or add billable warm instances without explicit cost approval.

## 2026-12-16 Phase II frontend candidate
Baseline and rollback 08a90178a4879b8deded2b858d4ae7e7017bdc33. Pages HTML, journal and market-intelligence matched baseline bytes. Branch perf/phase-ii only. Earlier auth registration, single-frame authenticated reveal, concurrent ordinary history and quote retrieval, superseded selection cancellation and latest-selection queue. No backend changes.

Engine build check, 67/67 unit tests and all three mocked Chromium smoke scripts passed. Compare against a worktree at baseline with python tests/benchmark_startup.py ../base --runs 9 and python tests/benchmark_selection.py ../base 9. Alternating paired medians in ms, synthetic data only.
- 2,000 trades, dashboard ready 222 to 206.3, auth to vault 3.7 to 3.8, identical summary and no hidden renders.
- Mock 80 ms fetch delay, vault start 168 to 165.9, Finnhub REST 348.3 to 352.1, Alpaca 355.7 to 353.4, Claude 356 to 353.6. No clear provider gain.
- Mock quote 120 ms and history 180 ms, selection to chart frame with quote and 210 daily bars 360.4 to 230.9. Replacement selection 45 ms into prior load 431.5 to 211.7. One quote and one history per completed ticker. Five to six request starts across three selections because the abandoned ticker starts both requests. Browser cancellation cannot guarantee server cancellation.

Pending authenticated live verification, including provider timing, slow CSS, rapid switching, session changes and Safari. No production deployment. Obtain owner approval before release.

## 2026-12-16 weekly chart review
Branch fix/weekly-chart from 40f6091a0c2f4e21b263170636081e9759e9d688. On-demand half-hour bars for 1W, session dates and ET hover, compact daily fallback. No engine changes. Engine build check, 70 unit tests and all three mocked Chromium suites passed. Synthetic full week 65 bars, Thanksgiving week 59, current session 53 after first interval. Checked 1920 and 390 px. Mock backend routing/cache test passed against a patched copy of the saved staging source. Live service sources, authorized provider checks and both releases pending. See integrations/README.md.

## 2026-12-16 rounded chart axis
Baseline and rollback ded1e3cbce5e65a001e86e49edf6e93f9a3f2a6b. Weekly release backend verification was supplied by owner: dpCapitalV1Api revision dpcapitalv1api-00027-zuk and dpCapitalVaultPilot revision dpcapitalvaultpilot-00003-nog. Pages served matching weekly assets. This narrow frontend change rounds grid ticks only, selecting the interval from visible plot height and span. Exact price tags, bounds and engine are preserved. Build check, 72/72 unit tests, three mocked browser suites passed, including grid text checks for eight timeframes at widths 1920 and 390. Owner explicitly approved deployment. Authenticated live check remains pending.

## 2026-12-16 rounded grid density correction
Baseline and rollback 8eb72c6031da275f998d24f024266249a997a5d5. Production screenshot showed only $120 and $140 on 1M because the coarse step yielded fewer than three in-range ticks. Choose a finer natural step when it supplies at least three labels with sufficient vertical separation. No axis bounds, data, calculation or backend changes. 73 unit tests, build check and all three mock browser suites passed, including reproduced monthly range on desktop and mobile. Correction to approved price-axis release.

## 2026-12-16 consistent grid density and cursor position
Baseline and rollback bfa885519651c5c9aebeda66d1ebc00015598e5f. Owner requested consistent label density across periods and the crosshair price between the structural captions and static scale. Use an adaptive target of five labels with 18 CSS-pixel minimum spacing; exact tick count varies with rounded intervals and available height. Reserve a fixed extra 72-pixel tag lane on charts at least 500 pixels wide; narrower charts overlay within the plot. Static labels remain visible during hover and live-price updates. No data or engine changes. Build check, 75 unit tests and all three mock browser tests passed. Verified rendered tick density on broad historical ranges and hover without hiding grid text on desktop and mobile. Current price-axis release correction; no cloud changes.

## 2026-12-16 compact chart price columns
Baseline and rollback cdf65f48a48fa0866d0d1e6880da5feaf630c7e6. Owner requested more horizontal chart area while retaining separate crosshair price. Measure visible static tick labels, precise marker bounds and drawn structural captions to size the columns. Compact structural IDs keep major and recovery suffixes. No hover-driven layout change. Narrow layout still overlays the tag inside the plot. Engine build and 76 unit tests passed; all three mock browser suites passed and desktop screenshot checked. Frontend-only correction to approved chart release.

## 2026-12-16 chart candle readout placement
Baseline and rollback 1a0ba89d139bc70bf3615b20a9c41570f61ab661. Moved hover candle date/OHLC/volume readout from plotting area to chart header, with a reserved wrapping row at narrow widths. Canvas stays fixed when hovering; existing chart controls and marker behavior preserved. CSS cache version bumped. Engine build check, 76 unit tests and three mock browser suites passed, including desktop/mobile placement, fit and no layout shift. Frontend-only correction in approved chart update scope.

## 2026-12-16 opening chart
Baseline and rollback efcc1cc993b723a97d7c1de825f217bbbc99c0d6. Branch only. Show fresh quote-only preview, expire stale quotes, retry after the first five-minute close, and draw a single point in line mode. Node opening-chart.test.js passed with simulated clock and canvas. Local Chromium executable missing. Run full regression, browser and live checks before release with owner approval.

## 2026-12-16 intraday spacing
Baseline and rollback 4b4ba915d603dfa65182a8ca57b38c3ae55f649a. On fix/intraday-spacing, reduced early-session spacing in both 1D modes, anchored time labels to data, marked the line endpoint and preserved gaps. Chart cache v20. Four targeted Node tests passed, including simulated 09:47 ET, missing bars and 1–78 slots across four widths. Browser unavailable locally. Pending owner release and live checks.

## 2026-12-16 left-aligned intraday chart
Baseline and rollback 1e189f3abf525a87769821396a41d9ad87fbb5bd. Start 1D slots at the left edge in both views. Preserve spacing, weekly layout and data. Cache v21. Adjusted the browser hover test to target the second slot. Four focused Node tests passed. Local Chromium binary missing. Pending release approval.

## 2026-12-16 watchlist live freshness
- Branch fix/watchlist-live-freshness. Main baseline and rollback `3d676071f84d6287463e04f3f5b5287d428f6a7b`. Current Git ref verified; no live deployment or backend change.
- Reviewed startup verification/relay handshake, quote cache, polling and rendering. Saved relay source from earlier staging archive forwards trade messages without an intentional batch wait; actual running relay/provider entitlement and latency remain unverified. The frontend previously had an 80 ms trade batch and considered fresh REST prices like fresh streams for fallback scheduling. Alpaca /quotes is implemented in prior backend archive but is not used by active watchlist; no cross-feed fallback added.
- Changed browser-only stock batch to 16 ms, preserve 80 ms market dispatch/crypto cadence, reject out-of-order trades and equal-time REST price rollback, clear disconnected socket batches, repair stale subscriptions with recent REST evidence and distinguish streamed freshness in the badge. REST fallback pacing stays within rolling 42 symbol requests/minute and existing forced/initial caps, with overdue catch-up; more requests when stream is absent, no new endpoint/provider. Matching asset cache versions bumped. Engine, worker, chart and market-intelligence files unchanged.
- Synthetic actual-handler scheduling 80 -> 16 ms to watchlist render request, market event 80 -> 80 ms (does not include actual DOM or provider latency). Five-minute REST-only replay with startup budget charged: 5 stocks median 60 -> 15 s, worst gap 60 -> 21 s, requests 25 -> 97; 25 stocks median 60 -> 39 s, worst gap 66 -> 60 s, requests 112 -> 180; rolling cap held. All 87 unit tests passed, baseline 80 passed; engine build check passed. Same source verification and startup harness tests passed.
- All three mocked browser suites and startup benchmark attempted but Chromium wrapper exits 127 (missing /usr/lib/chromium/chromium). Actual browser rendering, startup timing, high-rate chart CPU and authenticated provider tests remain release gates. Do not claim verified production/live speed. No deployment without explicit owner approval.

## 2026-12-16 — Faster watchlist recovery
Baseline and rollback 1376207291b07e4dd7c96a6f81793ba008553755. Shortened stock batching and adaptive fallback waits for all symbols, isolated subscription repairs with cooldown and updated asset URLs. No provider or engine changes. Engine build check, 89 Node tests and mock dashboard and vault browser suites passed. Simulated socket dispatch scheduled watchlist rendering at 4 ms vs 16 ms and market event at 80 ms in both. A lone silent SPY, QQQ or NVDA qualified at 6 seconds with budget available. More REST usage possible within existing 42/min planner limit. No authenticated feed measurement. Pending owner approval and live session verification.

## 2026-12-16 — Silent ticker fallback
Branch fix/silent-ticker-checks. Baseline and rollback a3ceb25e3268d0d1ca872fca3ea4b7eea314e8c0. Owner reported SPY updating late. Owner-run 30 s console checks during regular hours saw no SPY trades through the relay or on a direct Finnhub socket, while QQQ traded on both; cause on the provider side unknown. While the stream is up, a ticker with no streamed trade for 30 s now gets the first REST slot about every 6 s (longer when several are silent), and its peers are paced at one per tick. Trade-off: quiet peers can wait longer. Synthetic 10-minute replay, worst gap before -> after: one silent among 20 quiet 42 -> 6 s (peers 42 -> 57 s); 25 tickers 45 -> 6 s (peers 57 -> 72 s); mixed 19 tickers 39 -> 6 s (peers 39 -> 54 s). Rolling 42/min cap unchanged. Cache version of client-services.js bumped. No engine, backend or provider changes. 90 unit tests, build check and three mock browser suites passed. Not measured live. Not released; owner approval required.

## 2026-12-16 — Silent ticker fallback release
Owner approved release ("release it"). fix/silent-ticker-checks merged to main by fast-forward; rollback a3ceb25e3268d0d1ca872fca3ea4b7eea314e8c0. Frontend only. Live behavior not yet verified.

## 2026-12-16 — Silent ticker fallback rolled back
Owner requested rollback. client-services.js, index.html, the watchlist test and project context restored to a3ceb25e3268d0d1ca872fca3ea4b7eea314e8c0. Live owner measurement showed SPY receiving a trade only every 20-30 s, so it often did not qualify as silent; SPY went over 90 s without a REST check. Likely cause: peers were paced at one per tick whenever any ticker was silent. Synthetic replays did not cover this pattern. REST SPY quotes were also observed about 20 s old on arrival. Next: consider a separately approved, labeled alternative SPY source.

## 2026-12-16 — SIP watchlist
Owner authorized implementation and release. Rollback ce71ec7f0e883ddd27352dab15bdfeec72c67c90. Display-only SIP rows, device stream and Account Vault snapshots, with newer Finnhub fallback. Budget impact up to one extra batch per 3 s during regular hours per visible tab. No engine, backend, history, crypto or account setting changes. Engine build check, 93 unit tests and mocked Chromium dashboard, vault (including both SIP paths) and observation panel passed. Live release and authenticated SPY cadence unverified at preparation. Verify SIP entitlement, row source and observed trade timestamps during a live session.

## 2026-12-16 — Snapshot timing investigation
Baseline and rollback ff53a6bcf3cada29a9e146ec8931483414200ddd verified on Pages. SPY and SPCX reportedly showed Finnhub. This does not establish SIP activation or a cause for SPCX delay. Candidate fix/quiet-sip-watchlist skips healthy Finnhub rows, moves repeats past the snapshot cache and adds status to the Alpaca panel and badge tooltip. Five-minute synthetic replay of one quiet stock among 24 active peers, 150 ms to cache, 180 ms to response, alternating 3001/2999 ms timer intervals. Worst synthetic gap 9001 to 3280 ms, 50 to 92 distinct snapshots. Batch calls 51 to 92, ticker requests 1275 to 92. Actual provider latency remains unmeasured. Engine build, 94 unit tests and three mock Chromium suites passed. Pending live account diagnosis and release approval.

## 2026-12-16 — Approved SIP diagnostics release
Owner confirmed saved SIP selection, no perceived improvement, and approved release after tests. Candidate includes timing change and per-row snapshot outcomes, recognizes wrapped provider HTTP errors without showing raw messages. Rollback ff53a6bcf3cada29a9e146ec8931483414200ddd. Build check, 96 unit tests and three Chromium mock suites passed, including actual row hover text. No authenticated live performance claim. Confirm deployed bytes and inspect row status on the affected account.

## 2026-12-16 — IEX backup release
Owner authorized push after SIP access denial. Baseline and rollback 4a0d3e994fd56369b4a964002e5de5075399f0df. Reuse the existing batched snapshot route and timing for verified IEX, with no second socket. Engine build check, 99 unit tests, mocked dashboard, vault and observation panel Chromium suites passed. Vault test covers SPY and SPCX receiving IEX while QQQ stays on Finnhub. In a five-minute synthetic replay with 24 continuously fresh peers and a quiet SPY, 92 batches requested only SPY. No authenticated IEX timing measurement. Verify Pages assets after promotion and check real account row sources during regular hours.

## 2026-12-16 — Watchlist previous close
Owner approved release after tests. Baseline and rollback b21d736ba19780b12a4b6b50bca4bbf23f465b62. Fixes missing CHG and CHG% on fresh baseline-less trades and source switches using the existing snapshot batch. No engine, chart, credential or provider changes. Engine build check, 102 unit tests, mocked Chromium dashboard, vault and observation panel passed. AMZN/META positive and negative changes rendered without replacing newer trades. Same synthetic 25-symbol replay with healthy baselines retained 92 requests for the quiet symbol in five minutes. Verify Pages and actual provider coverage after promotion.

## 2026-12-16 — Overview price parity
Previous close release verified on Pages. Owner approved publishing the header follow-up after testing. Baseline and rollback 330b33a8eb5dcf5c75b3677164637d9e77ef0937. Verified matching SPY/QQQ overview and watch rows in mock Chromium including IEX takeover, older Finnhub quote, newer Finnhub recovery and SIP. All 102 unit tests, engine build check and dashboard, vault and observation mock suites passed. No additional network requests. Check Pages HTML and both changed scripts after promotion. Live provider data unmeasured.

## 2026-12-16 — Dashboard startup and ticker interaction optimization
Owner authorized publication conditional on benchmarks and watchlist checks. Verified baseline Pages assets against 802ea1c599d01baf768eb37c1a0c8882ec75d157. Branch perf/startup-interactions. Restore the baseline revision if an approved rollback is needed. No backend, engine, chart, quote provider, key, entitlement or polling changes. A delayed-label smoke test identified an extra autocomplete request after submitting a ticker. Closing suggestions on submit fixed it. Engine build check, 105 Node tests, mocked Chromium dashboard, managed vault and observation suites passed.

Final synthetic Chromium medians, seven alternating pairs against the saved baseline. Run tests/benchmark_startup.py BASELINE --runs 7 and tests/benchmark_selection.py BASELINE 7 --traffic using the same CHROMIUM binary. Startup with 2,000 records 187.4 to 165.6 ms, journal render 1.9 to 2.0 ms. With 25 symbols, 80 batches at 32 ms intervals and mock 120 ms search latency, first selection 357.5 to 238.3 ms, quick switch 402.8 to 211.7 ms. Quote injection to watchlist DOM completion median 18.0 to 13.9 ms, p95 27.2 to 24.1 ms, row JS work 4.5 to 0.6 ms. Median distinct SPY updates 79 to 80, every row ended on the latest trade. The initial animation batching candidate had mixed p95 results and was replaced by alternating equivalent CSS keyframes. Rapid interrupted selection can start quote/history calls sooner (six vs four initiated in this replay, two canceled). No authenticated timing or GPU presentation claim. Verify both JS and CSS URLs plus HTML after promotion.

## 2026-12-16 — Journal Notes candidate
- Baseline: `2a59285f7c70b95f234d00414bd70b3e1d0d78c9` (main as fetched through GitHub). Scope: owner-approved Journal tab order and compact Notes feature only; no additional brainstorming features.
- Notes: account-scoped CRUD, debounced autosave, revision checks, server timestamps, category and ticker tags, pinning, month/year filters, compact timestamp, scrollable progressive rendering, and no search/count/Continue controls. Account rename/delete naturally includes notes via existing nested storage. Existing Firebase authorization is not independently verified for new note writes.
- Validation: engine bundle check and all 105 existing unit tests passed. JS syntax and diff whitespace checks passed. Browser smoke attempted but Chromium executable is missing; a dedicated mocked Firebase Notes smoke is provided, not yet executed. Production auth/permission, responsive UI and cross-device checks pending.
- Limitation: notes data still arrives in the existing whole-journal snapshot; only rendering is lazy and batched. No new startup requests or market API calls, but large notebooks can increase snapshot size. Do not claim server-side pagination or measured startup parity.
- Release: candidate branch only; do not merge until browser checks and authenticated rules/isolation are verified. Rollback is the unchanged main baseline.

## 2026-12-16 — Notes year selector candidate
- Baseline: deployed `4b3d8d43f7412842b4cc15462669762621e86ef7`.
- Add “Add year…” to the Notes year filter. Strict 2000–2100 validation; reuse the existing synced manualYears registry but keep the Notes selection independent of the selected P&L year. Existing years containing notes remain discoverable. Notes still filter by last edited timestamp; this does not backdate or future-date notes.
- 105 existing unit tests and 2 focused VM year-selector tests passed; engine bundle and syntax checks passed. Browser smoke updated; Chromium unavailable, so browser/Firebase live checks remain pending. No engine, watchlist, chart or provider changes. Candidate only: await owner release approval.

## 2026-12-16 — Persist price chart type
- Extend pending Notes year selector candidate: save the last Line/Candles choice in existing per-user preferences, restore during the existing authenticated snapshot, default to Candles for missing or invalid values, reset UI on sign-out without writing. Only a changed user selection writes; applying a snapshot does not write or repaint an unchanged/hidden chart. No price requests, chart calculations, engine or watchlist changes.
- Full 109 unit tests passed (105 existing, two Notes year and two chart preference tests). Engine bundle and syntax checks passed. Browser and actual account-sync verification still pending (Chromium unavailable). Candidate awaiting owner release approval.

## 2026-12-16 — Compact Notes year selector and removal
- Baseline deployed `8b1dacd8fdf206ce942979c2f882d3c9f9814c2e`.
- Compact year select to 76 CSS px, month select to 116 px, and align toolbar controls at 36 px height. Preserve native select, existing theming and keyboard behavior.
- Add Remove year… command, confirmation, and synchronized removal from existing manualYears registry only. Protect current year, nonmanual years, and years with notes, trades, expenses or open-position records across journal accounts. No record deletion or new permissions. On removal (including remote removal) Notes falls back to current year. P&L year selection remains independent.
- 112 unit tests passed including three additional removal/remote-sync cases; engine bundle and JS syntax checks passed. Browser smoke updated (not executed, Chromium missing). Await explicit release approval.

## 2026-12-17 cold-start provider candidate — local, not published
- Baseline: `35b4db1793ba153cd2332894c81377a84ad227a2`; Pages run 49938735328 completed successfully. No remote write or cloud change.
- Existing early vault probe, Firebase in-flight token coalescing, saved relay prewarming, independent Alpaca/Claude checks and polling backoffs retained. Saved Finnhub splits SPY verification from sibling requests; 18 symbols remain 18, REST batches 2 -> 3; 30 remains 30, 3 -> 4. Direct/device batches unchanged. Alpaca triggers its existing gated tick following successful history verification; existing snapshot in-flight/cache/freshness guards remain.
- Deterministic slow-sibling replay: 1800 -> 800 ms; equal-delay replay: 800 -> 800 ms. Not live timings. Alpaca removes up to 3000 ms of scheduler wait; does not reduce actual snapshot request duration.
- Browser benchmark harness added, but Chromium executable unavailable and browser download returned HTTP 403; WebKit/Firefox not installed. Real Edge/Safari/iPhone checks and authenticated provider timing, throughput and concurrency remain release blockers. No release authorization requested.
- Final validation: 115/115 Node unit tests passed including the 8 provider startup cases; engine bundle check passed. V5.1 source/bundle, analysis worker, chart renderer and client services unchanged byte-for-byte. Browser smoke commands failed before page execution because the configured executable is missing. Browser benchmark script syntax compiled, but its runtime assertions remain unverified.
- Owner subsequently requested "push update" after the incomplete browser/authenticated checks and extra-batch risk were disclosed. Re-fetched main at the same baseline and repeated all 115 unit tests and engine bundle check successfully. Owner-directed publication does not establish live-provider speed or browser compatibility; follow up with authenticated validation and retain baseline as rollback.

## 2026-12-19 retire prospective validation research
- Owner explicitly approved stopping prospective validation research, publishing the tested removal of the owner-only Engine Validation UI, and pausing its dedicated scheduler. Baseline and rollback reference: `e049026ea6370da9bb030145366d7f5e379d6d50`.
- Removed only the owner profile panel assets/preloads and its unused company-name display hook. Kept Technical Indicators historical diagnostics, V5.1 source and generated bundle, provider, watchlist, chart, Advanced Research and journal behavior. No scoring activation, no Massive integration, no research branch or archive deletions. The existing status service code is retained for rollback/history.
- 117/117 Node regressions passed, including two retirement tests; source/bundle check passed. Browser smoke updated and Python syntax verified, but Playwright Chromium executable is unavailable; authenticated live browser verification remains outstanding. Cloud scheduler pause must be independently confirmed in Cloud Shell; do not claim it has already occurred. Owner approval is recorded; actual Pages publication must still be verified.

## 2026-12-20 — Decision Intelligence tab release candidate
- Baseline main: `ef88586b7bc8689f46bdd9f9b69ae4ed32d56a82`. Rollback: retain this exact ref. Owner explicitly approved normal production release and ongoing live-date adapter; no staging workflow or new research cycle.
- Added separate lazy worker + panel, shared-calendar live-date admission, existing data and snapshot read-only bridge, requests terminated on tab/identity/selection changes, no extra provider traffic or persisted data. All analytical equations retained; original research artifact and 2027 holdout untouched. Only the production date guards and browser host I/O are adapted; SIP history remains mandatory.
- Verified RC package hashes, engine bundle consistency, three exact frozen DI output comparisons, generated synthetic 2027/2028 session acceptance and stale/missing history rejection, dedicated tab ordering and lazy loading. 114/120 unit tests passed; six existing historical Git comparisons could not run without full Git checkout, identical unavailable historical-ref failures on baseline. Local Chromium launch failed (browser executable missing); authenticated browser provider, actual served revision, and real Edge/Safari acceptance not yet verified. No claim of predictive validation. No cloud changes.

### 2026-12-20 live release and IEX compatibility
- PR #41 merged to `ddb107897560ea80cd8180b80e30146014b6c78e`; Pages run 50631637885 succeeded. Authenticated live browser verified SPY and SPCX technical context, safe ticker switching, native strike parity and Jan 2027 expiration; market closed. NVDA's IEX history was withheld by the original SIP restriction.
- Owner authorized compatible verified IEX input, not new research. Production wrapper admits SIP or IEX independently, retains source identity and strict history gates, clearly labels limitations on IEX volume/participation/AVWAP, and does not route data back to Shelf Lean. Five dedicated tests passed, including exact SIP fingerprints, synthetic future date support, IEX-native strike parity and mixed-feed rejection. Historical Git-dependent tests remain unavailable in connector-only workspace. Staging cleanup still needs independently verified production and cloud access.

### 2026-12-20 — Decision Intelligence price presentation
- Baseline and rollback: `24047dc545149e8e900f7b7b4512a7495b3263ae` (IEX Pages run 50632610370 succeeded). Owner requested native Market Intelligence-style price formatting during the approved live release.
- Presentation-only: aligned Conservative/Balanced/Aggressive strike columns, separate red put/support and green call/resistance styling, signed distances calculated from each card's stated basis, prominent structural range rows with expandable evidence. Preserve unavailable slots and all actual references; distinguish dashboard-native from completed-close analysis. No worker, engine, provider, authentication, vault, chart or watchlist logic changes; cache keys bumped.
- Six dedicated DI tests passed, including frozen-output parity and missing-slot rendering; engine bundle and JS syntax checks passed. Browser verification and normal Pages publication to follow. Staging resources remain untouched pending verified production and cloud access.

## 2026-12-20 — TAI and Decision Intelligence retirement candidate
Production rollback baseline: `f38e8a6dcbfd00eddf459489c1616a1699647938`. Removed the dedicated tab and its isolated browser assets/hooks, worker builder and obsolete feature test. Kept existing Market Intelligence and Advanced Research navigation, engine and worker, chart, Journal, watchlist, provider routing and Account Vault. Added a regression test that rejects a remaining Decision Intelligence runtime reference. Shelf Lean remains sole quantitative engine. Node engine consistency and retained regression suite form the offline gate, not live approval. Do not deploy until real Windows Edge and macOS Safari/authenticated provider checks pass. Existing staging resources and shared infrastructure are not modified by this patch.


## 2026-12-20 — Grok report delivery hotfix
- Baseline: `c839deb515fa61a4ab34a0cf09b8beced28b94aa`; current owner-reported Cloud revision `dpcapitalvaultpilot-00006-kib`.
- Owner observed successful HTTP 200 research responses around 138–140 seconds and two HTTP 504 responses around 150 seconds (before the latest endpoint deployment). This frontend change does not accelerate upstream inference.
- Render the returned report before waiting for Firebase history, bound the history wait to eight seconds, preserve the existing asynchronous transaction and partial-report messaging, and invalidate the changed script cache. No prompt, engine, provider routing, credentials or history schema changes.
- Verification: JavaScript syntax check and focused mocked delayed-history regression passed locally. Authenticated research and Pages delivery remain to be verified; rollback by reverting this frontend commit. No cloud configuration changed by this frontend patch.


## 2026-12-20 — Owner-directed Claude rollback
- Owner canceled Grok integration and requested the previous Claude release. Restore exact frontend and test blobs from pre-Grok main `e1c8026a11f66da2026cfc6310f6db281da3f787` onto current main without rewriting Git history or changing engine files.
- Preserve existing report history and server credential slots. Cloud rollback requires owner Cloud Shell: Vault `dpcapitalvaultpilot-00003-nog` and API `dpcapitalv1api-00027-zuk`; traffic restoration not yet independently verified. Do not deploy the abandoned Grok auto-reconnect branch.

## 2026-12-20 — Claude Advanced Research strike estimates candidate
- Baseline and frontend rollback: `13bca3f6cf262cfa8ee7f7aa439d8245a868c6e0`. The owner explicitly approved the six Claude estimates in the existing research report and asked not to access the dashboard or private account data.
- Optional put/call conservative, balanced and aggressive prices, original saved expiration/DTE and independent quote basis. Same research request, no local engine inputs, unchanged existing search/token caps. Prices are estimates, not verified listed contracts or probabilities. Invalid and missing slots stay unavailable. Existing saved reports remain compatible.
- Frontend card styling shares existing selectors; matching asset preload/version references updated. No changes to Shelf Lean, provider/auth, storage, chart or watchlist code. Backend patch targets only the reviewed Claude research.py archived for both intended pre-Grok rollback revisions (`dpcapitalv1api-00027-zuk`, `dpcapitalvaultpilot-00003-nog`); verifies exact input hash and refuses unknown source. Live cloud state was not verified, and no cloud or paid provider request was made.
- Offline validation: engine build check, JS syntax, 126/126 Node tests, 4/4 Python contract tests on each archived service (including legacy report parity and one mocked provider request). Chromium smoke attempted but underlying browser executable absent; real responsive rendering and authenticated provider behavior not verified. A historical test assertion accidentally matched an existing word in the system prompt, corrected to inspect only the actual transmitted user context and reran successfully.
- Not released: confirm actual serving backend source/config, apply the reviewed patch to each verified serving source and use normal approved cloud release process. Confirm coordinated revision, mocked browser gate, then publish Pages. No dashboard login or private account data access. Do not merge the candidate as a complete verified release while backend deployment is missing.

### Backend release confirmed from owner Cloud Shell output
- Both actual serving source archives matched the reviewed Claude research.py hash. Four contract tests passed per service before patching, then both builds/deployments completed. Owner-supplied Cloud Shell traffic checks report 100% on `dpcapitalv1api-00030-wir` and `dpcapitalvaultpilot-00011-koh`; prior traffic revisions `dpcapitalv1api-00029-tep` and `dpcapitalvaultpilot-00010-pop` are rollback references. No new research request was sent. This is deployment evidence, not authenticated functionality verification.
- Owner requested coordinated production publication; promote the tested frontend candidate after confirming main is unchanged. Browser smoke remains blocked by the absent Chromium executable. No dashboard sign-in or private account data access authorized. Verify Pages build and served asset versions separately.

## 2026-12-20 — Claude strike response and price-card follow-up
- Baseline: `95d1f728d8ee2e8cc914b929a5748c4242c04396`, Pages build 50672429787 succeeded. Owner reported a newly generated report whose summary referred to strikes but the cards were absent even on hard refresh. Exact upstream response is not available; do not claim a confirmed cause. V1 required identical echoed DTE, date and sourced quote, any of which could suppress the field.
- Owner requested all four research levels shown directly within the Support and Resistance cards, followed by the Wheel Strategy strike card (Market Intelligence-style presentation). Preserve all model levels including multiple entries, source links and Price Evidence; independent quote distances only when available. Remove the redundant collapsed table. No chart, Shelf Lean, authentication, provider selection, or history storage changes.
- V2 required six-key strike schema precedes the lengthy level evidence. Server stamps request horizon; explicit contradictory dates still rejected. Numeric price variants normalized safely, independent model estimates retained with separately labeled reference when different, or no derived percentage when no reference. Missing and partial outputs explicitly visible; no fabricated substitutes, extra requests, retries, or search-cap changes. Older saved reports with no retained prices display unavailable without rerunning research.
- Offline checks: 128 Node unit regressions and 6 focused Python tests against each reconstructed, exact V1 serving research.py hash. Original V1 script retained as rollback provenance. Patch refuses other source hashes. Browser executable remains unavailable; authenticated response is not tested. Coordinated backend redeploy by owner pending, then approved frontend publication. Do not access dashboard account or private data.

- Owner Cloud Shell output confirmed both V2 patch/test file checksums and 6/6 contract tests per exact V1 source. Both Gen2 deployments completed, reporting new revisions `dpcapitalv1api-00031-wiz` and `dpcapitalvaultpilot-00012-geh` serving 100% traffic. Previous revisions `dpcapitalv1api-00030-wir` and `dpcapitalvaultpilot-00011-koh` are backend rollback references. Owner explicitly ran the coordinated release command and supplied its successful output; frontend publication follows. This does not establish that a new paid live research request will return every price.

## 2026-12-20 — Compact Advanced Research level display
- Baseline: `f7c9845a7e891354f3350da93aff0865570e722f`, verified Pages release. Owner requested matching Market Intelligence tier density and eliminating excessive space.
- Presentation-only: use native tier padding, gaps, title/price/distance typography, aligned equal tier rows, and remove repeated source dates/links/status lines from the overview. Detailed Price Evidence remains intact, including dates, source links and unverified status. Unverified individual levels retain a compact label; absent reference remains visible without deriving a percentage from dashboard data. All reported levels, saved reports and strikes remain unmodified. No cloud, provider, auth, engine, or other UI changes.
- 129/129 Node unit tests passed, engine bundle and JS syntax checks passed; mocked Chromium unavailable as previously documented. No dashboard sign-in, authenticated research, or paid request. Publication requires owner approval; verify Pages serving changed asset versions after merge.

## 2026-12-20 — Event-aware Claude strikes and compact research metadata
- Baseline: `63ad62b05030814acecbba2d23f50ec3e68320f4` (Pages release verified). Owner explicitly approved the coordinated update, including an event-aware Claude strike prompt and compact Advanced Research metadata header. No dashboard login or private-account access.
- The prompt now explicitly requires both put and call estimates to consider recent material news, dated earnings/company catalysts, macro events, historical volatility and overnight/weekend/holiday gap risk through expiration. Distinguish confirmed from tentative events, account for directional/two-sided uncertainty when supported, and summarize its influence in existing expiration commentary. Same six-key response schema, parser, search target/cap, token cap, explicit single-request and privacy contracts; no extra request/search budget. Hash-gated patch applies only to the reviewed V2 source, reconstructed from the two approved archived backend sources.
- Frontend consolidates report identity/DTE, timestamp/model, duration/cost, freshness/manual refresh, reference and sentiment/risk into a theme-aware compact group. Clear/reselect report paths hide stale metadata; action button, history, report storage, detailed evidence, strike and structural calculation unchanged. No Shelf Lean modifications.
- 132/132 Node tests, engine bundle and JS syntax checks passed; 4/4 Python tests passed against each reconstructed exact V2 source, including prompt-only byte parity, parsed result equivalence and one mocked request. Actual live provider behavior and visual browser smoke remain untested (Chromium executable absent). Owner Cloud Shell deployment is required for both independently hosted functions; verify successful output before final frontend publication. No paid research invoked.

- Owner Cloud Shell deployment confirmation (2026-12-20): pinned event-aware Claude patch and test SHA-256 checks passed, four tests passed against each serving function source, and both functions deployed successfully with 100% latest-revision traffic reported: `dpcapitalv1api-00032-xeh`, `dpcapitalvaultpilot-00013-fab`. Previous revisions: `dpcapitalv1api-00031-wiz`, `dpcapitalvaultpilot-00012-geh`. No paid live research request or private dashboard access was performed.

## 2026-12-20 — valuation metrics candidate (not deployed)
- Baseline: main de90708ea8cf42bae0681d042d29b9a1cb41a69e; isolated review/valuation-metrics branch.
- Added compact valuation strip and selection-scoped display-only Finnhub adapter; no engine/worker/chart logic or existing credential/provider paths changed. New route must be installed in both session and Vault services. Tested installer against available prior source snapshots (not confirmed currently serving).
- Validation: engine bundle --check passed; all 136 JS unit tests passed (including 4 valuation tests); four Python adapter tests passed; installer syntax checks on both source layouts passed. Browser smoke extended but could not execute (Chromium wrapper points to missing executable); authenticated live checks and field/entitlement verification pending. No cloud or GitHub writes; no deployment.
- Next: owner review, then obtain current backend sources and verify deployment/rollback identities, run browser and authenticated release gates before explicit production release. No purchases or secret exposure.

## 2026-12-21 — Google sign-in restoration (review only)
- Baseline / rollback: production main 06d5a6d1d778fb6e3899e506920e6b4cebccd3e3. Owner approved restoring the previously retired login method, not deploying yet.
- Correct initial visibility and disable until Firebase auth state is resolved, hide in register/reset, restore functional popup via existing SDK, account chooser and Remember Me, cancellation/conflict/configuration messages, no credential linking or custom identity/session storage. Bump changed script cache versions.
- Engine bundle check and all 143 Node tests (including 7 new Google auth tests) passed. Playwright mock smoke written and syntax-checked; attempts to launch Chromium and WebKit blocked by missing browser executables. Actual OAuth provider enabled state, authorized domain, and native Edge/Safari verification remain pending. No live account accessed. No production/cloud change.

## 2026-12-21 — Compact selected-stock header (review only)
- Baseline and rollback: `986e05df1e464fc802e225795923cccc5cb1f0cb`. Frontend-only candidate on review/compact-valuation-header. No deployment or Cloud Shell.
- Reuse existing four reference cells: stacked Market Cap and P/E (TTM), Day Range, 52-week Range, two side-by-side stacked price and volume pairs. Remove standalone valuation strip and forward P/E quote calculation/display. Preserve all remaining value IDs, data semantics, per-user cache and request scheduling, and bust only changed asset versions.
- Engine bundle check passed; 143/143 Node tests passed, including new header order and existing valuation, auth and caching regressions. JS and Python syntax checks passed. Mock browser smoke expanded to check desktop ordering, mobile overflow and one valuation request; Chromium launch blocked by missing Playwright executable. Native Edge/Safari rendering, actual rendered height and theme review pending. No authenticated account or paid provider requests. No backend, engine or credential changes. Await owner review and explicit release approval.

## 2026-12-21 — Claude Sonnet/Opus 5.6 model upgrade (review only)

- Baseline/rollback frontend: `d31da787104a1f8ff1216a91c3cfa8a68738298b`. Owner requested 5.6 models. Added both 5.6 choices and unchanged published token rates; kept Haiku 5.5, old 5.5 options (legacy), saved selection and report cost attribution intact. Picker discloses Opus 5.6 retention requirement; no automatic switching.
- The backend patch adds only the two IDs to the existing model allowlist. Reconstructed both archived Claude source copies by applying the three successive reviewed strike patches; byte-identical SHA-256 `2924266ba9c54126eb75627598d1eab5cdbbf728503fd52b9ecff398efa7910e`. The installer refuses an unreviewed serving hash. Actual reconstructed limits are 8 target / 15 maximum searches and 32,000 output tokens, contrary to earlier 3/5/16k notes; no limits changed. No private data, credentials, prompts or source archive committed.
- 146/146 Node regressions, engine bundle consistency and JS syntax passed. Backend model patch tests 3/3 per reconstructed service, including mocked model metadata access and one research request, unchanged request settings and rejection of unknown source. Browser smoke attempted but Chromium executable missing. No live cloud or paid Anthropic call performed.
- Release pending: owner must export and verify actual serving revisions/sources for both APIs, apply hash-gated patch, check actual API access and authorized paid end-to-end compatibility in staging, then approve coordinated release. Do not publish frontend first. Capture fresh rollback revisions. Engine assets, accounts, chart, journal and providers unchanged.

- Owner-provided Cloud Shell deployment transcript: both source validations passed, 5.6 allowlist applied, both Gen2 functions reported ACTIVE and 100% traffic to `dpcapitalv1api-00034-vuz` and `dpcapitalvaultpilot-00015-zob`. Vault rollback revision reported as `dpcapitalvaultpilot-00014-liy`; the session API rollback revision was outside the pasted excerpt. No paid Claude research or authenticated end-to-end tests performed. Frontend publication still pending explicit owner approval; main remained at the rollback baseline when checked.

## 2026-12-21 — Market Calendar (review only)
- Baseline / rollback: `19f64b05040bd09f59d5c39c28bfdeb3462255c0`. Added a lazy monthly calendar and adjacent agenda with category and day filters, ET, source/freshness labels, and past/future coverage warnings. Reuses existing exchange calendar and Finnhub upcoming-earnings route/cache; public official macro dates are explicit, not projected. No new API provider, credential storage, paid AI, backend or engine changes. No production deployment.
- Sources reviewed 2026-12-21: [NYSE](https://www.nyse.com/trade/hours-calendars), [OIC](https://www.optionseducation.org/optionsoverview/options-basics), [BLS December 2026](https://www.bls.gov/schedule/2026/12_sched_list.htm), [BLS 2027](https://www.bls.gov/schedule/2027/), [BEA](https://www.bea.gov/news/schedule), [BEA 2027](https://www.bea.gov/news/schedule/next-year), [Fed revised 2027 schedule](https://www.federalreserve.gov/newsevents/pressreleases/monetary20261112a.htm), [Fed December 2026 statement](https://www.federalreserve.gov/newsevents/pressreleases/monetary20261209a.htm). BEA next-year link is relative; at year turnover use the corresponding current-year/archived official schedule. FOMC tentative dates do not assume a release time; no scheduled event dates invented. Refresh static dates when official schedules change and review at least every 45 days.
- Tests: engine deterministic bundle check, syntax checks and full-history Node regression suite 150/150 (including four calendar groups). Existing mock browser smoke attempted; local Chromium wrapper reports missing executable. New calendar mock smoke authored but browser execution, native Edge/Safari, authenticated Finnhub entitlement and live layout verification remain pending; no live dashboard login or provider call. Review before publication; do not merge until owner approves.

## 2026-12-23 — Claude legacy selector cleanup (review only)
- Baseline / rollback: `6b4936afe037306a63749a8d41d6a7283abc9e4b`. Branch `review/claude-legacy-selector-cleanup`; no merge or deployment.
- Remove Sonnet/Opus 5.5 only from new model selections, retain Haiku default, migrate scoped local preferences to matching 5.6 IDs with safe unavailable-storage fallback. Preserve historical labels/rates and old backend model IDs for compatibility. Same published standard prices for each successor; official Anthropic model overview confirms both active. Opus retention disclosure and first-use explicit acknowledgment are required even with existing cost-warning opt-out; no changes to provider settings; no automatic paid requests.
- Engine bundle check, JS syntax check, all 154 Node unit tests passed (7 model selector/migration/cost/acknowledgment tests). Engine source, generated bundle, worker, exchange calendar, client services and backend patch byte-identical to baseline. Browser smoke attempted but Playwright Chromium executable missing; native Edge/Safari, actual authenticated model entitlements and both serving backend revisions remain review/release gates. No live credentials, API spend, holdout access or cloud changes.
- Release only after owner approval and verification of serving backend support for 5.6 on both credential paths. Frontend rollback by reverting the approved release commit; migrated preferences select 5.6 IDs also supported by the previous picker. Historical reports remain unchanged.

## 2026-12-23 — Advanced Research reference synchronization (review only)

Baseline main 551d04598c8eda1c077b131674618aecbdd1a46c, independently matched full local tree. Separate review branch, no Fundamental Intelligence changes. Root cause: selected header Finnhub quote and independently selected Claude report/strike quote are separate; research payload omitted price/time. Candidate acquires Finnhub with shared refresh budget, falls back to selected Alpaca feed, validates price/time/session, transmits immutable reference, requires explicit server capability + matching echo, and rebases only visible percentage distances against acceptable current quote state. Shows original research price separately and warns at 1% divergence. No new AI calls, changes to research limits, engine or holdout. Backend source is not in this repo; pure Python validation/prompt/response helper and integration requirements are under integrations/. Both actual serving functions must be exported, reviewed, wired, and tested before any merge or deployment. Rollback: unchanged main and unchanged cloud revisions. No production deployment or paid calls performed.

### Follow-up: complete offline reference integration, owner approved
Reviewed archived event-aware research.py copies for both service modes; reconstructed the approved 5.6 source via existing hash-gated installer. New reference patch accepts exact reconstructed source and calendar hashes, changes synchronized requests only, preserves legacy request/response parity, validates echo and uses the provider price before normalization. Added full request/response mocks (6/6 per source), 159/159 frontend tests, 2/2 contract tests, engine bundle check passed. No holdout data accessed. Cloud Console returned HTTP 403; serving revisions and actual authenticated calls not verified. Owner authorized the production update, but do not merge frontend ahead of backend verification; existing production unchanged. Added owner-run guarded preflight/deploy procedure and rollback export path under integrations/.

## 2026-12-23 — Account Software Update
- Baseline and rollback: main `0176a61fecb5a236547db8a7af3dc10b1f71a244`; public GitHub Pages HTML matched that baseline before changes. Work limited to the account update UI, independent static release checker, metadata/tooling and removal of the two manual refresh controls. Existing automatic refresh, provider and engine artifacts untouched; no cloud, credential, or holdout access.
- Build 2026.12.23.1. Same-origin no-store checks at startup, five-minute active interval, visibility return, restored page and online recovery. Verify fresh manifest and matching HTML before an explicit cache-bypassing navigation; preserve URL query and hash. No service worker. Release notes use text nodes. A failed check does not report success or trigger automatic reload. Cache query prefixes retained with new suffixes for changed assets.
- Baseline 159/159 Node unit tests, final 163/163 (four focused software update groups), deterministic engine bundle check and release integrity passed. Existing Chromium mock smoke attempted but Playwright browser missing; download denied HTTP 403. Live cloud browser reached existing signed-out login screen; did not sign back in. Owner expressly approved publishing after automated checks with native Safari/Edge and authenticated smoke checks waived for this frontend-only release. Production public asset confirmation follows merge. No Cloud Shell required.

- Production: PR #65 merged at `a5ae091600dd9ec304b896a564d82b0d78b22700`. GitHub Pages manifest and HTML and all eight checked runtime assets matched the tested candidate byte-for-byte. Public Chrome login loaded and DOM confirmed build 2026.12.23.1, update row present/up-to-date, dot hidden, both refresh controls absent. No dashboard JavaScript errors observed. Authenticated and native installed browser checks remain waived/unverified. Rollback ref `rollback/pre-software-update-2026-12-23` retained at the baseline. No Cloud Shell needed. Release evidence also recorded on PR #65.

## 2026-12-24 — Fundamental Intelligence release preparation (local review only)

Baseline `5224eced0ff1cb3c9949ce50cc036a9a00188a5a`. Frozen Phase 20, with a narrow integration retaining the production Advanced Research reference-price synchronization and Software Update. No Phase 21, accounting changes, new providers, new credentials, or engine changes. Exact protected source and output parity required. Backend `dpCapitalV1Api` needs current serving-source verification and the authenticated SEC routes before any frontend promotion. Old archive is not a production deployment or rollback artifact. Owner accepts minor performance uncertainty only. No production deployment or login. Separate review package holds evidence and rollback procedure; deployment authorization remains outstanding.

### 2026-12-24 | Phase 19 historical request rebased on Phase 20
Local phase19-research, base 1c7163d. Scoped HOOD, COIN and MSTR financial statement recovery and review harness in research19. No release or push. Six research checks, ten Node checks and the dedicated offline HOOD browser replay passed. The existing browser smoke expects automatic opening and timed out. Review the owner's evidence and compare the actual serving backend before any release. No engine, account or holdout work.

### 2026-12-24 | SEC statement recovery release
Owner authorized live publication. Baseline and frontend rollback ref rollback/pre-fundamental-recovery-20261224 at 1c7163d. Owner Cloud Shell output confirmed Phase 20 normalization source, the single-module change and new active backend revision 00037-mim with all traffic. Previous revision 00036-cub and private source archive retained. The backend handles HOOD, COIN and MSTR. The UI adds integrity-checked SEC prospectus history for ANT and SPCX only in historical views. No new valuation input. Release 20261224.060443.823 passed 179 Node checks, six Python checks, updated synthetic mobile/desktop browser smoke and offline five-issuer rendering. Authenticated production values unverified. Verify Pages after merge. Never commit private deployment archives.

### 2026-12-24 | Company Information loading
Owner approved publication after tests. Base db1d44a, rollback/pre-fast-sec-history-20261224. Build 20261224.061313.972 removes redundant basic SEC requests while detailed mode is enabled and displays scoped, dated statement history during outages. PLTR stalled/partial, identity failure and live replacement passed in Chromium. A synthetic issuer outside the archive passed the in-session fallback and 24-hour expiry checks. Desktop/mobile smoke, 181 Node tests and release integrity passed. No backend change. Confirm live HTML, manifest, script and all pinned files after Pages publishes.

### 2026-12-24 — Saved statements
From 324035c, added 38 pinned histories including TOST and an offline builder.
Skipped incomplete CRWD, AFRM, ARM and NU. 39 targeted Node tests passed.
Chromium smoke passed for TOST, PLTR and scoped cache expiry. No deployment.
Review snapshot freshness before publishing. Live SEC failures and Alpaca intraday availability remain unresolved.
Rollback by reverting this change.
Owner authorized publication of build 20261224.074235.771. Full-history unit suite passed 181/181. Verify Pages after merge.

## 2026-12-24 — SEC bulk fallback and annual reports
Based on a70d6a7. Processed SEC bulk files and preserved existing pins.
Resumed after handling a missing CIK. 4,377 total saved histories, including
three NBIS annual periods. No inferred quarters or trading level changes.
All 182 Node unit tests and two Python foreign annual tests passed. Chromium
smoke passed for NBIS, PLTR, TOST and cache expiry. Production not changed.
Next review dated coverage and release frontend separately from live backend.
Rollback reference a70d6a7 with fresh release metadata.
Owner authorized publication of dashboard build 20261224.075442.812. Pages baseline verified at a70d6a7. Cloud API release requires separate serving access.

### 2026-12-24 Valuation recovery
Baseline and rollback 1eea251. Partial Finnhub snapshots now signal a bounded browser retry. Python valuation 5/5, Node 208/208 and mocked Chromium smoke passed. No deployment. Verify Edge on Windows and the live integration before release.
Frontend 0958dd9 verified on GitHub Pages against HTML, manifest and versioned JS. Backend deployment pending authenticated Google Cloud access.

Cloud Shell output confirms both services ACTIVE with all traffic on latest revisions 00038-yux and 00017-xek. Authenticated valuation and Windows Edge checks remain pending.

### 2026-12-24 Faster valuation header
Baseline and rollback 0958dd9. Local mock request start 759 to 152 ms. Rapid changes inside 150 ms coalesce. Slower switches may generate more requests. Passed 209 Node tests, 5 Python valuation tests and Chromium smoke. Release authorized, Pages verification pending.

### 2026-12-24 — Company panel copy
Baseline and rollback 9ac51f9. Shortened labels, grouped matching dates and collapsed chart sources and request details. Offline Chromium smoke_fundamental.py and smoke_sec_history.py passed. No production release. Next step is owner review.

### 2026-12-24 — Company panel contrast
Baseline 0dcf804. Added navy header, blue divider, stronger outline and shadow, and tinted earnings background. Updated CSS cache key. All 21 unified and fundamental refresh tests passed with full history. Offline smoke_fundamental.py passed on desktop and mobile in both modes. Owner approved release 20261224.174418.565. Verify live assets after merge. Roll back by reverting this change.

## 2026-12-24 — Dashboard accents
From d7f2b6d on ui/clock-levels. Local session badge with countdown on hover, tinted structural panels and per-card recent quote trends. Header controls unchanged. Chromium tests/smoke.py and node --check assets/js/market-intelligence.js passed. Checked mock layouts at 390, 950 and 1440 px. Owner approved release 20261224.175647.855. All 209 unit tests and release integrity passed. Verify Pages after publication.

## 2026-12-24 — Remove header charts
From c5a7d9a, restored the original quote renderer and removed sparkline styling. Release integrity, all 209 unit tests and Chromium smoke passed. Reference price now shares the chart readout slot. Mock layout and hover checks passed at 1920, 1024 and 390 px. Owner approved publication of 20261224.180535.653.

## 2026-12-24 stock header refresh
Baseline and rollback a135adf. Unified retry visibility for market cap and trailing P/E and shared upcoming earnings date across views. node --test tests/unit/*.js passed 211 tests. Local only. Verify signed-in Mac behavior before release.

## 2026-12-24 fundamentals recovery
Release ee02e4d verified on Pages. Signed-in Mac check found failed requests persisted across selections and recovered after reload. Follow-up from ee02e4d shortens first transient failure caching. 213 unit tests passed. Pending release and live recovery check.

## 2026-12-24 watchlist scheduling
Baseline and rollback 7fed46b verified live. Candidate delays cold header earnings and conserves valid cap during complementary partial retries. 215 JS tests, five valuation adapter tests, engine and release checks, mocked dashboard 20-symbol switching and fundamentals browser smoke passed. Release pending. Recheck signed-in switching after deployment.

## 2026-12-24 — Dark mode readability
Based on 8f1f9c0. Owner requested a lighter dark dashboard, superseding the OLED black preference. Distinct charcoal surfaces, brighter secondary labels and market colors. Local Playwright CSS fixture checked body, cards and strike cards in both modes at 390 and 1440 px. Faint text on cards measures 6.85 to 1. Owner approved deployment. Build 20261224.203723.226 passed 215 unit tests, release and engine checks. Pages verification pending. Revert this patch to restore the prior palette.

### 2026-12-24 — Short version label
Baseline 85cb01f. Display build date, preserve full ID comparisons. All five software-update unit tests passed. Local only, pending release approval.

## 2026-12-24 Selected stock fundamentals
Baseline f6e787e. Intermittent missing fields reproduced across symbols on the live site, followed by recovery. Provider error code unconfirmed. Added timeouts where supported, pending states and a second bounded retry. All 217 JS tests and 5 Python valuation tests passed. Mocked Chromium selection WMT → AAPL → MSFT → WMT passed. Pending release. Verify on production after approval.

## 2026-12-24 — Open Positions hover
Baseline `39f846229c4a130e82377ffef2a0ecd718be20ff`. Scoped CSS adds the existing neutral hover surface to clickable position summaries and collapsed cards, highlights the expanded border, and adds keyboard focus treatment. No Journal JavaScript, engine, provider, authentication or backend changes. Engine bundle and release fingerprint checks passed; 217/217 JS unit tests passed with full history. Offline synthetic Journal smoke passed light, dark and system appearance at 1440 and 390 px in Linux Chrome for Testing 151; row isolation, unchanged geometry, native expansion, keyboard focus and collapse verified. Native Safari/Edge and signed-in checks not run. Pending owner release approval; revert this small patch and regenerate release metadata for rollback.

### 2026-12-26 • Dashboard performance
Baseline and rollback 274b6fd. Owner approved optimization and browser testing. Overlap valuation with history, shorten cold earnings delay, reuse formatted overview timestamps and align startup connection hints. No engine or backend changes. Faster switching may start more lookups for selections held 150–300 ms.
Verified engine and release checks, 217 Node tests and Chromium smoke tests for dashboard, fundamentals, calendar, notes, hover and vault. Five alternating synthetic watchlist runs measured median time to all three header fields of 424 vs 240 ms, 80/80 updates. Mock startup unchanged at 139 ms. Production login served 20261224.212054.813 before release. Candidate 20261226.025045.446 pending at commit time. Confirm live build after Pages publishes.

### 2026-12-26 • Startup script delivery
Baseline and rollback b477ca9. Browser trace showed the last external SDK response at 325 ms vs local scripts at 171 ms. Serve those three unchanged SDK files on the site origin to reuse the connection. No auth, data, calculation or UI changes. Tradeoff is about 337 KB uncompressed on Pages instead of gstatic, with network-dependent benefit.
217 unit tests, engine/release checks and seven Chromium smoke suites passed. Against the baseline, tests/benchmark_sdk_startup.py (real SDK, 7 pairs) showed login ready 278→132 ms with 150 ms simulated extra external delay, 130→133 ms with none. tests/benchmark_provider_cold.py --engines chromium --external-sdk-ms 150 (mock data, 3 pairs/profile) showed UI 375→233 ms mixed and 374→236 ms uniform, same 18 symbols and request counts. Mock 2,000-trade startup unchanged at 135 ms. Selection replay verified all header values and 80/80 updates. Candidate 20261226.025651.788 pending separate release approval. Check all JS responses, fingerprint, sign-in and timing after Pages deployment.

## 2026-12-26 — Expand Open Positions hover and click target
Baseline `c4aef83d9ac402031b2dd55f23fd17fa986583b2`. Owner noted that the expanded position only highlighted over the narrow native summary. Extend the native summary through the existing card padding and eight pixels of the lower header gap using equal negative margins and padding, with an inset focus outline. No JavaScript, data, account or engine changes. All 227 unit tests, release fingerprint and engine bundle checks passed. Six offline Chromium Journal scenarios (light/dark/device at 1440/390 px) checked full-width header corners/lower gap, native click and keyboard toggling, unchanged card/detail geometry, independent Close/Cancel form controls and no page errors. Native Edge/Safari and authenticated checks not run. Pending explicit deployment approval; revert this narrow CSS change and regenerate release metadata if needed.

## 2026-12-26 — Full position heading target
Baseline `39e07ec0c3106488fcebf6994d4cec1ec78a073a`. Owner clarified that the entire expanded top section, including Strike and Expires and the whitespace down to the detail divider, should hover and collapse. Move the existing strike/expiry line inside the native summary (hidden when collapsed) with a flex row wrapper, preserve layout and isolate data/action controls below the divider. No changes to portfolio logic or engine. 227 unit tests and release/engine checks passed; six offline Chromium cases checked 90 distributed header hits, strike/expiry clicks, detail and Close/Cancel isolation, keyboard and the visible geometry against prior markup. No native or authenticated testing. Pending owner production approval.

## 2026-12-26 — Closed-market 1D chart
Baseline and rollback 2ab1aeb. Added a calendar-checked 30-minute fallback for missing five-minute bars outside regular hours. Ran node --test tests/unit/*chart* tests/unit/*intraday* (32 passed). Owner approved production deployment of build 20261226.174827.868. Authenticated provider verification pending.

## 2026-12-26 — Price axis v28
Baseline and rollback 195fa1e. Added rounded intervals and uniform grid precision. Updated synthetic canvas traces for the changed labels while preserving interaction assertions. All 230 unit tests, Chromium mock smoke, engine and release checks passed. Pending production approval.

## 2026-12-26 — Full-width price guide
Baseline and rollback ed5e265. Price inspection now works independently of bar selection. All 230 unit tests, engine and release checks and Chromium mock smoke passed, including Line and Candles at 75% and 99% width. Production approval pending.

## 2026-12-27 — Short histories and dashboard worker
Baseline and rollback e150d83. Owner approved merge and publication after tests. Recovered display-only levels for screened 15–59 session listings and valid 60+ session tails after older gaps. Added provisional spacing labels and coalesced repeat worker requests. Engine and release checks, 234 unit tests, mock Chromium smoke, and 390px mock ANT (28 sessions, eight displayed tiers) passed. Pages served 20261226.180351.789 before release. Candidate 20261227.181152.241 awaiting publication and live verification. No backend changes. Verify provider history in an authenticated session.

## 2026-12-27 — Simplified price warning
Baseline and rollback 805b91d. Shortened the blocked-history warning to the move date and 60 verified trading days. No calculation changes. Engine and release checks, 235 unit tests and mock Chromium smoke passed. Candidate 20261227.182213.186 pending Pages publication and asset verification.

## 2026-12-27 — Login branding
Owner approved publication. Baseline and rollback 9ccaa44. Replaced the car graphic with a navy and gold DP vector and serif wordmark. Verified desktop light and mobile dark renders, frontend benchmark, release check, 235 unit tests and Chromium mock smoke. Candidate 20261227.183129.440 pending Pages verification. Authentication unchanged.

## 2026-12-27 — Quick Notes
Baseline and rollback e6962d1. Owner approved publication after testing. Simplified note entry, emphasized creation dates and aligned toolbar controls with cards. No record migration. Release check, 235 unit tests and mock Firebase Notes browser test passed including hover and mobile/desktop alignment. Candidate 20261227.183804.534 pending Pages verification.

## 2026-12-27 Journal note cards
Baseline and rollback reference 9e3c261. Removed pinning and Edit controls, added hover and keyboard-accessible card editing and redrew the delete icon. Legacy pins are ignored. Node syntax check and Chromium mock Journal Notes smoke passed. Owner authorized deployment of build 20261227.184453.330. All 235 unit tests, dashboard mock smoke, engine and release checks passed. Verify Pages after merge.

## 2026-12-27 App optimization candidate
Baseline 07eb119, branch optimize-dashboard. Reduced indicator allocations, journal sorting/date parsing, foreign report formatter creation and SEC normalization work. Removed unused range presentation, watchlist defaults and cache declarations. No provider, strategy or account contract changes.
- node engine-src/build.cjs --check and node scripts/prepare-release.cjs --check passed. node --test tests/unit/*.js passed 235/235. Chromium smoke, smoke_fundamental, smoke_market_calendar, smoke_journal_notes, smoke_account_vault and smoke_position_hover passed with mocks. All three perf chart replays matched. Journal models matched up to 10,000 synthetic rows.
- node tests/benchmark_indicators.cjs against baseline passed 410 exact comparisons. Median ms per 100 calls for 60/252/1000 bars went from 8.30/29.77/98.79 to 6.23/21.47/83.25. Six synthetic SEC records comparisons matched. Nine standalone Python tests passed (foreign annual, valuation, reference quote). Generic discovery failed on five patch scripts requiring external source arguments. Weekly service tests lack market.py.
- Mock startup varied across short runs including a 14.5 ms slowdown. Repeated tests/benchmark_startup.py with the local run cap raised for 30 alternating pairs. Median startup 384.25 to 375.35 ms, auth to vault 6.85 to 6.90 ms, total journal render 2.80 to 3.15 ms. Zero hidden renders. Recheck on production devices before release.
- Local only. No deployment. Pending owner review and authenticated provider checks. Rollback to 07eb119 before release or revert and regenerate the manifest after release.

## 2026-12-27 Second optimization pass
Baseline and rollback 69f794d. Combined journal summary passes, removed volatility window copies and consolidated ATR code. node --test tests/unit/*.js passed 235/235. Engine build and manifest checks and Chromium tests/smoke.py passed. node tests/benchmark_summaries.cjs against baseline matched 502 profiles and 30 summaries. Isolated median times in ms for 3000 volatility profiles went from 10.21 to 8.04. For 50 summaries of 10,000 rows all years went from 12.26 to 8.36 and selected year from 15.03 to 11.89.
Mock tests/benchmark_startup.py with run limit raised to 24 pairs gave mixed results. With overlapping work median startup increased 7.80 ms and journal render increased 0.05 ms. Isolated repeat decreased 8.95 ms and 0.20 ms respectively. No hidden renders or hero changes. No reliable startup claim. Local only, pending owner review and live checks.

## Dashboard responsiveness candidate, 2026-12-27
Baseline and rollback a1aad78. Shortened cold header delay and equity batching, retained 80 ms market notification schedule, reused overview timestamps. Added minute rollover and stale tick tests and transient symbol assertion. node --test tests/unit/*.js passed 236/236, engine and release checks passed, Chromium smoke.py and smoke_market_calendar.py passed.
tests/benchmark_selection.py against baseline with 5 pairs and --traffic (25 synthetic symbols) gave median header 539 to 350.9 ms, two issuer calls and six history/quote calls on each side. Watchlist p95 went from 25.5 to 21.7 ms, first selection 232.8 to 224.5 ms, switch 200.7 to 202.5 ms. Small timing changes varied between runs. Shorter waits can increase work during bursts or requests when users pause 250–450 ms. Local only. Pending owner review and live checks of provider pressure and device timing.

## 2026-12-27 Owner-requested rollback of PR #101
Production bb237c8 reverted after reports of recurring data availability issues. Restore 07eb119 runtime with fresh rollback build 20261227.191730.304. No backend deployment or account data changes. Verify Pages assets after merge. Root cause unconfirmed.

## 2026-12-27 Combined recovery and optimization candidate
Baseline and rollback bb995eb. Restored PR #101 in a local candidate with independent polling failure delays, explicit HTTP 429 and quota handling and faster first temporary header retry. The earlier release remains rolled back. Actual provider failures in the reported session are unknown. Retain the earlier caveat about additional requests during rapid switching.
node --test tests/unit/*.js passed 238/238. Engine and release checks passed. Chromium smoke.py, smoke_fundamental.py and smoke_stock_recovery.py passed with synthetic data. Three symbols recovered after 503s using one history request each. Pending authenticated checks and release approval. No production changes.

## 2026-12-27 | Selected stock recovery follow-up
Baseline and rollback 57434bb. Fixed foreground admission at full polling capacity and dated closed-day header statistics. Full-history node --test tests/unit/*.js passed 239 tests. Chromium smoke_stock_recovery.py and release check passed. Owner approved release. Live verification pending.

## 2026-12-27 | Stock header retries
Baseline and rollback e6c4aa3. Shared header retries after sustained outages and avoids redundant closed-day quotes. node --test tests/unit/*.js passed 241 tests, Chromium smoke_stock_recovery.py and release consistency passed. Provider logs unavailable. Pending owner release and authenticated verification.

### 2026-12-27 · Grok Advanced Research candidate
Baseline and rollback 13089f07538f14bf5d27d6d66726e7af77c782a7. Separate Grok session UI, shared rendering and xAI adapter. Claude history and vault remain independent. No release, live API calls or cloud changes. Verified node --test tests/unit/*.js (243 passed), python -B -m unittest discover -s tests -p test_grok.py (4 passed), CHROMIUM=/usr/bin/chromium python tests/smoke.py and node scripts/prepare-release.cjs --check. Next obtain private serving source, wire authenticated route, verify prompt parity and search limits as described in integrations/README.md.

### 2026-12-27 · Grok backend integration
Follow-up to eb07ff2, pre-feature rollback 13089f0. Added offline installer for both reviewed exports. The same body builder and report pipeline handle both models. Grok uses a session key only. Matched system and user messages with frozen time, tested isolation, cooldown, source links, quote and expiration safeguards via tests/verify_grok_backend.py on both copies. 243 JS tests, 4 adapter tests, Chromium smoke and release check passed. No public backend source, paid calls or deployment. Verify provider limits and serving revisions before release.

### Grok production rollout · build 20261227.235410.133
Owner approved deployment. Cloud Shell reported the session API active after the update. Both research paths returned HTTP 401 without credentials. The Vault API was left unchanged. Mock prompt parity passed again. A paid provider response remains unverified. Frontend rollback baseline 13089f0.

### 2026-12-28 · Grok timeout correction
Baseline 73a8e34. Owner approved corrective rollout after a billed request returned 503 after about 90.7 seconds. The old socket timeout was 90 seconds. This is consistent with a timeout, without proof of the upstream outcome. Build 20261228.000617.923 checks the authenticated backend before submitting a key and pauses repeat paid attempts in the same tab for five minutes on uncertain failures. Adapter uses 10s connection and 260s read timeout under the 300s function budget. No retries. Verified 245 JS tests, six mocked Python tests, route checks, Chromium smoke and release integrity. No paid calls. Roll out the client first to block outdated backends. Cloud Shell API upgrade and signed-in verification pending. Keep the guarded frontend if the API is reverted.

### 2026-12-28 · Paid Grok dashboard pause
Owner approved pausing dashboard submissions after a second timeout. Baseline a391ca3. Build 20261228.001709.236 hides key entry and disables both the button and the submission handler. Claude remains available. 246 JavaScript tests and the Chromium smoke test passed. The existing API and cached clients remain separate from this dashboard change. Do not revert the pause without a new release decision. No paid verification or stored batches.

### 2026-12-28 · Grok stream trial
Baseline 32ee196. Build 20261228.002302.184. Opt-in client requires version 3, explicit trial flag, paid confirmation and a verified reference. The adapter requests low reasoning effort and SSE with the same prompt, retains usage limits and filters events before returning progress. 247 JS tests, eight mocked Python tests, Chromium smoke including the keyless probe and private offline handler checks passed. Owner authorized trial publication. Backend deployment via Cloud Shell and live provider verification pending. Roll back frontend to 32ee196 and restore prior session function revision if needed. No default enablement.

### 2026-12-28 · Grok trial billing and history
Baseline 2f01245. Owner requested cost controls on the trial link only after a successful live streamed report. Build 20261228.005214.502 requires version 4 and billing support. It shows provider ticks without estimating missing charges, saves up to 20 verified reports per account and ticker in grokResearchHistory, and warns before another purchase for the same horizon within 24 hours. Cache routing is scoped to the account. No change to the shared prompt. 249 JavaScript tests, 10 Python tests, Chromium smoke, simulated report rendering, release integrity and chained private offline deployment checks passed. No paid or production database tests. Cloud Shell backend deployment remains pending. Roll back to the prior session revision and matched frontend if necessary.

### 2026-12-28 · Trial model selection
Baseline and rollback 815ddda. Build 20261228.010425.507. Added 4.3 Economy and kept 4.7 Standard on the trial link. The billing preflight verifies model support before sending credentials. The original billing backend still supports explicitly selected 4.7. History and duplicate warnings identify the original model. 251 JS and 10 Python tests passed along with Chromium smoke, release integrity and a simulated sequential deployment using both previous and current installers. Verified prompt parity, routing and no fallback. Cloud Shell backend deployment and real 4.3 quality and cost checks pending. No paid calls.

### 2026-12-28 · Unified research release
Baseline and rollback b9e8383. Owner approved main dashboard release. Shared provider picker, separate Settings tab for session-only Grok key and combined history with provider-specific deletion and confirmed atomic ticker clear. Mock browser checks exercised provider switching, same-ID reports, scoped deletion and backend probe. No paid requests. Release prepared for Pages, verify live assets after push.

### 2026-12-28 · Compact toolbar
Baseline and rollback 3c3e6a5. Owner approved live release. Consolidated research controls and moved settings and deletion into a popover. 251 unit tests and mock Chromium smoke passed. Verify Pages after publication. No provider changes.

### 2026-12-28 · Grok vault support
Baseline and frontend rollback b1a2639. Owner approved publication and a Cloud Shell kit for scoped Grok secret provisioning and vault deployment. Status-gated UI, saved selection, session override, individual and global forgetting. 252 JS tests, Chromium smoke and fake-auth vault verification passed. Verify Pages after push. Owner Cloud Shell deployment and a second-session check pending. A UI rollback does not delete secrets.

### 2026-12-28 · Provider menu release
Baseline and rollback ca27cb5. Owner approved Grok status in production. Synthetic browser confirmed green on a validated stream. Credentials, routing and billing unchanged. Verify Pages files after push.

### 2026-12-28 · Grok settings alignment
Owner approved production and Cloud Shell package. Frontend rollback b112792. Claude-style settings, synchronized model selection, account check after restore, saved flag routing, session overrides. Mock model lookup, sign-in restoration, disconnect and browser smoke passed. Vault update remains pending owner execution. Verify Pages and then saved connection without inference.

### 2026-12-28 — First selection verification retry
Baseline and rollback 76bd40f. Added one bounded retry across tickers for failed discontinuity verification. Engine and release checks, 261 unit tests including simulated NVDA/AAPL/TSLA recovery, and mock Chromium smoke passed. No authenticated provider reproduction or deployment. Confirm cold selections with live data before owner-approved release.

## 2026-12-28 — Position editing and dashboard consistency
Baseline and rollback reference d1dcd57. Added account-scoped edits with stale record protection, shared Notes trash and pencil controls, and aligned dashboard close icons, chart fonts and status colors. Updated asset URLs and release metadata. Passed node engine-src/build.cjs --check, node scripts/prepare-release.cjs --check, node --test tests/unit/*.js (261), and Chromium mock smoke.py, smoke_position_hover.py and smoke_journal_notes.py. No live account or deployment checks. Pending owner review and release approval.

### 2026-12-28 — Approved dashboard deployment
Owner approved deployment. Main advanced from d1dcd57 to f445257. GitHub Pages served build 20261228.233140.032 with byte-identical manifest, HTML and six changed assets. Backend unchanged. Signed-in production actions were not tested. Rollback baseline d1dcd57.

### 2026-12-28 — Clock and Notes alignment
Baseline and rollback f445257. Reduced clock spacing and matched Notes button heights. Chromium mock journal smoke passed including 320/390/1440px layouts. Clock inspected at 390/1440px. Release check and 261 unit tests passed. Awaiting release approval.

## 2026-12-28 price chart moving averages
Local chart-averages branch from a8c9a38. Added configurable EMA/SMA overlays, hover values and optional crossing markers. Refreshed asset versions and release metadata. Full-history node --test tests/unit/*.js passed 262/262. Engine build check and mocked Chromium tests/smoke.py passed. Isolated chart check at 375 and 1100 px verified settings persistence and daily values. No live provider verification or deployment. Review before release. Roll back by reverting the feature commit.

## 2026-12-29 chart clarity
From e304dad, branch chart-clarity. Taller plot, price-focused scale, selectable legend and earlier weekly history. No backend changes. All 263 unit tests and mocked Chromium dashboard smoke passed. Isolated 375 and 1100 px six-series chart checks passed. Pending owner release approval. Rollback baseline e304dad.

## 2026-12-29 remove-hover
Baseline 9d6de2f. Reverted overlay and clarity changes to a8c9a38 chart design. Removed native and custom hover text across dashboard, research, journal and notes. Click or keyboard selects price details. All 261 unit tests passed. Mock Chromium smoke passed in isolation after concurrent runs stopped at range label and header request timing assertions. Release pending owner approval. Revert feature commit to roll back.

## 2026-12-29 V5.2 dated strike research
Branch research/strike-v52 from 8b11d42. Frozen protocol and results in strike-v52.md. Changed dated selector targets, bounds, edge buffer and half-move ranking. Preserved V5.1 structural engine, data gates, undated selection and spacing. Mean distance 5.19% to 3.39%, closes beyond 18.7% to 27.3%, structural share 70.7% to 62.6%. Engine and release checks passed, 261 unit tests passed, mock Chromium smoke passed. No deployment. Review increased exposure before owner release decision. Rollback baseline 8b11d42.

### 2026-12-28 Market Calendar hover and navigation
Based on 231c865. Aligned controls, filter boxes, date cells and agenda edges. Centered larger chevrons in equal buttons and highlighted calendar controls, dates, chips and agenda on hover. Adjacent months remain disabled. Chromium mock calendar smoke passed in both modes at 390, 1024 and 1920px. Owner approved release. Verify GitHub Pages after push.

### 2026-12-28 Market Calendar heading and agenda
From ff569c1, matched bold month and year and removed agenda border and row hover. Chromium mock smoke passed in both themes. Checked all 12 months at 1024 and 390px. Owner approved release. Verify Pages after push.

### 2026-12-29 — Market status
From da89a03, hide only the IEX fallback notice above all symbols. Keep provider warnings in memory and feed limits in quality details. JS syntax, 12 mocked status cases and Chromium tests/smoke.py passed. Release pending owner approval.

### 2026-12-29 — Company hover feedback
Baseline and rollback 963a7ea. Added hover highlights to Company controls and chart columns. Chromium smoke_fundamental.py and targeted hover, pointer exit and reduced motion checks passed with synthetic data. Owner approved release. Verify Pages after merge.

### 2026-12-29 — Restore Price Chart hover
Owner authorized deployment of both hover changes. Build 20261229.014034.156 restores pointer inspection in Line and Candles while preserving click and pan. Chromium chart checks and nine targeted unit tests passed. Baseline 963a7ea. Verify Pages after merge.

## 2026-12-29 UTC — strike precision
Baseline and rollback 73517f4. Fixed exact half-move warnings and minimum-gap midpoint omissions for both sides. Both new regressions failed before and passed after. Bundle and release checks passed, 263 unit tests passed, Chromium mock smoke passed on the rebuilt engine before cache URL updates. Local candidate only. Verify authenticated flows before owner release.

## 2026-12-29 UTC — compact indicators
Baseline and rollback 8f94bc8. Owner requested five fixed cards with conditional quality warnings. Removed detail controls, their handlers and dashboard backtest requests. No engine or worker source changes. All 264 unit tests passed including 30 synthetic parity cases. Chromium mock smoke passed for desktop/mobile, missing quotes and retired panel. Bundle and release checks passed. Local branch only. Authenticated verification and owner release pending.

## 2026-12-29 indicator note
Baseline and rollback 54e4282. Shortened last-close copy and added an amber marker. 264 unit tests, mock Chromium smoke and release check passed. Local only, pending owner release.

## 2026-12-29 Phase 1
Baseline and rollback a5a010d. Removed obsolete CSS, unused history helper/cache and unused logo. Dashboard HTML, JS and CSS shrank 20,723 bytes combined (3,640 bytes using local gzip). No CPU claim. Bundle and release checks, 264 unit tests and 14 mock smoke scripts passed after updating stale provider test expectations. Owner approved deployment. Verify Pages files after merge. Authenticated provider checks remain outstanding.

## Phase 2 candidate
Baseline and rollback 1b216da. Chart frame reuse and stock header write guards only. All 265 unit tests, mock dashboard smoke, release and bundle checks passed. All 13 replay state hashes matched baseline. Chromium threadTicks medians of three synthetic 60-event batches, baseline to candidate in ms: horizontal pointer 177.7 to 91.4, diagonal 306.2 to 308.2, repeated unchanged timer callback at fixed time 298.4 to 232.3, forced visibilitychange 471.1 to 502.4. No general CPU claim. Local only, pending release approval and authenticated verification.

## Phase 2 release and Phase 3 candidate
PR 121 merged as f78f9bb. Verified all four changed Pages files against Phase 2. This is the Phase 3 baseline and rollback. Phase 3 defers legacy report parsing and stores only timestamps for watchlist labels. Chromium mock after GC, median of three runs with 20 synthetic 50k-character legacy reports: startup heap 3,125,844 to 2,146,884 bytes. Injecting 50 synthetic 50k-character reports into the watchlist cache grew heap by 2,534,572 vs 29,320 bytes. Results depend on saved data. 267 unit tests passed plus a separate first-save migration test, mock dashboard smoke and release checks. Local only pending approval. Live authenticated checks outstanding.

### 2026-12-29 Quote valuation
Baseline and rollback ea0b156147ca336f79dbf6de05953c007253ccd4. Reprice market cap and trailing P/E on selected quotes. No extra provider calls. Passed 265 Node tests, six Python valuation tests, release integrity and a targeted mocked Chromium quote replay. Production pending owner approval. Verify actual Finnhub EPS and share availability and units on authenticated quotes before release.

### 2026-12-29 Approved watchlist release
Rollback 0acbb099977b905fe4cb93045934b2553e210258. Prioritize quiet symbols by poll interval then trade age, shorten evidenced repair and dead socket timeouts, show quote ages. Removed native valuation popups while retaining accessible descriptions. 269 Node tests passed. Mock Chromium confirmed the age label clears with a new quote. Smoke rerun passed after one transient quality message assertion. Owner approved Pages release after testing. Verify served assets after merge. Real feed latency remains unmeasured.

### 2026-12-29 Selected priority release
Owner approved publication after testing. Baseline and rollback 266feaccaf579b155fb4b9f9e8a5bf03a79e12e4. Prioritized selected stock event dispatch, fallback and subscription repair. 273 Node tests, mock Chromium smoke and focus navigation checks, and release integrity passed. Verify Pages assets after merge. Provider timing unmeasured.

### 2026-12-29 Approved dashboard synchronization
Rollback f6dc9fe4fc0f733563ac71d01ac4a6dc9078d928. Synchronize the selected header during watchlist paint and use the same display quote on rerenders. Passed 274 unit tests, mocked Chromium smoke and a dual-feed same-frame price and valuation check. Owner authorized publication. Verify Pages delivery. No authenticated feed replay.

### 2026-12-29 Approved cold connection fix
Rollback 807543a1ae0bf9a5aef95a41348522cd22cef7c1. Limit the startup burst and start selected details on verification. 276 Node tests and Chromium smoke passed. Mock cold browser with 25 watch symbols and simulated limit above ten initial quote symbols saw 27 before (30s retry), seven after selection with pacing (all three fields populated at 1.1s check with a future event). Real provider limits remain unverified. Owner approved publication. Check Pages assets.

### 2026-12-29 — Quote time only
Baseline 77844ff. Removed visible provider and Last reported prefixes from the selected stock timestamp. Quote selection and freshness checks remain unchanged. JS syntax, eight selected quote tests and isolated rendering checks for Finnhub, Alpaca IEX/SIP and missing quotes passed. Owner approved publication. Updated cache URLs and release metadata. Chromium smoke passed. All 280 unit cases passed across runs after metadata regeneration. Verify GitHub Pages after push.

### 2026-12-29 — Header recovery candidate
Baseline and rollback 1e2bc0c. Unified valuation rendering, removed header countdowns and reduced background polling during recovery. Passed 281 Node tests, simulated Chromium recovery for three symbols, engine and release checks. Live provider cause unconfirmed. Owner approved release. Verify Pages delivery after push.

### 2026-12-29 — Watchlist candidate
Baseline ab700a9. Limit additions to 20 and accelerate quiet quote checks. 283 unit tests and release check passed. Five-minute silent replay with a 30-symbol rolling budget saw median gaps of 60 seconds at 25 and 45 seconds at 20. Pending owner approval and deployment.

### 2026-12-29 — Faster fallback candidate
Baseline ab700a9. Shared estimated ceiling 55 per rolling minute with background thresholds 40 and 20. Five-minute 20-symbol replay median fell from 45s to 30s. All 284 unit tests and release check passed. Mock Chromium rapid switching assertion failed twice under concurrent test load and passed alone with four expected calls. Pending release approval and real traffic verification.

### 2026-12-29 — Approved watchlist release
Owner selected 44 normal, 24 recovery and 57 total estimated units per page per rolling minute, plus 20-symbol addition cap. Rollback ab700a9. 284 unit tests, standalone mocked Chromium smoke, engine and release checks passed. Five-minute 20-symbol fallback replay improved median gap from 45 to 30 seconds and maximum from 60 to 42. Verify Pages assets. Actual Finnhub use unmeasured.

### 2026-12-29 Compact price chart side cards
From 1417357, cap each desktop level card at 200 CSS pixels and reduce padding. The chart takes remaining width. Price chart and valuation tests passed (42), isolated Chromium grid checked at 390–1800px. Owner approved publication of build 20261229.183318.209 after release checks. Previous live build 20261229.180813.583.

### 2026-12-29 Current price and long-range chart labels
From a959d3c, show eligible session quotes on 1W through MAX and center marker, guide and tag on the same price. Space S/R captions with connectors. Changed quotes repaint the plot while retaining cached historical ranges. All 32 chart tests and release check passed. Chromium synthetic desktop and mobile checks passed. Approved for build 20261229.184409.297. Mobile hover stays separate from the axis. All 285 unit tests passed. Browser chart checks passed before the known baseline headerCalls failure at smoke.py line 377.
