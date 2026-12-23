# Independent provider validation — private review only

## No additional credentials

SEC EDGAR requires a truthful server application/contact identity, not an API key. Reuse existing configured SEC contact and rate limiter. Existing Finnhub BYOK supplies valuation and earnings; existing Alpaca BYOK supplies market closes/calendar. Claude Advanced Research is not involved. No new provider, paid plan, API key, AI call, local software installation or direct credential use is needed for this scope.

Finnhub's published terms/coverage still govern:
- Earnings Calendar: EPS and revenue are non-GAAP consensus; only one month historical free access.
- Earnings surprises: free last four quarters.
- EPS, revenue and net-income estimate dedicated endpoints are Premium; Net Income Estimates not available in ordinary earnings calendar. Do not call additional paid endpoints to fill blank values.
- Four consecutive future fiscal-quarter mean EPS estimates, each with analyst count, positive sum, matching ticker/USD quote, define the existing forward P/E method. It is not a FY+1 ratio or management guidance.
- Actual account entitlements and provider responses unknown; existing credential-specific caches must remain separate.

Primary docs:
- https://api.finnhub.io/docs/api
- https://api.finnhub.io/pricing
- https://finnhub.io/terms-of-service

## Five-company public source checks

| Company | Actual earnings release evidence | Independent price reaction evidence | Consensus data without key |
|---|---|---|---|
| NVDA | Issuer-sourced GlobeNewswire Nov 17 2026, 16:20 ET AMC | Own issuer quote table, exact replay 1/3/5 completed sessions | No official current consensus table verified; next-quarter issuer outlook not consensus |
| SOFI | Issuer-sourced BusinessWire release published Oct 27 2026 07:00 ET on Nasdaq, confirms BMO | Own issuer quote table, exact replay 1/3/5 completed sessions | FactSet referenced by management, but published values are issuer guidance, not independent estimates |
| TSLA | Issuer-sourced press release on Nasdaq Oct 21 2026 16:06 ET AMC, consistent with issuer schedule | Exact closing series not verified; N/A | Historical Q3 2026 official issuer-compiled analyst consensus, not current next-quarter estimates |
| SPCX | Q3 SEC exhibit Oct 20 2026; issuer scheduled AMC, no independently timed actual publication found | N/A | No official dated consensus verified |
| GOOGL | Q3 SEC exhibit Oct 28 2026; call 16:30 ET, publication before call not sufficient to infer AMC | N/A | No current primary consensus table verified |

Links:
- NVDA release: https://www.globenewswire.com/en/news-release/2026/11/17/3405200/0/en/nvidia-announces-financial-results-for-third-quarter-fiscal-2027.html
- NVDA issuer quotes: https://investor.nvidia.com/stock-info/stock-quote-and-chart/default.aspx
- SOFI release: https://www.nasdaq.com/press-release/sofi-reports-third-quarter-2026-record-net-revenue-14-billion-net-income-241-million
- SOFI issuer quotes: https://investors.sofi.com/stock-information/default.aspx
- TSLA release: https://www.nasdaq.com/press-release/tesla-releases-third-quarter-2026-financial-results-2026-10-21
- TSLA historical company-compiled consensus: https://ir.tesla.com/press-release/earnings-consensus-third-quarter-2026
- SPCX release exhibit: https://www.sec.gov/Archives/edgar/data/1181412/000162828026066482/spaceexplorationtechnologi.htm
- SPCX schedule: https://ir.spacex.com/updates/releases-details/2026/SpaceX-to-Post-Third-Quarter-2026-Results-and-Host-Webcast-on-October-20-2026-2026-QssQGye3im/
- Alphabet release: https://www.sec.gov/Archives/edgar/data/1652044/000165204426000080/googexhibit991q32026.htm
- Alphabet call schedule: https://abc.xyz/investor/news/news-details/2026/Alphabet-Announces-Date-of-Third-Quarter-2026-Financial-Results-Conference-Call-2026-8tpGZsLS6v/default.aspx

The real reference observations are manually selected from official issuer pages for private audit, not downloaded datasets or Alpaca responses. Do not incorporate static issuer-result values into production, report them as provider observations, or publish the raw reference fixture.

## Owner-run check after approved authenticated preview is available

No install, Cloud Shell, key copy, or browser developer tools required.

1. Open the approved authenticated preview yourself in the existing browser.
2. Confirm the existing Finnhub and Alpaca status indicators. Do not edit, expose or resave API keys. Claude is unnecessary.
3. Select one ticker at a time: NVDA, SOFI, TSLA, SPCX, GOOGL. Open Fundamental Intelligence, use the explicit data load if available, and wait for the section status to settle.
4. Record only field availability (present/N/A/error), source/basis/reporting period, not raw credentials, portfolio or account data. For each ticker: next earnings date, revenue/EPS/net income consensus, forward P/E, trailing P/E, filings/ownership.
5. For verified historical releases, use the explicit reaction check. NVDA 11/17/26 AMC and SOFI 10/27/26 BMO reference cases can be compared with the offline replay. A missing provider hour or plan limitation must remain N/A; no automatic retries.
6. Send the field-status checklist only. No secrets, headers, network traces or full account screenshots.

Until the owner-only backend preview is explicitly approved and actually available, this list is a proposed validation gate, not a completed live test. Do not change the live dashboard.

## Ownership

SEC Schedule 13D/G and annual proxies show identified holders/classes, reporting dates and beneficial ownership bases. They cannot establish complete institutional or insider percentages: multi-class voting power, jointly reported shares, contingent conversion rights and filing delays are material. 13F reporting threshold is generally $100m, filings can lag a quarter by 45 days, and duplicate/shared-discretion/amended disclosures must not be added blindly.

- SEC Form 13F FAQ: https://www.sec.gov/rules-regulations/staff-guidance/frequently-asked-questions-about-form-13f
- SEC EDGAR form guide: https://www.sec.gov/oiea/Article/edgarguide.html
- SEC Form 4 codes: https://www.sec.gov/edgar/searchedgar/ownershipformcodes.html

Display exact disclosed class/date/source only. Keep global percentages N/A unless a comprehensive, reliable licensed dataset is already available; do not purchase a subscription.
