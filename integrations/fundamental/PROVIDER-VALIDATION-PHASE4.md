# Fundamental Intelligence Phase 4 — provider evidence and owner-only validation

Status: private review, not integrated or deployed. No credentials accessed, no live dashboard sign-in, no subscriptions, no paid API calls.

## Consensus and source links

The existing authenticated Finnhub BYOK path remains the preferred consensus source. In the official docs, the calendar's EPS/revenue are non-GAAP, while the dedicated EPS, revenue, and net-income estimates are premium. Net-income consensus cannot be reconstructed from adjusted EPS × share count without a validated matching period/share basis. Missing data should remain N/A. The SEC is not an analyst-estimate dataset.

- https://api.finnhub.io/docs/api
- https://api.finnhub.io/pricing
- https://finnhub.io/terms-of-service

Tesla Investor Relations is an exceptional issuer with a public, dated company-compiled sell-side consensus archive. On 2026-10-19, the Q3 2026 mean figures included revenue $28.341B, GAAP net income $828M, common-stockholder net income $815M, GAAP EPS $0.23, non-GAAP EPS $0.45, 23 survey inputs. This is historical evidence only. The archive did not yield a new Q4 2026 earnings consensus as of this review; do not present Q3 as the next report's estimate or hardcode numerical tables into production. Use the issuer archive link. Source: https://ir.tesla.com/press-release/earnings-consensus-third-quarter-2026

Other verified issuer archives:
- NVDA: issuer analysts coverage lists names, not estimates; issuer earnings guidance is distinct from consensus. https://investor.nvidia.com/stock-info/analyst-coverage/default.aspx
- SOFI: earnings report refers to FactSet comparison but publishes management guidance, not a complete analyst table. https://investors.sofi.com/financials/quarterly-results/
- SPCX: actual quarterly disclosures, not verified current analyst compilation. https://ir.spacex.com/investors/
- GOOGL: actual financial releases, not verified current analyst compilation. https://abc.xyz/investor/news/
- For wider coverage only, SAP publishes dated median consensus from Visible Alpha and issuer collection, in EUR and mostly non-IFRS. Shell links to Vara Research, and data is not prepared by Shell. Public availability does not establish automated extraction/redistribution rights. https://www.sap.com/investors/en/stock/consensus.html ; https://www.shell.com/investors/results-and-reporting/consensus-estimates.html

The optional source-link prototype loads no data and never supplies numeric values. It uses exact fixed allowlisted issuer URLs only; links use noreferrer/noopener and lack any user info. Node tests passed 3/3. The prototype was not browser-integrated or native-browser tested. Unknown ticker returns no link.

## Historical earnings timing

Actual issuer-distributed timestamps corroborate:
- NVDA Nov 17 2026 at 16:20 ET, after close; https://www.globenewswire.com/en/news-release/2026/11/17/3405200/0/en/nvidia-announces-financial-results-for-third-quarter-fiscal-2027.html
- SOFI Oct 27 2026 at 07:00 ET, before open; https://www.nasdaq.com/press-release/sofi-reports-third-quarter-2026-record-net-revenue-14-billion-net-income-241-million
- TSLA Oct 21 2026 at 16:06 ET, after close; https://www.nasdaq.com/press-release/tesla-releases-third-quarter-2026-financial-results-2026-10-21

SPCX had an issuer-scheduled after-close release and SEC report on Oct 20; GOOGL has Oct 28 SEC exhibit and a 16:30 ET earnings call. Neither complete actual release timestamp could be independently established from the issuer page in this environment. Do not infer actual release timing from call/8-K acceptance alone. See Phase 3 private replay: NVDA and SOFI issuer-close checks passed, but Alpaca live entitlement not verified.

## Owner-only hosted readiness gate (no resources provisioned)

After explicit approval only:
1. Freeze exact current production commit and actual serving revisions; hash current deployment source generations and test rollback compatibility. No production changes.
2. Prepare a separate owner-only hosted service in existing authorized project/region. Cloud Run direct IAP protects actual asset and API requests; configure exact verified owner principal only (no broad project IAM grant), min instances 0 and maximum instances/cost cap as appropriate. Do not publish a public GitHub Pages preview as owner-only. Use same-origin API or explicitly safe staging origin. Verify unauthenticated and non-owner requests rejected.
3. Verify Firebase ID token server-side and exact owner UID; never trust client-supplied UID or mint/transfer tokens. Reuse existing authenticated, owner-scoped BYOK resolution only if permissions/read-only access genuinely support it. If a new authorized domain, shared Firebase auth change, CORS change, account storage copy, or Vault access broadening is necessary, stop for explicit approval rather than modify production. Disable Journal/Vault writes and paid AI entirely.
4. Owner opens preview themselves in Edge and Safari with existing accounts, observes provider readiness and opens Fundamental Intelligence only on explicit user intent. No API key entry outside DP dashboard, no screenshots/network dumps containing tokens, no new subscription or install.
5. Measure a baseline/candidate randomized paired session on actual native Edge/Windows and Safari/macOS. Start with 3 AB/BA pairs per browser in matched market conditions; exchange baseline/candidate order, distinguish cold-load and warm cache. Do not intentionally invalidate credentials or force repeated provider calls; stop if free-plan rate budget is threatened. Report native browser OS/version, timestamp, p50 and min/max (small-sample uncertainty, not definitive p95). For controlled synthetic stress tests, use mocks separately and label them.
6. Capture navigation-to-auth-ready/startup, first watchlist quote/all populated, first chart render, initial fundamental section, full load, error recovery and warm reopen. Preview instrumentation must record local sanitized timing and section counters only, no raw provider payloads, credentials, user holdings, email or headers. Verify no expanded fundamental, extra AI or other new provider requests on normal startup and no numerical drift in Shelf Lean output.
7. Test NVDA, SOFI, TSLA, SPCX, GOOGL field presence/N/A/error, source, period, actual release reaction (where validated), cached reopening, ticker switching and provider errors. Preserve prior functional coverage. No force data fabrication from premium fields.
8. Release approval remains separate: reject if security mismatch, numerical changes, or material startup regression; leave production untouched. If preview fails, withdraw preview only. If later explicitly approved for production, pin exact prior backend revision and static source, retain immediate traffic rollback/commit revert, smoke tests and no unrelated updates.

Official setup references:
- Cloud Run IAP: https://docs.cloud.google.com/run/docs/securing/identity-aware-proxy-cloud-run
- Firebase token verification: https://firebase.google.com/docs/auth/admin/verify-id-tokens
- Rollback: https://docs.cloud.google.com/run/docs/rollouts-rollbacks-traffic-migration

None of these steps have been executed in cloud. Hosted preview costs/permissions, native-browser performance and current account entitlement are not verified.
