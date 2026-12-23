# Fundamental Intelligence — Phase 5 research review
**Verdict: continue controlled review; not a production release.** December 23, 2026. Phase 4 remains recoverable at commit `5c5d48ac4191e1dcb3d881732917077676b0b5cd` on its original review branch. Initial production reference 6b4936afe037306a63749a8d41d6a7283abc9e4b. During the work, an independent production-main update advanced it to 551d04598c8eda1c077b131674618aecbdd1a46c (PR #63, legacy Claude selector cleanup). Separate Phase 5 review branch only; no merge, deployment, infrastructure provisioning, credentials, account data or 2027 holdout access. No new mandatory credentials, subscriptions, external packages or AI calls.

## Result and scope
The same 13 issuers from Phase 4 were retained, and 15 new issuer identities were independently verified using actual public SEC payloads: AAPL, AMZN, META, BRK-B, BAC, PFE, V, KO, CAT, NEE, PLD, TSM, SHOP, RIVN and SBUX. In the new cohort all 149 original archive files and 5 supplemental exhibits matched source/size/hash. Across both captures and the prior 155 successful public documents, **309 successful public documents** (one earlier known label 404, not counted as success). One original XOM predecessor excluded; no stitching. No actual user holdings, quotes, keys, or subscriptions accessed.

The principal Phase 5 improvement is reliability, not more aggressive financial math. Exact quarter/annual/TTM/health numeric outputs unchanged against Phase 4 for all 28 current issuers. Actual expanded segment extraction improved; issuer date warnings now identify stale observations and unsupported accounting scope. No increase in coverage claimed merely because the cohort grew.

## Six-version comparison: matched original 13
Same 13 current issuers, captured public data, as-of cutoff and display limits. Counts are populated financial slots, not proof of accounting accuracy. Original baseline is the archived original SEC parser (not re-exported from the current serving source). The base normalizer excludes optional Q4/Earnings and filing-derived supplemental values.

| Group / metric | Original | P1 | P2 | P3 | P4 | P5 |
|---|---:|---:|---:|---:|---:|---:|
| Quarterly Revenue | 74 | 96 | 96 | 96 | 96 | 96 |
| Quarterly Net income | 74 | 94 | 95 | 95 | 95 | 95 |
| Quarterly Diluted EPS | 74 | 76 | 76 | 76 | 74 | 74 |
| Quarterly Free cash flow | 0 | 67 | 75 | 75 | 75 | 75 |
| Annual Revenue | 0 | 54 | 54 | 54 | 54 | 54 |
| Annual Net income | 0 | 54 | 54 | 54 | 54 | 54 |
| Annual Diluted EPS | 0 | 54 | 54 | 54 | 54 | 54 |
| Annual Free cash flow | 0 | 39 | 44 | 44 | 44 | 44 |
| Ttm Revenue | 0 | 10 | 9 | 9 | 10 | 10 |
| Ttm Net income | 0 | 9 | 10 | 10 | 10 | 10 |
| Ttm Free cash flow | 0 | 7 | 9 | 9 | 9 | 9 |
| Ttm Gross margin | 0 | 4 | 3 | 6 | 6 | 6 |
| Ttm Operating margin | 0 | 7 | 6 | 6 | 7 | 7 |
| Ttm Net margin | 0 | 9 | 9 | 9 | 10 | 10 |
| Ttm FCF margin | 0 | 7 | 7 | 7 | 8 | 8 |
| Health Cash | 13 | 12 | 12 | 12 | 12 | 12 |
| Health Debt | 0 | 2 | 2 | 7 | 7 | 7 |
| Health Net cash | 0 | 2 | 2 | 6 | 6 | 6 |
| Health Current ratio | 0 | 11 | 11 | 11 | 11 | 11 |
| Health Debt/equity | 0 | 1 | 1 | 6 | 6 | 6 |

## Expanded 15: separate same-capture comparison
New cohort only; prior phases re-executed on identical new captures, not treated as prior actual production coverage. Early versions accept larger counts but not necessarily valid accounting bases. TSM foreign IFRS/ordinary-share-vs-ADR, BRK-B class EPS and unavailable histories are not filled by invention.

| Group / metric | Original | P1 | P2 | P3 | P4 | P5 |
|---|---:|---:|---:|---:|---:|---:|
| Quarterly Revenue | 84 | 112 | 104 | 104 | 104 | 104 |
| Quarterly Net income | 84 | 100 | 100 | 100 | 100 | 100 |
| Quarterly Diluted EPS | 72 | 77 | 75 | 75 | 75 | 75 |
| Quarterly Free cash flow | 0 | 72 | 88 | 88 | 88 | 88 |
| Annual Revenue | 0 | 68 | 60 | 60 | 60 | 60 |
| Annual Net income | 0 | 62 | 64 | 64 | 64 | 64 |
| Annual Diluted EPS | 0 | 58 | 55 | 55 | 55 | 55 |
| Annual Free cash flow | 0 | 44 | 54 | 54 | 54 | 54 |
| Ttm Revenue | 0 | 13 | 11 | 11 | 11 | 11 |
| Ttm Net income | 0 | 11 | 12 | 12 | 12 | 12 |
| Ttm Free cash flow | 0 | 9 | 11 | 11 | 11 | 11 |
| Ttm Gross margin | 0 | 4 | 4 | 5 | 5 | 5 |
| Ttm Operating margin | 0 | 11 | 9 | 9 | 9 | 9 |
| Ttm Net margin | 0 | 11 | 10 | 10 | 10 | 10 |
| Ttm FCF margin | 0 | 9 | 9 | 9 | 9 | 9 |
| Health Cash | 14 | 11 | 11 | 11 | 11 | 11 |
| Health Debt | 0 | 1 | 1 | 3 | 3 | 3 |
| Health Net cash | 0 | 1 | 1 | 3 | 3 | 3 |
| Health Current ratio | 0 | 11 | 11 | 11 | 11 | 11 |
| Health Debt/equity | 0 | 1 | 1 | 2 | 2 | 2 |

Base P4→P5 no numeric slot change. Matched prior cohort has 96 displayed quarter slots; 74 base EPS and 84/96 with exact Q4 releases. New cohort 14 issuers with 112 displayed quarters and one unsupported IFRS issuer; 75 base EPS, **81/112** with exact Q4 current/prior evidence for AAPL ($2.10/$1.85), SBUX ($0.59/$0.12), KO ($0.53/$0.51). This is evidence-supported availability from the new captures using the preserved direct-release parser, not evidence of a new predictive or mathematical advantage. Visa Class A GAAP EPS $3.19/$2.62 independently seen in the official exhibit, but automatic share-class-to-ticker verification is insufficient; **withheld**. TSM currency and ordinary share/ADR EPS cannot be inferred. No arbitrary annual-minus-YTD EPS.

## Independent accounting accuracy; failures are explicit
Latest-quarter revenue, parent/consolidated-basis net income and diluted EPS from 13 actual filing instances: 39 reference slots. Original 36 exact / 2 different same-period / 1 different period; P1 34 exact / 2 different same-period / 1 different period / 2 missing; P2–P5 39 exact each. Original SOFI revenue $163.396M vs consolidated reported $1.385099B; original WMT $186.757B vs consolidated $188.835B. These are comparison results against specified consolidated reporting basis, not full audited statements.

Expanded 15: 45 latest metric slots were categorized, not treated as 45 validated matches. 25 direct same-period exact matches, 6 derived Q4 revenue/NI checked against actual earnings exhibits (4 exact, 2 small differences), 5 older periods not comparable, 9 base values withheld. No discrepancies in 25 comparable direct latest facts. On the 31 independently comparable direct/exhibit slots: original 24 exact, 6 different period, 1 different same-period; P1 28 exact, 3 different; P2–P5 29 exact, 2 different. Full per-field source CSV included. Across cohorts 64 direct exact matches plus four exact derived amounts; separately 2 nonexact derived Q4 values, **not 100% latest-accounting accuracy**.
- AAPL Q4 $114.477B revenue and $30.711B net income exact against official release; Visa $12.139B/$6.002B exact GAAP, not adjusted.
- SBUX Q4 direct $9,141.2M revenue/$677.2M attributable earnings versus calculated $9,141.3M/$677.1M. +$100k/-$100k respectively (about +0.0011% / -0.0148%). FY XBRL uses decimals=-5; prior YTD declared precision not captured. Rounding plausible, not proven. Values remain explicitly calculated; no fabricated exactness or numeric override. Direct reported values preferred in future if a generic source-verified parser establishes period, units and accounting scope. **Release blocker to resolve or explicitly accept.**
- NEE and PLD normalized data ends March 31, 2026, while actual latest completed 10-Q is September 30, 2026 (183-day gap). New visible older-period warnings and links prevent presenting stale data as current. Latest actual raw statements separately prove NEE regulated/unregulated revenue $8.090B, parent net income $4.775B, diluted EPS $2.28; PLD consolidated revenue $2.387518B, NetIncomeLoss $817.103M, EPS $0.86. PLD official supplemental net earnings attributable common stockholders $815.734M is distinct, not automatically interchangeable. Review-only latest proof helper is not merged into old history/TTM, no new production call.
- CAT official attributable-common profit $3.287B vs ProfitLoss $3.286B; no generic substitution for missing parent net-income tag. Negative data retained correctly: SBUX equity −$7.669B with D/E unavailable, AMZN latest FCF −$34.837B, RIVN −$1.124B.
- TSM IFRS / foreign currency / ordinary share vs ADR: US-GAAP/USD normalizer deliberately does not derive comparable values. Latest 20-F identity retained. SHOP current US-GAAP quarterly filer; earlier 40-F periods not conflated.
- Freshness checks exact issuer filing date/report end and scope; prior data remains dated, not deleted. Trailing year must cover actual 350–380-day periods; cumulative alternate must share exact start/end. Conflicting equal-day facts not order-dependent, malformed fact shapes partial/noncacheable, finite numeric checks and equity denominator safety. Negative YoY remains absolute rather than misleading percent. No point-in-time market prediction claimed.

## Filing, ownership, earnings
Expanded same-capture results (nonempty allocations emitted are not automatically validated):
| Metric | Original | P1 | P2 | P3 | P4 | P5 strict capture | P5 with index witness |
|---|---|---|---:|---:|---:|---:|---:|
| Nonempty segment allocations | not supported | not measured | 5 | 5 | 5 | 9 | 11 |
| One-reportable structure only | not supported | not measured | 0 | 0 | 3 | 3 | 3 |
| Captured Form 4 transaction rows | not supported | not measured | 61 | 61 | 61 | 61 | 61 |
| Class-specific beneficial rows | not supported | not measured | 0 | 13 | 13 | 13 | 13 |
| Date-only earnings events | not measured | not measured | 3 | 9 | 8 | 12 | 12 |

Phase 5 strict captured-file allocation improvement 5→9 of 15; additional two BRK-B/PLD qualify in witnessed offline replay from exact same-accession public directory index proving label absence and embedded XSD, **not actual HTTP404**. Live default continues existing confirmed-404-only behavior and does not request directory index. Combined prior 12 + new 11 = **23/28 reconciled allocations** (2 conditional on offline index witness); four one-reportable structures (RDDT/PFE/SHOP/V) and TSM unsupported. This is verified captured data, not hosted coverage or aggregate ownership.
- BAC four reported managed FTE segments $30.762B + All Other −$643M + FTE adjustment −$161M = $29.958B GAAP. KO five external $13.342B + corporate $38M = $13.380B; explicit external elimination zero, no double counting. NEE two $7.937B + Corporate $153M = $8.090B. CAT four gross segments $22.559B + Other $72M − $1.949B combined eliminations/adjustments = $20.682B, not also subtracted twice. BRK-B seven $104.899B + Corporate $748M = $105.647B; PLD two $2.387518B. AAPL five annual segments $478.834B (annual, not Q4), SBUX three annual segments $37.8149B + Corporate/Other $95.7M = $37.9106B. Earlier SBUX fourth “Corporate and Other” misclassification corrected.
- Strict canonical namespace binding, context issuer/units, duplicates/rebound prefix rejection, CUSIP checksum and official URL scope; unknown selected stock share class clearly disclosed. Form4 amendments may only correct omitted/changed lines; no auto-add/replace. Exact matched original filing identity is advisory, not permission to merge. Duplicate indistinguishable 13F rows withheld. No issuer-wide real-time institutional or insider percentage inferred. Original five plus industry eight retain 91 transactions/10 beneficial records/23 release dates. Expanded bounded sample adds 61 transactions/13 class-specific records/12 dates. Combined 152, 23 and 35 respectively; filing rows are not unique owner universe or trade totals.
- Expanded all 15 sections marked partial because collector intentionally requested only two Form4 and one recent 8-K whereas route may ask three and two. These are known **capture scope gaps**, not provider outages or lack of issuer filings. Four new issuer-attested publication dates BAC Oct14, BRK-B Nov7, KO Oct27, NEE Oct21; no timing inferred. META and RIVN reportDate conflicts with actual text; remain withheld.
- Original/P1 expanded filing/consensus counts not measured; historical fixture/prototype coverage not relabeled as production. Existing provider historical reaction route untouched as a calculation; historical 1/3/5-day actual provider entitlement/price reaction cannot be independently validated without owner-approved live read-only check.

## Data providers and access / costs
No new mandatory API keys, subscriptions, scraping or AI. Existing BYOK and account isolation untouched. Official Finnhub free limited earnings calendar and surprise history, dedicated EPS/NI estimates depend on existing entitlement (official pricing https://api.finnhub.io/pricing-stock-estimates, terms https://finnhub.io/terms-of-service). No new verified numeric consensus coverage in any phase; all six versions live entitlement coverage **unmeasured**, not zero. Credential-free issuer guidance is not analyst consensus; public archives sometimes have company-collected consensus but not uniform usable period/freshness/permission. Keep N/A. Existing vendor P/E and forward EPS have period/quote constraints, but provider labels fiscal sequence and update timestamps may not be independently validated; prototype checks wrong/missing fiscal labels (5 tests), not wired into shared valuation route. Popup source tooltip corrects unsupported certainty; user-held BYOK only. No provider request increase on startup or preview. Existing vendor terms restrict cross-user sharing or redistribution; public availability and BYOK alone do not guarantee commercial/redistribution rights. No raw provider data distributed.

## Shared SEC rate architecture — chosen design, not activated
The independent architecture review compared local pacing, max-one Cloud Run, separate singleton, Cloud Tasks, existing RTDB CAS, new database/Redis. Singleton limit not global hard guarantee during revisions/surges; queue dispatch burst/duplicates/FIFO/timeout behavior cannot guarantee terminal network pacing; unnecessary new infrastructure. **Preferred conditional solution existing RTDB atomic CAS**, durable no-TTL serial permit with post-close 250ms spacing, max 4 starts/sec across *participating* producers, fail closed on 403/429/ambiguous release, bounded wait and manual verified drain/recovery. Not globally FIFO; bounded contention and fairness admission/recovery need owner-hosted proof. Existing named app now pins limited rule identity and exact DB URL, but rule scope/client impersonation, ADC, quotas, all producer participation and drain remain unverified. HTTPError closes under local lock; unknown close pauses >=600s. 38 dedicated offline tests (included in overall tests); cross-process durable test stand-in not hosted evidence. No rules/DB writes/permissions/activation undertaken. No extra service or new dependency; possible existing RTDB reads/writes on acquire/release/retries, free-tier consumption and actual bandwidth/cost unknown. No cost guarantee. See SEC_SHARED_GATE_PHASE5.md for official sources, fairness/recovery analysis and permission gates.

## Engineering, performance, exact preservation
Code remains isolated to Fundamental Intelligence and existing earnings pop-up, not the engine. True LRU, negative clock guard, current ticker/user/credential generation gating for late legacy responses, cancel pending reaction with AbortSignal (closed/reopened never paints previous response), exact provenance-aware core authoritative over legacy fallback (unverified class EPS not silently reinserted), reuse unchanged chart/ownership/limits, visible stale labels and compact wrapping.
- Six-version local normalizer medians (3 repetitions/issuer; not hosted latency or significance): matched13 Original 6.40 ms, P1 7.49, P2 8.24, P3 9.32, P4 9.64, P5 11.21; expanded15 6.66/6.58/7.83/9.02/9.12/10.27. Added integrity work small, not claimed faster. Per-field and per-issuer data included. Earlier phase warm actual hosted measurements unavailable, not inferred.
- Three paired offline frozen P4 vs P5 backend replays on prior13 × 2 archived routes: 78 paired issuer-service observations (3 independent run pairs, not 78 independent samples). Core p50 54.89→55.08ms; filing 135.44→132.28ms; warm combined 0.905→0.879ms. Descriptive only, pre-final date wording change; no hosted speed claim. Both archived routes preserved 13/13 legacy summary, 132 captured-file cold reads per service, **0** extra warm reads. Across new 15 strict captured path P4 and P5 85 captured reads/31 uncaptured paths; witness variant 87/29; two schema reads recover proof, no additional live index request. Actual public capture 149 network responses median 157.24ms, p95 545.54ms, max 4.307s; not dashboard latency, capture pacing excluded.
- Final 16 randomized paired **mock Linux Chromium** P4 vs Phase5 FI implementation, before unrelated production-main compatibility refresh: startup medians 165.70→166.85ms paired Δ −0.15ms [−3.50,+11.10]; first core 116.45→119.10ms, Δ +0.60 [+0.10,+1.45]; full 362.50→362.65ms, Δ +0.85 [+0.20,+1.40]; cached 8.10→8.70ms Δ +0.40 [+0.10,+1.20]. These paired offline values show sub-ms added work in popup, no conclusive startup change; not an absolute no-regression guarantee. All 32 pages zero expanded FI startup/auto-open requests, two cold, zero cached, exact progressive behavior and unchanged 15 startup asset +11 other mock requests. Earlier A/A and repeat intervals included zero. No native Safari/Edge or hosted latency claim.
- 150/150 original JS tests, then 154/154 latest main-compatible JS tests; 168/168 Python backend/accounting/filing tests (including optional prototypes and actual capture fixtures; no skips). 8 focused mock reliability checks. Exact quantitative replay 270/270 direct and 36/36 Worker comparisons, accepted/fallback/rejected cases, unchanged build SHA and all 26 unaffected runtime files byte-identical; only FI header cache-bust, FI JS and FI CSS modified in runtime. Preserve Account Vault, Advanced Research, Historical Validation, Market Calendar, Journal, watchlist, chart, existing provider connectivity and 2027 holdout. No dashboard sign-in. Existing unrelated browser smokes and calendar fixture diagnosis carried forward P4; latest JS tests pass, no new signed-in production claims.
- Desktop/mobile mock actual SEC replay 28 companies light/dark, no overlap/clipping; real captured filing values not live market data. Most previews compile full-height review images without changing actual panel dimensions; quoted live price/forward estimate unavailable deliberately. 
- No software dependency additions. Code size/review complexity changes documented in manifest. Optional 13F, forward consensus and latest-statement proof not active production routes. No source data retention or credentials changes.

## Owner-only validation and rollback
Not a deployment request. Current public production remains unchanged. For separate future explicit approval, independently retrieve exact currently serving backend revisions/source hashes, confirm protected RTDB subtree/IAM/ADC/client denial and exclusive producer participation, capture baseline endpoint timing and scope, validate owner-only hosted preview (IAP owner plus Firebase UID, no broad CORS/IAM or user data copying). Existing owner BYOK only, no new mandatory API keys, no AI. Run sanitized native Edge/Safari paired cold/warm with prior fixed metrics and uncertainty, actual provider entitlements and fiscal/quote timing, numerical parity, startup/charts/watchlist/Journal/Vault read-only. Verify rate concurrency/fairness/denial/recovery with pre-agreed conservative request budget, no paid test. If any authority/scope/cost/rollback ambiguity, stop. Previous Phase4 checkpoint exact, production untouched; candidate-only rollback simply do not merge. Actual future release rollback must pin exact immediate live Git commit and serving backend source generations/revisions and verify smoke without changes to other services. Detailed owner-only plan in PROVIDER-VALIDATION-PHASE5.md and SEC_SHARED_GATE_PHASE5.md.

**Recommendation:** Phase5 substantial reliability and structural filing improvement is ready for owner review, not production. Keep stale histories clearly distinguished; address arithmetic rounding discrepancy versus directly reported Q4 (or owner explicitly accepts), class/IFRS and missing sources, validate live provider entitlement and native/browser speed, and do not enable global gate until verified safe. Do not force an upgrade, new provider or new infrastructure. Next phase can focus on exact reported Q4 and dated source evidence for stale issuers, not feature expansion. Existing engine remains as-is. The independent production-main Advanced Research update was not made by this task and was preserved in the review-only compatibility refresh.

Private archive includes exact frozen adapters, comparative CSVs, report/source hashes, test logs, capture inventory and actual offline visual previews; raw owner SEC ZIPs not redistributed. All evidence is public source data and mock/isolated testing only.

Engineering size audit versus Phase 4: index 102,799→102,953 bytes; FI/Market Intelligence JS 186,432→189,991; desktop CSS 12,018→12,618. Combined +4,313 raw bytes, +1,107 reproducible gzip bytes (mtime=0). Backend four principal isolated modules (normalization, filing extraction, detail and reliability) +23,605 raw bytes; guarded accounting/reconciliation adds code, not a claim of code-size reduction. Existing dependencies unchanged; optional research-only tests/prototypes not shipped by base installers. Added work concentrated on explicit popup open.

## Late production reference drift and isolated compatibility refresh
At final read-only branch check, main had advanced by two commits to 551d04598c8eda1c077b131674618aecbdd1a46c, merge PR #63. No quantitative/Worker/calendar or provider file changes in that diff; it changed six files including the independent Advanced Research model selector and new model preference/acknowledgment tests. The Phase 5 branch is based on frozen Phase 4, so the exact latest-main changes were separately incorporated into the **isolated review files only**, without merging the review branch into main or deploying. Verified Advanced Research JS section byte-for-byte equal to the newly merged main; actual latest model selector HTML options and retention notice preserved alongside FI launcher, cache-bust suffix combined, latest model tests/readme/project-context exact. Latest main-compatible 154/154 JS tests, exact engine build/replay, and offline FI regression rerun. Earlier paired timings describe isolated FI changes against frozen Phase 4 consistent baseline, not a separate causal benchmark of PR #63. Existing frozen Phase 4 branch not modified. GitHub main SHA should be rechecked before any future owner-approved release.
