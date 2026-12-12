# Audit phase 2 — offline candidates, not a live engine release

Phase 1 (PR #9, main 1fc6d2816f73374bd77438f7a85e6ead327d6e61) deployed the publication hold and journal fixes. The existing engine, frozen trial, scheduler and evidence job remain unchanged.

## Verified on Cloud Shell
- Original regression suite: 44 Node + 34 Python tests.
- Session candidate: 8 Node tests, including the actual engine snapshot.
- Horizon variance challenger: 2 Node tests.
- Statistical candidate and sensitivity: 5 Python tests.
- Total: 93 distinct automated tests. Synthetic checks are not evidence of higher realized market accuracy.

## Experimental results and limitations
- Session check uses the previously reviewed NYSE 2026–2028 schedule and the last 61 expected completed sessions. It rejects incomplete/future dates and suppresses live estimates on missing sessions. It retains historical-close estimates under the existing basic history checks. The original frozen engine is never modified. Calendar coverage, unscheduled closures, provider finalization and split basis require review before release.
- Integrated variance uses short variance over days 1–10, baseline over 11–30, long thereafter. This guarantees increasing total variance for positive inputs, not better realized accuracy. The paired scoring separates same-strike Brier errors from changed strike selection, distance, touch and coverage. It requires real-market evaluation before promotion.
- The order-invariant cluster candidate is an exploratory estimator, not a release protocol. On 500 simulations per null scenario it rejected 1, 5, 9, 12 and 25 times for independent, symbol, common shock, crossed unequal and serial shock designs respectively. The nominal first-attempt alpha is 0.0125, so the serial result is unacceptable for release. The sensitivity tool is explicitly non-authoritative; its precision flag is a heuristic, not a formal power guarantee. Fresh holdout and independent coverage/power studies are required.
- No new live API requests, scheduled workloads, calculation changes, or policy publications are introduced by these research files.

## Deployment investigation (2026-12-11)
Cloud Shell confirms the evidence-v2 evaluator image is pinned to sha256:f208927882fd4d44709a6463378a564a98eaf115a4286eb7a129392bd34ebd86, matching the evidence deployment checkpoint. Its build tag timestamp is 2026-12-11T19:52:26Z, later than the last scheduled run (2026-12-11T11:15:03Z). The next ordinary scheduled execution is 2026-12-12T11:15:00Z. Empty evidence storage before that execution is expected; the collector has not been verified in a scheduled run.

## Release gates
1. Verify the first normal evidence job and sealed plan/issue receipts; inspect logs if not issued.
2. Preserve the original evaluator image, frozen v1 contract, old evidence namespace and trial ledger. Do not overwrite or retrospectively backfill.
3. Review provider session and adjustment handling and specify a new browser observation provenance/version before integrating the session gate. Keep original receipts scoring under their pinned contract; separate new evidence namespaces when calculation behavior changes.
4. Test the release against normal and holiday fixtures, cached/worker/fallback clients, and existing observations; verify UI parity and rollback.
5. Evaluate variance challenger prospectively or with clearly labeled retrospective development data before a production calculation change. No statistical candidate or shadow result may authorize policy publication.
