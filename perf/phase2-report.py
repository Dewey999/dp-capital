"""Summarize matched synthetic browser trials without treating within-page events as independent trials.
Usage: python perf/phase2-report.py control.jsonl candidate.jsonl
Rows must be in paired block order (same fixture/viewport/browser). No row is omitted on a timing basis.
"""
import json, math, random, statistics, sys
from pathlib import Path

def rows(path):
    return [json.loads(line) for line in Path(path).read_text().splitlines() if line.strip()]

def flatten(row):
    result = {}
    for key in ('ready','cold','repeat','menu','hover','zoom','switchFrame','watch','ingest','marketCalls','quoteCalls','workers','gridWrites'):
        if key in row: result[key] = row[key] if isinstance(row[key], list) else [row[key]]
    if row.get('validation'):
        result['firstValidation'] = row['validation'][:1]
        result['reopen'] = row['validation'][1:]
    if 'jobs' in row:
        assert all(j['ok'] for j in row['jobs']), 'failed worker job'
        result['workerResponse'] = [j['ms'] for j in row['jobs']]
    for name, val in row.get('chartWork', {}).items():
        result[name+'Draws'] = [len(val['ms'])]
        result[name+'Mutations'] = [val['changes']]
        if val['ms']: result[name+'DrawMs'] = val['ms']
    for key,val in row.get('cdp', {}).items():result[key] = [val]
    for key, target, value in [('heap','heapMiB',row.get('heap',0)/1048576),('tasks','longTasks',len(row.get('tasks',[]))),('requests','mockRequests',len(row.get('requests',[])))]:
        if key in row:result[target] = [value]
    return result

def quant(vals,p):
    return sorted(vals)[max(0,math.ceil(len(vals)*p)-1)]

def fmt(vals):
    if not vals:return '—'
    return f'{statistics.median(vals):.3f} / '+(f'{quant(vals,.95):.3f}' if len(vals)>=20 else '—')+' / '+(f'{quant(vals,.99):.3f}' if len(vals)>=100 else '—')+f' ({len(vals)})'

def bootstrap(diffs):
    if len(diffs)<4:return '—'
    rng=random.Random(61120)
    estimates=[statistics.median(rng.choices(diffs,k=len(diffs))) for _ in range(10000)]
    return f'[{quant(estimates,.025):.3f}, {quant(estimates,.975):.3f}]'

def report(left,right):
    assert len(left)==len(right)>0,'Both variants must include the same count of paired pages.'
    L,R=list(map(flatten,left)),list(map(flatten,right))
    if all('summary' in r for r in left+right):
        assert all(a['summary']==b['summary'] for a,b in zip(left,right)),'Numerical validation summary differs'
    print(f'Paired fresh page blocks: {len(L)}. Cell format: median / empirical p95 / p99 (observations). A dash means fewer than 20/100 events for the corresponding tail. Page medians paired by block; bootstrap intervals are exploratory, especially at small n.')
    print('| Metric | Control | Candidate | Median paired difference | Exploratory 95% interval | Paired pages |\n|---|---:|---:|---:|---:|---:|')
    keys=sorted(set().union(*(r.keys() for r in L+R)))
    for k in keys:
        a,b=[v for d in L for v in d.get(k,[])],[v for d in R for v in d.get(k,[])]
        if not a and not b:continue
        diffs=[statistics.median(y[k])-statistics.median(x[k]) for x,y in zip(L,R) if x.get(k) and y.get(k)]
        paired=f'{statistics.median(diffs):+.3f}' if diffs else '—'
        print(f'| {k} | {fmt(a)} | {fmt(b)} | {paired} | {bootstrap(diffs)} | {len(diffs)} |')

if __name__=='__main__':report(rows(sys.argv[1]),rows(sys.argv[2]))
