"""Explicit historical selected-class EPS source review; no generic mutation.
Cache-only prerequisites and at most exact same-accession index + instance.
"""
import datetime as dt,math,re
from class_period_evidence import _metadata,_index,extract_selected_class_quarter
from beneficial_extract import _title_key
from foreign_issuer_evidence import day
from reported_q4_eps import latest_annual,relevant_earnings,amendment_warnings

SCOPE="selected registered common share class historical diluted EPS only"
ANNUAL_BASIS="Reported US-GAAP diluted EPS exact StatementClassOfStockAxis/CommonClass member, same original annual filing."
def _annual_eligibility(ticker,cik,core,filing,sub,asof):
    if not isinstance(core,dict) or core.get('ticker')!=ticker or core.get('identityVerified') is not True or core.get('partial') is not False or core.get('profile',{}).get('accountingStandard')=='IFRS':return None
    if not isinstance(filing,dict) or filing.get('ticker')!=ticker or filing.get('identityVerified') is not True:return None
    annual=latest_annual(sub,cik,asof)
    if not annual:return None
    if any(amendment_warnings(sub,annual,relevant_earnings(sub,annual,asof),asof)):return None
    l=core.get('statementFreshness',{}).get('latestAnnualFiling'); proof=filing.get('selectedClassAnnualEps');security=filing.get('issuerSecurity')
    if not all(isinstance(x,dict) for x in (l,proof,security)):return None
    if l.get('form')!='10-K' or l.get('accession')!=annual[2] or l.get('end')!=str(annual[0]) or l.get('filed')!=str(annual[1]):return None
    letter,title=proof.get('classLetter'),proof.get('selectedTitle')
    if not isinstance(letter,str) or not re.fullmatch(r'[A-Z]',letter) or _title_key(title)!='class '+letter.lower()+' common stock':return None
    u=proof.get('source');prefix=f'https://www.sec.gov/Archives/edgar/data/{cik}/{annual[2].replace("-","")}/'
    cols=[sub.get('filings',{}).get('recent',{}).get(k) for k in ('form','accessionNumber','reportDate','filingDate','primaryDocument')]
    if any(not isinstance(x,list) for x in cols) or len({len(x) for x in cols})!=1:return None
    original_docs=[doc for form,acc,report,filed,doc in zip(*cols) if (form,acc,report,filed)==('10-K',annual[2],str(annual[0]),str(annual[1]))]
    if len(original_docs)!=1 or not isinstance(original_docs[0],str) or not re.fullmatch(r'[A-Za-z0-9_.-]+\.htm',original_docs[0]) or u!=prefix+original_docs[0][:-4]+'_htm.xml':return None
    if (proof.get('ticker')!=ticker or proof.get('issuerCik')!=cik or proof.get('currency')!='USD/share' or proof.get('basis')!=ANNUAL_BASIS or
        proof.get('annualAccession')!=annual[2] or proof.get('filed')!=l['filed'] or proof.get('current',{}).get('end')!=l['end'] or
        security.get('selectedTicker')!=ticker or security.get('registeredTitle')!=title or security.get('sourceUrl')!=u or
        security.get('filed')!=l['filed'] or security.get('reportDate')!=l['end']):return None
    ar=core.get('annual')
    pair=(proof.get('current'),proof.get('prior'))
    if not isinstance(ar,list) or any(not isinstance(x,dict) or not day(x.get('start')) or not day(x.get('end')) or
         type(x.get('eps')) not in (float,int) or not math.isfinite(x['eps']) or abs(x['eps'])>10000 or
         len([r for r in ar if isinstance(r,dict) and r.get('start')==x['start'] and r.get('end')==x['end'] and
              'dilutedEps' in r and r['dilutedEps'] is None and r.get('accession')==annual[2] and r.get('filed')==str(annual[1])])!=1 for x in pair):return None
    listed=security.get('listedTitles')
    if not isinstance(listed,list) or any(not isinstance(x,dict) for x in listed) or sum(_title_key(x.get('title'))==_title_key(title) for x in listed)!=1 or not any(x.get('symbol')==ticker and x.get('title')==title for x in listed):return None
    return annual,proof,security

def _eligibility(ticker,cik,core,filing,sub,selection,asof):
    if not isinstance(selection,dict) or set(selection)!={'accession','reportDate'} or not day(selection.get('reportDate')):return None
    elig=_annual_eligibility(ticker,cik,core,filing,sub,asof)
    if not elig:return None
    annual,proof,security=elig
    meta=_metadata(sub,cik,ticker,selection['accession'],asof)
    if not meta or meta['reportDate']!=selection['reportDate'] or day(meta['reportDate'])>=annual[0]:return None
    # Selected quarter and exact comparative must still be missing from core.
    rows=core.get('quarterly');cur=day(meta['reportDate'])
    if not isinstance(rows,list):return None
    sel=[r for r in rows if isinstance(r,dict) and r.get('end')==meta['reportDate'] and 'dilutedEps' in r and r['dilutedEps'] is None and day(r.get('start'))]
    if len(sel)!=1:return None
    start=day(sel[0]['start'])
    prior=[r for r in rows if isinstance(r,dict) and 'dilutedEps' in r and r['dilutedEps'] is None and day(r.get('start')) and day(r.get('end')) and 350<=(cur-day(r['end'])).days<=380 and abs((cur-start).days-(day(r['end'])-day(r['start'])).days)<=7]
    if len(prior)!=1 or not 70<=(cur-start).days+1<=110:return None
    context=(str(start),str(cur),prior[0]['start'],prior[0]['end'])
    return meta,proof,context

def annual_receipt_key(ticker,cik,core):
    if not isinstance(core,dict) or core.get('ticker')!=ticker or core.get('identityVerified') is not True or core.get('partial') is not False:return None
    l=core.get('statementFreshness',{}).get('latestAnnualFiling')
    if (not isinstance(l,dict) or l.get('form')!='10-K' or not isinstance(l.get('accession'),str) or
        not re.fullmatch(r'\d{10}-\d{2}-\d{6}',l['accession']) or not day(l.get('filed')) or not day(l.get('end'))):return None
    return ('sec-selected-class-annual-receipt-v1',cik,ticker,l['accession'],l['filed'],l['end'])

def remember_class_annual(ticker,cik,filing,*,peek,cached,invalidate,asof=None):
    """Preserve only the verified class proof from an otherwise partial base
    filing response. Does not store, repair, or refetch base sections.
    Called only for a candidate class proof, never an ordinary nonclass issuer.
    """
    asof=asof or dt.datetime.now(dt.timezone.utc).date()
    core=peek(('sec-fundamentals-v5',cik,ticker))
    key=annual_receipt_key(ticker,cik,core)
    if key is None:return False
    try:
        sub=peek(('sec-fundamental-submissions-v1',cik))
        elig=_annual_eligibility(ticker,cik,core,filing,sub,asof) if isinstance(sub,dict) else None
        if not elig:
            invalidate(key);return False
        _,proof,security=elig
        # Intentionally not the partial base filing payload: only exact
        # independently verified public annual class and DEI security receipt.
        receipt={'ticker':ticker,'identityVerified':True,'selectedClassAnnualEps':proof,'issuerSecurity':security}
        previous=peek(key)
        if previous is not None:
            if previous==receipt:return True
            invalidate(key)
        saved=cached(key,1800,lambda:receipt,cache_if=lambda v:v==receipt)
        if saved!=receipt:
            invalidate(key);return False
        return True
    except (RuntimeError,OSError,ValueError,TypeError,AttributeError,ArithmeticError):
        invalidate(key);return False

def cached_class_quarter(ticker,selection,fetch,*,peek,cached,asof=None):
    asof=asof or dt.datetime.now(dt.timezone.utc).date()
    def wrap(e):return {'ticker':ticker,'selectedClassQuarterEvidence':e}
    def stop(reason,paths=(),partial=False):
        return {'status':'unavailable','scope':SCOPE,'quarter':None,'paths':list(paths),'partial':partial,'reason':reason}
    try:
        directory=peek(('sec-directory',))
        if not isinstance(directory,dict):return wrap(stop('Open the Fundamental Intelligence panel first.'))
        cik=directory.get(ticker) or directory.get(ticker.replace('.','-'))
        if type(cik)!=int or cik<=0:return wrap(stop('Verified SEC issuer unavailable.'))
        core=peek(('sec-fundamentals-v5',cik,ticker)); sub=peek(('sec-fundamental-submissions-v1',cik))
        key=annual_receipt_key(ticker,cik,core)
        filing=peek(key) if key is not None else None
        if not isinstance(sub,dict):return wrap(stop('Verified prior issuer profile unavailable; reopen panel manually.'))
        eligible=_eligibility(ticker,cik,core,filing,sub,selection,asof)
        if not eligible:return wrap(stop('Selected historical original 10-Q or exact registered share-class scope unverified.'))
        meta,proof,context=eligible
        base=f'/Archives/edgar/data/{cik}/{meta["accession"].replace("-","")}/'
        index_path=base+'index.json'; instance_path=base+meta['primary'][:-4]+'_htm.xml'
        key=('sec-selected-class-quarter-v1',cik,ticker,meta['accession'],meta['reportDate'],meta['filed'],
             proof['annualAccession'],proof['selectedTitle'],proof['source'],context)
        def load():
            paths=[]
            try:
                paths.append(index_path);idx=fetch(index_path)
                if not _index(idx,meta,cik,'https://www.sec.gov'+index_path,'https://www.sec.gov'+instance_path):
                    return stop('Original filing directory could not prove exact instance.',paths)
                paths.append(instance_path);raw=fetch(instance_path)
                e=extract_selected_class_quarter(raw,idx,submissions=sub,core=core,annual_proof=proof,cik=cik,ticker=ticker,
                    accession=meta['accession'],index_url='https://www.sec.gov'+index_path,source_url='https://www.sec.gov'+instance_path,asof=asof)
                if not e:return stop('No exact original selected class diluted EPS pair; values withheld.',paths)
                return {'status':'verified-review-only','scope':SCOPE,'quarter':e,'paths':paths,'partial':False,'reason':None}
            except (RuntimeError,OSError,ValueError,TypeError,AttributeError,ArithmeticError):
                return stop('Selected source unavailable; no automatic retry.',paths,True)
        e=cached(key,1800,load,cache_if=lambda r:r.get('status')=='verified-review-only' and r.get('partial') is False)
        q=e.get('quarter') if isinstance(e,dict) else None
        if isinstance(q,dict) and (q.get('ticker')!=ticker or q.get('accession')!=meta['accession'] or q.get('current',{}).get('end')!=meta['reportDate'] or q.get('classLetter')!=proof['classLetter'] or q.get('selectedTitle')!=proof['selectedTitle'] or
                (q.get('current',{}).get('start'),q.get('current',{}).get('end'),q.get('priorComparable',{}).get('start'),q.get('priorComparable',{}).get('end'))!=context or
                q.get('reviewOnlyNoValuation') is not True):
            return wrap(stop('Cached selected class result scope mismatch.'))
        return wrap(e)
    except (RuntimeError,OSError,ValueError,TypeError,AttributeError,ArithmeticError):
        return wrap(stop('Selected evidence unavailable; no automatic retry.',partial=True))
