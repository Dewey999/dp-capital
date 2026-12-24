# Phase 19 research on the Phase 20 baseline

This document describes research reproduction. See the handoff log for subsequent release status. The accompanying owner review package contains the measurements and source receipts. The public source tree contains code only.

Use a clean checkout at 1c7163d9950cf7c1c85d01ff549309af73cc34a8 with the supplied patch applied, or the local phase19-research branch. Keep all responses outside Git. Use Python 3.12 with lxml 6.1.1, Playwright and Chromium for review, Node for the real frontend selectors, and a separate virtual environment for the two providers. The product requires none of these new packages. The ZIP contains the exact optional environment lock. The watchlist, inputs and cutoff are in fetch.py and bench.py.

Run from the repository root on a machine permitted to make identified SEC public requests. Use an appropriate SEC contact user agent for your organization in the three download scripts. Run serially, respecting the shared SEC budget. Stop on denials. A fresh download can differ from this snapshot, including later amendments and ticker changes. The two provider adapters consume the whole JSON snapshot. Never treat a later rerun as the same vintage without checking hashes.

```sh
R="$PWD/research19"
node --test tests/unit/test-fundamental*.js
D=$(mktemp -d)
cd "$D"
python -m venv providers
providers/bin/python -m pip install edgartools==6.7.0 openbb-sec==2.0.0
python "$R/fetch.py"
python "$R/originals.py"
python "$R/exhibits.py"
python "$R/prospectus.py"
python "$R/verify.py"
providers/bin/python "$R/alternatives.py"
python "$R/bench.py"
python "$R/health.py"
python "$R/summarize.py"
python "$R/test_review.py"
CHROMIUM=/usr/bin/chromium python "$R/browser.py"
```

For offline independent review, enter the ZIP evidence directory after applying the patch. Run test_review.py, browser.py and summarize.py with the same absolute R. Preserve the original manifest separately before regenerating it. To reproduce raw extraction, collect the source documents first. The manifest hashes the original downloads. The ZIP omits raw issuer documents and provider software. No cloud API or account sign-in is used. Never run these review fetchers as production jobs.

The baseline module is read from the specified Git object. The targeted variant removes statement expansion from the candidate in memory. Both keep the original reconciliation and filing code. Browser replay uses the repository's local-only mock harness and public normalized data for five issuers, deliberately returning a 503 for filing details. The harness loads no live financial account. No test output represents an observed hosted API response.

The release extends the offline study with two reviewed public prospectus files under assets/sec. Run build_supplement.py in the replay directory to regenerate them and print the SHA-256 integrity pins. Confirm the issuer, filing dates, period labels and totals before changing the pins. The supplement is available only in Company Information historical displays. Do not promote it to valuation, estimates or trailing totals.

For the dated history preview, run build_history.py from the reviewed receipts directory. It exports only public SEC statement fields for the matched issuers, including approved IPO history, and prints content integrity pins. Verify source evidence before updating files, pins and versioned URLs together. Run tests/smoke_sec_history.py and the full Node suite before release. No automated refresh of the public files is configured.
