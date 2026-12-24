# Phase 4 provider scope, cooldown ownership and reconnect review

Immutable controls: production `cfd94a894113f879f390e5ab47fd94e3e2fc0492`, Phase 1 `ad7d0f20e9dc7f43bd538052fecde1b544ebfb7e`, Phase 2 `98d73c400ac5da4ca5106488bef8cc2ece130dfa`, Phase 3 `9e1e30430e9832a326c74c6ed5cbf5dec9fa9325`. All provider inputs, identity, tokens, credentials, time and transport behavior used by these source-level harnesses are synthetic. No real authentication, provider request, backend/configuration operation, financial methodology/engine or holdout access. These are deterministic causal safety/request-count findings, not browser/real-provider latency or outage measurements. Architecture specialist separately owns matched browser readiness and cold timing.

## Separately applicable change A: captured scope before transport dispatch

`provider-pre-dispatch-only.patch` affects only `dpApi` and `dpMarket` in journal.js. `dpMarket` already captured the provider's credential generations and UID and rejected obsolete results **after** the request/JSON read. Existing asynchronous Firebase-token lookup may finish after a same-account key/feed change. Before the correction, `dpApi` rechecked account identity but did not recheck the captured provider generation; stale session-key request body could reach the transport. Reuse exact established post-response scope predicate just before request dispatch after the existing token and account checks. Preserve current token in-flight deduplication, endpoint, payload, headers, typed errors, auth/Vault state and post-response checks. Direct Vault/SEC/research `dpApi` calls retain their existing behavior. No retries. Already dispatched requests can still complete or abort, and their obsolete response is still rejected as before.

## Separately applicable change B: Finnhub startup sibling cleanup ownership

`provider-scope-v3.patch` includes A plus B and two test-only harness declarations. Earlier `provider-scope.patch` is superseded and retained for negative same-clock testing; do not stack. Existing startup splits the mandatory saved-access SPY verification from concurrent sibling quote batches. The old sibling rejection handler deleted poll timestamps without account/generation or dispatch ownership check. Even the first attempted generation/timestamp-only guard failed a same-millisecond concurrent verification case and an earlier first-batch completion could overwrite a newer cooldown. Preserve numeric timestamps and never lower an existing timestamp in startup. A newly advanced timestamp can be claimed only by that startup's pending sibling; an equal or older attempt is ambiguous/shared and releases the claim without lowering cooldown. Only the matching current owner may delete its own timestamp after failure. Regular poll dispatch and accepted selected quote cooldown writes release any startup claim. Current account/credential reset clears claims with the existing stream reset. Pending ownership is bounded to currently relevant symbols (at most 30 active polling symbols plus 29 pending siblings), pruned on successful startup; stale inactive claims do not accumulate. Each unique current genuine failed sibling retains the original early retry availability. Ambiguous/shared or pruned obsolete sibling failures conservatively retain the normal existing planner cooldown, not an artificially shortened rate limit. The prior pagehide/epoch-only late first-verification completion behavior is outside this correction; account/key checks and selection scope are preserved, not claimed universally fixed. No new polling, startup batching, provider budget, quote-freshness threshold, token or connection lifecycle change.

### Matched source-level witness

| Evidence | Production / P1 / P2 / P3 | A+B candidate |
|---|---:|---:|
| Same-user rotated Finnhub request attempts at mock fetch | old + current = 2 | current = 1 |
| Alpaca generation change with concurrent valid Finnhub | old + current + independent = 3 | current + independent = 2 |
| Obsolete account/credential failed sibling deleting current cooldown | Reproduced | Rejected |
| Later successful dispatch timestamp after old sibling failure | Can be deleted | Preserved |
| Same-ms verification collision (includes clock 0 and negative) | Old timestamp may disappear | Shared timestamp retained |
| Delayed mandatory success after newer timestamp | May lower newer cooldown | Monotone |
| New stricter test groups | 2/9 pass in each arm | 9/9 pass |
| Full focused candidate unit tests | — | 51/51 pass |

Exact tests include raw/saved paths, valid current in-flight reuse, account change/signout, post-dispatch rejection, independent Finnhub unaffected by Alpaca generation, preserved 429/503 typed errors and invalid-JSON/network failures, real selection and fallback writer release, same-clock unique failure cleanup, later account/generation changes, still-relevant older failure, and 120 accelerated pending/released startup iterations. Claim size never exceeded the fixture bound and ended at zero; no actual overnight, DOM, heap/GPU or network load claim. A fixture initially assumed second verification still isolates SPY after `v105FinnEnabled`; corrected to 13+ actual symbols when testing subsequent batch, preserved initial raw failure. V1 timestamp-only same-clock failure is retained separately (`same-ms-v1.log`), not represented as accepted.

## Separately applicable change C: explicit Alpaca HTTP429 recovery carry

`alpaca-explicit-429-only.patch` is based directly on pinned P3, independently of A+B. The existing provider-denied/rate-limited snapshot backoff is 120 seconds, transiently stored in `watchSession`. Recreating the session when a tab is hidden/reopened, watchlist membership/order changes, or panel closes/reopens discarded an already observed explicit 429. Scope-limited carry: one non-secret ephemeral record (UID, Alpaca generation, feed+Vault route selector, existing expiry). Current-session accepted explicit HTTP429 or existing safely parsed wrapped `Provider HTTP 429` extends only the already existing holdoff; recreated same-scope session retains expiry and safe rate-limit status, continues using Finnhub data. No new timer, retry, request or persisted data. Clear record when user/credential scope changes or exact expiry observed. Existing 401/403 and generic failure behavior remains unchanged so corrections to credentials/entitlements can recover through original flow. Already aborted/obsolete response cannot set carry. Feed changes use the actual provider-scope key; active record does not follow a new key/account. Backward wall-clock test preserves absolute holdoff; forward clock jumps, real provider limits and multi-tab/account global coordination are not qualified by this local test. This does not cure every potential backend/provider 429 or establish provider licensing/entitlement.

| Cumulative mock snapshot attempts under explicit 429 (both direct and wrapped) | Production / P1 / P2 / P3 | C candidate |
|---|---:|---:|
| Initial denial | 1 | 1 |
| Same scope hide/show +1s | 2 | 1 |
| Watchlist membership/order changed +1s | 3 | 1 |
| Watch panel reopens +1s | 4 | 1 |
| Recovery after 120s | 5 | 2 |
| 120 accelerated hide/reopen/list changes inside holdoff | 121 attempts | 1 attempt |

At t0−1s rollback and t0+119,999ms the accepted holdoff remains in place; t0+120,000ms permits exactly one recovered request and accepts newer synthetic Alpaca display price 105 without altering Finnhub analytical price 101. The test includes old aborted callback rejection after hide/key/account transition (no carry), account logout/key scope reset (carry cleared), feed switch, normal success with same existing one wake/zero on stop/recreated one wake, and exact unchanged generic/401/403 recreation counts. No new timer while explicit rate limited, no old quote publication. Existing SIP/IEX unit suite passes 13/13. Source-only accelerated tests, not physical-browser session soak or production network verification.

## Reproduction

From an isolated checkout with frozen comparator directories. Do not use live account or credentials. Apply each patch independently to its exact P3 control; A is already in A+B, never apply A twice. For A+B, also copy `test-provider-stale-scope.js` into `tests/unit/`, then:

```sh
DP_PROVIDER_SCOPE_SOURCE=/path/to/pinned-control node --test tests/unit/test-provider-stale-scope.js # deliberate red witness
node --test tests/unit/test-provider-stale-scope.js tests/unit/test-provider-startup.js tests/unit/test-selected-quote-dedup.js tests/unit/test-selected-history-latency.js tests/unit/test-watchlist-live.js tests/unit/test-account-vault-management.js tests/unit/test-sip-watch.js
```

For the separate C test run:

```sh
node provider-watch-recovery.cjs /path/to/main /path/to/p1 /path/to/p2 /path/to/p3 /path/to/candidate-c
node --test tests/unit/test-sip-watch.js
```

Raw `scope-v3-*.log`, `scope-v3-full.log`, `same-ms-v1.log`, `scope-claim-fixture-initial.log`, `alpaca-backoff-full.jsonl`, `alpaca-429-sip-unit.log` retained. Phase 4 integrated release must version changed asset URLs and prepare release metadata; root integrates only approved experiments. All actual native Edge, Safari, live auth/provider and release checks remain separate. No production deployment.

## Additional unchanged direct SIP reconnect/lifetime witness

`node provider-reconnect-soak.cjs /path/to/main /path/to/p1 /path/to/p2 /path/to/p3 /path/to/integrated` executes exact existing `client-services.js` `createStream` source in a VM with a synthetic clock, fake WebSocket/Web Locks and valid generated quotes, not actual browser networking. All five builds pass 100 reconnect failure/backoff/recovery cycles and ten account/generation rotations per build. Each opens 111 synthetic sockets (one initial + 100 reconnects + 10 owner rotations), never more than one active; admits exactly 100 intended trades and rejects older and stale socket callbacks with valid current synthetic timestamps. Final active sockets, pending timeout handles and held locks all zero. Separate lock-contention test shows existing 15-second retry, absent-lock REST-only fallback, and no socket/lock from stale asynchronous key-ID digest completion. Raw `provider-reconnect-soak.jsonl` includes exact counts, no account/credential values. This supports unchanged tested lifecycle semantics; not a real-hours soak, whole-browser/GPU/heap measurement, or distributed limit claim. No new change proposed.

A final control repeat also explicitly changes the Vault route selector (IEX remains same), confirms no old 429 carry on the new route, and asserts the recovered Alpaca display quote leaves the original Finnhub canonical quote untouched. All six tested roots include the independently isolated C and locally integrated Phase 4; isolated and integrated outcomes agree. Raw `alpaca-backoff-full-with-integrated.jsonl`; source script is the final version for reproduction.

The 120-iteration pending-claim test deliberately drives many **mock explicit connection-verification handlers at one fixed clock** to stress ownership/retention; it is not a valid market-data rate-limit workload. The unchanged normal planner/selected-request 42-symbol rolling tests are separate. No aggregate real-provider quota is established for concurrent manual tests, tabs, accounts or backend instances; no rate cap was relaxed by these changes.

## Actual-entry physically disconnected browser semantic pair

`provider-scope-watch-browser.py` (command in script header) ran P3 and the integrated local P4 in two fresh Linux Chrome for Testing Headless Shell 151.0.7922.34 pages, using Playwright 1.62.0, explicit empty OS network namespace assertions (no non-loopback network interface or route), blocked service workers, offline mode, DNS blocking and intercepted localhost-origin synthetic SDK/REST/WS. Removed all connection hints and rewrote Firebase script paths in the identical fixture transformation; no real SDK authentication/account access. Asset SHA256 is captured and checked unchanged during each execution. The integrated local P4 witness was before final chart/release-version lock (HTML still P3 version); exact journal/market/client/index digests in raw JSON pin the actually tested source. Do not claim the final release metadata/native/live gate from this witness.

| Actual production-entry synthetic case | P3 | Integrated local P4 |
|---|---|---|
| Delayed shared token lookup, then synthetic Alpaca generation change and new request | OLDTEST and NEWTEST both invoked mock fetch; old result rejected afterward | **NEWTEST only** reaches mock fetch; old result rejected before dispatch |
| Token lookups for those two requests | 1 | 1 |
| Direct explicit 429 initial denial, stop/recreate same scoped session, changed watchlist, then exact expiry | 1 / 2 / 3 / 4 cumulative mock snapshot requests | **1 / 1 / 1 / 2** |
| Recovery at unchanged expiry via existing scheduler | Valid synthetic Alpaca display quote | Same |
| Uncaught page errors | 0 | 0 |

This semantic pair calls the actual global market transport and watch-session functions in a loaded dashboard with a synthetic generation change and explicit session teardown/recreation. It does not represent a real credential edit, real background-tab visibility, physical-display latency, real provider quota or paid request. The accelerated source-only state-machine controls above independently cover actual cleanup scopes, wrapped 429, clock, ownership and lifecycle permutations. Raw `provider-browser-p3.json`, `provider-browser-p4-local.json`, stderr and fixture script retained. Both executions completed; `pass:false` on P3 is intentional negative behavior, not a fixture failure. No timing inference or exclusion.
