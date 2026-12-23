"""Offline SEC 13F sample parser. Does not discover managers, fetch data or aggregate ownership.
Caller must establish that the official accession is the current complete filing
for the named manager and quarter; exact CUSIP and reported class required.
"""
from filing_extract import _parse,_local,_text,_children,_num,_json_num,_iso,_valid_cusip
from datetime import datetime,date
import re

_HEADER='{http://www.sec.gov/edgar/thirteenffiler}edgarSubmission'
_TABLE='{http://www.sec.gov/edgar/document/thirteenf/informationtable}informationTable'
def _date(s):
    try: return datetime.strptime(s,'%m-%d-%Y').date()
    except (TypeError,ValueError): return None

_cusip_valid=_valid_cusip

def _one(x,path):
    raw=_text(x,path); n=_num(raw)
    return int(n) if n is not None and n>=0 and n==n.to_integral_value() and _json_num(n) is not None else None

def _norm(x): return ' '.join((x or '').upper().split())

def extract_manager_positions(header_xml,table_xml,*,manager_cik,filing_date,report_date,cusip,security_class,header_url,table_url):
    if not _cusip_valid(cusip) or not isinstance(security_class,str) or not security_class.strip(): return []
    if not _iso(filing_date) or not _iso(report_date) or report_date>filing_date:return []
    # Value convention changed in 2023. Only modern nearest-dollar documents.
    if filing_date<'2023-01-03': return []
    pattern=r'https://www\.sec\.gov/Archives/edgar/data/(\d+)/(\d{18})/[A-Za-z0-9_.-]+\.xml'
    h_url=re.fullmatch(pattern,header_url); t_url=re.fullmatch(pattern,table_url)
    if not h_url or not t_url or h_url.groups()!=t_url.groups() or int(h_url[1])!=int(manager_cik):return []
    h=_parse(header_xml); t=_parse(table_xml)
    if h.tag!=_HEADER or t.tag!=_TABLE:return []
    # Only public CIK; never read or expose any other field in credentials.
    cik=_text(h,'headerData/filerInfo/filer/credentials/cik')
    if not cik or not cik.isdigit() or int(cik)!=int(manager_cik):return []
    typ=_text(h,'headerData/submissionType')
    if typ!='13F-HR':return [] # amendments must be reconciled offline; do not add or replace
    if _text(h,'formData/coverPage/reportType')!='13F HOLDINGS REPORT':return []
    amendment=_text(h,'formData/coverPage/isAmendment')
    if amendment and amendment.lower() not in ('false','0','n'):return []
    d1=_date(_text(h,'headerData/filerInfo/periodOfReport')); d2=_date(_text(h,'formData/coverPage/reportCalendarOrQuarter'))
    if not d1 or d1!=d2 or d1.isoformat()!=report_date or (d1.month,d1.day) not in ((3,31),(6,30),(9,30),(12,31)):return []
    manager=_text(h,'formData/coverPage/filingManager/name')
    if not manager:return []
    rows=_children(t,'infoTable')
    declared_count=_one(h,'formData/summaryPage/tableEntryTotal')
    declared_value=_one(h,'formData/summaryPage/tableValueTotal')
    values=[_one(row,'value') for row in rows]
    if declared_count!=len(rows) or declared_value is None or any(n is None for n in values) or sum(values)!=declared_value:return []
    confidential=_text(h,'formData/summaryPage/isConfidentialOmitted')
    included=_one(h,'formData/summaryPage/otherIncludedManagersCount')
    out=[]
    for idx,row in enumerate(rows):
        if _text(row,'cusip')!=cusip or _norm(_text(row,'titleOfClass'))!=_norm(security_class):continue
        if _text(row,'putCall') or _text(row,'shrsOrPrnAmt/sshPrnamtType')!='SH':continue
        shares=_one(row,'shrsOrPrnAmt/sshPrnamt')
        discretion=_text(row,'investmentDiscretion')
        if shares is None or discretion not in ('SOLE','DFND','OTR'):continue
        votes={k:_one(row,'votingAuthority/'+k) for k in ('Sole','Shared','None')}
        if any(v is None for v in votes.values()) or sum(votes.values())!=shares:continue
        out.append({'manager':manager,'managerCik':str(manager_cik),'issuer':_text(row,'nameOfIssuer'),'cusip':cusip,
                    'securityClass':_text(row,'titleOfClass'),'reportDate':report_date,'filed':filing_date,'shares':shares,
                    'reportedMarketValueUsd':values[idx],'investmentDiscretion':discretion,'otherManagers':_text(row,'otherManager'),
                    'otherIncludedManagersCount':included,'votes':votes,'confidentialOmissions':confidential,
                    'row':idx+1,'filingUrl':header_url,'tableUrl':table_url,
                    'basis':'One reported holdings row; may include shared managers or confidential omissions; not institutional ownership total or real-time.'})
    keys=[(r['managerCik'],r['cusip'],r['securityClass'],r['reportDate'],r['shares'],r['reportedMarketValueUsd'],
           r['investmentDiscretion'],r['otherManagers'],tuple(r['votes'].items())) for r in out]
    if len(keys)!=len(set(keys)):
        # Identical rows may be a filing error or indistinguishable holdings.
        # Do not duplicate or silently collapse; withhold this selected report.
        return []
    return out
