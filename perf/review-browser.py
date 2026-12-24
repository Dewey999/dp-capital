"""Create the review table from unrounded matched raw outcomes; no third-party dependencies."""
from pathlib import Path
import json,sys,statistics as st
D=Path(sys.argv[1]); control=json.loads((D/'original/summary.json').read_text()); final=json.loads((D/'final/summary.json').read_text())
def fmt(x):return '—' if x is None else f'{x:,.2f}'.rstrip('0').rstrip('.')
def dist(m,arm):
 d=m[arm];return '/'.join(fmt(d[k]) for k in ('median','p95','p99'))+f" (n={d['n']})"
print('''# Phase 2 independent browser replay

Two separate alternating paired series, each with fresh browser processes and contexts: (A) the actual branch against its production parent, (B) the locked integrated runtime against the same frozen production parent. Do not treat the two production-control series as interchangeable or compare A-candidate directly with B-candidate as if paired. Pilot pages are separate, never pooled. No trials were rejected for slow timing. The artifacts retain nonzero exits and supporting metadata.

The production entrypoint runs as local files under Playwright request interception, synthetic identity, controlled provider and market clock, real JavaScript/DOM/worker scheduling. It performs ticker selections, 25-row stream, chart hover/zoom/period, History and calendar menu interactions at DPR 1. Native Edge/macOS Safari/Dock, compositing to physical pixels, real provider RTT, live wallet or Firebase access, and true wire-cache hit times are **not** measured. Browser = Google Chrome for Testing **Headless Shell 151.0.7922.34** on Debian Linux, Playwright 1.62.0; Codex originally used Chromium 156, not this binary.

Main: `cfd94a894113f879f390e5ab47fd94e3e2fc0492`. Original branch checkpoint: `ad7d0f20e9dc7f43bd538052fecde1b544ebfb7e`. Locked final runtime: `3903a8230030e8111c0d1b29de1f6a408d8cfc78`; individual input asset hashes in each environment.jsonl. Data relative to earlier saved Codex numbers are explicitly a replication on a different host. Numeric engine parity is established separately, not inferred from this fixture.

**Reading the tables:** cells are pooled median / p95 / p99 (observation count). The table suppresses unstable tails below 20/100 samples; page-level paired delta and seeded bootstrap bounds are from complete paired browser pages only, not treated as independent frames. At four pairs this is descriptive uncertainty, not a production SLA. Main-thread task duration in seconds; heap is main JS heap only; other timing metrics in milliseconds. Tab-level/revision-level median or counts include one observation per page when appropriate. Menu, watch and draw callbacks reflect assignment or RAF, not physical display latency. Cache requests are fixture counts, not billed requests.
''')
for s,title in [(control,'A. Independently reproduce Codex checkpoint'),(final,'B. Production vs integrated Phase 2 candidate')]:
 print('## '+title)
 print(f"\n{s['completePairs']} complete matched blocks; {s['attempted']} attempts, {len(s['failed'])} failed; History summary identical across valid pages: {s['summaryParity']}.")
 print('\n| Metric | Production median/p95/p99 | Candidate median/p95/p99 | Paired Δ, bootstrap interval |\n|---|---:|---:|---:|')
 for k in ('ready','cold','repeat','firstValidation','cachedValidation','watch','ingest','hover','zoom','switchFrame','menu','marketCalls','quoteCalls','mockRequests','workers','workerResponseMs','gridWrites','sameMutations','hoverMutations','zoomMutations','switchFrameMutations','sameDraws','hoverDrawMs','zoomDrawMs','switchFrameDrawMs','longestMainTaskMs','mainLongTasks','mainBlockingIndicatorMs','TaskDuration','LayoutCount','RecalcStyleCount','mainHeapMiB','Nodes'):
  m=s['metrics'][k];ci=m['paired95Bootstrap'];print(f'| {k} | {dist(m,"baseline")} | {dist(m,"candidate")} | {fmt(m["pairedMedianDifference"])} [{fmt(ci[0])}, {fmt(ci[1])}] |')
 print()
print('''## Interpretation and scope

Identical chart-sync input, date-menu grid writes, final quote timestamps, and provider request counts are acceptance signals independent of millisecond noise. The original worker creation reduction is host/scheduling dependent: this run did not reproduce it when replaying the original checkpoint. Under the fixed 65 ms dwell on this slower host a still-busy worker may legitimately be replaced on the next selection; no stale-work policy should be relaxed to improve that count. Warm-repeat timing cannot be interpreted as first selection latency. Any worsened p95/p99, first-open loading or shared-host variance remains visible above. No inference to live accounts, external providers, native Edge or native Safari is authorized by these measurements.

## Reproduction

Use a disposable full checkout, pin the two control refs and the candidate runtime, make `CHROMIUM` point to the stated Chrome-for-Testing binary, then run the accompanying `run-pairs.py HARNESS BASELINE CANDIDATE OUTPUT --pairs 4` followed by `summarize-pairs.py OUTPUT` (redirect to `OUTPUT/summary.json`). HARNESS must be the pinned original review checkout. Repeat with each candidate. For the compact table, use `review-browser.py ROOT` with matched output folders named `original` and `final`. Build manifests, raw per-interaction samples, trial order, timing, failures and checksums are in the sibling result folders. No keys, login, or production data are needed. CPU-steal and cloud scheduling may change absolute results.
''')
