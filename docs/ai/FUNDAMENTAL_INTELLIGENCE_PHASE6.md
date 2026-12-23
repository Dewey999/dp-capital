# DP Capital Fundamental Intelligence — Phase 6 accounting precision and simplification
**Review only. No release authorized.** December 23, 2026. Phase 5 is frozen at c559c91b4798410e70e66430088d76a96b2bb59d on its own review branch; production main read-only reference 551d04598c8eda1c077b131674618aecbdd1a46c, including the recently merged Claude selector cleanup. All work isolated; no main merge/deploy, provisioning, authentication, user credentials/financial data, additional mandatory keys, subscriptions, paid requests or AI calls. Sealed 2027 holdout untouched.

## Summary
- Same 28 current issuers, one rejected predecessor retained as negative identity case. Identical original 13 / additional 15 / combined 28 financial datasets passed through all seven versions. The extra 7 official public TSM files were analyzed separately, no additional issuer and no change to matched normalizer data. Total 316 successful captured public SEC documents across the accumulated owner captures (309+7, one earlier confirmed label 404 excluded).
- **Two actual Starbucks Q4 discrepancies corrected in the displayed quarter** after exact current-quarter/fiscal-year/issuer/GAAP source corroboration. Original derived values remain accessible; annual and TTM stay untouched. Same direct proof verified AAPL, V and NVDA's earlier fiscal Q4 without changing their numeric revenue/NI.
- NEE and PLD now display a separate, directly verified September 2026 quarter card while older March-period historical/TTM data remains explicitly dated and separate. Source quarter evidence is extracted from already fetched XBRL, no extra network.
- Existing segment, earnings and Form4/beneficial values exact unchanged across all 28; registered-security-title annotations add explicit class context without inferring CUSIP equivalence or ownership aggregation. Foreign filing metadata 20-F/40-F/6-K included from existing submissions, no auto 6-K guessing.
- Cached popup reopen reduced from 10.70 to 7.55 ms median in randomized mock offline browser testing; actual DOM rebuild reduction measured. Startup request counts unchanged. Cold isolated filing adapter incurs extra integrity parsing, reported below. No actual hosted, live entitlement or native browser claims.
- TSM native-currency, Taiwan-IFRS quarterly and IASB-IFRS annual/ADR evidence verified independently in a **review-only** parser. Not blended into the live USD history, P/E, TTM or shared provider paths.
- Shared RTDB remains optional and unactivated. Same-worker local admission reduction from 17 to 2 DB transaction attempts under stress; durable CAS remains authoritative and recovery is fail-closed.

## Seven-version matched base financial coverage
Counts are populated slots from the same CompanyFacts/submissions and as-of cutoff, not proof of correctness or live coverage. Original = archived existing parser, not current serving source re-export. Base normalizer intentionally stays identical Phase 5→6: Q4 direct overlay and latest standalone card are presentation/evidence additions, not core rewrites. P1 low-quality additional values are not a promotion target. Rates should compare the same cohort, periods and accounting definition. A rejected XOM predecessor is not silently stitched.

### Original matched 13

| Group / metric | Original | P1 | P2 | P3 | P4 | P5 | P6 |
|---|---:|---:|---:|---:|---:|---:|---:|
| Quarterly Revenue | 74 | 96 | 96 | 96 | 96 | 96 | 96 |
| Quarterly Net income | 74 | 94 | 95 | 95 | 95 | 95 | 95 |
| Quarterly Diluted EPS | 74 | 76 | 76 | 76 | 74 | 74 | 74 |
| Quarterly Free cash flow | 0 | 67 | 75 | 75 | 75 | 75 | 75 |
| Annual Revenue | 0 | 54 | 54 | 54 | 54 | 54 | 54 |
| Annual Net income | 0 | 54 | 54 | 54 | 54 | 54 | 54 |
| Annual Diluted EPS | 0 | 54 | 54 | 54 | 54 | 54 | 54 |
| Annual Free cash flow | 0 | 39 | 44 | 44 | 44 | 44 | 44 |
| Ttm Revenue | 0 | 10 | 9 | 9 | 10 | 10 | 10 |
| Ttm Net income | 0 | 9 | 10 | 10 | 10 | 10 | 10 |
| Ttm Free cash flow | 0 | 7 | 9 | 9 | 9 | 9 | 9 |
| Ttm Gross margin | 0 | 4 | 3 | 6 | 6 | 6 | 6 |
| Ttm Operating margin | 0 | 7 | 6 | 6 | 7 | 7 | 7 |
| Ttm Net margin | 0 | 9 | 9 | 9 | 10 | 10 | 10 |
| Ttm FCF margin | 0 | 7 | 7 | 7 | 8 | 8 | 8 |
| Health Cash | 13 | 12 | 12 | 12 | 12 | 12 | 12 |
| Health Debt | 0 | 2 | 2 | 7 | 7 | 7 | 7 |
| Health Net cash | 0 | 2 | 2 | 6 | 6 | 6 | 6 |
| Health Current ratio | 0 | 11 | 11 | 11 | 11 | 11 | 11 |
| Health Debt/equity | 0 | 1 | 1 | 6 | 6 | 6 | 6 |

### Additional 15 (same Phase 5 capture, separate)

| Group / metric | Original | P1 | P2 | P3 | P4 | P5 | P6 |
|---|---:|---:|---:|---:|---:|---:|---:|
| Quarterly Revenue | 84 | 112 | 104 | 104 | 104 | 104 | 104 |
| Quarterly Net income | 84 | 100 | 100 | 100 | 100 | 100 | 100 |
| Quarterly Diluted EPS | 72 | 77 | 75 | 75 | 75 | 75 | 75 |
| Quarterly Free cash flow | 0 | 72 | 88 | 88 | 88 | 88 | 88 |
| Annual Revenue | 0 | 68 | 60 | 60 | 60 | 60 | 60 |
| Annual Net income | 0 | 62 | 64 | 64 | 64 | 64 | 64 |
| Annual Diluted EPS | 0 | 58 | 55 | 55 | 55 | 55 | 55 |
| Annual Free cash flow | 0 | 44 | 54 | 54 | 54 | 54 | 54 |
| Ttm Revenue | 0 | 13 | 11 | 11 | 11 | 11 | 11 |
| Ttm Net income | 0 | 11 | 12 | 12 | 12 | 12 | 12 |
| Ttm Free cash flow | 0 | 9 | 11 | 11 | 11 | 11 | 11 |
| Ttm Gross margin | 0 | 4 | 4 | 5 | 5 | 5 | 5 |
| Ttm Operating margin | 0 | 11 | 9 | 9 | 9 | 9 | 9 |
| Ttm Net margin | 0 | 11 | 10 | 10 | 10 | 10 | 10 |
| Ttm FCF margin | 0 | 9 | 9 | 9 | 9 | 9 | 9 |
| Health Cash | 14 | 11 | 11 | 11 | 11 | 11 | 11 |
| Health Debt | 0 | 1 | 1 | 3 | 3 | 3 | 3 |
| Health Net cash | 0 | 1 | 1 | 3 | 3 | 3 | 3 |
| Health Current ratio | 0 | 11 | 11 | 11 | 11 | 11 | 11 |
| Health Debt/equity | 0 | 1 | 1 | 2 | 2 | 2 | 2 |

### Combined same 28 (not a new sample)

| Group / metric | Original | P1 | P2 | P3 | P4 | P5 | P6 |
|---|---:|---:|---:|---:|---:|---:|---:|
| Quarterly Revenue | 158 | 208 | 200 | 200 | 200 | 200 | 200 |
| Quarterly Net income | 158 | 194 | 195 | 195 | 195 | 195 | 195 |
| Quarterly Diluted EPS | 146 | 153 | 151 | 151 | 149 | 149 | 149 |
| Quarterly Free cash flow | 0 | 139 | 163 | 163 | 163 | 163 | 163 |
| Annual Revenue | 0 | 122 | 114 | 114 | 114 | 114 | 114 |
| Annual Net income | 0 | 116 | 118 | 118 | 118 | 118 | 118 |
| Annual Diluted EPS | 0 | 112 | 109 | 109 | 109 | 109 | 109 |
| Annual Free cash flow | 0 | 83 | 98 | 98 | 98 | 98 | 98 |
| Ttm Revenue | 0 | 23 | 20 | 20 | 21 | 21 | 21 |
| Ttm Net income | 0 | 20 | 22 | 22 | 22 | 22 | 22 |
| Ttm Free cash flow | 0 | 16 | 20 | 20 | 20 | 20 | 20 |
| Ttm Gross margin | 0 | 8 | 7 | 11 | 11 | 11 | 11 |
| Ttm Operating margin | 0 | 18 | 15 | 15 | 16 | 16 | 16 |
| Ttm Net margin | 0 | 20 | 19 | 19 | 20 | 20 | 20 |
| Ttm FCF margin | 0 | 16 | 16 | 16 | 17 | 17 | 17 |
| Health Cash | 27 | 23 | 23 | 23 | 23 | 23 | 23 |
| Health Debt | 0 | 3 | 3 | 10 | 10 | 10 | 10 |
| Health Net cash | 0 | 3 | 3 | 9 | 9 | 9 | 9 |
| Health Current ratio | 0 | 22 | 22 | 22 | 22 | 22 | 22 |
| Health Debt/equity | 0 | 2 | 2 | 8 | 8 | 8 | 8 |

The combined 28 has 208 displayed quarterly slots in the normalized history (TSM no compatible US-GAAP USD quarter; 27 other histories have bounded slots). P6 raw quarterly revenue 200/208, NI 195/208, EPS 149/208 and FCF 163/208. P5 numbers identical. Original had 158,158,146,0 populated slots on same captures; relative counts +26.6%, +23.4%, +2.1%, +163 absolute FCF (relative undefined because baseline zero). Direct reported EPS exhibit recovery retained from historical phases yields 84/96 (old13) and 81/112 (additional15), total 165/208. P6 does not claim new core EPS coverage; Visa selected-class proof and TSM ADR evidence are review-only. P6 exact numeric comparison: zero changes to core quarterly/annual/TTM/health values across all 28.

## Independent headline accounting accuracy, direct versus calculated
For the original 13, exact same latest-period official filing instance checks (39 values): Original 36 exact, two same-period wrong-basis, one different period; P1 34 exact, two wrong-basis, one different period, two missing; P2–P6 39 exact. SOFI and WMT original differences are retained from prior verified consolidated-basis audit.

On 31 comparable expanded latest direct/derived financial values (25 direct XBRL + six independently verified fiscal-Q4 direct exhibit revenue/NI), Original 24 exact, six different period, one same-period difference; P1 28 exact, three differences; P2–P5 29 exact, two differences. P6 core still 29/31, but **displayed source preference yields 31/31** for this selected comparable sample. Across those 70 matched checks, original 60 exact, P1 62 exact, P2–P5 68 exact, P6 70 exact presented. Do not extrapolate checks to all financial values.

| Latest headline slots (same combined 28 × revenue, NI, EPS) | Phase 5 | Phase 6 |
|---|---:|---:|
| Independently matched exact current/direct display | 70/84 (83.33%) | 72/84 (85.71%) |
| Additional exact current standalone evidence actually displayed, not merged | 0 | 6 |
| Total supported current exact display or separate proof | 70/84 | 78/84 (92.86%) |
| Nonexact displayed derived values | 2 | 0 in tested headline cohort |
| Stale older values without separate verified latest card | 5 | 0 in tested headline cohort |
| Missing NEE current revenue | 1 | 0 (separate proof only) |
| Intentionally withheld compatible headline slots | 6 | 6 |

Absolute improvement +8/84 = +9.52 percentage points, relative +11.43% supported current headline slots in this matched audit, **not** core-normalizer coverage growth. Old histories remain stale where applicable; latest card provides separate proof. The six excluded slots: CAT parent-income mapping, BRK-B selected-class EPS, Visa selected-class EPS, and TSM comparable USD headline revenue/NI/EPS. TSM explicit separately reported ADR EPS is verified review-only, not injected into comparable USD display.

### Direct Q4 evidence (verified current and fiscal-year totals)
| Issuer | Q4 source | Phase 5 derived revenue / NI | Phase 6 presented direct revenue / NI | Δ |
|---|---|---|---|---|
| SBUX | [official exhibit](https://www.sec.gov/Archives/edgar/data/829224/000082922426000154/sbux-09272026xearningsrele.htm) | $9.1413B / $677.1M | $9.1412B / $677.2M | −$100k / +$100k |
| AAPL | [official exhibit](https://www.sec.gov/Archives/edgar/data/320193/000032019326000024/a8-kex991q4202609262026.htm) | $114.477B / $30.711B | $114.477B / $30.711B | exact |
| V | [official exhibit](https://www.sec.gov/Archives/edgar/data/1403161/000140316126000126/q42026earningsrelease.htm) | $12.139B / $6.002B | $12.139B / $6.002B | exact |
| NVDA (earlier Q4) | [official exhibit](https://www.sec.gov/Archives/edgar/data/1045810/000104581026000019/q4fy26pr.htm) | $68.127B / $42.960B | $68.127B / $42.960B | exact |

Starbucks direct FY values $37.9106B and $2.5267B exactly match trusted same-issuer annual facts. Original FY minus YTD yields $9.1413B/$677.1M; direct release differs by tiny 0.1M reporting increments. FY XBRL declares decimals=-5; prior YTD precision not captured, so rounding plausible but not proven. Source preference resolves displayed values rather than guessing cause or altering FY/TTM. Exact annual accession/source/currency basis and cumulative-difference operands with contiguous start are required; direct previously reported core values never overwritten. Changed YoY based on old derived value withheld rather than silently recalculated. Source labels show original derivation and direct release. Same already-requested bounded Q4 exhibit, no new route or provider request. If earnings-exhibit proof lacks same-year annual totals, class/issuer/period/currency scope or source, withhold. Four June/fiscal boundaries and negative/provider ambiguity considered. KO existing EPS proof unchanged. Visa GAAP Class A $3.19/$2.62 confirmed in official class-specific row, same-release GAAP reconciliation and independently registered title; corresponding annual $12.32/$10.20 match class-A dimensional annual USD/share facts. Review-only proof tested against wrong ticker/debt class, period and wrong annual/source. Live general Q4 path lacks already-captured exact annual instance, so generic multi-class runtime still conservatively withholds; no extra request or deployment promotion.

### Latest direct quarter card and stale vs irregular period
Previous Phase 5 warning preserved, NEE/PLD actual structured-history end 2026-03-31, latest completed verified 10-Q period 2026-09-30 (183 days). Staleness determined by actual issuer latest comparable filed period, not elapsed time alone; Costco's 16-week Q4 and other 52/53-week fiscal years preserved. Foreign 20-F annual periods not treated as US domestic quarterly clocks; current 6-K may be nonfinancial and must not automatically imply updated statements.
| Issuer | Independently verified July–September 2026 standalone latest quarter |
|---|---|
| NEE | $8.090B regulated/unregulated consolidated revenue; $4.775B parent NI; $2.28 diluted EPS |
| PLD | $2.387518B consolidated revenue; $817.103M NetIncomeLoss parent; $0.86 diluted EPS |

PLD separately reported common-stockholder earnings $815.734M are a different numerator and not substituted. Exact SEC USD, accession, CIK, single quarter, dimensionless parent facts and one registered ordinary common class required. Label explicitly "Net income attributable to parent". Proof returns only from already validated parsed XBRL, no second parse/network. Seven issuers qualify (NEE, PLD, NVDA, PFE, TSLA, UNH, XOM); five already-current issuers' 15 values match independent references exactly, so card does not duplicate them. Other 21 fail closed. No new joins of stale/current data, no re-estimation of 4-quarter/TTM. Source https://www.sec.gov/Archives/edgar/data/753308/000075330826000081/nee-20260930_htm.xml and https://www.sec.gov/Archives/edgar/data/1045609/000119312526436160/pld-20260930_htm.xml.

### Debt, negative cash flow and unresolved TTM audit
28-issuer debt/missing TTM table with exact sources, tags and dates in PHASE6-DEBT-TTM-AUDIT.md and private JSON. Base debt 10/28; Tesla additional separately verified same-filing debt incl finance leases $9.523B retained (11/28 total where evidence allows). No new comprehensive debt definition inferred. AAPL verified commercial paper $1.997B + term debt $9.906B current/$68.208B noncurrent = $80.111B explicit borrowing basis, **excludes separately reported finance lease liabilities** $1.456B, review-only; don't label generic debt or derive broad D/E. JNJ $44.651B candidate component sum lacks independently verified exhaustive balance-sheet presentation; XOM $34.250B candidate mixed debt/lease definition; no totals promoted. AMZN $180.887B reported LT vs $179.952B current + noncurrent; not silently combined. RDDT/SHOP missing explicit total not inferred zero. NEE raw latest borrowing data doesn't replace stale health period. All prior negative FCF/margins preserved (AMZN TTM −$46.892B, RIVN −$4.192B and operating margin −52.9475%; SBUX negative equity D/E N/A).

META TTM revenue quarter sum $241.606B vs FY/YTD $241.605B; PFE $63.625B vs $63.624B, gross $46.685B vs $46.684B; latest Q3 decimals -6, prior annual precision not captured, so retain N/A rather than rounding to force coverage. NEE stale NI $8.183B vs $8.184B not merged. NVDA previously source-reconciled TTM route preserved. Normalizer numerical parity retained; further exact direct/annual and source-precision work is a substantive remaining research direction, not a release blocker hidden as a success.

## Foreign, share class and analyst consensus
TSM exact supplemental official seven files all hashes/URLs/length verified. Review-only parser on actual official 6-K and 20-F:
- Taiwan-IFRS Q3 2026 TWD 1,494,243,284,000 revenue; parent NI TWD 763,064,422,000; ordinary diluted EPS TWD 29.43; direct issuer-reported **USD ADR EPS $4.60**; one ADR=5 ordinary shares. Prior same basis Q3 2025 TWD 989,918,318,000/452,301,407,000/17.44. No USD spot-rate conversion of corporate statements.
- IASB-IFRS FY2025 TWD 3,809,054,300,000 revenue; parent NI 1,697,604,000,000; ordinary EPS 65.47; gross 2,281,294,000,000; operating income 1,936,091,700,000; OCF 2,274,975,600,000; capex 1,272,410,500,000. Same annual evidence only: calculated FCF TWD 1,002,565,100,000; gross margin 59.89%, operating 50.83%, parent-attributable net margin 44.57%, FCF margin 26.32% (review-only). Taiwan-IFRS vs IASB IFRS distinct actual 2025 reconciliation; no annual-minus-YTD mixing. Four verified issuer reported Taiwan-IFRS ADR observations Q4 2025/Q1/Q2/Q3 2026 $3.14/$3.49/$4.31/$4.60; rounded figures, not spot conversion or IASB annual EPS. Do not infer forward P/E or current quote; no blended SEC TTM. The existing TSM US-GAAP/USD chart remains N/A deliberately; separate official 20-F and 6-K links now available. This fixed-accession parser is research-only, not live runtime; generic true financial 6-K selection, future issuer disclosures and native presentation need validation before promotion.
- SHOP observed 10-Q current US-GAAP/USD $3.742B revenue, $462M net income, $0.36 EPS all matched. Class A/B different voting rights, equal economic participation per source, no aggregate ownership inference; merchant/subscription revenue streams not separate business segments.
- Share-class reporting: existing 23 beneficial disclosures and 152 Form4 rows unchanged. New exact registered-title annotations 17 matching / 1 other (BRK-A on BRK-B) / 5 unresolved beneficial; 96 transaction-title matches / 56 unresolved. Derivative underlying separately matched 36/37; not direct share ownership. CUSIP equality and current ownership aggregation never inferred. 13F audit previously validated one manager’s bounded row, withheld ambiguous $1 discrepancy; no evidence of aggregate population or real-time holdings. Phase6 is annotation improvement, not new holdings coverage.
- No additional mandatory key or subscription. Prior Finnhub provider and earnings-date/estimate route unchanged; actual existing account-specific entitlements, quote age and market data not inspected. Live analyst consensus verified numeric coverage across all seven versions **unmeasured**, not 0. User BYOK stays independent, no provider cache cross-user sharing, no scraping. Previous official entitlement/pricing review and conservative fiscal labels/receipt timing prototype remain separate; actual provider data required before new consensus claims. No new numbers inferred from management guidance or issuer results. No new AI calls.

## Ownership, filings and consensus matched seven-phase evidence
Original/Phase1 expanded integrated extraction was not measured; do not treat missing measurement as zero. Phase2–6 replayed on the same captured public filings. Phase2 some allocations were emitted but not yet verified with final reconciliation definitions. Across the combined 28:
| Metric | Original | P1 | P2 | P3 | P4 | P5 | P6 |
|---|---|---|---:|---:|---:|---:|---:|
| Nonempty segment allocations, captured path only | unsupported | unmeasured | 12 | 12 | 17 | 21 | 21 |
| With two additional same-accession index-witness cases | unsupported | unmeasured | unmeasured | unmeasured | unmeasured | 23 | 23 |
| Captured Form4 rows | unsupported | unmeasured | 137 | 152 | 152 | 152 | 152 |
| Beneficial disclosure rows | unsupported | unmeasured | 0 | 23 | 23 | 23 | 23 |
| Date-only verified/parsed earnings events (version output; not all validated timing) | unmeasured | unmeasured | 4 | 22 | 31 | 35 | 35 |
| Selected registered-title annotations (beneficial rows) | unmeasured | unmeasured | unsupported | unsupported | unsupported | unsupported | 17 |
| Live consensus estimate coverage | unmeasured | unmeasured | unmeasured | unmeasured | unmeasured | unmeasured | unmeasured |

Original13 retains Phase5 12 full segment allocations, one structure-only, 91 insider rows, ten beneficial disclosures, 23 dates. Additional15 retains Phase5 9 strict captured-path/11 with offline index witness, three structures, 61 rows/13 beneficial/12 dates. One unsupported foreign segment TSM. A Phase2 WMT allocation was incomplete vs consolidated; counts emitted do not prove verified early accuracy. One-official-schema absence witness is not an assertion of live HTTP404. Expanded sample partial flags reflect intentionally bounded capture scope, no new live data requests.

## Shared SEC rate architecture — retain conditional, not activate
Phase6 independent audit: all six gate files matched exact frozen GitHub source before work. The optional gate adds a simple nonblocking per-worker admission before shared CAS; it can deny a local contender but cannot grant a permit. In deterministic 16-overlapping-call mock, Phase5 17 DB transaction callbacks (2 successful commits) vs Phase6 2 callbacks (same 2 commits), **−88.2% attempts**, same one simulated SEC request and 15 busy replies. No local poll, no retry, no change to token schema, terminal post-close 250ms gap or durable failure behavior. Independent workers still CAS. Main documented concurrency one suggests typical same-worker gain may be limited; this is deliberately stressed offline evidence, not hosted cost/throughput. Optional gate remains uninstalled. No TTL/auto lease unlock; if uncertain, hold and require verified operator drain, no fallback. Non-FIFO fairness and cross-worker contention remain hosted validation gates. See SEC_SHARED_GATE_PHASE6.md. Existing local guard/transport unchanged. No new infrastructure or paid tier. Firebase pricing documentation distinguishes Spark/Blaze download limits; example 100 opens/day × 10 uncached × 4 DB responses × assumed 1–5kB = 4–20MB/day; actual usage, headroom, rule behavior and egress unverified. Do not guarantee zero operating charges or configure resources. Preserve per-user BYOK and unrelated account data.

## Engineering and performance
The base normalizer source is byte-identical P5→P6. Optional open-only filing proof adds small bounded processing, never engine inputs. Reuse actual parsed XBRL: helper local median 2.77ms across 27 parsed instances (4.44ms on accepted, max 7.69ms) versus existing parse median 34.27ms; no extra parse or request. Latest proof still separated from history. Shared HTML parse now reuses one ContextTables parse for current/prior EPS plus direct financial proof when valid, unchanged independent standalone parser/fallback. 96/96 exact paired outputs across eight actual captured exhibits (12 randomized order pairs each), median paired local CPU reduction 41.38ms [−51.08,−31.06] descriptive bootstrap interval; all eight faster. Local parser benchmark only, not hosted speed or new accuracy. Earlier extra CPU observed on cold filing before shared parse; final matched backend results below. Retains original cache isolation/current-scope guards and no raw provider retention.

Seven-version same-capture core normalization medians (3 repetitions/issuer, local CPU only, no live network or cross-phase hosted claim):
| Cohort | Original | P1 | P2 | P3 | P4 | P5 | P6 |
|---|---:|---:|---:|---:|---:|---:|---:|
| Original13 |5.79|6.71|7.97|9.45|9.80|11.32|10.92|
| Additional15 |6.34|6.91|8.97|9.75|10.71|11.62|11.75|
| Combined28 |6.21|6.81|8.48|9.60|10.53|11.37|11.08|

Older phase actual hosted cold/warm/request and entitlement metrics unavailable; no fabricated rows. Actual captured SEC files not downloaded again. Reused bounded same-service raw flight and normalized compact caches. Keep legacy SEC route for fallback and provider earnings references rather than suppress required source when expanded data fails. Warm cache prepopulates both valid sections, exact existing Q4 cache gate; no transient empty legacy render on valid warm core; memoized quarterly presentation and earningsSources, no extra final redraw.

Final 16 randomized paired offline Linux Chromium runs P5→P6, mock provider network and identical fixture, all 32 pages progressive first core then filing:
| Metric | P5 median ms | P6 median ms | paired median delta ms [95% bootstrap CI] |
|---|---:|---:|---|
| Startup |180.20|170.70|−5.50 [−11.05,−0.30]|
| Core |125.90|124.80|−0.55 [−1.10,+0.35]|
| Full popup |395.70|397.55|−0.55 [−1.40,+0.50]|
| Cached reopen |10.70|7.55|−1.30 [−4.80,−0.70]|

Startup A/A identical-source directional bias −1.85ms [−7.40,−0.30]; don't claim actual causal startup speedup. Core/full intervals span zero. Cached reopen descriptive median −29.4%, paired improvement interval excludes zero; A/A cached −0.20 [−1.60,+0.90]. Deterministic DOM churn across four matched pairs: cold earnings source rebuilds 5→1 (−80%); cached source 6→2 (−66.7%), chart 3→2, health/margins/ownership/insiders 2→0, segments 3→0, reactions 2→1, filings 2→2. No source fallback removed; all mock runs unchanged 15 startup assets and 11 other route mocks, zero FI startup/auto-open, two cold open and zero cached open. These are offline not native/hosted provider times; final wording-only and guard-key refresh preserves logic and exact smoke; no generalized no-regression proof. 

Final optimized offline archived backend replay (same original 13 × two archived route adapters × three alternating run pairs; 78 paired issuer-service observations, only three run pairs and not independent issuer trials): P5→P6 core 52.251→52.932 ms, paired median +0.011 ms; filing 130.921→135.859 ms, paired +3.837 ms; warm combined 0.911→0.833 ms, paired 0.000 ms. Descriptive only, no hosted timing claim. Earlier unoptimized evidence variant had +14.632 ms paired filing; shared parser targeted that duplication. Both archived adapters exact legacy summaries for 13/13, identical 132 captured-file cold reads per service, zero warm extra reads. Final optimized Phase6 replay JSON semantically exact 28/28 versus pre-optimization Phase6 outputs. No additional external request in the replay, latest proof uses existing parsed instance; direct Q4 evidence shares existing exhibit. Expanded data capture scope differs from actual live routing and must not be treated as hosted call counts.

Size tradeoff: index 102,902→103,037 bytes; Market Intelligence JS 191,249→198,486; desktop CSS 12,618→13,171, combined +7,925 raw and +2,218 gzip bytes (mtime=0). Additional isolated backend source for direct financial proof and latest quarter evidence; all core normalization bytes unchanged. Runtime code is not smaller overall; reduced repeated parsing and render work, not a file-size claim. Optional foreign/selected-class/holdings research files not installed by base route installer. No new runtime third-party dependency. Current Advanced Research Claude selector source unchanged from Phase5 final current-main compatibility refresh. Shared UI calculations/valuation and Account Vault unaffected, with existing provider costs and permissions unchanged.

## Verification, reproducibility and readiness
- 191 Python tests (no skips on owner public captures) plus 154 existing JS tests = **345/345**. 11 focused synthetic browser reliability cases and seven actual filing display guard cases, late ticker/close race, exact 270/270 direct engine and 36/36 Worker comparisons, deterministic engine build and JS parsing. Same quantitative hash and no numerical change. 26/29 runtime assets byte-identical; remaining three FI scoped index, JS and CSS. Latest Advanced Research source section, current model picker/retention notice, and existing regression tests preserved. No authenticated production or sealed holdout access.
- Actual public SEC mock dashboard replay for all 28 companies in light/dark desktop/mobile; stale separate card, direct Q4 tooltip with exact original/actual values and source dates, share-class notes, no clipping. All previews marked offline SEC replay. Live prices, provider estimates and unavailable holdings remain N/A. No native Edge/Safari or hosted data validation.
- New evidence: 7 TSM public source files hash/size/URL-verified, captured actual two official quarterly sources plus four quarter releases/ratio and annual basis reconciliation. Source accessions and SHA256 in private JSON, independent actual tests. Review-only Visa proof and TSM native currency fixture are not runtime results. No account keys or paid requests.
- Frozen checkpoints and separate review branch: Phase5 c559c91 unchanged. Current main checked against 551d045 at final review, no merge/deploy/provision by this task. Before eventual release independently retrieve exact then-current serving backend source/revisions and rollback baseline. No claim that old archived backend is current service authority. Actual secure owner-only hosted plan remains prior explicit-approval gated, IAP + UID, exact credential scopes and owner-run native browsers. Preserve all other dashboard behavior, native compatibility and quota/cost/security, validate Finnhub/Alpaca live entitlements with sanitized logs, zero AI. RTDB rules, IAM/ADC, client impersonation protection, all producer drain/revision, global rate/cost/recovery need separately authorized validation; no infrastructure activated.

**Verdict: stay in review, not a release recommendation.** Clear Phase5 blockers on Starbucks presentation with exact direct proof, show current NEE/PLD evidence without altering stale TTM, improve class scope and cached reopen, preserve financial core and Shelf Lean. Remaining material uncertainties: hosted/native validation, SEC gate security and fair multi-instance enforcement, Finnhub estimate availability, generic foreign 6-K and class-specific EPS path, exact TTM operand precision (META/PFE/NEE) and comprehensive debt definitions. Further research should target these evidence gaps, not new UI features or forced coverage. No new obligations or premium APIs. Production is already satisfactory; no need to rush.

Private review archive includes exact frozen Phase1–5 normalizers, phase/source comparison CSV/JSON, latest headline coverage/status audit, source receipts, test logs, code, reproducible offline scripts, independent source/runtime audits, example actual SEC mock previews. Owner public capture ZIPs needed for replay are already supplied and not redistributed. This review is not investment advice or deployed market data.
