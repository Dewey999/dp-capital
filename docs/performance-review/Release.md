# Controlled release procedure

## Scope

Dashboard build 20261224.120438.076 is an isolated review candidate. No scheduled task, cloud configuration change, API key, new server endpoint or database migration is required. All production dependencies remain unchanged. The backend patch is a separate experiment. Do not apply it as part of a Pages release.

## Before authorization

1. From a full clone, fetch origin and verify `git rev-parse origin/main` against the rollback SHA below. If it differs, examine intervening changes, coordinate with the Phase 19 owner and rerun the comparison on an isolated integration branch. Do not overwrite other work.
2. Confirm GitHub Pages is still served from the root of main and inspect `gh api repos/Dewey999/dp-capital/pages/builds/latest --jq '[.commit,.status]'`. Record both Git and serving revisions.
3. Run the regression, calendar, paired, worker and two-tab controls described in README.md. Confirm the runtime fingerprint with `node scripts/prepare-release.cjs --check`. If another frontend change is required, bump its versioned asset references and generate a new manifest and HTML together. Keep all 26 SEC index files and all 4,377 statement files. The application verifies both levels.
4. Require native Edge on Windows and Safari on macOS checks on a private, approved environment. Verify foreground return, mobile scroll and high-DPI zoom, chart overlays, keyboard controls, date boundaries, light/dark/device, and Journal Notes pagination. Repeat with and without browser cache. Use the existing approved HTTPS origin and an explicitly authorized test account for real providers. Do not weaken the origin guard. Compare provider timestamps, prices, position isolation and controls against the approved build. Validate selected-stock, SEC and Advanced Research failures without generating chargeable research requests.
5. Review the tail latency variation and Phase 19 status. Obtain explicit release approval for the exact revision. A branch push is not a production authorization.

## After explicit approval only

Open a reviewed pull request from the isolated branch to main. Prefer a merge commit for rollback. Recheck the head SHA immediately before merge. The established Pages workflow publishes main. Do not change hosting settings. Wait for a successful deployment of that specific SHA, then run `python perf/public.py .` from the matching checkout. Verify versioned chart, journal, calendar, worker and index files at the deployed URL, including subresource integrity. Exercise cold load, Software Update, reopening an installed client, sign-out, rapid security switches, NBIS annual and TOST quarterly statements, custom DTE, a closed exchange and a disconnected quote feed. Inspect browser errors, requests and actual computed levels. Stop on a mismatched revision, user isolation issue, stale data, authentication problem or numerical change.

## Rollback

The verified public checkpoint is `cfd94a894113f879f390e5ab47fd94e3e2fc0492`. The review ZIP includes that source tree. For a release merge, on a new branch from current main use `git revert -m 1 MERGE_SHA` after verifying the commit parents and all intervening changes. For a squash use a single ordinary revert. Restore versioned URLs, then run `node scripts/prepare-release.cjs "Restore prior dashboard runtime"` and the release and regression checks. Verify the restored analytical files against the checkpoint. Obtain approval for the rollback, publish through the same reviewed Pages process and verify the new serving ID and client refresh. Never force-push main. There is no production data migration to reverse.

## Cloud Shell

Use `bash perf/cloud-review.sh local` inside the extracted candidate directory to verify the baseline cache source hash, patch a temporary copy, compile, benchmark, run expiry and concurrency checks and reverse the patch. No service is touched. In an already authorized Google Cloud Shell, `bash perf/cloud-review.sh inspect tracker-807d7 us-central1` reads a restricted metadata field list only. It never initiates sign-in. The source project and region are taken from the dashboard API endpoint. Verify them before use. A permission failure is a stop condition for that inspection.

The complete deployed Python service, account configuration and traffic measurements were unavailable. No generic deployment command is safe from partial installer sources. A later backend release needs the exact running source, retained rollback revision, isolated provider tests, concurrency and upstream rate evidence, owner approval, then a separate canary and rollback plan. The local inverse patch does not roll back a live Cloud Run revision.
