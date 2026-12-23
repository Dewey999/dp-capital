# Phase 3 refinement — actual owner-collected SEC filing validation

## Integrity and scope
Owner-provided `DP-Capital-Public-SEC-Validation.zip`, captured 2026-12-23 12:41:52 UTC. All 54 entries passed exact manifest SHA-256 and byte-length checks; submissions and CompanyFacts CIKs matched each selected issuer; all 15 sampled original Form 4 XML issuer CIKs matched. No requests were sent by this refinement. No credentials, dashboard login, production changes, or deployment.

## Matched Phase 2 versus refined Phase 3
Same raw capture, exact issuer, chronological latest reporting period; no ticker-specific runtime formula. Labels from actual XBRL label linkbase. These are **reported** revenue/transaction figures, not estimates.

| Symbol | Phase 2 reported segments | Refined reportable segments | Refined subtotal / adjustments / consolidated | Form4 rows old → refined | Dated beneficial rows | Verified earnings release dates |
|---|---:|---:|---|---:|---:|---:|
| NVDA | 2 | 2 | $115.844B / none / $115.844B | 5 → 5 | 0 | 2 |
| SPCX | 3 | 3 | $14.575B / none / $14.575B | 2 → 17 | 1 | 2 |
| TSLA | 2 | 2 | $28.046B / none / $28.046B | 8 → 8 | 1 | 1 |
| GOOGL | 0 | 3 | $127.383B / +$194M hedging gains / $127.577B | 12 → 12 | 1 | 2 |
| SOFI | 2 **incorrect subset** | 3 | $1.433808B / -$48.709M Corporate/Other / $1.385099B GAAP net revenue | 14 → 14 | 1 | 2 |

Actual complete segment coverage 3/5 → 5/5, not merely counting nonempty SOFI subset. Phase 2 SOFI wrongly represented $163.396m customer-contract revenue, omitting its lending segment; refined taxonomy uses standard `RevenuesNetOfInterestExpense` for complete reportable segment net revenues. When this broader net revenue exists, no contract-only fallback. Standard `CorporateNonSegmentMember` is separately reported; explicit `OperatingSegmentsMember` subtotal must reconcile. GOOGL uses standard `RevenueFromContractWithCustomerExcludingAssessedTax` segment amounts plus separately reported unsegmented `RevenueNotFromContractWithCustomer` (actual label linkbase “Hedging gains (losses)”), exactly reconciling standard `Revenues`. The code requires explicit same-period unsegmented component; refuses recognized dimensional non-contract components, mixed namespace or conflicting duplicate amounts, unmatched residuals, or differing candidate presentations. A signed corporate reconciliation never becomes a donut sector; positive segment weights use the disclosed reportable subtotal; actual negative business segments use table with no donut weights. No custom issuer-specific mapping enabled.

Official source links: [NVDA](https://www.sec.gov/Archives/edgar/data/1045810/000104581026000101/nvda-20261025.htm), [SPCX](https://www.sec.gov/Archives/edgar/data/1181412/000162828026066880/spcx-20260930.htm), [TSLA](https://www.sec.gov/Archives/edgar/data/1318605/000162828026066775/tsla-20260930.htm), [GOOGL](https://www.sec.gov/Archives/edgar/data/1652044/000165204426000084/goog-20260930.htm), [SOFI](https://www.sec.gov/Archives/edgar/data/1818874/000181887426000070/sofi-20260930.htm). Full exact amounts, periods, provenance and URLs in actual_phase4.json.

### Form 4
All 15 original XML documents parsed; 56 transaction rows, not distinct people or net changes. Display transaction and filing dates, codes, security type, direct/indirect status, filing-level plan checkbox, footnotes, official filing URLs, and value basis. Distinguish tax withholding, grants, gifts and exercises from sales/purchases. P/S means open market OR private. SPCX originals: [Dec18 gift, filed Dec21](https://www.sec.gov/Archives/edgar/data/1181412/000110465926139807/tm2632362-1_4seq1.xml), [Dec10 gift, filed Dec11](https://www.sec.gov/Archives/edgar/data/1181412/000110465926136663/tm2631805-1_4seq1.xml), [15 transactions in filing filed Sep24, report Apr18](https://www.sec.gov/Archives/edgar/data/1181412/000162828026063378/wk-form4_1790280657.xml) (10 M, 5 S). Submissions lists Sep30 amendment for Sep11 report period; distinct from sampled original report periods, linked but not counted. In general potential same-report-date amended original is withheld rather than merged. Transaction rows do not establish aggregate insider ownership.

### Beneficial ownership
One most recent Schedule 13D/G XML per issuer, exact subject CIK, single security CUSIP and class, event date, original filing date. Actual capture: GOOGL Vanguard Capital Management 7.48% as of 2026-03-31, filed 2026-04-29; SOFI Vanguard 5.34% as of 2026-03-31, filed 2026-04-30; SPCX Antonio J. Gracias 5.5% Class A as of 2026-09-30, filed 2026-11-16; TSLA BlackRock 4.96% as of 2026-09-30, filed 2026-10-27. Latest captured NVDA filing belongs to a different subject issuer (Nebius), correctly rejected, no ownership inferred. Beneficial class percentages may include convertibles, options or shared ownership; never aggregate/label institutional ownership or infer position changes. Institutional and aggregate insider metrics remain N/A. The bounded 13G integration is now enabled in review candidate because actual full XML verified.

### Earnings release dates
Nine dates verified via actual 8-K primary issuer filing text Item 2.02 and matching reportDate, not acceptance timestamps: NVDA 2026-11-17/08-26, SPCX October20/Aug4, TSLA Oct21, GOOGL Oct28/Jul22, SOFI Oct27/Jul29. TSLA Oct2 delivery/update does **not** establish earnings release and is withheld. Actual issuer text explicitly dated issuing/releasing results; GOOGL contemporaneous press release issuing clause includes furnished Exhibit 99.1 evidence. This does not establish release hour or AMC/BMO; every row `timingVerified:false`. No stock-reaction computation or actual options performance claim.

## Performance
Seven repeat deterministic replays on captured bytes, CPU and JSON processing with request callback in memory, no network. Actual owner capture elapsed sum is transfer observations, excludes governor wait; not production panel latency.

| Symbol | Optional filing-file reads | Bytes | Owner summed transfer ms | Replay median/max ms |
|---|---:|---:|---:|---:|
| GOOGL | 8 | 4,414,747 | 1507.44 | 113.21 / 133.93 |
| NVDA | 8 | 2,277,964 | 1380.65 | 54.28 / 57.33 |
| SOFI | 8 | 6,897,650 | 1627.05 | 152.66 / 189.68 |
| SPCX | 8 | 3,521,180 | 1894.98 | 77.43 / 81.21 |
| TSLA | 8 | 2,327,135 | 1303.55 | 56.98 / 61.05 |

In addition optional route uses shared cached SEC submissions and directory. No startup changes. Actual authenticated function/production user/browser performance not proven. Combined shared governor and route installation remains integrated specialist test requirement.

## Deliverables
- Runtime: filing_extract.py, beneficial_extract.py, sec_filing_details.py; offline installer install_sec_filing_details.py. Shared governor dependency sec_reliability.py from separate specialist.
- Offline replay: validate_capture.py and actual_phase2.json / actual_phase4.json; test_capture_expected.py plus existing tests. **24 tests passed**; expected numbers are test-only, not a runtime ticker hardcode.
