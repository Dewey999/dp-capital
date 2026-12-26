# DP Capital | Cloud infrastructure audit
26 December 2026 UTC · Evidence checkpoint · Read-only

**Preserve production. No confirmed removals.** The deployed frontend and historical deployment records establish several dependencies, including two services with “pilot” names. Owner-supplied metadata at 2026-12-26 00:42:58 UTC confirms both historical schedules are PAUSED. Both associated job names show zero completions in seven days. Two independent database creation triggers remain attached to active Gen2 collectors. Keep their managed transports intact while checking whether production still writes matching paths. No billing statement was available. Sensitive inventory, IAM details, usage volumes and financial figures are kept in a separate private supplement because this repository is public. This is a partial inventory. No changes to cloud state, login, deployments, database reads or secret access were performed.

## Evidence and boundaries

- Main at `274b6fdf53762c66259ff231bd7ac0d27f06f2d6`. GitHub Pages API returned built from main, root. Public [Pages](https://dewey999.github.io/dp-capital/) HTML, release.json (build 20261224.212054.813) and all eight local script URLs from HTML matched checkout bytes. This verifies the frontend files, not authenticated behavior, worker execution or current backend traffic.
- [Journal](../../assets/js/journal.js) lines 5–16, 1776–77, 1809, 2086 and 2453–64 establish routing. [Deployment script](../../integrations/deploy_claude_reference.sh) identifies two HTTP Gen2 functions. [Handoff](../ai/HANDOFF_LOG.md) lines 259–61, 300–357, 382 and 409 record retirement, previous backend builds and owner traffic reports. The full serving backend is maintained separately. No Firebase deployment manifest or Actions workflow in this tree.
- [Observation record](../ai/OBSERVATIONAL_VALIDATION.md), [status code](../../validation-status/server.cjs), [research checkpoint](https://github.com/Dewey999/dp-capital/tree/2efb3122149422e9f227f5fa7576c9c46f3a8071/validation), [legacy deployment](https://github.com/Dewey999/dp-capital/blob/d960735bd0d49abe544a149f771f230cd70bab6e/calibration/deploy.sh). Historical scripts are evidence only. Never run them for discovery.
- `node --test tests/unit/test-{decision-retired,validation-retirement,sec-history}.js` passed 6/6. These check frontend retirement, retained functionality and SEC fallback contracts. No live account, provider or financial accuracy test was attempted.

## Dependency map and inventory

Per-resource net cost is unknown. The private supplement carries 7/30/90-day series. Dates and revisions are historical unless verified below. Risk means consequence of an incorrect change. “?” means location or existence requires verification. Gen2 function and Run service rows represent linked infrastructure. Avoid charging the same execution twice.

|Resource and location|Evidence, purpose and dependency|Disposition and action|Risk|
|---|---|---|---|
|GitHub Pages main / global|Observed build above. Software Update reads release metadata|KEEP release manifest, pins and source together|High|
|v9-engine-refactor.js / browser|Live HTML references v5.1.1-history3. Shared stock history feeds Shelf Lean, Support and Resistance, Strike Levels and on-demand validation|KEEP exact bundle, worker, exchange calendar and data gates|Critical|
|Firebase Authentication / project|Journal checks active UID, persistence and Google sign-in before provider requests|KEEP providers, approved origins, revocation and isolation|Critical|
|Default Realtime Database / us-central1 ACTIVE|Journal starts offline then connects to UID-specific storage after auth. Journal notes use server timestamps|KEEP data, rules and account transition guards|Critical|
|dpCapitalV1Api → dpcapitalv1api / us-central1|Default bearer-token API for direct credentials, provider and research routes. Verified ACTIVE suffix 00038-yux|KEEP verify latest traffic, source and runtime identity|Critical|
|dpCapitalVaultPilot → dpcapitalvaultpilot / us-central1|Saved credential routing and Vault management. Verified ACTIVE suffix 00017-xek|KEEP verify both backend modes and secret references|Critical|
|dp-capital-vault-relay-pilot / Run, us-central1|Saved Finnhub WebSocket /stream. Direct BYOK socket is a separate path|KEEP verify reconnect, concurrent streams and timeouts|High|
|SEC history assets / Pages|Reviewed issuer pins support fallback. Offline build is distinct from automatic client refresh|KEEP archives, pins and provenance|High|
|Historical deployment sources, images, config and revision dependencies / ?|Handoff records multiple releases. Git rollback/pre-fundamental-recovery-20261224 at 1c7163d only covers frontend history|KEEP — RECOVERY map each retained checkpoint to immutable artifacts before pruning|Critical|
|dp-observation-collector / Run, us-central1|Dec 14 deployed, write-only archive smoke. Dedicated provider credentials. Five completions in 30 days, none in seven|INVESTIGATE locate identity, trigger and active executions without invoking|High|
|dp-observation-daily / us-central1|09:10 America/New_York enabled Dec 14. PAUSED in snapshot|KEEP — RECOVERY leave paused|High|
|Observation Vault / archive bucket, us-central1|Create-only compressed session history. Separate reader. No current count known|KEEP — RECOVERY preserve generations, retention, key access and archives|Critical|
|dp-observation-status / Run, us-central1|Revision 00002-dkg previously served owner-only /status. Panel removed. OWNER_UID, OBSERVATION_BUCKET and FIREBASE_PROJECT_ID referenced|INVESTIGATE other readers and recovery use. Preserve token revocation checks|High|
|dp-level-evaluator-daily / us-central1|06:15 daily New York time. PAUSED in snapshot|KEEP — RECOVERY leave paused|High|
|dp-level-evaluator / us-central1|Eight completions in 30 days, none in seven|INVESTIGATE manual runs, retries and outputs|High|
|collectAccountLevels / us-central1|ACTIVE Gen2 database creation trigger|INVESTIGATE callers and account data obligations|High|
|collectOwnerLevels / us-central1|ACTIVE Gen2 database creation trigger, recent 30-day activity|INVESTIGATE privileged callers and archival dependency|High|
|engineProgress / us-central1|ACTIVE Gen2 progress endpoint with a recent execution|INVESTIGATE alternate clients and retained results|High|
|Frozen research, sealed 2027 holdout / location withheld or unknown|Owner preservation requirement|KEEP — RECOVERY no inspection of sealed contents, replay or scoring|Critical|

### Shared paths and retirement findings

Journal dpApi checks the current account, obtains a Firebase token and selects the production or saved-credential endpoint. Preserve vault-status/save/forget, claude-connect, advanced-research, sec-financials and sec-fundamental-filings. Preserve Finnhub and Alpaca market routes, Company Information, Earnings, Market Intelligence, Market Calendar, watchlist streaming, refresh retries and user-initiated research. Browser timers and cache refreshes can produce backend requests without Scheduler. Long-running research and persistent sockets make low request counts poor evidence for reducing capacity.

[SEC reliability](../../integrations/fundamental/sec_reliability.py) references DP_CAPITAL_SEC_CONTACT and a process-local governor. Shared enforcement across workers and both services remains unverified. Confirm aggregate request limits, backoff and cache behavior before any scaling change. Preserve EDGAR extraction and archived source material. Fundamental review phases 5–14 and release phase 20 are Git evidence, not proof of separate runtimes. Terminal perf branches likewise establish work history only.

TAI and Decision Intelligence were retired Dec 20. No reachable DI dashboard entry in tested code. Identify DPDI staging by build provenance, runtime identity, subscriptions and job targets. Two staging revisions produced allocation metrics in seven days. This does not establish user traffic. No exact legacy calibration function or evaluator name found in checked frontend paths. This cannot exclude server callers. Signal Intelligence V6/V9, prior Strike and Support/Resistance implementations, old backend builds, testing and abandoned research environments remain INVESTIGATE pending a resource match. The live v9 filename is a concrete false positive for deletion by name. Preserve all frozen refs and do not re-enable any collection.

## December 2026 cost reconciliation

The owner supplied a month-to-date figure privately. Period cutoff, currency code, gross versus net basis, credits and taxes remain unverified. No service, resource or SKU allocation is supported yet. The entire reported figure remains unattributed. Confirmed actionable savings are **$0/month and $0/year**. Actual potential is unknown. A partial month cannot establish a recurring run rate.

Use existing Billing Reports filtered to this project, Dec 1–31 usage through the report cutoff. Compare invoice month separately for late usage, taxes and adjustments. Group by service then SKU, retaining quantity, unit, currency, pre-credit cost, discounts, free-tier credits, other signed credits and net. Sum unrounded costs plus signed credits once, include adjustments on the same basis and reconcile to the reported view. Use resource names only where existing detailed records supply them. Do not create an export or infer historical cost from current inventory.

|Current evidence|Proposed optimized state|Monthly savings calculation if proven|Annual|
|---|---|---|---|
|Run allocation and sent bytes measured, no positive minimum observed, paid egress unresolved|Retain capacity until idle allocation, cold-start latency, SEC budget and traffic are measured|Avoidable net idle CPU and GiB-seconds less extra startup cost|12 × stable monthly delta|
|Two paused schedules and independent database events|Only verified retired executions stopped after approval|Avoided invocation, downstream, egress and log costs. Paused Scheduler jobs can still be billed|12 × recurring delta|
|Builds and source buckets found, storage charges unknown|Pin every recovery digest and source generation. Review unrelated duplicates|Marginal billed GiB-month avoided less retrieval or early deletion charges|12 × ongoing storage delta, excluding one-offs|
|Database, networking, logging and monitoring unknown|Preserve isolation, audit retention and alerting. Review duplicate ingestion and avoidable reads|Avoided billable operations, bytes and ingestion above allowances|12 × measured recurring delta|
|Secret versions and enabled APIs inventoried, callers partially verified|Keep access and versions until all consumers mapped|Only proven avoidable net SKU charges|12 × recurring delta|

Every candidate estimate remains unknown individually. Reprice combined usage after allowances and shared discounts. Never add overlapping rows.

## Evidence collection and remaining gaps

For a fresh snapshot run [collect.py](collect.py) with Python 3 in an already authorized Cloud Shell. No package installation. The script uses the existing gcloud identity, GET metadata calls, project policy read and a read-only log listing. It writes a new private local JSONL file. Never commit output. Review identifiers before private transfer. No secret values, user records, log bodies or object contents requested for output. Standard API quotas apply. Object metadata enumeration is off by default because listing can incur charges. Only with owner acceptance of listing costs use `LIST_OBJECTS=yes python3 collect.py`. This aggregates versions by month and class without reporting names. Do not inspect holdout contents.

Check every gap, partial result, disabled API, empty location list and permission boundary against project-wide Asset Inventory. Do not enable services. Compare both function generations, Run jobs/revisions/traffic/minimums, Build history and images, Scheduler, Tasks, Pub/Sub, Eventarc, databases, Auth, secrets, service accounts, IAM, Compute, IPs, networks, logs, alerts and enabled APIs. Inspect any additional asset types including DNS, load balancers, VPC connectors, backups, regional secrets, KMS and Firebase extensions. Confirm inherited and resource-level grants, invokers, service agents, security rules, deployment provenance and external callers separately. Project roles alone cannot establish effective permissions.

Metric arrays are trailing 7/30/90 day sums from hourly buckets, subject to boundaries, sampling, ingestion lag and retention. Key order is location, region, service, revision, function, job name, job ID, topic, database. Log samples cover at most the latest 1,000 entries per type in 90 days and are not invocation counts. Match successful and failed attempts, retry chains, execution timestamps and targets separately. Missing series are unknown. Check stale data and dormant emergency paths with owners. No billing SKU data comes from the billing-enabled flag.

## Cleanup and verification gate

**No cleanup commands executed. No verified deletion targets.** Both identified schedules are already paused. There is no justified mutation command. The following proposed checks are read-only and were not executed as CLI commands. Reassess discrepancies before drafting any cleanup command.

```sh
for job in dp-level-evaluator-daily dp-observation-daily; do
  gcloud scheduler jobs describe "$job" --location=us-central1 --project=tracker-807d7 --format='table(name,state,schedule,timeZone)'
done
```

- [ ] Record exact project, location, configuration, prior state, trigger chain, backlog, last attempts, IAM and owner. Check for catch-up executions before any resume. A pause does not cancel in-flight work.
- [ ] Preserve prior traffic splits, immutable images, sources, secret versions, data recovery points, rules and release hashes. Verify restoration feasibility without touching production.
- [ ] Obtain separate approval per target. Change one item at a time. Observe the next expected cycle and a full market week. Check for missed refreshes, errors, latency, quota spikes, retries and unexpected costs.
- [ ] Compare frozen numerical fixtures exactly. Verify calendar, strikes, levels, SEC limits and archives, financial refresh, earnings, charts and market panels, both providers, BYOK, Vault, isolation across accounts, research and software updates using approved test data. No sealed data or paid research calls.
- [ ] On regression stop, restore only the approved prior configuration, verify traffic and data integrity, then repeat checks. Never restart retired research automatically. Reconcile billing after lag before claiming savings.

### Historical trigger correlation

The [legacy collector](https://github.com/Dewey999/dp-capital/blob/d960735bd0d49abe544a149f771f230cd70bab6e/calibration/collector/index.js#L20-L28) watched the research queue beneath the same two parent roots selected by journal.js:20. The current dashboard files checked contain no literal researchSharing reference. Root-level transactions, prior clients and other writers still require review. Compare deployed trigger filters and retry settings privately before classifying either function as obsolete.

### Reproduction limits

The initial owner run used malformed regional Run paths, an unsupported Build location query and an unsuccessful registry wildcard request. The included collector uses corrected regional names and per-location registry discovery. It uses Run regions as a Build cross-check alongside global builds. Check for Build-only regions separately. The Scheduler attempts metric failed and was removed. Use Scheduler log history and Run job completions together. The collector continues after errors and reports gaps. Never interpret a failed lookup as an empty inventory.

## Supplemental verification · 26 December 2026, 00:46 UTC

Both paused schedules target their expected Run jobs. The last returned observation collector completion was December 18 and the last evaluator completion was December 11. Leave both paused. The job records do not establish archive integrity or scoring. Preserve study and holdout dependencies.

Every returned Run service routed 100% to one revision. The main and Vault destinations match the Gen2 revisions above. No positive minimum was reported at service, template or revision level. No minimum-instance reduction is justified. Historical staging allocation has no corresponding service in the returned inventory. Confirm lifecycle from audit logs before closing that item.

Regional build history and registry sizes were recovered. Verify redeployable source, pinned dependencies and image availability before any retention change. An untagged image or a revision without traffic may still be needed for recovery. The supplemental export omitted one region due to access restrictions and ended before both database event-filter records were saved. The original Eventarc inventory confirms their destinations. Exact path filters remain unverified.
