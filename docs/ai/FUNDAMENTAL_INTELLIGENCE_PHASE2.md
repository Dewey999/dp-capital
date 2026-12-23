# Fundamental Intelligence — Phase 2 review (2026-12-23)

**Decision: WAIT for full real-provider verification.** Isolated implementation is ready for review, not production promotion. No new credentials, subscriptions, AI calls, packages, or Vault changes. No merge, deployment, dashboard login, cloud writes or holdout access. Shelf Lean V5.1.1 source and generated artifacts are unchanged. Production baseline is 6b4936afe037306a63749a8d41d6a7283abc9e4b; Phase 1 review commit f8e275c1df6b08e93c190acc03eb8a6d44056207.

## What is implemented

- Independent SEC statements and filing-detail routes; both use existing SEC contact/transport/rate limiter; shared bounded compact submissions cache. Separate progress/error states, per-section account/generation/symbol cache and one inflight request per section. Core financials render even if filing details are slower or fail. Retry is explicit, failed sections not reused, previously successful section reused. No automatic retries, no startup-expanded requests, no credentials in SEC payloads. Core and filing lookups are only on explicit full fundamentals activation/manual popup reopen, as in Phase 1; no new network traffic on normal startup.
- Q4 FY-minus-nine-month recovery where exact dates, units, source concept and facts agree. EPS never subtracted. TTM four contiguous comparable quarters or reported FY + YTD - comparable prior YTD. When different paths disagree beyond explicitly declared source rounding precision (or precision isn't known), withhold the metric; actual CompanyFacts may not include precision. Reported and calculated data are marked; fiscal period, date, source URLs and underlying accessions preserved. FY2026 NVDA Q4 revenue and net income recovered exactly; [issuer's official SEC earnings release](https://www.sec.gov/Archives/edgar/data/1045810/000104581026000019/q4fy26pr.htm) confirms $68.127B and $42.960B. The release also reports GAAP diluted EPS $1.76, but the normalized source fixture has no direct tagged Q4 EPS; leave N/A in the automatic route. No handwired issuer-specific values in production code.
- Company-specific accounting: TSLA total revenue not partial revenue from contracts; SOFI net interest plus noninterest income, not ASC606 contract revenue subset. FCF from operating cash flow net of comparable reported capex, including productive asset purchases if so reported. Withhold inappropriate lender-industrial comparisons and missing denominator ratios. Forward P/E only when the existing Finnhub cache supplies positive four-consecutive-quarter consensus EPS and same-ticker price. No fresh Finnhub valuation request added, no price or ratio inferred from unverified data.
- Filing-level instance XML and authoritative label-linkbase extraction: latest verified quarterly business segments, annual exact period fallback; rejects incomplete, negative, overlapping or unreconciled dimensions. Form 4 sample of up to three recent original filings: purchases/sales may be private or open market, grants, taxes, exercises and derivatives separately identified; file and transaction dates; amounts are reported shares times reported price, not net proceeds. Amendments and proxy/beneficial ownership filing links are not aggregated into broad percentages.
- Verified historical SEC Item 2.02 release date only when text corroborates completed results, not filing timestamp; when issuer timing absent, explicit historical reaction button may query one existing Finnhub calendar date, accepts exactly matching dated historical result with before-open/after-close timing, labeled provider-reported (not issuer-verified) and requests existing Alpaca completed-session reactions. Missing timing/entitlement -> N/A, no automatic search/retry. Historical EPS comparison chart only when consensus exists, avoiding redundant GAAP chart.
- Clickable SEC provenance links for TTM, selected chart periods, margins/health and segments; compact limitations disclosure. Updated real-value NVDA offline replay and synthetic desktop/mobile light/dark previews. The replay is a dated research artifact, not live app or an estimated quote.

## Five issuer official-value cross-check

All five current reported filings were independently reviewed. Units USD billions unless EPS. Values are **reported source observations**, not live backend output. No production Finnhub or SEC credentials were accessed. No fabricated unavailable data.

| Symbol | Period | Latest reported revenue | Net income basis | Diluted EPS | Segment evidence | Actual candidate extraction |
|---|---|---:|---:|---:|---|---|
| [NVDA](https://www.sec.gov/Archives/edgar/data/1045810/000104581026000101/nvda-20261025.htm) | 2026-10-25 | 115.844 | 65.287 | 2.70 | Compute & Networking 105.970; Graphics 9.874 | Latest raw XBRL + prior published facts offline; actual segment raw instance parsed with manually corroborated labels |
| [SPCX](https://www.sec.gov/Archives/edgar/data/1181412/000162828026066880/spcx-20260930.htm) | 2026-09-30 | 14.575 | 4.404 consolidated | 0.35 | Space 1.767; Connectivity 5.248; SI 7.560 | Official filing crosscheck; full payload not admitted |
| [TSLA](https://www.sec.gov/Archives/edgar/data/1318605/000162828026066775/tsla-20260930.htm) | 2026-09-30 | 28.046 | 0.787 attributable to common | N/A (not independently transcribed) | Automotive/services 25.165; energy 2.881 | Official filing crosscheck; full payload not admitted |
| [GOOGL](https://www.sec.gov/Archives/edgar/data/1652044/000165204426000084/goog-20260930.htm) | 2026-09-30 | 127.577 | 26.468 consolidated (26.170 after preferred dividends) | 2.12 | Services 96.302; Cloud 30.709; Other Bets 0.372; 0.194 hedging reconciliation is not a segment | Official filing crosscheck; full payload not admitted |
| [SOFI](https://www.sec.gov/Archives/edgar/data/1818874/000181887426000070/sofi-20260930.htm) | 2026-09-30 | 1.385099 GAAP net revenue | 0.240989 | 0.18 | Lending 0.821345; Technology Platform 0.087368; Financial Services 0.525095; corporate/other -0.048709 | Official filing crosscheck; full payload not admitted |

### Field-level comparison: same NVDA source-derived fixture

The exact archived legacy SEC parser was executed against the same CompanyFacts-shaped bounded input as Phase 2. Latest instance XML is actual SEC XBRL; earlier observations manually mapped from published statements; **not** a complete live CompanyFacts download. Counts are actual nonmissing reported/derived cells; not coverage percentages.

| Field | Old adapter | Phase 2 |
|---|---:|---:|
| Quarterly revenue | 5 | 6 |
| Quarterly net income | 5 | 6 |
| Quarterly diluted EPS | 4 | 4 |
| Quarterly FCF | 0 | 6 |
| Annual revenue | 0 | 3 |
| Annual net income | 0 | 3 |
| Annual diluted EPS | 0 | 3 |
| Annual FCF | 0 | 3 |
| TTM revenue / net income / FCF (each) | 0 | 1 |
| TTM gross / operating / net / FCF margin (each) | 0 | 1 |
| Latest cash | 1 | 1 |
| Total debt / net cash / current ratio / debt-equity (each) | 0 | 1 |
| Business segments | 0 | 2 (separate actual raw XBRL fixture) |
| Actual insider transaction values | Not measured | Not measured |
| Institutional / insider aggregate ownership | Not measured | Not available in SEC-only candidate |
| P/E, forward P/E, consensus estimates, reaction returns | Not measured | Not measured; existing provider entitlement/live quote needed |

Full before-and-after field coverage for SPCX, TSLA, GOOGL and SOFI is **unmeasured, not zero**. CompanyFacts public search provided partial headers/truncations for four tickers and could not retrieve GOOGL. Full payload retrieval requires existing valid SEC service contact, not available in this environment; actual production source/revisions also require verification. No invented contact or new keys. Public SEC report access alone does not validate parsing every field. Latest NVDA TTM values in source-derived replay: revenue 361.808B, net income 226.257B, FCF 148.723B (158.863B OCF less 10.140B productive-asset purchases); cash 29.089B, debt 32.371B, net debt 3.282B, current ratio 4.0837, debt-equity 0.12139. Rounding explicitly disclosed and unknown precision conflicts withheld.

## Provider and dependency decisions

| Source | Use | Limitations |
|---|---|---|
| Existing SEC CompanyFacts | Consolidated statements and cash-flow/health facts | Missing tags and precision; no dimensional business facts; verify reporting basis |
| SEC submissions + official filing XBRL/XML | Segments, document links, Form 4, corroborated historical earnings date | Coverage varies by filing presentation; latest sample not exhaustive; no broad ownership inferred |
| Existing Finnhub | Current quote/market cap/P/E, earnings/calendar/consensus as entitled | Calendar EPS/revenue often adjusted/non-GAAP; net-income estimate premium endpoint not assumed available; estimates distinct from reported SEC actuals. Historical calendar access depends on plan |
| Existing Alpaca | Explicit earnings price-reaction returns, matching completed sessions | Requires existing user connection and verified/matched timing, no extra key |
| EdgarTools / OpenBB | Evaluation only | No demonstrated incremental coverage with fewer dependencies. No installation, credentials or subscription |
| SEC Schedule 13D/G | Link disclosed beneficial ownership filings where available | Class-specific, historical, amendments; parser prototype in review only, not wired or live-verified. Do not aggregate into institutional ownership |
| 13F | No new integration | Manager-reported only, reporting threshold, up to 45-day lag, duplicated/shared discretion; need verified holder universe. No aggregate or position-change claim |

Open-source standard library implementation adds zero runtime package dependencies. DuckDB absent. No external AI calls. SEC request ceiling currently process-local, not proven across autoscaled service instances. Do not enable candidate until resource and shared cross-instance SEC rate budget are verified. SEC source is public factual data; existing provider terms and entitlements must be respected; no public redistribution of user-key data.

## Validation and measured performance

- 150/150 JavaScript unit tests; engine build exact check. Existing offline dashboard/mock auth/navigation/Worker/structural-strikes smoke and extended Fundamental popup suite passed. 35/35 Python tests with supplied actual raw NVDA instance and archived backend sources (tests skip explicitly if those inputs absent). Includes 7 isolated unwired earnings/beneficial ownership prototype tests. Archived API dispatcher exercised with boundary stubs; both new routes, warm shared submissions, unauthenticated/cross-origin rejection; no production auth or endpoint latency claim.
- 10 alternating Linux Chromium mocked startup pairs, 2,000 synthetic journal rows: startup median 168.65 -> 166.60 ms, auth-to-Vault 2.85 -> 3.00 ms, hidden renders 0 -> 0. No causal gain or non-regression guarantee; no additional startup expanded calls; exact engine source preserved. Mock popup shows independent core/filing arrival, no extra request on cached reopen, one retry of only failed section, credential-scope clearing, historical reaction only explicitly on clicked control. Edge and native macOS Safari not tested.
- Actual one public NVDA XBRL download observed ~3.8 seconds wall time, 1,457,535 bytes; SHA-256 cad3f6dd58ef878402eef8e2211918f1e220dc0854025aed0b03c063e48f5754. Actual offline raw instance segment extraction/start discovery ~46.5 ms CPU, with manually corroborated labels; external label-linkbase endpoint not independently fetched. Normalizer same-input 50 replays: Phase 1 p50 0.373ms/p95 1.040ms, Phase 2 p50 0.590ms/p95 0.750ms; noise, no endpoint speed claim. Hosted cold data and real end-to-end user popup loading remain unknown. No source-derived rows stored in runtime UI code, only isolated review replay.
- New endpoint footprint is optional; up to two core SEC JSON requests, one shared submissions JSON, two segment XMLs, three recent Form4 XMLs, one latest Item 2.02 filing, plus directory miss. Only compact rendered results cached, no raw shared CompanyFacts cache. Existing legacy earnings request preserved; simultaneous legacy requests may duplicate raw facts. Explicit UI request cache 15 min, server compact public cache 30 min. No extra AI requests or recurring cost from provider subscriptions. Cloud CPU/network costs not measured; actual usage billing must be checked before deployment.

## Owner-only next validation, not deployment

`integrations/fundamental/validate_public_sec.py` performs read-only five-issuer SEC comparison with existing valid `DP_CAPITAL_SEC_CONTACT` environment, freshly exported/verified serving `edgar.py`, no extra keys, installs, credential export or dashboard login. It reports compact fields/provenance, actual sequential HTTP durations and before/after per-field counts. Stops on SEC 403/429, no retries. It has been syntax/help checked only; not executed on the live contact. The actual cloud authentication, provider network/API data, P/E/consensus verification, ownership coverage and native Edge/Safari are still release gates. A local script cannot establish hosted live latency without actual hosted staging. Do not deploy without explicit owner approval and validated serving source. Rollback checkpoint remains frozen main baseline; if later backend release approved, preserve exact serving revisions and source hashes, roll back both frontend/backend independently if necessary.

Test-only beneficial ownership/earnings helpers are explicitly not installed into production by the route installers. No additional mandatory API keys or subscriptions.
