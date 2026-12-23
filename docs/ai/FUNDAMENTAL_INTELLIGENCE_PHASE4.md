# Fundamental Intelligence — Phase 4 owner review
**Status: isolated review candidate; not approved for deployment.** 2026-12-23. Production starting reference: `6b4936afe037306a63749a8d41d6a7283abc9e4b`; Phase 3 parent: `601a19f718f0cf340d485ee63e48f0d366225895`. The production dashboard, backend, Vault, credentials and 2027 holdout were not accessed or modified. No new required key, subscription, AI call, external Python package or paid request.

## Executive findings

155 successful official public SEC documents, one confirmed 404 (MSFT guessed label linkbase; recovered via its same-accession embedded schema). Thirteen current issuers across technology, autos, financials, energy, retail, healthcare and recently listed issuers; one XOM predecessor excluded, not silently stitched. All 39 independently inspected latest-quarter revenue, net income and diluted EPS values matched filing-instance values. Five original companies retained. Actual verified filing replays displayed all thirteen in desktop/mobile light/dark themes. Offline; price, valuation based on live price, estimates and price reactions intentionally unavailable. No illustrative values are substituted.

Key corrections:
- Costco fiscal-year/quarter boundaries: 16-week Q4 ending Aug 30, 2026, reported revenue $95.723B, net income $2.998B, exhibit-reported diluted EPS $6.75 ($5.87 comparable prior fiscal Q4); no annual-minus-quarter EPS. Recover TTM revenue $311.614B, net income $9.739B, FCF $9.466B. Gross margin uses consolidated merchandise cost basis, not issuer net-sales merchandise-margin KPI.
- Tesla consolidated reported debt **including finance leases** $9.523B, cash $17.853B, equity $89.289B, calculated net cash $8.330B and D/E 0.10665; same filing/date/units, explicit components and source. Debt excluding finance leases not inferred. MSFT and Costco partial long-term debt shown separately, never treated as total.
- Bank net revenue and insurer consolidated revenue are explicitly different from industrial contract revenue; no fabricated gross margin. Retain audited signed reconciliation and managed basis for JPM; handle eliminations and negative segment amounts without misleading donut percentages.
- Exact issuer identity, filed/date/accession evidence, bounded fallback, comparable fiscal periods and split-aware same-source reported EPS; loss/zero-base YoY expressed as absolute change rather than misleading percentage.

## Matched CompanyFacts field counts
Same 13 current issuers, same captures, same as-of date, same maximum displayed histories. Counts are populated slots, not assertions of perfect correctness. Original means archived existing parser; serving source and provider entitlements not independently re-exported. Phases 1–4 base normalizer only; Phase 4 exhibit and health supplements separate below.

| Field | Original | P1 | P2 | P3 | P4 |
|---|---:|---:|---:|---:|---:|
| Quarterly revenue | 74 | 96 | 96 | 96 | 96 |
| Quarterly net income | 74 | 94 | 95 | 95 | 95 |
| Quarterly diluted EPS | 74 | 76 | 76 | 76 | 74 |
| Quarterly FCF | 0 | 67 | 75 | 75 | 75 |
| Annual revenue | 0 | 54 | 54 | 54 | 54 |
| Annual net income | 0 | 54 | 54 | 54 | 54 |
| Annual EPS | 0 | 54 | 54 | 54 | 54 |
| Annual FCF | 0 | 39 | 44 | 44 | 44 |
| TTM revenue | 0 | 10 | 9 | 9 | 10 |
| TTM net income | 0 | 9 | 10 | 10 | 10 |
| TTM FCF | 0 | 7 | 9 | 9 | 9 |
| Gross margin | 0 | 4 | 3 | 6 | 6 |
| Operating margin | 0 | 7 | 6 | 6 | 7 |
| Net margin | 0 | 9 | 9 | 9 | 10 |
| FCF margin | 0 | 7 | 7 | 7 | 8 |
| Cash | 13 | 12 | 12 | 12 | 12 |
| Debt | 0 | 2 | 2 | 7 | 7 |
| Net cash | 0 | 2 | 2 | 6 | 6 |
| Current ratio | 0 | 11 | 11 | 11 | 11 |
| Debt/equity | 0 | 1 | 1 | 6 | 6 |

The two base EPS slot losses reflect corrected Costco Q4 coverage displacing older slots, not a loss of a same-period known EPS. Verified original releases for NVDA, TSLA, GOOGL, SOFI, Costco supply up to ten exact missing quarter slots (current/prior same-release evidence); final integrated EPS **84/96**, versus 74/96 raw Phase 4. Original V5.1.1 frontend has no expanded financial charts; do not attribute missing provider data to frontend without matched live entitlements. Tesla supplemental evidence adds one debt/net cash/D:E slot. Cash and other withheld totals reflect safer accounting definitions, not pressure to maximize coverage. Financial industry cash metrics are not interchangeable with industrial cash flow.

Phase 3 NVDA precision-reconciled TTM preserved ($361.808B revenue, $226.257B net income, $148.723B FCF); base table is deliberately CompanyFacts-only, actual integrated results may be richer. SPCX and XOM current registrant complete TTM unavailable: no predecessor stitching. Reported, calculated and forward consensus remain separate.

## Filing data
Original five companies: 5/5 verified segment charts, 56 Form 4 transactions, 4 class-specific beneficial disclosures, 9 earnings dates. In the additional eight current issuers, P2/P3 chart coverage 2/8; P4 7/8 plus verified RDDT one-reportable-segment structure (no invented allocation). Combined 12/13 verified charts, 91 Form 4 records, 10 beneficial disclosures, 23 release dates. These are captured records, not comprehensive coverage of all historical transactions. Distinguish purchase/sale (open market or private), grants, exercises and derivatives; ownership percentage is class-specific, dated, and not aggregate institutional ownership.

13F audit-only parser: McIlrath & Eck actual filing matched header, 27,331 NVDA shares, $6,241,753 reported value; VY SPCX table withheld from accepted outputs because its total differs from the header by $1. No global position denominator, full historical holdings universe or ownership completeness established; the prototype is not a production route. Separate 13F evidence and official filing URLs are included in private review. No automatic downloading of the full quarterly SEC bulk archive.

## Architecture / request paths
```
dashboard (existing auth / BYOK) ── normal startup: unchanged
  └─ open Fundamental Intelligence popup (selected symbol)
       ├─ existing quote/earnings/Finnhub endpoint (existing credentials, on demand)
       ├─ new SEC fundamentals route ─┐
       └─ new SEC filing detail route ─┴─ public local cache, single-flight,
            exact issuer+period checks, SEC directory + filings, official sources
             └─ OPTIONAL reviewed RTDB durable global permit (not installed)
  └─ explicit reaction request → existing daily history / Alpaca path
Shelf Lean engine, worker, input schema and Historical Validation: unchanged
```
Independent sections, progressive rendering, result gate on current ticker and generation, cache invalidation on exact identity errors, no stale substitution. Chart/DOM reuse avoids duplicate rerender on detail arrival. Existing provider/credential routes preserved. All new computational work on explicit popup open or user-requested historical reactions. Source links no additional network until clicked. No production DuckDB, OpenBB, EdgarTools or AI dependency. Standard-library parses official SEC. Optional RTDB uses already existing Firebase Admin dependency only. Provider pricing and entitlements checked against official documentation, not live owner keys.

## Shared rate limiting
Main owner-confirmed configuration: three instances, concurrency one, 300s timeout; Vault one instance, concurrency four, 300s. Current per-process 0.5s spacing is not a global guarantee. Optional implementation serializes all participating SEC requests via durable shared RTDB permit, waits 250ms after response closure; at most four starts per moving second across participants. Pauses on HTTP403/429 or uncertainty, no local fallback or automatic lease expiry; denied/ambiguous commit or worker death requires explicit verified operator recovery. Tested with local cross-process atomic stand-in, not a deployed RTDB. Do not equate HTTP timeout with terminating worker. Global enforcement requires verified all producers, Firebase rules/IAM/ADC, quota/cost, safe drain and owner-approved cutover. No provisioning, policy change, DB writes or cloud modification performed. See optional gate and security plan; **deployment blocker remains**. Existing local reliability stays unchanged except cache invalidation safety.

## Measured efficiency (not production timings)
155 successful captured SEC network responses median 154.15ms; empirical nearest-rank p95 about 0.647s, max 1.874s (request elapsed, excluding capture pacing). One attributed 404. No SEC denial/rate-limit in capture; not a concurrency proof. Base local normalization medians across issuers (five repeats per issuer, not a paired significance claim): original 5.26ms, P1 6.32ms, P2 7.17ms, P3 7.97ms, P4 8.85ms. Cost concentrated on opened popup, not startup.
- Archived Main integrated fixture replay: median core 49.12ms, filing 126.53ms, warm combined 0.72ms. Vault corresponding 52.63 / 120.47 / 0.87ms. 132 cold captured-file lookups across 13 on each route adapter after legacy verification, **zero** additional warm lookups, all 26 warm responses exactly equal. This is offline file replay, not network requests or hosted popup latency. Captured network requests and local parser times cannot be added as a hosted benchmark.
- Linux headless Chromium 10 alternating fresh pairs, mock auth and 2,000 Journal trades: startup p50 168.65→165.55ms; auth-to-Vault 2.9→3.1ms; hidden render 0→0; Journal render 1.85→1.95ms. Descriptive only; no statistically established non-regression or performance gain. No new startup fundamentals calls. No native Edge/Safari or live provider latency.
- Shared gate spacing synthetic six operations 3.311→1.803s; not hosted transport overhead; no production activation.

## Verification/release criteria
- 150/150 existing JS unit tests; **137/137 Python integration and accounting tests (zero skips)**, including real capture fixtures and independent multi-process simulation. All 13 charts/popups replayed light/dark desktop/mobile with no overflow; actual SEC on-disk payloads, no actual market quotes. Linux Chromium, not native Edge or Safari.
- Independent 29 runtime-file audit: 26 exact including engine/worker; only index, CSS, Market Intelligence JS differ from production, FI-local. Exact 270/270 direct cases (84 accepted, 54 fallback, 132 rejected), 36/36 Worker cold/cached calls. Engine build check passes; no holdout access. Quantitative evidence synthetic/public replay, not a live signed-in trading test.
- Both archived service legacy summaries identical for 13/13 (26/26 total); all additions isolated. No deployed production source authority or live Finnhub/Alpaca entitlements revalidated.
- Review-only branch; no merge/deploy. No additional credentials or subscription. Existing provider account limits, quotes, P/E & forward P/E, actual upcoming estimates and historical reactions await owner-only approved validation; absent values N/A. Official date/time corroboration for NVDA/SOFI/TSLA, not proven across all issuers; no time inferred from filing acceptance. See provider review.
- Remaining costs: no mandatory additional API bill or new infrastructure in base; standard Cloud Functions/Run and existing database usage costs contingent on popup volume. Optional shared gate introduces existing Firebase RTDB bandwidth/operation traffic (~one acquire/one release successful transaction plus retries/reads), actual quota/cost unknown; obtain safe estimate before activation. IAP owner-only hosted review may incur existing-project operation costs; no provisioning authorized.

**Recommendation: continue owner review; no production deployment yet.** Secure owner-run hosted validation plan is included separately: owner-only IAP plus UID, existing BYOK, read-only/disabled mutation, no AI, exact baseline/revisions/hash, paired Edge/Safari cold/warm timings, native chart/quotes/watchlist, provider entitlement, financial source checks and rollback. Preview service is separate, remove only approved preview resources after validation. Rollback plan re-pin immediate production commit and exact serving source/revisions if authorized rollout occurs; current Phase 4 has deployed nothing to roll back. User need not obtain new keys or install local software. If security/ownership/consensus data cannot be verified, retain N/A; no claim of coverage for unavailable values.

## Evidence and reproduction
Private package contains source, exact historical frozen adapters and archived allowlisted backend modules, per-issuer field-level matrix, official-source hashes/values, test logs, preview captures, optional gate docs/tests and read-only validation scripts. Owner-supplied public capture ZIPs are required for actual replay and are not redistributed; the six originals remain in owner's possession. Review reports and code contain no tokens, account data, credential values or raw personal holdings. Dates/values are from captured official documents, not current live quotes. Refer to package README for exact reproduction commands.

Independent additional smoke: mock Account Vault, Journal Notes and Google Login pass. Existing Calendar browser fixture timed out on both baseline and review build because the installed Playwright interpreted its numeric fixed-clock argument as an invalid date. Supplemental **test-only** ISO UTC clock reproduction passed the original Calendar assertions on both builds; original production Calendar sources are byte-identical and existing unit tests pass. No Calendar source modifications or weakened assertions.
