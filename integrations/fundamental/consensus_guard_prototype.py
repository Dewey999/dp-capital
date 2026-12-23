"""Private display-only forward EPS validation prototype, no provider calls.

Not a production replacement. Requires documented fiscal sequence fields;
preserves explicit unknowns for estimate publication time and split basis.
"""
import datetime as dt
import math

def iso_day(x):
    if not isinstance(x,str) or len(x)!=10:return None
    try:return dt.date.fromisoformat(x)
    except ValueError:return None

def number(x):
    return type(x) in (int,float) and math.isfinite(x)

def expected_next(q,y):
    return (1,y+1) if q==4 else (q+1,y)

def normalize_forward_consensus(raw,ticker,*,today,retrieved_at,expected_ends=None):
    """Validate the four nearest *future period ends*. A verified fiscal calendar
    may supply exact dates for nonstandard durations; absent that, 70–110-day
    spacing remains conservative. A receipt timestamp is not analyst update time.
    """
    if not isinstance(raw,dict) or raw.get('symbol')!=ticker or raw.get('freq')!='quarterly':return None
    rows=raw.get('data')
    if not isinstance(rows,list) or not isinstance(retrieved_at,dt.datetime) or retrieved_at.tzinfo is None:return None
    if retrieved_at.astimezone(dt.timezone.utc).date()!=today:return None
    future={}
    for row in rows:
        if not isinstance(row,dict):continue
        day=iso_day(row.get('period'))
        if not day or day<=today:continue
        if day in future:return None
        future[day]=row
    days=sorted(future)[:4]
    if len(days)!=4:return None
    if expected_ends is not None:
        if len(expected_ends)!=4 or tuple(days)!=tuple(expected_ends):return None
        if not 1<=(days[0]-today).days<=119 or any(not 70<=(b-a).days<=119 for a,b in zip(days,days[1:])):return None
    elif not 1<=(days[0]-today).days<=110 or any(not 70<=(b-a).days<=110 for a,b in zip(days,days[1:])):return None
    labels=[]; estimates=[]; periods=[]
    for day in days:
        row=future[day]
        q,y,n,eps=row.get('quarter'),row.get('year'),row.get('numberAnalysts'),row.get('epsAvg')
        if type(q) is not int or not 1<=q<=4 or type(y) is not int or not 1900<=y<=2200:return None
        if type(n) is not int or n<=0 or not number(eps):return None
        if labels and expected_next(*labels[-1])!=(q,y):return None
        labels.append((q,y));estimates.append(eps)
        periods.append({'periodEnd':day.isoformat(),'fiscalQuarter':q,'fiscalYear':y,'numberAnalysts':n})
    total=sum(estimates)
    if not number(total) or total<=0:return None
    return {'ticker':ticker,'forwardEps':total,'periods':periods,'retrievedAt':retrieved_at.isoformat(),
            'analystEstimateUpdatedAt':None,'splitBasis':'not independently established'}

def display_forward_pe(evidence,*,ticker,price,quote_at,now,known_split_dates=()):
    """Optional cache-time display guard, no network. Unknown estimate publication
    and split basis are disclosed, not claimed verified. Known split after
    estimate retrieval blocks ratio until new provider snapshot is reviewed.
    """
    if not isinstance(evidence,dict) or evidence.get('ticker')!=ticker or not number(price) or price<=0:return None
    if not (isinstance(quote_at,dt.datetime) and quote_at.tzinfo is not None and isinstance(now,dt.datetime) and now.tzinfo is not None):return None
    try:
        receipt=dt.datetime.fromisoformat(evidence['retrievedAt'])
        first=iso_day(evidence['periods'][0]['periodEnd'])
    except (KeyError,TypeError,ValueError,IndexError):return None
    if receipt.tzinfo is None or not first:return None
    if not dt.timedelta(0)<=now-receipt<dt.timedelta(minutes=30):return None
    if not dt.timedelta(seconds=-60)<=now-quote_at<=dt.timedelta(days=7):return None
    if first<=now.astimezone(dt.timezone.utc).date():return None
    # Never infer a split from a large price gap. Only caller-verified dates.
    if any(receipt.astimezone(dt.timezone.utc).date()<=d<=max(now.date(),quote_at.date()) for d in known_split_dates if isinstance(d,dt.date)):return None
    eps=evidence.get('forwardEps')
    if not number(eps) or eps<=0:return None
    ratio=price/eps
    return ratio if number(ratio) and ratio>0 else None
