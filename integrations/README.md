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

## 2026-12-23 Advanced Research reference synchronization — blocked candidate

Main baseline: `551d04598c8eda1c077b131674618aecbdd1a46c` (tree `1cc698dcdf9accb9b7697d430b6ac7b76049fccc`). The frontend previously sent only ticker/DTE/expiration; the independent Claude backend chose a report quote, and V2 strikes could have an additional model-only basis. The selected-stock header separately uses Finnhub. Neither report basis was synchronized to the selected-stock quote.

The review frontend fetches/reuses the existing bounded Finnhub refresh before the explicit research request. If no recent valid quote exists, it uses at most one existing Alpaca snapshot with the selected feed and credential routing. The regular-session quote must be no more than 120 seconds old and from the current session; outside regular hours a recent print or a last-session print within 15 minutes of the previous completed close is explicitly labeled last reported. Unknown calendar sessions, invalid symbols/prices/timestamps, stale active-session quotes and unavailable providers block paid research. The Finnhub refresh respects the existing shared request budget and backoff; the fallback is bounded by an 8-second timeout. No retries or new AI searches, no startup requests. A 1% divergence warning is a display-only threshold. Signed distances update on the existing 5-second visible research refresh using existing fresh quote state, never shifting original levels, recomputing research conclusions, or changing history. Crossed levels and non-OTM strikes are labeled. Original research prices, report age, data and provenance remain visible.

**Backend integration is not complete.** Neither serving research.py nor the serving route source is checked into this repo. The Python helper is reviewable/tested, not a patch to a verified service. Before approval for release, export the current serving sources of both existing Gen2 functions (session keys and managed Account Vault) and retain their rollback revision/hash. Integrate and test the following, without activating any infrastructure:

1. In authenticated explicit advanced-research POST, accept the optional structured top-level `referenceQuote` containing symbol, price, asOf, source and session. On the synchronized path validate using `validate_reference` against server UTC time and the existing authoritative exchange calendar, regular open and latest completed close; keep legacy clients compatible. Review ticker/USD and provider provenance, optionally corroborate through already authorized quote resources if required by the service's trust model; the frontend-acquired quote is not cryptographically authenticated. Never include provider keys in a prompt. Do not accept a caller-supplied prompt.
2. Insert `prompt_instruction(reference)` into the existing prompt before the output schema, explicitly add top-level referencePrice and referenceAsOf fields and preserve current model/tools/limits/event-risk instructions. Validate the original parsed model echo before normalization. Use the validated provider quote as the existing normalizer's reference for level/strike geometry, not a separate web-search price. Keep external search quote evidence separate. Set report.quote price/asOf to the validated provider reference through that normalization path; retain provider provenance and avoid invented URL/source evidence. Do not overwrite a mismatched returned basis after the fact.
3. Call `verified_response(raw_report, normalized_report, reference)` before returning the result. Add its referenceStatus and referenceQuote fields to the existing response; errors must be explicit with no additional paid retry. Preserve usage metadata and existing partial-report semantics where possible. Do not claim model synchronization if the echo or normalization disagrees.
4. Only after both routes are implemented and tested, add `referenceQuoteVersion: 1` to the existing credential-mode-specific Claude connect response. The frontend refuses paid requests without that capability. The existing deployed backend is unchanged. Native Edge/Safari and authenticated provider/Claude smoke remain pending. Do not merge or deploy this review branch until owner explicitly approves and backend parity is verified.

Local tests: `python tests/test_claude_reference_quote.py`, `node --test tests/unit/*.js`, `node engine-src/build.cjs --check`. No actual Claude calls or cloud configuration changes. The Fundamental Intelligence branch is untouched; reconcile any overlapping asset/cache/document changes when the owner chooses integration order.

### Follow-up — offline backend integration completed, live verification pending

The two previously exported event-aware research.py copies have the same reviewed SHA256 (2924266b…). Applying the already approved allowlist-only 5.6 patch reconstructs the expected serving SHA256 `fc12867b353e53c59f6b67ad29323379e0e495f419e06fe72acb49578fd2f7ff`. The new `claude_reference_patch.py` accepts only that exact hash and the exact existing exchange-calendar.js hash. It installs two small pure-Python helpers, switches prompt only on synchronized requests, validates market hours against a reproducibly generated NYSE calendar, validates raw model echoes before normalizing, anchors all existing geometry checks on the request quote, keeps retrieved web quotes separately, and returns capability version 1. Legacy requests retain original prompt and output exactly in the mock comparison. No new dependency, provider request or cloud route. The browser's reference is user-supplied provider data (not a server-signed quote); the server verifies shape, ticker, source label and freshness, not independent vendor authenticity.

Full mocked run tests passed 6/6 against each reconstructed backend (including all five model IDs, stale/mismatched references, legacy output and request byte parity, holidays/early closes). The 159 frontend tests, two Python contract tests and engine bundle check passed. Browser smoke remains unavailable. Actual serving source, service revisions, authenticated BYOK/Vault and live Claude output are unverified because the cloud console is inaccessible (HTTP 403) and no authenticated cloud CLI is available here. Do not merge frontend before both actual backend functions pass preflight, deployment and capability verification. Owner has authorized this specific release; `deploy_claude_reference.sh FULL_REVIEW_COMMIT_SHA --preflight` exports actual serving sources and checks hashes without deployment; `--deploy` also preserves private rollback copies and updates only those two existing HTTP functions, after checking revisions have not changed. Script uses an immutable review commit and does not merge frontend or change IAM/config intentionally. If source hash differs, stop rather than force the patch. If one backend fails after the other succeeds, keep frontend unchanged (legacy clients remain compatible), inspect and recover from the verified rollback source. Do not expose the private config/archives or keys.

## Grok research · offline preparation

Use the original complete function archives named api.zip and vault.zip in a private directory. The Python-only review subset is insufficient for deployment. With Python 3.10+ run

```sh
bash integrations/prepare_grok.sh /path/to/private/directory
```

The script extracts fresh copies, checks the reviewed main.py and research.py hashes, adds the Grok route and adapter, runs offline tests with fake auth and provider transports, and writes two private candidate ZIPs. No service is changed. Never publish these exports. If either check fails, discard the candidate and review the current serving sources.

The authenticated grok-research route accepts a session xAI key. It bypasses vault lookup and shares the existing per-instance research lock, prompt, context allowlist, reference and expiration checks. The dashboard uses the session API. Saved Claude keys remain separate. Grok reports are transient. Requests made at different times include their own current timestamp and validated price.

Confirm Grok 4.7 access, response usage, citation format and search billing before release. max_turns limits agentic turns. Parallel tools are disabled and excess reported searches are rejected after the request. This cannot guarantee a billing ceiling. Verify current function revisions and rollback copies before any approved rollout. Release the compatible backend before the dashboard. Roll back the frontend first and restore the corresponding original function revisions. Paid testing and deployment require owner approval.

### Streaming trial
The opt-in URL uses ?grokTrial=1. The authenticated version 3 preflight sends only checkOnly. It makes no inference request. The paid path requires streamTrial and explicitResearch. The 540-second upstream budget assumes a 600-second HTTP function timeout. SSE search steps are observations, not a billing meter. Only provider-completed output or output explicitly truncated by the token limit with acceptable usage enters the report parser. The parser must verify the original price and timestamp. Disconnects can lose results because storage is disabled. No batch or automatic retry is used.

### Billing and history update
Version 4 adds billing metadata to the streaming trial. Keep integer cost_in_usd_ticks (10 billion per dollar), with cost_in_nano_usd converted when ticks are absent. Keep zero distinct from unavailable. The same account uses a stable prompt_cache_key routing hint without changing the instructions or sending old reports. Cache hits and savings are not guaranteed. History is scoped to the existing authenticated account root under grokResearchHistory, separate from Claude. Opening history never makes a provider request. The default dashboard stays paused.

### Trial model selection
Billing capability version 4 now advertises a models array. The trial defaults to grok-4.3 and also supports grok-4.7. An earlier version 4 without a model list supports only grok-4.7. The free check verifies backend support only. Actual billing and account model access depend on xAI. Lower token prices do not guarantee a lower total charge.

### Grok account storage
Main dashboard availability supersedes the earlier trial notes. On the reviewed vault export the installer also patches the provider list and saved-key resolution. Provision one scoped secret per eligible account before deploying the vault service. Run the offline verifier on the candidate. The dashboard requires a Grok status entry to enable account saving. Session research still uses the primary endpoint. Saved requests send a selection flag to the vault endpoint, and the backend checks the authenticated user and provider. A free check verifies backend readiness only.
