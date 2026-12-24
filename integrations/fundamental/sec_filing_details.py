"""Owner-review independent optional filing endpoint; no market engine or AI calls."""
import datetime as dt
import os
import re
import time
import urllib.request
import xml.etree.ElementTree as ET
from filing_extract import extract_segments, extract_form4, segment_structure, parse_xbrl, _issuer_context, _parse, _local
from beneficial_extract import extract_beneficial, registered_security_scope, title_relation
from latest_statement_evidence import _prepare_latest_scope, _extract_latest_statement_prepared
from latest_health_evidence import _extract_latest_health_prepared
from recognized_borrowing_evidence import extract_recognized_borrowing_evidence
from period_debt_evidence import extract_period_debt_evidence
from cash_reconciliation_evidence import extract_cash_reconciliation
from sector_balance_evidence import extract_sector_balance,enrich_bank_deposits
from cash_note_evidence import extract_cash_note
from parent_equity_evidence import extract_parent_equity,extract_cash_note_debt
from balance_scope_evidence import prepare_balance_scope,finish_balance_scope
from sector_statement_evidence import prepare_sector_statement,finish_sector_statement
from longterm_carrying_evidence import extract_longterm_carrying
from financial_health_evidence import extract_financial_health_evidence
from html.parser import HTMLParser

_ACC=re.compile(r'^\d{10}-\d{2}-\d{6}$')
_DOC=re.compile(r'^[A-Za-z0-9_.-]+$')
_X='http://www.w3.org/1999/xlink'
_LANG='{http://www.w3.org/XML/1998/namespace}lang'
def x(n,key): return n.get('{'+_X+'}'+key,'')
def valid_date(value):
    try: return dt.date.fromisoformat(value)
    except (TypeError,ValueError): return None

def parse_labels(raw,*,_root=None):
    """English label-linkbase extraction using exact concept IDs.
    Avoid guessed names or arbitrary preferred label selection."""
    root=_parse(raw) if _root is None else _root
    result={}
    for link in root.iter():
        if link.tag!='{http://www.xbrl.org/2003/linkbase}labelLink': continue
        locs={}
        for n in link:
            if n.tag=='{http://www.xbrl.org/2003/linkbase}loc' and '#' in x(n,'href'):
                locs.setdefault(x(n,'label'),set()).add(x(n,'href').rsplit('#',1)[-1])
        loc={k:next(iter(v)) for k,v in locs.items() if len(v)==1}
        label={}
        for n in link:
            if n.tag!='{http://www.xbrl.org/2003/linkbase}label' or n.get(_LANG,'').lower() not in ('en','en-us'): continue
            role=x(n,'role').rsplit('/',1)[-1]
            if role not in ('label','terseLabel','documentation'): continue
            name=' '.join(''.join(n.itertext()).split())
            name=re.sub(r'\s*\[Member\]\s*$','',name,flags=re.I)
            if name and len(name)<=180:
                label.setdefault(x(n,'label'),[]).append((role,name))
        for n in link:
            if n.tag!='{http://www.xbrl.org/2003/linkbase}labelArc': continue
            member=loc.get(x(n,'from'))
            if not member or '_' not in member: continue
            prefix,local=member.split('_',1)
            if not local.endswith('Member') and local not in ('RevenueNotFromContractWithCustomer','InterestIncomeExpenseNetFullTaxEquivalentBasisAfterTax','RevenuesNetOfInterestExpenseFullTaxEquivalentBasis','RevenueForReportableSegments'): continue
            for role,name in label.get(x(n,'to'),[]):
                result.setdefault(prefix+':'+local,{}).setdefault(role,set()).add(name)
    labels={}
    for member,roles in result.items():
        if member.rsplit(':',1)[-1] in ('InterestIncomeExpenseNetFullTaxEquivalentBasisAfterTax','RevenuesNetOfInterestExpenseFullTaxEquivalentBasis','RevenueForReportableSegments'):
            names=roles.get('label',set())
            docs=roles.get('documentation',set())
            if len(names)==1 and len(docs)==1: labels[member]=next(iter(names))+' | '+next(iter(docs))
        else:
            names=roles.get('terseLabel',roles.get('label',set()))
            if len(names)==1: labels[member]=next(iter(names))
    return labels

def quarter_start(instance,report_date,issuer_cik,*,annual=False,_root=None):
    """Select the only 70–110-day exact revenue duration ending on the filing report date."""
    root=_root if _root is not None else _parse(instance); end=valid_date(report_date)
    if not end: return None
    ids={}
    for c in root:
        if c.tag!='{http://www.xbrl.org/2003/instance}context' or not _issuer_context(c,issuer_cik): continue
        sub={_local(n.tag):(n.text or '').strip() for n in c.iter()}
        if any(_local(n.tag) in ('explicitMember','typedMember') for n in c.iter()): continue
        start=valid_date(sub.get('startDate'))
        low,high=(350,380) if annual else (70,110)
        if start and sub.get('endDate')==report_date and low<=(end-start).days+1<=high:
            ids[c.get('id')]=start.isoformat()
    starts={ids[n.get('contextRef')] for n in root if _local(n.tag) in
            ('Revenues','RevenueFromContractWithCustomerExcludingAssessedTax','SalesRevenueNet','RevenuesNetOfInterestExpense','RegulatedAndUnregulatedOperatingRevenue','RevenueForReportableSegments','RevenuesNetOfInterestExpenseFullTaxEquivalentBasis') and re.match(r'^\{https?://fasb\.org/us-gaap/\d{4}\}',n.tag) and n.get('contextRef') in ids}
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
                    'items':items.get(accession,''),'doc':basename,'primaryDocument':document if re.fullmatch(r'(?:(?:xslF345X[0-9]+|xslSCHEDULE_13[DG]_X[0-9]+)/)?[A-Za-z0-9_.-]+',document) else basename,'base':f'/Archives/edgar/data/{int(cik)}/{accession.replace("-","")}/',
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
    original_raw=raw if isinstance(raw,bytes) else None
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
    # Match the explicit "On [release date]," clause, preserving issuer abbreviations.
    for dm in date_pattern.finditer(visible):
        sentence=visible[max(dm.start()-3,0):dm.end()+360]
        if not re.match(r'On\s+',sentence,re.I): continue
        # Stop after the explicit completed release action and period. No filing
        # acceptance or call-time assumption. Present-tense issuing a release
        # is accepted only with explicit contemporaneous published exhibit.
        action=re.search(r'\b(?:issued|released|published|announced|reported)\b.{0,140}\b(?:financial results|earnings results|operating results|sales and earnings|results of operations|quarterly results|results for the (?:quarter|three|nine|year)|(?:first|second|third|fourth) quarter (?:\d{4} )?(?:results|net income))\b',sentence,re.I)
        progressive=re.search(r'\bis issuing a press release\b.{0,120}\bfinancial results\b',sentence,re.I)
        match=action or progressive
        if not match or uncertain.search(sentence[:match.end()]): continue
        if progressive and not re.search(r'press release is furnished as Exhibit 99\.1',visible,re.I): continue
        if action and re.search(r'quarter (?:\d{4} )?net income',action.group(),re.I) and not re.search(r'earnings release.{0,80}attached.{0,50}Exhibit 99\.1',visible,re.I):continue
        candidates.append(sentence[:match.end()][:300])
    if not candidates:
        # Some Item 2.02 forms attest to furnishing an already-dated news
        # release rather than beginning with "On [date]". Require explicit
        # earnings-results phrase and included exhibit in the same clause.
        for dm in date_pattern.finditer(visible):
            clause=visible[max(0,dm.start()-95):dm.end()+170]
            if re.search(r'\b(?:hereby furnishes|furnishes)\b.{0,100}\b(?:news|press|earnings) release,? dated\b',clause,re.I) and re.search(r'announcing (?:first|second|third|fourth) quarter (?:\d{4} )?results',clause,re.I) and re.search(r'included as Exhibit 99\.1',clause,re.I) and not uncertain.search(clause):
                candidates.append(clause);break
    if not candidates:
        # Narrow issuer-attested completed releases from the actual Item 2.02
        # body only. Date must match reportDate; neither metadata alone nor a
        # nearby investor call qualifies. Reluctant bounded clauses avoid
        # swallowing later net-income/call statements.
        body=re.search(r'\bItem\s+2\.02\.?\s+Results of Operations and Financial Condition\.?\s+(.{1,1800}?)(?:\bItem\s+(?:[3-9]\.\d{2})\b|\bSECTION\s+9\b|$)',visible,re.I)
        if not body:
            body=re.search(r'\bResults of Operations and Financial Condition\.?\s+(.{1,1800}?)(?:\bItem\s+(?:[3-9]\.\d{2})\b|\bSECTION\s+9\b|$)',visible,re.I)
        if body:
            section=body.group(1).strip()
            date=r'(?:'+re.escape(date_text)+'|'+re.escape(row['reportDate'])+r')'
            # Submission metadata can describe a multi-item event preceding the
            # earnings release; do not infer a later date from body text.
            on=r'^On\s+'+date+r'\s*,\s*'
            actual_patterns=[
                on+r'.{1,150}?\bannounced financial results for the (?:first|second|third|fourth) quarter\b',
                on+r'.{1,150}?\bissued a press release announcing the Company[’\x27]s earnings for the (?:first|second|third|fourth) quarter\b',
                on+r'.{1,150}?\bposted on its website a news release announcing (?:first|second|third|fourth) quarter financial results\b',
                r'^Attached as Exhibit 99\.1 is a copy of a press release of .{1,150}?,\s*dated\s+'+date+r'\s*,\s*reporting (?:the )?[Cc]ompany[’\x27]s financial results for the (?:first|second|third|fourth) quarter\b',
            ]
            for index,pattern in enumerate(actual_patterns):
                match=re.search(pattern,section,re.I)
                if not match or uncertain.search(match.group()):continue
                if index<3 and not re.search(r'(?:press|news) release.{0,300}?(?:attached.{0,70}?Exhibit 99(?:\.1)?\b|furnished.{0,80}?exhibit to this Form 8-K\b)',section,re.I):continue
                candidates.append(match.group());break
    if not candidates:
        # A multi-item 8-K report date may be an earlier triggering event.
        # Only the exact filed date, explicitly stated as a completed release
        # in the Item 2.02 body, can replace that metadata date. Require exact
        # issuer CIK and one attached same-accession release exhibit.
        filed_day=valid_date(row.get('date'))
        if original_raw is None or row.get('form')!='8-K' or not filed_day or not day<filed_day<asof or (filed_day-day).days>7:return None
        import re as _re
        from reported_q4_eps import match_primary_cik
        from exhibit_discovery import official_exhibit_url
        bm=_re.fullmatch(r'/Archives/edgar/data/(\d+)/(\d{18})/',row.get('base',''))
        acc=row.get('accession');primary=row.get('primaryDocument')
        if not bm or not isinstance(acc,str) or acc.replace('-','')!=bm[2] or not isinstance(primary,str) or not match_primary_cik(original_raw,int(bm[1])):return None
        exhibit=official_exhibit_url(original_raw,int(bm[1]),acc,primary)
        if not exhibit:return None
        body=re.search(r'\bItem\s+2\.02\.?\s*(?:[-–—]\s*)?Results of Operations and Financial Condition\.?\s+(.{1,1800}?)(?:\bItem\s+(?:[3-9]\.\d{2})\b|\bSECTION\s+9\b|$)',visible,re.I)
        if not body:return None
        section=body.group(1).strip()
        dtext=filed_day.strftime('%B')+' '+str(filed_day.day)+', '+str(filed_day.year)
        prefix=r'^On\s+'+re.escape(dtext)+r'\s*,\s*'
        # A future conference call must not be mistaken for a future release.
        # Accept that specific conjunction only following completed issuance.
        fiscal_date=r'\s+([A-Za-z]+\s+\d{1,2},\s+\d{4})\b'
        patterns=[
            prefix+r'.{1,130}?\bissued a press release(?: and will hold a conference call)? (?:regarding|announcing|reporting) (?:its|the Company[’\x27]s) financial results for the quarter ended\b'+fiscal_date,
            prefix+r'.{1,130}?\bannounced (?:its|the Company[’\x27]s) financial results for the (?:first|second|third|fourth) quarter ended\b'+fiscal_date,
        ]
        matched=[]
        for pattern in patterns:
            m=re.search(pattern,section,re.I)
            if not m:continue
            # Strip only the exact permitted future-call phrase; all other
            # speculation, negation or scheduled-release wording fails.
            if uncertain.search(re.sub(r' and will hold a conference call','',m.group(),flags=re.I)):continue
            try:period=dt.datetime.strptime(m[1],'%B %d, %Y').date()
            except ValueError:continue
            if period>=filed_day:continue
            matched.append((m.group(),period.isoformat()))
        if len(set(matched))!=1:return None
        attached=re.search(r'\b(?:A copy of (?:the|this) press release|The full text of the press release issued in connection with the announcement)\s+is\s+(?:furnished|attached)\s+as Exhibit 99\.1\b',section,re.I)
        if not attached:return None
        return {'date':filed_day.isoformat(),'reportedEventDate':row['reportDate'],'filed':row['date'],'form':row['form'],'url':filing_url(row),
                'timingVerified':False,'fiscalPeriodEnd':matched[0][1],'evidence':matched[0][0][:300]+'; issuer states attached/furnished Exhibit 99.1.',
                'dateEvidenceBasis':'Explicit completed release in issuer Item 2.02 on filed date; earlier reportDate is separate. Same-accession exhibit link verified, no inferred release hour.',
                'exhibitUrl':exhibit}
    # Primary filing is not the exhibit. Use date only, never infer a release hour. Use date only, never infer a
    # trading-session label from conference calls or acceptance metadata.
    timing=None
    return ({'date':row['reportDate'],'filed':row['date'],'form':row['form'],'url':filing_url(row),
             'timingVerified':False,'evidence':candidates[0][:500],**(timing or {})})

class IndexVerifiedLabelAbsent(RuntimeError):
    """Offline/caller-provided same-accession directory witness, not HTTP 404."""

def verified_index_label_absent(raw,path):
    """Verify actual SEC directory listing shows exact label missing and same
    stem schema present. No fetch; live route does not auto-request an index."""
    import json
    if not isinstance(path,str) or not re.fullmatch(r'/Archives/edgar/data/\d+/\d{18}/[A-Za-z0-9_.-]+_lab\.xml',path):return False
    try:
        obj=json.loads(raw); directory=obj['directory']
        base,name=path.rsplit('/',1)
        if directory['name']!=base:return False
        items=directory['item']
        names=[i['name'] for i in items]
        if len(names)!=len(set(names)):return False
        return name not in names and name[:-8]+'.xsd' in names
    except (TypeError,KeyError,ValueError):return False

def _confirmed_label_missing(exc):
    # Only explicit not-found transport status qualifies; no fallback on
    # rate-limit, gate denial, timeouts, generic missing or parsing failures.
    return isinstance(exc,IndexVerifiedLabelAbsent) or getattr(exc,'code',None)==404 or getattr(exc,'http_status',None)==404 or str(exc)=='SEC HTTP 404.'

def _schema_label_path(parsed_instance,base,stem):
    refs=[n for n in parsed_instance if n.tag=='{http://www.xbrl.org/2003/linkbase}schemaRef']
    if len(refs)!=1:return None
    href=x(refs[0],'href')
    if href!=stem+'.xsd' or not _DOC.fullmatch(href):return None
    return base+href

def extract_details(submissions,ticker,cik,fetch_bytes,asof=None,*,include_beneficial=True):
    asof=asof or dt.datetime.now(dt.timezone.utc).date()
    out={'ticker':ticker,'source':'SEC EDGAR','asOf':str(asof),'identityVerified':None,'issuerSecurity':None,'filingFramework':None,'latestStatementEvidence':None,'latestHealthEvidence':None,'recognizedBorrowingEvidence':None,'segments':[],'segmentPeriod':None,'segmentReconciliation':[],'segmentStructure':None,'financialHealthEvidence':None,
         'insiders':[],'filings':[],'earningsEvents':[],'partial':False,'ownership':{'institutionalPct':None,'insiderPct':None,'holders':[],'beneficialHolders':[],'period':None},
         'limitations':['Institutional holdings/position changes require a separately verified holdings universe; issuer filings cannot establish aggregate institutional ownership.','Form 4 reports transactions, not aggregate insider ownership. Ownership metrics remain unavailable.']}
    # CIK alone is not sufficient after a merger/redomiciliation if SEC
    # explicitly lists a different trading symbol. Never splice successors.
    symbols=submissions.get('tickers')
    norm=lambda s:str(s).strip().upper().replace('.','-')
    if isinstance(symbols,list) and symbols:
        out['identityVerified']=norm(ticker) in {norm(s) for s in symbols}
    if out['identityVerified'] is False:
        out['limitations'].append('SEC submissions ticker differs from requested symbol; issuer history not combined.')
        return out
    if isinstance(symbols,list) and not symbols:
        out['identityVerified']=False
        out['limitations'].append('SEC submissions lists no current trading symbol; verify current ticker identity before displaying.')
        # For an archived/predecessor issuer, do not attach old financial
        # history to today's ticker even if independently supplied CIK matches.
        return out
    rows=filing_records(submissions,cik,asof)
    for f in ('10-K','10-Q','8-K','4','4/A','10-K/A','10-Q/A','8-K/A','20-F','40-F','6-K','20-F/A','40-F/A'):
        for row in [r for r in rows if r['form']==f][:3]:
            out['filings'].append({k:row[k] for k in ('form','date','description','reportDate')}|{'url':filing_url(row)})
    out['filings'].sort(key=lambda r:r['date'],reverse=True)
    # Latest reported financial quarter only, with displayed period provenance.
    latest=next((r for r in rows if r['form'] in ('10-Q','10-K','10-Q/A','10-K/A')),None)
    foreign=next((r for r in rows if r['form'] in ('20-F','40-F','20-F/A','40-F/A')),None)
    if latest:
        out['filingFramework']='10-K/10-Q'
    elif foreign:
        out['filingFramework']='20-F/40-F'
        # Existing cached submission metadata only; no network discovery.
        # Bound the choices, retain SEC filing date separate from reportDate;
        # user selects one original filing. No claim it contains earnings.
        if out['identityVerified'] is True:
            selections=[]
            for row in rows:
                if row.get('form')!='6-K' or not valid_date(row.get('reportDate')) or valid_date(row['reportDate'])>valid_date(row['date']) or not row['doc'].lower().endswith(('.htm','.html')):continue
                selections.append({'form':'6-K','date':row['date'],'reportDate':row['reportDate'],'url':filing_url(row)})
                if len(selections)>=80:break
            if selections:out['foreignQuarterSelections']=selections

        out['limitations'].append('Foreign annual filing/6-K metadata is available; the domestic segment and share-class parser does not verify foreign reporting currency or depositary-share conversion.')
    if latest:
        try:
            doc=latest['doc']
            if not doc.endswith('.htm'): raise ValueError('Unexpected filing document type')
            stem=doc[:-4]
            instance_path=latest['base']+stem+'_htm.xml'
            labels_path=latest['base']+stem+'_lab.xml'
            instance=fetch_bytes(instance_path)
            parsed_instance,instance_namespaces=parse_xbrl(instance)
            try:
                prepared=_prepare_latest_scope(instance,parsed_instance,instance_namespaces,submissions=submissions,ticker=ticker,cik=cik,latest=latest,source_url='https://www.sec.gov'+instance_path,asof=asof)
                if prepared is not None:
                    out['latestStatementEvidence']=_extract_latest_statement_prepared(instance,parsed_instance,prepared,submissions=submissions,cik=cik,latest=latest,source_url='https://www.sec.gov'+instance_path)
                    out['latestHealthEvidence']=_extract_latest_health_prepared(instance,parsed_instance,prepared,cik=cik,latest=latest,source_url='https://www.sec.gov'+instance_path)
                del prepared
            except (ValueError,TypeError,AttributeError,ArithmeticError):
                out['limitations'].append('Exact latest quarter proof unavailable; no estimate substituted.')
            try:
                out['recognizedBorrowingEvidence']=extract_recognized_borrowing_evidence(instance,parsed_instance,instance_namespaces,submissions=submissions,ticker=ticker,cik=cik,latest=latest,source_url='https://www.sec.gov'+instance_path,asof=asof)
            except (ValueError,TypeError,AttributeError,ArithmeticError):
                # Optional evidence must never block the existing filing sections.
                pass


            try:
                proof=extract_period_debt_evidence(instance,parsed_instance,instance_namespaces,submissions=submissions,ticker=ticker,cik=cik,latest=latest,source_url='https://www.sec.gov'+instance_path,asof=asof)
                if proof:out['periodDebtEvidence']=proof
            except (ValueError,TypeError,AttributeError,ArithmeticError):
                pass

            try:
                proof=extract_cash_reconciliation(instance,parsed_instance,instance_namespaces,submissions=submissions,ticker=ticker,cik=cik,latest=latest,source_url='https://www.sec.gov'+instance_path,asof=asof)
                if proof:out['cashReconciliationEvidence']=proof
            except (ValueError,TypeError,AttributeError,ArithmeticError):
                pass
            try:
                proof=extract_longterm_carrying(instance,parsed_instance,instance_namespaces,submissions=submissions,ticker=ticker,cik=cik,latest=latest,source_url='https://www.sec.gov'+instance_path,asof=asof)
                if proof:out['longTermCarryingEvidence']=proof
            except (ValueError,TypeError,AttributeError,ArithmeticError):
                pass
            for key,helper in (('sectorBalanceEvidence',extract_sector_balance),('cashNoteEvidence',extract_cash_note)):
                try:
                    proof=helper(instance,parsed_instance,instance_namespaces,submissions=submissions,ticker=ticker,cik=cik,latest=latest,source_url='https://www.sec.gov'+instance_path,asof=asof)
                    if proof:out[key]=proof
                except (ValueError,TypeError,AttributeError,ArithmeticError):
                    pass
            try:
                extra=dict(submissions=submissions,ticker=ticker,cik=cik,latest=latest,source_url='https://www.sec.gov'+instance_path,asof=asof)
                proof=extract_parent_equity(instance,parsed_instance,instance_namespaces,**extra)
                if proof:out['parentEquityEvidence']=proof
                proof=extract_cash_note_debt(instance,parsed_instance,instance_namespaces,cash_note=out.get('cashNoteEvidence'),latest_health=out.get('latestHealthEvidence'),**extra)
                if proof:out['cashNoteDebtEvidence']=proof
            except (ValueError,TypeError,AttributeError,ArithmeticError):pass
            out['issuerSecurity']=registered_security_scope(parsed_instance,issuer_cik=cik,ticker=ticker,
                source_url='https://www.sec.gov'+instance_path,filed=latest['date'],report_date=latest['reportDate'])
            # Separate selected-class annual source proof only for an already
            # loaded original annual filing; never alter generic annual EPS.
            if latest['form']=='10-K' and out.get('issuerSecurity') and re.match(r'Class [A-Z] Common Stock',out['issuerSecurity'].get('registeredTitle',''),re.I):
                from class_annual_q4 import extract_class_annual
                try:
                    proof=extract_class_annual(parsed_instance,instance_namespaces,submissions,cik=cik,ticker=ticker,latest=latest,source_url='https://www.sec.gov'+instance_path,asof=asof)
                    if proof:out['selectedClassAnnualEps']=proof
                except (ValueError,TypeError,AttributeError,ArithmeticError):
                    pass
            out['segmentStructure']=segment_structure(instance,end=latest['reportDate'],issuer_cik=cik,_root=parsed_instance)
            if out['segmentStructure']:
                out['segmentStructure'].update(filed=latest['date'],url=filing_url(latest))
            try:
                labels_raw=fetch_bytes(labels_path)
                label_source='filing label linkbase'
                label_root=None
            except (RuntimeError,urllib.error.HTTPError) as exc:
                if not _confirmed_label_missing(exc):raise
                schema_path=_schema_label_path(parsed_instance,latest['base'],stem)
                if schema_path is None:raise
                labels_raw=fetch_bytes(schema_path)
                label_root=_parse(labels_raw)
                if not any(n.tag=='{http://www.xbrl.org/2003/linkbase}labelLink' for n in label_root.iter()):
                    raise ValueError('Filing schema contains no embedded labels')
                labels_path=schema_path;label_source='same-accession schema embedded label linkbase (verified index absence)' if isinstance(exc,IndexVerifiedLabelAbsent) else 'same-accession schema embedded label linkbase'
            if label_root is None:label_root=_parse(labels_raw)
            if out.get('issuerSecurity') and not out.get('sectorBalanceEvidence'):
                try:
                    sector_prepared=prepare_sector_statement(instance,parsed_instance,instance_namespaces,labels_raw,label_root,'https://www.sec.gov'+labels_path,submissions=submissions,ticker=ticker,cik=cik,latest=latest,source_url='https://www.sec.gov'+instance_path,asof=asof)
                    if sector_prepared:
                        if sector_prepared.get('embeddedCalculation'):
                            sector_proof=finish_sector_statement(sector_prepared,instance_namespaces,labels_raw,'https://www.sec.gov'+labels_path,_embedded_root=label_root)
                        else:
                            sector_calc_path=latest['base']+stem+'_cal.xml'
                            sector_calc_raw=fetch_bytes(sector_calc_path)
                            sector_proof=finish_sector_statement(sector_prepared,instance_namespaces,sector_calc_raw,'https://www.sec.gov'+sector_calc_path)
                        if sector_proof:out['sectorStatementEvidence']=sector_proof
                except (RuntimeError,urllib.error.HTTPError,OSError,ValueError,TypeError,AttributeError,ArithmeticError,ET.ParseError):
                    pass

            try:
                prepared=prepare_balance_scope(instance,parsed_instance,instance_namespaces,labels_raw,label_root,'https://www.sec.gov'+labels_path,submissions=submissions,ticker=ticker,cik=cik,latest=latest,source_url='https://www.sec.gov'+instance_path,asof=asof)
                if prepared:
                    if prepared.get('embeddedCalculation'):
                        proof=finish_balance_scope(prepared,instance_namespaces,labels_raw,'https://www.sec.gov'+labels_path,_embedded_root=label_root)
                    else:
                        calc_path=latest['base']+stem+'_cal.xml'
                        calc_raw=fetch_bytes(calc_path)
                        proof=finish_balance_scope(prepared,instance_namespaces,calc_raw,'https://www.sec.gov'+calc_path)
                    if proof:out['balanceScopeEvidence']=proof
            except (RuntimeError,urllib.error.HTTPError,OSError,ValueError,TypeError,AttributeError,ArithmeticError,ET.ParseError):
                # An absent optional calculation source never blocks other
                # sections or triggers a retry.
                pass

            if out.get('sectorBalanceEvidence',{}).get('method')=='reported_bank_balance_components':
                try:
                    out['sectorBalanceEvidence']=enrich_bank_deposits(out['sectorBalanceEvidence'],parsed_instance,instance_namespaces,label_root,labels_raw,'https://www.sec.gov'+labels_path)
                except (ValueError,TypeError,AttributeError,ArithmeticError):
                    pass

            try:
                out['financialHealthEvidence']=extract_financial_health_evidence(instance,labels_raw,cik=cik,end=latest['reportDate'],
                    accession=latest['accession'],filed=latest['date'],instance_url='https://www.sec.gov'+instance_path,labels_url='https://www.sec.gov'+labels_path,
                    _parsed_instance=(parsed_instance,instance_namespaces),_label_root=label_root)
            except (RuntimeError,ValueError,OSError,TypeError,ET.ParseError):
                out['limitations'].append('Optional filing health evidence unavailable; no estimated debt substitute.')
            start=quarter_start(instance,latest['reportDate'],cik,_root=parsed_instance)
            labels=parse_labels(labels_raw,_root=label_root)
            del label_root  # avoid retaining the label tree during later segment/filing work
            result=extract_segments(instance,start=start,end=latest['reportDate'],reported_labels=labels,issuer_cik=cik,_root=parsed_instance,_namespaces=instance_namespaces)
            period_type='quarterly'
            if not result and latest['form'] in ('10-K','10-K/A'):
                start=quarter_start(instance,latest['reportDate'],cik,annual=True,_root=parsed_instance)
                result=extract_segments(instance,start=start,end=latest['reportDate'],reported_labels=labels,issuer_cik=cik,_root=parsed_instance,_namespaces=instance_namespaces)
                period_type='annual'
            if result:
                out.update(result)
                out['segmentPeriod'].update(filed=latest['date'],url=filing_url(latest),periodType=period_type,instanceUrl='https://www.sec.gov'+instance_path,labelSourceUrl='https://www.sec.gov'+labels_path,labelSource=label_source)
            else: out['limitations'].append('Latest period segment dimensions or reconciliation not verified.')
        except (RuntimeError,ValueError,OSError,TypeError,ET.ParseError):
            out['partial']=True
            out['limitations'].append('Latest filing segment data unavailable; no estimated substitute.')
    # Limit to 3 recent original forms, not an enumeration of insider trades.
    # An amendment may change only some rows; never merge unknown originals and amendments.
    forms=[r for r in rows if r['form']=='4'][:3]
    amendments=[r for r in rows if r['form']=='4/A']
    for row in forms:
        if any(a['date']>=row['date'] and a['reportDate']==row['reportDate'] for a in amendments):
            out['limitations'].append('Potentially amended Form 4 report period withheld pending original/amendment reconciliation.')
            continue
        try:
            if not row['doc'].endswith('.xml'): raise ValueError('Unexpected Form 4 document type')
            raw=fetch_bytes(row['base']+row['doc'])
            out['insiders'].extend(extract_form4(raw,issuer_cik=cik,filing_date=row['date'],official_url=filing_url(row)))
        except (RuntimeError,ValueError,OSError,TypeError,ET.ParseError):
            out['partial']=True
            out['limitations'].append('A recent Form 4 could not be retrieved or parsed.')
    if include_beneficial:
        # Review-only until actual full XML transport/coverage validation.
        # SEC submissions can list filings BY a company about another issuer:
        # never show holdings or links unless XML subject CIK matches.
        forms13=('SCHEDULE 13D','SCHEDULE 13D/A','SCHEDULE 13G','SCHEDULE 13G/A')
        for row in [r for r in rows if r['form'] in forms13][:1]:
            try:
                if not row['doc'].endswith('.xml'): continue
                found=extract_beneficial(fetch_bytes(row['base']+row['doc']),issuer_cik=cik,
                                         filing_date=row['date'],official_url=filing_url(row))
                if found:
                    out['ownership']['beneficialHolders'].extend(found)
                    out['filings'].append({'form':row['form'],'date':row['date'],'description':'Beneficial ownership disclosure; subject verified','reportDate':row['reportDate'],'url':filing_url(row)})
                else: out['limitations'].append('Most recent Schedule 13D/G did not establish a matching subject issuer and class; no holding inferred.')
            except (RuntimeError,ValueError,OSError,TypeError,ET.ParseError):
                out['partial']=True
                out['limitations'].append('A recent beneficial ownership filing could not be verified.')
        out['limitations'].append('Beneficial ownership reports are a bounded sample (up to one filing); may overlap, include convertibles or options, and are not aggregated.')
    else:
        out['limitations'].append('Beneficial ownership extraction awaits full XML validation; no issuer-wide percentage inferred.')
    scope=out['issuerSecurity']
    for row in out['ownership']['beneficialHolders']:
        row['registeredTitleRelation']=title_relation(row['securityClass'],scope)
        row['registeredTitleSourceUrl']=scope['sourceUrl'] if scope and row['registeredTitleRelation']!='unresolved' else None
    for row in out['insiders']:
        row['registeredTitleRelation']=title_relation(row['security'],scope)
        row['underlyingTitleRelation']=title_relation(row.get('underlyingSecurity'),scope) if row['securityType']=='derivative' else None
        row['registeredTitleSourceUrl']=scope['sourceUrl'] if scope and (row['registeredTitleRelation']!='unresolved' or row['underlyingTitleRelation'] not in (None,'unresolved')) else None
    out['filings'].sort(key=lambda r:r['date'],reverse=True)
    latest_events=[r for r in rows if r['form']=='8-K' and isinstance(r['items'],str)
                       and '2.02' in [x.strip() for x in r['items'].split(',')]][:2]
    for latest_event in latest_events:
        try:
            event=_earnings_event(fetch_bytes(latest_event['base']+latest_event['doc']),latest_event,ticker,asof)
            if event: out['earningsEvents'].append(event)
            else: out['limitations'].append('An Item 2.02 date was withheld because actual earnings release was not independently verified from filing text.')
        except (RuntimeError,ValueError,OSError,TypeError,ET.ParseError):
            out['partial']=True
            out['limitations'].append('Latest Item 2.02 filing unavailable.')
    if forms:
        out['limitations'].append('Insider transactions are a limited sample of up to three recent filings, not exhaustive.')
    return out

def _bytes(path):
    """Review integration: use existing SEC-only shared governor and bounded transport."""
    import edgar
    if not re.fullmatch(r'/Archives/edgar/data/\d+/\d{18}/[A-Za-z0-9_.-]+',path):
        raise ValueError('Invalid SEC path')
    return edgar._fundamental_bytes(path)

def enrich(data,uid):
    from market import TICKER
    from sec_reliability import cached
    import edgar
    ticker=data.get('target')
    if not isinstance(ticker,str) or not TICKER.fullmatch(ticker): raise ValueError('Invalid stock symbol')
    # Explicit independent click, before any normal loader. The foreign
    # branch uses cache-only eligibility checks and never fetches a base
    # profile, directory, or CompanyFacts when its previous popup is cold.
    class_quarter=data.get('classQuarter')
    if class_quarter is not None:
        if data.get('foreignAnnual') not in (None,False) or data.get('foreignQuarter') is not None or data.get('q4End') is not None:
            raise ValueError('Conflicting selected class statement request')
        from class_quarter_route import cached_class_quarter
        from sec_reliability import peek
        return cached_class_quarter(ticker,class_quarter,_bytes,peek=peek,cached=cached)
    foreign_quarter=data.get('foreignQuarter')
    if foreign_quarter is not None:
        if data.get('foreignAnnual') not in (None,False) or data.get('q4End') is not None:raise ValueError('Conflicting foreign statement request')
        from foreign_quarter_route import cached_foreign_quarter
        from sec_reliability import peek
        return cached_foreign_quarter(ticker,foreign_quarter,_bytes,peek=peek,cached=cached)
    foreign_annual=data.get('foreignAnnual')
    if foreign_annual is not None and type(foreign_annual) is not bool:
        raise ValueError('Invalid foreign annual request')
    if foreign_annual is True:
        if data.get('q4End') is not None:raise ValueError('Conflicting foreign annual and Q4 request')
        from foreign_discovery import cached_foreign_annual
        from sec_reliability import peek
        return cached_foreign_annual(ticker,_bytes,peek=peek,cached=cached)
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
    # Keep base filing data independent of optional Q4 recovery. An explicit Q4
    # request can reuse the cached base even if its exhibit fetch fails.
    out=cached(('sec-fundamental-filings-v6',cik,ticker),1800,load,cache_if=lambda r:bool(r['filings']) and not r['partial'])
    # The general base filing cache still excludes partial responses. A
    # separately verified class proof can survive unrelated filing failures
    # as its own compact receipt, with cache-only corroboration against the
    # exact annual core/submissions. Nonclass popups avoid this work entirely.
    if isinstance(out.get('selectedClassAnnualEps'),dict) and isinstance(out.get('issuerSecurity'),dict):
        from class_quarter_route import remember_class_annual
        from sec_reliability import peek,invalidate
        remember_class_annual(ticker,cik,out,peek=peek,cached=cached,invalidate=invalidate)
    q4=data.get('q4End')
    if out.get('identityVerified') is False:
        from sec_reliability import invalidate,peek
        from class_quarter_route import annual_receipt_key
        cached_core=peek(('sec-fundamentals-v5',cik,ticker))
        class_key=annual_receipt_key(ticker,cik,cached_core)
        if class_key is not None:invalidate(class_key)
        invalidate(('sec-directory',))
        return out
    if q4 is not None:
        from reported_q4_eps import recover_q4_eps
        if not isinstance(q4,str) or not re.fullmatch(r'\d{4}-\d{2}-\d{2}',q4):
            raise ValueError('Invalid Q4 period')
        try:
            profile=edgar._fundamental_submissions(cik)
            from sec_reliability import peek
            core_evidence=peek(('sec-fundamentals-v5',cik,ticker))
            extra=recover_q4_eps(profile,ticker,cik,q4,_bytes,cache_get=cached,core_evidence=core_evidence,class_evidence=out.get('selectedClassAnnualEps'))
            out['reportedQuarterlyEps']=extra['reportedQuarterlyEps']
            out['reportedQuarterlyFinancials']=extra['reportedQuarterlyFinancials']
            if extra.get('reportedQuarterlyIssuerFcf'):
                out['reportedQuarterlyIssuerFcf']=extra['reportedQuarterlyIssuerFcf']
            out['partial']=out['partial'] or extra['partial']
            out['limitations'].extend(extra['limitations'])
        except RuntimeError:
            out['partial']=True
            out['limitations'].append('SEC Q4 source unavailable; no automatic retry.')
    return out
