# DP Capital Dashboard

GitHub Pages serves the root `index.html`. The application is a classic-script dashboard; script execution and CSS cascade order are intentional.

## Frontend layout
- `index.html`: markup, bootstrap, small inline helpers and startup-sensitive styles.
- `assets/css/`: ordered stylesheet groups extracted from the original page. Keep their link order and original rule precedence.
- `assets/js/journal.js`: original journal, account persistence and shared runtime.
- `assets/js/account-and-watchlist.js`: authentication UI, workspace navigation and watchlist controls.
- `assets/js/market-intelligence.js`: market research, strike display, data orchestration and earnings.
- `engine-src/`: deterministic engine source and build instructions.
- `calibration/`: frozen study, evaluator and regression tests.

When editing an external asset, increment its corresponding `?v=` value in index.html to avoid stale browser caches. Keep the original classic-script order and do not introduce async/defer on these extracted scripts without testing initialization. Existing engine, workers, provider services and frozen calibration paths remain unchanged.

## Checks
Run `node engine-src/build.cjs --check` and the regression tests in `calibration/collector/` from a complete Git checkout (some tests use historical commits). `read-dashboard.cjs` reconstructs inline script bodies for existing source-level tests. Verify signed-in desktop and mobile behavior in both themes before treating a release as fully tested.

This cleanup does not change the mathematical engine or historical study contract.
