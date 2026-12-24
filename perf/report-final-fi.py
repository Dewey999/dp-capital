"""Generate four-arm FI review table from complete runs, retaining all invalid pages, not an SLA."""
from pathlib import Path
import json,sys,statistics as st
D=Path(sys.argv[1]);print('# Locked Phase 3 Company Information qualification\n')
print('Run in a physically disconnected Linux browser with local synthetic providers; no real account, login or provider request. Browser-clock click capture to matching current DOM and two frame opportunities, not native display latency. All eight current cards and exact chart bar labels, current attached report/disclosures and immutable financial results checked for each click. In the successful earnings mode also the exact synthetic upcoming date, estimates and consensus history are checked, and the combined SEC+earnings warm cache is positively verified with no additional earnings requests. The separate degraded mode retains the prior deliberately failed earnings responses and records retries without suppressing them. Different fixture modes must not be pooled.\n')
for folder in sys.argv[2:]:
 p=D/folder
 if not (p/'summary.json').exists():continue
 S=json.loads((p/'summary.json').read_text());P=json.loads((p/'protocol.json').read_text());R=[json.loads(l) for l in (p/'trials.jsonl').read_text().splitlines()]
 print('## '+folder+'\n');print(f"{S['validPages']}/{S['attempted']} valid pages; {P['cyclesPerFreshPage']} trusted reopens per fresh page. {P['browser']}; exact arm hashes and trial order in the retained protocol. Number of paired samples is independent fresh pages, not clicks. medians and empirical tails are descriptive; p99 omitted below 100 per arm.\n")
 print('| Arm | Endpoint | Median / p95 / p99 (ms) | MAD | Paired page-median Δ [95% descriptive interval] |')
 print('|---|---|---:|---:|---:|')
 fmt=lambda v:'—' if v is None else f'{v:.2f}'
 for a,v in S['armResults'].items():
  for metric,m in v.items():
   pd=S['pairedAgainstMain'].get(a,{}).get(metric,{});delta='Reference' if not pd else fmt(pd['pairedMedianDelta'])+' ['+', '.join(fmt(x) for x in pd['bootstrap95'])+'] (n='+str(pd['nPairs'])+')';print(f"| {a} | {metric} | {fmt(m['median'])} / {fmt(m['p95'])} / {fmt(m['p99'])} (n={m['n']}) | {fmt(m['MAD'])} | {delta} |")
 print('\n| Arm | ≥150ms DOM latency | SEC core + filings (total) | Additional earnings upcoming + history in measured reopens | Positive complete earnings cache proof |')
 print('|---|---:|---:|---:|---:|')
 for a in S['armResults']:
  rr=[r['page'] for r in R if r['valid'] and r['arm']==a];m=S['armResults'][a]['domMs'];counts=[sum(p['requests'][i] for p in rr) for i in range(2)];after=[sum(p.get('earningsAfter',{}).get(k,0)-p.get('earningsBefore',{}).get(k,0) for p in rr) for k in ['upcoming','history']];complete=sum(p.get('earningsCacheOK') is True for p in rr);print(f"| {a} | {m['tail150']}/{m['n']} | {counts[0]} + {counts[1]} | {after[0]} + {after[1]} | {complete}/{len(rr)} |")
 print('\nInvalid trials (if any): '+str(len(S['invalid']))+'. Full errors retained in trials.jsonl; no removal based on slow timing.\n')
print('Native Windows Edge/macOS Safari/Dock, physical input/display and live-provider/access/account isolation remain independent production qualification gates. Cross-zero latency intervals are not proof of parity; preserve any unfavorable point estimates and tail results.')
