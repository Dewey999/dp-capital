"""Same-period parent equity, reconciled from a consolidated equity statement.
Uses already loaded exact original 10-Q instance, no network or core mutation.
Debt ratio eligibility is checked separately against trusted same-accession core.
"""
from decimal import Decimal, InvalidOperation
import hashlib, re
from latest_statement_evidence import (_latest_period,_scope,_unit,_symbol,_cik,_I,_ID,_GAAP,_DEI,_NIL,_METADATA,_MAX,_qname)
from latest_health_evidence import evidence,interval

TOTAL="StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest"
PARENT="StockholdersEquity"
D="{http://xbrl.org/2006/xbrldi}"
TAGS={TOTAL,"Assets","Liabilities","LiabilitiesAndStockholdersEquity","DebtCurrent","LongTermDebtNoncurrent","MinorityInterest"}
BASIS="Parent equity calculated as consolidated stockholders' equity including noncontrolling interest minus the exact reported noncontrolling-interest component; rounded source amounts. Debt ratio uses matching reported current and noncurrent debt."
METHOD="same_filing_parent_equity_minus_reported_nci"
REDEEMABLE="RedeemableNoncontrollingInterestEquityCarryingAmount"
METHOD_REDEEMABLE="same_filing_parent_permanent_equity_with_separate_redeemable_nci"
BASIS_REDEEMABLE="Parent permanent equity calculated as consolidated permanent stockholders' equity less corroborated permanent noncontrolling interest; separately reported redeemable noncontrolling interest reconciles total assets outside permanent equity. Debt ratio uses matching reported debt; not statutory capital."

def extract_parent_equity(raw,root,namespaces,*,submissions,ticker,cik,latest,source_url,asof):
    ticker=_symbol(ticker)
    if (not isinstance(raw,bytes) or len(raw)>12_000_000 or getattr(root,"tag",None)!=_I+"xbrl" or
        not isinstance(namespaces,dict) or not all(k.encode() in raw for k in TAGS|{"NoncontrollingInterestMember","StatementEquityComponentsAxis"})):return None
    # Do not broaden conventional bank, broker or REIT leverage scope.
    # An insurer may qualify only under the new exact separately classified
    # redeemable NCI proof, not under the original industrial fallback.
    sic=str(submissions.get("sic",""))
    if not re.fullmatch(r"\d{4}",sic) or sic.startswith(("60","61","62","64","65","67")):return None
    insurer=sic.startswith("63")
    end=_latest_period(submissions,cik,ticker,latest,source_url,asof)
    if not end:return None
    report_end=end.isoformat();scopes={};units={};seen=set();allids=set()
    for n in root:
        eid=n.get("id")
        if eid is not None:
            if not _ID.fullmatch(eid) or eid in allids:return None
            allids.add(eid)
        if n.tag not in (_I+"context",_I+"unit"):continue
        if n.tag==_I+"context":
            start,seg=_scope(n,cik,report_end)
            if seg is None:continue
            if seg is False:scopes[eid]=(start,"parent",None);continue
            if len(seg)!=1:continue
            m=seg[0]
            if m.tag!=D+"explicitMember" or len(m):continue
            axis=_qname(m.get("dimension"),namespaces);member=_qname(m.text,namespaces)
            if axis[0] and _GAAP.fullmatch(axis[0]) and axis==(member[0],"StatementEquityComponentsAxis") and member[1]=="NoncontrollingInterestMember":
                scopes[eid]=(start,"nci",axis[0])
        else:units[eid]=_unit(n,namespaces)
    meta={};facts={}
    for n in root:
        if not isinstance(n.tag,str) or not n.tag.startswith("{"):continue
        uri,_,local=n.tag[1:].partition("}")
        ctx=n.get("contextRef")
        if ctx not in scopes:continue
        start,scope,axis_ns=scopes[ctx]
        if scope=="parent" and _DEI.fullmatch(uri) and local in _METADATA and isinstance(n.text,str) and not len(n) and n.get(_NIL) not in ("true","1"):
            meta.setdefault(ctx,{}).setdefault(local,set()).add(" ".join(n.text.split()));continue
        if start is not None or not _GAAP.fullmatch(uri):continue
        # A separately reported parent or noncontrolling interest amount must
        # not be replaced by this derivation; redeemable/temporary equity scope
        # cannot be safely inferred by the standard parent equation.
        if scope=="parent" and (local==PARENT or local=="NoncontrollingInterestInConsolidatedEntity" or (local!=REDEEMABLE and local.startswith(("TemporaryEquity","RedeemableNoncontrollingInterest","RedeemableEquity")))):return None
        if scope=="nci" and (local!=TOTAL or uri!=axis_ns):continue
        if scope=="parent" and local not in TAGS|{REDEEMABLE}:continue
        name="nci" if scope=="nci" else local
        val=(n.text or "").strip();dec=n.get("decimals","");fid=n.get("id","")
        if (units.get(n.get("unitRef"))!="USD" or len(n) or n.get(_NIL) in ("true","1") or n.get("precision") is not None or not _ID.fullmatch(fid) or
            not re.fullmatch(r"\+?[0-9]{1,24}(?:\.0{1,12})?",val)):return None
        try:value=Decimal(val)
        except InvalidOperation:return None
        if not value.is_finite() or not 0<=value<=min(_MAX,2**53-1) or not interval(value,dec):return None
        facts.setdefault(name,set()).add((value,dec,ctx,fid,local,uri))
    redeemable=REDEEMABLE in facts
    required=TAGS|{"nci"}|({REDEEMABLE} if redeemable else set())
    if len(meta)!=1 or set(facts)!=required or (insurer and not redeemable):return None
    head=next(iter(meta.values()))
    if set(head)!=_METADATA or any(len(v)!=1 for v in head.values()):return None
    h={k:next(iter(v)) for k,v in head.items()}
    if h["DocumentType"]!="10-Q" or h["DocumentFiscalPeriodFocus"] not in ("Q1","Q2","Q3") or h["DocumentPeriodEndDate"]!=report_end or h["AmendmentFlag"] not in ("false","0") or not _cik(h["EntityCentralIndexKey"],cik):return None
    if len({r[5] for rows in facts.values() for r in rows})!=1:return None
    out={}
    for k,rows in facts.items():
        if len({r[:3] for r in rows})!=1:return None
        v=evidence({r[:5] for r in rows})
        if not v:return None
        out[k]=v
    parent_tags=required-{"nci"}
    if len({out[k]["contextRef"] for k in parent_tags})!=1 or len({x["decimals"] for x in out.values()})!=1 or out["nci"]["contextRef"]==out[TOTAL]["contextRef"]:return None
    v=lambda k:out[k]["value"]
    temporary=v(REDEEMABLE) if redeemable else 0
    if redeemable and temporary<=0:return None
    if not v("Assets")==v("LiabilitiesAndStockholdersEquity")==v("Liabilities")+v(TOTAL)+temporary:return None
    if v("MinorityInterest")!=v("nci"):return None
    parent=v(TOTAL)-v("nci");debt=v("DebtCurrent")+v("LongTermDebtNoncurrent")
    if not 0<parent<=v(TOTAL) or debt>v("Liabilities"):return None
    ns=next(iter(facts["nci"]))[5]
    return {"method":METHOD_REDEEMABLE if redeemable else METHOD,"status":"supplemental_not_merged","ticker":ticker,"issuerCik":cik,"end":report_end,"filed":latest["date"],"accession":latest["accession"],"currency":"USD","source":source_url,"sourceSHA256":hashlib.sha256(raw).hexdigest(),"basis":BASIS_REDEEMABLE if redeemable else BASIS,
            **({"redeemableNci":temporary,"accountingContext":"permanent_equity_excluding_separately_reported_redeemable_nci"} if redeemable else {}),
            "parentEquity":parent,"debt":debt,"debtEquity":debt/parent,"facts":out,
            "axis":{"namespace":ns,"name":"StatementEquityComponentsAxis","member":"NoncontrollingInterestMember"}}

DEBT_TOTAL={"DebtCurrentAndNoncurrent","DebtLongtermAndShorttermCombinedAmount","LongTermDebtAndShortTermDebt","LongTermDebtAndCapitalLeaseObligationsIncludingCurrentMaturities"}
CASH_METHOD="cash_note_same_filing_total_debt"
CASH_BASIS="As-reported cash excluding restricted cash minus direct consolidated reported debt. Amounts as reported; not issuer-defined net debt or cash plus investments."

def extract_cash_note_debt(raw,root,namespaces,*,cash_note,latest_health,submissions,ticker,cik,latest,source_url,asof):
    """Only extend an existing strict cash note receipt with a direct,
    nonnegative, dimensionless, same-context standard aggregate debt fact.
    Require the exact note and latest-health source hash before extraction.
    """
    ticker=_symbol(ticker)
    if not isinstance(cash_note,dict) or not isinstance(latest_health,dict) or not isinstance(raw,bytes):return None
    if cash_note.get("method")!="cash_restricted_reconciliation_note" or latest_health.get("method")!="exact_latest_filing_balance_sheet":return None
    if not all(cash_note.get(k)==latest_health.get(k) for k in ("ticker","issuerCik","end","filed","accession","source","sourceSHA256")):return None
    end=_latest_period(submissions,cik,ticker,latest,source_url,asof)
    if not end or cash_note.get("ticker")!=ticker or cash_note.get("source")!=source_url or cash_note.get("sourceSHA256")!=hashlib.sha256(raw).hexdigest():return None
    try: 
        notes={x["tag"]:x for x in cash_note["facts"]};ctx=next(iter(notes.values()))["contextRef"];dec=next(iter(notes.values()))["decimals"];cash=cash_note["cash"]
        if len(notes)!=3 or not all(x["contextRef"]==ctx and x["decimals"]==dec for x in notes.values()):return None
    except (KeyError,TypeError,StopIteration):return None
    # The cash receipt already validates the exact restricted reconciliation,
    # metadata and taxonomy. Revalidate matched source instant and USD unit.
    matched_context=[n for n in root if n.tag==_I+"context" and n.get("id")==ctx]
    if len(matched_context)!=1 or _scope(matched_context[0],cik,end.isoformat())!=(None,False):return None
    units={n.get("id"):_unit(n,namespaces) for n in root if n.tag==_I+"unit"}
    facts=set(); seen=set()
    for n in root:
        if n.get("contextRef")!=ctx or not n.tag.startswith("{"):continue
        uri,_,local=n.tag[1:].partition("}")
        if not _GAAP.fullmatch(uri) or local not in DEBT_TOTAL:continue
        val=(n.text or "").strip();fid=n.get("id","")
        if (units.get(n.get("unitRef"))!="USD" or len(n) or n.get(_NIL) in ("true","1") or n.get("precision") is not None or not _ID.fullmatch(fid) or fid in seen or
            n.get("decimals")!=dec or not re.fullmatch(r"\+?[0-9]{1,24}(?:\.0{1,12})?",val)):return None
        value=Decimal(val)
        if not 0<=value<=2**53-1 or not interval(value,dec):return None
        seen.add(fid);facts.add((value,dec,ctx,fid,local,uri))
    if not facts or len({(r[0],r[1],r[2],r[4],r[5]) for r in facts})!=1:return None
    debt=evidence({r[:5] for r in facts})
    if not debt or type(cash) is not int or not 0<=cash<=2**53-1:return None
    return {**{k:cash_note[k] for k in ("ticker","issuerCik","end","filed","accession","source","sourceSHA256","currency","status")},
            "method":CASH_METHOD,"basis":CASH_BASIS,"cash":cash,"debt":debt,"netCash":cash-debt["value"]}
