"""Review-only class-specific annual and direct Q4 EPS proof from existing
loaded filings. No network, no guessed security rights, no price ratios.
"""
import datetime as dt,re
from decimal import Decimal
from beneficial_extract import _title_key, registered_security_scope
from reported_q4_eps import match_primary_cik,latest_annual,relevant_earnings,amendment_warnings
from exhibit_discovery import official_exhibit_url
from q4_exhibit_validation import Tables,expand,parse_number
from foreign_issuer_evidence import text,day
I='{http://www.xbrl.org/2003/instance}'

def extract_class_annual(root,ns,submissions,*,cik,ticker,latest,source_url,asof):
    if root.tag!=I+'xbrl' or latest.get('form')!='10-K' or str(submissions.get('cik','')).lstrip('0')!=str(cik) or ticker not in submissions.get('tickers',[]):return None
    annual=latest_annual(submissions,cik,asof)
    if not annual or annual[0].isoformat()!=latest.get('reportDate') or annual[1].isoformat()!=latest.get('date') or annual[2]!=latest.get('accession'):return None
    doc=latest.get('doc')
    if not isinstance(doc,str) or not re.fullmatch(r'[A-Za-z0-9_.-]+\.htm',doc):return None
    expected=f'https://www.sec.gov/Archives/edgar/data/{cik}/{annual[2].replace("-","")}/{doc[:-4]}_htm.xml'
    if source_url!=expected:return None
    eligible=relevant_earnings(submissions,annual,asof)
    if any(amendment_warnings(submissions,annual,eligible,asof)):return None
    rec=submissions['filings']['recent']
    prior={day(r) for f,r,fd in zip(rec.get('form',[]),rec.get('reportDate',[]),rec.get('filingDate',[]))
           if f=='10-K' and day(r) and day(fd) and day(r)<=day(fd)<=asof and 350<=(annual[0]-day(r)).days<=380}
    if len(prior)!=1:return None
    prev=next(iter(prior))
    historical=[(day(r),acc) for f,r,fd,acc in zip(rec.get('form',[]),rec.get('reportDate',[]),rec.get('filingDate',[]),rec.get('accessionNumber',[]))
                if f=='10-K' and day(r) and day(fd) and day(r)<=day(fd)<=annual[1] and 350<=(prev-day(r)).days<=380 and isinstance(acc,str) and re.fullmatch(r'\d{10}-\d{2}-\d{6}',acc)]
    # At most one older original fiscal-year end, confirmed again below
    # by exact same-current-filing comparative context and contiguous start.
    third=historical[0][0] if len(historical)==1 else None
    for kind in ('context','unit'):
        ids=[n.get('id') for n in root if n.tag==I+kind]
        if any(not x for x in ids) or len(ids)!=len(set(ids)):return None
    scope=registered_security_scope(root,issuer_cik=cik,ticker=ticker,source_url=source_url,filed=latest['date'],report_date=latest['reportDate'])
    if not scope:return None
    key=_title_key(scope['registeredTitle']);klass=re.fullmatch(r'class ([a-z]) common stock',key or '')
    if not klass or sum(_title_key(r['title'])==key for r in scope['listedTitles'])!=1:return None
    letter=klass[1].upper()
    gaaps={v for urls in ns.values() for v in urls if re.fullmatch(r'https?://fasb\.org/us-gaap/\d{4}',v)}
    if len(gaaps)!=1:return None
    gaap=next(iter(gaaps))
    def qname(q,u,k):
        a,sep,b=(q or '').strip().partition(':')
        return bool(sep and ns.get(a)=={u} and b==k) or (not sep and ns.get('')=={u} and a==k)
    contexts={}
    for n in root:
        if n.tag!=I+'context':continue
        e=n.find(I+'entity');p=n.find(I+'period')
        if e is None or p is None or len(n)!=2 or len(e)!=2 or len(p)!=2:continue
        ident=e.find(I+'identifier');seg=e.find(I+'segment')
        if ident is None or ident.get('scheme')!='http://www.sec.gov/CIK' or (ident.text or '').lstrip('0')!=str(cik) or seg is None or len(seg)!=1:continue
        m=seg[0]
        if m.tag!='{http://xbrl.org/2006/xbrldi}explicitMember' or not qname(m.get('dimension'),gaap,'StatementClassOfStockAxis') or not qname(m.text,gaap,'CommonClass'+letter+'Member'):continue
        st,ed=day(p.findtext(I+'startDate')),day(p.findtext(I+'endDate'))
        if st and ed in (annual[0],prev,third) and 350<=(ed-st).days+1<=380:contexts[n.get('id')]=(st,ed)
    units=set()
    for n in root:
        if n.tag!=I+'unit' or len(n)!=1 or n[0].tag!=I+'divide' or len(n[0])!=2:continue
        u,d=n[0].find(I+'unitNumerator'),n[0].find(I+'unitDenominator')
        if u is not None and d is not None and len(u)==len(d)==1 and u[0].tag==d[0].tag==I+'measure' and qname(u[0].text,'http://www.xbrl.org/2003/iso4217','USD') and qname(d[0].text,'http://www.xbrl.org/2003/instance','shares'):units.add(n.get('id'))
    values={}
    for target in (annual[0],prev):
        selected=[(contexts[n.get('contextRef')][0],parse_number(n.text or '')) for n in root if n.tag=='{'+gaap+'}EarningsPerShareDiluted' and n.get('contextRef') in contexts and contexts[n.get('contextRef')][1]==target and n.get('unitRef') in units]
        starts={st for st,v in selected};vals={v for st,v in selected}
        if len(starts)!=1 or len(vals)!=1 or None in vals:return None
        values[target]={'start':str(next(iter(starts))),'end':str(target),'eps':next(iter(vals))}
    result={'ticker':ticker,'issuerCik':cik,'selectedTitle':scope['registeredTitle'],'classLetter':letter,'currency':'USD/share',
            'annualAccession':annual[2],'filed':latest['date'],'source':source_url,'current':values[annual[0]],'prior':values[prev],
            'basis':'Reported US-GAAP diluted EPS exact StatementClassOfStockAxis/CommonClass member, same original annual filing.'}
    cover_contexts=set()
    for n in root:
        if n.tag!=I+'context':continue
        e,p=n.find(I+'entity'),n.find(I+'period')
        if e is None or p is None or len(n)!=2 or len(e)!=1:continue
        ident=e.find(I+'identifier')
        if ident is not None and ident.get('scheme')=='http://www.sec.gov/CIK' and (ident.text or '').lstrip('0')==str(cik) and (p.findtext(I+'endDate') or p.findtext(I+'instant'))==str(annual[0]):cover_contexts.add(n.get('id'))
    def meta_value(tag):
        return {(n.text or '').strip() for n in root if re.fullmatch(r'\{https?://xbrl\.sec\.gov/dei/\d{4}\}'+tag,n.tag) and n.get('contextRef') in cover_contexts}
    if (third and meta_value('DocumentType')=={'10-K'} and meta_value('DocumentPeriodEndDate')=={str(annual[0])}
        and day(values[prev]['start'])==third+dt.timedelta(days=1) and day(values[annual[0]]['start'])==prev+dt.timedelta(days=1)):
        selected=[(contexts[n.get('contextRef')][0],parse_number(n.text or '')) for n in root if n.tag=='{'+gaap+'}EarningsPerShareDiluted' and n.get('contextRef') in contexts and contexts[n.get('contextRef')][1]==third and n.get('unitRef') in units]
        starts={st for st,v in selected};vals={v for st,v in selected}
        if len(starts)==len(vals)==1 and None not in vals:
            result['historicalComparatives']=[{'start':str(next(iter(starts))),'end':str(third),'eps':next(iter(vals))}]
    return result

def _quarter_values(exhibit,letter,title,end,prior,annual_values):
    t=text(exhibit)
    if not t or not re.search(r'All references to earnings per share assume fully diluted class '+letter+r' share count\.',t,re.I):return None
    p=Tables()
    try:p.feed(exhibit.decode('utf-8-sig','strict'))
    except (ValueError,UnicodeError):return None
    found=[]
    for tab in p.tables:
        grid=[expand(row) for row in tab]
        for i,row in enumerate(tab):
            if next((v for v,_ in row if v),'').casefold()!='diluted earnings per share':continue
            for j in range(i+1,len(tab)):
                label=next((v for v,_ in tab[j] if v),'')
                if not re.fullmatch(r'Class [A-Z](?:-\d+)? common stock(?:\(\d+\))?',label,re.I):break
                if _title_key(label)!=_title_key(title):continue
                vals={}
                for col,v in enumerate(grid[j]):
                    val=parse_number(v)
                    if val is None:continue
                    h=' '.join(g[col] for g in grid[:min(i,5)] if col<len(g))
                    for d in (end,prior):
                        for kind,phrase in [('Q','Three Months Ended'),('FY','Twelve Months Ended')]:
                            if re.search(re.escape(phrase+' '+d.strftime('%B')+' '+str(d.day))+r',?\s+'+str(d.year)+r'\b',h,re.I):
                                vals.setdefault((kind,d),set()).add(val)
                if set(vals)!={(k,d) for k in ('Q','FY') for d in (end,prior)} or any(len(v)!=1 for v in vals.values()):continue
                found.append({k:next(iter(v)) for k,v in vals.items()})
    if len(found)!=1:return None
    values=found[0]
    for d in (end,prior):
        if values[('FY',d)]!=annual_values[d]:return None
        pools=[]
        for tab in p.tables:
            grid=[expand(r) for r in tab]
            for j,row in enumerate(tab):
                if not row or next((v for v,_ in row if v),'')!='GAAP':continue
                for col,cell in enumerate(grid[j]):
                    v=parse_number(cell)
                    if v is None:continue
                    h=' '.join(r[col] for r in grid[:j] if col<len(r))
                    if re.search(re.escape('Three Months Ended '+d.strftime('%B')+' '+str(d.day))+r',?\s+'+str(d.year)+r'\b',h,re.I) and re.search(r'Diluted\s*Earnings Per Share',h,re.I):pools.append(v)
        if set(pools)!={values[('Q',d)]}:return None
    return values[('Q',end)],values[('Q',prior)]

def prove_loaded_class_q4(primary,exhibit,submissions,core,annual_proof,*,cik,ticker,end,asof,accession,primary_name,exhibit_url,_primary_anchors=None):
    if not isinstance(core,dict) or core.get('ticker')!=ticker or core.get('identityVerified') is not True or core.get('partial') is not False:return None
    if not isinstance(annual_proof,dict) or annual_proof.get('ticker')!=ticker or annual_proof.get('issuerCik')!=cik or annual_proof.get('currency')!='USD/share':return None
    if not match_primary_cik(primary,cik) or official_exhibit_url(primary,cik,accession,primary_name,_parsed=_primary_anchors)!=exhibit_url:return None
    annual=latest_annual(submissions,cik,asof)
    if not annual or annual[0]!=end or annual_proof.get('annualAccession')!=annual[2] or annual_proof.get('filed')!=annual[1].isoformat():return None
    eligible=relevant_earnings(submissions,annual,asof)
    selected=[r for r in eligible if r[2]==accession and r[3]==primary_name]
    if len(selected)!=1 or any(amendment_warnings(submissions,annual,eligible,asof)):return None
    current,prior=annual_proof.get('current',{}),annual_proof.get('prior',{})
    prev=day(prior.get('end'))
    if current.get('end')!=end.isoformat() or not prev or not 350<=(end-prev).days<=380:return None
    for period in (end,prev):
        for key in ('quarterly','annual'):
            matches=[r for r in core.get(key,[]) if r.get('end')==period.isoformat()]
            if len(matches)!=1 or matches[0].get('dilutedEps') is not None:return None
    letter=annual_proof.get('classLetter');title=annual_proof.get('selectedTitle')
    if not isinstance(letter,str) or not re.fullmatch(r'[A-Z]',letter) or _title_key(title)!=f'class {letter.lower()} common stock':return None
    x=_quarter_values(exhibit,letter,title,end,prev,{end:current.get('eps'),prev:prior.get('eps')})
    if not x:return None
    return {'ticker':ticker,'issuerCik':cik,'end':end.isoformat(),'value':x[0],'method':'reported_earnings_exhibit_selected_class',
            'selectedTitle':title,'classLetter':letter,'currency':'USD/share','reviewOnlyNoValuation':True,
            'displayScope':'Historical issuer-reported selected common-share class diluted EPS, not valuation or TTM input.',
            'annualCrossCheck':{'current':current['eps'],'prior':prior['eps'],'annualAccession':annual[2],'source':annual_proof['source']},
            'url':exhibit_url,'primaryUrl':f'https://www.sec.gov/Archives/edgar/data/{cik}/{accession.replace("-","")}/{primary_name}',
            'filed':selected[0][1].isoformat(),'accession':accession,'annualAccession':annual[2],
            'priorComparable':{'end':prev.isoformat(),'value':x[1],'method':'same_reported_earnings_exhibit','url':exhibit_url,'accession':accession,'filed':selected[0][1].isoformat(),'basis':'same selected class and release'}}

def cached_class_valid(proof,core,annual_proof,submissions,*,cik,ticker,end,asof):
    if not isinstance(proof,dict) or not isinstance(core,dict) or not isinstance(annual_proof,dict):return False
    if proof.get('method')!='reported_earnings_exhibit_selected_class' or proof.get('ticker')!=ticker or proof.get('issuerCik')!=cik or proof.get('reviewOnlyNoValuation') is not True or proof.get('end')!=end.isoformat():return False
    if core.get('ticker')!=ticker or core.get('identityVerified') is not True or core.get('partial') is not False:return False
    annual=latest_annual(submissions,cik,asof)
    if not annual or annual[0]!=end or annual_proof.get('annualAccession')!=annual[2] or annual_proof.get('filed')!=annual[1].isoformat():return False
    if any(amendment_warnings(submissions,annual,relevant_earnings(submissions,annual,asof),asof)):return False
    prior=day(annual_proof.get('prior',{}).get('end'))
    if not prior or not 350<=(end-prior).days<=380:return False
    if proof.get('selectedTitle')!=annual_proof.get('selectedTitle') or proof.get('classLetter')!=annual_proof.get('classLetter') or proof.get('priorComparable',{}).get('end')!=prior.isoformat():return False
    if proof.get('annualCrossCheck')!={'current':annual_proof.get('current',{}).get('eps'),'prior':annual_proof.get('prior',{}).get('eps'),'annualAccession':annual[2],'source':annual_proof.get('source')}:return False
    for target in (end,prior):
        for k in ('quarterly','annual'):
            rows=[r for r in core.get(k,[]) if r.get('end')==target.isoformat()]
            if len(rows)!=1 or rows[0].get('dilutedEps') is not None:return False
    return True
