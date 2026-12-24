"""Render the full direct VM and fresh worker results; all raw samples retained."""
import gzip,json,sys
from pathlib import Path
root=Path(sys.argv[1]) if len(sys.argv)>1 else Path(__file__).parent/'raw'
load=lambda name:json.loads(gzip.decompress((root/(name+'.json.gz')).read_bytes())) if (root/(name+'.json.gz')).exists() else json.loads((root/(name+'.json')).read_text())
data={mode:load(mode+'-sixty') for mode in ('vm','worker')}
arms=['production','phase1','phase2','phase3','phase3aa','phase4']
labels=['Production','Phase 1','Phase 2','Phase 3','P3 A/A','Phase 4 component control']
names={'cold.wallMs':'First snapshot handler','warm.wallMs':'Warm snapshot handler','cold.roundTripMs':'First worker round trip (incl. boot)','warm.roundTripMs':'Warm worker round trip','workerBoot.creationToLoadedMs':'Create to loaded worker','workerBoot.loadingMs':'Worker source/import load'}
fmt=lambda x:f'{x:.2f}'
print('''# Phase 4 — Analytical snapshot and worker consistency

## Verdict

Retain the Phase 3 calendar improvement and **do not introduce another engine/worker architecture or mathematical change**. Both larger studies support lower first-computation median under matched synthetic conditions. The previous Phase 3 first-snapshot p95 reversal (160.78 to 320.32 ms) did not repeat in either measured computation path. However, the fresh-worker round-trip tail and warm timings show variation and unfavorable samples; they do not establish a universal browser responsiveness guarantee. The earlier result is not discarded or overwritten. Native browser and live provider gates remain separate.

The Phase 4 arm in these studies is the **byte-identical analytical component control** captured at 9d9a94b3e6c5b7d0c24a11da308519b2f7ebd331 during research, not an evaluation of all final Phase 4 dashboard code. Confirm the three component hashes against the final candidate before citing this as its analytical-path evidence.

## Protocol

Two independent serial studies of 60 blocks each, six arms per block, fixed seed and balanced randomized execution order. Each block has the same synthetic 750-session OHLC, clock, and quote for all arms; six clock cases cycle (DST/early/regular/closed). Direct VM uses new JS execution context per arm/block and measures first technicalSnapshot with source parse outside the timer, followed by a warm DTE change. Worker mode loads actual pinned browser worker JavaScript through a Node worker_threads VM/importScripts adapter; the first handler includes received dataset freezing and calculations through the point immediately before posting result. Round trip includes host thread creation, import/parse, main-to-worker transfer and worker-to-main result receipt. Warm job reuses the frozen dataset and changes DTE. All 720 snapshots per study matched the same production reference JSON byte-for-byte; separate strict worker replay is the numerical regression gate. No production data, API calls, accounts or holdout access.

Each arm has 60 observations per metric. P95 is nearest rank; retain maximum and every raw sample, no p99 claim with n<100, no outlier exclusion. Paired bootstrap gives 95% descriptive intervals for block-paired median differences (3,000 draws); p95 tail estimates have high uncertainty at 60. Phase 3 and P3 A/A + Phase 4 are byte-identical in engine, calendar and worker; their differences directly quantify observed same-source variability. Phase 1 and Phase 2 are also byte-identical for these components.

GC observer collects actual performance entries in the appropriate V8 isolate, with interval overlap reported, and records thread CPU and heap before/after. Observation callbacks are flushed after timers to avoid counting callback processing in measured snapshots. No explicit GC. Heap snapshots are not retained-dashboard or whole-process memory measurements. Wall time minus measured thread CPU is descriptive and does not prove contention. A brief ~2.5-second summary of the VM results was run while the worker study was still executing; other benchmark lanes were held, but host scheduling and that small possible contention mean this is not a perfectly isolated physical host experiment.

The two one-block pilots are retained separately and not pooled. All measured samples, GC entries, relative times and shuffled orders are available compressed in raw/ with SHA256 manifest.

## Timing results

Each cell is median / p95 in milliseconds; n=60 per arm, metric and mode. Phase4 component control is **not** a whole-dashboard metric.
''')
for mode,d in data.items():
 print(f'### {mode.upper()}\n')
 print('| Metric | '+' | '.join(labels)+' |')
 print('|---|'+'---:|'*len(labels))
 for metric,v in d['summary'].items():
  print('| '+names[metric]+' | '+' | '.join(fmt(v[x]['median'])+' / '+fmt(v[x]['p95']) for x in arms)+' |')
 print('\nPaired block median difference and 95% descriptive bootstrap interval vs Phase 2; negative means lower. Parenthetic percentages compare marginal medians/p95s (not ratio of block differences).\n')
 print('| Metric | P3−P2 paired delta [95%] | P3 changes median / p95 | P4−P2 paired delta [95%] | P4 changes median / p95 | A/A paired delta vs P3 [95%] |')
 print('|---|---:|---:|---:|---:|---:|')
 def paired(v,ref):
  lo,hi=v['paired95IntervalVs'+ref]
  return fmt(v['pairedMedianDifferenceVs'+ref])+' ['+fmt(lo)+', '+fmt(hi)+']'
 def changes(v,base):
  return f"{(v['median']/base['median']-1)*100:+.1f}% / {(v['p95']/base['p95']-1)*100:+.1f}%"
 for metric,v in d['summary'].items():
  print('| '+names[metric]+' | '+paired(v['phase3'],'P2')+' | '+changes(v['phase3'],v['phase2'])+' | '+paired(v['phase4'],'P2')+' | '+changes(v['phase4'],v['phase2'])+' | '+paired(v['phase3aa'],'P3')+' |')
 print('\n### '+mode.upper()+' memory and actual GC overlap (cold jobs only)\n')
 print('| Arm | Heap before/after median MiB | Median thread CPU ms | Median wall−thread CPU ms | GC overlaps jobs | Top 3 with GC | GC overlap sum ms |')
 print('|---|---:|---:|---:|---:|---:|---:|')
 for arm,label in zip(arms,labels):
  v=d['diagnostic'][arm]
  print(f"| {label} | {v['heapBeforeMedianBytes']/1048576:.2f}/{v['heapAfterMedianBytes']/1048576:.2f} | {v['medianThreadCpuMs']:.2f} | {v['medianWallMinusThreadCpuMs']:.2f} | {v['anyOverlappingGc']}/60 | {v['tailWithGc']}/{v['tailCount']} | {v['totalOverlapGcMs']:.2f} |")
 print()
print('''## Causal interpretation and remaining limitations

- Phase 3 calendar cold-work removal is the independently established cause of fewer date/time conversions; no arithmetic changed. The lower matched first-computation medians replicated both in direct VM and worker paths. No new code is needed here. The historical P3 p95 reversal did not reproduce, but the study does not retroactively diagnose those original outliers.
- Direct P3 VM: zero of its top three times had a measured overlapping GC, although GC occurred in some samples. This does not substantiate a blanket GC explanation. Worker mode: measured GC overlapped every cold compute in every arm, and all three slowest per arm; overlap alone does not show the GC caused the delay. P3's slowest worker samples varied in measured overlapping GC and were largely represented in thread CPU; P3AA has different tails despite identical component bytes. This is scoped evidence, not a claim that host scheduling or GC fully explain prior observations.
- P3/P4 cold worker round-trip medians improve against P2. The p95 of identical P3AA and P4 controls can be worse than P2/P3, and creation-to-loaded timing also varies. Warm worker median P3 is modestly slower than P2, with a paired interval above zero; the identical Phase 4 control interval includes zero, and warm p95 is worse. Retain these unfavorable observations. No proven material browser regression or transferable causal warm-path fix; the browser study is a separate gate.
- Short-lived worker heap snapshots do not establish a leak, retention, GPU memory, native UI smoothness or actual network scheduling. No live market or provider request measured.
- Rejected speculative worker startup/prewarming, extra result caching, relaxed quote/data validation and engine math changes. Phase 2 already scoped/reused idle workers. The proven improvement is retained; the data do not justify new architecture.

## Reproduction

From a complete local public Git checkout of the candidate, with current exact pinned public history already available:

```bash
# Run timing modes in separate isolated timing windows.
export GIT_NO_LAZY_FETCH=1 GIT_TERMINAL_PROMPT=0
export GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=protocol.allow GIT_CONFIG_VALUE_0=never
node phase4-compute-study.cjs /path/to/phase4 vm 1 117 > pilot-vm.json
node phase4-compute-study.cjs /path/to/phase4 worker 1 118 > pilot-worker.json
node phase4-compute-study.cjs /path/to/phase4 vm 60 426417 > vm-sixty.json
node phase4-compute-study.cjs /path/to/phase4 worker 60 426418 > worker-sixty.json
python summarize-compute.py /path/to/results > Compute-Worker-Review.md
```

Never combine timings from unrelated browser or VM protocols; labels remain different. Use original Phase 3 docs and raw data to reproduce the previous lower-powered run. Follow separate final regression and native release controls.
''')
