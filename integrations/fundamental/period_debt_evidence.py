"""Optional latest-period debt carrying evidence, separate from stale core.
No network, no cross-period joins, no issuer-specific identifier or value.
Admits narrowly corroborated debt schedules or explicitly reported borrowing
components, not a universal debt definition.
"""
import hashlib,re
from decimal import Decimal,InvalidOperation
from latest_statement_evidence import (_latest_period,_scope,_unit,_member,_symbol,_cik,_I,_ID,_GAAP,_DEI,_NIL,_METADATA,_MAX)
from latest_health_evidence import evidence,interval
from reported_quarter_financials import ContextTables,date_pattern,scalar,expand

TAGS={"LongTermDebt","LongTermDebtCurrent","LongTermDebtNoncurrent","CommercialPaper","OtherShortTermBorrowings","CashAndCashEquivalentsAtCarryingValue","StockholdersEquity","DebtInstrumentCarryingAmount","DebtInstrumentUnamortizedDiscountPremiumNet","UnamortizedDebtIssuanceExpense"}
COMPETING={"ShortTermBorrowings","DebtCurrent","DebtNoncurrent","DebtAndFinanceLeasesCurrent","DebtAndFinanceLeasesNoncurrent","LongTermDebtAndFinanceLeasesCurrent","LongTermDebtAndFinanceLeasesNoncurrent","LongTermDebtAndCapitalLeaseObligationsCurrent","LongTermDebtAndCapitalLeaseObligationsNoncurrent","LinesOfCreditCurrent","NotesPayableCurrent"}
BLOCKS={"ScheduleOfDebtTableTextBlock","ScheduleOfMaturitiesOfLongTermDebtTableTextBlock","FairValueByBalanceSheetGroupingTextBlock"}
EXCLUDED=re.compile(r"discontinued operations|disposal group|acquisition date|held for sale|unconsolidated|pro forma",re.I)

def table_rows(text):
    if not isinstance(text,str) or len(text)>1_000_000:return []
    p=ContextTables()
    try:p.feed(text)
    except (ValueError,TypeError):return []
    return [(context,[expand(row) for row in tbl]) for context,tbl in zip(p.contexts,p.tables)]

def current_table(context,grid,end,heading,scale):
    if not grid or EXCLUDED.search(context):return None
    if scale==1000 and not re.search(r"(?:dollars |\b)in thousands",context,re.I):return None
    date=date_pattern(end)
    header_index=next((i for i,row in enumerate(grid[:5]) if any(date.search(c) for c in row)),None)
    if header_index is None:return None
    candidates=[]
    for i,row in enumerate(grid[header_index+1:header_index+4],header_index+1):
        for col,cell in enumerate(row):
            if re.search(heading,cell,re.I) and col<len(grid[header_index]) and date.search(grid[header_index][col]):candidates.append((i,col))
    # Span is expanded; numeric value must appear once per admitted row.
    if not candidates:return None
    last=max(i for i,c in candidates)
    cols={c for i,c in candidates if i==last}
    rows=[]
    for row in grid[last+1:]:
        label=next((v for v in row if v.strip()),"")
        values={scalar(row[c],scale) for c in cols if c<len(row)}-{None}
        if len(values)==1:rows.append((label,next(iter(values))))
        elif len(values)>1:return None
    return rows

def schedule_proof(blocks,end,facts):
    if not BLOCKS<=blocks.keys() or any(len(blocks[k])!=1 for k in BLOCKS):return None
    required={"LongTermDebt","DebtInstrumentCarryingAmount","DebtInstrumentUnamortizedDiscountPremiumNet","UnamortizedDebtIssuanceExpense"}
    if not required<=facts.keys():return None
    v=lambda k:facts[k]["value"]
    debt=v("LongTermDebt")
    if v("DebtInstrumentCarryingAmount")-v("DebtInstrumentUnamortizedDiscountPremiumNet")-v("UnamortizedDebtIssuanceExpense")!=debt:return None
    schedule=[]
    for ctx,grid in table_rows(blocks["ScheduleOfDebtTableTextBlock"][0][0]):
        if not re.search(r"summarizes the debt incurred by (?:the )?.{1,100}consolidated subsidiaries",ctx,re.I):continue
        rows=current_table(ctx,grid,end,r"Outstanding",1000)
        if rows and rows[-1]==("Total",debt) and len(rows)>=3 and sum(x[1] for x in rows[:-1])==debt:schedule.append(rows)
    carry=[]
    for ctx,grid in table_rows(blocks["FairValueByBalanceSheetGroupingTextBlock"][0][0]):
        if not re.search(r"carrying amounts and estimated fair values of our debt",ctx,re.I):continue
        rows=current_table(ctx,grid,end,r"^Carrying Value$",1000)
        if rows and rows[-1]==("Total",debt) and sum(x[1] for x in rows[:-1])==debt:carry.append(rows)
    if len(schedule)!=1 or len(carry)!=1 or schedule[0]!=carry[0]:return None
    maturity=[]
    for ctx,grid in table_rows(blocks["ScheduleOfMaturitiesOfLongTermDebtTableTextBlock"][0][0]):
        if EXCLUDED.search(ctx) or not date_pattern(end).search(ctx) or not re.search(r"scheduled principal payments due on our debt",ctx,re.I) or not re.search(r"in thousands",ctx,re.I):continue
        required_rows={"Subtotal":v("DebtInstrumentCarryingAmount"),
                       "Unamortized premiums (discounts), net":-v("DebtInstrumentUnamortizedDiscountPremiumNet"),
                       "Unamortized debt issuance costs, net":-v("UnamortizedDebtIssuanceExpense"),
                       "Total":debt}
        heading=[(i,c) for i,row in enumerate(grid[:5]) for c,cell in enumerate(row) if cell=="Total"]
        if not heading or len({i for i,c in heading})!=1 or [c for i,c in heading]!=list(range(heading[0][1],heading[-1][1]+1)):continue
        hi,col=heading[0]
        checked={}
        for row in grid[hi+1:]:
            lbl=next((x for x in row if x.strip()),"")
            if lbl not in required_rows:continue
            if lbl in checked:break
            # Total amount occupies a numeric cell; negative parentheses
            # may be separated into adjacent presentation cells.
            if col>=len(row):break
            tail="".join(x.strip() for x in row[col:] if x.strip() and x.strip()!="$")
            checked[lbl]=scalar(tail,1000)
        if checked==required_rows:maturity.append(True)
    if len(maturity)!=1:return None
    return debt,"reported_debt_carrying_schedule",required,{"scheduleCategories":schedule[0],"principalSubtotalLessReportedDiscountAndIssuanceCosts":True,"carryingNotFairValue":True}

def components_proof(blocks,end,facts,ticker):
    tags={"CommercialPaper","OtherShortTermBorrowings","LongTermDebtCurrent","LongTermDebtNoncurrent"}
    if not tags<=facts.keys() or len(blocks.get("FairValueByBalanceSheetGroupingTextBlock",[]))!=1:return None
    fv=blocks["FairValueByBalanceSheetGroupingTextBlock"][0][0]
    long=sum(facts[k]["value"] for k in tags if k.startswith("LongTermDebt"))
    proved=[]
    for ctx,grid in table_rows(fv):
        if not re.search(r"carrying amounts of commercial paper and other short-term debt approximate their fair values",ctx,re.I) or EXCLUDED.search(ctx):continue
        # Multi-registrant disclosure: only exact requested ticker section
        # from the verified parent submissions, never subsidiary section.
        parent=False;values=[]
        for i,row in enumerate(grid):
            label=next((v for v in row if v.strip()),"")
            if re.fullmatch(r"[A-Z][A-Z.0-9-]{0,12}:",label):
                parent=label==ticker+":";continue
            if parent and re.fullmatch(r"Long-term debt, including current portion",label,re.I):
                for col,cell in enumerate(row):
                    if col>=len(grid[1]) or col>=len(grid[2]):continue
                    if date_pattern(end).search(grid[1][col]) and re.fullmatch("Carrying Amount",grid[2][col],re.I) and col<len(grid[3]) and re.fullmatch(r"\(millions\)",grid[3][col],re.I):
                        val=scalar(cell,10**6)
                        if val is not None:values.append(val)
        if values==[long]:proved.append(True)
    if len(proved)!=1:return None
    return sum(facts[k]["value"] for k in tags),"reported_short_and_long_term_borrowing_components",tags,{"longTermCarryingBalance":long,"shortTermComponentsSeparatelyReported":True,"carryingNotFairValue":True}

def extract_period_debt_evidence(raw,root,namespaces,*,submissions,ticker,cik,latest,source_url,asof):
    ticker=_symbol(ticker)
    if not isinstance(raw,bytes) or len(raw)>12_000_000 or getattr(root,"tag",None)!=_I+"xbrl" or not isinstance(namespaces,dict):return None
    if not (all(k.encode() in raw for k in BLOCKS) or all(k.encode() in raw for k in ("CommercialPaper","OtherShortTermBorrowings","LongTermDebtCurrent","LongTermDebtNoncurrent","FairValueByBalanceSheetGroupingTextBlock"))):return None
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
    meta={};fields={};blocks={};tax={};competing=set()
    for n in root:
        uri,_,local=n.tag[1:].partition("}")
        ctx=n.get("contextRef")
        if ctx not in scopes:continue
        start,member=scopes[ctx]
        if member!="dimensionless":continue
        if _DEI.fullmatch(uri) and local in _METADATA and isinstance(n.text,str) and not len(n) and n.get(_NIL) not in ("true","1"):
            meta.setdefault(ctx,{}).setdefault(local,set()).add(" ".join(n.text.split()));continue
        if not _GAAP.fullmatch(uri):continue
        if local in BLOCKS and start is not None and not len(n) and isinstance(n.text,str) and n.get(_NIL) not in ("true","1"):
            if 70<=(end-start).days+1<=290 and _ID.fullmatch(n.get("id","")):blocks.setdefault(local,[]).append((n.text,ctx,n.get("id")))
            continue
        if start is None and local in COMPETING:competing.add(local)
        if start is not None or local not in TAGS:continue
        dec=n.get("decimals","");fid=n.get("id","");v=(n.text or "").strip()
        if units.get(n.get("unitRef"))!="USD" or len(n) or n.get(_NIL) in ("true","1") or n.get("precision") is not None or not _ID.fullmatch(fid) or not re.fullmatch(r"-?[0-9]{1,24}(?:\.0{1,12})?",v):return None
        try:value=Decimal(v)
        except InvalidOperation:return None
        if not value.is_finite() or abs(value)>_MAX or not interval(value,dec) or (local!="StockholdersEquity" and value<0):return None
        fields.setdefault(local,set()).add((value,dec,ctx,fid,local));tax.setdefault(local,set()).add(uri)
    if competing or len(meta)!=1 or any(len(x)!=1 for x in tax.values()):return None
    head=next(iter(meta.values()))
    if set(head)!=_METADATA or any(len(v)!=1 for v in head.values()):return None
    h={k:next(iter(v)) for k,v in head.items()}
    if h["DocumentType"]!="10-Q" or h["DocumentFiscalPeriodFocus"] not in ("Q1","Q2","Q3") or h["DocumentPeriodEndDate"]!=report_end or h["AmendmentFlag"] not in ("false","0") or not _cik(h["EntityCentralIndexKey"],cik):return None
    facts={k:f for k,rows in fields.items() if len({row[2] for row in rows})==1 and (f:=evidence(rows))}
    proof=schedule_proof(blocks,end,facts) or components_proof(blocks,end,facts,ticker)
    if not proof:return None
    debt,method,tags,detail=proof
    if method=="reported_debt_carrying_schedule" and fields.keys() & {"CommercialPaper","OtherShortTermBorrowings","LongTermDebtCurrent","LongTermDebtNoncurrent"}:return None
    if method=="reported_short_and_long_term_borrowing_components" and "LongTermDebt" in fields:return None
    contexts={facts[k]["contextRef"] for k in tags}
    if len(contexts)!=1:return None
    cash=facts.get("CashAndCashEquivalentsAtCarryingValue");equity=facts.get("StockholdersEquity")
    if cash and cash["contextRef"] not in contexts:cash=None
    if equity and equity["contextRef"] not in contexts:equity=None
    return {"ticker":ticker,"issuerCik":cik,"end":report_end,"filed":latest["date"],"accession":latest["accession"],"source":source_url,"sourceSHA256":hashlib.sha256(raw).hexdigest(),"currency":"USD","status":"supplemental_not_merged","method":method,"debt":debt,"cash":cash,"equity":equity,"netCash":cash["value"]-debt if cash else None,"debtEquity":debt/equity["value"] if equity and equity["value"]>0 else None,"basis":"Consolidated reported borrowing carrying balance; excludes other obligations and securities; ratio uses parent equity only.","components":[facts[k] for k in sorted(tags)],"disclosure":detail,"textblockWitnesses":[{"tag":k,"contextRef":v[0][1],"factId":v[0][2]} for k,v in blocks.items() if len(v)==1]}
