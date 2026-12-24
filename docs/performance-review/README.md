# DP Capital terminal engineering review
## Review index

The [complete candidate snapshot](https://github.com/Dewey999/dp-capital/commit/f1f409f3f65b63406bb791fd697cfd693978c6e0) includes the tested runtime and its evidence. The documentation publication adds only this directory. All results here come from the original trials.

| Evidence | Files |
|---|---|
| Engineering report and decision log | [All eleven phases](Review.md) · [Technology decisions](Review.md#8-integrated-performance-and-technology-decisions) |
| Benchmark results | [Checkpoint tables](Measurements.md) · [Paired runs](results/serial/) · [All raw results](results/) |
| Regression and stress tests | [Test outcomes and Journal Notes retries](results/tests.txt) · [Compatibility](Review.md#9-stress-compatibility-and-regression) · [Extended replay](results/long.jsonl) |
| Validation | [Financial snapshots](results/parity.txt) · [Exchange calendar](results/calendar.txt) · [Synthetic replay screenshot](Synthetic-replay.png) |
| Remaining limitations | [Residual risks](Review.md#10-refinement-and-residual-risk) · [Release gates and rollback](Release.md) |

## Reproduction

Run commands from the repository root using the [original benchmark tools](../../perf/). The copies here preserve the recorded results.

The production checkpoint is `cfd94a894113f879f390e5ab47fd94e3e2fc0492`. GitHub Pages reported this revision built. Its HTML, manifest, market script and NBIS file matched the public site byte for byte. The candidate runtime is `6c79de7f07a2d8096f9f72c4d41a4933e044690a` on `perf/terminal-review`. Later evidence and documentation commits do not affect the runtime. Release ID is `20261224.120438.076`. No merge or production action was taken.

Read [the evaluation](Review.md), [checkpoint tables](Measurements.md) and [release procedure](Release.md). Raw samples are under results. The ZIP contains a baseline tree and a candidate tree. Full Git history is necessary for several existing unit tests that read earlier revisions.

## Reproduce

Use Linux with Node 24.22.3, Python 3.12, Playwright 1.62.0, Chromium 156.0.8078.79 and ordinary Git with the full commit graph. The original environment was Debian 13 with two CPU equivalents and an 8 GiB cgroup limit. The default viewport for replay is 1540 × 950. Linux Playwright WebKit 26.5 build 2336 ran the provider and mock authentication tests. Use Playwright's supported host dependencies. On this host missing libraries were staged from signed Debian packages in a temporary directory. No project dependencies were installed into the production runtime.

Run from a disposable full checkout. Keep new results outside the tracked evidence directory.

```bash
git fetch origin
git switch perf/terminal-review
git worktree add --detach /tmp/dp-original cfd94a894113f879f390e5ab47fd94e3e2fc0492
export CHROMIUM=/usr/bin/chromium
python -m pip install playwright==1.62.0 duckdb==1.4.3
python -m playwright install webkit
bash perf/regression.sh /tmp/dp-regression
node perf/calendar.cjs /tmp/dp-original
node perf/worker-parity.cjs /tmp/dp-original
node tests/benchmark_frontend.cjs /tmp/dp-original
bash perf/paired.sh /tmp/dp-original /tmp/dp-pairs
DPR=2 LOOPS=6 SCREEN=/tmp/terminal.png python perf/replay.py . 1
RELOAD=1 python perf/replay.py . 3
python perf/multitab.py .
python tests/benchmark_selection.py /tmp/dp-original 3 --traffic
python tests/benchmark_startup.py /tmp/dp-original --runs 3
python tests/benchmark_provider_cold.py /tmp/dp-original --engines chromium webkit --runs 2
DP_TEST_BROWSER=webkit python tests/smoke_google_login.py
npm ci --prefix perf --ignore-scripts
python perf/candidates.py
python perf/native.py
bash perf/cloud-review.sh local
python perf/report.py > /tmp/recorded-comparisons.md
```

The report command reads the supplied samples. To compare fresh samples, use a disposable copy and replace results/serial/control.jsonl and results/serial/rc.jsonl with the two output files from paired.sh. The optional `python perf/public.py /tmp/dp-original` checks only public assets and fails intentionally if the live version changes. No script requires a live login. Alternative libraries use loopback only. Do not host the lab server on a public address.

## Reading the measurements

The replay reuses the intercepted provider and mock auth setup in tests/benchmark_selection.py. All stock prices, dates and orders of arrival are synthetic. Historical candles are generated deterministically for 210 completed sessions with a fixed December 2026 clock. Network delays are 180 ms for daily history and 120 ms for a missing quote. Each normal replay selects three symbols then revisits them twice, performs 30 identical historical syncs, 120 pointer moves, 30 zooms and 30 period changes, sends 120 batches of 25 trades nominally 15 ms apart and checks the final timestamp on all rows. The final paired version also opens validation three times and toggles the visible date picker 20 times. Frame waits and browser timers are real, while market date is frozen. The replay tests the production socket handler using JSON messages. It does not measure an external socket.

* ready measures navigation to the mock Alpaca-ready flag. cold and repeat measure selection to a frame callback after the chart receives matching history and quote. They exclude final compositing and do not establish that support, strikes and validation have all finished.
* watch measures receipt to DOM assignment for displayed SPY updates. Intermediate visual ticks may be coalesced. ingest times the synchronous socket callback including serialization of the outer message. Worker response includes queueing, message transfer, computation and startup if applicable.
* Frame intervals include vsync. DrawMs times draw() using an injected timer, excluding raster completion. DOM mutation records cover the chart subtree. CDP deltas cover selection through the last interaction. Heap is main JavaScript heap, not total memory, GPU memory or worker heaps. Nodes include detached objects awaiting collection. Long tasks include startup. CPU time here is main-thread task duration, not host utilization.
* marketCalls and quoteCalls are fixture calls after selection. mockRequests is a separate count of intercepted startup/background requests. The cold-provider benchmark reports milliseconds since navigation with controlled delays for the vault, quote batches, snapshots, connection checks and market request. Wall time depends on shared CPU, network simulation and the harness.
* Each checkpoint uses fresh pages. The warm experiment reloads the same context. Playwright interception disables normal HTTP caching, so it measures same-context reuse only. Gzip sizes are calculated locally at level 6. Real Pages transfer samples are separate.
* Labels in the files are chronological. baseline, cache and render use the initial scenario. raster is a discarded prototype. original/final add the validation and worker probes before calendar tuning. Their menu result is invalid because the dialog was closed. control/rc and serial/control and serial/rc use the corrected visible dialog. The second series was run without concurrent browser tests. Do not combine different scenario lengths to compare total CPU or memory.

Additional controls are `node --expose-gc perf/session.cjs /tmp/dp-original` and `python perf/webkit-smoke.py`. The session control runs an accelerated clock for eight hours with a fixed regular-session flag, synthetic socket and no DOM. The WebKit adapter uses the same smoke assertions and waits for the dashboard-ready event instead of a fixed startup sleep.

## Phase 2 continuation

See [Phase 2 review](phase2/README.md), [independent browser comparison](phase2/Browser-comparison.md) and [controlled release/rollback plan](phase2/Release-Phase2.md). The original report remains unchanged; Phase 2 has its own tests and qualification evidence.

## Phase 3 continuation (review only)

See [complete Phase 3 research and reproduction index](phase3/README.md), [four-way qualification and verdict](phase3/Qualification.md), and [owner-dependent release gates](phase3/Release-Phase3.md). Prior branches and measurements remain intact. No production merge or deployment.

- [Phase 4 stabilization](phase4/README.md) — isolated investigation from the frozen Phase 3 checkpoint.

## Phase 4 final checkpoint

Corrected public runtime `41f810a92c0994fb820035e1497206e066b90542` retains prior performance improvements, fixes inherited provider/portfolio races, and preserves V5.1.1/SEC assets. Available offline tests and matched five-version research complete; deployment **NO-GO** with native/live and concurrent timing gates outstanding. Read [Phase 4 review](phase4/README.md).

- [Phase 5 final release qualification](phase5/README.md) — isolated checkpoint from exact Phase 4 runtime.

**Phase 5:** [Final qualification](phase5/README.md), exact Phase 4 candidate retained, targeted measurements and native/live gates; NO-GO.
