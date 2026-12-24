# Terminal Performance Engineering — Phase 2

**Readiness: NO-GO for unconditional deployment.** Read the [qualification verdict](Qualification.md), [paired browser results](Browser-comparison.md), [focused Company Information repeat](FI-reopen-focused.md), [validation scope](Browser-validation-scope.md) and [release/rollback plan](Release-Phase2.md).

## Scope and checkpoints

This work continues Codex's `perf/terminal-review` branch, not the separate Fundamental Intelligence research. The current production baseline and verified rollback is `cfd94a894113f879f390e5ab47fd94e3e2fc0492`; Codex's review is `ad7d0f20e9dc7f43bd538052fecde1b544ebfb7e`. The isolated Phase 2 review branch is `perf/terminal-phase2`; its first saved exact tree is `ee8d0ca0158f80878ae918ce609d7b2f05a33809` (commit `14845e1f2d60a1b36d7fb83e137116ce072945bb`). Read [baseline](BASELINE.md) first.

### Confirmed engineering defects and corrections

- [History scope](HistoryScope.md): same-ticker restoration had bypassed freshness and account/feed/generation checks. Eight offline UI cases: 1/8 on the previous review, 8/8 on the focused fix; ordinary valid hit still needs only one original provider read. Changed or expired scope appropriately requires a new read, rather than presenting stale bars.
- [Selected quote scheduling](SelectedQuote.md): wait only on the symbol's active batch and never publish a rejected raw price or obsolete stream result. Reuse the existing rolling per-session rate budget. Five strengthened tests failed on both production and original review, passed on the revised implementation; 12/12 scoped groups. This is correctness and causal ordering evidence, not real-provider latency.
- [Chart invalidation](chart-invalidation.json): deterministic real dashboard-to-chart replay with generated 750 daily and 12 intraday candles, no provider traffic. Redundant historical draws and 12-bar range scans across 60 quote updates: 60→0 for both, relative to production and Codex. Initial redundant date-cutoff constructions: 752→3; the one initial intraday request and zero repeat requests remained unchanged. Six exact output/readout states across quote changes, revised levels and scope/candle invalidation remained identical. Weak-key memo lifetime follows immutable completed engine snapshots. No pricing maths changed.

### Evidence and guardrails

- [Original paired analysis](results/reanalysis-original.md): reanalysis of Codex's archived 4 blocks without treating every frame or tick as an independent experimental unit. All observed samples remain in the prior report. Timings vary by host; no SLA inferred.
- [Worker contract](results/engine-contract.json): 150/150 full snapshot comparisons with synthetic histories in two Node worker message transports and the synchronous entry point, plus 5/5 protocol rejection checks. Original [120/120 worker snapshots](results/codex-worker.txt) independently reproduced. Combined 270 synthetic comparisons are **not** a rerun of earlier FI historical market-data validation. [20,820/20,820 session calendar comparisons](results/calendar.txt). No 2027 holdout data read. [16/16 re-open decision cases](results/historical-reopen.json).
- Public baseline [byte checks](results/public-baseline.txt) and all 4,377 company reports verified exact. The code delta is entirely frontend and supporting diagnostics. No cloud changes, account login, paid research calls, new runtime dependencies, private market observations, or new API keys.
- The original candidate's experiments with a new chart library, WebAssembly, database changes and new persistent caches remain rejected; there is no new production library.

### Reproduce targeted tests (local, no account login)

From a full checkout, with a separate worktree at the production SHA, run:

```bash
node scripts/prepare-release.cjs --check
node engine-src/build.cjs --check
node --test tests/unit/*.js
node perf/calendar.cjs /path/to/production
node perf/worker-parity.cjs /path/to/production
node perf/engine-contract.cjs /path/to/production .
node perf/historical-reopen.cjs .
# Use matching Chromium and Playwright on an offline, intercepted local fixture.
CHROMIUM=/path/to/chromium python perf/history-scope-browser.py . --assert
python perf/phase2-report.py docs/performance-review/results/serial/control.jsonl docs/performance-review/results/serial/rc.jsonl
```

The original reports, scripts, raw measurements and rollback plan remain under `docs/performance-review/`. Follow the current qualification report for the final readiness verdict. The owner's conditional deployment authorization is not a substitute for material release gates, and native Windows Edge/macOS Safari/live account validations are distinctly separate from Linux and mock-provider tests.
