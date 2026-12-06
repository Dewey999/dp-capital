"""Read-only observer of captured production outputs. No optimizer or active-policy writes."""
from bisect import bisect_right
from collections import defaultdict
from datetime import date, timedelta
from time import monotonic
import math

ROOT='reports/performance-v1/'
HORIZONS=(1,5,10,20)
STATUSES=('held','broken','untested','pending','inconclusive')
MIN_TESTED=30
MIN_SYMBOL_DAYS=10
WINDOW_DAYS=90
TIERS=('Immediate','Intermediate','Major Structural')
TIER_MAP={'Immediate':'Immediate','Intermediate':'Intermediate','Intermediate 2':'Intermediate','Major structural':'Major Structural'}


def classify(level, atr, rows):
    """Daily-close protocol: touch near-side band (+/- .2 ATR), .5 ATR close reaction,
    .25 ATR adverse close break. A confirmed later break overrides an earlier bounce.
    Gap-and-recover bars that cross the breach and reaction thresholds are ambiguous.
    Role reversal requires a later retest from the opposite side and qualifying close.
    All decisions use only sessions inside the selected horizon.
    """
    sign=1 if level['side']=='support' else -1
    near=sign*(level['high'] if sign==1 else level['low'])
    far=sign*(level['low'] if sign==1 else level['high'])
    touch=False; bounce=False; broken=False; ambiguous=False; reversal=False
    for b in rows:
        low=min(sign*b['l'],sign*b['h']); high=max(sign*b['l'],sign*b['h']); close=sign*b['c']; opening=sign*b['o']
        if broken:
            if opening<far and high>=far-.2*atr and close<=far-.5*atr:reversal=True
            continue
        if close<far-.25*atr:
            broken=True;continue
        if low<=near+.2*atr and high>=far-.2*atr:touch=True
        if touch and close>=near+.5*atr:
            if opening<far-.25*atr or low<far-.25*atr:ambiguous=True
            else:bounce=True
    if broken:return {'status':'broken','roleReversal':reversal}
    if ambiguous:return {'status':'inconclusive','roleReversal':False}
    if bounce:return {'status':'held','roleReversal':False}
    return {'status':'inconclusive' if touch else 'untested','roleReversal':False}


def valid_bar(b):
    try:
        o,h,l,c=(b[k] for k in ('o','h','l','c'))
        return all(math.isfinite(v) and v>0 for v in (o,h,l,c)) and l<=min(o,c)<=max(o,c)<=h
    except (KeyError,TypeError):return False


def horizon_scores(r, sessions, raw, split, horizon, today):
    """Ignore capture date, even after-hours; use next complete NY sessions only.
    Require prior completed session for split basis checks; never impute missing bars.
    """
    i=bisect_right(sessions,r['day'])
    if i<1 or len(sessions)-i<horizon:return None
    ref=max(0,i-2)
    dates=sessions[ref:i+horizon]
    if any(d not in raw or d not in split or not valid_bar(raw[d]) or not valid_bar(split[d]) for d in dates):
        if (today-date.fromisoformat(dates[-1])).days<7:return None
        reason='Missing completed bars'
    else:
        ratios=[split[d]['c']/raw[d]['c'] for d in dates]
        reason='Split or adjustment discontinuity' if max(ratios)/min(ratios)>1.002 else None
    if reason:return {'reason':reason,'levels':[{'status':'inconclusive','roleReversal':False} for z in r['levels']]}
    return {'levels':[classify(z,r['atr'],[raw[d] for d in sessions[i:i+horizon]]) for z in r['levels']]}


def counts():return {**dict.fromkeys(STATUSES,0),'roleReversal':0,'tested':0,'rate':None,'eligible':0,'encountered':0,'coverage':None}


def _aggregate(entries,today,complete):
    out={'windowDays':WINDOW_DAYS,'asOf':None,'scanComplete':complete,'recorded':len(entries),'distinctTickers':len({x['ticker'] for x in entries.values()}),'horizons':{}}
    for h in HORIZONS:
        sides={s:counts() for s in ('support','resistance')};unique=defaultdict(set); weeks=defaultdict(lambda:{s:counts() for s in sides});week_unique=defaultdict(set)
        for r in entries.values():
            week=(date.fromisoformat(r['day'])-timedelta(days=date.fromisoformat(r['day']).weekday())).isoformat()
            scores=r['scores'].get(str(h));sample=(r['ticker'],r['day'])
            for j,s in enumerate(r['sides']):
                z=scores['levels'][j] if scores is not None else {'status':'pending','roleReversal':False};k=z['status']
                for c in (sides[s],weeks[week][s]):
                    c[k]+=1;c['roleReversal']+=int(z.get('roleReversal',False))
                    if scores is not None and not scores.get('reason') and k!='pending':
                        c['eligible']+=1
                        c['encountered']+=int(k in ('held','broken','inconclusive'))
                if k in ('held','broken'):unique[s].add(sample);week_unique[week,s].add(sample)
        def finish(c,n):
            c['tested']=c['held']+c['broken'];c['symbolDays']=n
            if c['eligible']:c['coverage']=c['encountered']/c['eligible']
            if c['tested']>=MIN_TESTED and n>=MIN_SYMBOL_DAYS:c['rate']=c['held']/c['tested']
        for s,c in sides.items():finish(c,len(unique[s]))
        for w,cs in weeks.items():
            for s,c in cs.items():finish(c,len(week_unique[w,s]))
        out['horizons'][str(h)]={**sides,'evaluated':sum(c[k] for c in sides.values() for k in STATUSES if k!='pending'),'weeks':[{'week':w,**cs} for w,cs in sorted(weeks.items())]}
    return out


def tier_metadata_ready(entry):
    tiers=entry.get('tiers')
    return isinstance(tiers,list) and len(tiers)==len(entry['sides']) and all(t in TIERS for t in tiers)


def aggregate(entries,today,complete):
    # Retain the existing all-level report for older clients. Tier aggregation is
    # a projection of the original per-level outcomes, not a new evaluation.
    out=_aggregate(entries,today,complete)
    grouped={tier:{} for tier in TIERS}
    unknown=0
    for key,r in entries.items():
        if not tier_metadata_ready(r):
            unknown+=1
            continue
        for tier in TIERS:
            positions=[j for j,t in enumerate(r['tiers']) if t==tier]
            if not positions:continue
            grouped[tier][key]={**r,'sides':[r['sides'][j] for j in positions],
                'scores':{h:{**score,'levels':[score['levels'][j] for j in positions]} for h,score in r['scores'].items()}}
    out['tierMetadataPending']=unknown
    for tier,subset in grouped.items():
        detail=_aggregate(subset,today,complete)
        for h in HORIZONS:
            out['horizons'][str(h)].setdefault('tiers',{})[tier]=detail['horizons'][str(h)]
    return out


def run_performance(bucket,api,now,limit=96,budget=150):
    # Imports deferred to keep the pure protocol independently testable.
    from store import generation,write,load,once
    from worker import fetch,prices
    started=monotonic();today=now.date();cutoff=(today-timedelta(days=WINDOW_DAYS-1)).isoformat()
    index_key=ROOT+'index.json';state,gen=generation(bucket,index_key)
    state=state or {'entries':{},'cursor':None,'start':cutoff};entries=state['entries']
    entries={k:v for k,v in entries.items() if v['day']>=cutoff}
    cursor=state.get('cursor');start=state.get('start') if cursor else cutoff
    iterator=bucket.list_blobs(prefix=ROOT+'observations/',start_offset=ROOT+'observations/'+start+'/',page_token=cursor or None,page_size=limit)
    page=next(iter(iterator.pages),None);files=list(page) if page is not None else [];next_cursor=iterator.next_page_token
    work=[]
    for blob in files:
        key=blob.name[len(ROOT+'observations/'):]
        if key.split('/')[0]<cutoff:continue
        existing=entries.get(key)
        if existing and len(existing['scores'])==len(HORIZONS) and tier_metadata_ready(existing):continue
        r=load(bucket,blob.name)
        if not r or r.get('method')!='daily-close-v1':continue
        e=entries.setdefault(key,{'day':r['day'],'ticker':r['ticker'],'policy':r['policy'],'revision':r['revision'],'sides':[z['side'] for z in r['levels']],'scores':{}})
        # Backfill labels from the immutable source, even for fully scored entries.
        # Refuse inconsistent ordering; never reinterpret or overwrite outcome receipts.
        if e['sides']!=[z['side'] for z in r['levels']]:
            print('Performance tier metadata mismatch; entry deferred',flush=True)
            continue
        tiers=[TIER_MAP.get(z.get('tier')) for z in r['levels']]
        if all(t in TIERS for t in tiers):e['tiers']=tiers
        if len(e['scores'])<len(HORIZONS):work.append((key,r,e))
    if work:
        earliest=min(r['day'] for _,r,_ in work)
        calendar=fetch(api,'https://paper-api.alpaca.markets/v2/calendar',{'start':(date.fromisoformat(earliest)-timedelta(days=10)).isoformat(),'end':(today-timedelta(days=1)).isoformat()})
        sessions=sorted({v['date'] for v in calendar});groups=defaultdict(list)
        for key,r,e in work:
            i=bisect_right(sessions,r['day']);due=[h for h in HORIZONS if str(h) not in e['scores'] and i>=1 and len(sessions)-i>=h]
            if due:groups[r['ticker'],r['feed']].append((key,r,e,due,sessions[max(0,i-2)],sessions[i+max(due)-1]))
        for n,((ticker,feed),batch) in enumerate(groups.items()):
            if n>=12 or monotonic()-started>=budget:break
            try:
                start_day=min(x[-2] for x in batch);end_day=max(x[-1] for x in batch)
                raw,split=(prices(api,ticker,feed,start_day,end_day,a) for a in ('raw','split'))
                for key,r,e,due,_,_ in batch:
                    for h in due:
                        result=horizon_scores(r,sessions,raw,split,h,today)
                        if result is not None:e['scores'][str(h)]=once(bucket,ROOT+'outcomes/'+str(h)+'/'+key,result)
            except Exception as error:
                # Retry on the next full scan; no failed fetch is labeled a failed level.
                print('Performance market batch deferred:',type(error).__name__,flush=True)
    # Existing scheduled job lease serializes writes; CAS protects against unexpected overlap.
    write(bucket,index_key,{'entries':entries,'cursor':next_cursor,'start':start},gen)
    result={'recorded':len(entries),'asOf':now.isoformat(),'scanComplete':not next_cursor,'byPolicy':{}}
    policies=defaultdict(dict)
    for k,v in entries.items():policies[v['policy']][k]=v
    for policy,subset in policies.items():
        data=aggregate(subset,today,not next_cursor);data['asOf']=result['asOf'];result['byPolicy'][policy]=data
    write(bucket,ROOT+'summary.json',result)
