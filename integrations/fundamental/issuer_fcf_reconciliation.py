"""Source-linked issuer FCF and rounding evidence, review-only.

Standardized core FCF = OCF - PP&E unchanged. Issuer-specific FCF is a
separate non-GAAP disclosed number. Exact source declared precision required
before classifying a disagreement as rounding-compatible. No network.
"""
import datetime as dt,hashlib,re
from decimal import Decimal,InvalidOperation
from q4_exhibit_validation import Tables,expand
from reported_q4_eps import match_primary_cik
from exhibit_discovery import official_exhibit_url
from foreign_issuer_evidence import text,day
from ttm_source_reconciliation import _source_records,_cf_operand,_exact_xml_facts,bound

MILLION=Decimal(1_000_000)

def _num(v):
    s=v.strip().replace(',','').replace('$','').strip()
    if re.fullmatch(r'\(\d+\)',s):return -int(s[1:-1])
    if re.fullmatch(r'-?\d+',s):return int(s)
    # Zero dash is not a reliable generic source number; leave unavailable.
    return None

def _single_period_table(exhibit,end,*,period_kind="quarter",_parsed=None):
    if not isinstance(exhibit,bytes) or not exhibit or len(exhibit)>12_000_000:return None
    t=text(exhibit)
    if not t:return None
    # Explicit issuer definition. Never assume finance lease principal
    # is standard capex, or infer a non-GAAP cash flow definition from rows.
    if not re.search(r'\bWe subtract both purchases of property and equipment, and principal payments on finance leases in our calculation of free cash flow\b',t,re.I):return None
    p=_parsed
    if p is None:
        p=Tables()
        try:p.feed(exhibit.decode('utf-8','strict'))
        except (UnicodeError,ValueError):return None
    if period_kind not in ('quarter','annual'):return None
    rows_needed=['Net cash provided by operating activities','Purchases of property and equipment','Principal payments on finance leases','Free cash flow']
    found=[]
    for tab in p.tables:
        labels=[next((v for v,_ in row if v),'') for row in tab]
        if not all(labels.count(k)==1 for k in rows_needed):continue
        if 'Reconciliation of GAAP to Non-GAAP Results' not in labels[:5] or not any(re.fullmatch(r'\(In millions, except percentages\)',v,re.I) for v in labels[:5]):continue
        indices=[labels.index(k) for k in rows_needed]
        if indices!=list(range(indices[0],indices[0]+4)):continue
        grid=[expand(r) for r in tab];data={}
        # Four direct same-column quarter values and no annual substitution.
        for col in range(len(grid[indices[-1]])):
            if any(col>=len(grid[i]) for i in indices):continue
            h=' '.join(r[col] for r in grid[:indices[0]] if col<len(r))
            phrase='Three Months Ended ' if period_kind=='quarter' else 'Twelve Months Ended '
            pat=re.escape(phrase+end.strftime('%B')+' '+str(end.day))+r',?\s+'+str(end.year)+r'\b'
            if not re.search(pat,h,re.I):continue
            incompatible=r'\b(?:Nine|Twelve) Months Ended\b' if period_kind=='quarter' else r'\b(?:Three|Nine) Months Ended\b'
            if re.search(incompatible,h,re.I):continue
            vals=tuple(_num(grid[i][col]) for i in indices)
            if all(v is not None for v in vals):data[col]=vals
        values=set(data.values())
        if len(values)!=1:continue
        ocf,ppe,lease,fcf=next(iter(values))
        if ppe>0 or lease>0:continue
        # All four printed numbers rounded to millions. Exact sum preferred;
        # otherwise only overlapping printed rounding intervals accepted.
        delta=ocf+ppe+lease-fcf
        if abs(delta)>2:continue
        found.append({'ocf':ocf*1_000_000,'ppe':-ppe*1_000_000,'leasePrincipal':-lease*1_000_000,'issuerFcf':fcf*1_000_000,
                      'standardFromReportedOperands':(ocf+ppe)*1_000_000,
                      'issuerBridgeDifference':delta*1_000_000,'printedUnit':'USD millions','printedRoundingHalfWidth':500_000})
    return found[0] if len(found)==1 else None

def _source_intervals(core_q,companyfacts,submissions,cik,asof,raw_sources,field):
    """Derive core operand interval from exact XBRL facts for all provenance
    operands. No unit inference from multiples of a million."""
    p=core_q.get('provenance',{}).get(field,{})
    method=p.get('method');proofs=p.get('facts')
    if method not in ('reported','cumulative_difference') or not isinstance(proofs,list) or len(proofs)!=(1 if method=='reported' else 2):return None
    src=_source_records(submissions,cik,asof);facts=companyfacts.get('facts',{}).get('us-gaap',{})
    expected='NetCashProvidedByUsedInOperatingActivities' if field=='ocf' else 'PaymentsToAcquirePropertyPlantAndEquipment'
    operands=[];total=Decimal(0);errors=Decimal(0)
    for i,proof in enumerate(proofs):
        if proof.get('tag')!=expected:return None
        operand=_cf_operand(facts,proof)
        if not operand:return None
        tag,start,end,acc,value=operand
        row=src.get(acc);source=raw_sources.get(acc)
        if not row or not isinstance(source,dict) or source.get('url')!='https://www.sec.gov'+row['path'] or not isinstance(source.get('raw'),bytes):return None
        try:
            # Strict source document identity and unambiguous IDs before
            # extracting exact precision, not merely matching a numeric fact.
            from filing_extract import parse_xbrl,_issuer_context
            root,ns=parse_xbrl(source['raw'])
            i='{http://www.xbrl.org/2003/instance}'
            for kind in ('context','unit'):
                ids=[n.get('id') for n in root if n.tag==i+kind]
                if any(not v for v in ids) or len(ids)!=len(set(ids)):return None
            contexts={n.get('id') for n in root if n.tag==i+'context' and _issuer_context(n,cik)}
            def dei(local):
                return {(n.text or '').strip() for n in root if re.fullmatch(r'\{https?://xbrl\.sec\.gov/dei/\d{4}\}'+local,n.tag) and n.get('contextRef') in contexts}
            if dei('DocumentType')!={row['form']} or dei('DocumentPeriodEndDate')!={row['report']}:return None
            matches=_exact_xml_facts(source['raw'],cik).get((tag,start,end),set())
        except (TypeError,ValueError):return None
        if len(matches)!=1:return None
        v,precision=next(iter(matches));err=bound(precision)
        if v!=value or err is None:return None
        sign=1 if i==0 else -1
        total+=sign*value;errors+=err
        operands.append({'tag':tag,'start':start,'end':end,'accession':acc,'value':int(value),'decimals':precision,
                         'url':source['url'],'sha256':hashlib.sha256(source['raw']).hexdigest(),'arithmeticSign':sign})
    if method=='cumulative_difference':
        a,b=operands
        if a['start']!=b['start'] or a['end']!=core_q.get('end') or day(b['end'])+dt.timedelta(days=1)!=day(core_q.get('start')):return None
    elif operands[0]['start']!=core_q.get('start') or operands[0]['end']!=core_q.get('end'):return None
    if total!=Decimal(str(core_q.get(field))):return None
    return {'center':int(total),'halfWidth':float(errors),'operands':operands}

def _overlap(a,b):
    return max(a[0],b[0])<=min(a[1],b[1])

def issuer_fcf_note(*,primary,exhibit,submissions,core,companyfacts,cik,ticker,accession,primary_name,exhibit_url,end,asof,raw_sources=None):
    if not isinstance(core,dict) or core.get('ticker')!=ticker or core.get('identityVerified') is not True or core.get('partial') is not False or core.get('profile',{}).get('accountingStandard')=='IFRS':return None
    if not isinstance(companyfacts,dict) or str(companyfacts.get('cik','')).lstrip('0')!=str(cik) or not isinstance(submissions,dict) or str(submissions.get('cik','')).lstrip('0')!=str(cik) or ticker not in submissions.get('tickers',[]):return None
    if not match_primary_cik(primary,cik) or official_exhibit_url(primary,cik,accession,primary_name)!=exhibit_url:return None
    rec=submissions.get('filings',{}).get('recent',{})
    matched=[(f,fd,item) for f,a,fd,item,doc in zip(rec.get('form',[]),rec.get('accessionNumber',[]),rec.get('filingDate',[]),rec.get('items',[]),rec.get('primaryDocument',[]))
             if a==accession and doc==primary_name and f=='8-K' and day(fd) and end<day(fd)<=asof and '2.02' in str(item).split(',')]
    if len(matched)!=1:return None
    if any(f=='8-K/A' and '2.02' in str(item).split(',') and day(fd) and day(matched[0][1])<=day(fd)<=asof and (day(rd) is None or abs((day(rd)-day(matched[0][1])).days)<=7)
           for f,fd,item,rd in zip(rec.get('form',[]),rec.get('filingDate',[]),rec.get('items',[]),rec.get('reportDate',[]))):return None
    direct=_single_period_table(exhibit,end)
    if not direct:return None
    rows=[r for r in core.get('quarterly',[]) if isinstance(r,dict) and r.get('end')==str(end)]
    if len(rows)!=1:return None
    q=rows[0]
    if not all(type(q.get(k)) is int for k in ('ocf','capex','fcf')) or q['fcf']!=q['ocf']-q['capex']:return None
    # Compare same-quarter standard basis without swapping either value.
    current={'ocf':q['ocf'],'ppe':q['capex'],'standardFcf':q['fcf']}
    diff={'ocf':direct['ocf']-q['ocf'],'ppe':direct['ppe']-q['capex'],'standardFcf':direct['standardFromReportedOperands']-q['fcf']}
    # Source table's unit says millions, not a currency code. Same USD
    # quarterly core and at least one exact GAAP operand anchor currency/
    # scale, plus tight displayed-unit proximity on the other operand.
    # Do not attach an arbitrary foreign/different-basis issuer table.
    if not (diff['ocf']==0 or diff['ppe']==0) or abs(diff['ocf'])>2_000_000 or abs(diff['ppe'])>2_000_000:return None
    if diff['ocf']==diff['ppe']==0:status='reported_operand_values_equal';rounding=None
    else:
        status='reported_operand_difference_precision_unverified';rounding=None
        if isinstance(raw_sources,dict):
            a=_source_intervals(q,companyfacts,submissions,cik,asof,raw_sources,'ocf')
            b=_source_intervals(q,companyfacts,submissions,cik,asof,raw_sources,'capex')
            if a and b:
                ranges={}
                for field,proof,d in [('ocf',a,direct['ocf']),('ppe',b,direct['ppe'])]:
                    ci=[proof['center']-proof['halfWidth'],proof['center']+proof['halfWidth']]
                    di=[d-500_000,d+500_000]
                    ranges[field]={'core':ci,'direct':di,'overlap':_overlap(ci,di)}
                core_fcf=[a['center']-b['center']-a['halfWidth']-b['halfWidth'],a['center']-b['center']+a['halfWidth']+b['halfWidth']]
                direct_fcf=[direct['standardFromReportedOperands']-1_000_000,direct['standardFromReportedOperands']+1_000_000]
                ranges['standardFcf']={'core':core_fcf,'direct':direct_fcf,'overlap':_overlap(core_fcf,direct_fcf)}
                status='rounding_intervals_overlap' if all(x['overlap'] for x in ranges.values()) else 'source_precision_cannot_reconcile'
                rounding={'coreOcf':a,'corePpe':b,'ranges':ranges}
    return {'status':'research-only','ticker':ticker,'issuerCik':cik,'end':str(end),'currency':'USD','source':exhibit_url,
            'primarySource':f'https://www.sec.gov/Archives/edgar/data/{cik}/{accession.replace("-","")}/{primary_name}',
            'sha256':{'primary':hashlib.sha256(primary).hexdigest(),'exhibit':hashlib.sha256(exhibit).hexdigest()},
            'reportedIssuerNonGaapFcf':direct,'existingStandardCore':current,'directMinusCore':diff,
            'comparisonStatus':status,'precisionProof':rounding,
            'basis':'Issuer non-GAAP FCF = operating cash flow less purchases of property/equipment and finance lease principal. Standard core = OCF less PP&E only. Neither replaces the other; no TTM/valuation inputs.'}

def _scope_url(cik,accession):
    return f'https://www.sec.gov/Archives/edgar/data/{cik}/{accession.replace("-","")}/{accession}-index.htm'

def _compact_q4_pair(core,submissions,*,cik,ticker,end,asof):
    """Exact existing current/prior quarter and annual standard cash-flow
    proof. No missing quarter creation or generic metric substitution."""
    from reported_q4_eps import latest_annual,amendment_warnings,relevant_earnings
    if not isinstance(core,dict) or core.get('ticker')!=ticker or core.get('identityVerified') is not True or core.get('partial') is not False or core.get('profile',{}).get('accountingStandard')=='IFRS':return None
    if not isinstance(submissions,dict) or str(submissions.get('cik','')).lstrip('0')!=str(cik) or ticker not in submissions.get('tickers',[]):return None
    a=latest_annual(submissions,cik,asof)
    if not a or a[0]!=end or any(amendment_warnings(submissions,a,relevant_earnings(submissions,a,asof),asof)):return None
    annual=core.get('annual');quarters=core.get('quarterly')
    if not isinstance(annual,list) or not isinstance(quarters,list):return None
    prior={day(r.get('end')) for r in annual if isinstance(r,dict) and day(r.get('end')) and 350<=(end-day(r['end'])).days<=380}
    if len(prior)!=1:return None
    prior=next(iter(prior));result={}
    expected={'ocf':'NetCashProvidedByUsedInOperatingActivities','capex':'PaymentsToAcquirePropertyPlantAndEquipment'}
    for period in (end,prior):
        av=[r for r in annual if isinstance(r,dict) and r.get('end')==str(period)]
        qv=[r for r in quarters if isinstance(r,dict) and r.get('end')==str(period)]
        if len(av)!=1 or len(qv)!=1:return None
        fy,q=av[0],qv[0]
        if fy.get('accession')!=a[2] or q.get('accession')!=a[2]:return None
        for row in (fy,q):
            if any(type(row.get(k)) is not int for k in ('ocf','capex','fcf')) or row['capex']<0 or row['fcf']!=row['ocf']-row['capex']:return None
        st,qs=day(fy.get('start')),day(q.get('start'))
        if not st or not qs or not 350<=(period-st).days+1<=380 or not 70<=(period-qs).days+1<=110:return None
        for k,tag in expected.items():
            pf=fy.get('provenance',{}).get(k,{});qf=q.get('provenance',{}).get(k,{})
            af=pf.get('facts');qfacts=qf.get('facts')
            if pf.get('method')!='reported' or not isinstance(af,list) or len(af)!=1 or qf.get('method')!='cumulative_difference' or not isinstance(qfacts,list) or len(qfacts)!=2 or qfacts[0]!=af[0]:return None
            f,y=af[0],qfacts[1]
            if (f.get('tag'),f.get('start'),f.get('end'),f.get('accession'),f.get('filed'),f.get('form'),f.get('url'))!=(tag,str(st),str(period),a[2],str(a[1]),'10-K',_scope_url(cik,a[2])):return None
            acc=y.get('accession');ed=day(y.get('end'));fd=day(y.get('filed'))
            if not isinstance(acc,str) or not re.fullmatch(r'\d{10}-\d{2}-\d{6}',acc) or not ed or not fd or not ed<=fd<=asof or y.get('tag')!=tag or y.get('form')!='10-Q' or y.get('start')!=str(st) or ed+dt.timedelta(days=1)!=qs or y.get('url')!=_scope_url(cik,acc):return None
        result[str(period)]={'quarter':{k:q[k] for k in ('ocf','capex','fcf')},'annual':{k:fy[k] for k in ('ocf','capex','fcf')},
                             'annualStart':str(st),'quarterStart':str(qs)}
    return a,prior,result

def loaded_q4_issuer_fcf_note(*,primary,exhibit,submissions,core,cik,ticker,end,asof,accession,primary_name,exhibit_url,_parsed=None,_primary_anchors=None):
    """Existing loaded optional-Q4 primary and exhibit only; no new source.
    Only exact operand equality for both current/prior annual and quarter.
    Difference/rounding cases need separate raw source proof, not accepted here.
    """
    from reported_q4_eps import relevant_earnings
    pair=_compact_q4_pair(core,submissions,cik=cik,ticker=ticker,end=end,asof=asof)
    if not pair:return None
    a,prior,values=pair
    if not match_primary_cik(primary,cik) or official_exhibit_url(primary,cik,accession,primary_name,_parsed=_primary_anchors)!=exhibit_url:return None
    selected=[r for r in relevant_earnings(submissions,a,asof) if r[2]==accession and r[3]==primary_name]
    if len(selected)!=1:return None
    result={}
    for label,d in [('current',end),('prior',prior)]:
        q=_single_period_table(exhibit,d,_parsed=_parsed)
        fy=_single_period_table(exhibit,d,period_kind='annual',_parsed=_parsed)
        if not q or not fy:return None
        v=values[str(d)]
        # Exact equality and exact core method prove same USD, period and
        # standard basis; never merge alternate issuer measure into core.
        for got,baseline in [(q,v['quarter']),(fy,v['annual'])]:
            if (got['ocf'],got['ppe'],got['standardFromReportedOperands'])!=(baseline['ocf'],baseline['capex'],baseline['fcf']):return None
        result[label]={'end':str(d),'quarter':q,'annual':fy,'standardCore':v}
    return {'ticker':ticker,'issuerCik':cik,'end':str(end),'method':'reported_earnings_exhibit_issuer_fcf_basis',
            'currency':'USD','scope':'Issuer-consolidated non-GAAP free cash flow; no selected class or ADR conversion.',
            'basis':'Issuer subtracts purchases of property/equipment and finance lease principal; generic standard core subtracts PP&E only. Both measures shown separately.',
            'reviewOnlyNoValuation':True,'annualAccession':a[2],'annualSource':_scope_url(cik,a[2]),
            'source':exhibit_url,'primarySource':f'https://www.sec.gov/Archives/edgar/data/{cik}/{accession.replace("-","")}/{primary_name}',
            'accession':accession,'filed':str(selected[0][1]),'current':result['current'],'prior':result['prior']}

def cached_q4_fcf_valid(note,core,submissions,*,cik,ticker,end,asof):
    if not isinstance(note,dict) or note.get('method')!='reported_earnings_exhibit_issuer_fcf_basis' or note.get('ticker')!=ticker or note.get('issuerCik')!=cik or note.get('end')!=str(end) or note.get('reviewOnlyNoValuation') is not True:return False
    pair=_compact_q4_pair(core,submissions,cik=cik,ticker=ticker,end=end,asof=asof)
    if not pair:return False
    annual,prior,values=pair
    if note.get('annualAccession')!=annual[2] or note.get('annualSource')!=_scope_url(cik,annual[2]):return False
    if note.get('currency')!='USD' or note.get('scope')!='Issuer-consolidated non-GAAP free cash flow; no selected class or ADR conversion.' or note.get('basis')!='Issuer subtracts purchases of property/equipment and finance lease principal; generic standard core subtracts PP&E only. Both measures shown separately.':return False
    from reported_q4_eps import relevant_earnings
    acc=note.get('accession');eligible=[r for r in relevant_earnings(submissions,annual,asof) if r[2]==acc and str(r[1])==note.get('filed')]
    if len(eligible)!=1:return False
    prefix=f'https://www.sec.gov/Archives/edgar/data/{cik}/{acc.replace("-","")}/'
    url=note.get('source')
    if note.get('primarySource')!=prefix+eligible[0][3] or not isinstance(url,str) or not url.startswith(prefix) or not re.fullmatch(r'[A-Za-z0-9_.-]+\.(?:htm|html)',url[len(prefix):],re.I) or url==note['primarySource']:return False
    for label,d in [('current',end),('prior',prior)]:
        n=note.get(label)
        if not isinstance(n,dict) or n.get('end')!=str(d) or n.get('standardCore')!=values[str(d)]:return False
        for kind in ('quarter','annual'):
            v=n.get(kind,{})
            c=values[str(d)][kind]
            if (v.get('ocf'),v.get('ppe'),v.get('standardFromReportedOperands'))!=(c['ocf'],c['capex'],c['fcf']):return False
            lease=v.get('leasePrincipal');issuer=v.get('issuerFcf')
            if type(lease) is not int or lease<0 or type(issuer) is not int:return False
            if v.get('printedUnit')!='USD millions' or v.get('printedRoundingHalfWidth')!=500_000 or v.get('issuerBridgeDifference')!=v['ocf']-v['ppe']-lease-issuer or abs(v['issuerBridgeDifference'])>2_000_000:return False
    return True
