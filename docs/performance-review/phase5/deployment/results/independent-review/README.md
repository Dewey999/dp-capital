# Independent predeployment qualification receipt

Recorded from completed read-only checks on the clean release integration before PR #72 merge. This is a summary of verified tool results, not a new post-deployment observation. No login, provider calls, backend changes or holdout access. Owner separately authorized the controlled release of exact frozen candidate and waived native/live gates; such gates are waived, not passed.

- Production preflight and rollback: `cfd94a894113f879f390e5ab47fd94e3e2fc0492`; GitHub main comparator identical (0 ahead/behind) before promotion. Actual public static files verified byte-for-byte using `perf/verify-public-release.py terminal-deploy-main`, exit 0; see `public-rollback-baseline.txt`. Prior built-in Pages workflow `pages build and deployment`, event `dynamic`, run `51540631697` completed successfully. No repository `.github` workflow changes.
- Exact approved P4 runtime `41f810a92c0994fb820035e1497206e066b90542`, tree `d860647a484810578775a331517e483fa15da0da`, build `20261224.143550.415`, release fingerprint `421c91c7a0910d8a9e479fd2b9e401b88c843f46e9782dcad1cc222da9852f21`.
- Independent clean integration check: local commit `361297d17cbddc1f3b572cb5fa7263145bf4fdae`, tree `39384e5664e2c41701449412ca4919f22f84f728`, first parent exactly the production rollback above. Diff exactly 52 approved paths below, each blob AND actual worktree file byte-identical to frozen P4. All other tracked paths unchanged, no research archive promoted. All 20 release fingerprint assets recomputed independently. Engine source/bundle, SEC history, Account/Watchlist, Software Update, client-services, CSS, integrations, research19, validation-status, .nojekyll, login logo object identities preserved against main/P4. Original flat 4,377-entry SEC pin map independently parsed; all 26 candidate shards' SHA256 integrity verified, joined map exact (no duplicate/missing tickers). Sharding builder and test support included, builder not executed.
- Parent reported final 207/207 units, 270/270 exact engine outputs, and six offline features passing. Parent separately owns remote merged commit verification, Pages delivery and public post-release byte checking; this receipt does not claim post-release observation.

## Exact whitelist (52)

33 runtime: `analysis-worker-refactor.js`, `assets/js/exchange-calendar.js`, `assets/js/journal.js`, `assets/js/market-intelligence.js`, `assets/js/price-chart.js`, `index.html`, `release.json`, plus `assets/sec/pins/A.json` through `assets/sec/pins/Z.json` (26).

One builder: `scripts/build-sec-history.py`.

14 tests: `tests/benchmark_frontend.cjs`, `tests/benchmark_provider_cold.py`, `tests/smoke.py`, `tests/smoke_market_calendar.py`, `tests/unit/test-chart-cache-lifecycle.js`, `tests/unit/test-chart-hotpath.js`, `tests/unit/test-chart-invalidation.js`, `tests/unit/test-chart-period-attrs.js`, `tests/unit/test-overview-reset.js`, `tests/unit/test-provider-stale-scope.js`, `tests/unit/test-sec-history.js`, `tests/unit/test-selected-history-latency.js`, `tests/unit/test-selected-quote-dedup.js`, `tests/unit/test-terminal-cache.js`.

Four required unit helpers: `perf/chart-cache-lifecycle.cjs`, `perf/chart-hotpath.cjs`, `perf/chart-invalidation.cjs`, `perf/phase4-period-attr.cjs`.
