# V5.1 observational validation — development only

This branch is isolated from the dashboard and production API. It starts from the
approved Shelf Lean commit a1bff77417fc6c7ad23a7ab7c5f2a877cd402891. It contains
no training, tuning, promotion, model writes, browser changes, scheduled jobs
or cloud resource creation. No live data collection has started.

## Implemented

- Read-only use of the exact technicalSnapshot API from the frozen engine.
- One logical premarket observation per symbol and exchange session; record
  completed-close price basis, history hash, timestamp, engine commit, eight
  tier/side slots, and all three strike slots per side for 1/4/7/14/30 calendar
  days. Preserve missing slots, source, quality, and actual expiry dates.
- Content digest and deterministic storage key; no backdating by the scheduled
  runner (which must supply real server time). The pure module accepts a clock
  for testability. Storage-level immutability must still be enforced.
- Outcomes use the existing engine's outcome function, not new structural math.
  Tentative observation windows: 1/5/10/20 full exchange sessions from the issue
  session for Immediate/Intermediate/Intermediate 2/Major respectively.
  These are proposed evaluation conventions, not engine forecast promises.
- Strict terminal OTM is close > put strike or close < call strike. ATM is not OTM.
  This evaluates theoretical references, not actual listed contracts or returns.
  Missing dates, unavailable strikes, untouched zones, and unverified split
  bases must remain separate from successes and failures.

## Before cloud activation

1. Verify frozen files and run tests from a full checkout:
   ```sh
   git diff --exit-code a1bff77417fc6c7ad23a7ab7c5f2a877cd402891 -- engine-src v9-engine-refactor.js assets/js/exchange-calendar.js
   node engine-src/build.cjs --check
   node --test validation/observational.test.cjs tests/unit/*.js
   ```
2. Recover the agreed 127-symbol manifest and existing server-side Alpaca SIP
   authorization and historical recovery/provenance contract. Use Secret Manager
   or existing service identity; never write credentials or observations to this
   public repository. Do not invent provenance or silently change feeds.
3. Implement collector adapter with bounded concurrency, pagination, retry,
   coverage report and per-symbol failure records. Use the same validated
   history/adjustment rules as production. Fail closed for holidays, stale data
   and insufficient history; do not backfill missed prospective observations.
4. Implement a private Cloud Storage archive. Create-only writes with generation
   match zero, no overwrite/delete privilege for collector, immutable observation
   objects and separate append-only outcome/report objects. Preserve input history
   or a secure reproducible input reference. A checksum alone is not immutability.
   Use an isolated Cloud Run job and least-privilege service account; no production
   deployment or modification permissions. Confirm retention policy and cloud cost.
5. After dry-run comparison with the dashboard, propose 09:20 America/New_York
   capture on exchange trading days and 17:30 evaluation. Holidays and early
   closes follow the exchange calendar. Runner must check real clock and deadline;
   late captures fail closed. Handle missing/changed corporate-action price
   basis explicitly; until verified, leave the observation unscored.
6. Freeze evaluation protocol before collecting scored observations, including
   equal-width/coverage-controlled benchmark zones, strike distance controls,
   per-tier contact, hold and useful reaction rates, coverage/availability,
   sample counts and clustered uncertainty (overlapping horizons and securities).
   Do not claim superiority from raw OTM rate or untested levels. Report
   provider failures, pending observations and unavailable slots separately.
7. Obtain owner approval before enabling scheduled jobs and recurring cost.
   A private report or owner-only dashboard view can follow. No feedback into the engine.

The first implementation is deliberately a library plus tests, not a running
collector. The cloud adapter, independent split-basis validation, storage,
scheduler, benchmark reporting, and live smoke test are pending.
