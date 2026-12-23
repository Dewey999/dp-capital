# Phase 8 accounting source validation

Frozen baseline: fundamental-phase7-review. Isolated candidate sec_fundamentals.py. Existing 28 public SEC CompanyFacts/submissions captures, identity verified; old XOM predecessor excluded.

## Matched output change

1367 → 1385 specified populated slots (see phase8-accounting-comparison.json). Only recovered missing values: CAT 13 parent-attributable net income quarters/annual, CAT TTM NI and net margin, XOM reported debt/net cash/D:E. No populated prior numerical value changed. No new SEC calls, dependency, dashboard access or deployment.

### CAT signed NCI reconciliation

Require identical accession, fiscal start/end, filed date and form for GAAP ProfitLoss, signed NetIncomeLossAttributableToNoncontrollingInterest, and NetIncomeLossAvailableToCommonStockholdersBasic. Consolidated ProfitLoss minus signed NCI must exactly equal independent common-income numerator. Direct parent NetIncomeLoss always preferred for any period. For latest Q3 2026, $3,286M minus −$1M = $3,287M, exact common-income witness. Label calculated and preserve all operands/roles. Annual and Q4 cumulative differences use same family, never subtract EPS. CAT reserved official reference JSON frozen before reading candidate outputs (SHA-256 9a69547cd0f5e620de1c3d82672db99806049743016fb1cfbc429cc39410449e) has 13/13 NI exact, existing 11/13 EPS exact (2 Q4 values unavailable rather than fabricated). TTM NI $11.831B; margin 15.2122%, calculated over same trailing period revenue $77.773B. Latest source https://www.sec.gov/Archives/edgar/data/18230/000001823026000057/R20.htm

### XOM current and noncurrent debt

New rule only when previously missing, non-bank, and standard GAAP DebtCurrent and LongTermDebtAndCapitalLeaseObligations (noncurrent by taxonomy) share exact same accession, date, period, USD. Never add separate lease facts, operating lease liabilities or debt carrying amounts. Source https://www.sec.gov/Archives/edgar/data/2115436/000211543626000020/xom-20260930.htm explicitly identifies the same two balance-sheet components as issuer debt: $4.523B and $29.727B. Captured raw SEC XBRL labels independently match. Sum $34.250B. Same filing cash $12.153B gives cash-only net cash −$22.097B; parent stockholders' equity $265.789B gives D/E 0.1288616158. Net cash is not automatically issuer-defined liquidity; D/E is not debt to capital. Other obligations excluded. Generic noncurrent debt/lease definition corroborated by SEC taxonomy rendering https://www.sec.gov/Archives/edgar/data/92122/000009212222000064/R24.htm. No XOM predecessor stitching.

### Negative findings / scope

JNJ official primary https://www.sec.gov/Archives/edgar/data/200406/000020040626000197/jnj-20260927.htm confirms loans/notes payable $8.852B + long-term debt $35.799B = $44.651B. Issuer says debt approximately $44.6B and compares against cash plus marketable securities, not dashboard cash-only net debt. Generic ShortTermBorrowings does not prove inclusion of all current maturities across issuers; current primary HTML not in capture. No automatic generic total or liquidity ratio promoted. AAPL term+CP partial basis remains separately identified; independently verified lease liabilities too, but no broad full-debt definition rule inferred. NEE cashflow has capex and capital investment subcategories not universally comparable; no FCF estimate. META/PFE rounding differences plausible; no automatic fallback without exact operand precision. Nonpositive equity and negative FCF retained as before. CAT historical Q4 EPS remains unavailable if direct official exhibit not captured/verified.

6 isolated accounting tests passed including source-date mismatch, missing/mismatched equity, wrong signed NCI, wrong common witness, direct-parent preference, exact official CAT references, and mock entrypoint with only existing two source reads.
