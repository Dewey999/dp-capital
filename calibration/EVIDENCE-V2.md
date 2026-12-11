# Evidence v2 — review branch, not deployed

The original live engine, strike selector, probability layer, active policy and four-file frozen validation digest are unchanged. Existing reserved receipts and trial numbers remain immutable.

## Added

- An independent prospective close-basis development study, separated by calculation hash and active policy revision. It issues only after an exchange session closes and before the next session opens. The plan is frozen on first issuance; no missed dates are backfilled. Selected liquid optionable development symbols omit the existing reserved hash group.
- Calendar-aware history checks, split-adjusted history query and raw close reconciliation. Large overnight changes are flagged, not presumed to be splits. Split consistency is verified again when scoring outcomes. This protects the **new study**; the production market proxy must be inspected separately.
- Structural comparisons to a deterministic random reference in the same 0.25 ATR distance bin (same zone width and side), nearest completed five-bar pivot, and SMA 20/50/200. Outcomes use the same daily-close rules; compare held per eligible opportunity and expose unresolved/untested, missing windows, paired counts and distance differences. Approximate clustered intervals need at least 20 symbols and 20 calendar blocks on each comparison, and are not formal two-way inference.
- Actual current browser strike selector replay at 4, 7, 14, 30 calendar DTE, with separate put/call/tier statistics, terminal OTM, touch, adverse move, strike penetration, Brier and probability reliability bins. Compare with structure-blind expected-move strikes. DTE uses the last completed session on/before the calendar target, not a verified option expiry. No option premiums, listed contracts, liquidity, early assignment or P&L claims.
- Owner-only independent report inside Engine Performance. Existing resolved hold rate loses arbitrary success colors and shows unresolved encounters. New comparisons never mix with browser-captured observations or the frozen optimizer. No benchmark data is invented while collecting.
- Future frozen trial allocations use the lowest unused positive integer from an owner-sealed legacy inventory and immutable mirrored slot claims. No new IAM permission is needed. Legacy calendar slots stay spent, including failed/orphaned trials. Same summable alpha formula and validation gates. Duplicate or mismatched historic receipts block allocation for manual review. Existing active trials retain their stored number.
- Exploratory strength strata; no empirical multiplier is fit or applied. Counterfactual re-ranking must be designed and tested independently after sufficient observations. No shadow report can authorize promotion.

## Preflight

From a full git checkout of the review branch:

```sh
bash calibration/preflight-evidence-v2.sh
```

Runs both existing and new test suites, verifies frozen bytes, stages the proposed job image input locally, and reads the deployed market proxy source for the history audit. Does not deploy, push main, access API secrets, change scheduler or write any production study records. Full Node/Python suites must pass before a release. A future deployment must separately verify the existing Cloud Run configuration, use an immutable image rollback checkpoint, deploy the owner API only, and verify owner authorization. The production historical-data correction depends on the deployed proxy's actual handling of completed sessions and adjustments.

The scheduled sidecar has bounded issues (52, every seven trading sessions), scores at most two matured issue dates per job, and only starts with deadline headroom. Additional Alpaca calls, compute and private storage are expected. The owner report is descriptive, not a forecast, trading recommendation or evidence of profitability. No auto-promotion.

## Guarded release

`bash calibration/deploy-evidence-v2.sh` repeats all tests, verifies the exact deployed API source and market proxy history cutoff, builds an immutable job image, seals the legacy alpha inventory in the existing cycles/ namespace, and deploys only the owner API and evaluator image. The scheduler is paused only during mutation and resumed on completion or rollback. The recovery prefix for immutable independent study receipts is `scores/evidence-v2/`, covered by existing recovery rules. No live study receipts or production engine bytes are rewritten. The prior API source ZIP and image digest remain in a private Cloud Shell checkpoint. If any check fails, review the output before retrying.
