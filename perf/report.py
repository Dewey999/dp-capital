"""Recompute all comparison tables from recorded observations."""
from pathlib import Path
import json, statistics as stats, math
lab=Path(__file__).resolve().parent
def data(n):
    return [json.loads(x) for x in (lab/'results'/(n+'.jsonl')).read_text().splitlines()]
def values(d):
    v={k:d[k] for k in ['ready','cold','repeat','marketCalls','quoteCalls','hover','zoom','switchFrame','watch','ingest','workers','menu','gridWrites'] if k in d}
    if 'validation' in d:
        v.update(firstValidation=d['validation'][0],reopen=d['validation'][1:],workerResponse=[j['ms'] for j in d['jobs']])
        assert all(j['ok'] for j in d['jobs'])
    for n,a in d['chartWork'].items():
        v[n+'Draws']=len(a['ms'])
        v[n+'Mutations']=a['changes']
        if a['ms']:v[n+'DrawMs']=a['ms']
    v.update(d['cdp'])
    v.update(heapMiB=d['heap']/1048576,longTasks=len(d['tasks']),mockRequests=len(d['requests']))
    return v
def collect(name):
    out={}
    for r in data(name):
        for k,v in values(r).items():out.setdefault(k,[]).extend(v if isinstance(v,list) else [v])
    return out
def number(x):
    return f'{x:.3f}'.rstrip('0').rstrip('.')
def compare(names):
    ds=[collect(n) for n in names]
    print('| Metric | '+' | '.join(names)+' | Δ first | Δ previous |')
    print('|'+'---|'*(len(ds)+3))
    for k in ds[0]:
        def dist(d):
            a=sorted(d.get(k,[]))
            if not a:return '—'
            return ' / '.join([number(stats.median(a))]+[number(a[math.ceil(q*len(a))-1]) for q in [.95,.99] if len(a)>=(20 if q==.95 else 100)])+f' ({len(a)})'
        def delta(d):
            if not d.get(k) or not ds[-1].get(k):return '—'
            a=stats.median(d[k])
            return f'{(stats.median(ds[-1][k])/a-1)*100:+.1f}%' if a>0 else '—'
        print('| '+k+' | '+' | '.join(map(dist,ds))+' | '+delta(ds[0])+' | '+(delta(ds[-2]) if len(ds)>2 else '—')+' |')
    print()
print('''# Recorded performance checkpoints

Each cell gives median, p95 when n ≥ 20, p99 when n ≥ 100, then sample count. Tails use nearest ranks. Deltas compare the last column of measurements with the first and, where applicable, the preceding candidate. Negative means lower. Counts and bytes have no time unit. TaskDuration, ScriptDuration and LayoutDuration are CDP seconds per scenario. Heap delta is bytes. Other times are milliseconds. Samples are pooled within each experiment and correlated within pages. Percentiles of a few runs are descriptive only.

## Final paired run

control is production. rc includes the calendar and grid changes. The date picker dialog was visible. Each pair used fresh contexts and the order alternated.''')
assert len({r['summary'] for n in ['control','rc'] for r in data(n)})==1
compare(['control','rc'])
print('## First trials, identical scenario within this table\n')
compare(['baseline','cache','render'])
print('## Rejected raster trial\n')
compare(['baseline','render','raster'])
print('## Validation and index trial\n\nDiscard menu here because the dialog was closed. original is production. final is the pre-calendar build.\n')
compare(['original','final'])
print('## DPR 2 extended replay, pre-calendar build\n\nDiscard menu here for the same reason.\n')
compare(['original-stress','final-stress'])
print('## Isolated repeat of the final paired run\n\nSame source and scenario. No simultaneous browser test jobs.\n')
compare(['serial/control','serial/rc'])
