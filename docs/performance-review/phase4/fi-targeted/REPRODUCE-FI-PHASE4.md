# Reproducing Phase 4 Company Information work from GitHub

No previous ZIP or private chat history is needed. All source/test artifacts below are review-only. Pin worktrees to production `cfd94a894113f879f390e5ab47fd94e3e2fc0492`, P1 `ad7d0f20e9dc7f43bd538052fecde1b544ebfb7e`, P2 `98d73c400ac5da4ca5106488bef8cc2ece130dfa`, P3 `9e1e30430e9832a326c74c6ed5cbf5dec9fa9325`, and exact locked P4 identified by the recorded final protocol. Keep these complete checkouts read-only and runtime/HEAD unchanged while comparing. The fixture is P3 `tests/smoke_fundamental.py`, not production providers, market data or customer information. No 2027 holdout data is needed or accessed.

## Environment and safety

Use isolated Linux Playwright 1.62.0, Chrome for Testing 151.0.7922.34 headless shell. The official publisher archive `https://storage.googleapis.com/chrome-for-testing-public/151.0.7922.34/linux64/chrome-headless-shell-linux64.zip` was verified against the previously recorded transfer MD5 `792047b3c2625d7d4b0fc7c4fc67d7ad` each fresh VM restore. The binary is test-only, no production dependency. No owner software install required. Launch solely via `unshare --user --map-root-user --net`, with the scripts' no-external-route checks, mocked local SDK/financial responses, blocked service workers, browser DNS blocking. Real identity access, token exchange, sign-in, provider credentials, external requests, and hosted staging are out of scope. If namespace isolation cannot be established, stop rather than try an online or authenticated substitute. Do not use production origin by opening it directly.

## Targeted experiment (rejected, reproducible)

`fi-warm-render-experiment.patch` applies one guarded display caller change to the pinned P3 `assets/js/market-intelligence.js`, including post-render cache receipt revalidation for exact expiry crossing. The full overlay source can be generated from the pinned file and patch in a fresh disposable scratch file, **not by editing an immutable control**. The replay asserts that the overlay is exactly the frozen source with that intended replacement and saves its SHA; no other runtime bytes change. Overlay hash `ae35710d7b5a88b2028605528148d6a4ae66f5b1c0aeb22aae51cf3c7db7940b`. Candidate rejected due no demonstrated end-to-end gain; no publishing.

Where the review files reside together (`$TOOLS`) and complete immutable worktrees are provided:

```sh
export CHROMIUM=/path/to/chrome-headless-shell
export DP_DISCONNECTED_FIXTURE=1
export DP_FI_FIXTURE_ROOT=/path/to/p3
export DP_FI_EARNINGS_MODE=degraded
python "$TOOLS/make-phase4-fi-probe.py" "$DP_FI_FIXTURE_ROOT" /tmp/phase4-fi-probe.py
# Use the archived exact probe and guard scripts from the same directory for reproduction.
# To regenerate the rejected candidate overlay using pinned source, copy only the source file to /tmp/fi-experiment.js and apply the recorded diff to that temp file.
cp "$DP_FI_FIXTURE_ROOT/assets/js/market-intelligence.js" /tmp/fi-experiment.js
patch /tmp/fi-experiment.js "$TOOLS/fi-warm-render-experiment.patch"
sha256sum /tmp/fi-experiment.js
unshare --user --map-root-user --net python "$TOOLS/phase4-fi-guards.py" "$DP_FI_FIXTURE_ROOT" "$DP_FI_FIXTURE_ROOT" > /tmp/guard-control.json
DP_FI_EXPERIMENT_JS=/tmp/fi-experiment.js unshare --user --map-root-user --net python "$TOOLS/phase4-fi-guards.py" "$DP_FI_FIXTURE_ROOT" "$DP_FI_FIXTURE_ROOT" > /tmp/guard-candidate.json
DP_FI_EXPERIMENT_JS=/tmp/fi-experiment.js DP_FI_EXPERIMENT_ARM=fx unshare --user --map-root-user --net python "$TOOLS/run-phase4-fi.py" /tmp/targeted-degraded 15 4 "$TOOLS/phase4-fi-probe.py" p2=/path/to/p2 p3="$DP_FI_FIXTURE_ROOT" p3clone="$DP_FI_FIXTURE_ROOT" fx="$DP_FI_FIXTURE_ROOT"
python "$TOOLS/summarize-phase4-fi.py" /tmp/targeted-degraded > /tmp/targeted-degraded/summary.json
```

The first original non-timed control diagnostic failed a stale valuation expectation before the experimental arm ran; corrected check requires actual fresh current-scope mock valuation receipts. The first timed P3 prime was invalid before measured clicks (fixture P/E N/A); preserve its raw error and do not silently replace it. These historical outcomes are not reclassified. Separate trace-only runs use `DP_FI_TRACE_OUTPUT=/tmp/p2.json.gz` with `phase4-fi-probe.py FIXTURE WORKTREE 12`; preserve corresponding `p2-measures.json` stdout, `p3` and `fx`. FX additionally sets `DP_FI_EXPERIMENT_JS`. `summarize-phase4-trace.py DIR p2 p3 fx` reads both compressed Chrome timelines and call events with thread CPU/duration, separate from timed samples. Historical Phase3 tdur reanalysis is preserved.

## Final locked comparison

The final qualification probe has a separately documented bounded 8s setup prerequisite: exact known current-scope fixture valuation and current financial cards must be correct before starting trusted reopens. It does not include those setup waits in reopening latency and does not extend a timeout based on unfavorable results. Prior invalid setup remains visible. `phase4-fi-final-probe.py` is generated from the strict probe by `make-final-fi-probe.py`; use archived bytes or regenerate and compare SHA256 `defb9a185ace1b8d396850c4a0c033be25856408607ce3a1f436065e27d4c615`. Final uses no experimental overlay. Six-arm even Williams sequence balances position/predecessor within 6 blocks; P3clone references byte-identical P3, not merely same version label. Complete mode must prove actual successful SEC+earnings cached and no measured retry; degraded mode must prove unchanged exact one failed history attempt per click and no new SEC/upcoming requests. Both preserve known eight card and chart values, attached current nodes and expanded disclosure state; complete mode also exact known upcoming date/estimates and consensus chart.

```sh
unset DP_FI_EXPERIMENT_JS DP_FI_EXPERIMENT_ARM DP_FI_TRACE_OUTPUT
export DP_FI_EARNINGS_MODE=complete
unshare --user --map-root-user --net python "$TOOLS/run-phase4-fi.py" /tmp/final-complete 12 6 "$TOOLS/phase4-fi-final-probe.py" main=/path/to/main p1=/path/to/p1 p2=/path/to/p2 p3=/path/to/p3 p4=/path/to/locked-p4 p3clone=/path/to/p3
# Repeat with distinct fresh output path and DP_FI_EARNINGS_MODE=degraded.
python "$TOOLS/summarize-phase4-fi.py" /tmp/final-complete > /tmp/final-complete/summary.json
python "$TOOLS/summarize-phase4-fi.py" /tmp/final-degraded > /tmp/final-degraded/summary.json
python "$TOOLS/report-phase4-fi.py" /tmp final-complete final-degraded
```

Order and source hashes saved before any page; if source changes, stop. The timing script retains every started page including slow and invalid. Do not rerun on a slow page to make a better number. Run timings serially without other intensive tests. Bootstrap uses complete matched page clusters so correlated reopens are not pseudo-independent. Report descriptive p95 differences and uncertainty, p99 withheld under 100 observations; no absolute SLA or equivalence claim from small page counts. Separately run final functional suites with exact locked commit guard `DP_EXPECTED_LOCKED_COMMIT=<40-hex> bash run-phase4-final-features.sh CHECKOUT NEW_RESULT_DIR`, only after timed workloads; all real accounts/native/live gates remain separate. The known automatic Journal pagination pointer timeout is diagnostic, not a passed click gate. Native checklist in `Native-owner-qualification.md` requires authorized review URL and owner-performed sign-in, without extra installs/API keys.
