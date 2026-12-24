"""Supplemental sector-aware latest balance evidence; no fetch or stale join.
Banks: separately reported due-from-banks / deposits at banks and short/long
term borrowing carrying amounts, not corporate cash, total debt or leverage.
Utilities: parent current+noncurrent maturity balancing to book-value note,
separate short-term borrowings, no assumption of exhaustive obligations.
"""
import hashlib,re
from decimal import Decimal,InvalidOperation
from latest_statement_evidence import (_latest_period,_scope,_unit,_member,_symbol,_cik,_I,_ID,_GAAP,_DEI,_NIL,_METADATA,_MAX)
from latest_health_evidence import evidence,interval
from reported_quarter_financials import ContextTables,date_pattern,scalar,expand
# Instance is already parsed by shared filing parser (25MB cap). No extra raw
# fetch; don't raise narrower generic helper caps.
MAX_BYTES=25_000_000
CASH_AGG="CashCashEquivalentsRestrictedCashAndRestrictedCashEquivalents"
BANK_TAGS={"CashAndDueFromBanks",CASH_AGG,"ShortTermBorrowings","LongTermDebt","CommercialPaper","OtherShortTermBorrowings"}
UTILITY_TAGS={"CashAndCashEquivalentsAtCarryingValue","StockholdersEquity","ShortTermBorrowings","LongTermDebtCurrent","LongTermDebtNoncurrent","AssetsCurrent","LiabilitiesCurrent"}
BANK_BLOCKS={"ScheduleOfShortTermDebtTextBlock","ScheduleOfDebtInstrumentsTextBlock"}
UTILITY_BLOCKS={"ScheduleOfCarryingValuesAndEstimatedFairValuesOfDebtInstrumentsTableTextBlock","ScheduleOfMaturitiesOfLongTermDebtTableTextBlock"}
EXCLUDED=re.compile(r"discontinued operations|disposal group|acquisition date|held for sale|unconsolidated|pro forma",re.I)

def tables(text):
    if not isinstance(text,str) or len(text)>1_000_000:return []
    p=ContextTables()
    try:p.feed(text)
    except (ValueError,TypeError):return []
    return [(c,[expand(r) for r in t]) for c,t in zip(p.contexts,p.tables)]

def dated_rows(text,end,heading=None):
    for ctx,grid in tables(text):
        if EXCLUDED.search(ctx):continue
        dates=[(i,j) for i,row in enumerate(grid[:5]) for j,cell in enumerate(row) if date_pattern(end).search(cell)]
        if not dates or len({i for i,j in dates})!=1:continue
        hi=dates[0][0];cols={j for i,j in dates}
        if not re.search(r"\bin millions\b",ctx+" "+" ".join(v for row in grid[:hi+3] for v in row),re.I):continue
        if heading:
            choices=[(i,j) for i,row in enumerate(grid[hi+1:hi+3],hi+1) for j,cell in enumerate(row) if j in cols and re.fullmatch(heading,cell,re.I)]
            if not choices or len({i for i,j in choices})!=1:continue
            hi=choices[0][0];cols={j for i,j in choices}
        rows=[]
        for row in grid[hi+1:]:
            lbl=next((v for v in row if v.strip()),"")
            vals={scalar(row[j],10**6) for j in cols if j<len(row)}-{None}
            if len(vals)>1:rows=[];break
            if vals:rows.append((lbl,next(iter(vals))))
        if rows:yield ctx,rows

def bank_proof(facts,blocks,end):
    if not BANK_TAGS<=facts.keys() or not BANK_BLOCKS<=blocks.keys() or any(len(blocks[k])!=1 for k in BANK_BLOCKS):return None
    v=lambda k:facts[k]["value"]
    if v("CashAndDueFromBanks")>v(CASH_AGG):return None
    short=[]
    for _,rows in dated_rows(blocks["ScheduleOfShortTermDebtTextBlock"][0][0],end):
        if len(rows)!=5 or rows[-1]!=("Total",v("ShortTermBorrowings")):continue
        if rows[-3]!=("Total commercial paper",v("CommercialPaper")) or not re.fullmatch(r"Other borrowings(?:\([0-9]+\))?",rows[-2][0],re.I) or rows[-2][1]!=v("OtherShortTermBorrowings"):continue
        if sum(r[1] for r in rows[:2])!=v("CommercialPaper") or rows[-3][1]+rows[-2][1]!=rows[-1][1]:continue
        short.append(rows)
    long=[]
    for _,rows in dated_rows(blocks["ScheduleOfDebtInstrumentsTextBlock"][0][0],end):
        if len(rows)<3 or rows[-1]!=("Total",v("LongTermDebt")) or sum(r[1] for r in rows[:-1])!=rows[-1][1]:continue
        long.append(rows)
    if len(short)!=1 or len(long)!=1:return None
    return {"method":"reported_bank_balance_components","cashAndDueFromBanks":v("CashAndDueFromBanks"),"cashIncludingRestricted":v(CASH_AGG),"shortTermBorrowings":v("ShortTermBorrowings"),"longTermDebt":v("LongTermDebt"),"basis":"Reported bank balance components; includes segregated/restricted balances. Reported short- and long-term borrowing balances exclude customer deposits, repo and other liabilities; not generic corporate cash, total debt or leverage.","facts":[facts[k] for k in sorted(BANK_TAGS)],"noteRows":{"shortTerm":short[0],"longTerm":long[0]}}

def legal_name(value):
    if not isinstance(value,str) or not value.strip():return None
    value=re.sub(r"\([a-z0-9]+\)$","",value.strip(),flags=re.I)
    value=re.sub(r"\s+(?:CORP(?:ORATION)?|INC(?:ORPORATED)?|COMPANY|CO)\.?$","",value,flags=re.I)
    return " ".join(value.lower().split())

def utility_proof(facts,blocks,end,issuer_name):
    if not UTILITY_TAGS<=facts.keys() or not UTILITY_BLOCKS<=blocks.keys() or any(len(blocks[k])!=1 for k in UTILITY_BLOCKS):return None
    v=lambda k:facts[k]["value"]
    long=v("LongTermDebtCurrent")+v("LongTermDebtNoncurrent")
    book=[]
    for context,rows in dated_rows(blocks["ScheduleOfCarryingValuesAndEstimatedFairValuesOfDebtInstrumentsTableTextBlock"][0][0],end,"Book Value"):
        if not re.search(r"fair value and book value of long-term debt, including current maturities",context,re.I):continue
        match=[r for r in rows if legal_name(r[0])==legal_name(issuer_name)]
        if len(match)==1 and match[0][1]==long:book.append(match[0])
    maturity=[]
    for context,rows in dated_rows(blocks["ScheduleOfMaturitiesOfLongTermDebtTableTextBlock"][0][0],end):
        if not re.search(r"significant components of Current maturities of long-term debt on the Condensed Consolidated Balance Sheets",context,re.I):continue
        match=[r for r in rows if re.fullmatch(r"Current maturities of long-term debt",r[0],re.I)]
        if len(match)==1 and match[0][1]==v("LongTermDebtCurrent"):maturity.append(match[0])
    if len(book)!=1 or len(maturity)!=1:return None
    debt=long+v("ShortTermBorrowings")
    return {"method":"reported_utility_borrowing_components","shortTermBorrowings":v("ShortTermBorrowings"),"longTermDebtCurrent":v("LongTermDebtCurrent"),"longTermDebtNoncurrent":v("LongTermDebtNoncurrent"),"longTermDebtBook":long,"reportedBorrowingComponents":debt,"cash":v("CashAndCashEquivalentsAtCarryingValue"),"currentRatio":v("AssetsCurrent")/v("LiabilitiesCurrent") if v("LiabilitiesCurrent")>0 else None,"basis":"Reported short-term borrowings plus current/noncurrent long-term debt carrying balances; not comprehensive debt, excludes other obligations. Latest cash/current ratio separate from stale core.","facts":[facts[k] for k in sorted(UTILITY_TAGS)],"noteRows":{"parentBookValue":book[0],"currentMaturities":maturity[0]}}

def extract_sector_balance(raw,root,namespaces,*,submissions,ticker,cik,latest,source_url,asof):
    ticker=_symbol(ticker)
    if not isinstance(raw,bytes) or len(raw)>MAX_BYTES or getattr(root,"tag",None)!=_I+"xbrl" or not isinstance(namespaces,dict):return None
    sic=str(submissions.get("sic",""))
    if not re.fullmatch(r"\d{4}",sic):return None
    if sic.startswith("60"):tags,needed,mode=BANK_TAGS,BANK_BLOCKS,"bank"
    elif sic.startswith("49"):tags,needed,mode=UTILITY_TAGS,UTILITY_BLOCKS,"utility"
    else:return None
    if not all(k.encode() in raw for k in tags|needed):return None
    end=_latest_period(submissions,cik,ticker,latest,source_url,asof)
    if not end:return None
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
    meta={};fields={};blocks={};tax={}
    for n in root:
        uri,_,local=n.tag[1:].partition("}")
        ctx=n.get("contextRef")
        if ctx not in scopes:continue
        start,member=scopes[ctx]
        if member!="dimensionless":continue
        if _DEI.fullmatch(uri) and local in _METADATA and isinstance(n.text,str) and not len(n) and n.get(_NIL) not in ("true","1"):
            meta.setdefault(ctx,{}).setdefault(local,set()).add(" ".join(n.text.split()));continue
        if not _GAAP.fullmatch(uri):continue
        if local in needed and start is not None and not len(n) and isinstance(n.text,str) and n.get(_NIL) not in ("true","1"):
            if 70<=(end-start).days+1<=290 and _ID.fullmatch(n.get("id","")):blocks.setdefault(local,[]).append((n.text,ctx,n.get("id")))
            continue
        if start is not None or local not in tags:continue
        val=(n.text or "").strip();dec=n.get("decimals","");fid=n.get("id","")
        if units.get(n.get("unitRef"))!="USD" or len(n) or n.get(_NIL) in ("true","1") or n.get("precision") is not None or not _ID.fullmatch(fid) or not re.fullmatch(r"-?[0-9]{1,24}(?:\.0{1,12})?",val):return None
        try:value=Decimal(val)
        except InvalidOperation:return None
        if not value.is_finite() or abs(value)>_MAX or (local!="StockholdersEquity" and value<0) or not interval(value,dec):return None
        fields.setdefault(local,set()).add((value,dec,ctx,fid,local));tax.setdefault(local,set()).add(uri)
    if len(meta)!=1 or any(len(v)!=1 for v in tax.values()):return None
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
    if len({f["contextRef"] for f in facts.values()})!=1:return None
    proof=bank_proof(facts,blocks,end) if mode=="bank" else utility_proof(facts,blocks,end,submissions.get("name"))
    if not proof:return None
    return {"ticker":ticker,"issuerCik":cik,"end":report_end,"filed":latest["date"],"accession":latest["accession"],"source":source_url,"sourceSHA256":hashlib.sha256(raw).hexdigest(),"currency":"USD","status":"supplemental_not_merged",**proof,"textblockWitnesses":[{"tag":k,"contextRef":v[0][1],"factId":v[0][2]} for k,v in blocks.items() if len(v)==1]}

def enrich_bank_deposits(receipt,root,namespaces,labels,labels_raw,labels_url):
    """Optional exact extension label witness from already fetched same-
    accession label resource. Missing or ambiguous labels preserve receipt
    without extension metric; never infer bank reserves from subtraction."""
    from urllib.parse import urlsplit
    if not isinstance(receipt,dict) or receipt.get("method")!="reported_bank_balance_components" or not isinstance(labels_raw,bytes) or len(labels_raw)>4_000_000:return receipt
    if not isinstance(labels_url,str) or urlsplit(labels_url).scheme!="https" or urlsplit(labels_url).netloc!="www.sec.gov" or labels_url!=receipt["source"][:-8]+"_lab.xml":return receipt
    name="DepositsWithBanksAndOtherFinancialInstitutionsNetOfAllowance"
    if name.encode() not in labels_raw:return receipt
    # Parent context, currency and precision agree with the accepted
    # standard due-from-banks/aggregate receipts.
    due=next((f for f in receipt["facts"] if f["tag"]=="CashAndDueFromBanks"),None)
    agg=next((f for f in receipt["facts"] if f["tag"]==CASH_AGG),None)
    if not due or not agg or due["contextRef"]!=agg["contextRef"] or due["decimals"]!=agg["decimals"]:return receipt
    accepted=[]
    for n in root:
        uri,_,local=n.tag[1:].partition("}")
        if local!=name or n.get("contextRef")!=due["contextRef"]:continue
        if _GAAP.fullmatch(uri) or not re.fullmatch(r"https?://[A-Za-z0-9.-]+/[0-9]{8}",uri):return receipt
        prefixes=[p for p,s in namespaces.items() if s=={uri} and re.fullmatch(r"[A-Za-z][A-Za-z0-9_]*",p)]
        if len(prefixes)!=1:return receipt
        prefix=prefixes[0];fid=n.get("id","");val=(n.text or "").strip()
        if len(n) or n.get(_NIL) in ("true","1") or n.get("precision") is not None or not _ID.fullmatch(fid) or n.get("decimals")!=due["decimals"] or not re.fullmatch(r"\+?[0-9]{1,24}",val):return receipt
        u=next((x for x in root if x.tag==_I+"unit" and x.get("id")==n.get("unitRef")),None)
        if u is None or _unit(u,namespaces)!="USD":return receipt
        value=int(val)
        if value!=agg["value"]-due["value"]:return receipt
        accepted.append((uri,prefix,value,fid))
    if len(accepted)!=1:return receipt
    uri,prefix,value,fid=accepted[0]
    X="{http://www.w3.org/1999/xlink}";L="{http://www.xbrl.org/2003/linkbase}";lang="{http://www.w3.org/XML/1998/namespace}lang"
    stem=receipt["source"].split("/")[-1][:-8]
    matches=[]
    for link in labels.iter(L+"labelLink"):
        loc=[n.get(X+"label") for n in link if n.tag==L+"loc" and n.get(X+"href")==stem+".xsd#"+prefix+"_"+name]
        if len(loc)!=1:continue
        labels_to={n.get(X+"to") for n in link if n.tag==L+"labelArc" and n.get(X+"from")==loc[0]}
        for n in link:
            if n.tag==L+"label" and n.get(X+"label") in labels_to and n.get(lang,"").lower() in ("en","en-us"):
                label=" ".join("".join(n.itertext()).split())
                if n.get(X+"role","").endswith("/terseLabel") and label=="Deposits with banks, net of allowance":matches.append(label)
    if len(matches)!=1:return receipt
    return {**receipt,"depositsWithBanksNet":value,"depositsLabelEvidence":{"value":value,"tag":name,"namespace":uri,"contextRef":due["contextRef"],"factId":fid,"unit":"USD","decimals":due["decimals"],"officialLabel":matches[0],"labelsUrl":labels_url,"labelsSha256":hashlib.sha256(labels_raw).hexdigest(),"method":"same_parent_reported_extension_label_and_cash_balance_reconciliation"}}
