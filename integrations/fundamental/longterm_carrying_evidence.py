"""Optional scoped long-term debt carrying balance using exact dated debt-note
rows and separately tagged consolidated facts. Never labels partial debt as
total or calculates net cash or D/E. No network and no issuer hardcodes."""
import hashlib,re
from decimal import Decimal,InvalidOperation
from latest_statement_evidence import (_latest_period,_scope,_unit,_member,_symbol,_cik,_I,_ID,_GAAP,_DEI,_NIL,_METADATA,_MAX)
from latest_health_evidence import evidence,interval
from reported_quarter_financials import ContextTables,date_pattern,scalar,expand
TAGS={"LongTermDebt","LongTermDebtCurrent","LongTermDebtNoncurrent","DebtInstrumentCarryingAmount","DebtInstrumentUnamortizedDiscountPremiumAndDebtIssuanceCostsNet"}
BLOCK="ScheduleOfDebtInstrumentsTextBlock"
EXCLUDED=re.compile(r"discontinued operations|disposal group|acquired business|acquisition date|held for sale|unconsolidated|pro forma",re.I)

def rows_proof(text,end,facts):
    if not isinstance(text,str) or len(text)>1_000_000:return None
    parser=ContextTables()
    try:parser.feed(text)
    except (ValueError,TypeError):return None
    if "LongTermDebtNoncurrent" not in facts:return None
    noncurrent=facts["LongTermDebtNoncurrent"]["value"];discount=facts.get("DebtInstrumentUnamortizedDiscountPremiumAndDebtIssuanceCostsNet",{}).get("value")
    current=facts.get("LongTermDebtCurrent",{}).get("value")
    found=[]
    for context,table in zip(parser.contexts,parser.tables):
        if EXCLUDED.search(context) or not re.search(r"\bin millions\b",context,re.I) or not re.search(r"(?:carrying amount of our long-term debt|our total long-term debt obligations|components of .Long-term debt. on the Condensed Consolidated Balance Sheets)",context,re.I):continue
        grid=[expand(row) for row in table]
        dates=[(i,j) for i,row in enumerate(grid[:4]) for j,cell in enumerate(row) if date_pattern(end).search(cell)]
        if not dates or len({i for i,j in dates})!=1:continue
        hi=dates[0][0];columns={j for i,j in dates}
        # If headings have both rate and value, isolate explicit amount.
        value_cols={j for j in columns if hi+1<len(grid) and j<len(grid[hi+1]) and re.fullmatch(r"Amount \(in millions\)",grid[hi+1][j],re.I)}
        if value_cols:columns=value_cols;hi+=1
        rows={}
        for row in grid[hi+1:]:
            label=next((v for v in row if v.strip()),"").strip()
            typ=None
            if re.fullmatch(r"Total face value of long-term debt",label,re.I) or (current is None and re.fullmatch(r"Total long-term debt",label,re.I)):typ="face"
            elif re.fullmatch(r"(?:Unamortized discount and issuance costs, net|Less unamortized discount and debt issuance costs)",label,re.I):typ="discount"
            elif re.fullmatch(r"Less:\s*(?:Long-term debt, current|current portion of long-term debt)",label,re.I):typ="current"
            elif re.fullmatch(r"Long-term debt(?:, non-current|, less unamortized discount and debt issuance costs)?",label,re.I):typ="noncurrent"
            if not typ:continue
            values={scalar(row[j],10**6) for j in columns if j<len(row)}-{None}
            if not values:continue
            if len(values)!=1 or typ in rows:rows={};break
            rows[typ]=(label,next(iter(values)))
        if set(rows)!=( {"face","discount","noncurrent","current"} if current is not None else {"face","discount","noncurrent"} ):continue
        disclosed_discount=-rows["discount"][1]
        if disclosed_discount<0 or (discount is not None and disclosed_discount!=discount):continue
        # If the note adjustment is not tagged at parent scope, admit only
        # when independently tagged parent face and both maturities establish
        # the exact carrying bridge; do not use a dimensional discount tag.
        if discount is None and current is None:continue
        expected=noncurrent+(current or 0)+disclosed_discount
        if rows["face"][1]!=expected or rows["noncurrent"][1]!=noncurrent:continue
        if current is not None and rows["current"][1]!=-current:continue
        # Independent face corroboration: this value is explicitly marked
        # face/total in filing table; tag name alone never sets scope.
        face_tags=[k for k in ("LongTermDebt","DebtInstrumentCarryingAmount") if facts.get(k,{}).get("value")==expected]
        if len(face_tags)!=1:continue
        found.append((face_tags[0],rows))
    return found[0] if len(found)==1 else None

def extract_longterm_carrying(raw,root,namespaces,*,submissions,ticker,cik,latest,source_url,asof):
    ticker=_symbol(ticker)
    if not isinstance(raw,bytes) or len(raw)>12_000_000 or getattr(root,"tag",None)!=_I+"xbrl" or not isinstance(namespaces,dict):return None
    if not all(k.encode() in raw for k in (BLOCK,"LongTermDebtNoncurrent")):return None
    end=_latest_period(submissions,cik,ticker,latest,source_url,asof)
    if not end or not re.fullmatch(r"\d{4}",str(submissions.get("sic"))) or str(submissions["sic"]).startswith(("60","61","62","63")):return None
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
        if start is not None or local not in TAGS:continue
        val=(n.text or "").strip();dec=n.get("decimals","");fid=n.get("id","")
        if units.get(n.get("unitRef"))!="USD" or len(n) or n.get(_NIL) in ("true","1") or n.get("precision") is not None or not _ID.fullmatch(fid) or not re.fullmatch(r"\+?[0-9]{1,24}(?:\.0{1,12})?",val):return None
        try:value=Decimal(val)
        except InvalidOperation:return None
        if not value.is_finite() or not 0<=value<=_MAX or not interval(value,dec):return None
        fields.setdefault(local,set()).add((value,dec,ctx,fid,local));tax.setdefault(local,set()).add(uri)
    if len(meta)!=1 or len(blocks)!=1 or any(len(v)!=1 for v in tax.values()):return None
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
    proof=rows_proof(blocks[0][0],end,facts)
    if not proof:return None
    face_tag,rows=proof
    tags={"LongTermDebtNoncurrent",face_tag}
    if "DebtInstrumentUnamortizedDiscountPremiumAndDebtIssuanceCostsNet" in facts:tags.add("DebtInstrumentUnamortizedDiscountPremiumAndDebtIssuanceCostsNet")
    if "LongTermDebtCurrent" in facts:tags.add("LongTermDebtCurrent")
    if len({facts[k]["contextRef"] for k in tags})!=1:return None
    total=facts["LongTermDebtNoncurrent"]["value"]+facts.get("LongTermDebtCurrent",{}).get("value",0)
    return {"ticker":ticker,"issuerCik":cik,"end":report_end,"filed":latest["date"],"accession":latest["accession"],"source":source_url,"sourceSHA256":hashlib.sha256(raw).hexdigest(),"currency":"USD","status":"supplemental_not_merged","method":"reported_longterm_debt_carrying_schedule","longTermCarrying":total,"includesReportedCurrentMaturities":"LongTermDebtCurrent" in facts,"basis":"Reported long-term debt carrying balance, current maturities plus noncurrent portion" if "LongTermDebtCurrent" in facts else "Reported noncurrent long-term debt carrying balance only; current maturities not independently established","notTotalDebt":True,"discountSource":"consolidated note row plus exact parent tag" if "DebtInstrumentUnamortizedDiscountPremiumAndDebtIssuanceCostsNet" in facts else "consolidated note row, independently reconciled to tagged parent face and current/noncurrent carrying maturities","facts":[facts[k] for k in sorted(tags)],"noteRows":{k:{"label":v[0],"value":v[1]} for k,v in rows.items()},"disclosure":{"tag":BLOCK,"contextRef":blocks[0][1],"factId":blocks[0][2]}}
