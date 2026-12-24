# Phase 3 startup / overview ownership and reconstruction

Base `98d73c400ac5da4ca5106488bef8cc2ece130dfa` (`perf/terminal-phase2`). Isolated frontend candidate changes only `clearOverview()` and its unauthorized visibility listener in `assets/js/market-intelligence.js`; no authentication lifecycle, credentials, persisted-account configuration, providers, quotas, endpoints, engine, or holdout changes. No real accounts or provider calls.

## Root causes and scoped fixes

1. Existing clearOverview rebuilt all four cards every reset, regardless of identical layout. Startup triggers this at bootstrap, identity change, Finnhub invalidation and credential verification. Reuse identical symbol+description cards and public logos while clearing all price, change, metadata, stale, title and animation state. Failed logos retain their existing ten-minute retry path; changed descriptions/symbols/order rebuild as before.
2. Existing signed-out bootstrap instantiated four hidden overview cards and started up to three logo requests. Sign-out visibility listener either retained prior price DOM nodes (identical layout), or could republish old shared quotes on layout change before the lock path cleared them. Do not instantiate overview nodes or read the quote cache while unauthorized. Directly reset the default overview on unauthorized visibility; the existing authorized identity event restores the intended cards and correct scoped cached prices before dashboard-ready. No authentication actions, polling, or transport changes.

## Matched real DOM witness

Chrome for Testing Linux Headless Shell 151.0.7922.34, Playwright 1.62.0, completely intercepted mock HTTP and WebSocket; DNS resolution blocked with Chromium host resolver rule. Synthetic test accounts, quotes and cache entries only. The fixture deliberately delays mock vault-status to witness cache-first reveal and then uses actual application credential/visibility listeners, `lockDashboard()` and a mocked auth-triggered reload (different synthetic UID). No intentional actual provider request or real account access; the fixture used request interception and blocked DNS, not an independently verified empty OS namespace. Connection-level isolation is therefore not claimed for this earlier witness. Both successfully executed browser fixtures produced zero uncaught page errors. One prior fixture attempt timed out because two generated mock definitions shared the `mock` variable; corrected only the fixture, retained both failed setup logs. This is a DOM-work/correctness comparison, not a browser latency/SLA test.

| Observation | Phase 2 control | Scoped candidate |
|---|---:|---:|
| Signed-out hidden overview cards created | 4 | 0 |
| Mock signed-out logo requests | 3 | 0 |
| Mock signed-out provider requests | 0 | 0 |
| Authorized initial cards added (each of 2 paths) | 16 | 4 |
| Cards added across two identical-layout credential resets (each path) | 8 | 0 |
| Same-layout reset preserves each original element | No | Yes |
| Hidden old prices after same-layout logout | $888/$889 | None; zero cards |
| Hidden old prices after changed-layout logout | $888/$889 | None; zero cards |
| Latest quote label immediately after logout | Old quote time | Quotes unavailable |
| Initial synthetic account cache at first visible state | $191, Last reported | Same |
| Second synthetic account cache at first visible state after actual reload | $291, Last reported | Same |
| Both separately tested logout paths clear old quote/metadata | 0/2 | 2/2 |

Across each pair of authorized startups/reloads: 6 mock logo network requests in both builds (cache/coalescing can prevent duplicate element construction becoming a request), 2 vault-status, 4 Finnhub quote, 2 Alpaca market history and 2 Claude connectivity requests in both. Same-layout scenario crypto requests 4→4; changed-layout scenario 4→2 under browser scheduling. That count is not an established provider scheduling change; production request scheduling code is unchanged. Do not attribute the signed-in card-node reduction to wire requests or claim elapsed-millisecond gains; signed-out unnecessary image requests were directly removed. All visible price, current-account cache provenance, title/hidden attributes and flash behavior checked. Test outputs intentionally mark controls `pass:false` because they exhibit the defects; failed setup logs distinguish infrastructure fixture errors from product outcomes.

## Source-level tests

`DP_OVERVIEW_TEST_SOURCE=/path/to/phase2 node --test tests/unit/test-overview-reset.js` : 0/4 new stricter test groups pass (negative control includes legacy reconstruction behavior).
`node --test tests/unit/test-overview-reset.js`: 4/4 pass (node identity, title/change/flash clearing, cache scope, logout no cache read, existing negative-image retry TTL, correct layout changes).

## Additional investigated but not promoted

- Retain the defensive 300/500 ms identity polls (320 wakeups/min) because lifecycle event completeness/race equivalence is not established. Do not weaken account isolation to remove polling.
- Root RTDB snapshot materialization and journal-specific exact JSON comparison can be expensive with large accounts. No safe proven equivalent deferred equality scheme; no authentication, data-model or journal change.
- Hidden Vault settings DOM idempotence pilot: matched 26 synthetic render transitions over checking/device/account/unset/selected/locked/unavailable states; exact resulting UI state 26/26, setter calls 702→172, 530 redundant writes removed. Not promoted: deliberately repeated hidden control updates and no demonstrated meaningful effect on user startup latency. Current provider restoration and settings unchanged.
- Preserve software-update checking and legacy research cache restoration; deferring could shift work into first interactions or change established freshness semantics without evidence.

## Reproduction

`CHROMIUM=/path/to/chrome unshare --user --map-root-user --net python perf/overview-reset-browser.py /path/to/checkout` (use physical network isolation for reproduction; earlier captured witness used intercepted HTTP/WS and blocked DNS) using the same Chrome and Python Playwright in fresh isolated contexts. `tests/benchmark_selection.py` identical in both arms, SHA256 `1189486387f9b29d275249b2acdb8db26fb91defb1057960b05f3489ca093476`. Root integration should version changed runtime URL and prepare release metadata separately. Actual native Edge, macOS Safari and live provider validation remain independent gates. Do not deploy based on this isolated mock proof.
