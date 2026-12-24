# Controlled production release / rollback plan — Terminal Phase 2

**The review is isolated. Do not interpret the saved branch as deployment.** The owner has approved production only after all applicable release gates pass. Current candidate runtime `3903a8230030e8111c0d1b29de1f6a408d8cfc78`, build `20261224.123618.390`, fingerprint `c9df333b664e226d7ebde84d9a42003a525123d0d0c8975d8724b51504ec16be`. Later branch commits add documentation and evidence only; verify individual runtime SHA-256 hashes in the benchmark receipt. Baseline exact rollback is `cfd94a894113f879f390e5ab47fd94e3e2fc0492`, Pages run 51540631697.

## Scope of production change

Only static GitHub Pages content. No changes to cloud functions, Firestore SEC gate, IAM, database rules, service configuration, credentials, provider entitlements or Account Vault. Existing 4,377 SEC statements remain byte-identical; the public integrity directory is sharded with two integrity checks and cache-busting digest URLs. No server patch should be included. The isolated backend microbenchmark from Phase 1 remains experimental, not release scope. No new runtime dependency, API key, AI usage, data subscription or paid resource. Keep the current production version of any independently updated FI files if main advances; don't overwrite the independent work.

## Required before merge

- Check `git ls-remote` for main and candidate. If main moved from the frozen baseline, reconcile the actual changes in an isolated branch and rerun all relevant checks; don't force-push. The protected holdout stays sealed.
- Verify full tests and exact engine/financial source parity; inspect all failed/rejected runs and the readiness report. Build identifiers, asset cache URLs and manifest must match. Do not regenerate release identity after locking unless deliberately requalifying a changed runtime.
- Test native Edge on Windows and Safari on macOS, including installed Safari Dock app, with cache/no cache, all themes, normal and high DPI, panel reopening, navigation, keyboard use, account/credentials boundaries, expiry and quote freshness. Linux Chromium/WebKit are not the native systems. Do not initiate any account login without separate explicit owner permission. Actual provider and account-vault flows require authorized user testing; do not bypass origin/security boundaries or cause chargeable research requests.
- Resolve material regressions, including any statistically meaningful FI or ordinary dashboard issue. Minor uncertain differences must be disclosed, not reclassified. A missing material check is not a pass. If native/live environments are not accessible, stop rather than making a success claim. Owner may decide whether to complete or explicitly waive specific checks after the evidence and risks are explained.

## Publish when unlocked

Use the established GitHub Pages `main` workflow and reviewed PR, not a new project or separate staging service. Open a PR from the review branch, record its verified runtime tree and expected main head; merge only once the above gates are resolved. Prefer merge commit for safe revert. Watch the workflow for the exact merge SHA and successful Pages deployment. Run `python perf/verify-public-release.py /path/to/exact-merged-checkout`, which checks public bytes/version only. Do the owner-authorized post-deployment dashboard and Software Update smoke: existing session update/reload, selected quotes, watchlist, daily/intraday chart and exact analytical values, Company Information (partial and complete), History/Calendar, Journal, Vault and account isolation. Stop on a material failure. No provider secrets or financial holdings in logs.

## Rollback

Revert only the release merge using an isolated rollback branch after verifying its first parent and all intervening changes; if squash, use ordinary revert. Never force-push or reintroduce unrelated changes. Restore corresponding runtime assets and version tokens, generate a fresh rollback build using the existing release generator, run `--check`, engine and relevant smoke tests, merge through the same deployment workflow and verify exact serving bytes. User approved rollback for material regression; don't touch backend or SEC gate for a frontend revert. No data migration exists to undo.
