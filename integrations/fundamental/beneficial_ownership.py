"""Experimental single-reporter Schedule 13D/G cover-page extractor.

Reviewed against SEC public indexed XML snippets (not complete originals).
Not connected to production or candidate route until full XML verification.
"""
import datetime as dt
from decimal import Decimal, InvalidOperation
import re
from urllib.parse import urlparse
from xml.etree import ElementTree as ET

FORMS={'SCHEDULE 13D','SCHEDULE 13D/A','SCHEDULE 13G','SCHEDULE 13G/A'}
NAMESPACES={'D':'http://www.sec.gov/edgar/schedule13D','G':'http://www.sec.gov/edgar/schedule13g'}
SOURCE = re.compile(r'^/Archives/edgar/data/(\d{1,10})/(\d{18})/[a-zA-Z0-9_.\-]+\.xml$')
DECIMAL=re.compile(r'^\d{1,16}(?:\.\d{1,8})?$')
MAX_BYTES=2_000_000

def _date(x):
    try:
        if re.fullmatch(r'\d{4}-\d{2}-\d{2}',x):return dt.date.fromisoformat(x)
        if re.fullmatch(r'\d{1,2}/\d{1,2}/\d{4}',x):return dt.datetime.strptime(x,'%m/%d/%Y').date()
    except (ValueError,TypeError):pass
    return None

def _number(x):
    if not isinstance(x,str) or not DECIMAL.fullmatch(x):return None
    try:return Decimal(x)
    except InvalidOperation:return None

def extract_single_holder(raw, *, issuer_cik, filing_date, official_url, form, asof=None):
    """Return only one cover-page disclosure, never an aggregate or position change.

    Caller supplies verified issuer and filing metadata from SEC submissions.
    The event date is not necessarily the holder's current holdings date.
    Multi-reporting-person/group filings are left unresolved to avoid overlap.
    """
    asof=asof or dt.datetime.now(dt.timezone.utc).date()
    if type(raw) is not bytes or not 0<len(raw)<=MAX_BYTES or b'\x00' in raw or re.search(rb'<!\s*(?:DOCTYPE|ENTITY)',raw,re.I):return None
    if form not in FORMS:return None
    try:
        cik=int(issuer_cik)
        if not 0<cik<10**10:return None
        p=urlparse(official_url)
        path=SOURCE.fullmatch(p.path)
        if p.scheme!='https' or p.netloc!='www.sec.gov' or p.query or p.fragment or not path or int(path[1])!=cik:return None
        root=ET.fromstring(raw)
    except (ValueError,TypeError,ET.ParseError):return None
    variant=form.split()[1][2]
    ns=NAMESPACES.get(variant)
    if ns is None or root.tag!='{'+ns+'}edgarSubmission':return None
    def children(node,name):return node.findall('{'+ns+'}'+name)
    def one(node,path):
        for key in path.split('/'):
            matches=children(node,key)
            if len(matches)!=1:return None
            node=matches[0]
        return node
    def val(node,path):
        e=one(node,path)
        return e.text.strip() if e is not None and len(e)==0 and isinstance(e.text,str) else None
    if val(root,'headerData/submissionType')!=form:return None
    header=one(root,'formData/coverPageHeader'); data=one(root,'formData')
    if header is None or data is None:return None
    body_cik=val(header,'issuerInfo/issuerCik' if variant=='G' else 'issuerInfo/issuerCIK')
    if not body_cik or not body_cik.isdigit() or int(body_cik)!=cik:return None
    securities=val(header,'securitiesClassTitle')
    if not securities or len(securities)>250:return None
    event=_date(val(header,'eventDateRequiresFilingThisStatement' if variant=='G' else 'dateOfEvent'))
    filed=_date(filing_date)
    if not event or not filed or not event<=filed<=asof:return None
    if variant=='G':
        reporters=children(data,'coverPageHeaderReportingPersonDetails')
        count_field='reportingPersonBeneficiallyOwnedAggregateNumberOfShares'
        percent_field='classPercent'
        exclusion_field='aggregateAmountExcludesCertainSharesFlag'
    else:
        nodes=one(data,'reportingPersons')
        if nodes is None:return None
        reporters=children(nodes,'reportingPersonInfo')
        count_field='aggregateAmountOwned';percent_field='percentOfClass';exclusion_field='isAggregateExcludeShares'
    if len(reporters)!=1:return None
    reporter=reporters[0]
    name=val(reporter,'reportingPersonName')
    shares=_number(val(reporter,count_field));percent=_number(val(reporter,percent_field))
    excludes=val(reporter,exclusion_field)
    if not name or len(name)>200 or shares is None or percent is None or shares!=shares.to_integral_value() or shares>9_007_199_254_740_991 or not Decimal(0)<=percent<=Decimal(100) or excludes not in ('Y','N'):return None
    if shares==0 and percent>0:return None
    amendment=form.endswith('/A')
    return {'name':name,'shares':int(shares),'percentOfClass':float(percent),'securityClass':securities,
            'eventDate':event.isoformat(),'filed':filed.isoformat(),'form':form,'amendment':amendment,
            'excludesCertainShares':excludes=='Y','url':official_url,
            'basis':'Single reported beneficial owner; may include conversion, exercisable rights or shared holdings. Event date, not current holding date; not institutional ownership total.'}
