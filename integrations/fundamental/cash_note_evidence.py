"""Cash supporting note recovery, exact consolidated aggregate less reported
current/noncurrent restricted cash, independently agrees with official
cash reconciliation table. No issuer-extension concept interpretation,
no stale merge or net debt/ratio inference."""
import hashlib,re
from decimal import Decimal,InvalidOperation
from latest_statement_evidence import (_latest_period,_scope,_unit,_member,_symbol,_cik,_I,_ID,_GAAP,_DEI,_NIL,_METADATA,_MAX)
from latest_health_evidence import evidence,interval
from sector_balance_evidence import tables,EXCLUDED
from reported_quarter_financials import date_pattern,scalar
TOTAL="CashCashEquivalentsRestrictedCashAndRestrictedCashEquivalents"
TAGS={TOTAL,"RestrictedCashCurrent","RestrictedCashNoncurrent"}
DIRECT="CashAndCashEquivalentsAtCarryingValue"
BLOCK="ScheduleOfCashAndCashEquivalentsTableTextBlock"

def note_rows(text,end,facts):
    v=lambda k:facts[k]["value"]
    vals=[]
    for ctx,grid in tables(text):
        if EXCLUDED.search(ctx) or not re.search(r"quantifies the beginning and ending balances of restricted cash and restricted cash equivalents in the Consolidated Balance Sheet",ctx,re.I):continue
        # Allow full-date headers or exactly paired month/day and year cells.
        for i,row in enumerate(grid[:4]):
            cols=set()
            for j,cell in enumerate(row):
                if date_pattern(end).search(cell):cols.add(j)
                elif re.fullmatch(r"At\s+"+end.strftime("%B")+" "+str(end.day),cell,re.I) and i+1<len(grid) and j<len(grid[i+1]) and grid[i+1][j]==str(end.year):cols.add(j)
            if not cols:continue
            if not re.search(r"\bMillions of dollars\b"," ".join(v for row in grid[:i+4] for v in row),re.I):continue
            rows={}
            for row in grid[i+1:]:
                label=next((x for x in row if x.strip()),"")
                typ=None
                if re.fullmatch(r"Cash and cash equivalents",label,re.I):typ="cash"
                elif re.fullmatch(r"Restricted cash included in .{1,100}other current assets.?",label,re.I):typ="current"
                elif re.fullmatch(r"Restricted cash included in .{1,100}other assets.?",label,re.I) and "current" not in label.lower():typ="noncurrent"
                elif re.fullmatch(r"Total cash, cash equivalents and restricted cash",label,re.I):typ="total"
                if not typ:continue
                values={scalar(row[j],10**6) for j in cols if j<len(row)}-{None}
                if len(values)!=1 or typ in rows:rows={};break
                rows[typ]=(label,next(iter(values)))
            expected=v(TOTAL)-v("RestrictedCashCurrent")-v("RestrictedCashNoncurrent")
            if set(rows)=={"cash","current","noncurrent","total"} and expected>=0 and rows["cash"][1]==expected and rows["current"][1]==v("RestrictedCashCurrent") and rows["noncurrent"][1]==v("RestrictedCashNoncurrent") and rows["total"][1]==v(TOTAL):vals.append(rows)
    return vals[0] if len(vals)==1 else None

def extract_cash_note(raw,root,namespaces,*,submissions,ticker,cik,latest,source_url,asof):
    ticker=_symbol(ticker)
    if not isinstance(raw,bytes) or len(raw)>12_000_000 or getattr(root,"tag",None)!=_I+"xbrl" or not isinstance(namespaces,dict):return None
    if not all(k.encode() in raw for k in TAGS|{BLOCK}):return None
    end=_latest_period(submissions,cik,ticker,latest,source_url,asof)
    if not end:return None
    if str(submissions.get("sic","")).startswith(("60","61","62","63")):return None
    report_end=end.isoformat();scopes={};units={};seen=set()
    for n in root:
        if n.tag not in (_I+"context",_I+"unit"):continue
        eid=n.get("id","")
        if not _ID.fullmatch(eid) or eid in seen:return None
        seen.add(eid)
        if n.tag==_I+"context":
            start,seg=_scope(n,cik,report_end)
            if seg is not None:scopes[eid]=(start,_member(seg,namespaces))
        else:units[eid]=_unit(n,namespaces)
    meta={};fields={};blocks=[];tax={}
    for n in root:
        uri,_,local=n.tag[1:].partition("}")
        ctx=n.get("contextRef")
        if ctx not in scopes:continue
        start,member=scopes[ctx]
        if member!="dimensionless":continue
        if _DEI.fullmatch(uri) and local in _METADATA and isinstance(n.text,str) and not len(n) and n.get(_NIL) not in ("true","1"):
            meta.setdefault(ctx,{}).setdefault(local,set()).add(" ".join(n.text.split()));continue
        if not _GAAP.fullmatch(uri):continue
        if local==BLOCK and start is not None and not len(n) and isinstance(n.text,str) and n.get(_NIL) not in ("true","1"):
            if 70<=(end-start).days+1<=290 and _ID.fullmatch(n.get("id","")):blocks.append((n.text,ctx,n.get("id")))
            continue
        if start is not None:continue
        if local==DIRECT:return None
        if local not in TAGS:continue
        val=(n.text or "").strip();dec=n.get("decimals","");fid=n.get("id","")
        if units.get(n.get("unitRef"))!="USD" or len(n) or n.get(_NIL) in ("true","1") or n.get("precision") is not None or not _ID.fullmatch(fid) or not re.fullmatch(r"\+?[0-9]{1,24}(?:\.0{1,12})?",val):return None
        try:value=Decimal(val)
        except InvalidOperation:return None
        if not value.is_finite() or not 0<=value<=_MAX or not interval(value,dec):return None
        fields.setdefault(local,set()).add((value,dec,ctx,fid,local));tax.setdefault(local,set()).add(uri)
    if len(meta)!=1 or len(blocks)!=1 or set(fields)!=TAGS or any(len(v)!=1 for v in tax.values()):return None
    head=next(iter(meta.values()))
    if set(head)!=_METADATA or any(len(v)!=1 for v in head.values()):return None
    h={k:next(iter(v)) for k,v in head.items()}
    if h["DocumentType"]!="10-Q" or h["DocumentFiscalPeriodFocus"] not in ("Q1","Q2","Q3") or h["DocumentPeriodEndDate"]!=report_end or h["AmendmentFlag"] not in ("false","0") or not _cik(h["EntityCentralIndexKey"],cik):return None
    facts={}
    for k,rows in fields.items():
        if len({r[:3] for r in rows})!=1:return None
        f=evidence(rows)
        if not f:return None
        facts[k]=f
    if len({(f["contextRef"],f["decimals"]) for f in facts.values()})!=1:return None
    proof=note_rows(blocks[0][0],end,facts)
    if not proof:return None
    return {"ticker":ticker,"issuerCik":cik,"end":report_end,"filed":latest["date"],"accession":latest["accession"],"source":source_url,"sourceSHA256":hashlib.sha256(raw).hexdigest(),"currency":"USD","status":"supplemental_not_merged","method":"cash_restricted_reconciliation_note","cash":proof["cash"][1],"basis":"As-reported cash and cash equivalents in cash reconciliation note, independently equal to consolidated cash including restricted less current/noncurrent restricted cash. Not bank balances, securities or net cash.","facts":[facts[k] for k in sorted(facts)],"noteRows":{k:{"label":v[0],"value":v[1]} for k,v in proof.items()},"disclosure":{"tag":BLOCK,"contextRef":blocks[0][1],"factId":blocks[0][2]}}
