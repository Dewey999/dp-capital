"""Owner-review independent optional filing endpoint; no market engine or AI calls."""
import datetime as dt
import os
import re
import time
import urllib.request
import xml.etree.ElementTree as ET
from filing_extract import extract_segments, extract_form4, _parse, _local
from html.parser import HTMLParser

_ACC=re.compile(r'^\d{10}-\d{2}-\d{6}$')
_DOC=re.compile(r'^[A-Za-z0-9_.-]+$')
_X='http://www.w3.org/1999/xlink'
_LANG='{http://www.w3.org/XML/1998/namespace}lang'
def x(n,key): return n.get('{'+_X+'}'+key,'')
def valid_date(value):
    try: return dt.date.fromisoformat(value)
    except (TypeError,ValueError): return None

def parse_labels(raw):
    """English label-linkbase extraction using exact concept IDs.
    Avoid guessed names or arbitrary preferred label selection."""
    root=_parse(raw)
    result={}
    for link in root.iter():
        if _local(link.tag)!='labelLink': continue
        loc={x(n,'label'):x(n,'href').rsplit('#',1)[-1] for n in link if _local(n.tag)=='loc' and '#' in x(n,'href')}
        label={}
        for n in link:
            if _local(n.tag)!='label' or n.get(_LANG,'').lower() not in ('en','en-us'): continue
            role=x(n,'role').rsplit('/',1)[-1]
            if role not in ('label','terseLabel'): continue
            name=' '.join(''.join(n.itertext()).split())
            name=re.sub(r'\s*\[Member\]\s*$','',name,flags=re.I)
            if name and len(name)<=180:
                label.setdefault(x(n,'label'),[]).append((role,name))
        for n in link:
            if _local(n.tag)!='labelArc': continue
            member=loc.get(x(n,'from'))
            if not member or '_' not in member: continue
            prefix,local=member.split('_',1)
            if not local.endswith('Member'): continue
            for role,name in label.get(x(n,'to'),[]):
                result.setdefault(prefix+':'+local,{}).setdefault(role,set()).add(name)
    labels={}
    for member,roles in result.items():
        names=roles.get('terseLabel',roles.get('label',set()))
        if len(names)==1: labels[member]=next(iter(names))
    return labels

def quarter_start(instance,report_date,issuer_cik,*,annual=False):
    """Select the only 70–110-day exact revenue duration ending on the filing report date."""
    root=_parse(instance); end=valid_date(report_date)
    if not end: return None
    ids={}
    for c in root:
        if _local(c.tag)!='context': continue
        sub={_local(n.tag):(n.text or '').strip() for n in c.iter()}
        if any(_local(n.tag) in ('explicitMember','typedMember') for n in c.iter()): continue
        try:
            if int(sub.get('identifier',''))!=int(issuer_cik): continue
        except ValueError: continue
        start=valid_date(sub.get('startDate'))
        low,high=(350,380) if annual else (70,110)
        if start and sub.get('endDate')==report_date and low<=(end-start).days+1<=high:
            ids[c.get('id')]=start.isoformat()
    starts={ids[n.get('contextRef')] for n in root if _local(n.tag) in
            ('Revenues','RevenueFromContractWithCustomerExcludingAssessedTax','SalesRevenueNet') and n.get('contextRef') in ids}
    return next(iter(starts)) if len(starts)==1 else None

def filing_records(submissions,cik,asof):
    if str(submissions.get('cik','')).lstrip('0')!=str(cik): return []
    recent=submissions.get('filings',{}).get('recent',{})
    keys=('form','accessionNumber','filingDate','reportDate','primaryDocument')
    rows=[]
    items=dict(zip(recent.get('accessionNumber',[]),recent.get('items',[])))
    for form,accession,filed,reported,document in zip(*(recent.get(k,[]) for k in keys)):
        date=valid_date(filed)
        if not date or date>asof or not isinstance(accession,str) or not _ACC.fullmatch(accession): continue
        # Raw Form4 paths are filename-only within the same SEC accession directory.
        if not isinstance(document,str): continue
        basename=document.rsplit('/',1)[-1]
        if not _DOC.fullmatch(basename) or basename in ('.','..'): continue
        rows.append({'form':form,'accession':accession,'date':filed,'reportDate':reported,
                    'items':items.get(accession,''),'doc':basename,'primaryDocument':document if re.fullmatch(r'(?:xslF345X[0-9]+/)?[A-Za-z0-9_.-]+',document) else basename,'base':f'/Archives/edgar/data/{int(cik)}/{accession.replace("-","")}/',
                    'description':{'4':'Insider ownership change','4/A':'Amended insider ownership change'}.get(form,form)})
    return sorted(rows,key=lambda r:(r['date'],r['accession']),reverse=True)

def filing_url(row): return 'https://www.sec.gov'+row['base']+row['primaryDocument']

class _VisibleText(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.parts=[]; self.skip=0
    def handle_starttag(self,tag,attrs):
        if tag in ('script','style','head','ix:header'): self.skip+=1
    def handle_endtag(self,tag):
        if tag in ('script','style','head','ix:header'): self.skip=max(0,self.skip-1)
    def handle_data(self,data):
        if not self.skip: self.parts.append(data)

def _earnings_event(raw,row,ticker,asof):
    # Item 2.02 from submissions is a necessary condition; release date must also
    # be explicitly corroborated by a completed-earnings statement in the filing.
    if not isinstance(raw,(bytes,str)) or len(raw)>2_000_000: return None
    if isinstance(raw,bytes): raw=raw.decode('utf-8',errors='replace')
    p=_VisibleText(); p.feed(raw)
    visible=' '.join(' '.join(p.parts).split())
    day=valid_date(row['reportDate'])
    if not day or day>=asof: return None
    date_text=day.strftime('%B')+' '+str(day.day)+', '+str(day.year)
    date_pattern=re.compile(r'\b(?:'+re.escape(date_text)+'|'+re.escape(row['reportDate'])+r')\b',re.I)
    actual=re.compile(r'\b(?:issued|released|published|announced|reported)\b.{0,120}\b(?:financial results|earnings results|results of operations|quarterly results)\b',re.I)
    uncertain=re.compile(r'\b(?:will|expects?|scheduled|planned|may|might|if|not|forthcoming)\b',re.I)
    candidates=[]
    for sentence in re.split(r'[.!?;]\s+',visible):
        if len(sentence)<=500 and date_pattern.search(sentence) and actual.search(sentence) and not uncertain.search(sentence):
            candidates.append(sentence)
    if not candidates: return None
    # Primary filing is not the exhibit. Use date only, never infer a
    # trading-session label from conference calls or acceptance metadata.
    timing=None
    return ({'date':row['reportDate'],'filed':row['date'],'form':row['form'],'url':filing_url(row),
             'timingVerified':False,'evidence':candidates[0][:500],**(timing or {})})

def extract_details(submissions,ticker,cik,fetch_bytes,asof=None):
    asof=asof or dt.datetime.now(dt.timezone.utc).date()
    out={'ticker':ticker,'source':'SEC EDGAR','asOf':str(asof),'segments':[],'segmentPeriod':None,
         'insiders':[],'filings':[],'earningsEvents':[],'partial':False,'ownership':{'institutionalPct':None,'insiderPct':None,'holders':[],'period':None},
         'limitations':['Institutional holdings/position changes require a separately verified holdings universe; issuer filings cannot establish aggregate institutional ownership.','Form 4 reports transactions, not aggregate insider ownership. Ownership metrics remain unavailable.']}
    rows=filing_records(submissions,cik,asof)
    for f in ('10-K','10-Q','8-K','4','4/A','10-K/A','10-Q/A','8-K/A','SC 13D','SC 13G','SCHEDULE 13D','SCHEDULE 13G'):
        for row in [r for r in rows if r['form']==f][:3]:
            out['filings'].append({k:row[k] for k in ('form','date','description','reportDate')}|{'url':filing_url(row)})
    out['filings'].sort(key=lambda r:r['date'],reverse=True)
    # Latest reported financial quarter only, with displayed period provenance.
    latest=next((r for r in rows if r['form'] in ('10-Q','10-K','10-Q/A','10-K/A')),None)
    if latest:
        try:
            doc=latest['doc']
            if not doc.endswith('.htm'): raise ValueError('Unexpected filing document type')
            stem=doc[:-4]
            instance=fetch_bytes(latest['base']+stem+'_htm.xml')
            start=quarter_start(instance,latest['reportDate'],cik)
            labels=parse_labels(fetch_bytes(latest['base']+stem+'_lab.xml'))
            result=extract_segments(instance,start=start,end=latest['reportDate'],reported_labels=labels,issuer_cik=cik)
            period_type='quarterly'
            if not result and latest['form'] in ('10-K','10-K/A'):
                start=quarter_start(instance,latest['reportDate'],cik,annual=True)
                result=extract_segments(instance,start=start,end=latest['reportDate'],reported_labels=labels,issuer_cik=cik)
                period_type='annual'
            if result:
                out.update(result)
                out['segmentPeriod'].update(filed=latest['date'],url=filing_url(latest),periodType=period_type)
            else: out['limitations'].append('Latest period segment dimensions or reconciliation not verified.')
        except (RuntimeError,ValueError,OSError,TypeError,ET.ParseError):
            out['partial']=True
            out['limitations'].append('Latest filing segment data unavailable; no estimated substitute.')
    # Limit to 3 recent original forms, not an enumeration of insider trades.
    # An amendment may change only some rows; never merge unknown originals and amendments.
    forms=[r for r in rows if r['form'] in ('4','4/A')][:3]
    for row in forms:
        if row['form']=='4/A':
            out['limitations'].append('Recent Form 4 amendment requires reconciliation; amendment is linked, not counted as a separate trade.')
            continue
        try:
            if not row['doc'].endswith('.xml'): raise ValueError('Unexpected Form 4 document type')
            raw=fetch_bytes(row['base']+row['doc'])
            out['insiders'].extend(extract_form4(raw,issuer_cik=cik,filing_date=row['date'],official_url=filing_url(row)))
        except (RuntimeError,ValueError,OSError,TypeError,ET.ParseError):
            out['partial']=True
            out['limitations'].append('A recent Form 4 could not be retrieved or parsed.')
    latest_event=next((r for r in rows if r['form']=='8-K' and isinstance(r['items'],str)
                       and '2.02' in [x.strip() for x in r['items'].split(',')]),None)
    if latest_event:
        try:
            event=_earnings_event(fetch_bytes(latest_event['base']+latest_event['doc']),latest_event,ticker,asof)
            if event: out['earningsEvents'].append(event)
            else: out['limitations'].append('Latest Item 2.02 release date not independently verified from filing text.')
        except (RuntimeError,ValueError,OSError,TypeError,ET.ParseError):
            out['partial']=True
            out['limitations'].append('Latest Item 2.02 filing unavailable.')
    if forms:
        out['limitations'].append('Insider transactions are a limited sample of up to three recent filings, not exhaustive.')
    return out

def _bytes(path):
    """Exact SEC host, no redirects, same throttle as existing SEC JSON route."""
    import edgar
    from market import OPENER
    if not re.fullmatch(r'/Archives/edgar/data/\d+/\d{18}/[A-Za-z0-9_.-]+',path):
        raise ValueError('Invalid SEC path')
    contact=os.environ.get('DP_CAPITAL_SEC_CONTACT','').strip()
    if not re.fullmatch(r'[!-~]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}',contact): raise RuntimeError('SEC contact not configured')
    with edgar._LOCK:
        now=time.monotonic()
        if edgar._next_request-now>1: raise RuntimeError('SEC EDGAR busy')
        time.sleep(max(0,edgar._next_request-now))
        edgar._next_request=time.monotonic()+0.5
    req=urllib.request.Request('https://www.sec.gov'+path,headers={'User-Agent':'DP Capital '+contact,'Accept':'application/xml,text/xml,*/*'})
    try:
        with OPENER.open(req,timeout=12) as response:
            data=response.read(25_000_001)
        if len(data)>25_000_000: raise RuntimeError('SEC filing exceeds response bound')
        return data
    except OSError:
        raise RuntimeError('SEC filing unavailable') from None

def enrich(data,uid):
    from market import TICKER,cached
    import edgar
    ticker=data.get('target')
    if not isinstance(ticker,str) or not TICKER.fullmatch(ticker): raise ValueError('Invalid stock symbol')
    directory=cached(('sec-directory',),86400,edgar._directory)
    cik=directory.get(ticker) or directory.get(ticker.replace('.','-'))
    if not cik: return extract_details({},ticker,0,_bytes)
    def load():
        if hasattr(edgar,'_fundamental_submissions'):
            profile=edgar._fundamental_submissions(cik)
        else:
            profile=cached(('sec-fundamental-submissions-v1',cik),1800,lambda:
                edgar._request('https://data.sec.gov','/submissions/'+f'CIK{cik:010d}.json'))
        return extract_details(profile,ticker,cik,_bytes)
    return cached(('sec-fundamental-filings-v1',cik,ticker),1800,load,cache_if=lambda r:bool(r['filings']) and not r['partial'])
