# DP Capital — instructions for all AI coding agents

Start here, regardless of vendor (ChatGPT/Codex, Claude, Gemini, Grok, or another agent). Read [project context](docs/ai/PROJECT_CONTEXT.md), [engine and research](docs/ai/ENGINE_RESEARCH.md), [development and release](docs/ai/DEVELOPMENT.md), and the current README. These are living documents, not a substitute for checking the actual code and deployment state.

## Non-negotiable rules
- The project owner controls scope and production releases. Research is isolated in a branch. Never deploy, merge a production-affecting change, schedule a job, change cloud resources or spend money without explicit owner approval for that action.
- Highest priority: accurate, useful Support & Resistance across all tiers and practical structural Strike Levels for weekly covered calls/cash-secured puts. Prefer simpler, faster existing rules to added models, indicators or dependencies. Do not optimize for an arbitrary rating.
- Maintain one shared structural engine; do not reintroduce retired GARCH/HAR/QCB forecasting, probability claims, separate option-chain models or self-learning/promotion systems as production features without a new owner decision. Research may examine alternatives separately.
- Advanced Research is independent of the technical engine. Preserve explicit user initiation and existing limits, authentication, per-user isolation, provider contracts, and privacy.
- Never manufacture levels, metrics, validation results, test passes, deployment status or probabilities. A missing level is acceptable. Preserve evidence labels, data quality gates, expiry calendar, quote freshness and corporate-action safeguards.
- This repository is public. Never commit API keys, tokens, account identifiers, credentials, personal financial holdings, private market data, observations or licensed data. Use least privilege and existing secure configuration; do not expose credentials in prompts or logs.
- Preserve approved UI behavior. No unrelated redesigns, broad refactors, changes to dependencies, or regressions. Apply fixes across symbols unless a documented provider exception is justified.

## Every task
1. Fetch current refs, inspect relevant source and tests, identify baseline commit and actual task. Check for uncommitted/concurrent work; do not overwrite it.
2. State a short plan, then implement the smallest defensible change on a branch. For research, freeze the comparator and evaluation protocol before tuning.
3. Run the appropriate tests; report commands, results, failures and missing access honestly. For engine changes regenerate the bundle from source and check consistency.
4. Provide the diff/PR, evidence, risks, rollback reference, and whether release is pending. Do not claim production deployment from a commit alone.
5. Update the relevant context documents and append a dated checkpoint to docs/ai/HANDOFF_LOG.md for meaningful changes. Include baseline, changed behavior, test evidence, deployment status, and next action. Do not overwrite prior history or store personal information.

If an agent lacks write, terminal, cloud, or data access, explain the limitation and supply a reproducible procedure rather than inventing results. Explicit current owner instructions supersede stale preferences in these documents; record approved changes in the handoff log.

## Retired observational validation research
- Owner retired the independent prospective validation program on 2026-12-19. Do not resume collection, independent scoring, or the owner-only Engine Validation panel without a new explicit decision. Preserve existing archives, research refs and the sealed 2027 holdout.
- Keep ordinary on-demand descriptive Historical Validation in Technical Indicators, V5.1, provider data-quality safeguards, and Advanced Research unchanged. Do not delete original archives, credentials, or cloud infrastructure as part of the frontend cleanup. Cloud pause must be separately verified; do not imply past observations were scored.

## Retired TAI and Decision Intelligence
- Owner retired both on 2026-12-20. Do not resume research, schedule jobs, restore the tab, or reintroduce the worker, panel, or integrations. Preserve frozen archives and the sealed 2027 holdout.
- Shelf Lean V5.1 remains the sole production quantitative engine. Preserve Market Intelligence, Strike Levels, Advanced Research, Trading Journal, Account Vault, charts, watchlist, routing and provider contracts.
