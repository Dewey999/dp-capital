#!/usr/bin/env python3
"""Matched six-arm page-block statistics for Phase 4, retaining all failed/unattempted rows.

No external dependencies, browser, network or private research input. Pooled timing quantiles are descriptive;
uncertainty resamples complete matched page blocks. See --json or --summary-file for full numerical output.
"""
from pathlib import Path
from collections import Counter, defaultdict
import argparse, gzip, json, math, random, statistics as st

ARMS=("main","p1","p2","p3","p4","p3copy")
CONTRASTS=tuple((ref,"p4") for ref in ARMS[:4]) + (("p3","p3copy"),)
SEED=441212
DRAWS=3000
def require(ok,msg):
    if not ok:raise ValueError(msg)
def nval(x):return isinstance(x,(float,int)) and not isinstance(x,bool) and math.isfinite(x)
def q(values,p):
    return sorted(values)[math.ceil(len(values)*p)-1] if values else None
def validvalues(value):
    xs=value if isinstance(value,list) else [value]
    return xs if xs and all(nval(x) for x in xs) else []
def strict_json(s):
    def bad(x):raise ValueError("Invalid JSON: "+x)
    return json.loads(s,parse_constant=bad)
def rows_at(root,name):
    plain=root/(name+'.jsonl');z=root/(name+'.jsonl.gz')
    require(not(plain.exists() and z.exists()),"Ambiguous raw ledger; retain exactly one active form")
    if plain.exists():src=plain.read_text()
    elif z.exists():
        with gzip.open(z,'rt',encoding='utf8') as f:src=f.read()
    else:return []
    return [strict_json(line) for line in src.splitlines() if line.strip()]
def get_blocks(proto,rows,starts):
    require(proto["schema"]==1 and set(proto['sourceSHA256'])==set(ARMS),"Not a Phase 4 matched protocol")
    require(proto['sourceSHA256']['p3']==proto['sourceSHA256']['p3copy'],"A/A runtime identity failed")
    orders=proto['orders'];require(len(orders) in (6,12),"Unbalanced planned sample")
    for i in range(0,len(orders),6):
        part=orders[i:i+6]
        require(all(Counter(row)==Counter(ARMS) for row in part),"Malformed arms")
        require(all(Counter(row[j] for row in part)==Counter(ARMS) for j in range(6)),"Position imbalance")
        require(Counter((a,b) for row in part for a,b in zip(row,row[1:]))==Counter((a,b) for a in ARMS for b in ARMS if a!=b),"Predecessor imbalance")
    plan=[(i+1,i//6+1,j+1,a) for i,row in enumerate(orders) for j,a in enumerate(row)]
    def ids(rows):return [(r['block'],r['campaign'],r['position'],r['arm']) for r in rows]
    require(len(rows)<=len(starts)<=len(plan) and ids(rows)==plan[:len(rows)] and ids(starts)==plan[:len(starts)],"Duplicate, out-of-order, or unplanned trial")
    require(len(starts)-len(rows)<=1,"Multiple unrecorded attempts")
    blocks=defaultdict(dict)
    failures=[]
    for r in rows:
        if r.get("valid") is True:
            require(r.get("exit")==0 and isinstance(r.get('page'),dict),"Invalid page marked valid")
            blocks[r['block']][r['arm']]=r['page']
        else: failures.append({k:v for k,v in r.items() if k not in ('page','stdout','stderr','hostBefore','hostAfter')})
    valid=[r for r in rows if r.get('valid') is True]
    stats={"plannedPages":len(plan),"attemptedPages":len(starts),"terminalRecords":len(rows),"validPages":len(valid),"failedPages":failures,
           "unterminatedAttempts":len(starts)-len(rows),"unattemptedPages":len(plan)-len(starts),"completeMatchedBlocks":[k for k,v in sorted(blocks.items()) if set(v)==set(ARMS)],
           "unmatchedValidPages":[{"block":k,"arms":sorted(v)} for k,v in blocks.items() if set(v)!=set(ARMS)],
           "historySummaryParityAllValid":len({r["page"].get("summary") for r in valid})==1 and bool(valid),
           "armValidCounts":dict(Counter(r['arm'] for r in valid))}
    return {k:v for k,v in blocks.items() if set(v)==set(ARMS)},stats

def metrics(row):
    d={}
    for k in ('ready','cold','repeat','watch','ingest','hover','zoom','switchFrame','same','menu','marketCalls','quoteCalls','workers','gridWrites','streamBatches','streamRecords'):
        if k in row:d[k]=validvalues(row[k])
    if row.get('validation'):
        d['firstValidation']=validvalues(row['validation'][:1]);d['cachedValidation']=validvalues(row['validation'][1:])
    if row.get('jobs'):d['workerResponse']=validvalues([j['ms'] for j in row['jobs'] if j.get('ok')])
    for k,v in row.get('chartWork',{}).items():
        d[k+'Draws']=[len(v['ms'])];d[k+'Mutations']=validvalues(v['changes']);d[k+'DrawMs']=validvalues(v['ms'])
    for k,v in row.get('cdp',{}).items():d[k]=validvalues(v)
    for k in ('dashboardReady','finn','alpaca','claude','fixtureCompletionObserved','vault-status'):
        if k in row.get('startup',{}):d['startup_'+k]=validvalues(row['startup'][k])
    if nval(row.get('heap')):d['heapMiB']=[row['heap']/2**20]
    d['mockRequests']=[len(row.get('requests',[]))]
    if isinstance(row.get('watch'),list) and row.get('ingest'):
        d.update(watchDisplayedSPY=[len(row['watch'])],watchOfferedBatches=[len(row['ingest'])],watchDisplayPercent=[100*len(row['watch'])/len(row['ingest'])])
    if 'longtask' in row.get('supportedPerf',[]):
        tasks=validvalues(row.get('tasks',[]))
        if tasks or row.get('tasks')==[]:
            d['longTasks']=[len(tasks)];d['longTaskOccupiedOver50Ms']=[sum(max(0,v-50) for v in tasks)]
    if 'long-animation-frame' in row.get('supportedPerf',[]) and isinstance(row.get('loaf'),list):
        d['longAnimationFrames']=[len(row['loaf'])]
        blocking=validvalues([v['blockingDuration'] for v in row['loaf'] if nval(v.get('blockingDuration'))])
        if len(blocking)==len(row['loaf']):d['longAnimationFrameBlockingMs']=[sum(blocking)]
    for k,v in row.get('postGC',{}).items():
        if isinstance(v,list) and len(v)==2 and all(nval(n) for n in v):d['postGC_'+k+'_delta']=[v[1]-v[0]]
    return d

PRIMARY={'ready','cold','repeat','watch','hover','zoom','switchFrame','same','menu','workerResponse','firstValidation','cachedValidation',
         'startup_dashboardReady','startup_finn','startup_alpaca','startup_claude','startup_fixtureCompletionObserved'}
def threshold(k):
    if k in ('hover','zoom','switchFrame','same','menu'):return 50
    if k in ('watch','cold','repeat','workerResponse','firstValidation','cachedValidation'):return 150
    return None
def summary(vs,k):
    xs=[x for v in vs for x in v]
    if not xs:return None
    m=st.median(xs)
    a={'pages':len(vs),'events':len(xs),'median':m,'p95':q(xs,.95) if len(xs)>=20 else None,
       'p99':q(xs,.99) if len(xs)>=100 else None,'MAD':st.median(abs(x-m) for x in xs),'min':min(xs),'max':max(xs)}
    t=threshold(k)
    if t is not None:a['tail']={'thresholdMs':t,'events':sum(x>=t for x in xs),'pages':sum(any(x>=t for x in v) for v in vs)}
    return a

def rel(b,a):return 100*(b/a-1) if a is not None and b is not None and a>0 else None
def diff(b,a):return b-a if a is not None and b is not None else None
def boot_plan(n):
    rng=random.Random(SEED)
    # Group repeated unordered resamples to avoid recomputing duplicated quantiles.
    return Counter(tuple(sorted(rng.choices(range(n),k=n))) for _ in range(DRAWS))
def weighted_quantile(sorted_vals,counts,p):
    total=sum(counts[i] for _,i in sorted_vals)
    rank=math.ceil(total*p);seen=0
    for x,i in sorted_vals:
        seen+=counts[i]
        if seen>=rank:return x
    return None
def analyze_metric(key,pages):
    common=[(block,{arm:values[arm].get(key,[]) for arm in ARMS}) for block,values in sorted(pages.items())
            if all(values[arm].get(key) for arm in ARMS)]
    n=len(common)
    if not n:return {"matchedBlocks":[],"arms":{},"contrasts":{}}
    seq={arm:[val[arm] for _,val in common] for arm in ARMS}
    s={arm:summary(v,key) for arm,v in seq.items()}
    data={'matchedBlocks':[b for b,_ in common],'arms':s,'contrasts':{}}
    boots=boot_plan(n) if n>=4 else None
    p95_boot=bool(boots) and key in PRIMARY and all(v['events']>=20 for v in s.values())
    # P99 is shown descriptively at 100 pooled events, but uncertainty is omitted
    # unless every arm has >=500 observations across >=12 matched pages.
    p99_boot=bool(boots) and key in PRIMARY and n>=12 and all(v['events']>=500 for v in s.values())
    weighted=None
    if p95_boot or p99_boot:weighted={arm:sorted((x,i) for i,page in enumerate(items) for x in page) for arm,items in seq.items()}
    quant_draws=defaultdict(lambda:defaultdict(list))
    if weighted is not None:
        for idx,times in boots.items():
            c=Counter(idx);counts=[c[i] for i in range(n)]
            for prob in ([.95,.99] if p99_boot else [.95]):
                vals={arm:weighted_quantile(v,counts,prob) for arm,v in weighted.items()}
                for a,b in CONTRASTS:quant_draws[a+'→'+b][prob].extend([vals[b]-vals[a]]*times)
    for a,b in CONTRASTS:
        before,after=s[a],s[b]
        ds=[st.median(y)-st.median(x) for x,y in zip(seq[a],seq[b])]
        bs=[]
        if boots:
            for idx,mult in boots.items():bs.extend([st.median(ds[i] for i in idx)]*mult)
        contrast=a+'→'+b
        entry={'pageMedianDeltas':ds,'pairedPageMedianDelta':st.median(ds),
               'pairedPageMedianBootstrap95':[q(bs,.025),q(bs,.975)] if bs else None,
               'pooledEffects':{m:{'abs':diff(after[m],before[m]),'relativePercent':rel(after[m],before[m])} for m in ('median','p95','p99')}}
        for prob,metric in ((.95,'p95'),(.99,'p99')):
            obs=quant_draws[contrast].get(prob)
            entry['pooled'+metric.upper()+'DifferenceBootstrap95']=[q(obs,.025),q(obs,.975)] if obs else None
        if key in PRIMARY and n>1 and before['p95'] is not None and after['p95'] is not None:
            # Remove entire matched pages, not individual slow observations.
            sensitivity=[]
            for i in range(n):
                old=[x for j,pg in enumerate(seq[a]) if j!=i for x in pg];new=[x for j,pg in enumerate(seq[b]) if j!=i for x in pg]
                if len(old)>=20 and len(new)>=20:sensitivity.append({'omittedBlock':common[i][0],'delta':q(new,.95)-q(old,.95)})
            entry['leaveOneBlockP95']=sensitivity
        data['contrasts'][contrast]=entry
    return data

def analyze(root):
    p=strict_json((root/'protocol.json').read_text());rows=rows_at(root,'trials');starts=rows_at(root,'attempts')
    blocks,safety=get_blocks(p,rows,starts)
    page_values={i:{a:metrics(row) for a,row in block.items()} for i,block in blocks.items()}
    keys=sorted(set().union(*(v.keys() for b in page_values.values() for v in b.values())))
    result={'mode':p['mode'],'DPR':p['DPR'],'browser':p['browser'],'host':p['host'],'protocolSafety':safety,
            'method':'Nearest-rank p95 if ≥20 pooled events, p99 if ≥100. These are descriptive, correlated within pages. At least four complete page blocks for exploratory paired whole-block bootstrap, seed 441212, 3000 draws. Bootstrap p95 delta for primary latency endpoints when each arm supplies >=20 events; p99 delta CI only when >=12 complete blocks and >=500 events each. Tail thresholds diagnostic only, not promotion thresholds. A/A not used to subtract noise or erase negative results.',
            'metrics':{}}
    for k in keys:
        v=analyze_metric(k,page_values)
        if not v['matchedBlocks']:
            v['unsupportedOrIncompleteMetric']=True
        v['allCompleteBlockMetricPageCounts']={a:sum(bool(b[a].get(k)) for b in page_values.values()) for a in ARMS}
        result['metrics'][k]=v
    return result

def fmt(v):return '—' if v is None else f'{v:,.2f}'
def ci(v):return '—' if v is None else '['+', '.join(fmt(x) for x in v)+']'
def pct(v):return '—' if v is None else f'{v:+.1f}%'
def table(r):
    a=r['protocolSafety'];print(f"# Phase 4 matched six-arm {r['mode']} replay\n")
    print(f"{a['validPages']}/{a['plannedPages']} valid pages, {len(a['completeMatchedBlocks'])} complete blocks; attempted {a['attemptedPages']}; incomplete/unattempted rows and failures retained.")
    print("History summary exact match (all valid pages):",a['historySummaryParityAllValid'])
    for f in a['failedPages']:print(f"- Failed: {f['arm']} block {f['block']}, exit {f.get('exit')}; see raw ledger.")
    for f in a['unmatchedValidPages']:print(f"- Unmatched valid: block {f['block']}, {', '.join(f['arms'])}. Retained, not pooled into complete-block estimates.")
    print(f"\n{r['method']} Native physical display/real market/provider checks are not represented. Latency is ms, CDP Task/Script/LayoutDuration seconds, and counts/heap are explicitly labeled.\n")
    print('| Metric (complete blocks) | Production | Phase 1 | Phase 2 | Phase 3 | Phase 4 | P3 A/A copy |')
    print('|---|---:|---:|---:|---:|---:|---:|')
    for k,row in r['metrics'].items():
        vals=[]
        for arm in ARMS:
            v=row['arms'].get(arm)
            vals.append('—' if not v else f"{fmt(v['median'])}/{fmt(v['p95'])}/{fmt(v['p99'])} (n={v['events']})")
        print(f"| {k} (blocks={len(row['matchedBlocks'])}) | "+' | '.join(vals)+' |')
    print("\nCells: pooled median/p95/p99. Matched contrasts below are candidate-reference; zero-crossing is inconclusive, not non-regression. All relative changes and empirical percentiles are in summary JSON.\n")
    print('| Metric | P4−Main | P4−P1 | P4−P2 | P4−P3 | P3copy−P3 (A/A) |')
    print('|---|---:|---:|---:|---:|---:|')
    for k,row in r['metrics'].items():
        vals=[]
        for x,y in CONTRASTS:
            v=row['contrasts'].get(x+'→'+y)
            if not v:vals.append('—');continue
            e=v['pooledEffects']
            vals.append(f"{fmt(v['pairedPageMedianDelta'])} {ci(v['pairedPageMedianBootstrap95'])}; pooled {pct(e['median']['relativePercent'])}")
        print('| '+k+' | '+' | '.join(vals)+' |')
    print("\n## Diagnostic tails (primary metrics)\n\nEvents/affected pages above predeclared warning levels; these are not product SLAs. Complete-block pooled p95 differences and exploratory whole-block intervals.")
    print('| Metric | Main tail | P1 tail | P2 tail | P3 tail | P4 tail | P3copy tail | P4−P3 p95 | A/A p95 diff |\n|---|---:|---:|---:|---:|---:|---:|---:|---:|')
    for k,row in r['metrics'].items():
        if k not in PRIMARY or not row['arms']:continue
        vals=[]
        for a in ARMS:
            v=row['arms'][a];t=v.get('tail')
            vals.append(f"{t['events']}/{v['events']} ({t['pages']}/{v['pages']} pages, ≥{t['thresholdMs']} ms)" if t else '—')
        for contrast in ('p3→p4','p3→p3copy'):
            c=row['contrasts'][contrast];e=c['pooledEffects']['p95'];vals.append(f"{fmt(e['abs'])} ({pct(e['relativePercent'])}) {ci(c['pooledP95DifferenceBootstrap95'])}")
        print('| '+k+' | '+' | '.join(vals)+' |')
    print("\n**Release qualification is independent.** Any failed or missing arm, history mismatch, unfavorable measured tail, native/browser or authenticated provider uncertainty must be evaluated explicitly; timing statistics do not create authorization or a GO.")
if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('results',type=Path);p.add_argument('--json',action='store_true');p.add_argument('--summary-file',type=Path)
    args=p.parse_args();r=analyze(args.results);j=json.dumps(r,indent=2,allow_nan=False)+'\n'
    if args.summary_file:args.summary_file.write_text(j)
    if args.json:print(j,end='')
    else:table(r)

