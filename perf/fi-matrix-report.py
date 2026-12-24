"""Tabulate all disconnected paired reopen measurements without adjusting gates or trimming tails."""
import json,sys
from pathlib import Path
f=Path(sys.argv[1]);r=json.loads((f/'summary.json').read_text())
fmt=lambda x:'—' if x is None else f'{x:,.2f}'
print("""# Focused cached Company Information reopening check

The initial 2-pair smoke measured from a trusted click until a follow-up Playwright command observed matching DOM and waited two animation frames. Cached reopen appeared slower (115.6 ms → 160.05 ms), but those endpoints include automation transport and scheduling. They have **not** been discarded. The follow-up times landmarks entirely in the page to distinguish synchronous work, first observed matching DOM and frame delivery. This is a different metric, not a calibration of the original absolute numbers.

**Protocol frozen before measurement:** six paired pages with production vs. final runtime (AB), interleaved with two byte-identical production pairs (AA). AB orders AB/BA alternate. Ten trusted reopens per fresh, primed browser page, three sections expanded, all eight card values and chart label verified, from closed and visible. Each proof requires one core and one filings fixture call across the **entire page**, zero extra calls on reopen. The browser never logs in. This is a disconnected simulated-identity lab, not hosted verification. Source, browser versions and probe details in the paired comparison and protocol.

DOM = earliest observed time of complete matching cached data; handler = click capture to end of event bubbling (not exclusively app CPU); RAF = first and second requestAnimationFrame opportunity after matching content. These do not measure physical pixels. Page-level bootstrap resamples complete pairs. The 10 samples within a page are correlated. p95/p99 suppressed until 20/100 underlying events; no p99 estimates from a handful of clicks.
""")
for cat,title,arms in [('AB','Production vs final','Production | Final'),('AA','Noise control: identical production vs itself','Copy A | Copy B')]:
 d=r[cat]
 print('## '+title);print(f"\n{d['matchedPagePairs']} complete pairs, {d['attempted']} page attempts, {len(d['invalid'])} invalid. All included pages retained values and request counts: {d['correctAndNoExtraCalls']}.\n")
 print(f'| Endpoint | {arms} | Paired page-median Δ (descriptive 95% bootstrap) |\n|---|---:|---:|---:|')
 for k,m in d['metrics'].items():
  def summ(a):return ' / '.join(fmt(m[a][j]) for j in ('median','p95','p99'))+f" (n={m[a]['n']})"
  print(f"| {k} | {summ('a')} | {summ('b')} | {fmt(m['pairedMedian'])} [{fmt(m['bootstrap95'][0])}, {fmt(m['bootstrap95'][1])}] |")
 print()
print('Raw events, request proofs, signatures and fixed run order are retained. A/A variability is observed on two pairs only, not an upper bound on noise. A confidence interval containing zero does not prove non-regression. Native-browser and live provider/account validation remain separate gates.')
