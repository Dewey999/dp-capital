"""Optional same-filing unrestricted-cash reconciliation. No extra fetch.
Only exact parent aggregate minus explicitly reported restricted cash,
with independently reported same-axis carrying-cash sum and strict identity.
No use of bank reserve balances, cash equivalents alone, investment assets,
or debt/net-cash ratios.
"""
import hashlib,re
from decimal import Decimal,InvalidOperation
from latest_statement_evidence import (_latest_period,_scope,_unit,_member,_symbol,_cik,_I,_ID,_GAAP,_DEI,_NIL,_METADATA,_MAX)
from latest_health_evidence import evidence,interval
TOTAL="CashCashEquivalentsRestrictedCashAndRestrictedCashEquivalents"
RESTRICTED="RestrictedCashAndCashEquivalents"
CASH="CashAndCashEquivalentsAtCarryingValue"
D="{http://xbrl.org/2006/xbrldi}"
SRT=re.compile(r"https?://fasb\.org/srt/[0-9]{4}")

def qname(text,namespaces):
    if not isinstance(text,str) or text.count(":")!=1:return None
    prefix,local=text.split(":")
    uris=namespaces.get(prefix,set())
    if len(uris)!=1 or not re.fullmatch(r"[A-Za-z_][A-Za-z0-9_.-]{0,200}",local):return None
    return next(iter(uris)),local

def partition(segment,namespaces):
    if segment is False:return None
    if len(segment)!=1:return False
    m=segment[0]
    if m.tag!=D+"explicitMember" or len(m):return False
    axis=qname(m.get("dimension"),namespaces);member=qname(m.text,namespaces)
    if not axis or not member or not SRT.fullmatch(axis[0]) or axis[1]!="ProductOrServiceAxis":return False
    # Only a same single reporting axis; no multi-axis mixes, country,
    # acquisition, classes, or parent/subsidiary aggregation.
    if not member[1].endswith("Member") or member[0]==axis[0]:return False
    return axis,member

def extract_cash_reconciliation(raw,root,namespaces,*,submissions,ticker,cik,latest,source_url,asof):
    ticker=_symbol(ticker)
    if not isinstance(raw,bytes) or len(raw)>12_000_000 or getattr(root,"tag",None)!=_I+"xbrl" or not isinstance(namespaces,dict):return None
    if not all(k.encode() in raw for k in (TOTAL,RESTRICTED,CASH)):return None
    end=_latest_period(submissions,cik,ticker,latest,source_url,asof)
    if not end:return None
    report_end=end.isoformat();scopes={};units={};seen=set()
    for n in root:
        if n.tag not in (_I+"context",_I+"unit"):continue
        eid=n.get("id","")
        if not _ID.fullmatch(eid) or eid in seen:return None
        seen.add(eid)
        if n.tag==_I+"context":
            start,segment=_scope(n,cik,report_end)
            if segment is not None:scopes[eid]=(start,segment)
        else:units[eid]=_unit(n,namespaces)
    meta={};fields={};parts={};tax={};other_carrying=False
    for n in root:
        uri,_,local=n.tag[1:].partition("}")
        ctx=n.get("contextRef")
        if ctx not in scopes:continue
        start,segment=scopes[ctx]
        if segment is False and _DEI.fullmatch(uri) and local in _METADATA and isinstance(n.text,str) and not len(n) and n.get(_NIL) not in ("true","1"):
            meta.setdefault(ctx,{}).setdefault(local,set()).add(" ".join(n.text.split()));continue
        if start is not None or not _GAAP.fullmatch(uri) or local not in (TOTAL,RESTRICTED,CASH):continue
        member=partition(segment,namespaces)
        if member is False:
            if local==CASH:other_carrying=True
            continue
        if member and local!=CASH:continue
        val=(n.text or "").strip();dec=n.get("decimals","");fid=n.get("id","")
        if units.get(n.get("unitRef"))!="USD" or len(n) or n.get(_NIL) in ("true","1") or n.get("precision") is not None or not _ID.fullmatch(fid) or not re.fullmatch(r"\+?[0-9]{1,24}(?:\.0{1,12})?",val):return None
        try:value=Decimal(val)
        except InvalidOperation:return None
        if not value.is_finite() or not 0<=value<=_MAX or not interval(value,dec):return None
        tax.setdefault(local,set()).add(uri)
        key=member if member else local
        (parts if member else fields).setdefault(key,set()).add((value,dec,ctx,fid,local))
    if other_carrying or CASH in fields or len(meta)!=1 or any(len(v)!=1 for v in tax.values()):return None
    head=next(iter(meta.values()))
    if set(head)!=_METADATA or any(len(v)!=1 for v in head.values()):return None
    h={k:next(iter(v)) for k,v in head.items()}
    if h["DocumentType"]!="10-Q" or h["DocumentFiscalPeriodFocus"] not in ("Q1","Q2","Q3") or h["DocumentPeriodEndDate"]!=report_end or h["AmendmentFlag"] not in ("false","0") or not _cik(h["EntityCentralIndexKey"],cik):return None
    if set(fields)!={TOTAL,RESTRICTED} or not 2<=len(parts)<=12 or len({k[0] for k in parts})!=1:return None
    # Identical displayed precision across the independent equation; no
    # invented exactness by mixing finer/coarser different source amounts.
    def exact(rows):
        if len({r[:3] for r in rows})!=1:return None
        return evidence(rows)
    total=exact(fields[TOTAL]);restricted=exact(fields[RESTRICTED])
    if not total or not restricted or total["contextRef"]!=restricted["contextRef"]:return None
    components=[]
    for (axis,member),rows in sorted(parts.items()):
        f=exact(rows)
        if not f:return None
        components.append({**f,"axis":{"namespace":axis[0],"name":axis[1]},"member":{"namespace":member[0],"name":member[1]}})
    if len({total["decimals"],restricted["decimals"],*(f["decimals"] for f in components)})!=1:return None
    cash=total["value"]-restricted["value"]
    if cash<0 or cash!=sum(f["value"] for f in components):return None
    return {"ticker":ticker,"issuerCik":cik,"end":report_end,"filed":latest["date"],"accession":latest["accession"],"source":source_url,"sourceSHA256":hashlib.sha256(raw).hexdigest(),"currency":"USD","status":"supplemental_not_merged","method":"parent_cash_less_restricted_corroborated_by_reported_carrying_cash_components","cash":cash,"basis":"Calculated from reported parent cash including restricted cash, less separately reported restricted cash; exact independently matching reported operating-group carrying cash sum; as reported, not unrounded or bank reserve cash.","aggregate":total,"restricted":restricted,"components":components}
