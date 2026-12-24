"""Explicit native-currency interim statement review. No generic core mutation.
A selected 6-K primary or one exact same-accession earnings exhibit. Never
scans filings, trusts a supplied URL, retries automatically, or fetches cold prerequisites.
"""
import datetime as dt
from urllib.parse import urlsplit
from foreign_discovery import annual_target,sixk_target,sixk_exhibit,Budget,HOST
from foreign_issuer_evidence import day

SCOPE="native-currency quarterly review evidence only"

def discover_quarter(submissions,cik,ticker,fetch,asof,*,accession,report_end):
    from native_quarter_table import native_quarter,quarterly_statement_exhibit
    b=Budget(fetch)
    out={'status':'unavailable','scope':SCOPE,'quarter':None,'partial':False,'reason':'Selected filing does not establish a unique supported native quarterly statement.','paths':[]}
    t=sixk_target(submissions,cik,ticker,asof,accession=accession,report_end=report_end)
    if not t:return out
    try:
        primary=t['base']+t['primary']
        raw=b.get(primary)
        issuer=submissions.get('name')
        def parse(doc,url,kind,proof=None):
            f={'url':url,'accession':t['accession'],'filed':t['filed'],'reportDate':t['reportDate'],'kind':kind}
            if isinstance(proof,dict) and 'printedQuarter' in proof:f.update(printedQuarter=proof['printedQuarter'],statementEnd=proof['statementEnd'])
            return native_quarter(doc,filing=f,cik=cik,issuer=issuer,ticker=ticker)
        q=parse(raw,HOST+primary,'primary')
        if q is None:
            proof=sixk_exhibit(raw,t,submissions,cik) or quarterly_statement_exhibit(raw,t,submissions,cik)
            # Existing discovery function returns a verified proof dictionary;
            # one exact same-accession link, no client-specified path.
            if not isinstance(proof,dict):return out
            exhibit=proof.get('url')
            if not isinstance(exhibit,str):return out
            x=urlsplit(exhibit)
            if x.scheme!='https' or x.netloc!='www.sec.gov' or x.query or x.fragment or not x.path.startswith(t['base']):return out
            body=b.get(x.path)
            q=parse(body,exhibit,'exhibit',proof)
            if q is not None and 'printedQuarter' in proof:
                import re
                from foreign_issuer_evidence import text
                end=day(proof['statementEnd'])
                qnum={'first':1,'second':2,'third':3,'fourth':4}.get(proof['printedQuarter'])
                if not end or not qnum or q['periods'][0]!=f'Q{qnum} {end.year}' or not re.search(r'\b'+proof['printedQuarter']+r' quarter ended '+re.escape(end.strftime('%B')+' '+str(end.day)+', '+str(end.year))+r'\b',text(body) or '',re.I):
                    return out
        if isinstance(q,dict):
            out.update(status='verified-review-only',quarter=q,reason=None)
        return out
    except (RuntimeError,OSError,ValueError,TypeError,AttributeError,ArithmeticError):
        out.update(partial=True,reason='Selected official source unavailable; no automatic retry.')
        return out
    finally:out['paths']=b.paths[:]

def cached_foreign_quarter(ticker,selection,fetch,*,peek,cached,asof=None):
    asof=asof or dt.datetime.now(dt.timezone.utc).date()
    def wrap(extra):return {'ticker':ticker,'foreignQuarterEvidence':extra}
    def stop(reason,partial=False):return wrap({'status':'unavailable','scope':SCOPE,'quarter':None,'paths':[],'partial':partial,'reason':reason})
    if not isinstance(selection,dict) or set(selection)!={'accession','reportDate'} or not day(selection.get('reportDate')):
        return stop('A single exact 6-K filing must be selected.')
    try:
        directory=peek(('sec-directory',))
        if not isinstance(directory,dict):return stop('Open the fundamental panel first.')
        cik=directory.get(ticker) or directory.get(ticker.replace('.','-'))
        if type(cik)!=int or cik<=0:return stop('Verified SEC issuer unavailable.')
        core=peek(('sec-fundamentals-v5',cik,ticker))
        sub=peek(('sec-fundamental-submissions-v1',cik))
        if not isinstance(core,dict) or core.get('ticker')!=ticker or core.get('identityVerified') is not True or core.get('partial') is not False or not isinstance(sub,dict):
            return stop('Verified prior issuer profile or core unavailable. Reopen the panel manually.')
        annual=annual_target(sub,cik,ticker,asof)
        selected=sixk_target(sub,cik,ticker,asof,accession=selection['accession'],report_end=selection['reportDate'])
        if not annual or not selected:return stop('No exact current foreign issuer and selected original 6-K proof.')
        latest=core.get('statementFreshness',{}).get('latestAnnualFiling')
        if not isinstance(latest,dict) or any(latest.get(k)!=annual[v] for k,v in (('end','reportDate'),('filed','filed'),('accession','accession'),('form','form'))):
            return stop('Current issuer annual profile does not reconcile.')
        key=('sec-foreign-selected-quarter-v1',cik,ticker,selected['accession'],selected['reportDate'],selected['filed'],annual['accession'])
        def load():return discover_quarter(sub,cik,ticker,fetch,asof,accession=selected['accession'],report_end=selected['reportDate'])
        extra=cached(key,1800,load,cache_if=lambda r:r.get('status')=='verified-review-only' and r.get('partial') is False)
        return wrap(extra)
    except (RuntimeError,OSError,ValueError,TypeError,AttributeError):
        return stop('Selected source check unavailable; no automatic retry.',True)
