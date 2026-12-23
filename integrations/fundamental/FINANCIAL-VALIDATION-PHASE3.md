# Fundamental Intelligence Phase 3 — financial statement validation

Review only. No deployment, dashboard sign-in, access to private account data,
new dependencies, subscriptions or API keys. The existing configured SEC contact
is not available in the agent environment. No new direct SEC retrieval was
attempted. The owner's controlled public evidence collector can reuse the
existing contact privately. Captured payloads must be provided before actual
five-company full CompanyFacts coverage is measurable.

## Q4 reported EPS

SEC CompanyFacts standard USD/shares report facts are selected for the exact
economic period. In addition to 10-K/10-Q, Phase 3 accepts directly tagged
EarningsPerShareDiluted in 8-K/8-K/A as a fallback if the primary source does
not have an exact-quarter reported value. A conflicting set of preferred values
is withheld. No FY-minus-YTD EPS and no non-GAAP estimates.
EPS YoY across separate accessions is withheld because consistent share-split
basis has not been proven. Quarterly/company histories can remain incomplete.

Official earnings exhibits independently confirm:

| Issuer | Actual Q4 period | GAAP diluted EPS | Primary SEC evidence |
|---|---|---:|---|
| NVDA | Jan 25 2026 | $1.76 | [8-K earnings exhibit](https://www.sec.gov/Archives/edgar/data/1045810/000104581026000019/q4fy26pr.htm) |
| TSLA | Dec 31 2025 | $0.24 | [Q4 update](https://www.sec.gov/Archives/edgar/data/1318605/000162828026003837/exhibit991.htm), [later five-quarter table](https://www.sec.gov/Archives/edgar/data/1318605/000162828026066738/exhibit9914.htm) |
| GOOGL | Dec 31 2025 | $2.82 | [8-K earnings exhibit](https://www.sec.gov/Archives/edgar/data/1652044/000165204426000012/googexhibit991q42025.htm) |
| SOFI | Dec 31 2025 | $0.13 | [8-K earnings exhibit](https://www.sec.gov/Archives/edgar/data/1818874/000181887426000008/a2025q4earningsrelease.htm) |
| SPCX | Dec 31 2025 | Unverified | [S-1 registration annual financial statements](https://www.sec.gov/Archives/edgar/data/1181412/000162828026036936/spaceexplorationtechnologi.htm) report FY 2025 EPS −$1.69, not quarterly EPS. |

A value disclosed in an HTML exhibit is not proof of CompanyFacts tagging. The
strict HTML parser is an offline independent review utility, not a production
fallback. It accepts only a clearly identified quarter-ending column and direct
reported diluted GAAP row; complex/uncertain tables deliberately return N/A.
Tested on a synthetic direct quarter-vs-annual table. Until actual exhibit
capture is admitted, parser coverage is unknown.

For recently listed issuers, audited pre-IPO annual standard facts in filings
S-1/S-1/A/424B4 are accepted only if equivalent periodic annual facts are
unavailable. Registration quarterly inputs are rejected. Separate-filing
registration facts are not used to derive Q4 or TTM when scope consistency
cannot be established. SPCX disclosed FY2025 revenue $18.674bn, net loss
$4.937bn, and diluted EPS −$1.69 in registration materials; common-control
mergers and share split make historical reconciliation especially important.

## Same admitted source data comparison

Latest NVDA official raw XBRL from Phase 2, plus identified historical
financial-statement values manually mapped from official filings, plus a
manually mapped exact-period GAAP Q4 EPS $1.76 from SEC 8-K earnings release.
This is a bounded offline source-derived fixture, not a full CompanyFacts
response. The display fixture and source provenance are explicitly labeled.

| Coverage cell, NVDA bounded fixture | Archived | Phase 1 | Published Phase 2 | Phase 3 |
|---|---:|---:|---:|---:|
| Quarterly revenue | 5 | 6 | 6 | 6 |
| Quarterly net income | 5 | 6 | 6 | 6 |
| Quarterly diluted EPS | 4 | 4 | 4 | 5 |
| Quarterly FCF | 0 | 0 | 6 | 6 |
| Annual FCF | 0 | 0 | 3 | 3 |
| TTM FCF | 0 | 0 | 1 | 1 |
| Financial health fields populated (out of 5) | 1 | 5 | 5 | 5 |

All builds received exactly the same admitted fixture. Published Phase 2 built
from the review branch source (including partial-profile correction), archived
legacy parser executed with network disabled. Source hashes and per-field
presence recorded in phase3-offline-comparison.json. No live coverage gain is
claimed. The fixture has six observed quarters, not a full expected eight.
Actual five-company CompanyFacts coverage remains unmeasured.

## Verified owner capture input

Run against reviewed owner capture ZIP using:

python -B compare_sec_versions.py --owner-zip /path/to/DP-Capital-Public-SEC-Validation.zip --output phase3-owner-evidence.json

Optional explicit frozen baseline module paths:
--legacy /path/to/archived/edgar.py --phase1 /path/to/phase1/sec_fundamentals.py --phase2 /path/to/published-phase2/sec_fundamentals.py --phase3 /path/to/phase3/sec_fundamentals.py.

ZIP is not extracted. Manifest must list exact universe and paths; verifies
successful archive entries, source URLs, CIK identity, bounded sizes, no
duplicates, byte lengths and SHA-256. Stops on integrity mismatch; missing
issuer pair is explicitly unmeasured. All four versions receive identical
as-of-2026-12-23 public captures. Source collector elapsed ms recorded separately
from 10 warm in-memory parser measurements; never equate normalization time with
hosted API/dashboard latency. Official exhibit strict parser result is separate from
manual evidence and does not overwrite CompanyFacts or production data. No
2027 holdout directory/calendar/price history accessed.

## Tests

- python -B -m unittest -v test_sec_fundamentals test_phase2 test_phase3: 15/15 passing.
- Actual archived dispatcher tested (stubbed Firebase/Flask/source boundary),
  auth denial and cached replay without repeat provider requests.
- Exact Q4 reported EPS 8-K fallback, conflict rejection, registration annual
  precedence, and split-safe EPS YoY tested.
- compare_sec_versions.py --nvda-fixture: measured bounded NVDA fixture only; all others explicitly unmeasured.
- Valid synthetic owner ZIP independently validated; missing issuer rejected.
- Production release remains gated on actual owner evidence and root's end-to-end
  verification. No new data acquisition or deployment performed.

## Owner-captured actual public SEC data — validation completed

Supersedes the earlier “unmeasured” coverage gate above for the five issuer
CompanyFacts/submissions captures. The supplied owner archive was 55 members,
SHA-256 9e211baf051453d05240174f5dc2d7344673ac937e08a56dced4ce764be172f4.
Every successful archive member was verified against its manifest source URL and
byte count/hash before use; each pair independently verified CIK. All 5/5 issuer
payload pairs were admitted, exact same as-of date and facts for each version.
Results: phase3-owner-evidence.json; aggregate: phase3-aggregate-counts.json.
Pre-correction Phase 3 evidence and module also preserved.

| Observed populated metric cells | Legacy | Phase 1 | Published Phase 2 | Phase 3 |
|---|---:|---:|---:|---:|
| Quarterly revenue | 28 | 36 | 36 | 36 |
| Quarterly net income | 28 | 35 | 35 | 35 |
| Quarterly diluted EPS | 28 | 28 | 28 | 28 |
| Quarterly FCF | 0 | 17 | 25 | 25 |
| Annual revenue / NI / diluted EPS (each) | 0 | 20 | 20 | 20 |
| Annual FCF | 0 | 10 | 15 | 15 |
| TTM revenue / NI (each) | 0 | 4 | 3 | 3 |
| TTM FCF | 0 | 2 | 3 | 3 |
| TTM gross margin | 0 | 2 | 1 | 2 |
| TTM operating margin | 0 | 3 | 2 | 2 |
| TTM net margin | 0 | 4 | 3 | 3 |
| TTM FCF margin | 0 | 2 | 2 | 2 |
| Financial health cash | 5 | 5 | 5 | 5 |
| Debt / net cash / debt-to-equity (each) | 0 | 1 | 1 | 4 |
| Current ratio | 0 | 4 | 4 | 4 |

Full source capture confirms no tagged Q4 EPS for the four issuers, so the
standard CompanyFacts runtime does not gain coverage. The conservative offline
official HTML exhibit parser did verify all 4 actual values (NVDA 1.76, TSLA
0.24, GOOGL 2.82, SOFI 0.13); this is separate supplemental discovery, not a
production fallback yet. A generic 99.1 exhibit discovery utility verified 10/10
actual latest 8-K primary documents and rejected ambiguous/external links.
Latest annual FY Q4 candidate selection identified corresponding four filings;
TSLA also has an earlier delivery release, so the bounded two-candidate policy
is necessary. No dynamic production fetch or hardcoded ticker-specific values.

### Actual latest financial figures, same official SEC capture

| Ticker | Latest period | Revenue | Net income | EPS | Quarter FCF |
|---|---|---:|---:|---:|---:|
| NVDA | 2026-10-25 | $115.844b | $65.287b | $2.70 | $43.832b |
| SPCX | 2026-09-30 | $14.575b | $4.404b | $0.35 | -$9.962b |
| TSLA | 2026-09-30 | $28.046b | $0.787b | $0.22 | $1.531b |
| GOOGL | 2026-09-30 | $127.577b | $26.468b | $2.12 | -$9.065b |
| SOFI | 2026-09-30 | $1.385099b GAAP net revenue | $0.240989b | $0.18 | N/A; lending-company industrial FCF not comparable |

Debt recovery uses explicit, auditable definitions and same filing/date:
SPCX $38.844b includes finance leases, SOFI $3.862925b is reported total debt
excluding deposits, GOOGL $126.118b reported long-term current + noncurrent
with commercial paper explicitly zero (other obligations excluded).
TSLA remains unavailable from generic CompanyFacts because unqualified
LongTermDebt may include current or not; official note confirms carrying
debt $9.267b excluding finance leases, $9.523b including finance leases.
Do not present note-derived amount as generic automated output until
filing-level corroboration is implemented. GOOGL gross margin recovery
60.8574% TTM uses consolidated total revenue and aggregate cost of revenue
on matching accession/period, not a fabricated margin.

### NVDA TTM rounded reporting discrepancy: explicit source evidence

Base Phase 2 and Phase 3 runtime withheld four NVDA TTM values after $1m
differences between four-quarter arithmetic and direct fiscal-year plus
current YTD minus prior YTD. This is the identified coverage regression vs
Phase 1, not an unexplained loss. The actual CompanyFacts response has no
declared source decimals. No guessed precision or generic tolerance added.

Review-only nvda_precision_reconciliation.py matched **32 exact facts** to
actual latest raw XBRL with declared decimal precision −6 and earlier official
FY/Q3/Q1/Q2 statements explicitly reporting in millions. Exact accession, date,
taxonomy, currency and amount must match, else no evidence admitted. No
companyfact value was changed. Separate nvda-ttm-precision-evidence.json verifies:

- TTM revenue $361.808b; net income $226.257b; gross profit $271.069b;
  operating income $239.090b; FCF $148.723b.
- Gross margin 74.9207%, operating margin 66.0820%, net margin 62.5351%,
  FCF margin 41.1055%.
- Each conflicting value differs by $1m, within explicitly declared source
  rounding bounds. Cumulative published path selected in evidence-only run.

These source precision supplements are not the default runtime and excluded
from base aggregate counts. This remaining precision-discovery gate requires
generic trusted filing-level evidence before release. Runtime still correctly
reports N/A when source precision cannot be established.

### Latency and regression tests

Owner capture actual public SEC network request elapsed times:
CompanyFacts 98.27–331.09ms, submissions 43.93–96.34ms. These do not include
hosted service overhead or user-visible loading. Local in-memory normalization
times are in evidence JSON (10 repeats; no statistical performance claim).
Actual runtime dispatch remained mock-auth boundary tests only. Network
capture did not run dashboard, backend deployments, or paid providers.

21/21 tests pass including exact latest 5-company figures, 4 real Q4 exhibit
parser values, actual 10 primary 8-K discovery links, and ambiguity / external
URL / non-GAAP rejection. Remaining SPCX annual statement coverage unavailable
in actual CompanyFacts; source registration proof is separate. No sealed
holdout, production services or user dashboard accessed.

## Supplemental captured Q4 discovery and optional bounded runtime helper

The six-document owner supplement (archive SHA-256
ba1d4812531ed53859d6d76cc2c9435c83b052b664787ee5a2e9633488909b7f) independently
verified all six file source URLs, byte counts and hashes. No archive extraction.
Four real Q4 primary 8-K forms were matched to the actual CompanyFacts issuer
submissions, generic unique Exhibit 99.1 links discovered, and existing actual
exhibits parsed: NVDA $1.76, TSLA $0.24, GOOGL $2.82, SOFI $0.13. See
q4-supplement-validation.json. Prior NVDA FY and Q3 official raw XBRL contexts,
currency, amounts and explicit decimal precision were independently confirmed,
replacing prior manually sourced precision evidence for those eight facts.
Q1/Q2 source precision remains manually verified from published consolidated
"in millions" statement tables. Default CompanyFacts runtime remains conservative
when that precision evidence is absent.

Optional runtime review helper (not deployed):

    from reported_q4_eps import recover_q4_eps
    result = recover_q4_eps(submissions, ticker, cik, q4End, fetch_bytes,
                            asof=None, cache_get=existing_sec_cached)

Return contract: ticker, reportedQuarterlyEps list, partial boolean, limitations.
An actual result has end, value, method=reported_earnings_exhibit, url, filed,
accession, primaryUrl, annualAccession. It is not a direct CompanyFacts EPS.
The frontend must apply only to existing exact end row when dilutedEps is null;
never replace existing posted value or infer a quarter start.

The request is appropriate only after explicit core-first user action/filing
details load and valueless latest annual-end quarter. The server independently
checks requested end matches actual latest original 10-K annual fiscal end.
No alternative old fiscal dates, no guessed quarter, no requests for SPCX with
no latest 10-K. It ranks at most two actual Item 2.02 filings nearest to the
original annual filing date; validates issuer CIK from the primary inline XBRL
and metadata; unique same-accession HTTPS SEC exhibit link only; exact fiscal
quarter and GAAP diluted EPS enforced. No hardcoded production URLs or values.
Stops after first valid exact release, at most two primary plus two exhibit
fetches. Any transient exception immediately returns partial, no automatic retry.
Uses existing authenticated backend's SEC governor and compact parsed result
cache by accession/end; no raw retention. An Item 2.02 amendment that could
change release EPS blocks retrieval; later annual amendment is disclosed (TSLA
actual amendment). No extra API key.

All four real owner fixtures succeeded with two cold archive reads each and zero
on warm injected-cache replay. These are read counts, not hosted service timing.
27/27 tests pass including exact malformed-period/no-annual no-op,
primary CIK mismatch, any non-GAAP heading, duplicate conflicting output and
8-K/A withholding. Actual production integration and deployment require owner
approval; no deployment performed by this audit.
