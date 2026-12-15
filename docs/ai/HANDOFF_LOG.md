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
