"""Review-only direct earnings-exhibit proofs for additional reported Q4 layouts.

No EPS from annual minus cumulative, no FX or share conversion. Caller supplies
issuer primary release and exact linked exhibit, CompanyFacts and submissions.
Never infer selected share class; issuer common-stock diluted EPS remains
reported same-document basis only, and never an input to P/E.
"""
import hashlib,datetime as dt,re
from decimal import Decimal
from q4_exhibit_validation import Tables,expand,parse_number
from reported_q4_eps import match_primary_cik,latest_annual,relevant_earnings,amendment_warnings
from exhibit_discovery import official_exhibit_url
from exhibit99_review import official_exhibit99_url
from foreign_issuer_evidence import text,day

def _one(rx,s):
    m=list(re.finditer(rx,s,re.I));return m[0] if len(m)==1 else None

def _datestr(d):return d.strftime('%B')+' '+str(d.day)+', '+str(d.year)

def _annual_facts(companyfacts,cik,annual,prior,asof):
    if not isinstance(companyfacts,dict) or str(companyfacts.get('cik','')).lstrip('0')!=str(cik):return None
    rows=companyfacts.get('facts',{}).get('us-gaap',{}).get('EarningsPerShareDiluted',{}).get('units',{}).get('USD/shares',[])
    if not isinstance(rows,list):return None
    vals={}
    for target in (annual[0],prior):
        matches=[]
        for r in rows:
            if not isinstance(r,dict):continue
            start,end,filed=map(day,(r.get('start'),r.get('end'),r.get('filed')))
            if not start or end!=target or not filed or not end<=filed<=asof or not 350<=(end-start).days+1<=380 or r.get('form') not in ('10-K','10-K/A'):continue
            if type(r.get('val')) not in (float,int):continue
            matches.append((filed,r.get('accn'),Decimal(str(r['val']))))
        original={v for problem,acc,v in matches if acc==annual[2] and problem==annual[1] and v.is_finite()}
        if len(original)!=1:return None
        v=next(iter(original))
        # A later annual restatement/split value on same fiscal period makes
        # original exhibit a different basis; hold out from this review.
        if any(f>annual[1] and x!=v for f,acc,x in matches):return None
        vals[target]=v
    return vals

def _identity(primary,exhibit,submissions,companyfacts,cik,ticker,end,prior,asof,accession,primary_name,exhibit_url):
    if not isinstance(submissions,dict) or str(submissions.get('cik','')).lstrip('0')!=str(cik) or not isinstance(submissions.get('tickers'),list) or ticker not in submissions['tickers']:return None
    if any(not isinstance(x,bytes) or not x or len(x)>12_000_000 for x in (primary,exhibit)):return None
    if not match_primary_cik(primary,cik) or (official_exhibit_url(primary,cik,accession,primary_name) or official_exhibit99_url(primary,cik,accession,primary_name))!=exhibit_url:return None
    annual=latest_annual(submissions,cik,asof)
    if not annual or annual[0]!=end or not 350<=(end-prior).days<=380:return None
    recent=submissions.get('filings',{}).get('recent',{})
    previous=[a for f,d,a,fd in zip(recent.get('form',[]),recent.get('reportDate',[]),recent.get('accessionNumber',[]),recent.get('filingDate',[])) if f=='10-K' and day(d)==prior and day(fd) and day(fd)<=asof]
    if not previous:
        # High-volume filers may have truncated recent submissions. Earlier
        # original annual date can be demonstrated by issuer CompanyFacts,
        # not guessed from calendar; require exact annual duration and filing
        # within the prior fiscal annual window.
        rows=companyfacts.get('facts',{}).get('us-gaap',{}).get('EarningsPerShareDiluted',{}).get('units',{}).get('USD/shares',[])
        for r in rows:
            st,ed,fd=map(day,(r.get('start'),r.get('end'),r.get('filed')))
            if r.get('form')=='10-K' and r.get('fp')=='FY' and st and ed==prior and fd and 0<=(fd-prior).days<=120 and fd<annual[1] and 350<=(ed-st).days+1<=380 and isinstance(r.get('accn'),str):
                previous.append(r['accn'])
    if len(set(previous))!=1:return None
    eligible=relevant_earnings(submissions,annual,asof)
    selected=[r for r in eligible if r[2]==accession and r[3]==primary_name]
    if len(selected)!=1 or any(amendment_warnings(submissions,annual,eligible,asof)):return None
    f=_annual_facts(companyfacts,cik,annual,prior,asof)
    if not f:return None
    return annual,f,selected[0][1]

def _flat_summary(primary,exhibit,end,prior,annual_values):
    # Calendar Q4 only: flattened headings explicitly 4Qyy and FY yyyy.
    # Non-calendar fiscal periods must use explicit date table route.
    if (end.month,end.day)!=(12,31) or (prior.month,prior.day)!=(12,31):return None
    a,b=text(primary),text(exhibit)
    if not a or not b:return None
    # Issuer's actual primary explicitly states current fiscal year-end,
    # current net income and diluted earnings, not a future forecast.
    p=_one(r'\bannounced financial results for the fourth quarter and year ended '+re.escape(_datestr(end))+r',\s*reporting fourth quarter net income of \$[\d,.]+ (?:billion|million), or \$([\d]+\.\d{2,4}) per diluted share',a)
    if not p:return None
    h=_one(r'Financial Highlights\s*\(\$ in (?:billions|millions), except per share data\)\s*4Q'+str(end.year)[-2:]+r'\s+4Q'+str(prior.year)[-2:]+r'\s+FY '+str(end.year)+r'\s+FY '+str(prior.year)+r'\s+',b)
    if not h:return None
    block=b[h.end():h.end()+900]
    # Single exact EPS row after net income within the four-column headline,
    # before more performance ratios; explicit not adjusted data.
    q=_one(r'\bNet income\s+(?:\$?[\d,.]+\s+){4}Diluted earnings per share\s+\$([\d]+\.\d{2,4})\s+\$([\d]+\.\d{2,4})\s+\$([\d]+\.\d{2,4})\s+\$([\d]+\.\d{2,4})\s+Return on average assets\b',block)
    if not q:return None
    cq,pq,fy,pfy=map(Decimal,q.groups())
    if Decimal(p[1])!=cq or fy!=annual_values[end] or pfy!=annual_values[prior]:return None
    return cq,pq,'primary-stated diluted EPS corroborated by same release four-column reported financial highlights'

def _millions(v):
    s=v.strip().replace(',','').replace('$','').strip()
    if re.fullmatch(r'\(\d+\)',s):return -int(s[1:-1])
    if re.fullmatch(r'-?\d+',s):return int(s)
    return None

def _rounded_ratio_interval(n,den,e):
    # Values shown rounded to nearest million; EPS reported to cents.
    # Use only interval consistency, never derive actual EPS.
    if den<=0:return False
    lo,hi=sorted((Decimal(n)-Decimal('.5'))/(Decimal(den)+sign*Decimal('.5')) for sign in (-1,1))
    lo2,hi2=sorted((Decimal(n)+Decimal('.5'))/(Decimal(den)+sign*Decimal('.5')) for sign in (-1,1))
    low=min(lo,lo2);high=max(hi,hi2)
    step=Decimal(10)**e.as_tuple().exponent
    return low<=e+step/2 and high>=e-step/2

def _joint_loss_table(exhibit,end,prior,annual_values):
    b=text(exhibit)
    if not b or not re.search(r'\b(?:in millions, except per share amounts|in millions, except per share data)\b',b,re.I):return None
    p=Tables()
    try:p.feed(exhibit.decode('utf-8','strict'))
    except (ValueError,UnicodeError):return None
    found=[]
    for tab in p.tables:
        labels=[next((v for v,_ in row if v),'') for row in tab]
        hits=[i for i,v in enumerate(labels) if v.casefold()=='net loss per share attributable to common stockholders, basic and diluted']
        if len(hits)!=1:continue
        i=hits[0]
        # Same table must have explicit GAAP condensed statement row scope,
        # attributable loss and weighted shares, not consolidated total loss.
        nums=[j for j,v in enumerate(labels) if v.casefold()=='net loss attributable to common stockholders, basic and diluted']
        den=[j for j,v in enumerate(labels) if v.casefold()=='weighted-average common shares outstanding, basic and diluted']
        if len(nums)!=1 or len(den)!=1:continue
        if not (i-3<=nums[0]<i<den[0]<=i+3):continue
        grid=[expand(r) for r in tab]
        eps=grid[i];numerator=grid[nums[0]];denominator=grid[den[0]]
        q={}
        for col,v in enumerate(eps):
            ev=parse_number(v)
            if ev is None:continue
            # Require exact period/date labels in same expanded column,
            # no annual/quarter confusion and no guessed fiscal start.
            header=' '.join(r[col] for r in grid[:min(i,5)] if col<len(r))
            for target in (end,prior):
                for kind,phrase in [('Q','Three Months Ended'),('FY','Twelve Months Ended')]:
                    if not re.search(re.escape(phrase+' '+target.strftime('%B')+' '+str(target.day))+r',?\s+'+str(target.year)+r'\b',header,re.I):continue
                    if len(numerator)<=col or len(denominator)<=col:continue
                    n=_millions(numerator[col]);d=_millions(denominator[col]);value=Decimal(str(ev))
                    if n is None or d is None or n>=0 or value>=0 or not _rounded_ratio_interval(n,d,value):continue
                    q.setdefault((kind,target),set()).add(value)
        if set(q)!={(kind,t) for kind in ('Q','FY') for t in (end,prior)} or any(len(s)!=1 for s in q.values()):continue
        q={k:next(iter(s)) for k,s in q.items()}
        if any(q[('FY',d)]!=annual_values[d] for d in (end,prior)):continue
        found.append(q)
    if len(found)!=1:return None
    return found[0][('Q',end)],found[0][('Q',prior)],'direct reported basic-and-diluted common-stock loss EPS; attributable loss and weighted shares interval consistency checked'

def _reported_decimal(v):
    s=v.strip().replace(',','').replace('$','').strip()
    if re.fullmatch(r'\(\d+(?:\.\d+)?\)',s):s='-'+s[1:-1]
    if not re.fullmatch(r'-?\d+(?:\.\d+)?',s):return None
    return Decimal(s)

def _ratio_precision(n,d,e):
    if d<=0:return False
    a=Decimal(10)**n.as_tuple().exponent/2
    b=Decimal(10)**d.as_tuple().exponent/2
    if d-b<=0:return False
    vals=[(n+i*a)/(d+j*b) for i in (-1,1) for j in (-1,1)]
    z=Decimal(10)**e.as_tuple().exponent/2
    return min(vals)<=e+z and max(vals)>=e-z

def _profit_diluted_table(exhibit,end,prior,annual_values):
    # Positive earnings table explicitly maps footnoted profit to common
    # shareholders and diluted EPS to stock-comp treasury method. The
    # evidence establishes issuer common EPS, never a guessed selected class.
    t=text(exhibit)
    if not t or not re.search(r'\b(?:millions of dollars, except per share data|in millions, except per share data|millions of dollars except per share data|dollars in millions except per share data)\b',t,re.I):
        # Actual issuer statement header may put "except per share data"
        # after explanatory page breaks; exact phrase variants only.
        if not t or not re.search(r'\bMillions of dollars, except per share data\b',t,re.I):return None
    p=Tables()
    try:p.feed(exhibit.decode('utf-8','strict'))
    except (UnicodeError,ValueError):return None
    found=[]
    for tab in p.tables:
        labels=[next((v for v,_ in row if v),'') for row in tab]
        rows=[(i,re.fullmatch(r'Profit per common share\s*[–—-]\s*diluted\s+(\d+)',v,re.I)) for i,v in enumerate(labels)]
        hits=[(i,m) for i,m in rows if m]
        if len(hits)!=1:continue
        i,m=hits[0];foot2=m[1]
        if not re.search(r'\b'+re.escape(foot2)+r'\s+Diluted by assumed exercise of stock-based compensation awards using the treasury stock method\.',t,re.I):continue
        nrows=[(j,re.fullmatch(r'Profit\s+(\d+)',v,re.I)) for j,v in enumerate(labels[:i])]
        nrows=[(j,m) for j,m in nrows if m]
        if len(nrows)!=1:continue
        n,match=nrows[0];foot1=match[1]
        if not re.search(r'\b'+re.escape(foot1)+r'\s+Profit attributable to common shareholders\.',t,re.I):continue
        den=[j for j,v in enumerate(labels) if re.fullmatch(r'[–—-]\s*Diluted\s+'+re.escape(foot2),v,re.I)]
        if len(den)!=1 or not i<den[0]<=i+6 or not any('Weighted-average common shares outstanding (millions)'==v for v in labels[i:den[0]]):continue
        grid=[expand(r) for r in tab];q={}
        for col,v in enumerate(grid[i]):
            e=_reported_decimal(v)
            if e is None or e<=0 or e.as_tuple().exponent>=0:continue
            if col>=len(grid[n]) or col>=len(grid[den[0]]):continue
            a,b=_reported_decimal(grid[n][col]),_reported_decimal(grid[den[0]][col])
            if a is None or b is None or not _ratio_precision(a,b,e):continue
            h=' '.join(r[col] for r in grid[:min(i,5)] if col<len(r))
            for d in (end,prior):
                for kind,phrase in [('Q','Three Months Ended'),('FY','Twelve Months Ended')]:
                    if re.search(re.escape(phrase+' '+d.strftime('%B')+' '+str(d.day))+r',?\s+'+str(d.year)+r'\b',h,re.I):
                        q.setdefault((kind,d),set()).add(e)
        if set(q)!={(kind,d) for kind in ('Q','FY') for d in (end,prior)} or any(len(v)!=1 for v in q.values()):continue
        q={k:next(iter(v)) for k,v in q.items()}
        if any(q[('FY',d)]!=annual_values[d] for d in (end,prior)):continue
        found.append(q)
    if len(found)!=1:return None
    return found[0][('Q',end)],found[0][('Q',prior)],'direct common-share diluted profit EPS, explicit common-shareholder and dilution footnotes, rounded numerator/share consistency checked'

def _reported_eps_lps_table(primary,exhibit,end,prior,annual_values,issuer_name):
    """Explicit U.S. GAAP reported EPS/LPS footnote and independent same
    diluted statement row. Fiscal calendar Q4 only when primary confirms
    exact fourth-quarter year; no inference for irregular fiscal years."""
    if (end.month,end.day)!=(12,31) or (prior.month,prior.day)!=(12,31):return None
    a,b=text(primary),text(exhibit)
    if not a or not b or not re.search(r'\breporting .{1,100}?financial results for the fourth quarter of '+str(end.year)+r'\b',a,re.I):return None
    from foreign_discovery import _namekey
    key=_namekey(issuer_name)
    if not key:return None
    definitions=list(re.finditer(r'\((\d+)\)\s+Revenues is defined as revenues in accordance with U\.S\. GAAP\..{0,350}?Reported diluted EPS and reported diluted LPS are defined as diluted EPS or LPS attributable to (.{1,100}?) common shareholders in accordance with U\.S\. GAAP\.',b,re.I))
    definitions=[m for m in definitions if _namekey(m[2])==key]
    if len(definitions)!=1:return None
    foot=definitions[0][1]
    p=Tables()
    try:p.feed(exhibit.decode('utf-8','strict'))
    except (ValueError,UnicodeError):return None
    def row_values(grid,i):
        result={}
        for col,v in enumerate(grid[i]):
            e=parse_number(v)
            if e is None:continue
            h=' '.join(g[col] for g in grid[:min(i,5)] if col<len(g))
            for target in (end,prior):
                for kind,phrase in [('Q','Fourth-Quarter'),('FY','Full-Year')]:
                    if re.search(re.escape(phrase)+r'\s+'+str(target.year)+r'\b',h,re.I):
                        result.setdefault((kind,target),set()).add(e)
        if set(result)!={(kind,d) for kind in ('Q','FY') for d in (end,prior)} or any(len(v)!=1 for v in result.values()):return None
        return {k:next(iter(v)) for k,v in result.items()}
    headline=[];statement=[]
    for table in p.tables:
        grid=[expand(r) for r in table];labels=[next((v for v,_ in r if v),'') for r in table]
        for i,label in enumerate(labels):
            if re.fullmatch(r'Reported\('+re.escape(foot)+r'\) Diluted EPS/\(LPS\)',label,re.I):
                row=row_values(grid,i)
                if row:headline.append(row)
            if re.fullmatch(r'Earnings/\(loss\) per common share[–—-]+diluted:',label,re.I):
                for j in range(i+1,min(i+5,len(labels))):
                    m=re.fullmatch(r'Net income/\(loss\) attributable to (.{1,100}?) common shareholders',labels[j],re.I)
                    if m and _namekey(m[1])==key:
                        row=row_values(grid,j)
                        if row:statement.append(row)
    if len(headline)!=1 or len(statement)!=1 or headline[0]!=statement[0]:return None
    values=headline[0]
    if any(Decimal(str(values[('FY',e)]))!=annual_values[e] for e in (end,prior)):return None
    return Decimal(str(values[('Q',end)])),Decimal(str(values[('Q',prior)])),'explicit U.S. GAAP reported diluted EPS/LPS definition and matching diluted common-share statement row'

def _dual_period_common_diluted_table(exhibit,end,prior,annual_values,issuer_name,*,_parsed=None):
    """Direct GAAP common diluted statement rows, same exact quarter/FY columns.

    Accept only explicitly diluted common-share EPS, not generic reported
    basic EPS or adjusted/continuing-only measures. The original annual EPS
    pair must agree exactly with the same exhibit's fully dated FY columns.
    Values are directly disclosed, never reconstructed from shares.
    """
    if not isinstance(exhibit,bytes) or not exhibit or len(exhibit)>12_000_000:return None
    from reported_quarter_financials import ContextTables,company_tokens,FORBID
    p=_parsed
    if not isinstance(p,ContextTables):
        p=ContextTables()
        try:p.feed(exhibit.decode('utf-8','strict'))
        except (UnicodeError,ValueError):return None
    issuer=company_tokens(issuer_name)
    if not issuer:return None
    title=re.compile(r'\b(?:condensed\s+)?consolidated\s+(?:statements?\s+of\s+(?:operations|earnings|income)|earnings information)\b',re.I)
    wanted={(k,d) for k in ('Q','FY') for d in (end,prior)}
    found=[]
    def label(s):
        return ' '.join(s.strip().lower().replace('–','-').replace('—','-').split())
    def is_basic(s):return re.fullmatch(r'(?:-\s*)?basic',s) is not None
    def common_parent(s):
        # Explicit common-share parent heading, optional printed footnote.
        return bool(re.fullmatch(r'(?:net )?(?:earnings|income|profit)(?:\s*\(loss\))? per common share\s*:?(?:\s*\(\d+\))?|per share of common stock\s*:?',s))
    def common_numerator(s):
        return bool(re.fullmatch(r'net (?:earnings|income)(?:\s*/?\s*\(loss\))? attributable to .{1,100} common (?:shareholders|stockholders)',s))
    def diluted_explicit(s):
        return bool(re.fullmatch(r'diluted (?:net )?(?:earnings|income|profit)(?:\s*/?\s*\(loss\))? per (?:common )?share(?:\s*\(\d+\))?',s))
    for j,tab in enumerate(p.tables):
        if not tab:continue
        labels=[label(next((v for v,_ in r if v.strip()),'')) for r in tab]
        header=' '.join(v for r in tab[:min(6,len(tab))] for v,_ in r)
        external=p.contexts[j] if j<len(p.contexts) else ''
        preceding=' '.join(v for r in p.tables[j-1] for v,_ in r if v) if j else ''
        # Exact immediate issuer title, optional "and subsidiaries" and
        # narrow statement-scale parenthetical. Do not accept an issuer
        # mention anywhere in a preceding narrative or acquired-company title.
        def identity_tokens(prefix):
            # Remove only complete standard financial-statement scale or
            # unaudited descriptors, never arbitrary parenthetical text.
            prefix=re.sub(r'\s*\(unaudited\)\s*$', '',prefix.strip(),flags=re.I)
            prefix=re.sub(r'\s*\((?:amounts in (?:millions|thousands)|(?:millions|thousands) of dollars)\s*,?\s*except per[- ]share (?:amounts|data)\)\s*$', '',prefix,flags=re.I)
            tokens=company_tokens(prefix)
            if tokens and tokens[0].isdigit():tokens=tokens[1:]
            return tokens
        def immediate(prefix):
            return identity_tokens(prefix) in (issuer,issuer+['subsidiaries'])
        table_titles=list(title.finditer(header));outside_titles=list(title.finditer(external))
        verified_title=False
        if len(table_titles)==1:
            match=table_titles[0]
            verified_title=immediate(header[:match.start()])
            # Some complete statements use a short, separate issuer-only
            # financial review attachment heading immediately before a
            # table whose title has no textual prefix (e.g. SEC attachment).
            if not verified_title and not header[:match.start()].strip() and len(preceding)<=260:
                tokens=identity_tokens(preceding)
                verified_title=(len(tokens)==len(issuer)+4 and tokens[:len(issuer)]==issuer and
                                tokens[len(issuer):len(issuer)+3]==['financial','review','attachment'] and tokens[-1].isdigit())
        elif not table_titles and len(outside_titles)==1:
            match=outside_titles[0];verified_title=immediate(external[:match.start()]) and not FORBID.search(external[match.start():])
        if not verified_title or FORBID.search(header) or any(FORBID.search(v) for v in labels):continue
        # Full consolidated income statement, not a segment/financial
        # summary or isolated EPS reconciliation.
        if not all(any(re.search(rx,v,re.I) for v in labels) for rx in
                   (r'\b(?:revenues?|net sales)\b',r'\b(?:operating|costs and expenses|cost of)\b',
                    r'\bincome tax(?:es)?\b',r'\bnet (?:earnings|income)\b')):continue
        grid=[expand(r) for r in tab]
        for i,s in enumerate(labels):
            prev=labels[max(0,i-6):i]
            if diluted_explicit(s):
                # A plain "per share" row must be scoped by the nearby direct
                # reported common-shareholder numerator. No issuer names
                # or specific amounts are inferred.
                if 'per common share' not in s and not any(common_numerator(x) for x in prev):continue
                if not any(re.fullmatch(r'basic (?:net )?(?:earnings|income|profit)(?:\s*/?\s*\(loss\))? per (?:common )?share(?:\s*\(\d+\))?',x) for x in prev):continue
            elif re.fullmatch(r'(?:-\s*)?diluted',s):
                if not prev or not is_basic(prev[-1]) or not any(common_parent(x) for x in prev[-4:-1]):continue
            else:continue
            vals={}
            for col,raw in enumerate(grid[i]):
                eps=parse_number(raw)
                if eps is None:continue
                h=' '.join(r[col] for r in grid[:min(i,6)] if col<len(r))
                hits=[]
                for d in (end,prior):
                    date_rx=re.escape(d.strftime('%B')+' '+str(d.day))+r',?\s+'+str(d.year)+r'\b'
                    for kind,phrase in (('Q',r'(?:three months|quarter) ended'),('FY',r'(?:fiscal year|years?|twelve months) ended')):
                        if re.search(r'\b'+phrase+r'\s+'+date_rx,h,re.I):hits.append((kind,d))
                # Every published numeric EPS cell must map to a single
                # explicit quarter or annual date, no extra periods.
                if len(hits)!=1:vals={};break
                vals.setdefault(hits[0],set()).add(Decimal(str(eps)))
            if set(vals)!=wanted or any(len(v)!=1 for v in vals.values()):continue
            selected={k:next(iter(v)) for k,v in vals.items()}
            if any(selected[('FY',d)]!=annual_values[d] for d in (end,prior)):continue
            found.append((selected[('Q',end)],selected[('Q',prior)],'direct common-share diluted statement row, exact quarter and fiscal-year date columns, same-source annual EPS cross-check'))
    return found[0] if len(found)==1 else None

def prove_q4(*,primary,exhibit,submissions,companyfacts,cik,ticker,end,prior,asof,accession,primary_name,exhibit_url):
    metadata=_identity(primary,exhibit,submissions,companyfacts,cik,ticker,end,prior,asof,accession,primary_name,exhibit_url)
    if not metadata:return None
    annual,annual_values,filed=metadata
    p1=_flat_summary(primary,exhibit,end,prior,annual_values)
    p2=_joint_loss_table(exhibit,end,prior,annual_values)
    found=[x for x in (p1,p2,_profit_diluted_table(exhibit,end,prior,annual_values),_reported_eps_lps_table(primary,exhibit,end,prior,annual_values,submissions.get('name'))) if x]
    if not found:
        direct=_dual_period_common_diluted_table(exhibit,end,prior,annual_values,submissions.get('name'))
        if direct:found=[direct]
    if len(found)!=1:return None
    q,p,method=found[0]
    return {'status':'review-only','ticker':ticker,'issuerCik':cik,'basis':'issuer-reported common-stock diluted EPS; selected class not independently established',
            'currency':'USD/share','current':{'end':end.isoformat(),'eps':float(q),'annualCrossCheck':float(annual_values[end])},
            'prior':{'end':prior.isoformat(),'eps':float(p),'annualCrossCheck':float(annual_values[prior])},
            'method':method,'filed':filed.isoformat(),'source':exhibit_url,'annualAccession':annual[2],
            'primarySource':f'https://www.sec.gov/Archives/edgar/data/{cik}/{accession.replace("-","")}/{primary_name}',
            'sha256':{'primary':hashlib.sha256(primary).hexdigest(),'exhibit':hashlib.sha256(exhibit).hexdigest()},
            'limits':'Historical disclosed EPS and comparative as presented together in the same release; prior comparative may be restated. Not TTM or share-class/ADR price-basis proof; later source changes or splits not assumed.'}

def compact_annual_pair(core,submissions,*,cik,ticker,end,asof):
    """Verify the existing compact core annual EPS/provenance cache only.
    No raw CompanyFacts retained and no additional filings fetched."""
    if not isinstance(core,dict) or core.get('ticker')!=ticker or core.get('identityVerified') is not True or core.get('partial') is not False or core.get('profile',{}).get('accountingStandard')=='IFRS':return None
    if not isinstance(submissions,dict) or str(submissions.get('cik','')).lstrip('0')!=str(cik) or ticker not in submissions.get('tickers',[]):return None
    annual=latest_annual(submissions,cik,asof)
    if not annual or annual[0]!=end:return None
    rows=core.get('annual')
    if not isinstance(rows,list):return None
    periods={}
    for row in rows:
        if not isinstance(row,dict):continue
        e=day(row.get('end'));v=row.get('dilutedEps')
        if not e or type(v) not in (float,int) or not Decimal(str(v)).is_finite():continue
        if e!=end and not 350<=(end-e).days<=380:continue
        provenance=row.get('provenance',{}).get('dilutedEps',{})
        facts=provenance.get('facts')
        if provenance.get('method')!='reported' or not isinstance(facts,list) or len(facts)!=1:continue
        f=facts[0];s=day(f.get('start'))
        if f.get('tag')!='EarningsPerShareDiluted' or f.get('form')!='10-K' or f.get('accession')!=annual[2] or f.get('filed')!=annual[1].isoformat() or f.get('end')!=e.isoformat() or not s or not 350<=(e-s).days+1<=380:continue
        if f.get('url')!=f'https://www.sec.gov/Archives/edgar/data/{cik}/{annual[2].replace("-","")}/{annual[2]}-index.htm':continue
        periods.setdefault(e,[]).append(Decimal(str(v)))
    prior=[e for e in periods if e!=end]
    if len(prior)!=1 or end not in periods or any(len(v)!=1 for v in periods.values()):return None
    # Existing popup only recovers a missing field on already verified
    # quarterly periods. Do not create a quarter, fill an existing EPS, or
    # initiate a new request because an annual comparator exists.
    quarterly=core.get('quarterly')
    if not isinstance(quarterly,list):return None
    for e in (end,prior[0]):
        matched=[r for r in quarterly if isinstance(r,dict) and r.get('end')==e.isoformat()]
        if len(matched)!=1 or 'dilutedEps' not in matched[0] or matched[0]['dilutedEps'] is not None:return None
    return annual,prior[0],{k:v[0] for k,v in periods.items()}

def prove_loaded_q4(*,primary,exhibit,submissions,core,cik,ticker,end,asof,accession,primary_name,exhibit_url,_primary_anchors=None,_exhibit_tables=None):
    """Called only after ordinary Q4 parser failed on already loaded bytes."""
    meta=compact_annual_pair(core,submissions,cik=cik,ticker=ticker,end=end,asof=asof)
    if not meta:return None
    annual,prior,values=meta
    if not match_primary_cik(primary,cik) or (official_exhibit_url(primary,cik,accession,primary_name,_parsed=_primary_anchors) or official_exhibit99_url(primary,cik,accession,primary_name,_parsed=_primary_anchors))!=exhibit_url:return None
    eligible=relevant_earnings(submissions,annual,asof)
    selected=[r for r in eligible if r[2]==accession and r[3]==primary_name]
    if len(selected)!=1 or any(amendment_warnings(submissions,annual,eligible,asof)):return None
    found=[x for x in (_flat_summary(primary,exhibit,end,prior,values),_joint_loss_table(exhibit,end,prior,values),_profit_diluted_table(exhibit,end,prior,values),_reported_eps_lps_table(primary,exhibit,end,prior,values,submissions.get('name'))) if x]
    if not found:
        direct=_dual_period_common_diluted_table(exhibit,end,prior,values,submissions.get('name'),_parsed=_exhibit_tables)
        if direct:found=[direct]
    if len(found)!=1:return None
    current,previous,method=found[0]
    filed=selected[0][1].isoformat()
    return {'ticker':ticker,'end':end.isoformat(),'value':float(current),'method':'reported_earnings_exhibit_common_basis',
            'displayScope':'Issuer-reported common-stock diluted EPS; selected security class not independently established. Same-exhibit comparative may reflect recast.',
            'currency':'USD/share','url':exhibit_url,'filed':filed,'accession':accession,'annualAccession':annual[2],'issuerCik':cik,
            'primaryUrl':f'https://www.sec.gov/Archives/edgar/data/{cik}/{accession.replace("-","")}/{primary_name}',
            'proofMethod':method,'annualCrossCheck':{'current':float(values[end]),'prior':float(values[prior]),'annualAccession':annual[2]},
            'priorComparable':{'end':prior.isoformat(),'value':float(previous),'method':'same_reported_earnings_exhibit','url':exhibit_url,'filed':filed,'accession':accession,
                               'basis':'same-release historical comparative; may be recast'},
            'reviewOnlyNoValuation':True}

def cached_proof_valid(proof,core,submissions,*,cik,ticker,end,asof):
    if not isinstance(proof,dict) or proof.get('ticker')!=ticker or proof.get('issuerCik')!=cik or proof.get('method')!='reported_earnings_exhibit_common_basis' or proof.get('reviewOnlyNoValuation') is not True:return False
    pair=compact_annual_pair(core,submissions,cik=cik,ticker=ticker,end=end,asof=asof)
    if not pair:return False
    annual,prior,values=pair
    return proof.get('end')==end.isoformat() and proof.get('priorComparable',{}).get('end')==prior.isoformat() and proof.get('annualCrossCheck')=={'current':float(values[end]),'prior':float(values[prior]),'annualAccession':annual[2]}
