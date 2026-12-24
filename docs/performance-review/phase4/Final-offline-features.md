# Phase 4 locked offline browser qualification (non-timed)

Exact immutable candidate `1aae702340c244cbcc8cfef47c3308460c65d8f3`, tree `bf3386049c42376685a99df43b51e8c98b1093ed`, Software Update build `20261224.142531.419`. Actual Linux Chrome for Testing 151.0.7922.34 (Playwright 1.62.0), 2026-12-24 14:25–14:29 UTC. Each suite ran in a disconnected Linux OS network namespace, with blocked service workers, stripped speculative connection hints, intercepted local SDK/provider responses. Two-tab replay uses local remapped SDK and physically empty network namespace throughout its simulated reconnect. No actual login, real token, provider credential, financial account information, external requests, deployment or holdout data accessed. Original test assertions unchanged. These are functional cases, not performance comparisons; other offline validation proceeded concurrently. Incidental fixture latency in logs must not be interpreted as production times.

| Original/supplemental case | Result |
|---|---|
| Fundamental Intelligence | PASS: explicit load/cache, quarterly/annual/EPS, negative margins, segments, theme, mobile viewport no overflow, no extra startup SEC requests. |
| SEC history fallback | PASS: bundled fallback, explicit issuer mismatch, live replacement simulated, unbundled one-day cutoff. |
| Market Calendar | PASS: original fixture navigation and data-path assertions. |
| Retired observation panel | PASS: retired feature remains absent. |
| Journal pointer diagnostic | Original pointer click still times out after Google Chrome's trusted scroll to bottom; **diagnostic confirms correct automatic pagination**, not a pointer assertion pass. 20 notes + button before, scrollTop 2961 and height 585 against scrollHeight 3546, then all 25 exact note titles and no button; no page errors. Baseline/P3 reproduced same mechanism in prior checkpoint. |
| Journal keyboard variant and full downstream original CRUD | PASS: actual Enter activation yields all 25 notes, creation/save/edit/pin/delete, synthetic per-account isolation, mobile and no page errors. |
| Two-tab same-context replay | PASS first try: independent synthetic last prices, stale event rejection, disconnected/online toggle under physically disconnected browser. |

Six functional suites passed; separate pointer witness explains baseline failed automation action, is not a seventh pass. All raw `.out`, `.stderr`, metadata/status in final-offline-features results. No assertion loosened or forced clicks, no failed page discarded. Native Edge and macOS Safari/Dock, actual refresh/display rates, authenticated live providers, real account isolation, and candidate's authorized live Software Update remain unverified. Owner checklist separate. No native claim from Linux viewport fixtures.

Reproduce using `DP_EXPECTED_LOCKED_COMMIT=1aae702340c244cbcc8cfef47c3308460c65d8f3 CHROMIUM=/path/to/verified/chrome-headless-shell bash run-phase4-final-features.sh /path/to/immutable-candidate /tmp/new-feature-evidence-dir`; launcher refuses a dirty tracked tree or wrong HEAD, runs each fixture in a separate disconnected namespace. If isolation unavailable, stop rather than executing online.
