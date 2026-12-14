# Unified analytical runtime

Edit the source units listed in build.cjs. Generate the release with `node engine-src/build.cjs --write`. Run `node engine-src/build.cjs --check` before committing. The browser and worker load exchange-calendar.js, quant-layer.js and then the same generated v9-engine-refactor.js. Keep cache revisions synchronized. Client services stay out of the worker.

- structural-policy.js contains the pinned distance-v1 configuration and the 11 values verified against the private checkpoint. There is no writable policy or remote lookup.
- market-contract.js validates history and quotes, integrates variance, forms terminal intervals and defines first-contact outcomes. An explicit split certificate must agree with feed and series. The legacy market proxy requests split-adjusted data without a per-response certificate. These histories stay Limited and uncorroborated discontinuities are blocked.
- adaptive-structure.js builds the DTE-independent map, calculates event-time evidence, ranks distinct levels and generates the historical summary. Immediate and intermediate brackets are descriptive. The Major slot can refer to another displayed level.
- strike-selector.js consumes distinct eligible zones for DTE and preserves structure-only blank DTE. Targets are historical volatility heuristics. Listed strikes, early assignment, implied volatility and touch forecasts are not inferred.
- indicators, listed-contract-ranges, data-quality, legacy-analysis-snapshot, stock-ranges, listed-strike-matching and option-preferences preserve public methods. The dashboard uses technicalSnapshot. The worker omits credentials and account data.

Exchange coverage is 2023–2028 including the January 9, 2025 closure. Verify new exchange notices before extending the schedule. Unknown schedules, closed target dates and incomplete paths fail closed. A business day alone never validates a listed contract.

Structural-only recovery: when the strict contract rejects an uncorroborated discontinuity, the snapshot may use a contiguous, strictly revalidated suffix of at least 60 completed sessions after the last suspect session. Mark it Limited and disclose the retained/excluded history. Legacy expiration estimates stay withheld on a shortened segment; direct V4.1 strike inference and its separate strict input contract are unchanged.

The browser also retries failed ordinary history through the existing split-basis endpoint, independently of DTE. The raw response and normalized feed are strictly checked before replacing the original rows. A rejected retry preserves the original safe failure/recent-history path; a healthy ordinary response makes no extra request. No direct V4.1 strike worker or model is changed.

Structural warning policy: ordinary large moves without independent corroboration may be retained as provisional descriptive data when the rest of the strict input checks pass. Common split-like overnight ratios and exceptional gaps still require a clean post-event suffix. No legacy expiry estimates or historical performance summary are published on histories with retained unverified moves. Direct V4.1 strike inference is unchanged. Dates and sizes of flagged moves are surfaced for troubleshooting.

Performance-only change: find the latest material break by reverse traversal; skip impossible pivot roles; limit volatility return construction to its actual 60-return window. Full snapshot equality was checked against the preceding production commit across synthetic regimes and history lengths. Owner diagnostic: `window.dpEngineHealth()` returns a bounded, credential-free history audit for the selected symbol, including retry rejection conditions and flagged sessions. It does not fetch new data or mutate state.
