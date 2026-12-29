# DP Capital V5

A single stock-history structural engine supplies Support & Resistance, indicators and expiration-adjusted structural Strike Levels. The 1/4/7/14/30-day presets and custom dates use the same selector. Closed exchange dates are unavailable. No separate forecasting model or benchmark request. Technical Indicators displays five summary cards and a conditional data-quality warning. Dashboard snapshots skip descriptive historical validation. Prices are advisory references, not listed strikes or calibrated probabilities.

## Verification

```bash
node engine-src/build.cjs --check
node --test tests/unit/test*.js
python tests/smoke.py
```

Use a full Git checkout for historical comparisons. The browser smoke test uses mock data and requires Playwright/Chromium. Authenticated live checks remain a release gate. The previous source and research are retained at `archive/v4.1-rollback` and `baseline/v5-structural`; no cloud services or provider credentials were deleted.
