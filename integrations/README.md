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

## Claude 5.6 model upgrade (review candidate)

The picker offers Sonnet 5.6 and Opus 5.6 at the same published standard token rates as the 5.5 versions; Haiku 5.5 and existing saved model choices remain selectable. No automatic switching, paid requests, or retries. Older report model labels and cost estimates are preserved. Opus 5.6 requires 30-day retention unless an organization qualifies for zero data retention; the picker discloses this, and Opus 5.5 remains available. Do not alter any organization's retention setup on its behalf.

The backend is hosted independently in two Gen2 functions. Export fresh **actual serving** sources, verify the rollback revisions and verify each research.py matches the reviewed reconstructed event-aware source hash before modifying it. The allowlist-only installer refuses any other source rather than guessing; if a hash differs, stop for review.

```sh
python tests/test_claude_56_model_patch.py "$BACKEND/research.py"
python integrations/claude_56_model_patch.py "$BACKEND/research.py"
python -m py_compile "$BACKEND/research.py"
```

Repeat for both session-key and managed-vault service sources before deploying either. Inspect the one-line diff and run existing backend tests. Existing request structure (one explicit request, adaptive model behavior/low effort, existing web-search tool, existing caps, no retries, no dashboard data) stays byte-identical. The reconstructed archive's actual limits are 8 target searches, 15 max, 32,000 output tokens; do not change them during this model-only release. Verify the actual serving configuration independently. Existing 5.5 clients continue to work after the backend upgrade. In authorized staging, verify GET model access for both 5.6 models and both credential modes, then a separately authorized paid research smoke for each model, including sources, strikes, usage, refusal/timeout handling and exact model ID. No provider settings changes. Promote both APIs before merging the frontend; rollback frontend first, then restore captured backend revisions if needed.

Official docs:
- https://platform.claude.com/docs/en/models/sonnet-5-6/migration-guide
- https://platform.claude.com/docs/en/models/opus-5-6/migration-guide
- https://platform.claude.com/docs/en/models/opus-5-6/whats-new-opus-5-6

### 2026-12-23 selector-only cleanup (review candidate)
Supersedes the previous picker policy above, not the backend compatibility policy. Sonnet and Opus 5.5 remain accepted by the unchanged backend allowlist for older clients but are no longer offered for new selections. Saved local preferences migrate to their 5.6 successors within the same family. Standard published token prices are unchanged ($2/$10 Sonnet; $4/$20 Opus per million input/output tokens; Haiku from $0.10/$0.50). Old report metadata and cost estimates are not migrated. The existing explicit paid research gate now discloses Opus 5.6 retention and requires acknowledgment per user/device before its first use, even if ordinary cost reminders were previously disabled. No changes to provider retention settings, credentials, routes, prompts, limits, tools, or retry behavior. Official model availability and prices checked 2026-12-23; actual account access and usage remain unverified. If Opus retention is unsuitable, select Haiku or Sonnet instead. No new backend deployment needed if existing serving revisions accept the 5.6 IDs; verify before release.
