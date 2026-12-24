"""Isolated bounded foreign SEC source discovery. Review-only: never starts
a request automatically. Transport callback must use existing SEC governor.
Annual branch uses at most two calls total; explicit single 6-K accession
branch at most two calls total, no implicit scanning or retries.
"""
import datetime as dt
import json,re
from urllib.parse import urlsplit
from foreign_issuer_evidence import annual_evidence,filing,day
from exhibit_discovery import parse_primary_anchors,official_exhibit_url

ACC=re.compile(r'\d{10}-\d{2}-\d{6}')
DOC=re.compile(r'[A-Za-z0-9_.-]+\.(?:htm|html)',re.I)
HOST='https://www.sec.gov'
class Budget:
    def __init__(self,fetch,max_calls=2):
        if not callable(fetch) or max_calls!=2:raise ValueError('Exactly two maximum foreign source calls')
        self.fetch=fetch;self.paths=[];self.limit=max_calls
    def get(self,path):
        if len(self.paths)>=self.limit or path in self.paths:raise RuntimeError('Foreign request budget exhausted or repeated')
        if not re.fullmatch(r'/Archives/edgar/data/\d+/\d{18}/[A-Za-z0-9_.-]+',path) or path.rsplit('/',1)[1] in ('.','..'):raise ValueError('Invalid SEC source path')
        self.paths.append(path);return self.fetch(path)

def _strict_profile(submissions,cik,ticker):
    return isinstance(submissions,dict) and str(submissions.get('cik','')).lstrip('0')==str(cik) and isinstance(submissions.get('tickers'),list) and ticker in submissions['tickers']

def _records(submissions,cik,ticker,asof,forms):
    if not _strict_profile(submissions,cik,ticker):return []
    r=submissions.get('filings',{}).get('recent',{})
    out=[]
    for form,acc,fd,rd,doc in zip(*(r.get(k,[]) for k in ('form','accessionNumber','filingDate','reportDate','primaryDocument'))):
        if form not in forms or not isinstance(acc,str) or not ACC.fullmatch(acc) or not isinstance(doc,str) or not DOC.fullmatch(doc):continue
        e,f=day(rd),day(fd)
        if not e or not f or not e<=f<=asof:continue
        out.append({'form':form,'accession':acc,'filed':fd,'reportDate':rd,'primary':doc,'base':f'/Archives/edgar/data/{int(cik)}/{acc.replace("-","")}/'})
    return out

def annual_target(submissions,cik,ticker,asof):
    # Do not use foreign annual branch for issuer currently filing domestic
    # annual/quarterly forms. The ordinary US-GAAP route remains unchanged.
    rows=_records(submissions,cik,ticker,asof,{'20-F','40-F','20-F/A','40-F/A','10-K','10-Q','10-K/A','10-Q/A'})
    if not rows:return None
    latest=max(rows,key=lambda r:(r['reportDate'],r['filed']))
    if latest['form'] not in ('20-F','40-F'):return None
    tied=[r for r in rows if r['reportDate']==latest['reportDate'] and r['filed']==latest['filed']]
    if len(tied)!=1:return None
    if any(r['form'].endswith('/A') and r['reportDate']==latest['reportDate'] and r['filed']>=latest['filed'] for r in rows):return None
    return latest

def _index_items(raw,base):
    if not isinstance(raw,bytes) or len(raw)>2_000_000:return None
    try:
        d=json.loads(raw)['directory']; items=d['item']
        if d['name']!=base.rstrip('/') or not isinstance(items,list) or len(items)>1000:return None
        names=[x['name'] for x in items]
        if any(not isinstance(n,str) or not re.fullmatch(r'[A-Za-z0-9_.-]+',n) or n in ('.','..') for n in names) or len(names)!=len(set(names)):return None
        return set(names)
    except (KeyError,ValueError,TypeError):return None

def annual_instance_path(raw,target):
    names=_index_items(raw,target['base'])
    if not names:return None
    primary=target['primary']
    if not primary.endswith('.htm') or primary not in names:return None
    instance=primary[:-4]+'_htm.xml'
    # Naming convention is not used as a speculative request; the exact
    # same-accession SEC index must explicitly list both files.
    return target['base']+instance if instance in names else None

def discover_annual(submissions,cik,ticker,fetch,asof):
    """Optional open-only review contract; never call during startup.
    Exactly index then proven instance, up to two. No fallback or retry.
    Caller owns cache, access control, and one-at-a-time admission.
    """
    out={'status':'unavailable','scope':'native-currency annual review evidence only','annual':None,'paths':[],'partial':False,'reason':None}
    t=annual_target(submissions,cik,ticker,asof)
    if not t:out['reason']='No uniquely current supported foreign annual filing';return out
    b=Budget(fetch)
    try:
        index=b.get(t['base']+'index.json')
        p=annual_instance_path(index,t)
        if not p:out['reason']='Exact annual instance not confirmed in same-accession SEC directory';return out
        # If official index supplies an exact byte size, reject an over-cap
        # source before starting a large download; missing size retains the
        # transport's independent hard cap. No speculative alternative.
        entry=next((r for r in json.loads(index)['directory']['item'] if r.get('name')==p.rsplit('/',1)[1]),{})
        size=entry.get('size')
        if (type(size) is int or isinstance(size,str) and size.isdigit()) and int(size)>25_000_000:
            out['reason']='Official annual instance exceeds bounded SEC file size';return out
        instance=b.get(p)
        result=annual_evidence(instance,submissions=submissions,cik=cik,ticker=ticker,url=HOST+p,asof=asof)
        if not result:out['reason']='Issuer, native currency or annual facts not sufficiently established';return out
        out.update(status='verified-review-only',annual=result)
        return out
    except (RuntimeError,OSError,ValueError,TypeError) as exc:
        out['partial']=True;out['reason']='SEC source temporarily unavailable; no automatic retry'
        return out
    finally:out['paths']=b.paths[:]

def sixk_target(submissions,cik,ticker,asof,*,accession,report_end):
    """Explicit user-selected accession AND report period, no scan of generic
    metadata and no quarter derived from a fiscal/calendar guess."""
    if not isinstance(accession,str) or not ACC.fullmatch(accession) or not day(report_end):return None
    rows=_records(submissions,cik,ticker,asof,{'6-K','6-K/A'})
    found=[r for r in rows if r['form']=='6-K' and r['accession']==accession and r['reportDate']==report_end]
    if len(found)!=1:return None
    f=found[0]
    if any(r['form']=='6-K/A' and r['reportDate']==report_end and r['filed']>=f['filed'] for r in rows):return None
    return f

def _namekey(name):
    if not isinstance(name,str):return ''
    return re.sub(r'[^a-z0-9]','',re.sub(r'\b(?:company|co\.?|limited|ltd\.?|incorporated|inc\.?)\b','',name,flags=re.I).casefold())

def sixk_exhibit(primary,target,submissions,cik):
    """Require exact SEC primary document header, issuer name, and a single
    same-accession EX-99.1 link with explicit earnings or interim description.
    Generic EX-99.1 links alone cannot determine requested type."""
    if not isinstance(primary,bytes) or len(primary)>2_000_000:return None
    from foreign_issuer_evidence import text
    t=text(primary)
    if not t or not re.search(r'^6-K\s+\d+\s+'+re.escape(target['primary'])+r'\s+6-K Document\b',t,re.I):return None
    if not re.search(r'\bFORM 6-K\b',t,re.I):return None
    # Require issuer as exact translated legal name right before mandated
    # parenthetical cover page caption; no substring match anywhere else.
    m=re.search(r'([A-Za-z0-9&, .()-]{8,200}?)\s*\(Translation of Registrant[’\x27]s Name Into English\)',t,re.I)
    key=_namekey(submissions.get('name'))
    if not m or len(key)<8 or not _namekey(m[1]).endswith(key):return None
    shared=parse_primary_anchors(primary,strict=True,limit=2_000_000)
    if shared is None:return None
    url=official_exhibit_url(primary,cik,target['accession'],target['primary'],_parsed=shared)
    if not url:return None
    parser=shared.parser
    # Explicit semantic descriptor within exact 99.1 row/block or anchor
    # caption. No membership by filename, date or free-text elsewhere.
    from urllib.parse import urljoin
    descs=[]
    for cells,links in parser.rows:
        label=next((v.strip() for v in cells if v.strip()),'')
        if re.fullmatch(r'(?:exhibit\s*)?99[.]1',label,re.I):
            if links and {urljoin(HOST+target['base']+target['primary'],href) for href,_ in links}=={url}:descs.append(' '.join(cells))
    for label,links in parser.blocks:
        if links and re.match(r'^(?:exhibit\s*)?99[.]1[.]?(?:\s+|$)',label,re.I) and {urljoin(HOST+target['base']+target['primary'],href) for href,_ in links}=={url}:descs.append(label)
    for href,caption in parser.links:
        if re.match(r'^(?:exhibit\s*)?99[.]1\b',caption,re.I) and urljoin(HOST+target['base']+target['primary'],href)==url:descs.append(caption)
    kinds=set()
    for d in descs:
        if re.search(r'\b(?:earnings release|press release announcing .*?(?:financial results|earnings|quarterly results)|press release .*?quarter(?:ly)? (?:financial results|results|earnings)|quarterly earnings release|press release issued by [A-Za-z0-9 .&-]+ on)\b',d,re.I):kinds.add('release')
        if re.search(r'\b(?:consolidated financial statements|interim financial statements|consolidated financial report)\b',d,re.I):kinds.add('interim')
    if len(kinds)!=1:return None
    return {'url':url,'kind':next(iter(kinds)),'primaryUrl':HOST+target['base']+target['primary'],'accession':target['accession'],'filed':target['filed'],'reportDate':target['reportDate']}

def discover_selected_sixk(submissions,cik,ticker,fetch,asof,*,accession,report_end):
    """Explicit selected 6-K only, two calls max. Returned exhibit bytes
    are still unvalidated financial data until foreign proof parses them."""
    t=sixk_target(submissions,cik,ticker,asof,accession=accession,report_end=report_end)
    out={'status':'unavailable','proof':None,'raw':None,'paths':[],'partial':False,'reason':None}
    if not t:out['reason']='No exact current selected 6-K';return out
    b=Budget(fetch)
    try:
        p=b.get(t['base']+t['primary'])
        proof=sixk_exhibit(p,t,submissions,cik)
        if not proof:out['reason']='One correctly described financial exhibit not established from 6-K primary';return out
        raw=b.get(urlsplit(proof['url']).path)
        out.update(status='source-discovered-not-financially-validated',proof=proof,raw=raw);return out
    except (RuntimeError,OSError,ValueError,TypeError):
        out['partial']=True;out['reason']='SEC source temporarily unavailable; no automatic retry';return out
    finally:out['paths']=b.paths[:]

def cached_foreign_annual(ticker,fetch,*,peek,cached,asof=None):
    """Server-side explicit annual request. Eligibility is a prior compact
    USD core result, not a client assertion. Cache misses have zero network
    effects, and independent workers never refetch prerequisite profiles."""
    asof=asof or dt.datetime.now(dt.timezone.utc).date()
    def wrap(extra):
        return {'ticker':ticker,'foreignAnnualEvidence':extra}
    def stop(reason,partial=False):
        return wrap({'status':'unavailable','scope':'native-currency annual review evidence only','annual':None,
                     'paths':[],'partial':partial,'reason':reason})
    try:
        directory=peek(('sec-directory',))
        if not isinstance(directory,dict):return stop('Open the fundamental panel first to verify SEC issuer and accounting framework.')
        cik=directory.get(ticker) or directory.get(ticker.replace('.','-'))
        if type(cik)!=int or cik<=0:return stop('Verified SEC issuer unavailable.')
        # Must remain synchronized with the compact core cache key in
        # sec_fundamentals.fundamentals; versioned miss is safe (zero calls).
        core=peek(('sec-fundamentals-v5',cik,ticker))
        if not isinstance(core,dict) or core.get('ticker')!=ticker or core.get('identityVerified') is not True or core.get('partial') is not False:
            return stop('Foreign annual proof requires a verified prior fundamental response; reopen the panel manually.')
        submissions=peek(('sec-fundamental-submissions-v1',cik))
        if not isinstance(submissions,dict):return stop('Current SEC issuer profile cache unavailable; reopen the panel manually.')
        target=annual_target(submissions,cik,ticker,asof)
        if not target:return stop('No uniquely current supported foreign annual filing.')
        latest=core.get('statementFreshness',{}).get('latestAnnualFiling')
        if not isinstance(latest,dict) or any(latest.get(k)!=target[v] for k,v in (('end','reportDate'),('filed','filed'),('form','form'),('accession','accession'))):
            return stop('Current annual filing evidence differs from prior fundamental response; reopen the panel manually.')
        result=cached(('sec-foreign-annual-review-v2',cik,ticker,target['accession']),1800,
                      lambda:discover_annual(submissions,cik,ticker,fetch,asof),
                      cache_if=lambda r:r.get('status')=='verified-review-only')
        return wrap(result)
    except (RuntimeError,ValueError,TypeError,AttributeError):
        return stop('SEC foreign annual source unavailable; no automatic retry.',True)
