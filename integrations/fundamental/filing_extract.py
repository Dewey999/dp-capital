"""Review-only conservative extractors. No network I/O; caller supplies official SEC XML."""
import re
import io
import xml.etree.ElementTree as ET
from decimal import Decimal, InvalidOperation
from datetime import date

_MAX_BYTES = 25_000_000
_REVENUE = {'RevenueFromContractWithCustomerExcludingAssessedTax','Revenues','SalesRevenueNet','RevenuesNetOfInterestExpense','RevenueNotFromContractWithCustomer','OtherIncome','RevenueForReportableSegments','RegulatedAndUnregulatedOperatingRevenue','RevenuesNetOfInterestExpenseFullTaxEquivalentBasis','InterestIncomeExpenseNetFullTaxEquivalentBasisAfterTax'}
_AXES = {'StatementBusinessSegmentsAxis','SegmentReportingInformationBySegmentAxis'}

def _local(s):
    return s.rsplit('}',1)[-1].rsplit(':',1)[-1]

def _safe_bytes(raw):
    if isinstance(raw,str):raw=raw.encode('utf-8')
    if not isinstance(raw,bytes) or len(raw)>_MAX_BYTES or b'\x00' in raw:
        raise ValueError('Unsafe or oversized XML')
    upper=raw.upper()
    if b'<!DOCTYPE' in upper or b'<!ENTITY' in upper:
        raise ValueError('Unsafe or oversized XML')
    return raw

def _parse(raw):
    return ET.fromstring(_safe_bytes(raw))

_XBRLI='http://www.xbrl.org/2003/instance'
_XBRLDI='http://xbrl.org/2006/xbrldi'
def parse_xbrl(raw):
    """Capture namespace bindings during the one necessary XML parse.
    Ambiguous/rebound prefixes are not used for QName-based facts."""
    ns={}
    parser=ET.iterparse(io.BytesIO(_safe_bytes(raw)),events=('start-ns','end'))
    for event,obj in parser:
        if event=='start-ns':
            p,u=obj;ns.setdefault(p,set()).add(u)
    root=parser.root
    if root is None or root.tag!='{'+_XBRLI+'}xbrl':raise ValueError('Not an XBRL instance')
    return root,ns

def _canonical_qname(value,ns):
    if not isinstance(value,str) or ':' not in value:return None
    p,local=value.split(':',1)
    if not p or not local or len(ns.get(p,set()))!=1:return None
    uri=next(iter(ns[p])); standard=None
    if re.fullmatch(r'https?://fasb\.org/us-gaap/\d{4}',uri): standard='us-gaap'
    elif re.fullmatch(r'https?://fasb\.org/srt/\d{4}',uri): standard='srt'
    elif re.fullmatch(r'https?://xbrl\.sec\.gov/country/\d{4}',uri): standard='country'
    elif uri=='http://www.xbrl.org/2003/iso4217':standard='iso4217'
    if standard is None and p in ('us-gaap','srt','country','iso4217'):return None
    return (standard or p)+':'+local

def _issuer_context(x,cik):
    ent=_children(x,'entity')
    if len(ent)!=1 or ent[0].tag!='{'+_XBRLI+'}entity':return False
    ident=_children(ent[0],'identifier')
    if len(ident)!=1 or ident[0].tag!='{'+_XBRLI+'}identifier' or ident[0].get('scheme')!='http://www.sec.gov/CIK':return False
    value=(ident[0].text or '').strip()
    return value.isdigit() and int(value)==int(cik)

def _valid_cusip(c):
    if not isinstance(c,str) or not re.fullmatch(r'[A-Z0-9*@#]{8}[0-9]',c):return False
    total=0
    for i,x in enumerate(c[:8]):
        n=int(x) if x.isdigit() else ord(x)-ord('A')+10 if x.isalpha() else {'*':36,'@':37,'#':38}[x]
        if i%2:n*=2
        total+=sum(divmod(n,10))
    return (10-total%10)%10==int(c[-1])

def _official_xml_url(url):
    if not isinstance(url,str):return False
    match=re.fullmatch(r'https://www\.sec\.gov/Archives/edgar/data/(\d+)/(\d{18})/(?:(?:xslF345X\d+|xslSCHEDULE_13[DG]_X\d+)/)?([A-Za-z0-9_.-]+\.xml)',url)
    return bool(match and match[3] not in ('.xml','..xml'))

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

def reported_segment_count(root,end,issuer_cik):
    contexts=set()
    for n in root:
        if n.tag!='{'+_XBRLI+'}context' or not _issuer_context(n,issuer_cik):continue
        if _text(n,'period/endDate')!=end and _text(n,'period/instant')!=end:continue
        if any(_local(x.tag) in ('explicitMember','typedMember') for x in n.iter()):continue
        contexts.add(n.get('id'))
    vals={_num(n.text) for n in root if _local(n.tag)=='NumberOfReportableSegments' and re.match(r'^\{https?://fasb\.org/us-gaap/\d{4}\}',n.tag) and n.get('contextRef') in contexts}
    if len(vals)!=1:return None
    n=next(iter(vals))
    return int(n) if n is not None and 1<=n<=100 and n==n.to_integral_value() else None

def extract_segments(raw,*,start,end,reported_labels,issuer_cik,reported_subtotals=(),
                     reconciliation_members=None,exact_revenue_tags=(),source_basis=None,_root=None,_namespaces=None):
    """Use SEC XBRL instance XML (not HTML), one exact issuer, period, tag,
    and business-segments axis. Labels must be authoritative, caller supplied
    mappings from exact member QName to filing-disclosed segment label.
    Reject mixed taxonomy concepts, duplicate conflicts,
    partial sums, and missing labels. Reconciliation items are NOT segments.
    Optional exact member/tag overrides are review-only unless independently
    verified against that issuer's current taxonomy and source disclosure.
    """
    if _root is None or _namespaces is None:
        root,ns=parse_xbrl(raw)
    else:root,ns=_root,_namespaces
    if root.tag!='{'+_XBRLI+'}xbrl':return None
    # Reject duplicate context/unit identifiers rather than silently replacing definitions.
    ids=[n.get('id') for n in root if n.tag in ('{'+_XBRLI+'}context','{'+_XBRLI+'}unit')]
    if None in ids or len(ids)!=len(set(ids)):return None
    normalized={}
    for key,label in reported_labels.items():
        k=_canonical_qname(key,ns)
        if k is None:continue
        if k in normalized and normalized[k]!=label:return None
        normalized[k]=label
    reported_labels=normalized
    if not _iso(start) or not _iso(end) or start>=end: return None
    ctx={}; qualified_contexts=set(); geographic_contexts={}; units=set()
    for x in root:
        n=_local(x.tag)
        if n=='context' and x.tag=='{'+_XBRLI+'}context':
            if not _issuer_context(x,issuer_cik): continue
            if (_text(x,'period/startDate'),_text(x,'period/endDate'))!=(start,end): continue
            members=[d for d in x.iter() if _local(d.tag) in ('explicitMember','typedMember')]
            if any(d.tag!='{'+_XBRLDI+'}explicitMember' for d in members): continue
            if any(_canonical_qname(d.get('dimension'),ns) is None or _canonical_qname((d.text or '').strip(),ns) is None for d in members):continue
            if len(members)==0:
                # Do not accept non-dimensional segment/scenario qualifiers.
                if any(list(d) for d in x.iter() if _local(d.tag) in ('segment','scenario')): continue
                ctx[x.get('id')]=None
            else:
                # Some issuers report a business member within an explicit
                # operating-segment consolidation context (e.g. NVIDIA).
                # Only this known non-geographic qualifier is accepted.
                qualifiers=[d for d in members if (_canonical_qname(d.get('dimension'),ns)=='srt:ConsolidationItemsAxis'
                            and _canonical_qname((d.text or '').strip(),ns)=='us-gaap:OperatingSegmentsMember')]
                remaining=[d for d in members if d not in qualifiers]
                if len(qualifiers)==1 and not remaining:
                    ctx[x.get('id')]=('srt:ConsolidationItemsAxis','us-gaap:OperatingSegmentsMember')
                    continue
                if len(members)==1 and _canonical_qname(members[0].get('dimension'),ns)=='srt:ConsolidationItemsAxis':
                    member=_canonical_qname((members[0].text or '').strip(),ns)
                    if member in {'us-gaap:CorporateNonSegmentMember','us-gaap:IntersegmentEliminationMember','us-gaap:MaterialReconcilingItemsMember','srt:ConsolidationEliminationsMember'} or _local(member) in ('CorporateAndReconcilingItemsMember','CorporateReconcilingItemsAndEliminationsMember','CorporateAndEliminationsMember','EliminationsAndReconcilingItemsMember'):
                        ctx[x.get('id')]=('srt:ConsolidationItemsAxis',member)
                        continue
                # Exact, exhaustive standard U.S./Non-U.S. geography partition
                # of a single business segment. No country-name inference.
                if len(members)==2 and not qualifiers:
                    dm={_canonical_qname(d.get('dimension'),ns):_canonical_qname((d.text or '').strip(),ns) for d in members}
                    if set(dm)=={'srt:StatementGeographicalAxis','us-gaap:StatementBusinessSegmentsAxis'} and dm['srt:StatementGeographicalAxis'] in ('country:US','us-gaap:NonUsMember'):
                        geographic_contexts[x.get('id')]=(('us-gaap:StatementBusinessSegmentsAxis',dm['us-gaap:StatementBusinessSegmentsAxis']),dm['srt:StatementGeographicalAxis'])
                if len(qualifiers)>1 or len(remaining)!=1: continue
                d=remaining[0]; dim=_canonical_qname(d.get('dimension'),ns); value=_canonical_qname((d.text or '').strip(),ns)
                if dim in {'us-gaap:'+ax for ax in _AXES} and value:
                    ctx[x.get('id')]=(dim,value)
                    if qualifiers: qualified_contexts.add(x.get('id'))
        elif n=='unit' and x.tag=='{'+_XBRLI+'}unit':
            measures=_children(x,'measure')
            if len(measures)==1 and len(x)==1 and measures[0].tag=='{'+_XBRLI+'}measure' and _canonical_qname((measures[0].text or '').strip(),ns)=='iso4217:USD':
                units.add(x.get('id'))
    reconciliation_members=reconciliation_members or {}
    def custom_concept_label(tag):
        if not tag.startswith('{') or '}' not in tag:return None
        uri,local=tag[1:].split('}',1)
        supported={
            'RevenuesNetOfInterestExpenseFullTaxEquivalentBasis':r'revenue.*full tax equivalent|full tax equivalent.*revenue',
            'InterestIncomeExpenseNetFullTaxEquivalentBasisAfterTax':r'interest.*full tax equivalent.*after tax',
            'RevenueForReportableSegments':r'revenue.*reportable segments.*external customers'}
        if local not in supported:return None
        # Require one exact current-filing namespace concept binding and
        # authoritative standard label + documentation (no ticker profile).
        labels={reported_labels[p+':'+local] for p,uris in ns.items() if p and uris=={uri} and p+':'+local in reported_labels}
        if len(labels)!=1:return None
        label=next(iter(labels))
        return label if re.search(supported[local],label,re.I) else None
    groups={}; qualified_groups={}; geo_groups={}; geo_derived=set()

    for fact in root:
        concept=_local(fact.tag)
        if ((concept not in _REVENUE or not re.match(r'^\{https?://fasb\.org/us-gaap/\d{4}\}',fact.tag)) and fact.tag not in exact_revenue_tags and custom_concept_label(fact.tag) is None) or fact.get('unitRef') not in units or (fact.get('contextRef') not in ctx and fact.get('contextRef') not in geographic_contexts): continue
        amount=_num(fact.text)
        if amount is None: continue
        if fact.get('contextRef') in geographic_contexts:
            dim,area=geographic_contexts[fact.get('contextRef')]
            geo_groups.setdefault(fact.tag,{}).setdefault(dim,{}).setdefault(area,set()).add(amount)
            continue
        # Keep exact concept namespace distinct.
        groups.setdefault(fact.tag,{}).setdefault(ctx[fact.get('contextRef')],set()).add(amount)
        if fact.get('contextRef') in qualified_contexts:
            qualified_groups.setdefault(fact.tag,{}).setdefault(ctx[fact.get('contextRef')],set()).add(amount)
    # Explicit operating-consolidation qualifier identifies the reported segment
    # rows; unqualified rollups (e.g. Optum) are not additional segments. Prefer
    # qualified group only when independently reconciled to consolidated total.
    for concept,qualified in qualified_groups.items():
        groups[concept]={d:v for d,v in groups[concept].items() if d is None or _local(d[0]) not in _AXES}
        groups[concept].update(qualified)
    # Recover totals solely from the disclosed U.S./Non-U.S. pair for
    # every segment, with independently reported operating subtotal witness.
    # This fallback cannot displace any direct segment fact.
    for concept,partitions in geo_groups.items():
        facts=groups.get(concept,{})
        operating=('srt:ConsolidationItemsAxis','us-gaap:OperatingSegmentsMember')
        if not facts or any(d is not None and _local(d[0]) in _AXES for d in facts):continue
        if len(partitions)<2 or len(facts.get(operating,set()))!=1:continue
        if any(set(parts)!={'country:US','us-gaap:NonUsMember'} or any(len(v)!=1 for v in parts.values()) for parts in partitions.values()):continue
        rows={d:sum(next(iter(v)) for v in parts.values()) for d,parts in partitions.items()}
        if sum(rows.values())!=next(iter(facts[operating])):continue
        facts.update({d:{v} for d,v in rows.items()});geo_derived.add(concept)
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
    external=unseg('RevenueForReportableSegments')
    regulated=unseg('RegulatedAndUnregulatedOperatingRevenue')
    fte=unseg('RevenuesNetOfInterestExpenseFullTaxEquivalentBasis')
    fte_adjustment=unseg('InterestIncomeExpenseNetFullTaxEquivalentBasisAfterTax')
    reportable_count=reported_segment_count(root,end,issuer_cik)
    for concept,facts in groups.items():
        tag=_local(concept)
        # Financial institutions report broader net revenues; customer-contract
        # amounts alone are a subset, not a complete business revenue breakdown.
        if net is not None and tag!='RevenuesNetOfInterestExpense': continue
        if tag in ('RevenueNotFromContractWithCustomer','OtherIncome','InterestIncomeExpenseNetFullTaxEquivalentBasisAfterTax'): continue
        if regulated is not None and tag!='RegulatedAndUnregulatedOperatingRevenue':continue
        if fte is not None and tag!='RevenuesNetOfInterestExpenseFullTaxEquivalentBasis':continue
        if external is not None and tag!='RevenueForReportableSegments':continue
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
        fte_cross=[]
        if tag=='RevenuesNetOfInterestExpenseFullTaxEquivalentBasis':
            if broad is None or fte_adjustment is None or fte-fte_adjustment!=broad:continue
            label=next((custom_concept_label(k) for k in groups if _local(k)=='InterestIncomeExpenseNetFullTaxEquivalentBasisAfterTax' and custom_concept_label(k)),None)
            if not label or not re.search(r'FTE|tax.equivalent',label,re.I):continue
            fte_cross=[(label.split(' | ',1)[0],-fte_adjustment)]
        # OperatingSegmentsMember is a standard subtotal, CorporateNonSegmentMember
        # is a standard non-reportable reconciliation under consolidation axis.
        operating=('srt:ConsolidationItemsAxis','us-gaap:OperatingSegmentsMember')
        corporate=('srt:ConsolidationItemsAxis','us-gaap:CorporateNonSegmentMember')
        subtotal_dims=[d for d in facts if d is not None and (d==operating or d in reported_subtotals or d[1] in reported_subtotals)]
        adj_names=dict(reconciliation_members)
        standards=[corporate,('srt:ConsolidationItemsAxis','us-gaap:IntersegmentEliminationMember'),
                   ('srt:ConsolidationItemsAxis','us-gaap:MaterialReconcilingItemsMember'),('srt:ConsolidationItemsAxis','srt:ConsolidationEliminationsMember')]
        customs=[d for d in facts if d is not None and d[0]=='srt:ConsolidationItemsAxis' and _local(d[1]) in ('CorporateReconcilingItemsAndEliminationsMember','CorporateAndEliminationsMember')]
        if customs and (len(customs)!=1 or (operating not in facts and reportable_count is None)):continue
        if any(not re.search(r'corporate|all other|eliminations',reported_labels.get(d[1],''),re.I) for d in customs):continue
        standards+=customs
        if tag=='RevenueForReportableSegments':
            if broad is None or external!=broad:continue
            special=('srt:ConsolidationItemsAxis','us-gaap:MaterialReconcilingItemsMember')
            if special in facts: subtotal_dims.append(special);standards.remove(special)
        # Explicitly reported reportable-segment subtotal can delimit an
        # additional nonreportable "All Other Segment"; only when both exact
        # witnesses are observed, never reclassify a legitimate reportable Other.
        reportable_sub=('us-gaap:StatementBusinessSegmentsAxis','us-gaap:ReportableSegmentAggregationBeforeOtherOperatingSegmentMember')
        all_other=('us-gaap:StatementBusinessSegmentsAxis','us-gaap:AllOtherSegmentsMember')
        if reportable_sub in facts:
            if reportable_sub not in subtotal_dims:subtotal_dims.append(reportable_sub)
            if all_other in facts:
                label=reported_labels.get(all_other[1])
                if not label or not re.search(r'all other',label,re.I):continue
                adj_names[all_other]=label
        inter=('srt:ConsolidationItemsAxis','us-gaap:IntersegmentEliminationMember')
        combined=[d for d in facts if d is not None and d[0]=='srt:ConsolidationItemsAxis' and _local(d[1])=='EliminationsAndReconcilingItemsMember']
        if combined:
            if len(combined)!=1 or not all(len(facts.get(d,set()))==1 for d in (combined[0],corporate,inter)):continue
            d=combined[0];label=reported_labels.get(d[1]); a=next(iter(facts[corporate]));e=next(iter(facts[inter]));both=next(iter(facts[d]))
            if not label or not re.search(r'eliminations.*reconciling|reconciling.*eliminations',label,re.I):continue
            if both!=a-abs(e):continue
            # Include only explicitly reported combined reconciliation, not
            # its components; their identities are verified subtotal witnesses.
            standards=[k for k in standards if k not in (corporate,inter)]
            adj_names[d]=label
            # These are component facts, not revenue segments or separate adjustments.
            # Store outside candidate facts once the combined value is proven.
            facts={k:v for k,v in facts.items() if k not in (corporate,inter)}
        if any(d in facts and not reported_labels.get(d[1]) for d in standards): continue
        for d in standards:
            if d in facts: adj_names[d]=reported_labels[d[1]]
        corporate_other=('us-gaap:StatementBusinessSegmentsAxis','us-gaap:CorporateAndOtherMember')
        if corporate_other in facts:
            other_segments=[d for d in facts if d is not None and d[0]=='us-gaap:StatementBusinessSegmentsAxis' and d!=corporate_other and d not in subtotal_dims]
            if reportable_count is not None and reportable_count==len(other_segments) and 'corporate' in reported_labels.get(corporate_other[1],'').lower():
                adj_names[corporate_other]=reported_labels[corporate_other[1]]
            elif reportable_count!=len(other_segments)+1:continue
        adj_dims=[d for d in facts if d is not None and d in adj_names]
        dims=[d for d in facts if d is not None and d not in subtotal_dims and d not in adj_names]
        if len(dims)<2 or len({d[0] for d in dims})!=1: continue
        if any(len(facts[d])!=1 or d[1] not in reported_labels for d in dims): continue
        if any(len(facts[d])!=1 for d in subtotal_dims+adj_dims): continue
        entries=sorted((reported_labels[d[1]],next(iter(facts[d]))) for d in dims)
        adjustments=sorted((adj_names[d],next(iter(facts[d]))) for d in adj_dims)+cross
        subtotal=sum(n for _,n in entries)
        # For retail-style reporting, net sales and membership/other income may
        # be reported independently; only recover a corporate other-income
        # adjustment when each operating segment AND consolidated equation hold.
        if tag=='Revenues' and not adjustments and subtotal!=next(iter(total)):
            def one_group(local):
                matches=[f for k,f in groups.items() if _local(k)==local]
                return matches[0] if len(matches)==1 else None
            sales=one_group('RevenueFromContractWithCustomerExcludingAssessedTax')
            other=one_group('OtherIncome')
            if sales and other and len(sales.get(None,set()))==len(other.get(None,set()))==1:
                if next(iter(sales[None]))+next(iter(other[None]))==next(iter(total)):
                    extras=[d for d in other if d is not None and _local(d[0])=='ConsolidationItemsAxis' and _local(d[1])=='CorporateAndReconcilingItemsMember']
                    segs=set(dims)
                    if len(extras)==1 and len(other[extras[0]])==1 and extras[0][1] in reported_labels and re.search(r'\b(?:corporate|reconciling)\b',reported_labels[extras[0][1]],re.I) and all(len(sales.get(d,set()))==len(other.get(d,set()))==1 and next(iter(sales[d]))+next(iter(other[d]))==next(iter(facts[d])) for d in segs):
                        d=extras[0]; n=next(iter(other[d]))
                        if set(k for k in sales if k is not None)==segs and set(k for k in other if k is not None)==segs|{d} and sum(next(iter(sales[k])) for k in segs)==next(iter(sales[None])) and sum(next(iter(other[k])) for k in segs)+n==next(iter(other[None])) and subtotal+n==next(iter(total)):
                            adjustments=[(reported_labels[d[1]],n)]
        if any(next(iter(facts[d]))!=subtotal for d in subtotal_dims): continue
        t=next(iter(total))
        if fte_cross:
            if subtotal+sum(n for _,n in adjustments)!=t:continue
            adjustments+=fte_cross;t=broad
        if reportable_count is not None and customs and len(entries)!=reportable_count:continue
        if cross and facts.get(None) and facts[None]!={subtotal}: continue
        managed=tag=='RevenuesNetOfInterestExpense' and ('srt:ConsolidationItemsAxis','us-gaap:MaterialReconcilingItemsMember') in adj_dims and any(
            _local(f.tag) in ('SegmentReportingDisclosureTextBlock','ScheduleOfSegmentReportingInformationBySegmentTextBlock') and
            all(term in (f.text or '').lower() for term in ('managed basis','gaap','reclassifications')) for f in root)
        basis=source_basis or ('Reported FTE segment net revenue (non-GAAP); explicit tax-equivalent adjustment reconciles to GAAP revenue' if fte_cross else 'Reported external segment revenue; reconciled to consolidated revenue' if tag=='RevenueForReportableSegments' else 'Reported regulated/unregulated operating revenue' if tag=='RegulatedAndUnregulatedOperatingRevenue' else 'Reported managed-basis segment net revenue (non-GAAP); explicit adjustments reconcile to reported US GAAP net revenue' if managed else 'Reported segment net revenue, net of interest expense; reconciling items shown separately' if ('srt:ConsolidationItemsAxis','us-gaap:MaterialReconcilingItemsMember') in adj_dims else 'Reported segment net revenue, net of interest expense' if tag=='RevenuesNetOfInterestExpense' else 'Reported customer-contract segment revenue; separately reported non-contract reconciliation' if cross else 'Reported segment revenue')
        if combined: basis='Reported reportable-segment revenue including intersegment sales; explicit combined eliminations/reconciling items shown separately'
        candidate=reconcile_segment_table(entries,adjustments,t,basis=basis,reported_subtotal=subtotal if subtotal_dims else None)
        if candidate:
            candidate['segmentPeriod'].update(start=start,end=end,currency='USD',factTag=concept)
            if cross: candidate['segmentPeriod']['reconciliationFactTag']='RevenueNotFromContractWithCustomer'
            if managed: candidate['segmentPeriod']['managedBasis']=True
            if concept in geo_derived:
                candidate['segmentPeriod']['basis']='Reported segment revenues summed from exact U.S./Non-U.S. rows; separately reported corporate and intersegment adjustments'
                candidate['segmentPeriod']['calculation']='sum of disclosed exhaustive geography partition; reconciled to reported operating subtotal'
            elif corporate in adj_dims: candidate['segmentPeriod']['reconciliationDimension']='us-gaap:CorporateNonSegmentMember'
            candidates.append(candidate)
    # Multiple revenue tags with identical displayed facts are acceptable,
    # but never choose between disagreeing candidate presentations.
    if not candidates: return None
    compare=lambda c:(c['segments'],c['segmentReconciliation'],c['segmentPeriod']['reportedSegmentTotal'],c['segmentPeriod']['consolidatedTotal'])
    if any(compare(c)!=compare(candidates[0]) for c in candidates): return None
    return candidates[0]

def segment_structure(raw,*,end,issuer_cik,_root=None):
    root=_root if _root is not None else _parse(raw)
    if not _iso(end): return None
    contexts=set()
    for n in root:
        if n.tag!='{'+_XBRLI+'}context' or not _issuer_context(n,issuer_cik): continue
        if _text(n,'period/endDate')!=end and _text(n,'period/instant')!=end: continue
        if any(_local(x.tag) in ('explicitMember','typedMember') for x in n.iter()):continue
        contexts.add(n.get('id'))
    vals={_num(n.text) for n in root if _local(n.tag)=='NumberOfReportableSegments' and re.match(r'^\{https?://fasb\.org/us-gaap/\d{4}\}',n.tag)
          and n.get('contextRef') in contexts}
    if vals!={Decimal(1)}: return None
    return {'reportableCount':1,'end':end,'basis':'SEC filing NumberOfReportableSegments; no separately verified segment revenue allocation'}

_CODES={
 'P':'Purchase (open market or private)','S':'Sale (open market or private)',
 'A':'Grant, award or other acquisition','D':'Disposition to issuer',
 'F':'Tax/exercise withholding or delivery','M':'Exercise or conversion of derivative',
 'G':'Gift','C':'Conversion','E':'Expiration','H':'Expiration or cancellation',
 'I':'Discretionary transaction','J':'Other (see filing)','K':'Equity swap or similar',
 'L':'Small acquisition','O':'Out-of-the-money exercise','U':'Tender disposition',
 'W':'Acquisition or disposition by will or descent','X':'In-the-money exercise',
 'Z':'Deposit or withdrawal from voting trust','V':'Voluntary reporting code'}

def form4_identity(raw,*,issuer_cik,filing_date,official_url):
    """Public filing family evidence; not transaction-level reconciliation.
    SEC amendments may contain only omitted/corrected rows, so even a matched
    family is not a license to add or replace rows automatically."""
    root=_parse(raw)
    if _local(root.tag)!='ownershipDocument' or not _official_xml_url(official_url) or not _iso(filing_date):return None
    form=_text(root,'documentType')
    cik=_text(root,'issuer/issuerCik')
    if form not in ('4','4/A') or not cik or not cik.isdigit() or int(cik)!=int(issuer_cik):return None
    period=_iso(_text(root,'periodOfReport'))
    owners=[]
    for x in _children(root,'reportingOwner'):
        person=_text(x,'reportingOwnerId/rptOwnerCik')
        if not person or not person.isdigit():return None
        owners.append(str(int(person)))
    if not period or period>filing_date or not owners or len(set(owners))!=len(owners):return None
    original=_iso(_text(root,'dateOfOriginalSubmission'))
    if form=='4/A' and (not original or original>filing_date):return None
    return {'issuerCik':int(cik),'ownerCiks':sorted(owners),'form':form,'reportingPeriod':period,'filed':filing_date,
            'originalFiled':original,'url':official_url}

def associate_form4_amendment(original,amendment):
    """Inputs are independently parsed identities; exact original report/date
    and owner set required. Output remains advisory, never a transaction merge."""
    if not original or not amendment or original.get('form')!='4' or amendment.get('form')!='4/A':return None
    if any(original.get(k)!=amendment.get(k) for k in ('issuerCik','ownerCiks','reportingPeriod')):return None
    if not original.get('filed') or amendment.get('originalFiled')!=original['filed'] or amendment.get('filed','')<original['filed']:return None
    return {'status':'matched filing family; transaction corrections require review',
            'originalUrl':original['url'],'amendmentUrl':amendment['url'],'mergeAuthorized':False}

def extract_form4(raw,*,issuer_cik,filing_date,official_url):
    """Extract transaction rows only; holdings are not transactions. No inferred
    ownership percentages. P/S is not proof of exchange/open-market execution."""
    root=_parse(raw)
    if _local(root.tag)!='ownershipDocument' or _text(root,'documentType') not in ('4','4/A'): return []
    cik=_text(root,'issuer/issuerCik')
    if not cik or not cik.isdigit() or int(cik)!=int(issuer_cik) or not _iso(filing_date): return []
    if not _official_xml_url(official_url): return []
    owners=[]; owner_ciks=[]
    for x in _children(root,'reportingOwner'):
        name=_text(x,'reportingOwnerId/rptOwnerName')
        if name:
            owners.append(name)
            person_cik=_text(x,'reportingOwnerId/rptOwnerCik')
            if person_cik and person_cik.isdigit(): owner_ciks.append(str(int(person_cik)))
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
                result.append({'name':' / '.join(owners),'reportingOwnerCiks':owner_ciks,'date':dt,'filed':filing_date,'filingDate':filing_date,'form':_text(root,'documentType'),'notSubjectToSection16':True if _text(root,'notSubjectToSection16') in ('1','true') else False if _text(root,'notSubjectToSection16') in ('0','false') else None,'reportingPeriod':_iso(_text(root,'periodOfReport')),'code':code,
                               'transactionType':_CODES.get(code,'Other or unknown (see filing)'),
                               'description':_CODES.get(code,'Other or unknown (see filing)'),
                               'shares':_json_num(qty) if qty is not None and qty>=0 else None,
                               'pricePerShare':_json_num(price) if price is not None and price>=0 else None,
                               'value':_json_num(value),'security':security,'securityType':kind,
                               'filingPlan10b5':True if _text(root,'aff10b5One') in ('1','true') else False if _text(root,'aff10b5One') in ('0','false') else None,
                               'equitySwapInvolved':True if _text(row,'transactionCoding/equitySwapInvolved') in ('1','true') else False if _text(row,'transactionCoding/equitySwapInvolved') in ('0','false') else None,
                               'acquiredDisposed':side,'acquiredDisposedDescription':{'A':'Acquired','D':'Disposed'}.get(side),
                               'ownershipNature':owner,'ownershipNatureDescription':{'D':'Direct','I':'Indirect'}.get(owner),
                               'natureOfOwnership':_text(row,'ownershipNature/natureOfOwnership/value'),
                               'underlyingSecurity':_text(row,'underlyingSecurity/underlyingSecurityTitle/value') if kind=='derivative' else None,
                               'underlyingShares':_json_num(_num(_text(row,'underlyingSecurity/underlyingSecurityShares/value'))) if kind=='derivative' else None,'amendment':_text(root,'documentType')=='4/A','originalFiled':_iso(_text(root,'dateOfOriginalSubmission')) if _text(root,'documentType')=='4/A' else None,
                               'footnotes':[{'id':ref,'text':note_map.get(ref)} for ref in refs],
                               'valueBasis':'shares × reported price; may reflect a weighted average; excludes fees' if value is not None else None,
                               'url':official_url})
    for i,row in enumerate(result,1): row['filingRow']=i
    return result
