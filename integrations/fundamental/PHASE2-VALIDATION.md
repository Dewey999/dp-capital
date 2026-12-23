# Phase 2 financial data integrity and validation

> Historical Phase 1/2 review checkpoint. Superseded for current decisions by [Phase 3 actual validation](../../docs/ai/FUNDAMENTAL_INTELLIGENCE_PHASE3.md) and its source-specific reports. Retained for reproducibility.

## Release scope

Review-only code, no deployment, no live-dashboard login, no keys or subscriptions, and
no new Python packages. Archived serving-source compatibility confirmed for both
services; controlled dispatcher test used boundary stubs because Flask/Firebase are not
installed in this isolated environment. The current serving source still requires
read-only verification before any later approved rollout.

## Concrete accounting fixes

1. Prefer explicitly consolidated total revenue over an overlapping contract-customer
   subtotal: TSLA $28,046m total vs $27,557m contracts-only for Q3 2026.
2. For identifiable lenders, build **net revenue** from same-filing net interest
   income plus noninterest income. SOFI Q3 GAAP net revenue $1,385,099k, including
   $455,647k noninterest income and $929,452k net interest income; contracts-only
   footnote $163,396k is not consolidated net revenue. Never use that footnote as
   the revenue basis for lenders. Industry-style gross/operating/FCF values and
   current ratio are withheld when definitions do not fit.
3. NVDA reports capital expenditure through the SEC tag
   `PaymentsToAcquireProductiveAssets` (property, equipment **and intangible
   assets**). Previously PP&E-only extraction omitted this. FCF is OCF less
   issuer-reported productive-asset purchases, not identical to an issuer-defined
   adjusted free cash flow incorporating financing payments. Explicit tags are
   attached at field level. Do not aggregate across incompatible tags.
4. Derive Q4 only from FY minus an actually observed, coherent nine-month period.
   EPS remains reported-only. For TTM use four contiguous comparable quarters or
   FY + latest YTD − comparative YTD from the same current filing, with stable
   prior FY and identical tag. When rounded interim and annual figures lead to
   a discrepancy, cumulative path can supersede quarter sum only within a
   mathematically bounded, explicitly declared source precision. Without that
   precision or with a larger disagreement, withhold the conflicting metric
   and retain diagnostic amounts.
5. YoY requires same taxonomy basis, positive prior denominator and comparable
   exact fiscal duration and year-over-year period; no unsupported negative
   percentage change. Health metrics preserve one balance-sheet date/filing.
6. Cache only normalized public response and shared SEC submissions, not raw
   companyfacts. Per-CIK/striped locking reduces same-process concurrent duplicate
   fetches. Invalid/transient source response produces `partial:true` and is not
   cached for 30 minutes. Missing facts from valid payloads are inherent N/A
   and do not imply transport failure. Explicit cross-issuer mismatch fails closed.

## Official current-quarter values (filing observations, not live API output)

| Symbol | Latest reported period | Consolidated revenue USD | Net income USD | Diluted EPS |
|---|---|---:|---:|---:|
| NVDA | Oct 25 2026 | 115,844m | 65,287m | 2.70 |
| SPCX | Sep 30 2026 | 14,575m | 4,404m consolidated | 0.35 |
| TSLA | Sep 30 2026 | 28,046m | 787m attributable to common stockholders | Not independently transcribed |
| GOOGL | Sep 30 2026 | 127,577m | 26,468m consolidated; 26,170m after preferred dividends | 2.12 |
| SOFI | Sep 30 2026 | 1,385.099m net revenue | 240.989m | 0.18 |

Official sources: [NVDA 10-Q](https://www.sec.gov/Archives/edgar/data/1045810/000104581026000101/nvda-20261025.htm)
and [raw XBRL](https://www.sec.gov/Archives/edgar/data/1045810/000104581026000101/nvda-20261025_htm.xml);
[SPCX 10-Q](https://www.sec.gov/Archives/edgar/data/1181412/000162828026066880/spcx-20260930.htm);
[TSLA 10-Q](https://www.sec.gov/Archives/edgar/data/1318605/000162828026066775/tsla-20260930.htm);
[GOOG 10-Q](https://www.sec.gov/Archives/edgar/data/1652044/000165204426000084/goog-20260930.htm);
[SOFI 10-Q](https://www.sec.gov/Archives/edgar/data/1818874/000181887426000070/sofi-20260930.htm).
Actual CompanyFacts five-company field coverage remains unmeasured. SEC contact
environment configuration absent here; public search returned headers/truncations
for four issuer JSON responses, GOOGL URL inaccessible (tool reported Internal
Error; no alternate access attempted). No fabricated source contact, no live backend
credential use. No network latency claims.

## NVDA same-input actual-source-supported comparison

`xbrl_fixture.py` converts OFFLINE the filing specialist's official latest consolidated
raw XBRL instance (issuer ID and exact dimensionless context/units checked; SHA-256
in output). Historical reported statements are manually transcribed using named
acc/date sources to construct a bounded compatibility fixture, not a full official
CompanyFacts payload. Source proof and distinctions are retained in
`nvda-official-preview.json`. Test-only helper, not production fallback. Source
values are displayed as review sample, not live data. Q4 EPS deliberately N/A.

Comparison against exact archived legacy SEC parser (`legacy_comparison.py`) with
same fixture and network disabled:

| Field group | Archived legacy | Phase 1 candidate | Phase 2 |
|---|---:|---:|---:|
| Quarterly revenue | 5 | 6 | 6 |
| Quarterly net income | 5 | 6 | 6 |
| Quarterly reported diluted EPS | 4 | 4 | 4 |
| Quarterly FCF | 0 | 0 | 6 |
| Annual revenue/net income/reported diluted EPS, each | 0 | 3 | 3 |
| Annual FCF | 0 | 0 | 3 |
| TTM revenue/net income, each | 0 | 1 | 1 |
| TTM FCF and FCF margin, each | 0 | 0 | 1 |
| TTM gross/operating/net margins, each | 0 | 1 | 1 |
| Financial health cash/net cash/debt/current ratio/debt–equity (count of 5) | 1 | 5 | 5 |

The numbers are non-null output cells of the fixture only, not percentage data
coverage across actual five-company APIs. Three annual and six quarterly periods
are observed in this fixture; actual full API coverage can differ.

TTM NVDA revenue $361.808b; net income $226.257b; FCF $148.723b
(OCF $158.863b minus productive asset purchases $10.140b). Latest disclosed cash
$29.089b; debt $32.371b, net cash -$3.282b; current ratio 4.0837; debt/equity
0.12139. Source-declared million rounding allows tiny differences between quarterly
sums and cumulative values to be documented rather than fabricated. This is not
an investment recommendation or a forecast.

## Execution evidence

- `python -B -m unittest -v test_sec_fundamentals test_phase2`: 12/12.
- `python -B official_nvda_example.py`: assertions exact current Q3, exact TTM,
  no artificial Q4 EPS, generated preview + count file. Latest normalization-only
  timing (same modest fixture, n=50 per version): Phase1 p50 0.373ms / p95 1.040ms;
  Phase2 p50 0.590ms / p95 0.750ms. Small in-process ordinary timing, no runtime
  significance claim; not endpoint latency or full dashboard performance.
- `python -B legacy_comparison.py`: exact archived parser executed via injected
  data; no live provider. Output JSON counts.
- Actual archived HTTP dispatcher function after local candidate installation,
  with fake Flask response and Firebase boundary: authorized POST 200, warm replay
  total one raw facts and one submissions retrieval, auth miss 401, invalid
  origin 403, no additional provider calls. No real authentication/hosting test.

## Remaining release blockers

Fresh complete authorized CompanyFacts data for five tickers, actual hosted
route/authentication/cache/response timing, live browser performance, real
production source parity, and end-to-end independent data/filing validation.
The filing details specialist has separate isolated implementation. Nothing here
is a production deployment instruction.
