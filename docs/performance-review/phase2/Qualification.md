# Phase 2 engineering qualification — locked runtime

**Comparison:** production cfd94a8 versus Codex checkpoint ad7d0f2 versus Phase 2 runtime 3903a82. The final branch contains the same runtime fingerprint, plus evidence only. See [baseline](BASELINE.md), [all paired trial results](Browser-comparison.md) and [release plan](Release-Phase2.md).

## Main results, independently replicated

The preceding Codex candidate was independently reproduced in eight fresh mock-browser pages (4 interleaved AB/BA blocks). An additional eight fresh pages compared the complete Phase 2 runtime directly to production. All 16 were valid, with identical Historical Validation summaries. Each series has its own paired production control; comparisons between candidate columns from different series would be misleading. All timings refer to synthetic intercepted-provider data and actual Linux Chrome for Testing 151 browser callbacks, not native Edge/Safari or live provider latency.

| Measure | Production / Phase 2 | Interpretation |
|---|---:|---|
| Repeat ticker selection median | 281.2 → 69.9 ms | 75.1% lower; paired page-median delta −225.77 ms, exploratory 95% interval [−274.05, −194.6] |
| Repeat ticker selection p95 | 434.3 → 166.3 ms | 61.7% lower, 24 correlated selections per arm |
| Historical Validation cached reopen median | 69.8 → 7.0 ms | 90.0% lower; 8 opens per arm, paired interval [−219.65, −43.5] ms |
| Uncached ticker selection median | 365.2 → 359.45 ms | Inconclusive; paired interval [−151.7, +127.7] ms |
| Mock readiness median | 1,624.05 → 1,287.05 ms | Inconclusive; −2,225.2 to +287.4 ms |
| Historical Validation first open | 354.45 → 224.95 ms | Inconclusive; paired interval [−302.9, +219.1] ms |
| Watchlist assignment p95 / p99 | 144.8→126.2 / 306.9→312.8 ms | p99 slightly worse; no universal streaming speedup |
| Zoom / period-switch frame median | 28.55→16.95 / 24.85→17.25 ms | Descriptive improvements, physical compositing not measured |
| Background task time / main JS heap | 13.89→11.54 s / 4.65→4.87 MiB | Less task time; small heap increase uncertain; not total memory |
| Repeat nine daily quote/history selections | 9→3 daily history calls; 3→3 quote calls | No extra quote request; fixed synthetic scenario |
| Unchanged history chart | 30→0 draws, 330→0 DOM mutations | Deterministic workload reduction |
| Date grid rebuilds | 10→1 | No grid semantics change |
| Worker starts | 9→9 | Original 9→2 improvement NOT independently reproduced on this host |

All observations, including the less favorable original pilot, are retained. Small page counts mean intervals are descriptive; they cannot guarantee native 120 Hz or production latency. Primary wins are bounded history reuse and avoided unnecessary display work, not a general claim that every load is faster.

## Accuracy, functional protection, and cost

- 190/190 Node tests (actual final runtime; 0 failures, cancellations, or skips). Exact engine bundle/source identity. Final 270/270 synthetic exact snapshot comparisons in sync and worker paths, 5/5 protocol rejections, 20,820/20,820 calendar windows, 16/16 History guard checks. No independent 2027 data accessed. These are not a new financial backtest.
- Confirmed public SEC archive parity: 4,377 report byte hashes and mapping exact; no financial normalizer, backend, provider or data-source change. Earlier Phase 18/19 financial evidence remains separate; no claim of new coverage. Selected price now rejects invalid or wrong-ticker direct data before display: actual mock browser baseline incorrectly showed $7,351.25, revised showed `Price unavailable`; both kept 210 history bars, same one quote request. No fabricated quote, no stale dataset refresh shortcut. See [selected quote](SelectedQuote.md) and [history scope](HistoryScope.md).
- Six source files plus release manifest total 879,180→621,391 raw and 342,703→178,636 gzip6 bytes (−29.3% and −47.9%). These are changed-asset sums, not full site transfer. Compared with Codex: +2,127 raw and +721 gzip bytes to implement three verified guard/work reductions. No new production dependency/service.
- Accelerated fixed-clock stream stress: 115,200 accepted two-symbol updates and same number of rejected older events per arm; candidate forced-GC main handler heap 7.27–7.29 MB, stable across simulation. It excludes real DOM/network/GPU, wall clock and backend. Tests ran concurrently; elapsed CPU time is not a speed claim. Python offline foreign/valuation/quote contracts 6/6 and reviewed rules 4/4 passed. Engine generator and manifest checks passed. Two-tab independent mocked prices and offline/online toggle passed. No paid API, account login, or backend deployment.

### Company Information

Initial supplementary small comparison (2 AB/BA page pairs) exercised all eight financial cards, 3 disclosures, quarterly/annual controls and both main tabs. Zero startup SEC requests; one core plus one filing fetch after explicit opening; no requests on cached opens; no page errors. Initial expanded cached reopen pooled median 115.6→160.05 ms, with both page medians worse. This is a meaningful follow-up question, not a result to discard. Subsequent stronger physically disconnected controls are reported separately below once complete; do not pool the two protocols.

The browser controls are synthetic and do not prove absence of speculative connection attempts; see [validation scope](Browser-validation-scope.md). No account login was performed. Some attempted WPE smoke tests were blocked before launch (GTK/Graphene) or timed out on Journal navigation on both the candidate and production controls. The login-specific execution was not permitted and was not retried. Native Edge/Safari, Dock app and authorized live provider/account flows remain unverified. Raw copied browser trace paths are normalized to checkout/runtime placeholders for publication; original error/status and timings are preserved.

The [focused repeat](FI-reopen-focused.md) used 6 interleaved production/candidate page blocks and 2 byte-identical A/A controls; 16/16 valid fresh pages, 160 reopens, each with all eight values and chart/disclosures verified, one core and one filing call total across the entire page. Strong physical network isolation, offline synthetic identities, no real source/credential requests. Click→ready DOM median 27.8→35.0 ms (p95 69.4→162.1 ms); paired +10.9 ms, descriptive 95% interval [−7.1,+16.5]. First ready RAF median 39.55→45.95 ms, paired +9.9 [−11.28,+25.23]. Identical-byte A/A DOM pair median difference −8.15 [−22.55,+6.25]. The larger 44 ms initial effect was not confirmed at the new timing endpoint, but the unfavorable tails and median direction remain: DOM ≥150 ms occurred in 4/60 candidate clicks across three of six pages versus 0/60 baseline and 0/40 A/A. Outliers also occurred late in the repeated sequence, not just immediately after priming. None of these intervals prove either an induced slowdown or non-regression. A source comparison verified the entire `fiFetch` body, including the complete-cache early return, byte-identical between production and candidate (SHA-256 `0cdbf53e846140d42da132fe54c76a09a6336abe3f4c88b827b45f4112375d7c`); sharding only affects the uncached public-history lookup. No causal new cached FI work was established. Do not stack speculative FI changes into this terminal candidate or lower standards merely to pass a gate. The same-source A/A variation and persistent tail uncertainty warrant native/environment-specific validation.

**Readiness: NO-GO for unconditional production deployment.** The implemented engineering candidate and exact numerical safeguards are strong; cached selection, history reopening and redundant chart work have meaningful benefits. Real native-browser and authenticated data-flow verification remain absent, with unresolved FI reopening tail uncertainty. Maintain the current public release and the isolated candidate; do not initiate account login, backend changes or any deployment until these release conditions are satisfied or the owner explicitly accepts the specific limitations and authorizes an appropriately scoped release. This is not a finding of an actual accounting, authentication or deployment failure.
