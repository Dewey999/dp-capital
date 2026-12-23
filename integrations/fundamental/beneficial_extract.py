"""Review-only Schedule 13D/G structured filing parser.
Subject CIK and security class/CUSIP explicit; never aggregate overlapping filers.
No network; not a 13F institutional ownership percentage.
"""
from filing_extract import _parse,_local,_children,_text,_num,_json_num,_iso,_valid_cusip,_official_xml_url
from datetime import datetime
import re

def extract_beneficial(raw,*,issuer_cik,filing_date,official_url,expected_cusip=None):
    root=_parse(raw)
    ns=root.tag.split('}',1)[0].lstrip('{')
    if _local(root.tag)!='edgarSubmission' or ns not in ('http://www.sec.gov/edgar/schedule13g','http://www.sec.gov/edgar/schedule13D'):
        return []
    is_g=ns.endswith('13g')
    form=_text(root,'headerData/submissionType')
    if form not in (('SCHEDULE 13G','SCHEDULE 13G/A') if is_g else ('SCHEDULE 13D','SCHEDULE 13D/A')):
        return []
    if not _iso(filing_date) or not _official_xml_url(official_url): return []
    forms=_children(root,'formData')
    if len(forms)!=1:return []
    f=forms[0]; headers=_children(f,'coverPageHeader')
    if len(headers)!=1:return []
    h=headers[0]
    cik=_text(h,'issuerInfo/issuerCik' if is_g else 'issuerInfo/issuerCIK')
    if not cik or not cik.isdigit() or int(cik)!=int(issuer_cik):return []
    klass=_text(h,'securitiesClassTitle')
    event=_text(h,'eventDateRequiresFilingThisStatement' if is_g else 'dateOfEvent')
    try: event=datetime.strptime(event,'%m/%d/%Y').date().isoformat()
    except (TypeError,ValueError): return []
    if event>filing_date or not klass:return []
    issuer=_children(h,'issuerInfo')
    cusips=_children(issuer[0],'issuerCusips') if len(issuer)==1 else []
    ids=[(n.text or '').strip() for u in cusips for n in _children(u,'issuerCusipNumber')]
    if len(ids)!=1 or not _valid_cusip(ids[0]) or (expected_cusip is not None and (not _valid_cusip(expected_cusip) or expected_cusip!=ids[0])):return []
    if is_g:
        persons=_children(f,'coverPageHeaderReportingPersonDetails')
    else:
        persons=[p for box in _children(f,'reportingPersons') for p in _children(box,'reportingPersonInfo')]
    results=[]
    for p in persons:
        name=_text(p,'reportingPersonName')
        pct=_num(_text(p,'classPercent' if is_g else 'percentOfClass'))
        shares=_num(_text(p,'reportingPersonBeneficiallyOwnedAggregateNumberOfShares' if is_g else 'aggregateAmountOwned'))
        if not name or pct is None or not 0<=pct<=100 or shares is None or shares<0 or _json_num(shares) is None:continue
        results.append({'name':name,'date':event,'filed':filing_date,'form':form,'securityClass':klass,'cusip':ids[0],
                        'shares':_json_num(shares),'percentOfClass':_json_num(pct),'selectedSecurityClassVerified':True if expected_cusip is not None else None,
                        'reportingPersonType':_text(p,'typeOfReportingPerson'),
                        'amendment':form.endswith('/A'),'source':'SEC Schedule 13D/G','url':official_url,
                        'basis':'Reported beneficial ownership for the stated security class; may include convertible securities, options, and shared ownership. Not aggregate or real-time.'})
    # Do not multiply shared positions and do not replace earlier amended reports
    # without full-filing reconciliation. Keep individual filing rows.
    return results

# This scope is issuer-level, never a security identifier mapping. Exact
# DEI title+symbol in the same issuer context establishes registration title
# only. Security-name correspondence does not prove CUSIP or economic rights.
def _title_key(title):
    if not isinstance(title,str):return None
    t=' '.join(title.casefold().split())
    # Only drop explicit par-value punctuation, preserving share class,
    # voting rights, depositary/ordinary distinction and instrument type.
    t=re.sub(r',\s*(?:par value\s*\$\s*\d*\.\d+|\$\s*\d*\.\d+\s*par value|par value\s*\$\s*\d+|\$\s*\d+\s*par value)(?:\s+per share)?$', '',t)
    t=re.sub(r'\s*\(\$\s*\d+(?:\.\d+)?\s+par value(?:\s+per share)?\)$','',t)
    return t or None

def registered_security_scope(root,*,issuer_cik,ticker,source_url,filed,report_date):
    from filing_extract import _issuer_context
    if root.tag!='{http://www.xbrl.org/2003/instance}xbrl' or not _iso(filed) or not _iso(report_date):return None
    if not isinstance(ticker,str) or not ticker.strip():return None
    m=re.fullmatch(r'https://www\.sec\.gov/Archives/edgar/data/(\d+)/(\d{18})/[A-Za-z0-9_.-]+\.xml',source_url or '')
    if not m or int(m[1])!=int(issuer_cik) or report_date>filed:return None
    context_nodes=[c for c in root if c.tag=='{http://www.xbrl.org/2003/instance}context' and c.get('id')]
    if len({c.get('id') for c in context_nodes})!=len(context_nodes):return None
    def current_context(c):
        if not _issuer_context(c,issuer_cik):return False
        periods=[p for p in c if p.tag=='{http://www.xbrl.org/2003/instance}period']
        if len(periods)!=1:return False
        ends=[p.text for p in periods[0] if p.tag in ('{http://www.xbrl.org/2003/instance}endDate','{http://www.xbrl.org/2003/instance}instant')]
        return ends==[report_date]
    contexts={c.get('id'):c for c in context_nodes if current_context(c)}
    grouped={}
    forms=set()
    for e in root:
        tag=re.fullmatch(r'\{https?://xbrl\.sec\.gov/dei/(\d{4})\}(TradingSymbol|Security12bTitle|DocumentType)',e.tag)
        ctx=e.get('contextRef');t=(e.text or '').strip()
        if not tag or ctx not in contexts or not t or len(t)>500:continue
        if tag[2]=='DocumentType':
            forms.add(t);continue
        grouped.setdefault((ctx,tag[1]),{}).setdefault(tag[2],[]).append(t)
    # Foreign forms may list ordinary shares in a registered title even when
    # the U.S. quote is a depositary instrument. Never classify them here.
    if not forms or not forms.issubset({'10-K','10-Q','10-K/A','10-Q/A'}):return None
    norm=lambda s:' '.join(s.upper().replace('.','-').split())
    listed=[]
    for (ctx,year),g in grouped.items():
        if len(g.get('TradingSymbol',[]))!=1 or len(g.get('Security12bTitle',[]))!=1:continue
        listed.append({'symbol':g['TradingSymbol'][0],'title':g['Security12bTitle'][0]})
    selected=[r for r in listed if norm(r['symbol'])==norm(ticker)]
    if len(selected)!=1:return None
    # A title shared by several listed securities is not unique and cannot
    # establish the other security's identity.
    return {'selectedTicker':ticker,'registeredTitle':selected[0]['title'],'listedTitles':listed,
            'filed':filed,'reportDate':report_date,'sourceUrl':source_url,
            'basis':'Current issuer filing DEI title/symbol correspondence only; not historical class identity, CUSIP, ADR conversion or total ownership verification.'}

def title_relation(title,scope):
    key=_title_key(title)
    if not key or not scope:return 'unresolved'
    matches=[r for r in scope['listedTitles'] if _title_key(r['title'])==key]
    if len(matches)!=1:return 'unresolved'
    return 'selected-registered-title' if matches[0]['title']==scope['registeredTitle'] else 'other-registered-title'
