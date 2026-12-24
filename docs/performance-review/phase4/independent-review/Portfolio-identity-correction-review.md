# Independent review: portfolio selection versus delayed identity reset

Reviewed narrow patch `portfolio-identity-correction.patch`, SHA-256 `a6daa37d4f943f2d0d9f4d756fa3cd33a63d3a0350498d69d5c6e69d19d644e9`, applied to the original locked Phase 4 candidate `34a8115887ee23f4e61b11b32494658e27359a64`. Static review and independent readback of the network specialist's deterministic actual-selector browser results; no additional timing run, real provider, login, production or holdout access.

## Causal evidence

Every forced interleaving used the real selector, navigation handlers, existing identity polling closure and existing market retrieval; synthetic history fixture deliberately used portfolio-distinct first volume (1000 vs 2000), 210 bars, and isolated network. The timer hook controls ordering rather than changing runtime bytes. This is a functional reproduction, not a latency benchmark.

| Build | Identity poll after new selection | During new selection | Before selection | Old rows visible on returning to Market before poll |
|---|---|---|---|---|
| Phase 3 | fail, 3 total history reads incl. recovery | fail, 3 reads | pass, 2 reads | yes, all three |
| Original locked Phase 4 | fail, 3 reads | fail, 3 reads | pass, 2 reads | yes, all three |
| Corrected | pass, 2 reads | pass, 2 reads | pass, 2 reads | no, all three |

All three corrected cases admitted 210 current-portfolio bars on first attempt and retained them after the poll. Each made exactly one history read per portfolio, with zero reported browser errors. Neither baseline emitted old volume *during the new selection* (the original uncovered issue is previously loaded rows at navigation plus late reset). All historical failing cases recovered on repeat; do not label the original defect permanent data loss. The agent's 19 focused tests passed. Patch is independent of any speed-estimation work; repeat exact integrated unit, functional and benchmark evidence before release.

## Static audit

- `journal.js`: the existing portfolio selector keeps its local `saveAccountChoice`, `render`, and stream synchronization. A payload-free event is emitted only for a changed portfolio, after updating the local selection, before rendering. No authentication changes, account database reads/writes, credentials or account settings changes.
- `market-intelligence.js`: retain the identical reset body, auth-account listener and 300-ms polling fallback. The new portfolio helper calls this closure only when authorized and the research UID matches the auth UID. Navigation and the start of new market retrieval use this helper. The initializer remains local to the existing dashboard closure; no new global.
- The original reset updates `priorAccount` before clearing caches/analytics and incrementing the quote sequence. The corrected ordering lets a fresh request capture the current portfolio and sequence after reset; the later regular poll becomes a no-op. Existing generation/account/sequence validity tests and fallback behavior are intact. An already obsolete request cannot acquire a new selection's publication scope.
- A cleared market context produces empty chart/valuation/header state (no financial/history load). Existing overview cache/logo retry handling remains unchanged. No additional history fetch, network endpoint, provider call path, timer, cache schema, FI/SEC calculation, strike or engine change. The same-UID barrier does not manipulate login, Vault or auth transition behavior.
- Same portfolio selection does not emit the event. No-op timer guard retains prior behavior. Add/rename/delete or cloud-driven portfolio changes that bypass selector are still covered by the existing timer and now by the page/selection barriers; this is not a claim of instantaneous reset for every programmatic portfolio mutation or of new account-isolation security certification. Any pending same-UID queued selection behavior and existing reset of settings/option state are unchanged by design.

Recommendation: adopt the narrowly supported functional correction, provided exact final integrated test gates pass. Useful extra controls are same-selector no-op, navigation and selection after a programmatic portfolio change without the new event, delayed/signed-out/auth scope, and old in-flight selection. Do not broaden the repair into a portfolio/auth architecture rewrite. Reissue changed JS URL keys and the release manifest, save a new immutable runtime checkpoint, and do not relabel benchmarks of the superseded bytes as final-candidate evidence.
