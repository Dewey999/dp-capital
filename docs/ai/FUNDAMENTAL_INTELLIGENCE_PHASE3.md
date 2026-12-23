# Fundamental Intelligence Phase 3 — Real-World Validation & Reliability

**Owner review only. No merge or deployment.** Production dashboard remains unchanged; baseline main 6b4936afe037306a63749a8d41d6a7283abc9e4b. Phase 2 review baseline 2a915c08c30373e5e0f4caa98a02ea2d2cf07981. No new API keys, subscriptions, AI calls, dependencies, Vault configuration or production infrastructure changes. No live dashboard sign-in, no owner credentials or holdout access. Preserve Shelf Lean V5.1.1.

## 1. Actual validation dataset and provenance

Owner ran read-only Cloud Shell collector with the existing legitimate SEC contact on the public API backend. The Vault function's ordinary environment lookup did not provide the contact; this is **not** evidence of missing contact on the public API. Public SEC requests are routed to dpCapitalV1Api, which supported the capture. No credential or contact value was shared.

- Main archive: 54/54 successful public SEC requests, 55 ZIP members including manifest, all file size/SHA-256/source/CIK verified without extracting arbitrary paths. Five complete actual CompanyFacts plus submissions datasets, latest XBRL instances and label linkbases, 15 original Form 4 XMLs, 5 Schedule 13G/13D XMLs, 10 recent Item 2.02 primary filings and four Q4 exhibits. Archive SHA-256 `9e211baf051453d05240174f5dc2d7344673ac937e08a56dced4ce764be172f4`; capture 2026-12-23T12:41:52Z.
- Supplement: 6/6 successful verified files, four actual Q4 primary 8-Ks and two earlier NVDA raw XBRL instances for corroboration; archive SHA-256 `ba1d4812531ed53859d6d76cc2c9435c83b052b664787ee5a2e9633488909b7f`. No credential data, no account data, no paid or AI calls. No 403/429.
- All four normalizer versions execute on identical captured facts/submissions with as-of restriction Dec 23 2026, code hashes recorded in comparison JSON. Original = exact archived legacy SEC adapter, not claimed byte-equal to latest serving code. Phase 1 and Phase 2 frozen; Phase 3 raw CompanyFacts base plus explicitly identified verified filing enrichment. Full 2027 holdout remains sealed.

## 2. Matched financial coverage (actual data, not estimated)

Nonmissing output cells across five issuers (maximum eight quarterly/five annual per issuer for candidate; original intentionally capped six quarterly; no implication every field should exist, especially short IPO history and banking ratios). Values must also pass accounting/source validation; more populated cells alone is not accuracy.

| Field | Original archived | Phase 1 | Phase 2 | Phase 3 core (CompanyFacts only) | Phase 3 actual filing enrichment |
|---|---:|---:|---:|---:|---:|
| Quarterly revenue | 28 | 36 | 36 | 36 | 36 |
| Quarterly net income | 28 | 35 | 35 | 35 | 35 |
| Quarterly diluted GAAP EPS | 28 | 28 | 28 | 28 | 32 |
| Quarterly FCF | 0 | 17 | 25 | 25 | 25 |
| Annual revenue / NI / diluted EPS, each | 0 | 20 | 20 | 20 | 20 |
| Annual FCF | 0 | 10 | 15 | 15 | 15 |
| TTM revenue / NI, each | 0 | 4 | 3 | 3 | 4 |
| TTM FCF | 0 | 2 | 3 | 3 | 3 |
| TTM gross margin | 0 | 2 | 1 | 2 | 3 |
| TTM operating margin | 0 | 3 | 2 | 2 | 3 |
| TTM net margin | 0 | 4 | 3 | 3 | 4 |
| TTM FCF margin | 0 | 2 | 2 | 2 | 3 |
| Cash / equivalents | 5 | 5 | 5 | 5 | 5 |
| Debt / net cash / debt-equity, each | 0 | 1 | 1 | 4 | 4 |
| Current ratio | 0 | 4 | 4 | 4 | 4 |

Latest reported result values cross-check against official issuer filings (USD billions, EPS USD per share). The actual base outputs matched all five. Q4 direct actual EPS in separate columns, not from historical annual EPS subtraction.

| Issuer | Period | Revenue (correct consolidated basis) | Net income | Diluted EPS | Quarter FCF | Last FY Q4 EPS recovered (as originally reported) |
|---|---|---:|---:|---:|---:|---:|
| [NVDA](https://www.sec.gov/Archives/edgar/data/1045810/000104581026000101/nvda-20261025.htm) | Oct 25 2026 | 115.844 | 65.287 | 2.70 | 43.832 | [1.76](https://www.sec.gov/Archives/edgar/data/1045810/000104581026000019/q4fy26pr.htm) |
| [SPCX](https://www.sec.gov/Archives/edgar/data/1181412/000162828026066880/spcx-20260930.htm) | Sep 30 2026 | 14.575 | 4.404 consolidated | 0.35 | -9.962 | N/A, no verified latest original public 10-K Q4 |
| [TSLA](https://www.sec.gov/Archives/edgar/data/1318605/000162828026066775/tsla-20260930.htm) | Sep 30 2026 | 28.046 | 0.787 attributable to common | 0.22 | 1.531 | [0.24](https://www.sec.gov/Archives/edgar/data/1318605/000162828026003837/exhibit991.htm), explicitly as reported; subsequent 10-K/A |
| [GOOGL](https://www.sec.gov/Archives/edgar/data/1652044/000165204426000084/goog-20260930.htm) | Sep 30 2026 | 127.577 | 26.468 consolidated | 2.12 | -9.065 | [2.82](https://www.sec.gov/Archives/edgar/data/1652044/000165204426000012/googexhibit991q42025.htm) |
| [SOFI](https://www.sec.gov/Archives/edgar/data/1818874/000181887426000070/sofi-20260930.htm) | Sep 30 2026 | 1.385099 GAAP net revenue | 0.240989 | 0.18 | N/A, bank basis | [0.13](https://www.sec.gov/Archives/edgar/data/1818874/000181887426000008/a2025q4earningsrelease.htm) |

**Q4 actual recovery implementation:** only when latest annual 10-K fiscal end matches missing diluted EPS in exact existing quarterly row, after completing core statements. Validate exact SEC subject CIK, original annual report and bounded Item 2.02 candidate, same SEC accession Exhibit 99.1 unique link, exact quarter and explicit GAAP diluted EPS. Four actual Q4 primary/exhibit pairs validated; two cold requests each, zero warm on cached replay. No ticker hardcoding in runtime. Up to two primary/exhibit candidate pairs, no redirect, no automatic retry on transport failure; ambiguous amendment/period/source withheld. No overwrite of existing direct EPS, no new YoY inference or forward estimate, no change to quantitative engine. Chart tooltip links exact SEC earnings exhibit. TSLA later 10-K/A recorded as original-as-reported/not adjusted for restatements; SPCX missing valid annual source, no request. Raw CompanyFacts alone still lacks the four Q4 EPS cells.

**Accounting correctness:** original and Phase 1 SOFI returned partial contract revenue $163.396M instead of consolidated reported net revenue $1.385099B. Phase 2/3 correct net interest + noninterest income; do not use industrial FCF/current ratio for a bank. Phase 3 Alphabet gross margin 60.8574% calculated from same-filing consolidated revenue and cost of revenue; explicit debt evidence added for SPCX $38.844B (debt and finance leases), Alphabet $126.118B current+noncurrent long-term debt with explicit zero commercial paper, SOFI $3.862925B excluding customer deposits; NVDA $32.371B. TSLA generic debt tags still ambiguous: no incorrect sum, N/A. Negative values retained when meaningful. Source provenance includes accounting basis and dates. Fiscal period and corporate-action comparability safeguards; no historical actual substitution for forward estimates.

**NVDA TTM precision resolved from actual official source.** CompanyFacts omit decimals, and summed reported quarters differ from cumulative FY+YTD−prior-YTD by $1M on revenue, income and profit tags. Phase 2 withheld these fields rather than assume tolerance. Phase 3 conditional generic reconciliation uses only two actual official consolidated XBRL instances (prior 10-K and latest 10-Q) if an existing withheld conflict qualifies. It matches every three cumulative operand fact values, tag, accession, period, USD dimensionless context and issuer to CompanyFacts exactly, and requires explicit declared decimals. The observed $1M discrepancy is within the independently supported ±$1.5M interval from three cumulative operands alone; no inferred precision for the quarter sum. Cumulative calculation revenue $361.808B, NI $226.257B, gross profit $271.069B, operating profit $239.090B; FCF unchanged $148.723B. TTM margins 74.9207%, 66.0820%, 62.5351%, 41.1055%. Provenance records raw instance SHA, exact operand, precision, reconciliation difference and declared interval. No extra instance fetch on other four issuers, no ticker hardcodes, no overwrite of covered values, and unsafe/ambiguous/excess mismatch remains N/A. This resolves the prior Phase 2 TTM coverage regression from actual sources. Source filing requests only on qualified optional core loads and never normal startup.

## 3. Actual segment, ownership and earnings validation

| Issuer | Phase 2 segments | Phase 3 complete business segments | Reported segment subtotal | Reported reconciliation | Consolidated |
|---|---:|---:|---:|---:|---:|
| NVDA | 2 correct | 2 | $115.844B | none | $115.844B |
| SPCX | 3 correct | 3 | $14.575B | none | $14.575B |
| TSLA | 2 correct | 2 | $28.046B | none | $28.046B |
| GOOGL | 0 | 3 | $127.383B | +$194M hedging gains | $127.577B |
| SOFI | 2 **incorrect**, partial contract revenue | 3 | $1.433808B net revenue | -$48.709M Corporate/Other | $1.385099B |
Complete and accurate segment coverage 3/5 -> 5/5 with actual XML and actual label linkbases; no issuer-specific rules. Positive arcs denominator = reportable segment subtotal, signed reconciling items only separately, negative actual reportable segment values use signed table instead of invalid donut. No residual balancing plugs.

Latest three *original* sampled Form 4 filings per company: NVDA 5, SPCX 17, TSLA 8, GOOGL 12, SOFI 14 = **56 actual transaction rows in 15 verified original filings** (not unique people or additive shares or net proceeds). Phase 2 41 rows; SPCX improvement avoids consuming quota with unrelated amendment while conservatively withholding possibly superseded originals. Paired derivative disposal and common-stock acquisition can represent two rows of the same exercise. UI distinguishes security, acquisition/disposal and derivative units, original/reporting dates, filing links, footnotes and filing-level Rule 10b5-1. A sale code can refer to private/open-market; grants, options exercises and tax withholding not labeled purchases/sales. No aggregate buying/selling signal inferred.

Four actual recent subject-verified Schedule 13G reports: SPCX 5.5% as filed, TSLA 4.96%, GOOGL 7.48%, SOFI 5.34%; scoped to the disclosed class, filing dates and conversion rights as reported. NVDA latest captured Schedule 13G concerns another issuer and was correctly rejected. Institutional/insider aggregate percentages and position changes remain N/A; SEC 13F manager-reporting universe is partial and delayed, cannot support a reliable total with current data. Beneficial ownership class disclosures do not imply broad institutional/insider holdings.

Nine actual historical completed earnings release dates validated from actual Item 2.02 primary text; no use of SEC acceptance timestamp as release timing. Latest TSLA October delivery-only report withheld. Date verification does not mean hour verified. On explicit check, existing Finnhub calendar must match actual ticker/date/actual result and BMO/AMC; source clearly marked provider-reported, not independently verified; existing Alpaca completed-session route for price reactions. Independent reference replays validate NVDA actual dated AMC case -2.8946%, -19.2525%, -0.0515% and SOFI actual dated BMO case +13.4163%, +21.7842%, +14.7994% at 1/3/5 sessions using public issuer close data, not authenticated Alpaca. TSLA actual announcement time corroborated separately; exact official closing sequence unavailable. No reference claims for SPCX/GOOGL timing. No live provider credential or entitlement access. See detailed PROVIDER-VALIDATION-PHASE3.md.

Finnhub existing BYOK valuations: cache scope/ticker/source/freshness and positive denominators verified; forward P/E uses matching non-stale quote / four consecutive future fiscal-quarter mean consensus EPS when entitled. Negative earnings/unknown data -> N/A. Quarter-EPS sums from actual reported statements provide reasonableness checks (NVDA $9.31 and SOFI $0.55 on four recent GAAP diluted quarters, not exact provider computation; see provider review). No verified current forward P/E values or authenticated consensus/actual quote API during review. Analyst estimates must never be management guidance or historical GAAP actuals. Finnhub premium net income estimates not assumed available. Tesla issuer-published historical consensus useful as separate source evidence, not current universal estimates.

## 4. Actual request and latency evidence

54 actual HTTP observations via owner's Cloud Shell, no denials; median 153.09ms, empirical p95 510.91ms, max 694.84ms. CompanyFacts per issuer measured 98.27–331.09ms; submissions 43.93–96.34ms. Additional six actual supplement HTTP observations 133.89–339.50ms. These are source downloads, excluding explicit fair-access sleep and hosted app auth, cold starts, queuing, runtime and browser transport. They **are not hosted popup latency**.

| Issuer | CompanyFacts ms | Submissions ms | Captured per-issuer total HTTP ms (all public sources; excludes pacing) |
|---|---:|---:|---:|
| NVDA | 331.09 | 89.97 | 2062.38 |
| SPCX | 98.27 | 43.93 | 2037.18 |
| TSLA | 305.83 | 96.34 | 2400.56 |
| GOOGL | 236.98 | 78.44 | 2403.88 |
| SOFI | 219.94 | 88.69 | 2224.27 |

Actual captured-byte filing replay medians (7 repetitions, offline): NVDA 54.28ms, SPCX 77.43ms, TSLA 56.98ms, GOOGL 113.21ms, SOFI 152.66ms. Integrated final archive-version source replay installs all new modules into isolated copies of both archived service variants; exact legacy summary 10/10, warm exact compact results across two mock UIDs, zero extra warm fetches. Main core offline actual-byte processing after prior legacy request ranged 2.12–109.54ms; filing 75.92–338.48ms; warm both 0.347–2.589ms. These are offline route-function timings with stubbed capture transport, not hosted API. NVDA conditional precision uses two extra source XML requests and four issuer Q4 EPS recoveries use two source requests each; exact latest instance may also be fetched separately for filing dimensions rather than retaining raw facts. Additional bounded cold requests after legacy: NVDA 13, SPCX 9, others 11; zero warm. Existing SEC code legacy/expanded sharing corrected for actual archived market cache signature mismatch (one service lacked cache_if). Legacy market/quantitative code not changed.

Synthetic single-flight test 12 simultaneous same-key loads → 1, 5 repetitions, bounded public cache only (128 items, 8 MiB encoded, 2 MiB per item; no raw persisted). Warm microbenchmark 2,000 same-payload reads p50 663.5→252.4 μs, p95 778.3→297.3 μs; local synthetic only, main service concurrency1 reduces simultaneous within-instance benefit. No background retry. Explicit popup activation only; core first, then filing details to avoid self-contention, rendering immediately when core ready; independent failure and user manual retry only of failed sections. Account scope/generation/ticker guards, stale and future quote withheld for calculated valuation, abort when changed and bounded request timeouts. No additional network requests on ordinary startup.

Linux Chromium offline mocked startup 10 paired alternating runs (Phase 2 vs Phase 3): median 169.90 → 169.15 ms; auth-to-Vault 3.20→3.20 ms; no journal hidden renders and identical summary. Not statistically demonstrated global speed improvement or live non-regression. Native Edge and macOS Safari unavailable here. All offline desktop/mobile light/dark previews use actual verified captured SEC response replay including source-confirmed NVDA TTM and Q4 earnings; not live provider quotes/estimates. 150/150 original JS unit tests, 81/81 Python tests (including actual captured data, cache/governor, strict accounting and filing safeguards, and uninstalled prototypes), existing dashboard mock smoke and expanded popup offline tests passed. Legacy serving source versions were archived code with runtime dependencies stubbed; current revision metadata confirmed, exact current source body still needs verification. Synthetic tests additionally verify failing/partial route, date switching, brief cache isolation, invalid totals and negative segments, source evidence and Q4 overlay only exact missing value.

## 5. Shared SEC rate-limit investigation

Official [SEC fair-access resources](https://www.sec.gov/about/developer-resources) apply the ten requests/sec across machines. [Cloud Run](https://cloud.google.com/run/docs/configuring/max-instances-limits) documents temporary exceedance during scaling/rollout. Owner verified read-only actual service metadata Dec 23:

| Service | Active serving revision | max instances | request concurrency/instance | timeout |
|---|---|---:|---:|---:|
| dpCapitalV1Api | dpcapitalv1api-00034-vuz | 3 | 1 | 300s |
| dpCapitalVaultPilot | dpcapitalvaultpilot-00015-zob | 1 | 4 | 300s |

A unified local, serial SEC request governor waits at least 0.5s **after** response completion, 5s acquire wait, minimum 10-minute local pause on SEC 403/429 (or longer Retry-After), no automatic retry or redirect. For one process per instance, no rollover/surge/other jobs and all producers subject to governor, nominal maximum six starts/sec from three Main instances, eight combined if Vault also used SEC. Neither instance cap nor request concurrency proves a hard cross-instance rate bound or number of worker processes. The public SEC route uses Main, no saved user credentials or Vault changes. No production scaling/IAM/secret settings changed. Proposed durable shared single-flight gate prototype is uninstalled and has no configured store, billing assumption or hard global claim. Prevent rollover/other SEC producers from bypassing any shared governor. Global rate budget and current source/revision compatibility must be reviewed before approved hosting; do not introduce a paid datastore or new mandatory user key.

## 6. Release recommendation and remaining checks

**WAIT for owner-only hosted validation and cross-instance rate assurance**, despite demonstrated substantial completeness improvements. The current production dashboard is satisfactory and unchanged. Existing live Finnhub/Alpaca account-specific entitlement, consensus/P/E values, historical reaction runtime, hosted cold/warm popup request counts/latency, exact currently serving source files, native Edge and Safari and cost/resource pressure remain unverified. No hard global rate guarantee from local-only design. No production approval requested or granted.

Use the existing account in a separately approved owner-only preview; never expose keys or request new ones or paid subscriptions. Manual owner checklist in provider review; no install or new provider registration. No live-dashboard sign-in by the Dot. Maintain rollback checkpoint (current live main and actual backend serving revisions), verify source hashes and normal workflow before any explicit future release. Keep V5.1.1 source/engine data, Historical Validation, Journal, Account Vault, providers, Advanced Research and holdout unchanged. Private evidence archive contains comparisons, source provenance and previews; raw owner-supplied public captures retained privately by owner, not published to GitHub.
