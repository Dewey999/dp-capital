# Fundamental Intelligence SEC review adapter (not deployed)

> Historical Phase 1/2 review checkpoint. Superseded for current decisions by [Phase 3 actual validation](../../docs/ai/FUNDAMENTAL_INTELLIGENCE_PHASE3.md) and its source-specific reports. Retained for reproducibility.

Pure normalization and offline installer for an explicit, authenticated POST
`sec-fundamentals` route. Source audit used archived backend shapes; the actual
serving source must be freshly exported and reviewed before any deployment. This
candidate does not touch existing `sec-financials`, analytics, market data,
credential storage, quantitative-engine files or Advanced Research. No key is
needed, and the caller should send only the target symbol. Use the existing
configured SEC contact; do not introduce a second identity or additional SEC rate
budget.

## Coverage and limits
- Standard consolidated US GAAP USD quarterly (8) and annual (5) values with
  exact date bounds, filing accession, currency basis, and as-of cutoff. Revenue,
  net income, diluted EPS, operating and gross profit; FCF only from coherent
  operating cash flow minus nonnegative capex. Reported periods are calendar
  dates, not inferred calendar quarters.
- TTM from four contiguous discrete periods or the latest exact completed fiscal
  year (when no newer quarter exists). Missing/disputed values are N/A. For YTD subtraction, same fiscal start, taxonomy, USD units and coherent end dates
  are mandatory. Separate prior filings are accepted only when available by the
  anchor filing and all observed comparable amounts agree; conflicting later
  restatements force N/A. This may still withhold Q4, cash flow or TTM for real
  issuers. Both source facts and accession links are retained for derived
  results. YoY requires comparable fiscal periods, with N/A for nonpositive prior
  values. EPS is not reconstructed by subtraction.
- Latest balance-sheet snapshots with consistent filing and date. Net cash =
  cash less identifiable total debt. Current ratio/debt equity require positive
  denominator; negative equity is not represented as a meaningful ratio.
- SEC filing links by type, including Form 4. Actual insider transaction parsing,
  ownership aggregates, and reported revenue segment extraction are deliberately
  missing from this first candidate. SEC companyfacts does not supply dimensional
  facts, Form 4 transaction rows or 13F aggregates. UI must show N/A, not zero.
  SIC description is industry, not automatically a sector.
- Additional companyfacts/submissions calls occur only on explicit endpoint access;
  compact normalized response cached for 30 minutes in existing cache; raw SEC
  responses are not retained in shared LRU, preventing memory bloat. Original
  Earnings endpoint unchanged. Existing cache does not guarantee concurrent
  request coalescing: frontend should dedupe by ticker and protect stale results.
  Provider timeout/rate handling inherited; no new dependencies.
- SEC data retrieval policy: https://www.sec.gov/about/developer-resources ;
  official API: https://www.sec.gov/search-filings/edgar-application-programming-interfaces
  ; SEC Form 4 transaction code reference:
  https://www.sec.gov/edgar/searchedgar/ownershipformcodes.html ;
  13F coverage/lag: https://www.sec.gov/rules-regulations/staff-guidance/frequently-asked-questions-about-form-13f .
  EdgarTools optional future filing parser candidate:
  https://edgartools.readthedocs.io/en/latest/getting-xbrl/ .
  No third-party packages or DuckDB added.

## Test and review
`python -B -m unittest -v test_sec_fundamentals`
Synthetic fixture only; not equivalent to market data quality/live data test.
Installer checks strict source anchors and fails closed; local copies of both
archived services passed. Do not run installer against production checkout or
deploy without explicit owner approval. No live SEC traffic, no account login
and no 2027 holdout access occurred. Further work: validate all five tickers
against fresh authorized companyfacts, improve coherent fiscal-YTD extraction,
filing-level segment/insider parser, add approved 13F/ownership provider and
regional rate-budget enforcement, and actual deployment source verification.

## Five-ticker coverage audit (public official sources, Dec 23 2026)

Search returned truncated JSON for four issuers, confirming their entity identities and
CompanyFacts API availability through public search, but did not supply full records
to execute the adapter. Alphabet CompanyFacts could not be opened by the public
search tool; this is not proof that the endpoint is absent. No alternate access or
invented SEC contact was attempted. Each ticker's official latest reported 10-Q was
separately located. These establish reported data availability, not candidate
extraction coverage or performance.

| Ticker | SEC CIK | CompanyFacts exploration | Official filing separately confirmed |
|---|---:|---|---|
| NVDA | 1045810 | [JSON header verified](https://data.sec.gov/api/xbrl/companyfacts/CIK0001045810.json) | [10-Q, Oct 25 2026](https://www.sec.gov/Archives/edgar/data/1045810/000104581026000101/nvda-20261025.htm) |
| SPCX | 1181412 | [JSON header verified](https://data.sec.gov/api/xbrl/companyfacts/CIK0001181412.json) | [10-Q, Sep 30 2026](https://www.sec.gov/Archives/edgar/data/1181412/000162828026066880/spcx-20260930.htm) |
| TSLA | 1318605 | [JSON header verified](https://data.sec.gov/api/xbrl/companyfacts/CIK0001318605.json) | [10-Q, Sep 30 2026](https://www.sec.gov/Archives/edgar/data/1318605/000162828026066775/tsla-20260930.htm) |
| GOOGL | 1652044 | [JSON not retrieved](https://data.sec.gov/api/xbrl/companyfacts/CIK0001652044.json) | [10-Q, Sep 30 2026](https://www.sec.gov/Archives/edgar/data/1652044/000165204426000084/goog-20260930.htm) |
| SOFI | 1818874 | [JSON header verified](https://data.sec.gov/api/xbrl/companyfacts/CIK0001818874.json) | [10-Q, Sep 30 2026](https://www.sec.gov/Archives/edgar/data/1818874/000181887426000070/sofi-20260930.htm) |

Examples of official segment disclosures confirm need for filing-level dimensions.
NVDA reported Compute & Networking $105,970m and Graphics $9,874m for its latest
quarter. [SPCX segment note](https://www.sec.gov/Archives/edgar/data/1181412/000162828026066880/R45.htm):
Space $1,767m, Connectivity $5,248m, SI $7,560m. GOOGL segment subtotal $127,383m
plus $194m hedging reconciliation, consolidated $127,577m; never misclassify the
reconciliation as another segment. These are verification observations, not
hardcoded production values. SOFI reported Lending, Technology Platform,
Financial Services, and Corporate/Other; ordinary industrial revenue and debt
definitions may not fit bank business statements. TSLA discloses automotive and
services/other alongside energy generation/storage. None of the above proves
the filing extractor works on the complete payloads.

A Q4 subtraction across different accessions is arithmetic evidence, not proof of
identical accounting basis: even stable same-taxonomy dollars and exact fiscal
starts may hide scope or presentation changes. This candidate requires coherent
dates and no observed conflicting comparable facts, supplies source accessions,
and withholds ambiguous cases. Final owner review should compare actual quarterly
figures against earnings-release tables and annual/9M notes rather than accepting
all derived values blindly. There is no 2027 holdout access. Latest annual and
quarter coverage counts from actual issuer payloads are not verified.
