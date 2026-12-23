"""Optional recognized-borrowing receipt using SEC instance already in memory.
No extra fetch, no generic debt inference from short-term or long-term labels
alone. Requires independent carrying-value disclosure, explicit date/current
debt definition, same filing consolidated numeric tags, exact amounts.
"""
import hashlib,re
from decimal import Decimal,InvalidOperation
from html.parser import HTMLParser
from latest_statement_evidence import (_latest_period,_scope,_unit,_member,_symbol,_cik,_I,_ID,_GAAP,_DEI,_NIL,_METADATA,_MAX)
from reported_quarter_financials import ContextTables,date_pattern,scalar,expand

TAGS={"ShortTermBorrowings":"current","LongTermDebtNoncurrent":"noncurrent","CashAndCashEquivalentsAtCarryingValue":"cash","StockholdersEquity":"equity"}
class Text(HTMLParser):
    def __init__(self):super().__init__(convert_charrefs=True);self.parts=[]
    def handle_data(self,value):
        if value.strip():self.parts.append(" ".join(value.split()))

def carrying_table(text,end):
    """Only a named carrying-vs-fair-value financial liability table confirmed
    on the balance-sheet date, with current debt balance explicitly described
    by issuer. Extract current loans/notes and noncurrent debt total, never
    instrument details or estimated fair value."""
    if not isinstance(text,str) or len(text)>1_000_000:return None
    parser=ContextTables()
    try:parser.feed(text)
    except (ValueError,TypeError):return None
    date_rx=date_pattern(end)
    current_phrase=re.compile(r"\bcurrent debt balance as of\s+(.{0,50}?)\s+includes?\b",re.I)
    excluded_scope=re.compile(r"discontinued operations|disposal group|acquired business|acquisition date|held for sale|unconsolidated (?:entity|subsidiary)|pro forma",re.I)
    candidates=[]
    for j,table in enumerate(parser.tables):
        context=parser.contexts[j]
        if not re.search(r"financial liabilities (?:are )?held at carrying amount on the consolidated balance sheet as of",context,re.I) or not date_rx.search(context) or excluded_scope.search(context):continue
        following=parser.contexts[j+1] if j+1<len(parser.contexts) else " ".join(parser.between)
        # Only the paragraph immediately following this exact table, not an
        # unrelated sentence elsewhere in the broad fair-value disclosure.
        if excluded_scope.search(following) or not any(date_rx.search(m.group(1)) for m in current_phrase.finditer(following)):continue
        labels=[next((v for v,_ in row if v.strip()),"") for row in table]
        ci=[i for i,v in enumerate(labels) if re.fullmatch(r"Loans and Notes Payable",v,re.I)]
        ni=[i for i,v in enumerate(labels) if re.fullmatch(r"Total Long[- ]Term Debt",v,re.I)]
        headings=[i for i,v in enumerate(labels) if re.fullmatch(r"Non[- ]?Current Debt",v,re.I)]
        if len(ci)!=1 or len(ni)!=1 or len(headings)!=1 or not ci[0]<headings[0]<ni[0] or any(excluded_scope.search(v) for v in labels):continue
        # Other named debt/lease line items before Non-current debt are not
        # part of the proven current balance. Never infer complete components.
        if any(re.search(r"debt|borrowings|notes payable|commercial paper|lease",v,re.I) for v in labels[:headings[0]] if v.lower()!="loans and notes payable"):continue
        header_text=" ".join(v for row in table[:ci[0]] for v,_ in row)
        if not re.search(r"\bdollars in millions\b",header_text,re.I):continue
        if re.search(r"\b(?:CAD|AUD|EUR|TWD|GBP)\b",header_text,re.I):continue
        grid=[expand(r) for r in table]
        vals={}
        for field,i in (("current",ci[0]),("noncurrent",ni[0])):
            found=set()
            for col,cell in enumerate(grid[i]):
                header=" ".join(row[col] for row in grid[:ci[0]] if col<len(row))
                # The official header may concatenate CarryingAmount because
                # the issuer uses separate styled spans.
                if not re.search(r"\bcarrying\s*amount\b",header,re.I) or re.search(r"fair\s*value",header,re.I):continue
                value=scalar(cell,10**6)
                if value is not None and value>=0:found.add(value)
            if len(found)!=1:break
            vals[field]=next(iter(found))
        if len(vals)==2:candidates.append(vals)
    return candidates[0] if len(candidates)==1 else None

def extract_recognized_borrowing_evidence(raw,root,namespaces,*,submissions,ticker,cik,latest,source_url,asof):
    ticker=_symbol(ticker)
    if not isinstance(raw,bytes) or len(raw)>12_000_000 or getattr(root,"tag",None)!=_I+"xbrl" or not isinstance(namespaces,dict):return None
    # Skip all issuers lacking the two necessary standard tag names and text
    # block. Only actual verified source can yield a receipt.
    if not all(k.encode() in raw for k in ("ShortTermBorrowings","LongTermDebtNoncurrent","FairValueDisclosuresTextBlock")):return None
    end=_latest_period(submissions,cik,ticker,latest,source_url,asof)
    if not end:return None
    sic=submissions.get("sic")
    if not re.fullmatch(r"\d{4}",str(sic)) or str(sic).startswith(("60","61","62","63")):return None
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
    meta={};rows={};blocks=[];tax={}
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
        if not _GAAP.fullmatch(uri):continue
        if local=="FairValueDisclosuresTextBlock" and start is not None and not len(n) and isinstance(n.text,str) and n.get(_NIL) not in ("true","1"):
            if 70<=(end-start).days+1<=290 and _ID.fullmatch(n.get("id","")):blocks.append((n.text,n.get("id"),ctx))
            continue
        if start is not None or local not in TAGS:continue
        if units.get(n.get("unitRef"))!="USD" or len(n) or n.get(_NIL) in ("true","1") or n.get("precision") is not None:return None
        val=(n.text or "").strip();decimals=n.get("decimals","");fid=n.get("id","")
        if not re.fullmatch(r"-?[0-9]{1,24}(?:\.0{1,12})?",val) or not re.fullmatch(r"INF|-?[0-9]{1,2}",decimals) or not _ID.fullmatch(fid):return None
        try:value=Decimal(val)
        except InvalidOperation:return None
        if not value.is_finite() or abs(value)>_MAX or value!=value.to_integral_value() or (local!="StockholdersEquity" and value<0):return None
        rows.setdefault(TAGS[local],set()).add((int(value),decimals,ctx,fid,local));tax.setdefault(local,set()).add(uri)
    if len(meta)!=1 or any(len(v)!=1 for v in tax.values()) or len(blocks)!=1:return None
    head=next(iter(meta.values()))
    if set(head)!=_METADATA or any(len(v)!=1 for v in head.values()):return None
    h={k:next(iter(v)) for k,v in head.items()}
    if h["DocumentType"]!="10-Q" or h["DocumentFiscalPeriodFocus"] not in ("Q1","Q2","Q3") or h["DocumentPeriodEndDate"]!=report_end or h["AmendmentFlag"] not in ("false","0") or not _cik(h["EntityCentralIndexKey"],cik):return None
    facts={}
    for field,rr in rows.items():
        if len({r[0] for r in rr})!=1:continue
        value,decimals,ctx,fid,tag=min(rr,key=lambda x:(x[2],x[3]))
        facts[field]={"value":value,"tag":tag,"unit":"USD","decimals":decimals,"contextRef":ctx,"factId":fid}
    if not {"current","noncurrent"}<=facts.keys() or facts["current"]["contextRef"]!=facts["noncurrent"]["contextRef"]:return None
    text,blockid,blockctx=blocks[0]
    amounts=carrying_table(text,end)
    if not amounts or any(amounts[k]!=facts[k]["value"] for k in ("current","noncurrent")):return None
    debt=sum(amounts.values())
    cash=facts.get("cash");equity=facts.get("equity")
    if cash and cash["contextRef"]!=facts["current"]["contextRef"]:cash=None
    if equity and equity["contextRef"]!=facts["current"]["contextRef"]:equity=None
    return {"method":"same_filing_reported_borrowing_carrying_amounts","status":"supplemental_not_merged","issuerCik":cik,"ticker":ticker,
            "end":report_end,"filed":latest["date"],"accession":latest["accession"],"source":source_url,
            "sourceSHA256":hashlib.sha256(raw).hexdigest(),"currency":"USD","debt":debt,
            "components":[{"kind":k,**facts[k]} for k in ("current","noncurrent")],
            "cash":cash,"equity":equity,"netCash":cash["value"]-debt if cash else None,
            "debtEquity":debt/equity["value"] if equity and equity["value"]>0 else None,
            "debtBasis":"Reported loans and notes payable (current debt carrying balance, including commercial paper) plus noncurrent long-term debt carrying amount; excludes other obligations",
            "netCashBasis":"Cash and cash equivalents only minus reported borrowing carrying balances; excludes marketable securities",
            "debtEquityBasis":"Reported borrowing carrying balances / parent stockholders' equity",
            "carryingDisclosure":{"tag":"FairValueDisclosuresTextBlock","contextRef":blockctx,"factId":blockid,"current":amounts["current"],"noncurrent":amounts["noncurrent"],"unit":"USD","carryingNotFairValue":True}}
