# DP Capital

Stock research and trading intelligence for the wheel strategy (cash-secured puts and covered calls).

**[Open DP Capital](https://dewey999.github.io/dp-capital/)** · [Build history](CHANGELOG.md) · [Documentation](docs/README.md) · [Branch directory](docs/BRANCHES.md)

| Current documented release | Version |
| --- | --- |
| Dashboard | `2026.12.23.1` |
| Structural engine | Shelf Lean V5.1.1 |

The dashboard is a research aid, not an automated trading system. Structural levels are advisory price references, not exchange-listed contracts or calibrated probabilities.

## Features

- Market Intelligence: support and resistance, price charts, technical indicators and expiration-adjusted structural strike references.
- Advanced Research: independently initiated AI-assisted research using the user's own provider credentials.
- Watchlist, market overview and market calendar for monitoring securities.
- Trading Journal for tracking activity.
- Account Vault and per-user settings; Software Update reports available frontend builds.

One stock-history structural engine supplies Support & Resistance, indicators and Strike Levels. The 1/4/7/14/30-day presets and custom dates share the same selector. Closed exchange dates are unavailable. Historical validation is descriptive and computed on demand when Technical Indicators is expanded.

## Repository layout

| Location | Purpose |
| --- | --- |
| [index.html](index.html) | GitHub Pages entry point |
| [assets/](assets/) | Browser scripts, styling and visual assets |
| [engine-src/](engine-src/) | Shared structural engine source |
| [v9-engine-refactor.js](v9-engine-refactor.js) | Generated engine bundle (legacy filename, not the engine version) |
| [analysis-worker-refactor.js](analysis-worker-refactor.js) | Analysis worker integration |
| [client-services.js](client-services.js) | Browser service integration |
| [integrations/](integrations/) | Integration documentation and helpers |
| [scripts/](scripts/) | Maintenance/build tooling |
| [tests/](tests/) | Automated verification |
| [docs/](docs/) | Project documentation and continuity records |
| [release.json](release.json) | Software Update build manifest |

Existing runtime filenames and paths are intentional and must not be moved merely to tidy the repository.

## Development and research

Read [AGENTS.md](AGENTS.md) and the [development playbook](docs/ai/DEVELOPMENT.md) before changing code. Work on isolated branches, keep production releases owner-controlled, and preserve exact engine behavior unless a new engine change is approved.

Verification commands for future software changes:

```bash
node engine-src/build.cjs --check
node --test tests/unit/*.js
python tests/smoke.py
```

Use a full Git checkout for historical comparisons. Browser smoke tests use mock data and require Playwright/Chromium. Authenticated checks remain a release gate unless the owner explicitly approves a waiver.

Research and historical comparators remain isolated. See the [branch directory](docs/BRANCHES.md) and [engine research notes](docs/ai/ENGINE_RESEARCH.md). The 2027 holdout remains sealed.

## Security and privacy

Never commit credentials, API keys, private financial records or restricted research data. Use the approved credential paths and preserve user isolation. A public repository does not itself grant a software license.
