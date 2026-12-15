# AI handoff log

Append a dated entry for every meaningful project checkpoint. Keep verified facts distinct from reported history and proposed work. Do not include secrets or personal data.

## 2026-12-14 — Cross-agent documentation foundation
- Inspected main at 477d803df516302d3b0f7a6aa2f1e6226b6b096b; compared with a1bff77417fc6c7ad23a7ab7c5f2a877cd402891 (eight later commits, UI files only).
- Reviewed root README, engine README/build, adaptive structure, strike selector, preset test and observational-validation README.
- Canonical AGENTS.md and vendor entry points created with context, engine/research history, and release guidance. Documentation only; no runtime changes. Current live deployment and test results were not independently reverified during this documentation task.
- Next: owner review of the documentation PR. Later, resume the separate observational validation branch (cloud activation pending). Preserve Shelf Lean as frozen baseline unless explicitly superseded.

## Entry template
Date / task:
Baseline and branch:
Changed files and behavior:
Tests and reproducible evidence (include omissions):
Release status / verified revision:
Risks, unresolved issues, and next step:


## 2026-12-14 — server-side account vault opt-in frontend preview
- Baseline: `3c8481e25019b0f24cd3b03b7416c3ec28f070c5`; engine bundle untouched. Branch `feature/account-vault-preview` is not merged or published.
- Preview flag `?vault=pilot` restores all three existing saved connections via authenticated metadata; stored keys are not returned to the frontend. The Finnhub relay waits for authenticated `ready` before subscribing. Normal URLs retain existing device-vault behavior. Preview is read-only (no save/replace/forget/disconnect controls), and deliberately does not erase old device credentials. It requires all three provider credentials already saved for an allowlisted pilot account. No private UID or credentials are in this change.
- Evidence: owner-provided staging console results show authenticated vault status, all three saved-provider requests passing and one live crypto trade received through the relay. JavaScript syntax parsing and six isolated mocked routing/account-scope checks passed. Full repository regression, authenticated browser preview, two-device/account isolation, mutation and cost/latency checks remain release gates. Public rollout and frontend mutation controls not implemented.
- Next: run repository regressions on this branch; review a restricted preview deployment on the existing approved origin, then complete account key management before production release. Existing production backend and main dashboard not changed by this branch. Keep saved credentials and old deployment for rollback.


## 2026-12-14 — managed account vault (release candidate)
- Base: ae0bf833895ada87a1d54884d1bce9cc84f1654b. Owner confirmed default-preview login from a fresh private session and authorized the account-storage release. No engine or production API calculations changed.
- Branch feature/account-vault-managed probes the authenticated vault on the normal URL, accepts partial saved-provider state, restores connections without exposing keys, and adds explicit verified save/replace, session disconnect, account forget and forget-all controls. Device-only rollback remains available with ?vault=device; unprovisioned users retain device storage after explicit backend ineligibility, and a transient failure does not silently restore local secrets. Existing device-local backups are not erased remotely. The server-side vault remains restricted to pre-provisioned accounts; do not expand the allowlist or cloud privileges indiscriminately.
- Evidence: prior preview passed 31 repository tests, browser smoke, all three authenticated provider checks and relay live trade; owner verified fresh browser preview. New branch syntax parsed and 13 isolated mocked lifecycle cases passed. Added persistent unit and browser mutation smoke tests; full candidate regression and browser execution are pending (requires full checkout/Playwright). Do not use real saved keys in destructive smoke tests. Account enrollment for additional users requires separate least-privilege provisioning of their secrets and server allowlist; no automatic public enrollment in this release.
- Release gate: test the exact candidate in Cloud Shell, then merge only tested head. Verify normal URL on a fresh session, maintain previous preview and production backend as rollback. Actual cloud relay/provider costs, concurrent connections and server-side mutation behavior are not fully live-tested. No secret values or personal user identifiers in repo.

## 2026-12-14 — prospective collector activated; owner status panel candidate
- Collector deployment and scheduler enabled by owner in Cloud Shell; 39/39 tests and three-symbol cloud smoke passed, create/duplicate/read guards returned 200/412/403. Old evaluator remains paused; first real capture and all scoring remain unverified. See OBSERVATIONAL_VALIDATION.md for contracts and outstanding exceptions.
- Main baseline fbb7857fada94ea89aa5d4ad5d527b8e8c684062; feature/owner-observation-panel adds a profile-menu modal and separate authenticated aggregate status reader. No engine, journal or provider routing modifications. Canonical AGENTS.md updated; Claude and Gemini already reference it. No personal data or credentials committed.
- Status-service authorization/integrity tests added but not yet run in Cloud Shell. Full repository and browser regression, dependency lock/review, actual service URL, owner/nonowner live access, account switching, and responsive UI remain release gates. New status service not deployed and feature branch not merged. Rollback is previous main baseline. Obtain explicit approval for new cloud resources and release; leave collector schedule unchanged.

## 2026-12-14 — owner status service release verification
- Runtime candidate `67929504885811310d59d2b096e15229bd058b56` passed 32 repository tests, 3 status-service tests, and all three browser smoke suites; frozen engine diff/build checks passed. The owner authorized publication. Only documentation changed after the tested runtime commit.
- Read-only status service deployed and serving 100% traffic on `dp-observation-status-00002-dkg`. Missing/invalid token HTTP 401; live owner browser HTTP 200 with the expected frozen engine, 127-symbol universe and no archived sessions yet. Valid nonowner denial is mock-tested, not live-tested. No changes to collector schedule or production engine. IAM propagation and non-root package file permissions resolved; eight moderate transitive dependency findings remain, no high/critical audit failure.
- Approved to merge PR #17; actual Pages delivery and owner UI still require verification. Previous main rollback baseline `fbb7857fada94ea89aa5d4ad5d527b8e8c684062`. First real scheduled capture, independent outcome scoring, historical data exceptions and dependency review remain open. Do not mistake status counts for accuracy.

## 2026-12-14 — Startup polish and history outage diagnostics (candidate)
- Base main `cf851b209a036f3efe0cce6c77cb9d2111750452`. Owner confirmed the validation menu is visible; screenshot shows TSLA historical references unavailable and saved-account market request HTTP 503. This is not explained by exchange closure alone. Exact failure and strict history audit remain unverified; do not bypass data quality, switch credential storage silently or modify production engine.
- Branch feature/startup-performance-polish aligns the validation menu with adjacent actions, constructs its dialog only when first opened by the owner, replaces the 700 ms vault-account poll with auth lifecycle events and preserves HTTP status codes for failed ordinary/recovery requests. Asset versions bumped. Existing vault and validation browser fixtures updated; no engine, cloud, collector, or credential contract changes.
- Release pending full unit and browser regression and startup timing comparison. Further optimization of hidden journal rendering and request sequencing requires measured evidence and focused regressions. No claimed speedup or backend fix yet. Rollback is the base main commit. Investigate the failing market service separately using sanitized diagnostics.
