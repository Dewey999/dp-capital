"""Supplemental latest 10-Q balance sheet cash/current ratio.
Uses caller's already-parsed SEC filing instance. No fetch, no merge or derived
TTM/debt ratio. Distinct reported cash precisions may be reconciled only when
one finer reported fact interval is entirely contained by every coarser
same-context interval. No rounded figure or unknown precision is manufactured.
"""
import hashlib,re
from decimal import Decimal,InvalidOperation
from latest_statement_evidence import (_latest_period,_scope,_unit,_member,_symbol,_cik,_I,_ID,_GAAP,_DEI,_NIL,_METADATA,_MAX)
TAGS={"CashAndCashEquivalentsAtCarryingValue":"cash","AssetsCurrent":"currentAssets","LiabilitiesCurrent":"currentLiabilities"}
def interval(value,decimals):
    if decimals=="INF":return value,value
    if not re.fullmatch(r"-?\d{1,2}",decimals):return None
    d=int(decimals)
    if not -12<=d<=8:return None
    half=Decimal(".5")*Decimal(10)**(-d)
    return value-half,value+half
def evidence(facts):
    if not facts:return None
    values={r[0] for r in facts}
    rows=sorted(facts,key=lambda r:(-int(r[1]) if r[1]!="INF" else -100,r[2],r[3]))
    value,decimals,ctx,fid,tag=rows[0]
    proof={"value":int(value),"tag":tag,"unit":"USD","decimals":decimals,"contextRef":ctx,"factId":fid}
    if len(values)==1:return proof
    # Distinct values are acceptable ONLY as declared rounding of the same
    # exact context and taxonomy fact; finest entire interval contained.
    if len({r[2] for r in rows})!=1:return None
    narrow=interval(value,decimals)
    if not narrow:return None
    for v,d,c,f,t in rows:
        bounds=interval(v,d)
        if not bounds or not bounds[0]<=narrow[0]<=narrow[1]<=bounds[1]:return None
    proof["precisionWitnesses"]=[{"value":int(v),"decimals":d,"contextRef":c,"factId":f} for v,d,c,f,t in rows]
    proof["method"]="most_precise_reported_fact_with_contained_rounding_interval"
    return proof

def extract_latest_health_evidence(raw,root,namespaces,*,submissions,ticker,cik,latest,source_url,asof):
    ticker=_symbol(ticker)
    if not isinstance(raw,bytes) or len(raw)>12_000_000 or getattr(root,"tag",None)!=_I+"xbrl" or not isinstance(namespaces,dict):return None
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
            if segment is not None:scopes[eid]=(start,_member(segment,namespaces))
        else:units[eid]=_unit(n,namespaces)
    meta={};fields={};tax={}
    for n in root:
        if not isinstance(n.tag,str) or not n.tag.startswith("{"):continue
        uri,_,local=n.tag[1:].partition("}")
        ctx=n.get("contextRef")
        if ctx not in scopes:continue
        start,member=scopes[ctx]
        if member!="dimensionless":continue
        if _DEI.fullmatch(uri) and local in _METADATA and isinstance(n.text,str) and not len(n) and n.get(_NIL) not in ("true","1"):
            meta.setdefault(ctx,{}).setdefault(local,set()).add(" ".join(n.text.split()))
            continue
        if start is not None or not _GAAP.fullmatch(uri) or local not in TAGS:continue
        unit=units.get(n.get("unitRef"));decimals=n.get("decimals","");val=(n.text or "").strip();fid=n.get("id","")
        if unit!="USD" or len(n) or n.get(_NIL) in ("true","1") or n.get("precision") is not None or not _ID.fullmatch(fid):return None
        if not re.fullmatch(r"\+?[0-9]{1,24}(?:\.0{1,12})?",val):return None
        try:value=Decimal(val)
        except InvalidOperation:return None
        if not value.is_finite() or not 0<=value<=_MAX or value!=value.to_integral_value() or not interval(value,decimals):return None
        fields.setdefault(TAGS[local],set()).add((value,decimals,ctx,fid,local));tax.setdefault(local,set()).add(uri)
    if len(meta)!=1 or any(len(v)!=1 for v in tax.values()):return None
    header=next(iter(meta.values()))
    if set(header)!=_METADATA or any(len(v)!=1 for v in header.values()):return None
    h={k:next(iter(v)) for k,v in header.items()}
    if h["DocumentType"]!="10-Q" or h["DocumentFiscalPeriodFocus"] not in ("Q1","Q2","Q3") or h["DocumentPeriodEndDate"]!=report_end or h["AmendmentFlag"] not in ("false","0") or not _cik(h["EntityCentralIndexKey"],cik):return None
    result={}
    for field,rows in fields.items():
        e=evidence(rows)
        if e:result[field]=e
    if "currentAssets" in result and "currentLiabilities" in result and result["currentLiabilities"]["value"]>0:
        result["currentRatio"]={"value":result["currentAssets"]["value"]/result["currentLiabilities"]["value"],"method":"reported_current_assets_divided_by_current_liabilities","unit":"ratio"}
    if not ("cash" in result or "currentRatio" in result):return None
    return {"method":"exact_latest_filing_balance_sheet","status":"supplemental_not_merged","form":"10-Q","issuerCik":cik,"ticker":ticker,
            "end":report_end,"filed":latest["date"],"accession":latest["accession"],"source":source_url,
            "sourceSHA256":hashlib.sha256(raw).hexdigest(),"fields":result}
