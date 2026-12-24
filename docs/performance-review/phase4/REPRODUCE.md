# Reproduction from GitHub only

Clone the public repository and fetch the relevant branches. Do not import any private account data or sealed holdout. Use intact v5.1.1 source and offline generated fixtures. Immutable refs (see Qualification.md):

```bash
git worktree add --detach /tmp/dp-main cfd94a894113f879f390e5ab47fd94e3e2fc0492
git worktree add --detach /tmp/dp-p1 ad7d0f20e9dc7f43bd538052fecde1b544ebfb7e
git worktree add --detach /tmp/dp-p2 98d73c400ac5da4ca5106488bef8cc2ece130dfa
git worktree add --detach /tmp/dp-p3 9e1e30430e9832a326c74c6ed5cbf5dec9fa9325
git worktree add --detach /tmp/dp-p4 41f810a92c0994fb820035e1497206e066b90542
```

Run from the current Phase4 documentation checkout, using the isolated immutable paths for actual runtime. All timings use the same Chrome for Testing 151.0.7922.34 and Playwright 1.62.0 with synthetic offline SDK/provider fixtures. Must be physically disconnected (loopback-only network namespace); if missing, do not fall back to shared signed-in or actual account. No real provider credentials or paid requests. Use the existing development workstation for research only, not mandatory owner installations. Interleave across fresh pages, one timing workload at a time; do not choose favorable outcomes.

```bash
export CHROMIUM=/path/to/chrome-headless-shell DP_DISCONNECTED_FIXTURE=1
unshare --user --map-root-user --net python -B perf/phase4-market-matrix.py /tmp/dp-main /tmp/dp-p1 /tmp/dp-p2 /tmp/dp-p3 /tmp/dp-p4 /tmp/seq --mode sequential --blocks 6 --seed 202612244 --loops 1
python -B perf/phase4-market-report.py /tmp/seq --summary-file /tmp/seq/summary.json > /tmp/seq/Comparison.md
unshare --user --map-root-user --net python -B perf/phase4-market-matrix.py /tmp/dp-main /tmp/dp-p1 /tmp/dp-p2 /tmp/dp-p3 /tmp/dp-p4 /tmp/con --mode concurrent --blocks 6 --seed 202612245 --loops 1
python -B perf/phase4-market-report.py /tmp/con --summary-file /tmp/con/summary.json > /tmp/con/Comparison.md
```

On a stopped timing run retain `protocol.json`, `attempts.jsonl`, `trials.jsonl` or decompress the archived `.gz` alongside the other ledger files; --resume requires identical protocol/environment and records interrupted attempts as failures, not replaced samples. Archived results do not need reruns. Full receipts and `SHA256SUMS` are in their directories.

- Analytical/component study and final exact five-arm source tests: [engine report](engine/Compute-Worker-Review.md), [final2 scripts](engine/final2-qualification/).
- Startup: [cold lane report](cold-startup/Cold-and-startup-review.md), runner and raw files in same directory.
- Chart: [chart lane report](Chart-timeframe-study.md), `perf/phase4-chart-*`, `perf/phase4-period-attr.cjs`, `perf/chart-cache-lifecycle.cjs`, `perf/phase4-chart-loader-guard.cjs`.
- Provider/portfolio: [report and scripts](provider-scope/README.md) and [independent review](independent-review/Portfolio-identity-correction-review.md). `unshare --user --map-root-user --net python /tmp/dp-p4/perf/history-scope-browser.py /tmp/dp-p4 --assert` uses exact original 8-case fixture, `perf/selected-quote-dom.py` and `perf/overview-reset-browser.py` analogous. See `results/final2-safety/`.
- FI benchmark: [reproduction instructions](fi-targeted/REPRODUCE-FI-PHASE4.md), retained rejected experiment script, corrected final probe and raw final2 mode directories. The exact corrected source unchanged for FI calculation and renderer. [Final functional suites](Final2-offline-features.md).
- Inspect independent locked runtime audit scripts and JSON with exact local/public refs, then production public assets through existing read-only `perf/verify-public-release.py /tmp/dp-main`; do not attempt account sign-in. Native/live checks require separate written owner authorization and real devices/legitimate review environment, not an offline Linux proxy.

Full final branch contains docs/tests/measurement tools only beyond corrected runtime lock. Release remains NO-GO until material release safeguards and native/live qualification satisfied.

Archived final timing `trials.jsonl.gz` and `summary.json.gz` preserve every original byte; decompress with `gzip -dk FILE.gz` in a disposable copy. Each directory records raw/compressed SHA256 and byte counts.
