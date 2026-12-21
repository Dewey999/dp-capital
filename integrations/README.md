# Weekly chart API integration

Apply the extension separately to clean copies of the current managed-vault and session-key backend sources before promoting the frontend. The backend itself lives outside this repository. Verify the active source and rollbacks for both services first. Keep the current calendar, credentials, access policy, deployment configuration and all other source files intact.

From this repository, with BACKEND pointing to a working copy that contains market.py, run

```sh
python integrations/install_week.py "$BACKEND"
PYTHONPATH="$BACKEND" python integrations/test_week.py
```

Inspect the diff. Confirm the authenticated intraday handler passes chartVersion week-v1 through the existing provider resolution to fetch_intraday. Older v103 and single-session requests retain their existing handling. The new branch requests a fixed window and interval, using the existing per-account provider cache. No client-specified date range or additional credentials are needed. The response can include extended hours. The dashboard filters those using the exchange calendar.

Run the current service tests and verify in staging with a real authorized account. Check the matching symbol, feed, completed 30-minute OHLCV, early closes, provider failure, chart period switching, and no weekly traffic on 1D startup. Verify split basis and history calendar deployment. Promote backend first with owner approval, then the tested frontend. Older servers cause a labeled daily fallback. Roll back frontend first and restore the captured service revisions if needed.

## Valuation strip (review candidate)

The existing authenticated Finnhub route family does not expose fundamentals in the inspected session-key and managed-vault source snapshots. This installer adds one POST route, `finn-valuation`, to both services, preserving existing auth and Finnhub provider budget/cache. It also adds exactly that route to the existing Vault provider allowlist (managed service only). Apply only to freshly exported, verified serving source copies; the installer stops if the expected route anchors differ.

```sh
python integrations/install_valuation.py BACKEND_SOURCE
python -m py_compile BACKEND_SOURCE/main.py BACKEND_SOURCE/valuation.py
python tests/test_valuation.py
```

Market capitalization uses Finnhub profile2's USD millions converted to dollars. No market-cap currency guess. Trailing P/E uses peTTM preferentially; if missing, the provider's trailing P/E excluding extraordinary items is explicitly identified in the tooltip. Negative/zero/invalid ratios are unavailable. Forward P/E uses the selected stock's last reported Finnhub quote divided by the sum of four consecutive upcoming fiscal-quarter consensus EPS estimates for matching US/USD profiles only, requiring analyst counts and valid periods. Finnhub EPS estimates require premium access; unavailable values are N/A, not invented. Provider lookups are isolated by UID and credential digest in the existing bounded cache (30 minutes), with no storage changes or new dependency. The browser uses the existing dpMarket POST route, only after selected history completes and a 750 ms delay; it does not request fundamentals for watchlist symbols. The browser cache is in-memory, bounded, generation/account scoped, and cancels superseded requests. No chart/engine calculations read valuation values.

References: https://finnhub.io/docs/api (Basic Financials, Company Profile 2, Earnings Estimates). Live entitlement, actual response field coverage/units, and responsive browser checks are pending. No deployments, credential reads, or new subscriptions authorized. If approved, export actual active revisions and retain rollback; apply and validate in authorized staging first, then deploy both APIs before the frontend. All existing routes and configuration must be retained. An old backend simply yields N/A. Roll back the frontend to the captured previous commit and restore prior service revisions if required.
