# DP Capital Terminal Performance Engineering — Phase 4

**Status: in progress, production held.** Branch `perf/terminal-phase4` starts from exact Phase 3 final checkpoint `9e1e30430e9832a326c74c6ed5cbf5dec9fa9325`. Prior runtime `01fcf0824edf2abcd7256df5bbf267905db1fef0` and all earlier evidence are preserved. Current production checked at start: `cfd94a894113f879f390e5ab47fd94e3e2fc0492`. No production login, deployment, backend change or holdout access authorized by this checkpoint.

- [Frozen Phase 4 protocol](PROTOCOL.md)
- [Phase 3 evidence and NO-GO](../phase3/README.md)
- [Phase 2 evidence](../phase2/README.md)

This index will be updated after the isolated experiments and integrated candidate lock. Native Edge/macOS Safari/Dock and authenticated live-provider qualification remain separate from Linux/offline-generated fixture evidence.

## Research completed so far (not a candidate lock)

- [Analytical snapshot/worker study](engine/Compute-Worker-Review.md): 60 matched blocks per VM/worker mode, including byte-identical controls. The Phase 3 compute gain replicated; the earlier first-computation p95 reversal did not. Worker boot/warm tails remain mixed. No engine modification recommended. Final candidate component hashes must match the measured control.
- [Cold startup investigation](cold-startup/Cold-and-startup-review.md): 36/36 fresh page attempts and 90/90 exact selection/visible UI signatures; startup and cold-ticker differences remain uncertain, byte-identical controls vary, cached ticker gain persists. Separate three-page CPU profiles indicate repetitive shared visibility/layout reads; no candidate-specific deterministic startup cause established.
- [Provider scope experiments](provider-scope/README.md): inherited stale token/cooldown and explicit 429 lifecycle races reproduced; isolated guards passed deterministic synthetic tests and independent static review, awaiting integrated qualification. These are correctness/request protection rather than claims of network speed.
- [Independent qualification plan](independent-review/Qualification-plan.md): balanced matched methodology and eventual owner-dependent checks.

No release is approved by this evidence checkpoint. Chart/FI experimentation and integrated performance/functional gates remain open.
