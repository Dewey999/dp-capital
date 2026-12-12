# DP Capital

The root index.html is the GitHub Pages entry. Market Intelligence and Trading Journal share the existing sign-in, account preferences, API settings, watchlist and market data. Advanced Research is initiated independently. Its reports never enter quantitative calculations.

## Verification

Use a full checkout because baseline checks read historical commits.

```bash
node engine-src/build.cjs --check
node --test tests/unit/test*.js
python tests/smoke.py
```

The optional browser check requires Playwright with Chromium. Set CHROMIUM to an alternate installed executable. The test uses isolated local responses and a mock account. See engine-src/README.md for bundle details.

## Offline development

Run `node offline/replay.cjs /private/history.json /private/metrics.jsonl` with a new output path. Input is an array of ticker and bars objects. Each chronological IEX split-adjusted daily bar contains date, open, high, low, close and volume. The bounded fetch helper uses existing Alpaca credentials on demand. Keep all private files outside the served directory.

The runner creates historical close-origin projections in five-session steps. It uses only prefixes for features and future rows for evaluation. It checks absent sessions and discontinuities, compares the prior selector and current implementation at identical strikes, includes flat volatility and unstructured strike controls, and scores pivots, distance-bin placebos, gap-throughs, reactions and ranges. Calendar horizons require a matching terminal session. The mean losses in console output pool overlapping development rows. They cannot establish significance. Preserve date clusters, purge overlapping labels and reserve a fresh panel for confirmation. No automatic release path exists.

## Recovery

The full legacy source, frozen evaluator, calibration records tracked in Git, test suites and deployment scripts are retained at b314eab95664367732c006e6192947868d2c2a24 on archive/pre-unified-b314eab. Separate private backups contain cloud evidence. Never run old deployment scripts as cleanup. They can restart scheduled processing.

ops/checkpoint.sh creates private generation-checked backups and local source archives. ops/quiesce.sh requires that checkpoint, verifies the configuration, pauses the dedicated scheduler and saves a second snapshot. It leaves Cloud Run job images, private evidence, IAM, queue triggers and the legacy API available for rollback. The shared dpCapitalV1Api, authentication and RTDB remain in service. Do not remove shared credentials. Preserve outstanding device outboxes privately. Review residual traffic, grants and retention after the rollback window before any destructive cleanup.

For a single preregistered slice, run `python offline/compare.py /private/metrics.jsonl 7 call 2025-01-01 2026-12-01 8`. The last argument is a whole number of origin dates per block. Set it before inspection to cover at least the outcome overlap. The script drops forecasts crossing the end of the requested period. Positive paired values indicate a lower fixed-strike Brier loss. Nominal intervals are suppressed below 20 full blocks. These are development diagnostics only.
