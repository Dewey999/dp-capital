# Reproduction: Phase 3 FI cache reopening

Use a disposable disconnected Linux lab with no real account credentials. Python Playwright 1.62.0 and Chrome for Testing headless shell 151.0.7922.34; official archive `https://storage.googleapis.com/chrome-for-testing-public/151.0.7922.34/linux64/chrome-headless-shell-linux64.zip`, transfer integrity MD5 `792047b3c2625d7d4b0fc7c4fc67d7ad`. The local browser executable was restored from that archive in this fresh VM and tested. Do not install on an owner's machine merely to reproduce these measurements.

1. Prepare immutable complete worktrees for production `cfd94a894113f879f390e5ab47fd94e3e2fc0492`, P1 `ad7d0f20e9dc7f43bd538052fecde1b544ebfb7e`, P2 `98d73c400ac5da4ca5106488bef8cc2ece130dfa`, and locked P3 runtime named in the recorded final protocol. Give their paths to the runner below. Keep runtime and git HEAD unchanged during each sequence. Use no live Firebase, backend or market provider. If OS namespace isolation cannot be established, stop; an online request-intercepted browser is not a substitute.
2. For the historical same-probe replication, use the P2 `perf/fi-reopen.py`, P2 fixture checkout and arms `main`, `p1`, `p2`, and `control` pointing to exact same main directory. Four balanced Williams blocks, random seed 19931023, 10 clicks per page. The initial replication uses the old retained DOM references and degraded earnings fixture; it must not be mislabeled a complete-cache test.
3. For the new two-mode benchmark, use `fi-reopen-comprehensive.py`. The common fixture root is the exact P2 checkout; mode-specific modification occurs only in local fixture text. `complete` admits the known synthetic, valid earnings responses and proves both caches positive. `degraded` returns the same invalid earnings responses as before. Separately assert the count of all earnings retries and verify no additional SEC core/filings calls. Current attached popup and details, eight exact cards, eight exact chart bar amounts, expected revenue chart label, and successful-mode estimates/consensus are checked within the timed readiness function. Never aggregate the two modes. Do not change fixture after any arm has run without discarding the entire matched protocol as incomparable (retain previous log with its actual failure status).

```sh
export CHROMIUM=/local/chrome-headless-shell
export DP_DISCONNECTED_FIXTURE=1
export DP_FI_FIXTURE_ROOT=/absolute/path/p2-worktree
export DP_FI_EARNINGS_MODE=complete
unshare --user --map-root-user --net python /path/to/run-fi-study.py /tmp/new-fi-complete 10 4 /path/to/fi-reopen-comprehensive.py main=/path/to/main p1=/path/to/p1 p2=/path/to/p2 p3=/path/to/locked-p3
python /path/to/summarize-fi-study.py /tmp/new-fi-complete > /tmp/new-fi-complete/summary.json
# Repeat with DP_FI_EARNINGS_MODE=degraded and a new output folder.
```

For the trace-only reproduction use the exact original captured `fi-reopen-traced.py` (SHA-256 `de47d7b7b448469116e5174928a493e4b889b38b0c74ee989a76c732545d2eab`) and a separate isolated subprocess, e.g. `DP_TRACE_OUTPUT=/tmp/main-trace.json.gz unshare --user --map-root-user --net python /path/to/fi-reopen-traced.py /path/to/p2-fixture /path/to/main 6 > /tmp/main-trace-measures.json`. Repeat for `p2`. Run `summarize-fi-trace.py /tmp` to summarize the two trace-only logs. Raw traces use nested inclusive event intervals and may contain innocuous local tool paths; they are not native CPU utilization, account data, or browser performance gate samples. More complete readiness checks in the newer benchmark are not retroactive.

Raw retained output is chronological JSONL. Every iteration has its source fingerprint, exact fixture hash/commit, random order, valid/invalid status and measured values. No slow case is removed. Four page-level pairs per arm are a small sample; no p99 estimated from 40 events. Intervals containing zero do not prove latency nonregression; neither this lab nor the complete-cache fixture is a substitute for native browsers or authorized live-provider tests.
