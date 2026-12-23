# Phase 7 independent SEC gate validation

**Verdict: preserve Phase6 architecture, add one optional malformed-header safety correction and offline adversarial tests.** Keep global RTDB permit unwired. No production/cloud/hosted access, credentials, rules change, provisioning, deployment or holdout access. No changes to default local pacing/cache, dashboard, engine, or unrelated provider requests.

## Evidence and changes

Starting source: local `fundamental-phase6-review/integrations/fundamental`, optional gate blob 9ce703f5e465fe70f18316a62011e5d301874ed0; all other existing files copied unchanged for isolated tests. Phase7 files to copy to integrated review:
- `sec_rtdb_gate.py` (only code change: detect repeated Retry-After or Date in actual HTTPMessage via get_all, no change to normal response path).
- `test_gate_failure_matrix.py` (new tests; dependencies: existing sec_rtdb_gate.py and test_sec_rtdb_gate.py, Python standard library).
- this report.

Reason for fix: Python urllib HTTPMessage.get returned only the first duplicate field. Synthetic retry-after 10s followed by 3600s produced Phase6 (600s, timingReviewRequired=False), a dangerously plausible short operator recovery hint. RFC 9110 defines Retry-After as single HTTP-date or delay-seconds. Duplicate single-value fields are malformed (https://datatracker.ietf.org/doc/html/rfc9110#section-10.2.3 and #section-5.3). Phase7 duplicate header case persists paused state with max-safe sentinel and timingReviewRequired=True. It cannot be automatically reset. Operator must obtain actual safe provider timing, verify global drain, and authorize recovery separately. Exact singleton header behavior unchanged. This is a conservative malformed-input hardening, not evidence of observed SEC behavior. Combined irregular/malformed header parsing and lack of actual provider validation remain caveats; no auto unlock.

## Adversarial failure matrix

Actual gate under local deterministic CAS stand-in (not real SDK/database). 6 acquisition outcomes × 7 reply outcomes × 6 terminal transaction outcomes = **252 cases**:
- Acquisition/terminal outcomes: confirmed, timeout before commit, commit then lost ACK, return idle (wrong for grant/pause, correct when release committed), two conflicts then confirmation, three conflicts then refuse.
- SEC outcomes: normal, 404, 403, 429, closed oversize, timeout, interrupt.
- 84 authorized initial sends; 168 acquisition-refused cases had zero sends. Confirmed successful initial replies: 6; confirmed typed-404: 6 (not silently converting timeouts/denials to absence).
- Final states before successor test: 108 idle, 128 held, 16 paused. Every independent successor was allowed only in idle and refused in held/paused. These deliberately balanced failure cases are not observed probabilities.
- Two separate value-equivalent ETag (ABA) stand-in tests: stale idle snapshot that becomes idle after another whole request and quiet still respects spacing, at t=0,.25; stale idle after denial cannot commit. In a secure store no authority may overwrite the gate, no reset to an existing epoch, and all previous producers must first be drained. ETag value equality alone is not a fencing token for SEC; this is why no automatic lease expiry.
- Negative fairness witness: adversarial timing gives A 16 consecutive wins while B sees 16 busy replies; subsequent explicit B succeeds after idle. Safety holds, FIFO/fairness not guaranteed. A queue/poll scheme requires separate evidence and adds state, cost, waiting and cancellation complexity; not recommended now. Existing UI progressive loading and manual retry remain best default.

Full **48 tests pass** (4.606s local suite), including original 42 tests, fault matrix, two ETag cases, fairness and duplicate/singleton header tests; archived adapters each 5 allowed simulated requests, 1 denial, no local fallback. Phase5 vs Phase6 local admission replay: 17→2 callbacks, both two commits, 1 SEC attempt, 15 busy responses. New runtime duplicate-header check had no cloud latency impact measured; host/real SDK absent.

Reproduction:
```
cd fund-rate-phase7
DP_PHASE5_GATE_SOURCE=../fund-rate-phase5/sec_rtdb_gate.py DP_FUNDAMENTAL_REVIEW=../fundamental-phase6-review/integrations/fundamental python3 -B -m unittest -q test_gate_failure_matrix test_sec_rtdb_gate test_sec_rtdb_transport test_audit_rtdb_rules_readonly test_sec_cache_invalidation test_optional_sec_gate_install test_gate_hardening test_gate_local_admission
```
The exact earlier reference is needed only for historical baseline callback comparison; test skips comparison if not available. Other tests remain valid. Actual backend archive tests use default local grok-backend/authoritative source root or DP_ARCHIVED_BACKEND_ROOT as in Phase6.

## Performance/cost

No real DB calls, SEC fetch, hosted p50/p95, bandwidth, cost, or user traffic measured. Suite total is Python offline wall time, not response latency. Adversarial duplicate header check only executes on denial; no normal-request extra DB or network ops. Existing phase6 local admission case eliminates 15 unnecessary known-busy transaction reads in the synthetic burst (88.2% callback reduction). Assuming 1–5kB billable outbound/response (illustrative, not measurement), 15–75kB per burst avoided, with normal Main concurrency1 potentially near-zero benefit. A normal successful SEC gate call has nominally 2 transaction reads and 2 conditional writes; .25s global quiet minimum plus SEC response and DB operation times; cannot advertise actual hosted speedup. Non-SEC and warm cache data unchanged.

Current Firebase pricing/usage remains the Phase6 scenario estimate. Read-only official Firebase docs: https://firebase.google.com/pricing and https://firebase.google.com/docs/database/usage/billing. TLS/protocol/other dashboard traffic and current account usage/free-tier budget unknown. Incremental per-popup estimate remains 4–20MB/day for 100 opens/day, 10 SEC misses each and 1–5kB assumed ×4 DB responses per miss. No billing guarantee, no resource changes.

## Release blockers and stop point

Do not add more coordination features until actual owner-authorized secure node, scope and ADC permission verified, all SEC producers including old revisions drain, billing and listeners checked, and hosted stage measured. Must explicitly verify gate-specific principal cannot be assumed by clients, rules cannot write through ancestor/descendant grants, and old direct fetches cannot bypass. Use only existing authorized infrastructure. No automatic recovery or retries; no deployment/activation approval sought here. The operator must verify old container termination and required quiet before manual reset. A timeout does not terminate previous Cloud Run workers (https://cloud.google.com/run/docs/configuring/request-timeout). Strict production aggregate SEC upper bound still **not established**, because installed production/default candidate is not this coordinated prototype. Do not claim a solved live global rate limiter. Further offline iterations are diminishing returns absent hosted evidence.
