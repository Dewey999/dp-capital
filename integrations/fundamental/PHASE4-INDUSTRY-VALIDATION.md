# Phase 4 — Expanded industry filing validation

## Input integrity and scope
Owner public SEC industry capture + XOM successor + MSFT embedded labels/13F supplemental archives. **94 successful files** verified against exact manifest lengths and SHA-256; one explicitly captured MSFT standalone label-file 404. Archive hashes: industry 33bd29e2b723c844c4310a8391086c0dfb5315cc74f13a06f8ac786de3e1b041; successor c0319c706eef687bf14b1b99d762a235bd03580f26a52ddfd04d135ed34a40f0; supplement 1bcaef23b965bd2fa2c5fd1fa9cb49a0320ceabe40d40ae85265969c5d005335. The original five-issuer archive was revalidated separately; approved Phase 3 segment amounts, signed adjustments and transaction counts match exactly. No extra requests, dashboard login, production changes, paid keys or deployment.

Current symbols: NVDA, SPCX, TSLA, GOOGL, SOFI plus COST, JNJ, JPM, MSFT, RDDT, UNH, WMT, XOM. XOM old CIK 34088 is a predecessor **identity false**, zero filing requests and no current display. XOM current CIK 2115436 verified by SEC ticker identity and latest filing; histories not spliced. [SEC issuer successor filing](https://www.sec.gov/Archives/edgar/data/2115436/000119312526291990/d71068d8k12b.htm).

## Matched coverage (same eight current industry issuers)
Original production and Phase 1 had no filing route for these sections (not measured production-data availability; old UI path did not deliver these fields). P2/P3 experimental exact source replay comparison:

| Symbol | P2/P3 valid full segment coverage | Phase 4 full / structure | Reportable segment subtotal / signed adjustment / consolidated |
|---|---|---|---|
| COST | yes / yes | 3 full | $75.767B / none / $75.767B |
| JNJ | yes / yes | 2 full | $25.399B / none / $25.399B |
| JPM | no / no | 3 full, managed non-GAAP basis | $50.814B / +$93M Corporate -$735M reconciling / $50.172B GAAP |
| MSFT | no / no | 2 full | $92.279B / none / $92.279B |
| RDDT | no / no | single reportable structure only | no separately verified allocation; explicit standard count = 1 |
| UNH | no / no | 4 full | $154.641B / -$40.519B Corporate & Eliminations -$1.428B Optum Eliminations / $112.694B |
| WMT | no / no | 3 full | $188.821B / +$14M Corporate and support / $188.835B |
| XOM current | no / no | 4 full | $155.069B / -$42.045B intersegment +$140M corporate / $113.164B |

P2 WMT had nonempty $186.757B net-sales subset, not complete total revenue, so not counted as full. Valid charts **2/8 → 7/8** plus RDDT independently verified one-reportable-segment disclosure. Original five remain 5/5, combined 12/13 full + 1 genuine structure disclosure; not 100% allocated charts. No actual negative business segment encountered in this sample, negative-reconciliation coverage is real; negative business rows tested in controlled fixtures with table-only behavior.

### Source-confirmed generic repairs
- JPM [issuer segment schedule](https://www.sec.gov/Archives/edgar/data/19617/000162828026069523/R58.htm): operating segment qualifier plus standard Corporate/Material Reconciling Items; filing text explicitly managed basis/non-GAAP. Display gross reportable composition with signed adjustments to GAAP, not GAAP segment composition.
- UNH [issuer segment schedule](https://www.sec.gov/Archives/edgar/data/731766/000073176626000266/R24.htm): select explicitly operating-qualified segments only when exact consolidation proven. Do not double-count unqualified Optum subtotal. Preserve signed corporate/intersegment adjustments.
- WMT [issuer segment facts](https://www.sec.gov/Archives/edgar/data/104169/000010416926000174/R32.htm): entire total revenue equals reported net sales plus reported membership/other income for each segment and consolidated; explicit corporate/support $14M other income must itself reconcile. No residual plug or arbitrary corporate inferred.
- MSFT [filing detail](https://www.sec.gov/Archives/edgar/data/789019/000119312526436133/0001193125-26-436133-index.htm): standalone label XML genuinely 404; exact same-accession schemaRef XSD contains embedded label linkbase. Only confirmed 404 and exact relative schema path allow one alternate resource; no fallback on timeout, gate denial, 403/429 or generic errors. Actual Agents and Infra $76.795B + Devices and Consumer $15.484B.
- XOM [current filing](https://www.sec.gov/Archives/edgar/data/2115436/000211543626000020/xom-20260930.htm): complete exact standard U.S./Non-U.S. partition per business segment, no extra dimensions; each reported bucket present, summed segment amounts reconcile to independent OperatingSegments subtotal and separately reported adjustments. Upstream $31.156B, Energy Products $107.568B, Chemical Products $9.666B, Specialty Products $6.679B. Explicit partition-derived totals disclosed as such. No per-ticker runtime overrides.
- RDDT [issuer 10-Q](https://www.sec.gov/Archives/edgar/data/1713445/000171344526000116/rddt-20260930.htm): standard NumberOfReportableSegments = 1 across latest report period. No direct separately verified revenue segment allocation; no fabricated 100% donut. `segmentStructure` records one segment/end/filed/source.

### Insiders, beneficial ownership, earnings
Expansion eight current issuers: 35 Form4 rows → 35 (more precise metadata), 0 P2 beneficial rows → 6 P3/P4 bounded class-specific reports; latest JPM/WMT filings do not establish matching subject/class and remain unavailable. Original five unchanged 56 Form4 + 4 beneficial. Combined 91 rows, 10 individual class-specific reports, **no aggregate institution or insider percentage**. Added explicit public owner identifiers, filing period/form/row index, acquired/disposed text, direct/indirect text, ownership nature, derivative underlying security/shares, filing-level 10b5 checkbox. Known matching-period amendment ambiguity withholds original rather than combining. Reports may overlap; no aggregate.
Expansion date-only actual Item 2.02 release verification 1 P2 → 4 P3 → 14 P4. Original five unchanged 9. WMT primary 8-K says it *will issue* release, not verified completed; both dates withheld pending actual completed issuer exhibit. Actual XOM news release dated and furnished with Exhibit 99.1. Every verified date `timingVerified:false`; no AMC/BMO inference, stock-reaction calculation or claim.

### Financial-health evidence
Independent specialist module, shares already retrieved instance and labels, no extra SEC request. TSLA current/noncurrent combined debt+finance lease evidence $9.523B; only overlay missing core metric when same exact date/accession. No pure debt exclusion claim. Optional result includes exact reported cash/equity and calculated net cash/D/E where verified by specialist. Other issuers may be null.

## 13F actual paired XML verification (offline only)
Supplement 5/5 hashes verified. [McIlrath & Eck](https://www.sec.gov/Archives/edgar/data/1701714/000170171426000005/table.2026-09.xml): 962 entries, header and sum both $1,067,580,131, NVDA 27,331 shares/$6,241,753, period Sep30, filed Nov17. One verified manager-reported row only. [VY Capital](https://www.sec.gov/Archives/edgar/data/1628622/000119312526354400/57250.xml): 6 entries; header $46,951,289,146 vs sum $46,951,289,147. Actual SPCX row 271,811,500/$46,441,712,890, but strict offline validator **withholds VY entire report** due source $1 discrepancy, not silently presumed rounding. Nine associated manager indexes do not justify multiplying. No 13F runtime integration, no aggregate or delta snapshots. See PHASE4-INSTITUTIONAL-RESEARCH.md, actual_13f_validation.json, validate_13f_capture.py.

## Performance, no startup changes
Three deterministic in-memory replay runs (optional route only), excludes real network/governor/hosting. Capture transfer sum from owner's manifest is independent observation, not end-to-end dashboard latency.

| Symbol | Filing reads | Bytes | Owner summed transfer ms | Replay median/max ms |
|---|---:|---:|---:|---:|
| COST | 8 | 1,039,517 | 1808.15 | 35.14 / 35.34 |
| JNJ | 8 | 4,062,892 | 1436.95 | 141.34 / 175.05 |
| JPM | 8 | 15,347,931 | 3087.04 | 310.34 / 311.63 |
| MSFT | 9 (includes one 404 + schema) | 8,896,279 | 2533.17 | 117.54 / 123.16 |
| RDDT | 8 | 1,610,175 | 1620.11 | 49.30 / 50.24 |
| UNH | 8 | 2,334,660 | 1533.18 | 74.03 / 77.42 |
| WMT | 8 | 1,555,277 | 1314.24 | 52.92 / 53.43 |
| XOM current | 8 | 3,794,860 | 2210.67 | 111.86 / 113.45 |

SEC submissions and ticker directory shared cache separate. Redundant instance parsing eliminated. Real authenticated route, durable shared gate, frontend actual sessions and native browsers remain release gates; no production authorization implied.

## Files and tests
Runtime: filing_extract.py, sec_filing_details.py, beneficial_extract.py, financial_health_evidence.py, install_sec_filing_details.py. Offline only: institutional_13f.py. Replays and outputs: validate_industry.py + industry_phase2_full.json/industry_phase3_full.json/industry_phase4_full.json; validate_capture.py + actual_phase4.json (original five); validate_13f_capture.py + actual_13f_validation.json. **34 tests passed** including source-linked expected-output files and controlled safeguards. All expected literals restricted to test fixtures.
