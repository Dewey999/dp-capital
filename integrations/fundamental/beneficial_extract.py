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
