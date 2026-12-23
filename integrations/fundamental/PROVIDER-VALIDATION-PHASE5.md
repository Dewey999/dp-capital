# Phase 5 provider and validation review (private)

No live dashboard login, user credentials, provider calls or payments; no subscriptions, AI usage or deployment. Review uses official documentation and deterministic local fixtures. Current account entitlement is unknown. No 2027 holdout access.

## Contract and licensing (checked Dec 23, 2026)

Finnhub free publishes 60 requests/minute, profile v2, four quarters of EPS surprises, one month of US earnings-calendar historical access. Calendar consensus EPS and revenue are non-GAAP, not a net-income endpoint. Dedicated EPS/revenue/net-income estimate endpoints are premium; published estimate pricing currently distinguishes $75/market/month (one quarter forward EPS/revenue) from $200/market/month (five years forward; net-income estimates). Existing account access is not inferred from prices; no purchases recommended.

API cap is additionally 30/second. Existing per-process backend courtesy budget 50/minute per key leaves little headroom for watchlist/background activity; do not use it as target. Terms forbid sharing raw or derived data/access without written approval, business use under personal plans without written approval, and require data deletion after subscription ends. BYOK individual users is safer than a shared owner key; not blanket approval for a public service. Avoid shared market-data cache or retained raw data; account scoped only. Do not export provider data in shared review artifacts.

EDGAR public data requires no API key but truthful user agent/contact and maximum ten requests/second across all machines. Use at most one per second across controlled validation; stop on provider 403/429 and do not circumvent. Existing SEC 0.5s lock is per-instance, so simultaneous Cloud Run instances need an aggregate bound or sequential validation. SEC CompanyFacts lacks all issuer-specific segment contexts; distinguish filing-level values and legitimate N/A.

Official sources:
- https://api.finnhub.io/docs/api
- https://api.finnhub.io/pricing
- https://api.finnhub.io/pricing-stock-estimates
- https://finnhub.io/terms-of-service
- https://www.sec.gov/about/developer-resources
- https://www.sec.gov/search-filings/edgar-application-programming-interfaces

## Forward P/E and fiscal alignment (actual frozen Phase4 source)

Existing valuation adapter shared with header requires matching ticker, quarterly frequency, four future period ends spaced 70–110 days, a positive finite sum of estimates and positive integer analyst count, USD US profile. Phase4 already guards popup price timestamp/freshness (<=7d), credential scope, cache identity/source and finite positive ratio. Phase4 SEC actual EPS comparisons prefer same-current-filing comparative to avoid split-restated mismatches.

Remaining uncertainty: valuation ignores documented fiscal quarter/year fields; date-spaced rows can pass despite incorrect/missing labels. No documented provider update timestamp or split-adjustment metadata; 30-minute retrieval/cache age cannot certify consensus publication freshness. Period means fiscal period end, not estimate timestamp.

Private prototype executed actual frozen Phase4 valuation.py positive and forward_eps AST, with no provider import or calls:
- Correct four fiscal rows: both return total EPS 6.
- Second row wrong duplicate fiscal quarter/year: frozen returns 6, prototype withholds.
- Second row lacks quarter label: frozen returns 6, prototype withholds.
- Incomplete/duplicate future observations withheld.
- Cache expiry, period-end rollover, wrong ticker, stale quote and verified known split since receipt withhold pure display ratio; receipt timestamp distinct from analyst publication time, latter remains N/A.

Five unittest groups passed. Do NOT alter shared-header output or route behavior to impose prototype without explicit parity review. If approved later, return additive retrieval/period metadata from existing request, use only popup strict guard, mark unknown estimate revision/split basis, avoid additional requests. Exact verified fiscal calendar could supply expected nonstandard period ends rather than broadly changing bounds (Phase4 core already corrected COST). Known splits should block stale per-share ratio rather than infer from price jump.

## Credential-free issuer evidence

Only TSLA among five required stocks has verified public dated issuer-compiled consensus archive. Q3 2026 mean 23 inputs, published Oct 19: revenue $28.341B, GAAP net income $828M, common attributable $815M, GAAP EPS $0.23, non-GAAP EPS $0.45. Historical only; no verified Q4 estimate; not a substitute. https://ir.tesla.com/press-release/earnings-consensus-third-quarter-2026

NVDA, SPCX, GOOGL, SOFI official results exist; management outlook/analyst references do not establish current analyst estimates. Public issuer examples SAP (Visible Alpha, EUR, non-IFRS, median) and Shell (Vara Research) illustrate heterogeneous methodology and possible third-party rights; no generalized ingestion. Static issuer links only, no automatic network calls.
- https://www.sap.com/investors/en/stock/consensus.html
- https://www.shell.com/investors/results-and-reporting/consensus-estimates.html

## Proposed frozen 30-ticker expanded Evaluation

Select before observing results. Representative symbols, not actual verified entitlement/coverage. Verify SEC identity/ticker exchange with authoritative directory at run time. Preserve GOOGL share class, SPCX new listing, foreign currency, and separately report multiple share classes. Do not omit failures from denominator.

| Wave | Six tickers | Coverage dimensions |
|---|---|---|
| 1 | NVDA, SPCX, TSLA, GOOGL, SOFI, AAPL | required five, non-calendar FY, new listing, multi-class, financial net revenue, variable weeks |
| 2 | MSFT, AMZN, META, AVGO, AMD, INTC | calendar vs non-calendar, diverse segments, profitability/capex |
| 3 | ORCL, CRM, PLTR, MU, NFLX, UBER | fiscal calendars, newer histories, intangible/cash-flow, segment reconciliation |
| 4 | JPM, BAC, GS, V, MA, AMT | bank balance sheets, financial income bases, payment networks, REIT |
| 5 | XOM, CVX, WMT, COST, UNH, ASML | commodity cycles, retail, 12/16–17wk quarters, insurer metrics, foreign private issuer/non-USD EPS |

Apple's FY uses 52/53 weeks (https://www.sec.gov/Archives/edgar/data/320193/000032019326000026/aapl-20260926.htm); Costco FY2026 release 16-week Q4 (https://www.sec.gov/Archives/edgar/data/909832/000090983226000084/costex9918-k92426.htm). Phase4 handles COST; compare frozen checkpoint, not Phase3. ASML reports EUR basic EPS not directly comparable to USD quote (https://www.investor.asml.com/news-releases/news-release-details/asml-reports-eu11.7-billion-total-net-sales-and-eu5.0-billion-net-income-q3-2026).

For all 30 record before/after per field: identity (ticker/CIK/class), exact period/currency/basis, source accession/provenance, valid/missing/not-applicable/error/unverified, comparable overlap, correct newly recovered facts, any regressions. Core revenue/net income/FCF/TTM, four margins, five health metrics, quarterly/annual counts, segment coverage/reconciliation, filings/classified Form4, dated ownership basis. Estimates/date/forward P/E use exact fiscal period and comparable provider basis, no inferred GAAP-adjusted substitutions; provider unavailable = unknown. Current legacy Finnhub calendar deduplicates ticker/date before popup timing check; one returned row not proof raw conflicting timing absent. Retain provider-reported label, not issuer-verified. Exact parity for unchanged quantitative outputs; 2027 sealed.

## Owner-only validation plan (requires explicit approval; not provisioned)

Freeze current production commit, actual serving revisions/source generation hashes, candidate manifest. Keep production intact. Separate private preview, not public GitHub Pages: Cloud Run direct IAP exact verified owner principal (https://docs.cloud.google.com/run/docs/securing/identity-aware-proxy-cloud-run), server verifies exact Firebase token UID (https://firebase.google.com/docs/auth/admin/verify-id-tokens), same-origin preview API. Reuse approved owner BYOK read-only if exact resource permissions support; no production IAM/CORS/auth edits. No assistant sign-in, key copying, paid AI, Journal/Vault writes. If scoped read-only access absent, stop. Min instances zero and budget guard; no costs without approval.

- Public SEC coverage: sequential six-ticker waves, ≤1 request/sec aggregate, cache authorized public metadata, no duplicate downloads, stop 403/429, no bypass. Record actual status, counts, lineage and timing. Don't repeat 30 tickers per browser.
- User currently requested public data only, no Finnhub keys. Owner-account live Finnhub/Alpaca validation is separate future approval. If approved, owner runs one or two small matched five-ticker trials, ≤5 discretionary Finnhub requests/minute and ≤1 discretionary SEC/sec on top of background requests; defer if existing usage budget pressured. Avoid retry or forced credential validation; no premium probes. Reuse normal close history cache and calendar only on explicit reaction.
- Native Edge/Windows and Safari/macOS (owner-controlled): compare exact baseline/candidate under matched conditions, initial 3 randomized AB/BA pairs/browser only if within quota. Record OS/version, time/market state, baseline/candidate times, startup/auth, first/all watchlist prices, chart ready, ticker select, first fundamental field, independent section completion, warm reopen. Capture only local sanitized times/availability/counts, no raw payloads/tokens/account data. Synthetic high-N tests separate from native/browser claims.
- Hard readiness gates: zero added pre-open fundamental requests; zero new keys or paid AI calls, owner data exposure, unauthorized writes; 100% exact matched Shelf Lean outputs and unchanged protected source hashes; zero wrong issuer/period/currency or unsupported values/regression in retained features; each displayed field matches official evidence or justified authorized provider values; N/A/error has provenance.
- Freeze perf threshold before tests based on baseline/noise. Recommend paired upper confidence bound ≤10% baseline median for startup/watchlist/chart after sufficient independent samples; do not claim significance based on 3 pairs. Warm reopen zero extra expanded calls within TTL. If live quota or native checks block sufficient evidence, withhold readiness.
- Rollback: preview failure withdraw preview only; production untouched. Later authorized release pin prior serving revisions/static commit and verify immediate rollback. https://docs.cloud.google.com/run/docs/rollouts-rollbacks-traffic-migration

No cloud setup or actual live validation executed.
