# Deterministic analytics source layout

The eight source units are ordered in `build.cjs`. They preserve the existing IIFE scopes and public API; this is a source organization change, not a runtime loader or mathematical change. The adaptive structural unit retains its shared private helpers and caches to avoid accidentally altering behavior.

- `indicators.js`: historical-bar checks and standard indicators.
- `listed-contract-ranges.js`: verified option-chain ranges.
- `data-quality.js`: freshness and quality gates.
- `legacy-analysis-snapshot.js`: compatibility snapshot.
- `stock-ranges.js`: stock-based model and delta math.
- `adaptive-structure.js`: evidence, ranking, reversal, policy, volatility and walk-forward checks.
- `listed-strike-matching.js`: listed strike availability.
- `option-preferences.js`: validated inputs.

Edit the source unit, then run `node engine-src/build.cjs --write`; use `node engine-src/build.cjs --check` to verify exact byte parity. The checked-in `v9-engine-refactor.js` is the generated browser release artifact and must not be edited directly. The browser and its worker consume the new artifact. The frozen evaluator retains `v9-engine.js` and `calibration/evaluator/replay.cjs` exactly as originally released. The separately versioned `replay-refactor.cjs` is for future validated use only. The client-only vault and quote services are separate.

Changes to the calculation contract are not automatically deployable. An existing frozen study must continue with its originally pinned engine, policies, replay and validation bytes. Do not relabel its digest or rewrite its plan. New releases need a reviewed contract transition and mandatory parity tests.

The independent quant advisory layer stays separate: its CDF has different zero/non-finite behavior and arithmetic ordering. Sharing it without proof of exact equivalence would be a mathematical change.
