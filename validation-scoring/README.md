# Isolated V5.1 outcome scoring — 2026 pilot candidate

No production deployment or schedule is authorized by this branch. Keep the original collector, archive and engine unchanged. The score is descriptive, not a forecast probability, and does not use the 2027 holdout. Both origin dates and outcome dates must be <= 2026-12-31. No automatic promotion.

## Protocol
- Exact frozen collector bundle, exchange calendar and ordered 127-symbol manifest are verified by digest. Use the research collector checkout at 2efb3122149422e9f227f5fa7576c9c46f3a8071 (engine a1bff77417fc6c7ad23a7ab7c5f2a877cd402891). No copy of market data or credentials belongs in Git.
- Verify archive digests, immutable snapshot/history links, manifest, capture timestamps and actual expiration dates. Keep missing securities and slots in denominators.
- Separate support and resistance by tier and side using 1/5/10/20 completed exchange sessions from issue. Use the frozen outcome function. Report held/contact, gap-through and useful reaction among known reactions, not "accuracy" on untouched zones.
- Separate 1/4/7/14/30 DTE, three strike slots per side. OTM is strictly terminal close > put or < call. ATM is not OTM. Touch uses daily low/high during the full issue-to-expiration window. Report average absolute relative strike distance, evaluated sample size and unavailable/pending/unverified/sealed counts. The slots are not 65/70/75/80% OTM probabilities, nor verified listed contracts or executable premiums.
- Small 2026 pilot reports descriptive counts only. Do not interpret correlated tickers or overlapping outcomes as independent binomial samples. Predefine comparison and clustered uncertainty protocol before opening any holdout. No 2027 evidence acquisition or scoring in this candidate.

## Independent evidence (release blocker)
A separately authenticated, trusted market-data adapter or reviewer must retrieve actual independently sourced OHLC and corporate-action information, with the same split-adjusted basis. The scorer **does not generate or independently authenticate upstream evidence**. No mere source-name string establishes independence; evidence storage must be restricted to the reviewed producer; review actual upstream API contracts, source entitlements, split semantics and price matching on live symbols before enabling. Existing unverified archived snapshots are never changed; a separate evidence record binds the batch and snapshot hashes, anchor and future completed sessions. Both providers must agree exactly on normalized OHLC; absent or conflicting evidence stays unscored. A split/basis change is withheld (no retrospective recasting). Strict agreement may materially reduce coverage; do not loosen it until a documented independent basis protocol is approved.

Private evidence file format: JSON array; each row has ticker, batchSha256, snapshotSha256, primary {source:"Alpaca SIP", adjustment:"split", bars:[{symbol,date,open,high,low,close}]}, independent {source:"Finnhub", adjustment:"split", bars:[...]}, actionReview {source:"independent corporate-action review", from:anchorDate, through:lastVerifiedDate, splitEvents:[]}. Include the archived last completed session and every completed session needed for scoring. No 2027 rows. The labels are candidate contracts, not verified provider capabilities. Do not create synthetic evidence for a live observation. Evidence must be private and actually independently retrieved; no reliance on the dashboard's own account vault.

## Local test
From candidate checkout:
```sh
FROZEN_VALIDATION_ROOT=/path/to/immutable/collector-checkout node --test validation-scoring/score.test.cjs validation-status/server.test.cjs
python tests/smoke_validation_report.py
```
Use the frozen branch's actual manifest. Offline pilot: node validation-scoring/score.cjs FROZEN_ROOT UNIVERSE_JSON ARCHIVE_DIR EVIDENCE_JSON REPORT_JSON. Output is create-only. Empty evidence means no outcomes, not a successful validation.

## Proposed cloud activation (NOT performed)
1. Owner review protocol and private evidence acquisition, test source entitlements, audit corporate actions and live collector logs. Review the Dec 18 failure reasons privately. Do not infer they were the same 19 as the earlier diagnostic.
2. Use isolated read-only archive/evidence access and create-only report permission scoped to reports/v1/<engine>/v1-2026-pilot/. Collector must not gain new privileges. Scoring job cannot write or delete observations; never change the original archive. Capture only aggregate logs. Environment: OBSERVATION_BUCKET, EVIDENCE_BUCKET, REPORT_BUCKET (same bucket as existing status service unless separately approved), FROZEN_VALIDATION_ROOT, VALIDATION_UNIVERSE. Cloud runner lists only December 2026 archive names, reads private evidence/v1/<engine>/<session>/<batch-sha>.json when present, writes separately named digest-protected report with ifGenerationMatch=0. Separate evidence producer still required; confirm its identity and IAM, do not use personal account credentials.
3. After approved provider verification, run one 2026-only shadow job, validate reports against source records, check zero/partial coverage, and verify costs, IAM and no holdout reads. Require owner approval before deployment/scheduling.
4. Approve a separate read-only status-service release, set ENABLE_VALIDATION_REPORTS=true only after checking private report integrity and access. Existing UI displays blanks with older server, and status reports are aggregate-only. Browser-test authenticated owner and non-owner before releasing UI. No change to callback, auth token or dashboard engine.
5. Schedule only after observed safe pilot; no 2027 scoring under this protocol. Freeze a separate future evaluation plan before opening the holdout.

Rollback: do not enable report reads; leave existing collector/status/UI deployed. Disabling scoring job/report feature never alters captured records.
