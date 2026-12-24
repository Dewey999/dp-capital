# Selected history scope and architecture review

Reviewed public main `cfd94a894113f879f390e5ab47fd94e3e2fc0492` and `perf/terminal-review` checkpoint `ad7d0f20e9dc7f43bd538052fecde1b544ebfb7e`. Isolated synthetic Chromium verification only; no login, upstream provider request, credentials, private holdings or holdout input.

## What the checkpoint missed

The bounded recent-ticker LRU's unit tests correctly rejected wrong generations, feed, expiry and reversed clock, but the **selected** same-ticker shortcut used a different condition: `now - Date.parse(old.fetchedAt) < 120000`. It did not check a lower bound, receipt time, feed, credentials or active journal account. A feed change and immediate re-selection can therefore expose the earlier fixture volume/rows while awaiting a render; directly changing mocked feed/generation exercises that boundary, not the incidence in a real account. Standard UI feed-change listeners usually clear immediately. Logical Journal-account changes have a polling interval and the device credential restore path can update active settings programmatically. The recent-ticker cache itself keyed the Firebase user but not an individual's journal account. Even on an accurately expired selected value, the old implementation synchronously presented the previous rows to the chart before starting the fresh request.

The change validates the visible dataset's exact source-array identity, issuing UID/journal-account/generations/feed scope, feed label, finite filing-independent market-data fetch time, receipt time and original 120-second freshness interval *before* the first render. Otherwise prior bars are cleared, the scope-limited recent cache (now includes journal account) is considered and existing provider/strict validation proceeds. Late completions require the same journal account. Date/market/session/provenance checks still use the same entry point, fallback and source. No new credential access, persistent storage, timers, subscriptions or backend calls on valid same-context hits. Legitimate expiry or account changes intentionally incur fresh reads. Memory is bounded; logout and the pre-existing account-change branch also discard new cache state and stop the old worker. No change to software features or the existing journal-switch UX: before as well as after, `syncResearchIdentity` already cleared ticker context, history, options and overview upon authentication or journal-account transition.

## Offline browser results

Real app, synthetic identity/provider, local routes, Linux headless Chromium. For each of eight cases a fresh mock page used the existing ticker selection and Fetch control; inspected actual delivered bars and provider count. The chart observation hook counted **synchronous sync calls with rows**, not on-screen pixels or stale-frame duration.

|Case|Review checkpoint ordinary reads|Phase 2 ordinary reads|Expected result|
|---|---:|---:|---|
|Unchanged immediate same-ticker hit|1|1|Reuse, no second fetch|
|Clock rolls back 200 ms|1|2|Refetch; do not reuse future receipt|
|Feed changes IEX → SIP|1, still IEX fixture|2, SIP fixture|Read new feed|
|Credential generation changes|1|2|Refetch under new generation|
|Journal account changes, same ticker|1|2|Refetch under new local account|
|Exact 120-second boundary|2, prior rows supplied to chart synchronously|2, no prior rows supplied|Withhold until refreshed|
|Initially future-dated provider retrieval later ages into present|1|2|Never promote receipt originally stamped in future to a cache hit|
|Different journal account and intermediate ticker, then return|2|3|Do not cross accounts via the LRU|

Eight of eight cases passed on the local correction versus one of eight on the unmodified review checkpoint; no page errors on either. This is a focused edge-case suite, **not** an estimate of the fraction of affected production sessions. Eight of eight existing Node selected-history and terminal-cache tests also passed on the isolated correction.

To reproduce, copy/use `perf/history-scope-browser.py` and run `CHROMIUM=/path/to/chrome python perf/history-scope-browser.py /path/to/unchanged-checkpoint`, then `CHROMIUM=/path/to/chrome python perf/history-scope-browser.py /path/to/candidate --assert`. The harness reuses the project's existing wholly intercepted mock fixture. See history-scope-before/after.jsonl; no real user data, native desktop OS/browser, live connection or physical frame presented is attested.

## Preserved boundaries

The original Codex branch is downstream of current production (including issuer-coverage PR #71), which in turn contains the separate phase19-research checkpoint f00773918c5da98051bbef716bba71bb8242635e. The market file's existing actual financial datasets are unchanged, with zero diff under assets/sec/history versus production; the market engine blob is identical (`6e93b1c6a737991ce9dac3a8d5654cba747e62bd`). Each of the 4,377 pinned history symbols fits the sharded loader's accepted symbol syntax. The new internal daily-history guard does not touch SEC, valuation, earnings, source selection, rate limits, BYOK, Vault, the engine or account authentication. No claim that real provider latency was measured.
