"""Review-only conservative extractors. No network I/O; caller supplies official SEC XML."""
import re
import xml.etree.ElementTree as ET
from decimal import Decimal, InvalidOperation
from datetime import date

_MAX_BYTES = 25_000_000
_REVENUE = {'RevenueFromContractWithCustomerExcludingAssessedTax','Revenues','SalesRevenueNet'}
_AXES = {'StatementBusinessSegmentsAxis','SegmentReportingInformationBySegmentAxis'}

def _local(s):
    return s.rsplit('}',1)[-1].rsplit(':',1)[-1]

def _parse(raw):
    if isinstance(raw, str):
        raw=raw.encode('utf-8')
    if len(raw)>_MAX_BYTES or b'\x00' in raw or b'<!DOCTYPE' in raw.upper() or b'<!ENTITY' in raw.upper():
        raise ValueError('Unsafe or oversized XML')
    return ET.fromstring(raw)

def _children(x,name):
    return [a for a in x if _local(a.tag)==name]

def _text(x,path):
    for p in path.split('/'):
        y=_children(x,p)
        if len(y)!=1:
            return None
        x=y[0]
    return (x.text or '').strip() or None

def _num(x):
    try:
        n=Decimal(x)
        if not n.is_finite(): return None
        return n
    except (InvalidOperation,TypeError):
        return None

def _iso(x):
    try:
        return date.fromisoformat(x).isoformat()
    except (ValueError,TypeError):
        return None

def _json_num(n):
    if n is None: return None
    # Avoid returning numbers too large for ordinary financial display.
    if abs(n)>Decimal('1e18'): return None
    return int(n) if n==n.to_integral_value() else float(n)

def extract_segments(raw,*,start,end,reported_labels,issuer_cik,reported_subtotals=()):
    """Use SEC XBRL instance XML (not HTML), one exact issuer, period, tag,
    and business-segments axis. Labels must be authoritative, caller supplied
    mappings from exact member QName to filing-disclosed segment label.
    Reject mixed taxonomy concepts, duplicate conflicts, negative amounts,
    partial sums, and missing labels. Reconciliation items are NOT segments.
    """
    root=_parse(raw)
    if not _iso(start) or not _iso(end) or start>=end: return None
    ctx={}; units=set()
    for x in root:
        n=_local(x.tag)
        if n=='context':
            ident=_text(x,'entity/identifier')
            if not ident or not ident.isdigit() or int(ident)!=int(issuer_cik): continue
            if (_text(x,'period/startDate'),_text(x,'period/endDate'))!=(start,end): continue
            members=[d for d in x.iter() if _local(d.tag) in ('explicitMember','typedMember')]
            if any(_local(d.tag)=='typedMember' for d in members): continue
            if len(members)==0:
                # Do not accept non-dimensional segment/scenario qualifiers.
                if any(list(d) for d in x.iter() if _local(d.tag) in ('segment','scenario')): continue
                ctx[x.get('id')]=None
            else:
                # Some issuers report a business member within an explicit
                # operating-segment consolidation context (e.g. NVIDIA).
                # Only this known non-geographic qualifier is accepted.
                qualifiers=[d for d in members if (_local(d.get('dimension',''))=='ConsolidationItemsAxis'
                            and _local((d.text or '').strip())=='OperatingSegmentsMember')]
                remaining=[d for d in members if d not in qualifiers]
                if len(qualifiers)>1 or len(remaining)!=1: continue
                d=remaining[0]; dim=d.get('dimension',''); value=(d.text or '').strip()
                if _local(dim) in _AXES and value:
                    ctx[x.get('id')]=(dim,value)
        elif n=='unit':
            measures=_children(x,'measure')
            if len(measures)==1 and len(x)==1 and measures[0].text=='iso4217:USD':
                units.add(x.get('id'))
    groups={}
    for fact in root:
        concept=_local(fact.tag)
        if concept not in _REVENUE or fact.get('unitRef') not in units or fact.get('contextRef') not in ctx: continue
        amount=_num(fact.text)
        if amount is None: continue
        # Keep exact concept namespace distinct.
        groups.setdefault(fact.tag,{}).setdefault(ctx[fact.get('contextRef')],set()).add(amount)
    candidates=[]
    for concept,facts in groups.items():
        total=facts.get(None,set())
        if len(total)!=1: continue
        # Only explicitly reviewed subtotal members may be excluded.
        # Every excluded subtotal must independently match the consolidated total.
        subtotal_dims=[d for d in facts if d is not None and d[1] in reported_subtotals]
        if any(facts[d]!=total for d in subtotal_dims): continue
        dims=[d for d in facts if d is not None and d[1] not in reported_subtotals]
        if len(dims)<2 or len({d[0] for d in dims})!=1: continue
        if any(len(facts[d])!=1 or d[1] not in reported_labels for d in dims): continue
        entries=[(reported_labels[d[1]],next(iter(facts[d]))) for d in dims]
        labels=[label for label,a in entries]
        if any(not isinstance(label,str) or not label.strip() or a<0 or _json_num(a) is None for label,a in entries): continue
        if len(set(labels))!=len(labels): continue
        t=next(iter(total))
        # Exact equality, no forced reconciliation or rounding adjustment.
        if t<=0 or sum(a for label,a in entries)!=t: continue
        candidates.append(sorted(entries))
    if not candidates or any(c!=candidates[0] for c in candidates): return None
    return {'segments':[{'name':label,'value':_json_num(n)} for label,n in candidates[0]],
            'segmentPeriod':{'start':start,'end':end,'currency':'USD','basis':'reported filing segments; exact consolidated reconciliation'}}

_CODES={
 'P':'Purchase (open market or private)','S':'Sale (open market or private)',
 'A':'Grant, award or other acquisition','D':'Disposition to issuer',
 'F':'Tax/exercise withholding or delivery','M':'Exercise or conversion of derivative',
 'G':'Gift','C':'Conversion','E':'Expiration','H':'Expiration or cancellation',
 'I':'Discretionary transaction','J':'Other (see filing)','K':'Equity swap or similar',
 'L':'Small acquisition','O':'Out-of-the-money exercise','U':'Tender disposition',
 'W':'Acquisition or disposition by will or descent','X':'In-the-money exercise',
 'Z':'Deposit or withdrawal from voting trust','V':'Voluntary reporting code'}

def extract_form4(raw,*,issuer_cik,filing_date,official_url):
    """Extract transaction rows only; holdings are not transactions. No inferred
    ownership percentages. P/S is not proof of exchange/open-market execution."""
    root=_parse(raw)
    if _local(root.tag)!='ownershipDocument' or _text(root,'documentType') not in ('4','4/A'): return []
    cik=_text(root,'issuer/issuerCik')
    if not cik or not cik.isdigit() or int(cik)!=int(issuer_cik) or not _iso(filing_date): return []
    if not re.fullmatch(r'https://www\.sec\.gov/Archives/edgar/data/\d+/[^?#]+',official_url): return []
    owners=[]
    for x in _children(root,'reportingOwner'):
        name=_text(x,'reportingOwnerId/rptOwnerName')
        if name: owners.append(name)
    if not owners: return []
    note_map={n.get('id'):' '.join(''.join(n.itertext()).split()) for n in root.iter()
              if _local(n.tag)=='footnote' and n.get('id')}
    result=[]
    for table,tag,kind in [('nonDerivativeTable','nonDerivativeTransaction','non-derivative'),('derivativeTable','derivativeTransaction','derivative')]:
        for tbl in _children(root,table):
            for row in _children(tbl,tag):
                dt=_iso(_text(row,'transactionDate/value'))
                code=_text(row,'transactionCoding/transactionCode')
                security=_text(row,'securityTitle/value')
                if not dt or dt>filing_date or not code or not security: continue
                qty=_num(_text(row,'transactionAmounts/transactionShares/value'))
                price=_num(_text(row,'transactionAmounts/transactionPricePerShare/value'))
                side=_text(row,'transactionAmounts/transactionAcquiredDisposedCode/value')
                owner=_text(row,'ownershipNature/directOrIndirectOwnership/value')
                # Explicit zero is not missing; derivative price is not equity trade value.
                value=(qty*price if qty is not None and qty>=0 and price is not None and price>=0
                       and kind=='non-derivative' and ((code=='P' and side=='A') or (code=='S' and side=='D')) else None)
                refs=sorted({n.get('id') for n in row.iter() if _local(n.tag)=='footnoteId' and n.get('id')})
                result.append({'name':' / '.join(owners),'date':dt,'filed':filing_date,'filingDate':filing_date,'code':code,
                               'transactionType':_CODES.get(code,'Other or unknown (see filing)'),
                               'description':_CODES.get(code,'Other or unknown (see filing)'),
                               'shares':_json_num(qty) if qty is not None and qty>=0 else None,
                               'pricePerShare':_json_num(price) if price is not None and price>=0 else None,
                               'value':_json_num(value),'security':security,'securityType':kind,
                               'acquiredDisposed':side,'ownershipNature':owner,'amendment':_text(root,'documentType')=='4/A',
                               'footnotes':[{'id':ref,'text':note_map.get(ref)} for ref in refs],
                               'valueBasis':'shares × reported price; may reflect a weighted average; excludes fees' if value is not None else None,
                               'url':official_url})
    return result
