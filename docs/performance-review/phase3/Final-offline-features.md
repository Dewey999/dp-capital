# Locked Phase 3 non-timed functional browser validation

Exact local runtime checkpoint `81c46749892a13e36799f9b7c71d1ab686c19be8`; verified identical-tree remote checkpoint `01fcf0824edf2abcd7256df5bbf267905db1fef0`. Actual Chrome for Testing 151.0.7922.34 headless shell on Linux Debian 13 with Playwright 1.62.0. Test time 2026-12-24 13:40–13:43 UTC. Ran after all performance-gate measurements, alongside other offline regression checks; **do not treat any incidental latency printed by these suites as a performance comparison.**

Each test subprocess uses `unshare --user --map-root-user --net`, asserts no default IPv4 route/non-loopback IPv6 interfaces, blocked service workers, intercepted synthetic SDK/provider responses, and no actual account login or credentials. The older feature test wrapper drops speculative preconnect/DNS-prefetch hints; the separate two-tab wrapper also remaps SDK paths locally through the reviewed Phase 3 market fixture. Reconnect toggles operate only inside the disconnected namespace. No live account/data/provider request, real token, deployment, or holdout data used. This is not real account isolation, actual provider entitlement or native Windows Edge/macOS Safari/Dock certification.

| Existing suite / supplemental check | Result | Evidence |
|---|---|---|
| Fundamental popup | PASS | Zero extra startup SEC calls; explicit load/cache, quarterly/annual/EPS, negative margins, segments, themes, mobile viewport scroll/no overflow, unchanged fixture assertions. |
| SEC history | PASS | Three bundled issuer fallback replays, issuer mismatch suppression, simulated live replacement, unbundled cache and one-day cutoff. |
| Market Calendar | PASS | Existing local fixture navigation, month boundary, categories and viewport checks. |
| Retired Observation panel | PASS | Remains absent as expected. |
| Journal pointer-click diagnostic | Original pointer assertion still times out; diagnostic corroborates known baseline harness issue | Before: 20 notes and Load more button. Trusted scroll auto-paginates to exact 25 expected titles, removes exhausted control before pointer click. Scroll position 2961 + height 585 = 3546 (total); no page errors. Original 30s pointer timeout preserved; not counted as a pass. |
| Separate Journal keyboard path and full downstream smoke | PASS | Focus without scroll, keyboard Enter, 25 exact titles, original create/save/edit/pin/delete, mock per-account isolation, mobile and no page-error checks all passed. |
| Two-tab same-context quote/reconnect | PASS after harness-only retry | Actual synthetic browser tabs independently accept newer quotes, reject out-of-order old quotes, simulate offline→online in isolated namespace, retain separate last prices. Initial Python split delimiter caused SyntaxError before browser launch; preserved log, corrected delimiter, repeated unchanged assertions. |

Six functional suites passed (four original + keyboard variant + two-tab variant). Separate pointer diagnostic explains the old timeout, not a seventh pass. First multitab attempt failed as a harness setup error, no application claim from it. All actual outcomes preserved under `final-offline-features/`, including stderr for the first attempted wrapper and the original pointer timeout in witness JSON. Runtime, tests and acceptance thresholds were not edited. Native/live/production gates remain unresolved.

## Reproduce

Use the exact frozen checkout, the verified browser executable, and `run-final-features.sh` with `multitab-disconnected.py` beside it in an isolated lab:

```sh
export CHROMIUM=/path/to/chrome-headless-shell
bash /path/to/run-final-features.sh /path/to/locked-81c4674 /tmp/new-final-offline-features
```

The launcher refuses any differing git HEAD, writes UTC and version metadata, and saves independent stdout/stderr/exit records. It runs each suite in a fresh disconnected OS namespace and never invokes the login/Vault-specific suites. The pointer witness has diagnostic exit 0 only if witness completes; inspect its JSON rather than counting it as pointer-click success. The first multitab harness-error attempt and corrected retry are separately recorded; current runner uses corrected delimiter. If a new nonzero exit occurs, retain it. Never bypass missing isolation with an online browser.
