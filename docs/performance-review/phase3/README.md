# DP Capital — Terminal Performance Engineering Phase 3

**Final verdict: NO-GO for production.** Engineering and reproducible offline qualification complete; see [full qualification](Qualification.md), [final feature checks](Final-offline-features.md) and [remaining owner-dependent release gates/rollback](Release-Phase3.md).

**Repository/branch:** `Dewey999/dp-capital`, `perf/terminal-phase3`. The locked frontend runtime tree `c4e07a4642a5245a9e71b0b6ee538c4c7b08a684` was published as isolated checkpoint `01fcf0824edf2abcd7256df5bbf267905db1fef0`. Build `20261224.131941.819`, fingerprint `07e6a409129ab203388977951d45578a4dee94f37494b9436f5abe70d5a8df40`. This is **not** a deployed release. Production comparison remains cfd94a894113f879f390e5ab47fd94e3e2fc0492, Phase 1 ad7d0f20e9dc7f43bd538052fecde1b544ebfb7e, Phase 2 98d73c400ac5da4ca5106488bef8cc2ece130dfa. Another agent can reconstruct all four trees from these public Git refs without local ZIP or conversation history.

## Research index

- [Frozen protocol](PROTOCOL.md), [runtime checkpoint status](STATUS.md), [technology screen](Technology-Screen.md), and [independent methodology audit](independent-review/README.md).
- [Calendar cold work](results/calendar-cold.json): matched four-way actual source counters and synthetic boundary comparisons; no change to Shelf Lean mathematics.
- [Chart hot path](Chart-hotpath.md) and [lifecycle witness](results/chart-cache-lifecycle.json): exact four-arm generated output/visual-command comparisons, bounded cache and late-response protection.
- [Overview startup and sign-out](Overview-startup.md): reduced public node reconstruction and removed hidden stale quote nodes, no auth/provider changes. Retained initial fixture errors and negative controls; early witness used interception and DNS blocking, not a verified physical network namespace.
- [Cold path independent analysis](cold-experiments/Cold-path-review.md): both proposed extra chart/input changes rejected. Lossless raw files and original patches kept for reproducibility, not for production. The timing pilot with an unlocked control is preserved separately, not pooled.
- [Company Information diagnostic](COMPANY-INFORMATION-DIAGNOSTIC.md), [complete and degraded final qualification](FI-qualification.md), [reproduction instructions](REPRODUCE-FI-PHASE3.md). No change to FI runtime or financial calculations. Corrected benchmark's incomplete earnings fixture; keep favorable and unfavorable data separate. Raw historical controls, local Chrome trace and all four-arm output in `results/`.
- [Full qualification and release verdict](Qualification.md): direct matched four-version comparison, regression evidence and remaining gates. Earlier [Phase 2 report](../phase2/README.md) remains intact.

## Exact offline reproduction

From a full disposable checkout (the repository public code only; never access the sealed 2027 holdout or live private records):

```bash
git worktree add --detach /tmp/dp-main cfd94a894113f879f390e5ab47fd94e3e2fc0492
git worktree add --detach /tmp/dp-p1 ad7d0f20e9dc7f43bd538052fecde1b544ebfb7e
git worktree add --detach /tmp/dp-p2 98d73c400ac5da4ca5106488bef8cc2ece130dfa
git worktree add --detach /tmp/dp-p3 01fcf0824edf2abcd7256df5bbf267905db1fef0
node engine-src/build.cjs --check
node scripts/prepare-release.cjs --check
GIT_NO_LAZY_FETCH=1 node --test tests/unit/*.js
node perf/phase3-calendar-cold.cjs . --integrated
node perf/chart-hotpath.cjs /tmp/dp-main /tmp/dp-p1 /tmp/dp-p2 .
node perf/chart-cache-lifecycle.cjs .
# Full final engine runner; execute separately from browser timing.
bash perf/run-final-engine.sh /tmp/dp-p3 /tmp/dp-phase3-engine-review
python -B docs/performance-review/phase3/independent-review/asset_keys.py . cfd94a894113f879f390e5ab47fd94e3e2fc0492 ad7d0f20e9dc7f43bd538052fecde1b544ebfb7e 98d73c400ac5da4ca5106488bef8cc2ece130dfa
# Browser timing uses a physically disconnected OS namespace, exact local fixture and synthetic identity only.
export CHROMIUM=/path/to/chrome-headless-shell
export DP_DISCONNECTED_FIXTURE=1
unshare --user --map-root-user --net python perf/phase3-market-matrix.py /tmp/dp-main /tmp/dp-p1 /tmp/dp-p2 /tmp/dp-p3 /tmp/new-market
python perf/phase3-market-report.py /tmp/new-market > /tmp/new-market/Comparison.md
unshare --user --map-root-user --net python perf/phase3-market-matrix.py /tmp/dp-main /tmp/dp-p1 /tmp/dp-p2 /tmp/dp-p3 /tmp/new-market-stress --stress
python perf/phase3-market-report.py /tmp/new-market-stress > /tmp/new-market-stress/Comparison.md
```

`perf/phase3-market-replay.py` has a hard no-external-route prerequisite and local inert SDK stubs. The standard replay keeps archived scenario semantics; the separately labeled concurrent DPR2 stress alternates cached selections, quote batches and hover/zoom/period/panel work, uses fresh contexts and collects post-GC renderer counters. Replay/pilot results are descriptive; do not pool different protocols. See the FI reproduction guide for the matched complete/degraded scenarios. If physical isolation is unavailable, do not use a connected equivalent or actual account as fallback. Native Windows Edge, macOS Safari/Dock and actual refresh/display measurements require access to those devices and authorized live data checks. No new production dependencies or Cloud Shell required for this frontend-only candidate.
