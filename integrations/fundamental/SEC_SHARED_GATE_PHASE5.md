# Phase 5: SEC access architecture independent review

## Verdict

Keep the Phase 4 local rate/cache guard unchanged except for the isolated HTTP-error resource-close correction. **Do not activate global gating or deploy.** The existing RTDB atomic compare-and-set (CAS) design is still the smallest candidate giving a defensible cross-instance bound, *conditional on a protected existing database, verified runtime permissions, exclusive participation by every producer, all ungated revisions drained, authorized setup and hosted validation*. Prefer a narrowly scoped named app over full-admin access. If these preconditions cannot be established, wait rather than provision anything or weaken the bound.

No dashboard login, production credentials, SEC requests, costs incurred by this work, cloud resources or holdout access. No changes to quantitative engine, BYOK, Account Vault, other integrations, backend deployment or GitHub.

## Source provenance

Read-only GitHub connector, exact commit 5c5d48a, six blobs matched local review copy via git hash-object:
- sec_rtdb_gate.py cb8cc477e38de8dbb30d14ce1844f00069fabda2
- sec_rtdb_transport.py 2b35dbcea9aa48ae284826926ff888005141b6da
- sec_gate_runtime.py 5f86595d3f2589d00a7aea677a93ecb06afb4cdf
- install_optional_sec_gate.py f1dcc61d8c0052758c1255b1c7b5f20fef1245b2
- sec_reliability.py f3be6a95446a66c2da6453c64c6706fd060d330d
- audit_rtdb_rules_readonly.py 869419073f11fa255deeeaf54fd6eea2d2577c8c

## Architecture comparison

| Method | Hard aggregate safety | Fairness and recovery | Relative complexity/cost | Decision |
|---|---|---|---|---|
| Existing per-process .5s after-response local lock | No: independent processes/instances; nominal Main cap 3 × 2 = 6 starts/s under one worker each, old revisions or worker duplication invalidate it | bounded local wait 5s; denial cooldown local only; restart loses cooldown | no new infrastructure, no extra DB | keep review-only, explicitly not global |
| Existing Main restricted to one instance | No: Cloud Run documents transient excess and independent revision counts; possible multiple worker processes | queue contention affects unrelated market/engine requests; cooldown lost on restart | no new service but significant production coupling | reject |
| Separate SEC-only Cloud Run singleton | No: same platform caveats; still needs durable coordination | isolated other traffic, but restart/old revision permits overlaps; additional service latency/cold start | new service/IAM/routing; costs unverified | reject |
| Existing Firebase RTDB conditional transaction on exact gate node | Yes under proof preconditions: one token, SEC response closed, monotonic quiet before release; no expiring lease; .25s minimum gap <=4 starts per moving half-open second | busy caller denied immediately (not FIFO), no SEC retry; explicit deny persists shared pause, ambiguous request/crash persists held until authorized drain/recovery | no new library/service or user key; two DB transaction operations per SEC attempt, nominal 2 reads + 2 writes plus conflicts/protocol overhead; incremental bandwidth/billing not verified | preferred conditional |
| Cloud Tasks queue with one concurrent dispatch, side effect dedupe | No as standalone: dispatch token bucket bursts, duplicate execution, no FIFO, worker can continue beyond timeout; queue tracks dispatch, not actual SEC request closure and cooldown | asynchronous backlog and job/result polling; extra durable dedupe/lease still required | additional queue/IAM/endpoint/job result state; free tier conditional | reject |
| New durable database/Redis/global scheduler | Could coordinate if correctly implemented with non-expiring lease/recovery | same stale-owner/cooldown problem; needs secure recovery | unauthorized new resources; unnecessary | reject |

Cloud Run docs explain revision cap exceedance and ongoing old requests (https://docs.cloud.google.com/run/docs/configuring/max-instances-limits), request timeout does not terminate container (https://cloud.google.com/run/docs/configuring/request-timeout). Cloud Tasks dispatch rate allows bursts (https://cloud.google.com/tasks/docs/configuring-queues), duplicate execution and no strict order (https://cloud.google.com/tasks/docs/common-pitfalls). Cloud Tasks first 1M billable operations per account/month no-cost, then $0.40/M, with payload size/other charges affecting actual cost (https://cloud.google.com/tasks/pricing); not justification to add a service. RTDB conditional write uses If-Match ETag (https://firebase.google.com/docs/reference/rest/database; https://firebase.google.com/docs/database/rest/save-data). Firebase no-cost limits and network accounting depend on actual usage plan (https://firebase.google.com/docs/database/usage/billing); no new charge guarantee. SEC policy aggregate 10/s across machines (https://www.sec.gov/about/developer-resources); explicit rate/access denial should pause ≥10min (https://www.sec.gov/privacy.htm).

## Findings and isolated refinements

1. **Least privilege gap in optional app.** Phase4 named app pinned project/URL/timeout and fixed path but its default ADC could have broader database access. Existing rule audit only covered gate subtree and ancestors; it does not certify authorization scope elsewhere. Firebase documents Admin SDK `databaseAuthVariableOverride` for limiting privileges to the rule identity (https://firebase.google.com/docs/database/admin/start). Phase5 optional named app requires exact `{"uid":"dp-capital-sec-gate-server-v1"}` override and pinned URL when making the store; it rejects old unrestricted app, null/wrong/extra auth, wrong URL, timeout, project. This is a proposed synthetic service identity, **not an actual account**, no key creation. It does not grant rights, and must NOT be taken as proof of least privilege: owner must verify rule behavior (including unrelated client write paths), ensure no client can assume reserved UID through user creation/custom tokens, verify actual SDK behavior with scope, and authorize any necessary protected path rules separately. If rules currently deny all access, candidate remains closed. No rule deploy script provided.
2. **Local SEC HTTPError body not explicitly closed.** Phase4 urllib HTTPError handling relied on eventual cleanup. Correction closes response under local lock before allowing next request. Close failure pauses local access for at least 600 seconds, honoring longer Retry-After on denial. No additional requests or fallback. 404 still typed as prior exact text only when close succeeded. No changes to available-data results, pacing, or caching.
3. **Immediate busy denial and durable hold are genuine availability tradeoffs.** Concurrent cache misses on different instances fail rather than wait/poll; no fairness guarantee or deterministic ordering, and ordinary connection ambiguity can require operator recovery. Do not sell this as responsiveness improvement. Do not weaken to finite TTL: stalled process could later send after lease reuse, and expiry cannot fence SEC itself. Optional popup is best served with cached successful sections, visible unavailable state and owner-initiated retry; actual hosted contention/latency remain unmeasured. No retries added. A bounded wait design with extra DB polling would need a separate evidence-based decision; not beneficial yet.
4. **Gate correctness remains conditional:** no untrusted client/other service may overwrite state; every upstream producer must use exact same protected node and epoch. Older ungated revisions cannot be fenced by epoch. Do not enable before verifiable termination of previously admitted ungated requests and their containers. Do not recover from held or paused based on deadline alone; verify global drain and required quiet period (including longer or ambiguous Retry-After). No reset routine in candidate.

## Tests

38 offline tests, all passed (4.415s): 34 prior tests plus 4 hardening tests covering response-body closure for 404/429, close failure fail-closed, missing/broad/wrong auth override and URL rejected before resolving reference, exact scoped configuration accepted. Both actual archived backend module installers still passed fake Firebase/SEC tests (5 successes and one denial each; no local fallback); no cloud calls, actual SDK auth test or native hosted latency measured. Reproduce locally with Python standard library only:
```
cd fund-rate-phase5
DP_FUNDAMENTAL_REVIEW=../fundamental-phase4-review/integrations/fundamental python3 -B -m unittest -q test_sec_rtdb_gate test_sec_rtdb_transport test_audit_rtdb_rules_readonly test_sec_cache_invalidation test_optional_sec_gate_install test_gate_hardening
```

## Release evidence still required

- Actual sanitized owner-side read-only rules review: gate target, ancestors/wildcards, descendants and *other paths* accessible to fixed synthetic identity; no public/client writes or broad read. Rules testing/emulation separately, no production test writes. Confirm reserved identity not assignable to ordinary accounts and runtime's auth-variable scoping.
- Existing ADC IAM effective rights and exact RTDB instance existence, billing/usage headroom, all database-triggered services/listeners. No new key/IAM/role/service/rule changes by this phase.
- Verify all SEC producers and old revision drainage; owner expressly authorize any gate-state initialization/deployment. Keep optional installer unwired pending approval.
- Hosted authorized staging capture: wall-time for acquisition/release, actual DB operations/bytes, concurrent cold popup success/partial proportions and tail latency, no bypass, pause persistence/recovery, no dashboard startup calls or payer credentials.
- No production migration solely to gain a strict rate bound unless those gates pass. Independent existing local guard remains an approximation; SEC limit does not justify knowingly claiming a global guarantee.
