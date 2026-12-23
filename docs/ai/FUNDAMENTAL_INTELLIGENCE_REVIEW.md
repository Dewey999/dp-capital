# DP Capital | Fundamental Intelligence — isolated review

**Review verdict: candidate ready for source/UI review; not qualified for production release.** No deployment or production modification. Production baseline `6b4936afe037306a63749a8d41d6a7283abc9e4b`. The current serving backend is outside this repository; the audit used archived owner-exported source and public issuer filings, NOT authenticated live responses. This is why actual before/after provider coverage remains unmeasured. No new credentials, subscriptions or market-data redistribution. No access to the 2027 holdout.

## Architecture

```mermaid
flowchart TD
  V[Existing DP Capital pop-up launch and selected ticker] --> F[Fundamental Intelligence — display only]
  V --> E[Existing Earnings panel behavior]
  F --> C[Account+credential-generation+symbol memory cache]
  C -->|Explicit request only| S[Authenticated sec-fundamentals review route]
  S --> R[Existing SEC directory and declared contact / throttler]
  R --> X[CompanyFacts + Submissions]
  S -. future verified wiring .-> P[Independent filing-level XBRL and Form 4 parser]
  F --> K[Existing cached Finnhub valuation + quoted price]
  E --> H[Existing SEC financials and Finnhub earnings / EPS]
  F -. verified release time + explicit request .-> A[Existing Alpaca earnings-reaction route]
  M[Market Intelligence / V5.1.1] --> D[Existing market/chart and history inputs]
  O[Advanced Research / Claude BYOK] --> Q[Existing independent AI route]
  U[Offline research / DuckDB] --> T[Separate research only]
```

There is no input edge from Fundamental Intelligence, its cache, SEC financial facts, or AI into Shelf Lean. Existing initial Earnings requests are retained rather than turned into heavier requests at startup; expanded SEC loading is explicit, with account/generation/symbol-scoped browser single-flight, abort on changed selection, no automatic retries, 15-minute successful response cache (max 24), and a 30-minute compact public SEC cache in the candidate backend. Public SEC cache contains issuer facts, not account data. The legacy call and expanded endpoint may each fetch companyfacts; sharing full raw JSON would increase memory substantially, so do not cache large raw payloads indiscriminately. Before production, verify rate-limits across concurrent instances and deduplicate upstream in-flight public requests.

## Root-cause audit — incomplete metrics

| Finding in archived backend | Classification | Candidate action |
|---|---|---|
| edgar.py _metric selects only 70–110-day durations, newest six quarters (lines 58–92). Annual and year-to-date rows are discarded; Q4 is often only in FY/9M form. | Implementation gap, not proof SEC lacks data | Detect verified fiscal boundaries, keep 8 quarterly / 5 annual display rows. For additive facts use FY minus coherent 9M or cumulative difference only when exact periods, unit, taxonomy and no conflicting restatement agree. Retain both accessions; no inferred quarterly EPS. |
| _summary (118–134) exposes only revenue, operating income, net income, EPS, assets, liabilities and cash; net margin requires same filing accession and period. | Implementation gap and possible conflicting disclosure | Independent normalization with field-level provenance, four contiguous quarter TTM (or exact latest completed FY), signed margins, FCF from OCF minus nonnegative PP&E capex, balance sheet health with coherent date/accession. |
| Current archived raw source unable to provide dimensional segments, Form 4 transaction content, or institutional roll-up via companyfacts. | Source limitation | Isolated filing parser for exact reported segments and Form 4, **not wired live**. Require actual official XML and verified label-linkbase mapping before enabling. |
| Archived finnhub.py (87–115) only exposes revenueEstimate and epsEstimate, not netIncomeEstimate; upcoming dates limited to 90 days, historical EPS only returns period/actual/estimate. | Implementation gap plus entitlement/source limits | Preserve existing estimates and historical EPS. Keep net income forecast N/A until verified analyst source route; never substitute actual or company guidance. |
| Archived earnings-reaction route (market.py 490–527) supports verified BMO/AMC, recent 150 days, matched session calendar, complete daily bars. Existing historical payload has filing dates, not confirmed market release timing. | Data/provenance gate | UI contract prepares explicitly requested 1/3/5-session reactions when a verified release event is returned; current adapter cannot verify event timing, so N/A. SEC filing acceptance is not an earnings release timestamp. |
| Existing valuation already requests profile, metrics and four-quarter forward consensus EPS where entitled, but UI only shows cap and trailing P/E. | Display gap | Reuse warm scoped cache, USD matching stock quote; retain named trailing basis (ordinary, ex extraordinary, basic) and label forward estimates explicitly. No additional provider request. Live values and EPS basis not independently verified. |

### Field-level fallback and units
- **Reported**: exact SEC consolidated US GAAP USD discrete period, latest eligible filing and conflicting-fact checks. Prefer directly reported quarterly figures over derivation. Derived values use exact start/end, explicit provenance and same tag/currency/basis; EPS never subtracted across periods. If restatements conflict or periods incomparable, use N/A. SOCI/financial-sector accounting can differ: do not fill cash/debt/margins with all assets/liabilities or estimate industrial FCF from net revenue. Same-fiscal YoY requires compatible duration/year-prior period, positive prior denominator; missing/nonpositive prior is N/A. No calendar-quarter grouping or split guesses. TTM derived from four contiguous periods or latest completed FY, never overlapping YTD.
- **Calculated**: gross/op/net/FCF margins as signed percentages of matched revenue; cash minus explicitly identified debt; liquidity ratios on positive denominators and same reporting snapshot; forward P/E only positive matching next-four-fiscal-quarter EPS and USD reported quote. Market cap and trailing P/E use already-authorized Finnhub and labeled basis. Additional ratio reconciliation against reported shares and EPS not yet verified live.
- **Estimates**: existing Finnhub upcoming estimates and historical EPS surprises, labeled estimates. No Claude and no historical actual masquerading as projection. Estimates subject to key and paid entitlement. No unauthorized additional vendor.
- **Segment/filing**: positive/nonnegative actual company segment rows only; percentages of explicit segment subtotal; parser requires exact consolidated reconciliation and verified names, withholding ambiguous totals. Alphabet hedging reconciliation must not become a business segment. Form 4 P/S includes private OR exchange purchases/sales; grants, option exercises and tax withholding separate. 13F manager reporting is delayed by up to 45 days and incomplete by filer/asset/ownership definition, no total ownership inferred. Source links official SEC only. Negative or noncomparable ratios unavailable, not fabricated.

## Existing versus proposed and coverage

| Section | Before (archived source) | Candidate |
|---|---|---|
| Company overview | Name/ticker, separate header cap and trailing P/E | Existing live quote reuse; cap, P/E, forward P/E when entitled, SEC TTM cards |
| Financial performance | Six quarterly line points, selected metric | Grouped revenue/net income chart, 8 quarters/5 years, EPS/FCF, exact interactive hover and comparable reported YoY |
| Profitability / health | Limited ratios/cash | TTM margin bars including negative values; coherent balance sheet ratios |
| Segments | None | Donut and amounts; independent strict parser, live route not yet wired |
| Earnings | Date/countdown, estimate/YoY table, historical EPS actual/estimate | Same features; grouped financial chart instead of duplicate financial series, EPS comparison preserved; historical reaction contract remains gated by verified timing |
| Ownership | None | Institutional/insider fields and filing transactions schema; parser and ownership index remain gated |
| SEC filings | Existing report sources | Latest by form 10-K/10-Q/8-K/Form 4; click official SEC; 13F issuer join not yet available |

### Official issuer observations, not live API benchmark
| Issuer | Verified reference | Prior live coverage | New live coverage |
|---|---|---|---|
| NVDA | [Oct 25 FY27 Q3](https://www.sec.gov/Archives/edgar/data/1045810/000104581026000101/nvda-20261025.htm), revenue $115.844B; Compute & Networking $105.970B + Graphics $9.874B | Unknown | Unknown |
| SPCX | [Sep 30 10-Q](https://www.sec.gov/Archives/edgar/data/1181412/000162828026066880/spcx-20260930.htm), [segments](https://www.sec.gov/Archives/edgar/data/1181412/000162828026066880/R45.htm) Space $1.767B, Connectivity $5.248B, SI $7.560B, total $14.575B | Unknown | Unknown |
| TSLA | [Sep 30 10-Q](https://www.sec.gov/Archives/edgar/data/1318605/000162828026066775/tsla-20260930.htm), net income attributable to common holders $787m | Unknown | Unknown |
| GOOGL | [Sep 30 10-Q](https://www.sec.gov/Archives/edgar/data/1652044/000165204426000084/goog-20260930.htm), Services $96.302B, Cloud $30.709B, Other Bets $0.372B, hedging $0.194B | Unknown | Unknown |
| SOFI | [Sep 30 10-Q](https://www.sec.gov/Archives/edgar/data/1818874/000181887426000070/sofi-20260930.htm); banking metric basis, do not substitute industrial revenue / margin labels | Unknown | Unknown |

Four Companyfacts entity headers verified by public search, full payloads not retrieved; GOOGL JSON not verified via search. Official filings establish examples of available information, not measured extraction or rights to all data. Company-specific figures do not appear in production runtime.

**Reproduced archived vs candidate synthetic fixture** (not issuer data): TTM revenue/income/FCF 0/3 → 3/3; profitability 0/4 → 4/4; health 1/5 → 5/5; quarterly FCF 0/4 → 4/4. Annual 0→0 when annual source absent. Separate Q4+, TTM, YoY and ambiguous restatement tests. Genuine live completeness must be measured across the five requested names using actual authorized endpoint receipts pre/post, per field with value/source/status and no licensed raw data redistributed. Do not infer live gains from these controlled tests.

## Provider / licensing / security audit

| Provider | Role | Decision |
|---|---|---|
| [SEC official APIs](https://www.sec.gov/search-filings/edgar-application-programming-interfaces) | Standardized non-dimensional company facts, filing submissions | Reuse existing SEC identity and contact; <=10 requests/s aggregate [policy](https://www.sec.gov/about/developer-resources), no browser cross-origin crawler. No new SEC key or data charge. |
| [EdgarTools](https://github.com/dgunning/edgartools/blob/main/pyproject.toml) | Filing-level parsing, Form 4, structured statement normalization | Evaluated, MIT and Python ≥3.11 for reviewed 6.x docs. Not installed: pandas/PyArrow/lxml increase footprint; use on isolated staging only after lockfile, license and vulnerability scan, SEC contact, live label/period validation. Avoid optional AI and DuckDB packages; candidate stdlib parser has no dependency but cannot claim full integration. |
| [OpenBB provider FAQ](https://docs.openbb.co/odp/python/faqs/data_providers) | Selective ownership and consensus | No platform install. V5 removes relevant legacy FMP/Intrinio providers; inspect [API license](https://docs.openbb.co/odp/python/faqs/license), [v4 license](https://docs.openbb.co/odp/v4/python/faqs/license) separately from data rights. [FMP](https://site.financialmodelingprep.com/pricing-plans) display/redistribution agreement; [Intrinio](https://intrinio.com/pricing) individual starts $150/mo, estimates are entitlement-specific. No provider added without demonstrated coverage delta and rights. |
| [Finnhub](https://api.finnhub.io/pricing) | Existing BYOK valuation/estimates, live prices | Free personal plan 60/min, paid estimate/ownership coverage varies; [terms](https://finnhub.io/terms-of-service) restrict redistribution and business use, no shared/persistent licensed data. Existing user key scope only; actual entitlements unverified. |
| [Alpaca](https://docs.alpaca.markets/us/docs/about-market-data-api) | Existing completed daily OHLC for verified release reactions | Reuse existing entitled endpoint only on explicit request; no new quote/engine inputs. |
| DuckDB | Offline independent research | Excluded, no production dependency. |

No new runtime packages; stdlib parser rejects oversized XML and DTD/entity input, validates identifier, units and safe SEC URL. No new credentials, Cloud Shell, IAM, data store, AI inference, or CDNs. Authenticated route inherits current session auth/security; no new provider credential resolution. Fresh source audit and actual authenticated CORS, UID isolation and rate-limit negative tests required before deployment. Current existing cache is process-scoped, so global SEC rate budget across instances and cold-start peak memory remain open; use staged bounded concurrency and verify against current Cloud configuration. No dependency SBOM for EdgarTools/OpenBB installed because neither was installed; do not equate the library license to a data license.

### Estimated incremental costs
Code and SEC data charge $0, no additional subscription and no AI call. Cloud execution not measured. Illustrative request-billed model from [Cloud Run pricing](https://cloud.google.com/run/pricing): 10,000 uncached requests × 2 seconds at 1 vCPU/0.5 GiB would be 20,000 vCPU-seconds + 10,000 GiB-seconds + 10,000 requests; illustrative gross ~$0.51 before free tier, egress, logging, cold-start, build/storage and region/tier variance. Not actual resource measurements or a budget guarantee. Gate deployment on observed service CPU/memory/latency and SEC rate limits.

## Validation and performance
- Production engine source, generated bundle, worker, market calendar, journal, credential files and backend untouched. Existing engine bundle check and full 150 unit tests pass. Original dashboard mock smoke passes. New browser fixture uses synthetic company values only, tests auto-open zero new expanded-route requests; one manual request, warm popup cache, annual/quarterly chart switch, EPS, negative margins, segment donut, theme and mobile viewport scroll, 429 with no automatic retry and new credential-generation cache isolation.
- 19 standalone backend/parsing synthetic tests pass; installer strict anchors verified on archived session and Vault source-shaped fixtures; recheck fresh actual source. No production or native Edge/macOS Safari tests. Chromium Linux only for these UI screenshots; device theme follows actual dashboard CSS variables.
- 10 alternating paired offline mock startups (2,000 synthetic journal rows): median 172.75 → 169.85 ms, hidden journal renders 0 → 0, auth-to-Vault 3.10 → 3.15 ms. No new provider request on default startup; no speed gain/non-regression guarantee inferred from this small noisy sample. Popup warm cache suppresses additional request (1 observed cold, 0 extra on same-account reopen); real SEC parser/request latency and payload pressure remain unmeasured.
- Previews show a synthetic test company, clearly distinguished from real market data. Expanded scroll for design inspection; viewport scroll itself tested separately.

## Deployment and rollback plan — approval required
1. Finish audited filing-level integration and validate fresh authorized raw replies for five tickers, runtime budget, stable corporate-action/fiscal lineage, 13F/ownership licensing and completeness. Verify actual release-time sources for historical returns, add a properly entitled analyst net-income estimate route only with owner approval. Prefer N/A over unsafe fill.
2. Export **actual** serving session API and Account Vault sources for review, record their 100%-serving revisions and hashes, preserve calendar/config/secrets and existing routes; do not deploy archive subsets. Offline patch from `integrations/fundamental/` should be independently reviewed and applied only to clean source copies; installer refuses unexpected anchors. Staging with existing authorization and exact provider scope, no paid AI requests. Verify actual source coverage and SEC throttling, network failure, API errors, account separation and data freshness. Test native Edge/macOS Safari if authorized available.
3. Recheck main, freeze approved reviewed revision; only with owner approval publish backend first, then frontend; production smoke without dashboard login by the assistant. If rollback required, restore frontend baseline `6b4936a` without rewriting unrelated history, restore recorded exact backend revisions, verify served assets and existing functionality.
4. Do not use DuckDB in dashboard, modify quantitative math or touch 2027 holdout. No rollout authorized here.
