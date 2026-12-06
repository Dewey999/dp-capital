# DP Capital — performance-guided learning (shadow first)

This branch adds a second **development evidence pathway**, not an engine rewrite. Engine Performance grades focus research on weak areas; the optimizer continues to use the exact browser engine and independent Alpaca market replay to test bounded policy neighbors. Claude research collection, existing study receipts, grading rules, owner publication and rollback are unchanged.

## Evidence and safeguards

- Use only the active calculation policy's finalized five-session grades from the most recent 90 days. Count a symbol/date at most once; exclude pending, untested, inconclusive, missing or split-invalid grades. Do not add overlapping 1/10/20-day grades as independent observations. A focus symbol needs three resolved dates and two broken dates; cap the list at six.
- A grade is a diagnostic hint, never ground truth for candidate policies. Browser snapshots can be fabricated. No raw client price levels, Claude prices or client identities enter the paired optimizer. Reserved hash-group symbols are excluded from all guidance and shadow replay.
- Shadow reads the existing independent development score rows; no additional Alpaca/Claude request or raw-bar archive is introduced. It ranks only existing one-step policy neighbors on earlier development blocks (80% broad-panel utility, 20% focus utility) and checks the single chosen candidate on later blocks. At least six blocks, 20 broad-panel symbols and three focus symbols across two blocks in each partition are required. All four paired gains must exceed 0.005. Shadow focus may be retrospective: its result is exploratory, not release evidence.
- Shadow output is private at reports/performance-learning-v1/<revision>/latest.json, marked releaseEligible=false. No owner UI changes are included. If existing frozen development symbols do not overlap the focus population, the report remains insufficient rather than inventing evidence.
- Optional future activation: PERFORMANCE_LEARNING_MODE=guided may be explicitly configured by the operator after reviewing shadow results. It is OFF by default. Only a newly frozen plan can incorporate up to six performance-guided development symbols, inside the existing 12-symbol supplement cap and 48-symbol development panel. Frozen focus and protocol are archived before development. Existing plans, reserved populations, trials and release evidence are not changed. If guided selection is insufficient, use ordinary market-only selection. The existing independent 126-session trial and all release gates still apply; the evaluator cannot activate a policy. Removing the flag returns subsequent selections to ordinary behavior without modifying issued trials.
- No auto-promotion, AI calls, new scheduler, Firebase paths, UI changes or new cloud service. Existing storage and compute usage may increase slightly. Reports are best effort and do not change production calculations.

## Verify and stage (no deployment)

Run from the repository root at the reviewed branch:
```sh
node --test calibration/collector/test*.js
(cd calibration/evaluator && python -m unittest discover -v)
bash calibration/stage-performance-learning.sh
```
Install evaluator requirements first. The staging script verifies the existing calculation contract and copies the existing job and new module to a local temporary directory. It makes no cloud calls. Do not use the older tier-only release script for this change; its allowlist deliberately rejects broader updates. Before any future production deployment, review the job-only rollout, existing image rollback checkpoint, service permissions, and test results. Keep the guidance flag unset for the first rollout.

## Guarded Cloud Shell release

At the reviewed branch head, run `bash calibration/deploy-performance-learning.sh` in authenticated Cloud Shell. It checks the exact production base, runs all existing and new tests, builds a new immutable evaluator image, checkpoints the existing image, updates only the existing Cloud Run job image, checks the unchanged job configuration and scheduler, checks unauthenticated API responses, then fast-forwards main. A failed post-update check attempts image rollback if the job still points to the attempted image. No manual live evaluator execution or synthetic production observations. The first normal scheduled execution is the runtime verification; job readiness alone does not prove successful evaluation. Do not use the older full deployment script for this release. Shadow reports are not exposed in the frontend.
