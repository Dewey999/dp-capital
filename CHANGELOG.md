# DP Capital — build history

This is a documentation index, not a deployment or a GitHub Release. Dashboard build identifiers are defined by `release.json`; engine version identifiers are separate.

## 2026.12.23.1 — 2026-12-23

- Added Software Update in the account menu and a green update notification.
- Removed manual refresh buttons from the header and Watchlist. Automatic market updates remain unchanged.
- Added automatic release checks and cache-bypassing reloads for browser and installed web apps.

[Release manifest](https://github.com/Dewey999/dp-capital/blob/5224eced0ff1cb3c9949ce50cc036a9a00188a5a/release.json) · [Approved production merge](https://github.com/Dewey999/dp-capital/commit/a5ae091600dd9ec304b896a564d82b0d78b22700) · [Production documentation checkpoint](https://github.com/Dewey999/dp-capital/commit/5224eced0ff1cb3c9949ce50cc036a9a00188a5a)

Existing release evidence and waived checks are recorded in [handoff log](docs/ai/HANDOFF_LOG.md) and [PR #65](https://github.com/Dewey999/dp-capital/pull/65).

## Shelf Lean V5.1.1 — 2026-12-20

Engineering release: Historical Validation optimization and reopening fix; preserves Shelf Lean V5.1 quantitative behavior per the approved release record.

[Engine release branch checkpoint](https://github.com/Dewey999/dp-capital/commit/4b5d65846fed3771a384d636006db36de1da4b5d)

## Shelf Lean V5.1

Structural engine release lineage and frozen comparison checkpoint.

[Engine checkpoint](https://github.com/Dewey999/dp-capital/commit/a1bff77417fc6c7ad23a7ab7c5f2a877cd402891)

## Suggested version tags (not created)

| Proposed tag | Immutable target commit |
| --- | --- |
| `v2026.12.23.1` | `a5ae091600dd9ec304b896a564d82b0d78b22700` |
| `engine-v5.1.1` | `4b5d65846fed3771a384d636006db36de1da4b5d` |
| `engine-v5.1` | `a1bff77417fc6c7ad23a7ab7c5f2a877cd402891` |

Only publish tags/releases after confirming their target and that no deployment workflow will be triggered. No historical versions have been invented or backdated.
