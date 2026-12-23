# SEC reliability and rate budget review — Phase 3

## Release decision: WAIT

No production backend, Vault, engine, data providers, Firebase, cloud settings, account credentials or sealed 2027 holdout were accessed or changed in this work. No live SEC requests were made by this specialist. All runtime code is an isolated review candidate. The owner later confirmed a legitimate existing SEC contact on the other backend and successfully captured five-company source files. **Cross-instance rate enforcement is not established.** The browser's explicit activation and independent data sections remain necessary.

## Official constraints

- [SEC developer resources](https://www.sec.gov/about/developer-resources) impose a combined ceiling of ten requests/second **across machines**, not a per-container allowance. [SEC privacy/access policy](https://www.sec.gov/privacy.htm) describes a ten-minute quiet period after rate restrictions. [EDGAR access](https://www.sec.gov/search-filings/edgar-search-assistance/accessing-edgar-data) requests a valid organization/contact user-agent, efficient retrieval and only necessary data.
- [Cloud Functions v2 service configuration](https://cloud.google.com/functions/docs/reference/rest/v1/projects.locations.functions) and [Cloud Run maximum instance limits](https://cloud.google.com/run/docs/configuring/max-instances-limits) explicitly warn that scaling caps can temporarily be exceeded and revision rollouts can coexist. Therefore even a configured instance cap is **not a hard global SEC budget**. NAT/static IP would not change the SEC's user-wide limit.
- [Firebase Admin transaction documentation](https://firebase.google.com/docs/database/admin/save-data) supports atomic multi-client updates. The existing archives depend on firebase-admin, but no existing Realtime Database or Firestore coordinator, endpoint URL, service-account write scope or billing headroom is verified here. No new service, dependency, permissions or datastore is authorized. Do not create one solely to check a box.

## Audit findings

1. Both archived `edgar.py` files use separate process-local lock and monotonic timestamp, start-spacing 0.5s. They limit about 2 attempts/s per process, but (2 × N) independent process streams can exceed 10/s at six or more concurrent processes. Even fewer nominal instances can briefly exceed limits during revisions/worker overlap, and other scripts may use the same contact. Owner read-only scaling metadata now supplies the actual configured instance bounds below, but worker process count and global runtime traffic remain unverified.
2. Phase 2 `sec_filing_details._bytes` reused private EDGAR state from the same process, but had no denial cooldown and separate transport code.
3. Archived `dpCapitalV1Api/market.py` has `cached(key,ttl,load)`; archived `dpCapitalVaultPilot/market.py` has optional `cache_if`. Phase 2 routes rely on the latter on both services. A stub accepting the extra keyword did not verify actual service compatibility. A deployment with the archived V1 signature would fail the optional route. The current serving source must still be verified.
4. The shared old cache protects reads/writes but not the load itself, so concurrent misses fetch duplicate requests. Phase 2 striped locking improved success-path deduplication for core/submission data, but a failing leader can still make blocked followers independently reload once released. Filing route lacked same-key single-flight. Directory fetches and legacy overlap can multiply requests.
5. Phase 3 owner read-only output indicated contact extraction from the Vault function's ordinary environment map was blank/invalid; no capture requests were sent at that step. A secret-backed env mapping can be absent from that map. Owner subsequently captured 54/54 SEC responses using the regular contact configured on the main function. Frontend public SEC routes use the main service with no saved-credentials/Vault selection. Thus the Vault blank field is **not established as a cause of main SEC unavailability**; no secret value access or Vault config change is warranted. Verify actual serving source routing separately.

## Isolated implementation

Files `sec_reliability.py`, `install_sec_reliability.py` (apply after the two SEC route installers, only in a fresh isolated exported backend), and `test_sec_reliability.py`:

- SEC-only compact JSON cache separate from every market/Alpaca/Finnhub/Claude cache. 128 entries, 8 MiB encoded payload, 2 MiB per entry, monotonic TTL, expiry and LRU, independently decoded values against caller mutation. Encoded size is **not** a total process RSS bound. Only public data; no user-key material or persisted files.
- 16 bounded result-level flights, 30s follower wait; one exact cache key leader, friends share partial/failure result and do not take over. Future manual request may retry. Raw CompanyFacts only an in-flight, shared read-only object (two concurrent flight keys, no persistence); JSON cap 24 MB and separate filing cap 25 MB. Raw parsed object expansion remains real memory cost; production resource profiling is still needed.
- Legacy `_summary` uses identical inputs and source selection; shares directory/submissions and simultaneous CompanyFacts fetch with new core. Its return calculation is unchanged. If legacy and expanded core loads are sequential, raw facts are deliberately fetched twice rather than retaining large raw data or changing legacy normalization. Filing results are compact cached only if complete. All old market cache behavior unchanged.
- Unified local JSON/XML governor: holds lock through request, body download and parse, then imposes minimum 0.5s quiet gap. 5s bounded wait to avoid permanent backlog. A single popup should sequence core then filing to avoid internally competing while still displaying core promptly. Other callers can receive a partial/busy result under sustained contention; no automatic retry. Explicit HTTP 403/429 opens a local circuit for at least 600s or longer provider Retry-After; no alternate IP, redirect, proxy, retries, or fake contact. Exact host/path allowlists. 12s inherited network I/O timeout (not a proven complete HTTP absolute deadline). Runtime changes are only SEC modules.
- This code is **process local**, not cross-service/global. Do not claim that the local cooldown enforces a shared SEC pause after cold restart or a denial by another instance. It is a conservative isolation candidate, not a production release gate waiver.

## Verified owner configuration and nominal rate bounds

Owner read-only metadata (no production changes, no secret values):

| Service | Reported state and revision | Configured max instances | Max concurrent requests per instance | Timeout | SEC role |
|---|---|---:|---:|---:|---|
| dpCapitalV1Api | ACTIVE, dpcapitalv1api-00034-vuz | 3 | 1 | 300s | Main for public SEC requests; legitimate ordinary contact verified by owner capture |
| dpCapitalVaultPilot | ACTIVE, dpcapitalvaultpilot-00015-zob | 1 | 4 | 300s | Not the public SEC route; ordinary SEC contact absent; secret-backed mapping not inferred |

Concurrency is HTTP requests per instance, **not Python worker process count**. Three max instances does not prove exactly three independent rate governors, nor does concurrency=1 prove a single worker/process. It also means same-process deduplication is unlikely to remove concurrent demand on the ordinary Main route at the currently configured per-instance concurrency; local directory/result caching still applies across sequential warm calls but not between instances. Do not increase service concurrency solely to showcase single-flight benefits.

Local post-completion spacing `d` ensures at most `ceil(1/d)` request starts per process in any half-open 1-second window, ignoring the response time (which can only increase spacing). The following bound assumes exactly one active governor per instance, no transient autoscaling overshoot/old revision overlap, and all request paths use that governor.

| Quiet time d after body/parse | Starts / process / moving 1s | Nominal Main (3 governors) | Hypothetical Main + Vault (4 governors) |
|---|---:|---:|---:|
| 0.40s | 3 | 9 | 12 |
| 0.50s (tested candidate) | 2 | 6 | 8 |
| 0.75s | 2 | 6 | 8 |
| 1.00s (additional conservative option) | 1 | 3 | 4 |

Long-run averages are lower with actual HTTP latency, but burst limits should not rely on observed network speed. The 54-request owner capture generally measured 40–695 ms per HTTP fetch; adding the tested 0.5s quiet period would imply roughly 0.54–1.20s between sequential same-process fetch starts for those observations, plus parsing/queue time not measured there. This suggests HTTPS itself need not be the dominant bottleneck, but numbers are capture observations, **not hosted latency**. An example cold 8-request popup would add at least 3.5s idle pacing across consecutive calls if all used one governor; the 1.0s option adds at least 7s, before HTTP/parse. Progressive core-first then filing preserves early display while allowing the optional remainder to finish later. The actual number of misses varies, and no cache claim is guaranteed across instances.

**Pacing recommendation:** do not reduce below 0.5s. The faster 0.4s option leaves only one request/s nominal Main headroom and would exceed policy if the extra service participated. 0.75s reduces long-run rate but not the worst-case moving-window integer count. If owner prioritizes additional headroom over optional cold display, 1.0s is the cleanest conservative option, to be separately timed against legacy behavior before any release. Current code stays at tested 0.5s; no production throttle setting is changed. Neither value proves global compliance under unbounded overshoot, cross-revision/process overlap or external callers.

**Minimal deployment gate, without new infrastructure:** continue to isolate SEC requests to Main, use verified serving source, ensure neither another revision/service nor owner/research jobs can independently use the same identity during hosted tests, inspect actual worker and all SEC call paths, preserve the conservative local governor and strict stop after denial, and validate real hosted cold/warm responsiveness. If the owner requires a *hard* global guarantee under autoscaling (recommended), hold general release until an existing already-authorized shared coordinator can be safely verified; otherwise the product stays unchanged. Do not add a datastore, new Dynamo/Redis/broker, new keys, scaling changes, or Vault configuration merely to complete this review. A documented nominal bound with headroom is helpful risk evidence but not the guarantee.

## Actual reproducible evidence

`DP_FUNDAMENTAL_REVIEW=../fund-backend-phase3 DP_FILING_REVIEW=../fund-filing-phase3 python3 -B -m unittest -v test_sec_reliability test_shared_gate_prototype`
from this directory passed all 15 tests, including two archived service installation/import checks. The test imports actual archived `market.py` with a newly generated empty synthetic calendar solely for import; no real calendar or holdout contents are read. Transport mocked. Both services with different cache signatures succeeded, with a repeated legacy/core/filing read causing 1 directory load, 1 shared submissions load, 2 sequential raw facts loads (not cached), and no market.py edits. Twelve simultaneous requests to same key loaded exactly once for success, partial and failure; timeout and busy failures did not retry. Tested local serial response gap, 403/429 cooldown, source allowlist, contact absence, no redirect, byte/entry bounds and mutation isolation.

Offline same-payload microbenchmark, actual dated NVDA replay fixture serialized size 44,944 bytes, not live API: 5 groups of 12 concurrent callers with mocked 50ms provider delay. Legacy actual archive cache initiated 12 mocked loads per group; isolated cache initiated 1 per group. Median group wall 63.67 ms legacy vs 58.33 ms new, not a real network speed claim. At 2,000 warm same-output reads, p50 663.5→252.4 μs and p95 778.3→297.3 μs (local CPU/helper overhead only). No cloud/throughput significance claim. See `benchmark_reliability.json`, regenerate with `python3 -B benchmark_reliability.py --fixture <dated replay> --legacy-market <reviewed V1Api market.py>`. Prior Phase 2 one official NVDA XML fetch was ~3.8s; not a five-company or production end-to-end benchmark. No direct live latency measured in this specialist. The owner independently reported 54 successful SEC requests in Cloud Shell, most elapsed measurements about 40–695 ms; five CompanyFacts fetches 98–331 ms and label/instance requests 220–545 ms. This is the owner's sequential capture HTTP measurement, not a hosted dashboard latency or concurrency benchmark; root will report the exact receipt.

## Global enforcement options and proof obligations

**Preferred conservative next design**, if a suitable already-authorized transactional store is verified: one durable, **nonexpiring** lease per SEC access identity shared by both services + all revisions/processes. No network request until atomic grant definitively committed. Retain lease across the complete upstream response closure and at least 0.5s post-response quiet period before atomic release. Reject busy or ambiguous grants instead of looping. On 403/429 leave gate blocked, observe ≥10min or longer Retry-After and verify all in-flight attempts terminated before authorized reset. A crash/frozen worker leaves a durable held lease and requires safe manual recovery; this deliberately favors compliance over availability. No TTL or client clock skew based expiration. No automatic lease recovery/retry. No web request inside transactional callback, which may be run more than once.

Under the assumptions of linearizable grant/release, unique owner tokens, one nonexpiring lease and **all** producers using it, intervals between successive request starts are at least 0.5s: previous response completed, then 0.5s elapsed while lock held, then next grant can issue. This ensures at most two starts per half-open 1-second window even if container scheduling stalls after a grant. Provider-denial latch remains global and durable. Assumption that all producers participate is a release gate, not established by an isolated mock. Existing owner scripts must participate too or run only during an explicitly coordinated maintenance window. During rollout older revisions with direct SEC access must not overlap the new path; authorization and actual deployment proof required.

`shared_gate_prototype.py` and `test_shared_gate_prototype.py` implement only a generic store interface and an atomic in-memory fake. Four tests cover two logical clients, unknown acquisition, provider denial and interrupted worker. **Not installed** by either installer. A real durable store adapter, service identity, routing, cost/latency and recovery drill must be reviewed before enabling. For a real gate, wrap the direct HTTP operation rather than the local governor which translates 403/429 into public-safe errors; preserve status and Retry-After as private diagnostics. Any coordinator store failure must not fall back to local-only sending. No new API key for users; store operations can incur service cost and cannot be claimed free without usage/billing verification. An existing datastore transaction is preferable to adding a broker only if already available and securely scoped. A dedicated dispatcher/queue is another coherent solution but adds infrastructure and potential cold-start cost. Service-level max instances and conservative local interval can reduce risk, but cannot establish a hard global bound; do not alter whole dashboard max scale to solve optional filings.

## Owner-side read-only diagnostics (no credentials/secret values)

These are metadata-only commands, not deployment. Use Cloud Shell in the existing project. Share only selected output, never full function/revision JSON or environment values. If a describe fails, do not infer missing config from failure.

```bash
P=tracker-807d7; R=us-central1
for F in dpCapitalV1Api dpCapitalVaultPilot; do
  printf '\n%s metadata\n' "$F"
  gcloud functions describe "$F" --gen2 --project="$P" --region="$R" \
    --format='yaml(state,serviceConfig.service,serviceConfig.revision,serviceConfig.maxInstanceCount,serviceConfig.minInstanceCount,serviceConfig.maxInstanceRequestConcurrency,serviceConfig.timeoutSeconds,serviceConfig.vpcConnector,serviceConfig.vpcConnectorEgressSettings)'
  if ! names=$(gcloud functions describe "$F" --gen2 --project="$P" --region="$R" \
     --flatten='serviceConfig.secretEnvironmentVariables[]' \
     --format='value(serviceConfig.secretEnvironmentVariables.key)'); then
    echo 'SEC secret mapping metadata lookup failed'
  elif printf '%s\n' "$names" | grep -Fxq DP_CAPITAL_SEC_CONTACT; then
    echo 'DP_CAPITAL_SEC_CONTACT secret mapping present'
  else
    echo 'DP_CAPITAL_SEC_CONTACT secret mapping absent'
  fi
  unset names
  SRV=$(gcloud functions describe "$F" --gen2 --project="$P" --region="$R" \
     --format='value(serviceConfig.service)')
  SRV=${SRV##*/}
  [ -n "$SRV" ] || { echo 'No serving resource found'; continue; }
  gcloud run services describe "$SRV" --project="$P" --region="$R" \
    --format='yaml(metadata.name,status.latestReadyRevisionName,status.traffic,spec.template.spec.containerConcurrency,spec.template.spec.timeoutSeconds)'
  gcloud run revisions list --service="$SRV" --project="$P" --region="$R" \
    --format='table(metadata.name,status.conditions.type,status.conditions.status)'
done
```

Functions service metadata may be stale relative to tagged old revisions. Cloud Run console → the two services → settings (service- and revision-level max instances, deployed revisions, traffic tags, concurrency, networking); inspect only names/scaling fields, not environment contents; owner can confirm the actual cap properties there without printing raw YAML. A service-level max cap can be exceeded briefly per official docs; report it as observed metadata, not global proof. Secret mapping presence only confirms a mapping, not value validity or access. Do not run `gcloud secrets versions access` for this audit. If no legitimate contact can be established, stop public capture and show SEC data as unavailable rather than inventing or using a user's personal address.

## Remaining gates

- Owner read-only five-company source capture succeeded; no 403/429 bypass. Remaining: verify serving revisions, exact source signatures and contact mapping on both services without accessing credentials. Warm/cold hosted popup latency remains unmeasured.
- Verify all SEC producers including old earnings routes and research jobs, worker process counts, rollout overlap, shared global coordinator config/safety and owner recovery procedure without user-visible dashboard regression.
- Test actual authenticated hosted routes, cache hits, error paths, native Edge/macOS Safari, existing provider entitlements; preserve zero startup-expanded calls, engine/holdout, no user credential changes.
- No merge/deploy without explicit owner approval and final release gate resolution.
