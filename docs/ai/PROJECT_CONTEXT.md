# Project context

Last reviewed: 2026-12-14. Verify live state independently.

## Purpose
DP Capital is a stock research and trading-intelligence dashboard. It supports decision-making for the wheel strategy (covered calls and cash-secured puts), particularly 4- and 7-day expirations, not automated trading. Structural price references are advisory, not execution recommendations, listed option strikes, or probabilities of profit.

## Architecture and map
- Static frontend on GitHub Pages; entry point index.html. Firebase handles authentication and per-user persistence. Existing approved origin and startup/auth gates must be preserved.
- Cloud-hosted API and provider recovery services exist independently of this repo. Inspect configuration and live service identity before touching them; never infer a deployment from Git history.
- Finnhub is primary for live stock quotes/streaming, news and company events; Alpaca provides historical stock OHLCV and is a live fallback; SEC EDGAR supports filings. Verify the current code's exact routing, entitlement and adjustment contract. Prefer existing data rather than new API costs.
- engine-src/ contains reviewed source modules; v9-engine-refactor.js is the generated shared engine artifact, not an indication of the product version. analysis-worker-refactor.js is the worker integration. assets/js/market-intelligence.js is a renderer/integration touchpoint; assets/js/exchange-calendar.js handles trading dates.
- assets/css/base.css and assets/css/market-final.css contain shared/watchlist styles. tests/unit/ and tests/smoke.py contain regression and browser tests. Read current source and enumerate files instead of assuming paths.
- Bring-your-own-key behavior: session-only by default; explicit remember-device choice. Keep secrets out of repo and shared logs. Owner-only access must be enforced server-side where applicable, not merely hidden in UI.

## Product conventions (owner-approved design direction; verify implementation)
Compact, responsive, cohesive design; light/dark/device themes and charcoal dark mode with distinct card and input surfaces. Right-side watchlist, searchable symbols/logos, reorderable list, editable market overview, compact cards, selected-stock accents that do not overlap logos, consistent semantic gain/loss colors, clean scrollbar spacing. Preserve collapsible panels and restrained motion; avoid decorative animation and unnecessary text. Display explicit numbers in technical/range panels. Test mobile and desktop, light and dark, keyboard and touch.
- DTE optional, blank by default; clearing it disables expiration-specific analysis. All 1/4/7/14/30-day presets and supported custom dates share the same structural strike selector. Closed exchange dates unavailable.
- Advanced Research: explicitly started; no passive calls, independent from engine, retain uncertainty labels; previously agreed target three calls, hard maximum five and 16k token cap. Confirm actual current implementation before changing limits.
- No Directional Intelligence/retired forecasting panel or continuous self-learning system revival without a new owner decision. An independent Signal Intelligence research project may be evaluated separately.

## Current checkpoint
Main inspected at 477d803df516302d3b0f7a6aa2f1e6226b6b096b. Its engine is based on the approved Shelf Lean checkpoint a1bff77417fc6c7ad23a7ab7c5f2a877cd402891. GitHub comparison shows eight later commits touching only index.html and CSS files. This confirms repository content, not the active cloud revision. The root README still says V5; the release lineage identifies V5.1 Shelf Lean. Do not confuse legacy names with active algorithms.

## 2026-12-15 frontend performance candidate
Current production Git baseline is Phase 5 merge `310b71ee3949fe97f89e55a3dcc335845bd805a0`. The frontend responsiveness branch preserves the engine and provider files byte-for-byte; it separates the login image from initial HTML, starts existing Firebase downloads earlier, and reuses calendar formatters. See the handoff checkpoint for measured Node/payload improvements and pending browser verification.

## 2026-12-16 provider cold-start candidate
Frontend-only candidate from `28a1e0241dcee53e1d5c6202850329653c550be3`. Saved Finnhub relay transport can authenticate in parallel with the existing REST test, but subscriptions/connected state still require REST verification. Failed checks close the warmed relay. Device/session direct socket behavior is unchanged. Concurrent provider token requests share only the currently outstanding Firebase lookup for the same user; no new persistence. Critical classic scripts preload with matching URLs; connection descriptions use separate bounded layout text rather than the pulse pseudo-element. Alpaca and Claude verification still run independently and unchanged after the single account-vault status response. Cloud Run cold start and provider service latency are not measured or changed here. Release requires full browser and authenticated checks.

## 2026-12-16 Phase II candidate
Authentication registration precedes the workspace stylesheet. The first authorized snapshot reveals the UI on the next animation frame. Uncached selected-symbol history starts alongside quotes and still passes through the existing history resolver after the quote wait. Changing input aborts the selection's own requests and releases its wait on shared quotes. Keep shared watchlist operations independent. No provider, engine or chart contract changes. See HANDOFF_LOG.md for the synthetic results and outstanding checks.

## 2026-12-16 weekly chart candidate
1W requests chartVersion week-v1 on the existing intraday route only while visible. Five regular sessions of completed 30-minute split-adjusted bars are chart-only. Browser session rules filter holidays, early closes and unfinished intervals. If unavailable the chart labels the daily fallback. Other timeframes and engine inputs retain existing data. See integrations/README.md for the paired backend change.

## 2026-12-16 rounded chart price axis
The chart grid uses adaptive 1/2/2.5/5 decade multiples based on visible price span and plot height. Trailing decimal zeros are omitted. Price bounds, candle coordinates, crosshair/quote precision and structural engine inputs are unchanged. No backend changes.

## 2026-12-16 consistent price grid and quote/cursor column
The shared chart grid chooses natural intervals targeting five labels where space allows, based on actual price span and minimum vertical label separation. Wide layouts reserve a stable separate tag column between structural captions and static prices; narrow layouts overlay the cursor/live tags inside the plot to preserve width. Static price labels remain visible during hover. No changes to price bounds, quote precision, data requests or engine.

## Opening chart candidate
During regular trading, the 1D view can show a fresh, explicitly labeled quote before today's first completed bar. No prior-session candles are mixed in. Open, day range and volume still require provider bars.

## Intraday spacing candidate
Left-align sparse 1D five-minute slots, with a maximum center spacing of 56 CSS pixels and a 24 pixel body cap. Candles, volume, line, pointer selection and time labels share the same positions. Missing intervals break the line. No provider or calculation changes.

## 2026-12-16 watchlist live quote candidate
Watchlist stock trades coalesce at 16 ms and paint on the existing animation-frame path; selected-stock/overview notifications retain at least 80 ms between streaming dispatches, and crypto retains its 80 ms batch. During regular hours, REST fallback uses per-symbol trade evidence (not mere socket connection or recent REST timestamp), paced within the existing rolling 42-symbol/minute budget, with priority for overdue/missing prices. Stale subscriptions repair only when newer fresh Finnhub REST data corroborates missing trades. Older/equal-time REST cannot regress a stream price; previous close may still update. Cached prices remain display-only. Current browser source contract is Finnhub-only: Alpaca snapshot route exists in prior backend source but is not wired as a watchlist fallback; do not silently mix feed/previous-close semantics. Backend/relay deployment was not inspected live. No changes to analytical engine, chart code, auth, or provider endpoints. See handoff for synthetic evidence and release gates.

## 2026-12-16 watchlist recovery candidate
Stock batches wait 4 ms before watchlist rendering. Selected stock and overview events retain the 80 ms minimum streaming interval. Regular-session checks for quiet symbols use a 6–15 second cooldown based on quiet symbol count, subject to the same shared budget, request backoff and polling tick. Repair after 15 seconds of silence requires a recent REST trade newer than subscription and last stream trade. Repeat repairs wait 90 seconds per symbol on that socket.

## 2026-12-16 SIP watchlist
With Finnhub connected, verified Alpaca configured for SIP, a visible watchlist and regular weekday hours, watch rows use newer SIP trades (SIP wins ties). Device credentials use the existing Alpaca streaming client with snapshots for gaps. Account Vault uses authenticated batch snapshots on the three-second tick, never direct socket credentials. Finnhub continues as backup and supplies charts, analytics and cache. The two displays can differ. A SIP previous close is preferred, with same-day Finnhub baseline when missing. IEX settings are preserved. Row titles identify the displayed price source.

## SIP timing candidate
Skip snapshots for rows with a Finnhub trade under three seconds old. Wait 3.1 seconds after a successful batch before the next snapshot to allow for the backend cache. The Alpaca connection panel and live badge tooltip summarize SIP activity or errors without credentials. The feed selector remains authoritative.

Watchlist row tooltips include the most recent snapshot check, including age at receipt, missing or invalid data, clock issues, recent Finnhub coverage, or sanitized request failures. Historical verification alone does not establish live SIP entitlement.

## 2026-12-16 IEX watchlist backup
When the verified Alpaca feed is IEX, a visible watchlist with Finnhub connected can now fill missing or quiet prices with authenticated IEX snapshots during regular weekday hours. Skip Finnhub prices under 3 seconds old and recheck on arrival. Require strictly newer IEX trades no more than 15 seconds old. Finnhub wins ties and its same-day baseline takes precedence. IEX is a single exchange. No changes to saved settings, SIP selection, analysis, charts or crypto. The Alpaca panel and hover text report the selected feed and row source.

## 2026-12-16 Watchlist change values
An active price without its previous close remains eligible for a batched snapshot. A validated Alpaca snapshot with a same-day New York trade can supply its previous daily close independently of trade freshness. The displayed price still follows existing freshness rules. The display-only fallback resets with the watch session. Finnhub's own close takes precedence for Finnhub and IEX rows. Leave change unavailable if no valid close exists.

## 2026-12-16 Header alignment
For stocks shared with the visible watchlist, the market overview cards use the watchlist price, source, timestamp, baseline and percentage. Repaint affected cards during row updates and resolve the same display choice on Finnhub callbacks. Analytical quotes, selected-stock research, chart and crypto contracts remain independent.

## 2026-12-16 Dashboard startup and interaction performance
Keep baseline/dashboard-2026-12-16 at 802ea1c599d01baf768eb37c1a0c8882ec75d157 as the owner-selected comparison and rollback point. The auth observer registers during journal script execution. Only the latest queued notification is delivered once the workspace is initialized. Preloads preserve CSS order. Valid ticker selections overlap optional company search with existing quote/history requests. Identity, generation and selection guards reject obsolete labels. Non-symbol search still resolves first. Reuse calendar controls for unchanged date, session origin and selection. Alternate identical price animation keyframes to avoid synchronous layout reads. Preserve per-trade timestamps and existing quote and chart schedules.

## 2026-12-16 Journal Notes candidate
Open Positions is the default Journal tab, followed by Trades, Expenses, Calendar and Notes. The Notes module loads only when the tab opens. Notes are stored under the existing signed-in user's journal account, independent of the main journal year filter, and use the existing transaction boundary with revision checks and server timestamps. Note-only snapshots are excluded from the trade calculation and quote-refresh path. The list filters by last edit month/year, pins first, and renders in batches of 20. Because the existing Firebase listener reads the whole journal root, this is progressive DOM rendering, not server-side pagination or lazy retrieval. True lazy retrieval requires a separately authorized storage path/rules and migration design. No provider or engine changes. Deployment is blocked until browser and authenticated Firebase permission/isolation checks pass.

## 2026-12-17 provider cold-start research (local only)
Baseline main `35b4db1793ba153cd2332894c81377a84ad227a2`; GitHub Pages reported a successful build for this revision. The saved Account Vault already starts all three provider checks independently after authenticated status, and the Finnhub relay already warms during REST verification. Candidate isolates mandatory SPY verification from sibling quote batches on saved-account startup only and schedules the existing Alpaca snapshot tick immediately after successful historical verification if Finnhub is already verified. All existing quote symbols, per-symbol budget accounting, verification gates, feed selection, timing/freshness thresholds, token handling, chart and V5.1 engine are preserved. Isolation may add one HTTP batch request without adding any requested symbols; backend concurrency and rate limits must be verified before release. Browser and authenticated checks remain mandatory.

## 2026-12-19 validation retirement
Owner chose to discontinue prospective observation/scoring research and remove the owner-only Engine Validation panel. Retain historical archives and research refs, the sealed 2027 holdout, V5.1, on-demand Technical Indicators historical diagnostics and Advanced Research. Cloud scheduler pause is separate from frontend publication; verify actual state before claiming completion.

## 2026-12-20 Decision Intelligence V1 production integration
The owner approved a dedicated Decision Intelligence tab between Market Intelligence and Advanced Research, and normal GitHub Pages publication instead of private staging. TAI V2 is separate and read-only; the tab reads validated existing dashboard history and immutable snapshots, with a lazy independent worker and no provider requests or credential/storage access. Finnhub live quotes remain in the native dashboard view; technical interpretation uses the latest completed split-consistent Alpaca SIP daily bars, with IEX/missing/stale inputs explicitly withheld. Completed-close and native live-price/horizon references are labeled separately. The owner approved eliminating the research-only 2027 upper cutoff in the production packaging adapter; verified shared exchange-calendar coverage still applies, calendar updates are required as official sessions become available, and the research archive and holdout remain sealed. No formula changes or new forecasting/calibration. The generated worker is reproducible from the approved RC package with integrations/build_decision_worker.py and pinned manifest checks. Advanced Research, Shelf Lean, Account Vault, existing chart, and watchlist provider contracts remain unchanged.

### Decision Intelligence V1 IEX admission follow-up
Owner approved admitting verified Alpaca IEX daily history as a separate, explicitly labeled source after authenticated production verification on SIP symbols and a correct IEX withholding on NVDA. Both analytical lanes consume the same admitted split-consistent source and identify its feed; IEX participation, volume and VWAP are single-exchange observations, not consolidated coverage. No feed substitution, new requests, indicator formula changes, probabilities, or changes to Shelf Lean, provider routing, chart, watchlist or Vault. SIP parity remains exact. 

## 2026-12-20 TAI and Decision Intelligence retirement candidate
The two integration notes immediately above are historical and superseded by the owner's retirement decision. The candidate removes the Decision Intelligence tab, browser-only worker, CSS, dynamic panel and retired build/test integration. Existing provider and engine code is preserved; no server route was involved in that GitHub Pages feature. Keep all research archives and the sealed 2027 holdout dormant. The obsolete owner staging Cloud Run service must be verified separately, with its dependencies and consumers checked before any deletion. This candidate is not published; the owner requires Windows Edge, macOS Safari, authenticated live feed and performance release checks.

## 2026-12-20 — Claude Advanced Research strike estimates candidate
The existing explicit research call can optionally return six independent estimated USD strike prices for its saved expiration and DTE. No Shelf Lean inputs or calculations, new requests, provider settings, history migration or extra search budget. Existing report fields are preserved; mismatched expiry, absent/conflicted reference quote, incomplete reports and invalid/duplicate tiers do not receive invented substitute prices. The frontend shares Market Intelligence card styling, labels the independent quote and horizon, and leaves old reports unchanged. The backend patch requires the reviewed Claude research.py hash and is not a deployment tool. Coordinate both independently hosted Cloud functions with the frontend, verify live serving revisions, and retain the previous release as rollback. Candidate only.

## 2026-12-20 valuation strip review candidate
Selected stock header gains one three-column Market Cap, P/E (TTM), Forward P/E strip before the chart. No changes to Shelf Lean, chart implementation, price/history requests, watchlist or research. Data is display-only through a new authenticated Finnhub route, not browser-direct requests; saved and session credentials use the existing secure routing. Missing or unsupported fields return N/A, with forward consensus estimates dependent on provider entitlement. Bounded per-credential server cache and per-account/generation client memory cache; first request delayed until selection completes. Candidate only; both active backend sources and real entitlement must be verified before any approved deployment.

## 2026-12-21 — Google sign-in restoration candidate
Owner explicitly requested restoring functional Google sign-in alongside email/password. The old startup forced the Google button hidden while the existing mode switch could reveal its inert markup. Keep the signin markup visible but disabled until existing auth initialization enables actions. Use Firebase's Google provider popup with explicit account selection, the same Remember Me persistence, guarded duplicate/busy state, and the existing authenticated UID/database authorization path. No custom OAuth token storage, account linking or journal migration. Firebase Google provider must already be enabled and the approved HTTPS origin authorized; if not, configuration requires separate verification and approval. Email/password, reset and registration remain unchanged. No engine, valuation, provider or backend modifications.

## 2026-12-21 — Compact selected-stock header (review candidate)
Owner requested moving Market Cap and P/E (TTM) into the original left reference cell, keeping Day Range and 52-week Range in the center, and combining Previous Close/Open and Session Volume/Avg Volume 20D in the far-right cell. The separate strip and Forward P/E display are removed. Existing Finnhub route, data formatting/basis, account-scoped cache, deferred fetch, stale-response guards, authentication, chart and Shelf Lean V5.1.1 remain unchanged. Backend contract intentionally unchanged. Responsive grid wraps on narrow containers and uses existing theme tokens. Review only; browser visual verification and owner release approval pending.

## 2026-12-21 — Claude 5.6 model upgrade candidate

Advanced Research adds selectable Sonnet 5.6 and Opus 5.6 while retaining Haiku 5.5, legacy 5.5 selections, existing cost estimates, BYOK and saved-report identities. New standard rates match the 5.5 models. Opus 5.6 retention requirement is disclosed on selection; no automatic model migration or changes to provider retention settings. Both backend allowlists must be patched before frontend promotion. The exact reconstructed event-aware backend source uses 8/15 searches and 32k tokens; earlier project notes stated 3/5 and 16k, so verify live source instead of assuming those limits. This change leaves all live caps/prompt/engine behavior unchanged. No deployment or live API access performed.

## 2026-12-21 Market Calendar candidate
Third stock-research tab, independent of stock selection and analytical outputs. Calendar module and stylesheet load only when opened. Monthly view, day selection, category filtering, ET agenda and official source links. NYSE weekdays/early closes derive exclusively from the existing verified exchange calendar (2023–2028); standard weekly/monthly and quarterly third-Friday dates move to the preceding open session for holidays, including cross-month shifts. These are reference dates, not contract listings or settlement/exercise deadlines. Macro snapshot reviewed December 21, 2026: December 2026 and full 2027 CPI/PPI/jobs/GDP/PCE/FOMC schedules, plus tentative January 2028 FOMC. October 2027 Fed strategy meeting does not announce a policy decision. Uncovered months and review age beyond 45 days are flagged. Update the explicit schedule from official BLS, BEA and Fed sources when revised (no automatic ingestion). Watchlist earnings use the existing authenticated Finnhub upcoming-earnings cache (90 days forward, 30-minute success/5-minute failure TTL, one request at a time, four-second pacing of uncached checks); no persistent earnings data or paid AI requests. No engine, history, provider contract, cloud, archive or holdout changes.

## 2026-12-23 — Claude selector cleanup (review only)
The new picker exposes Haiku 5.5 (default), Sonnet 5.6 and Opus 5.6 only. Existing per-user/device Sonnet/Opus 5.5 local preferences migrate to the matching 5.6 ID at unchanged published standard token rates; legacy IDs remain in the report attribution catalog and backend allowlist. Existing provider connection verification still applies. Opus 5.6 discloses its retention requirement and requires a per-user/device acknowledgment on the first explicit paid request, even if the ordinary cost notice has been disabled. No automatic paid research or provider changes. Account Vault, BYOK, report history, engine and research backend unchanged. See handoff for test evidence and pending browser/live gates.

## 2026-12-23 — Software Update
Account menu includes Software Update below API connections and above Sign out. The account icon shows a green dot only for a different verified manifest version. The independent same-origin release checker runs at startup, every five minutes while visible, when returning to the foreground and on network recovery. No service worker, push notification, provider request, credential persistence or cloud changes. Explicit Update & Reload confirms matching published HTML and preserves URL, origin and storage; unsaved edits/in-flight work can be interrupted. Existing browser-installed web apps receive the same static release; suspended iOS apps check on return, not in the background. Manual header/Watchlist refresh controls removed; automatic polling, subscriptions and recovery remain intact. See DEVELOPMENT.md for mandatory release metadata and cache versioning.

The local Phase 19 research replay uses Phase 20 commit 1c7163d as its comparator. See research19/README.md and protocol.md for scope. The issuer mappings are bounded through September 2026. No deployment is implied.

The subsequent owner-approved release integrates the SEC accounting changes and two date-specific prospectus supplements. The browser accepts these only for matching verified SEC core responses. Revalidate the data and integrity hashes before changing dates or filing scopes.

Company Information serves dated public SEC history while refreshing. The existing per-account memory cache can supply a last successful statement for up to one day in the current session. The 17 reviewed issuer files are first-open aids with explicit as-of dates. They are not a scheduled feed. Never replace a live statement, combine financial periods across snapshots or use history to satisfy a successful network refresh.

Saved SEC history now covers 55 tickers. To refresh selected issuers offline run
`python scripts/build-sec-history.py company_tickers.json SEC_ROOT TOST DKNG`
with current SEC files under submissions/ and api/xbrl/companyfacts/ in SEC_ROOT.
The date reflects the build day. Check source currency and reporting periods before release.
Re-run tests/unit/test-sec-history.js and tests/smoke_sec_history.py.

## SEC directory coverage candidate, 2026-12-24
Run `python scripts/build-sec-history.py company_tickers.json SEC_ROOT --missing`
with the SEC's companyfacts.zip and submissions.zip in SEC_ROOT. Omit --missing
to refresh eligible entries after reviewing changes to previously reviewed issuers.
Use current archives because asOf is the generation date. Check obsolete entries
separately since a skipped issuer does not delete prior history. Run release
preparation and integrity checks before publishing updated pins and files.
There is no scheduled refresh. Each request downloads only the chosen history.
Annual-only 20-F/40-F coverage is limited to supported USD US-GAAP reports.
The server integration requires a separate release from Pages.

### 2026-12-24 Valuation recovery (pending)
Incomplete Finnhub profile or metric responses bypass the server success cache. The selected header retries once after one minute, then waits five minutes before another render can retry. Nonpositive P/E remains unavailable.

### 2026-12-24 Faster valuation header
Wait 150 ms after selection settles. Reuse unchanged snapshots and refresh the overview once per workspace render. Provider and recovery behavior unchanged.

Company panel (2026-12-24, pending release). Financials shows the shared period once. Keep exceptions and freshness warnings visible. Chart details and data status expand on demand.

Company panel styling (2026-12-24, approved for release). The navy drag header, blue divider, panel shadow and tinted earnings card distinguish the floating panel from the chart in both modes.

Dashboard overview cards show quotes without mini charts. The reference price shares the chart header with the inspection readout. The session badge retains local time and exposes the countdown on hover.

## 2026-12-24 selected stock refresh candidate
The header and overview share the same five-minute maximum partial valuation retry window. Upcoming estimates follow the header cache by user, credential generation, New York day and ticker.

## 2026-12-24 recovery candidate
Transient earnings and valuation failures become eligible for one retry after 15 seconds. Rate limits wait one minute. Repeated failures back off for five minutes.

## 2026-12-24 watchlist scheduling candidate
Cold header date lookups wait 300 ms for selection to settle. Cached and shared requests stay immediate. A partial retry can retain an existing USD cap only through the original five-minute window. Trailing ratios still require positive provider data.

Software Update displays the UTC build date and retains the full ID for hover and update checks.

## Selected stock recovery update (2026-12-24)
Transient failures retry after 15 seconds and again after a further minute. Rate limits and partial valuations wait a minute per retry. Further failures back off for five minutes. Keep partial values within their original five-minute window.

### Selected stock header performance (2026-12-26)
Cold valuation and upcoming earnings lookups debounce for 150 ms. History and quote requests start first, but valuation no longer waits for history completion. Keep the independent symbol, user, credential, retry and expiry guards. Run tests/benchmark_selection.py against a baseline worktree with --traffic to check all three header values alongside chart and watchlist updates.

### Startup assets (2026-12-26)
Serve the existing Firebase 10.14.1 compat files from assets/vendor/firebase/10.14.1. See its README for source, license, checksums and versioning. Preloads and scripts use the same paths. The release fingerprint includes the three SDK scripts. Verify them on Pages after release. Auth, database and user data still use existing Firebase services.

## Closed-market 1D chart (build 20261226.174827.868)
Prefer five-minute bars for the latest exchange session. Outside regular hours, if those bars are unavailable, request week-v1 and display only the last completed session with a 30m label. Keep opening quote behavior and current-day statistics separate.

## Price axis v28
All periods aim for five rounded labels with a maximum of six and 18px minimum separation. Fractional intervals retain uniform decimal places across the grid. Crosshair, quote precision and price bounds are unchanged.

## Price guide v29
The horizontal guide uses the pointer height across the full price canvas, including gaps and the right axis. Only real chart slots show bar details and a timestamp. The volume pane remains separate.

## Login branding, 2026-12-27
The login card uses an inline DP monogram with theme colors in base.css and a serif wordmark. The legacy car image is no longer requested.

## Journal Notes, 2026-12-27
New notes use one autosaving text area. Existing metadata is editable under Note details. Cards open the editor on click or keyboard activation. Newest-first sorting and period filters use local creation time with the last update as a fallback for older records.

## App performance review, 2026-12-27
Journal month bounds use a linear scan. Weekly totals and latest date share a pass. Foreign financial reports reuse number formatters. SEC normalization skips the registration precedence pass when no eligible registration rows exist. The browser and worker use the same history6 bundle. Keep their cache versions aligned.

## Journal summaries, 2026-12-27
The summary now visits each trade once. Year filters govern the selected summary only. Recent P&L still includes trades across year boundaries. Expenses share the year selection and preserve the original summation order for each display.

## Dashboard responsiveness, 2026-12-27
Cold header earnings and valuation now wait 250 ms after selection, superseding the earlier timing notes. Switching after 250 ms can start more issuer lookups than the previous 450 ms delay. Retry, scope and index exclusions remain in effect. The watchlist batches equity trades for 1 ms and market notifications wait another 79 ms or longer. Overview labels reuse formatted minutes while prices and freshness retain precise timestamps.

## Stock recovery candidate, 2026-12-27
Separate polling backoff from the shared Finnhub rate-limit deadline. Ordinary background failures pause polling only. Keep explicit limits, rolling budgets and partial-valuation delays. Temporary earnings and valuation failures retry first at five seconds, then one minute. Run tests/smoke_stock_recovery.py with Chromium for simulated gateway failures.

## Closed-session header and selected requests, 2026-12-27
Match open, range and volume to the chart session and date prior-session bars. Clear them at the regular open. Fully reserved foreground requests respect provider cooldowns without waiting on an already full polling pool.

## Stock header recovery, 2026-12-27
After repeated temporary failures the visible selected stock retries earnings and valuation at five-minute intervals. Early valuation timers rearm. Non-trading days skip redundant automatic checks for confirmed last-session prints with a current baseline. Manual polling remains available.

### 2026-12-27 Grok research candidate
Grok uses a separate session key, explicit confirmation and transient output. The adapter expects the same server-assembled prompt as Claude. The private session route and end-to-end parity check are outstanding. See integrations/README.md before release.

### 2026-12-27 Grok backend follow-up
Both reviewed private exports now pass offline route and prompt parity checks via integrations/prepare_grok.sh. No private source is stored in the repository. Live provider verification and release are pending.

### 2026-12-28 Grok incident
The dashboard requires grokVersion 2 via a checkOnly POST before submitting a paid request. This check must never access provider credentials or invoke a provider. A five-minute per-account tab hold mitigates accidental repeat charges. It is not a distributed billing lock. See the handoff for the pending backend step.

### 2026-12-28 · Grok paused
Owner wants time-sensitive research without stored batches. Keep paid Grok dashboard submissions paused pending a reviewed solution to repeated timeouts. Preserve the independent Claude flow.

### 2026-12-28 · Opt-in streaming trial
The owner approved a special link using ?grokTrial=1. This is a UI opt-in, not access control. Normal dashboard submissions stay paused. Authentication and a separate per-run confirmation remain mandatory. Do not retry, enable batches or persist xAI responses. Version 3 requires a streaming backend. The keyless check verifies the session endpoint only.

### Grok trial costs
Trial link only. Grok report history is stored separately in the signed-in account. Never store the xAI key in report history. Pricing comes from the completed provider response. The cost target is not a guaranteed cap. No earlier charges can be inferred from aggregate usage.

### 2026-12-28 · Grok Economy
Owner approved Grok 4.3 Economy as the trial default. Grok 4.7 Standard remains selectable. The ordinary dashboard stays paused. Preserve the identical shared instructions, low reasoning effort, existing search requirements and explicit billing confirmation. Never silently substitute a model.

### 2026-12-28 · Unified Advanced Research
Owner approved main dashboard availability. Claude initially selected. Grok defaults to 4.3 Economy with 4.7 selectable. Settings → Grok holds only the session key, outside device and account vaults. One chronological per-ticker list reads both provider paths. Existing retention and explicit paid requests remain separate. No data migration or backend changes.

### 2026-12-28 · Compact research toolbar
Provider, optional Grok model, run action and saved reports share a toolbar. More options contains API settings and history actions.

### 2026-12-28 · Optional Grok account storage
Settings → Grok can save, replace or forget the xAI key on eligible accounts when the vault advertises Grok status. The browser never retrieves a saved key. A typed session key overrides the saved key until cleared. No device storage for Grok.

### 2026-12-28 · Grok connection menu
Configured keys remain unverified until successful research in this session. No extra provider calls. Off and unverified Grok states do not downgrade the existing overall status.

### 2026-12-28 · Grok access verification
The vault service handles grok-connect via an authenticated xAI model list GET. Saved keys check access on sign-in. Explicit session keys can be tested and saved with the checkbox. Disconnect preserves saved credentials. Model availability does not establish a credit balance or guarantee a successful report.

### 2026-12-28 — First selection history verification
For an ordinary history discontinuity, Market Intelligence retries verified history once after 400 ms on transient errors or rejected same-symbol evidence. Selection and credential changes cancel further requests. Rate limits and wrong-ticker responses do not trigger a retry. All existing history gates still apply.

## 2026-12-28 dashboard controls candidate
Open Positions reuses the entry panel for edits and restores an unfinished add draft on cancel or success. Updates check account, owner, record ID and original editable values. Journal actions share SVGs in journal.js and theme styles in workspace.css. Chart labels follow the dashboard font.

## 2026-12-28 alignment candidate
Clock digits use intrinsic width. Notes actions share typography and height, with the status above both buttons on narrow screens.

## 2026-12-28 chart overlays
Indicators uses browser-local preferences for six optional moving averages. Periods count completed bars at the chart resolution. Daily overlays use loaded pre-window history. Intraday overlays use only available session or week bars. Crossings compare the first two enabled lines in menu order. No engine or provider changes.

## 2026-12-29 chart readability
Use prior validated half-hour sessions from the weekly response for moving averages. Price scale excludes distant overlays unless selected or Fit all is enabled. Legend buttons highlight one average. Solid EMA, dashed SMA. One-day history remains session-only.

## 2026-12-29 hover removal and chart rollback
Supersedes chart overlay entries above. Restore pre-overlay chart layout and remove EMA/SMA controls. Keep existing technical summary. Use accessible descriptions for additional context, and explicit chart selection for details.

Market status omits the routine IEX history fallback notice across symbols. Data quality details retain feed limitations.

Company panel hover (2026-12-29, approved for release). Buttons, summaries and chart columns highlight on hover-capable devices. Reduced motion skips the fade.

Price Chart (2026-12-29). Mouse and pen movement inspect the chart without clicking. Keep click, tap, drag and keyboard controls.

## 2026-12-29 compact Technical Indicators
The owner requested a fixed five-card summary and a compact warning for limited data. This supersedes prior guidance to retain the dashboard Historical Validation panel. Dashboard analysis explicitly disables backtests. The engine retains its standalone diagnostic API. Company earnings, calendar, price chart, Shelf Lean, strike selection and independent research remain separate.

## 2026-12-29 indicator warning
The compact last-close note retains the detailed quote explanation on the accessible quality badge. Other quality warnings retain their text.

## Phase 1 cleanup — 2026-12-29
Removed unused selectors from earlier dashboard, chart and indicator layouts, including obsolete expansion controls. The former panel-only dpCompletedHistory helper and its WeakMap are gone. The worker still validates history. The unused login WebP was unreferenced before removal. Keep symbol-specific SEC assets, which load dynamically. The vault smoke test now checks accessible descriptions and all four providers.

## Phase 2 chart rendering
Reuse fresh current-session 1D frames for unchanged chart inputs. Keep reference updates, loading and session checks running. A stationary crosshair within the same bar can skip repaint. Click, drag, price movement, expired quotes and appearance changes still invalidate. Stock header writes compare existing values. Run the optional chart-hotpath replay with probe=true to cover these interactions.

## Phase 3 research cache
The watchlist stores up to 50 report timestamps. Selected report bodies still belong to history. Pre-cloud local reports are parsed on first history response or save for the current owner. Owner changes discard both in-memory caches.

### 2026-12-29 Quote-based valuation candidate
The selected stock header and financial overview use the displayed quote with Finnhub US/USD profile shares and matching positive trailing EPS. Each metric independently falls back to the provider snapshot. Keep the 30-minute input cache. Release the valuation adapter and dashboard together after approval.

### 2026-12-29 Watchlist recovery
During regular hours, recheck silent subscriptions after nine seconds with newer Finnhub REST evidence and a 90-second cooldown. Reconnect after 60 seconds without socket messages. Quote age labels start at 15 seconds and do not imply a connection failure. Preserve the 30-symbol rolling background budget.

### 2026-12-29 Selected stock priority
Only the visible market page's resolved ticker accelerates quote events to a 24 ms target. During regular hours a silent selection may use one fallback slot per three-second tick with more than ten slots remaining. Normal scheduling handles the remaining slots. Repair after six seconds requires newer REST evidence. Other subscriptions retain nine seconds and all keep the 90-second repair cooldown.

### 2026-12-29 Dashboard quote consistency
The selected header and valuation displays follow the same accepted watchPrice trade as a visible watchlist row. Display-only cached prices and supplemental Alpaca trades stay outside the analytical market context. Keep the source and daily change tied to the displayed trade.

### 2026-12-29 Cold connection pacing
Verify up to six quote symbols initially, including SPY. Keep all live subscriptions and fill missing quotes with the existing scheduler in groups of up to six per three-second interval during the first 15 seconds. Wake selected earnings and valuation on successful verification even when history is busy. Respect provider cooldowns.

### 2026-12-29 — Selected stock quote time
The selected stock header displays only the quote time beside the price change. The accessible price description retains source and age details.

### 2026-12-29 — Stock details recovery candidate
Use the cached valuation status for both price and detail updates. During short retries retain valid partial values and show loading for missing fields. After a failed or partial detail response reduce the background polling ceiling from 30 to 12 for 65 seconds. Streaming stays active.

### 2026-12-29 — Watchlist candidate
New additions stop at 20. Preserve legacy lists up to 25. Quiet symbols qualify after at most 12 seconds and receive catch-up priority after 30 seconds, subject to remaining budget.

### 2026-12-29 — Shared Finnhub budget release
Per page, reserve estimated costs in a rolling minute before dispatch, including verification and three units per valuation. Stop background polling at 44 total units or 24 during recovery. Interactive searches stop at 53 and selected requests at 57. Other tabs and external traffic remain unmeasured.
