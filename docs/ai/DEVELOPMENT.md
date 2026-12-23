# Development and release playbook

## Start
Use a full Git checkout, fetch refs, inspect git status and current HEAD. Confirm exact baseline and scope. Work in a named feature/research branch; preserve concurrent work. Use the repository's existing language/tooling; avoid introducing build or runtime dependencies without evidence.

## Tests
From the repository root:
```sh
node engine-src/build.cjs --check
node --test tests/unit/*.js
python tests/smoke.py
```
If reviewed engine source changes, run node engine-src/build.cjs --write, then --check and all unit tests. Never patch only the generated bundle. Browser smoke requires Python Playwright and Chromium; use existing documented setup. Full checkout required for historical comparisons. Run authenticated live checks for a production release when authorized; browser mocks are not live provider verification.

Engine tests should cover all four support/resistance tiers and both sides, missing evidence, strict outward major geometry, nonduplicated zones, all DTE presets/custom dates, weekends/holidays/early closes, session basis, stale/mismatched quotes, missing or split-affected history, price and evidence rounding, and UI/worker parity. UI changes require relevant responsive/theme smoke checks; verify cache invalidation when serving changed assets. Avoid logging secrets.

## Release gate
1. Prepare a narrowly scoped diff and PR with tests, exact commit, risks, and rollback plan. Report tests not run and why. Obtain explicit owner approval before merging/deploying runtime changes.
2. Capture current Git ref and actual serving deployment revision (frontend and backend separately). Confirm applicable workflow, service identity, project and environment; use existing deployment process rather than inventing commands. Do not modify IAM or provider secrets without approval.
3. Promote only the approved revision. Validate GitHub Pages delivery, browser assets/cache versions, authentication, provider connectivity, worker results, and all affected UI behavior. Check data quality and session gates. Verify actual serving revision before claiming release.
4. If failure, stop and present a rollback to the verified previous revision; apply rollback only within authorized scope. Never force-push or delete history as a routine recovery.
5. Update the handoff log with commit, tests, actual release state and any pending issue.

## Privacy and cloud
Public repo: keep only non-sensitive software documentation and code here. Store credentials in approved secret management, not Markdown, source, screenshots or shell transcripts. No personal financial holdings, private observations or licensed data. Use private storage for research artifacts requiring restricted access. No automatic promotion, recurring jobs, changes to costs, cloud policies, or production resources without explicit approval. A docs-only PR should not be merged into a deployment-triggering branch until the owner authorizes it.

## Software Update release metadata
Every production frontend release must publish a new unique build identifier and concise release notes together with the matching HTML and assets. Preserve the existing convention of changing the cache query for every changed local runtime asset (including matching preload and script URLs, lazy imports and worker dependencies). Then run:
```sh
node scripts/prepare-release.cjs "Concise release note" "Another relevant change"
node scripts/prepare-release.cjs --check
node --test tests/unit/*.js
```
The generator updates the embedded build ID and release.json, including a fingerprint of the dashboard runtime. The release-integrity unit test rejects stale metadata. No new GitHub Pages workflow or backend service is required. Publish the HTML, manifest and assets in the same commit. Verify both live manifest and embedded HTML; fetch changed assets at their versioned URLs and compare with the release. Roll back by reverting the release changes; if the updater remains in the reverted version, generate a fresh rollback build and notes. Installed apps may need one manual reload to acquire the initial updater. A suspended iOS app checks on foreground return; no background delivery is promised.
