"""Review-only conservative extractors. No network I/O; caller supplies official SEC XML."""
import re
import xml.etree.ElementTree as ET
from decimal import Decimal, InvalidOperation
from datetime import date

_MAX_BYTES = 25_000_000
_REVENUE = {'RevenueFromContractWithCustomerExcludingAssessedTax','Revenues','SalesRevenueNet','RevenuesNetOfInterestExpense','RevenueNotFromContractWithCustomer'}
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

def reconcile_segment_table(segments,reconciliation,consolidated,*,basis,reported_subtotal=None):
    """Construct a presentation-safe breakdown from individually verified amounts.
    No residual plug; each reconciliation item must be explicitly reported.
    A negative operating segment renders a signed table, not a negative arc.
    """
    def clean(items):
        out=[]
        for label,amount in items:
            if not isinstance(label,str) or not label.strip(): return None
            n=_num(amount)
            if n is None or _json_num(n) is None: return None
            out.append((label,n))
        return out if len({x[0] for x in out})==len(out) else None
    entries=clean(segments); adjustments=clean(reconciliation); total=_num(consolidated)
    if not entries or adjustments is None or total is None or _json_num(total) is None: return None
    if set(x[0] for x in entries)&set(x[0] for x in adjustments): return None
    subtotal=sum(x[1] for x in entries)
    if reported_subtotal is not None and _num(reported_subtotal)!=subtotal: return None
    if subtotal+sum(x[1] for x in adjustments)!=total: return None
    if _json_num(subtotal) is None: return None
    donut=subtotal>0 and all(x[1]>=0 for x in entries)
    return {'segments':[{'name':name,'value':_json_num(n)} for name,n in entries],
            'segmentReconciliation':[{'name':name,'value':_json_num(n)} for name,n in adjustments],
            'segmentPeriod':{'basis':basis,'reportedSegmentTotal':_json_num(subtotal),
                             'consolidatedTotal':_json_num(total),'chartType':'donut' if donut else 'table',
                             'percentageBasis':'reportable segment subtotal' if donut else None}}

def extract_segments(raw,*,start,end,reported_labels,issuer_cik,reported_subtotals=(),
                     reconciliation_members=None,exact_revenue_tags=(),source_basis=None):
    """Use SEC XBRL instance XML (not HTML), one exact issuer, period, tag,
    and business-segments axis. Labels must be authoritative, caller supplied
    mappings from exact member QName to filing-disclosed segment label.
    Reject mixed taxonomy concepts, duplicate conflicts,
    partial sums, and missing labels. Reconciliation items are NOT segments.
    Optional exact member/tag overrides are review-only unless independently
    verified against that issuer's current taxonomy and source disclosure.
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
                if len(qualifiers)==1 and not remaining:
                    ctx[x.get('id')]=('srt:ConsolidationItemsAxis','us-gaap:OperatingSegmentsMember')
                    continue
                if len(members)==1 and members[0].get('dimension')=='srt:ConsolidationItemsAxis' and (members[0].text or '').strip()=='us-gaap:CorporateNonSegmentMember':
                    ctx[x.get('id')]=('srt:ConsolidationItemsAxis','us-gaap:CorporateNonSegmentMember')
                    continue
                if len(qualifiers)>1 or len(remaining)!=1: continue
                d=remaining[0]; dim=d.get('dimension',''); value=(d.text or '').strip()
                if _local(dim) in _AXES and value:
                    ctx[x.get('id')]=(dim,value)
        elif n=='unit':
            measures=_children(x,'measure')
            if len(measures)==1 and len(x)==1 and measures[0].text=='iso4217:USD':
                units.add(x.get('id'))
    reconciliation_members=reconciliation_members or {}
    groups={}
    for fact in root:
        concept=_local(fact.tag)
        if ((concept not in _REVENUE or not re.match(r'^\{https?://fasb\.org/us-gaap/\d{4}\}',fact.tag)) and fact.tag not in exact_revenue_tags) or fact.get('unitRef') not in units or fact.get('contextRef') not in ctx: continue
        amount=_num(fact.text)
        if amount is None: continue
        # Keep exact concept namespace distinct.
        groups.setdefault(fact.tag,{}).setdefault(ctx[fact.get('contextRef')],set()).add(amount)
    candidates=[]
    def unseg(tag):
        vals=set()
        for key,f in groups.items():
            if _local(key)==tag: vals.update(f.get(None,set()))
        return next(iter(vals)) if len(vals)==1 else None
    net=unseg('RevenuesNetOfInterestExpense')
    broad=unseg('Revenues')
    if broad is None: broad=unseg('SalesRevenueNet')
    noncontract=unseg('RevenueNotFromContractWithCustomer')
    noncontract_dimensional=any(any(ctx is not None for ctx in f) for key,f in groups.items()
                               if _local(key)=='RevenueNotFromContractWithCustomer')
    for concept,facts in groups.items():
        tag=_local(concept)
        # Financial institutions report broader net revenues; customer-contract
        # amounts alone are a subset, not a complete business revenue breakdown.
        if net is not None and tag!='RevenuesNetOfInterestExpense': continue
        if tag=='RevenueNotFromContractWithCustomer': continue
        total=facts.get(None,set())
        cross=[]
        if tag=='RevenueFromContractWithCustomerExcludingAssessedTax' and broad is not None:
            if len(total)==1 and next(iter(total))==broad:
                pass
            elif noncontract is not None and not noncontract_dimensional and (len(total)==0 or (len(total)==1 and next(iter(total))+noncontract==broad)):
                # Official standard taxonomy components: independently
                # reported unsegmented non-contract revenue plus exactly
                # reconciled contract-derived segment amounts.
                label=reported_labels.get('us-gaap:RevenueNotFromContractWithCustomer')
                if not label: continue
                total={broad}; cross=[(label,noncontract)]
            else: continue
        if len(total)!=1: continue
        # OperatingSegmentsMember is a standard subtotal, CorporateNonSegmentMember
        # is a standard non-reportable reconciliation under consolidation axis.
        operating=('srt:ConsolidationItemsAxis','us-gaap:OperatingSegmentsMember')
        corporate=('srt:ConsolidationItemsAxis','us-gaap:CorporateNonSegmentMember')
        subtotal_dims=[d for d in facts if d is not None and (d==operating or d in reported_subtotals or d[1] in reported_subtotals)]
        adj_names=dict(reconciliation_members)
        if corporate in facts:
            label=reported_labels.get(corporate[1])
            if not label: continue
            adj_names[corporate]=label
        adj_dims=[d for d in facts if d is not None and d in adj_names]
        dims=[d for d in facts if d is not None and d not in subtotal_dims and d not in adj_names]
        if len(dims)<2 or len({d[0] for d in dims})!=1: continue
        if any(len(facts[d])!=1 or d[1] not in reported_labels for d in dims): continue
        if any(len(facts[d])!=1 for d in subtotal_dims+adj_dims): continue
        entries=sorted((reported_labels[d[1]],next(iter(facts[d]))) for d in dims)
        adjustments=sorted((adj_names[d],next(iter(facts[d]))) for d in adj_dims)+cross
        subtotal=sum(n for _,n in entries)
        if any(next(iter(facts[d]))!=subtotal for d in subtotal_dims): continue
        t=next(iter(total))
        if cross and facts.get(None) and facts[None]!={subtotal}: continue
        basis=source_basis or ('Reported segment net revenue, net of interest expense' if tag=='RevenuesNetOfInterestExpense' else 'Reported customer-contract segment revenue; separately reported non-contract reconciliation' if cross else 'Reported segment revenue')
        candidate=reconcile_segment_table(entries,adjustments,t,basis=basis,reported_subtotal=subtotal if subtotal_dims else None)
        if candidate:
            candidate['segmentPeriod'].update(start=start,end=end,currency='USD',factTag=concept)
            if cross: candidate['segmentPeriod']['reconciliationFactTag']='RevenueNotFromContractWithCustomer'
            elif corporate in adj_dims: candidate['segmentPeriod']['reconciliationDimension']='us-gaap:CorporateNonSegmentMember'
            candidates.append(candidate)
    # Multiple revenue tags with identical displayed facts are acceptable,
    # but never choose between disagreeing candidate presentations.
    if not candidates: return None
    compare=lambda c:(c['segments'],c['segmentReconciliation'],c['segmentPeriod']['reportedSegmentTotal'],c['segmentPeriod']['consolidatedTotal'])
    if any(compare(c)!=compare(candidates[0]) for c in candidates): return None
    return candidates[0]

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
                               'filingPlan10b5':True if _text(root,'aff10b5One') in ('1','true') else False if _text(root,'aff10b5One') in ('0','false') else None,
                               'equitySwapInvolved':True if _text(row,'transactionCoding/equitySwapInvolved') in ('1','true') else False if _text(row,'transactionCoding/equitySwapInvolved') in ('0','false') else None,
                               'acquiredDisposed':side,'ownershipNature':owner,'amendment':_text(root,'documentType')=='4/A',
                               'footnotes':[{'id':ref,'text':note_map.get(ref)} for ref in refs],
                               'valueBasis':'shares × reported price; may reflect a weighted average; excludes fees' if value is not None else None,
                               'url':official_url})
    return result
