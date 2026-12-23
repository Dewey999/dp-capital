# SEC shared gate Phase 6 independent review

**Decision: keep the optional existing RTDB CAS gate unactivated.** The isolated Phase6 gate improvement reduces avoidable local contention traffic but does not change current dashboard behavior or resolve actual production prerequisites. No additional research into new coordination infrastructure is justified until owner-authorized rules/permissions and hosted observations become available.

## Exact Phase 5 reference

Retrieved six files at GitHub c559c91 using read-only connector. All matched local Phase5 review copy:
- sec_rtdb_gate.py 50f8a38e168454351e9a62966beff48b8ebf2a04
- sec_rtdb_transport.py 2b35dbcea9aa48ae284826926ff888005141b6da
- sec_gate_runtime.py 75b3020979322914455e27511d8e9fea394591ae
- install_optional_sec_gate.py f1dcc61d8c0052758c1255b1c7b5f20fef1245b2
- sec_reliability.py a4eef1e78ec0eba99400d5071243caad9d992365
- audit_rtdb_rules_readonly.py 869419073f11fa255deeeaf54fd6eea2d2577c8c

## Minimal improvement: local admission before shared transaction

Phase5 optional gate attempted RTDB CAS even if another thread in the same process was already performing a known SEC operation. Phase6 inserts one non-blocking process-local mutex per shared gate object, acquired immediately before CAS and released in a finally clause. It is **only an admission filter**; it can deny but never grant an upstream request. The existing shared CAS still grants one durable token, even between different processes and instances. Neither global token/epoch schema, .25s quiet gap, SEC transport, retry behavior, runtime wiring, cache nor local default governor changes. Current main cap/concurrency 3/1 means typical same-worker contention may rarely occur. Gate use remains strictly optional, no deployment.

| Deterministic mock burst | Phase5 | Phase6 |
|---|---:|---:|
| Distinct same-worker contenders simultaneously while leader is held | 16 | 16 |
| Actual simulated SEC starts | 1 | 1 |
| Busy replies | 15 | 15 |
| Shared transaction callback count | 17 | 2 |
| Successful commits | 2 | 2 |
| Final state | idle | idle |

15/17 = **88.2% fewer transaction attempts** in this intentionally adverse scenario, not a general or measured cloud rate/cost improvement. Successful leader still receives the same result. No concurrent waiter polling or automatic retries. Separate worker instances still try the shared CAS; test proves they cannot bypass. Interrupt releases process-local lock but leaves durable token held. Each contender may be denied immediately (including edge timing where Phase5 could have won shortly afterward). No FIFO or fairness improvement; busy should surface partial/unavailable data, not a false financial value.

42 offline tests passed, including Phase5's 38 and four new local admission tests; both archived backend installations with mocked Firebase and SEC still performed five allowed requests and one denial, no fallback. Run:
```
cd fund-rate-phase6
DP_PHASE5_GATE_SOURCE=../fund-rate-phase5/sec_rtdb_gate.py DP_FUNDAMENTAL_REVIEW=../fundamental-phase5-review/integrations/fundamental python3 -B -m unittest -q test_sec_rtdb_gate test_sec_rtdb_transport test_audit_rtdb_rules_readonly test_sec_cache_invalidation test_optional_sec_gate_install test_gate_hardening test_gate_local_admission
```
If Phase5 source is not distributed alongside this review, set DP_PHASE5_GATE_SOURCE to the verified exact source; baseline test skips otherwise. No actual cloud operation or throughput measured.

## Audit and simplification

- A single Cloud Run instance is not a strict aggregate bound (platform surge and old-revision overlap). Queue token buckets control dispatch rather than completed HTTP request spacing; ordering and duplicates are not rigorously deterministic. Keep existing RTDB conditional CAS rather than new queue/Redis/API. [Cloud Run max instances](https://cloud.google.com/run/docs/configuring/max-instances-limits), [Cloud Tasks limitations](https://cloud.google.com/tasks/docs/common-pitfalls).
- One local admission lock + durable CAS: both address distinct concurrency scope. Do not add token-bucket polling, automatic lease expiry, heartbeats, process-local grant fallback or rate increases. A crashed process or network ambiguity may leave gate permanently held; safety is intentional. Operator reset only after actual verified drain across all producers and minimum cooldown. Client request timeout alone does not terminate old worker. [Cloud Run timeout](https://cloud.google.com/run/docs/configuring/request-timeout).
- RTDB SDK may replay transaction callback or retry underlying HTTP; callback uses captured proposed token and no SEC side effects. Max 3 candidate callback invocations; only confirmed matching commit can send. Lost acquire acknowledgment may leave held with zero SEC requests, safe but unavailable; lost release acknowledgment never triggers repeat of the prior SEC call. A log cannot prove remote commit. The SDK's per-call timeout is not an end-to-end deadline. [Firebase ETag conditional write](https://firebase.google.com/docs/reference/rest/database), [Admin Python reference](https://firebase.google.com/docs/reference/admin/python/firebase_admin.db). No SDK configuration changed, no real SDK requests validated.
- Existing process-level same-key single-flight broadcasts success and failure, bounded waiting, no follower retry; installer removes earlier stripe lock that had serialized partial/failure into repeated cold fetches. Raw CompanyFacts same-CIK in-flight sharing already exists, raw facts not persisted. Distinct worker caches remain separate. Do not introduce distributed document caching, long-lived raw XML caching, or extra state for marginal theoretical improvement: no hosted duplicate-frequency measurement and raw filings can be 25MB each.
- Serialized gate can starve multi-document popups when another producer repeatedly obtains lease. Fairness queue would trade away simple fail-closed behavior and add polling/state/cancellation complexity. Gate cannot guarantee complete data under concurrent work. Existing progressive rendering/cache should remain; owner-initiated retry only; no automatic reattempt. Reassess only when actual hosted contention and section coverage metrics justify it.

## Incremental costs (scenario, not observed)

Firebase current Blaze table lists no-cost downloads up to 360MB/day (roughly 10GB/month), then $1/GB; Spark monthly limit 10GB, not unlimited; storage beyond included 1GB is $5/GB. Billing includes app traffic, TLS and protocol overhead, including existing journal and unrelated services. See [pricing](https://firebase.google.com/pricing), [billing](https://firebase.google.com/docs/database/usage/billing), [monitor usage](https://firebase.google.com/docs/database/usage/monitor-usage).
A successful grant/release normally involves two transaction reads plus two conditional writes (~4 HTTP responses); callbacks and transport retry can increase. Keep-alive reduces overhead but estimate actual usage with network metrics, not profiler payload-only totals. No actual production billing, free headroom, active connections, trigger/event overhead or regional service latency observed.
- Example 100 popup opens/day × 10 uncached SEC files × 4 responses = 4,000 DB responses/day. **Assumed** 1–5kB billable outbound per response including overhead => 4–20MB/day (~0.12–0.60GB/30 days).
- 1,000 opens/day same assumptions => 40–200MB/day (~1.2–6GB/month).
- 10,000 opens/day => 0.4–2GB/day: approximate extra download charge $0.04–$1.64 per day with unused 360MB daily headroom, or $0.40–$2/day if headroom already consumed; additional compute/network/auth/retries possible.
- These outcomes are sensitivity examples, not forecasts or limits. Cache-hit rate, popup traffic, response transport size, billing plan and actual aggregate headroom unknown. No cost guarantee or billing tier changes. Gate node itself is a tiny constant record, but listeners/triggers may duplicate download/work; inspect separately.

## Existing release gates

No rules, state, credentials, account login, production changes or 2027 holdout access. Need protected target plus rule-scope evidence for synthetic server principal (including unrelated paths and UID nonimpersonability), existing runtime ADC permission, exact RTDB node and current billing/usage headroom, root-wide listeners/triggers, all SEC producer/old-revision drainage and authorization for initialization plus hosted staged testing. Test actual acquisition/release wall times, contention/partial rate, network bytes, denial persistence and controlled recovery, no startup network changes. When a prerequisite is unavailable, leave the optional gate unwired and report uncertainty. Local process pacing alone is not a strict deployment-wide SEC bound.
