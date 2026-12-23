"""Pure, optional earnings-evidence normalization. Never calls provider APIs."""
import datetime as dt
import math
import re
from urllib.parse import urlparse

MONTHS = ('January','February','March','April','May','June','July','August','September','October','November','December')
DATE_RE = re.compile(r'^\d{4}-\d{2}-\d{2}$')
TICKER = re.compile(r'^[A-Z][A-Z0-9.\-]{0,14}$')
ACTUAL = re.compile(r'\b(?:issued|published|released|announced|reported|posted)\s+(?:(?:its|the|our|financial|quarterly|third-quarter|second-quarter|first-quarter|fourth-quarter|full-year|fiscal|\d{4}|\w+\s+quarter)\s+){0,8}(?:earnings(?:\s+(?:results|release))?|financial\s+results|results)\b',re.I)
FUTURE = re.compile(r'\b(?:will|would|expected|expects?|scheduled|schedules?|planned|plans?|may|might|if|unlikely|not|previously)\b',re.I)
TIMES = {'bmo':re.compile(r'\bbefore\s+(?:the\s+)?market\s+(?:open|opening)\b',re.I),
         'amc':re.compile(r'\bafter\s+(?:the\s+)?market\s+(?:close|closing)\b',re.I)}

def day(x):
    if not isinstance(x,str) or not DATE_RE.fullmatch(x): return None
    try: return dt.date.fromisoformat(x)
    except ValueError: return None

def finite(x):
    return type(x) in (int,float) and math.isfinite(x)

def sec_link(url):
    if not isinstance(url,str): return False
    p=urlparse(url)
    return p.scheme=='https' and p.netloc=='www.sec.gov' and p.path.startswith('/Archives/edgar/data/') and not p.query and not p.fragment

def verified_release(ticker, date, source_url, release_text, *, asof=None):
    """Only an explicit completed-release sentence in a validated issuer/SEC exhibit.

    Caller must first establish source identity and that it is the target issuer's
    Item 2.02 earnings exhibit. Never infer timing from acceptance, call timing,
    scheduled releases, or unverified article/press metadata.
    """
    asof=asof or dt.datetime.now(dt.timezone.utc).date()
    d=day(date)
    if not isinstance(ticker,str) or not TICKER.fullmatch(ticker) or not d or d>=asof or not sec_link(source_url):
        return None
    if not isinstance(release_text,str) or len(release_text)>2_000_000:
        return None
    spell=f'{MONTHS[d.month-1]} {d.day}, {d.year}'
    date_match=re.compile(r'\b(?:'+re.escape(date)+'|'+re.escape(spell)+r')\b',re.I)
    evidence={}
    for sentence in re.split(r'[.!?;]\s+|\n+',release_text):
        sentence=' '.join(sentence.split())
        if not (0<len(sentence)<=300 and ACTUAL.search(sentence) and date_match.search(sentence)) or FUTURE.search(sentence):
            continue
        for hour,pattern in TIMES.items():
            if pattern.search(sentence):
                evidence[hour]=sentence
    if len(evidence)!=1:return None
    hour,text=next(iter(evidence.items()))
    return {'date':date,'hour':hour,'timingVerified':True,'timingSource':'Explicit completed release in SEC earnings exhibit','url':source_url,'evidence':text}

def _quarter(row):
    q,y=row.get('quarter'),row.get('year')
    return (q,y) if type(q) is int and 1<=q<=4 and type(y) is int and 1900<=y<=2200 else None

def compare_calendar_estimates(ticker, upcoming, prior_rows, *, asof=None):
    """Finnhub calendar only: documented non-GAAP EPS/revenue, exact fiscal q/year.
    Return decimal change. Do not mix GAAP SEC facts or infer net-income consensus.
    Conflicting duplicate provider rows and nonpositive comparison bases are withheld.
    """
    asof=asof or dt.datetime.now(dt.timezone.utc).date()
    if not isinstance(upcoming,dict) or upcoming.get('symbol')!=ticker or not isinstance(prior_rows,list):
        return {}
    qy=_quarter(upcoming)
    if not qy:return {}
    release=day(upcoming.get('date'))
    if release is None or release<asof:return {}
    q,y=qy
    result={}
    for metric,estimate,actual in (('revenue','revenueEstimate','revenueActual'),('dilutedEps','epsEstimate','epsActual')):
        forward=upcoming.get(estimate)
        if not finite(forward):continue
        witnesses=set()
        for row in prior_rows:
            if not isinstance(row,dict) or row.get('symbol')!=ticker or _quarter(row)!=(q,y-1):continue
            old=day(row.get('date'))
            if old and old<asof and 300<=(release-old).days<=430 and finite(row.get(actual)):
                witnesses.add((old,row[actual]))
        if len(witnesses)!=1:continue
        _,base=next(iter(witnesses))
        if base<=0:continue
        result[metric]=(forward-base)/base
    return result

def corroborate_calendar_timing(ticker, raw_rows, sec_events, *, asof=None):
    """Supplement SEC dates with provider-reported (not issuer-verified) timing.
    Accept only historical rows with actual reported results and exact source
    symbol/date, independent SEC evidence, no conflicting timing. Distinct
    disclosure flag deliberately does NOT authorize issuer-verified reactions.
    """
    asof=asof or dt.datetime.now(dt.timezone.utc).date()
    if not isinstance(raw_rows,list) or not isinstance(sec_events,list):return []
    out=[]
    for sec in sec_events:
        if not isinstance(sec,dict) or not sec_link(sec.get('url')) or sec.get('form') not in ('8-K','8-K/A'):continue
        date=sec.get('date'); d=day(date)
        if not d or d>=asof:continue
        rows=[r for r in raw_rows if isinstance(r,dict) and r.get('symbol')==ticker and r.get('date')==date and
              any(finite(r.get(k)) for k in ('epsActual','revenueActual'))]
        if not rows:continue
        hours={r.get('hour') for r in rows if isinstance(r.get('hour'),str)}
        if len(hours)!=1 or not hours.issubset({'bmo','amc'}):continue
        out.append({'date':date,'hour':next(iter(hours)),'timingVerified':False,'timingReported':True,
                    'timingSource':'Finnhub calendar (reported timing); SEC Item 2.02 date corroboration','url':sec['url']})
    return out
