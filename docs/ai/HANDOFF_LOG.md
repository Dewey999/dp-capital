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
