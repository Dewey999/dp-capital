"""Direct reported bank/insurance statement balance receipts. Reuses the
Phase14 exact label and calculation locator rules. No generic corporate
cash/total-debt/net-cash/current-ratio/FCF/leverage inference."""
import hashlib,re,xml.etree.ElementTree as ET
from decimal import Decimal,InvalidOperation
from latest_statement_evidence import (_latest_period,_scope,_unit,_member,_symbol,_cik,_I,_ID,_GAAP,_DEI,_NIL,_METADATA,_MAX)
from latest_health_evidence import evidence,interval
from balance_scope_evidence import (_official_locator,_safe_xml,L,X,LANG,XSD,MAX_CAL_BYTES,MAX_LABEL_BYTES)
AGG="CashCashEquivalentsRestrictedCashAndRestrictedCashEquivalents"
BANK_CASH={"CashAndDueFromBanks","InterestBearingDepositsInBanks",AGG}
BANK_DEBT={"OtherShortTermBorrowings","ShortTermBorrowings","LongTermDebt","LongTermDebtAndCapitalLeaseObligationsIncludingCurrentMaturities"}
INSURANCE={"Cash",AGG,"LongTermDebt"}
BOUND={"Assets","Liabilities"}
ROLE=re.compile(r"(?:Role_Statement)?(?:Consolidated|CondensedConsolidated)(?:BalanceSheets?|Statements?ofFinancialPosition|Statements?ofCondition)(?:Unaudited)?$",re.I)
# Exact labels on actual captured standard facts, no issuer-specific mapping.
# Fair-value parentheticals describe issuer's balance-sheet measurement basis,
# not use of separate fair-value disclosure tags as carrying balances.
AMOUNT=r"\$[0-9,]+"
LABELS={
"CashAndDueFromBanks":re.compile(r"Cash and due from banks(?: \(including segregated cash and other deposits\))?",re.I),
"InterestBearingDepositsInBanks":re.compile(r"(?:Interest-bearing deposits with the Federal Reserve, non-U\.S\. central banks and other banks|Deposits with banks|Interest-bearing deposits in banks and other financial institutions)",re.I),
"OtherShortTermBorrowings":re.compile(r"Short-term borrowings(?: \(includes "+AMOUNT+r" and "+AMOUNT+r" (?:of non-recourse short-term borrowings|measured at fair value)\))?",re.I),
"ShortTermBorrowings":re.compile(r"Short-term borrowings(?: \(included "+AMOUNT+r" and "+AMOUNT+r" at fair value\))?",re.I),
"LongTermDebt":re.compile(r"Long-term debt(?: \(includes "+AMOUNT+r" and "+AMOUNT+r" measured at fair value\))?",re.I),
"LongTermDebtAndCapitalLeaseObligationsIncludingCurrentMaturities":re.compile(r"Long-term debt(?: \(included "+AMOUNT+r" and "+AMOUNT+r" at fair value\))?",re.I),
"Cash":re.compile(r"Cash",re.I)}
INS_DEBT_LABEL=re.compile(r"Debt",re.I)

def _statement_labels(root,namespaces,stem):
    """Only actual presentation labels, not generic documentation. Accept
    terse or verbose preferred label if unique and nonconflicting."""
    out={}
    for link in root.iter(L+"labelLink"):
        loc={}
        for n in link:
            if n.tag!=L+"loc":continue
            target=_official_locator(n.get(X+"href"),namespaces,stem)
            if target:loc.setdefault(n.get(X+"label"),set()).add(target)
        labels={}
        for n in link:
            if n.tag!=L+"label" or n.get(LANG,"").lower() not in ("en","en-us"):continue
            role=n.get(X+"role","").rsplit("/",1)[-1]
            if role not in ("terseLabel","verboseLabel"):continue
            text=" ".join("".join(n.itertext()).split())
            if text and len(text)<=220:labels.setdefault(n.get(X+"label"),set()).add((role,text))
        for n in link:
            if n.tag!=L+"labelArc":continue
            targets=loc.get(n.get(X+"from"),set())
            if len(targets)==1:out.setdefault(next(iter(targets)),set()).update(labels.get(n.get(X+"to"),set()))
    return out

def prepare_sector_statement(raw,root,namespaces,labels_raw,label_root,labels_url,*,submissions,ticker,cik,latest,source_url,asof):
    ticker=_symbol(ticker);sic=str(submissions.get("sic",""))
    if not re.fullmatch(r"[0-9]{4}",sic) or not isinstance(raw,bytes) or not 0<len(raw)<=25_000_000 or getattr(root,"tag",None)!=_I+"xbrl" or not isinstance(namespaces,dict):return None
    if sic.startswith("60"):tags,mode=BANK_CASH|BANK_DEBT|BOUND,"bank"
    elif sic.startswith("63"):tags,mode=INSURANCE|BOUND,"insurance"
    else:return None
    if mode=="bank" and not all(t.encode() in raw for t in BANK_CASH):return None
    if mode=="insurance" and not all(t.encode() in raw for t in INSURANCE):return None
    end=_latest_period(submissions,cik,ticker,latest,source_url,asof)
    if not end or not _safe_xml(labels_raw,MAX_LABEL_BYTES):return None
    stem=latest["doc"][:-4];report_end=end.isoformat()
    embedded=labels_url==source_url[:-8]+".xsd" and getattr(label_root,"tag",None)==XSD
    ordinary=labels_url==source_url[:-8]+"_lab.xml" and getattr(label_root,"tag",None)==L+"linkbase"
    if not (embedded or ordinary):return None
    if embedded:
        refs=[n.get(X+"href") for n in root if n.tag==L+"schemaRef"]
        if refs!=[stem+".xsd"] or label_root.get("targetNamespace") not in {u for s in namespaces.values() for u in s}:return None
    scopes={};units={};seen=set()
    for n in root:
        if n.tag not in (_I+"context",_I+"unit"):continue
        eid=n.get("id","")
        if not _ID.fullmatch(eid) or eid in seen:return None
        seen.add(eid)
        if n.tag==_I+"context":
            start,seg=_scope(n,cik,report_end)
            if seg is not None:scopes[eid]=(start,_member(seg,namespaces))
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
            meta.setdefault(ctx,{}).setdefault(local,set()).add(" ".join(n.text.split()));continue
        if start is not None or not _GAAP.fullmatch(uri) or local not in tags:continue
        val=(n.text or "").strip();dec=n.get("decimals","");fid=n.get("id","")
        if units.get(n.get("unitRef"))!="USD" or len(n) or n.get(_NIL) in ("true","1") or n.get("precision") is not None or not _ID.fullmatch(fid) or not re.fullmatch(r"\+?[0-9]{1,24}(?:\.0{1,12})?",val):return None
        try:v=Decimal(val)
        except InvalidOperation:return None
        if not v.is_finite() or not 0<=v<=_MAX or not interval(v,dec):return None
        fields.setdefault(local,set()).add((v,dec,ctx,fid,local));tax.setdefault(local,set()).add(uri)
    if len(meta)!=1 or any(len(v)!=1 for v in tax.values()):return None
    head=next(iter(meta.values()))
    if set(head)!=_METADATA or any(len(v)!=1 for v in head.values()):return None
    h={k:next(iter(v)) for k,v in head.items()}
    if h["DocumentType"]!="10-Q" or h["DocumentFiscalPeriodFocus"] not in ("Q1","Q2","Q3") or h["DocumentPeriodEndDate"]!=report_end or h["AmendmentFlag"] not in ("false","0") or not _cik(h["EntityCentralIndexKey"],cik):return None
    facts={}
    for k,rows in fields.items():
        if len({r[:3] for r in rows})!=1:continue
        f=evidence(rows)
        if f:facts[k]={**f,"namespace":next(iter(tax[k]))}
    if not BOUND<=facts.keys():return None
    labels=_statement_labels(label_root,namespaces,stem)
    def item(k,parent,pattern=None):
        f=facts.get(k);b=facts.get(parent)
        if not f or not b or (f["contextRef"],f["decimals"])!=(b["contextRef"],b["decimals"]) or f["value"]>b["value"]:return None
        options=labels.get((f["namespace"],k),set())
        # Verbose label is the observed statement line when both verbose and
        # terse note variants are present. Reject multiple competing labels
        # within the selected presentation role.
        names={text for role,text in options if role=="verboseLabel"} or {text for role,text in options if role=="terseLabel"}
        if len(names)!=1:return None
        label=next(iter(names))
        if not (pattern or LABELS[k]).fullmatch(label):return None
        return {"fact":f,"label":label,"parent":parent}
    selected={}
    if mode=="bank":
        cash=item("CashAndDueFromBanks","Assets");deposit=item("InterestBearingDepositsInBanks","Assets")
        agg=facts.get(AGG)
        if cash and deposit and agg and len({(f["contextRef"],f["decimals"]) for f in (cash["fact"],deposit["fact"],agg)})==1 and cash["fact"]["value"]+deposit["fact"]["value"]==agg["value"]:
            selected["liquidity"]={"items":[cash,deposit],"aggregate":agg,"method":"reported_bank_cash_and_bank_deposit_lines"}
        short=[item(k,"Liabilities") for k in ("OtherShortTermBorrowings","ShortTermBorrowings") if k in facts]
        long=[item(k,"Liabilities") for k in ("LongTermDebt","LongTermDebtAndCapitalLeaseObligationsIncludingCurrentMaturities") if k in facts]
        short=[x for x in short if x];long=[x for x in long if x]
        if len(short)==1 and len(long)==1 and short[0]["fact"]["value"]+long[0]["fact"]["value"]<=facts["Liabilities"]["value"]:
            selected["funding"]={"items":[short[0],long[0]],"method":"reported_bank_short_and_long_borrowing_lines"}
    else:
        cash=item("Cash","Assets");debt=item("LongTermDebt","Liabilities",INS_DEBT_LABEL)
        agg=facts.get(AGG)
        if cash and agg and (cash["fact"]["contextRef"],cash["fact"]["decimals"],cash["fact"]["value"])==(agg["contextRef"],agg["decimals"],agg["value"]):selected["cash"]={"items":[cash],"aggregate":agg,"method":"reported_insurer_cash"}
        if debt:selected["debt"]={"items":[debt],"method":"reported_insurer_debt_line"}
    if not selected:return None
    return {"ticker":ticker,"issuerCik":cik,"end":report_end,"filed":latest["date"],"accession":latest["accession"],"source":source_url,"sourceSHA256":hashlib.sha256(raw).hexdigest(),"labelsUrl":labels_url,"labelsSHA256":hashlib.sha256(labels_raw).hexdigest(),"currency":"USD","status":"supplemental_not_merged","embeddedCalculation":embedded,"sectorScope":mode,"candidate":selected,"bounds":{k:facts[k] for k in BOUND}}

def finish_sector_statement(prepared,namespaces,calc_raw,calc_url,*,_embedded_root=None):
    if not isinstance(prepared,dict):return None
    embedded=prepared.get("embeddedCalculation") is True
    expected=prepared.get("source","")[:-8]+(".xsd" if embedded else "_cal.xml")
    if calc_url!=expected or not _safe_xml(calc_raw,MAX_LABEL_BYTES if embedded else MAX_CAL_BYTES):return None
    if embedded and hashlib.sha256(calc_raw).hexdigest()!=prepared.get("labelsSHA256"):return None
    try:root=_embedded_root if embedded and _embedded_root is not None else ET.fromstring(calc_raw)
    except ET.ParseError:return None
    if root.tag!=(XSD if embedded else L+"linkbase"):return None
    stem=prepared["source"].rsplit("/",1)[-1][:-8];matched=[]
    for link in root.iter(L+"calculationLink"):
        role=link.get(X+"role","")
        if not ROLE.fullmatch(role.rsplit("/",1)[-1]):continue
        loc={}
        for n in link:
            if n.tag!=L+"loc":continue
            target=_official_locator(n.get(X+"href"),namespaces,stem)
            if target:loc.setdefault(n.get(X+"label"),set()).add(target)
        arcs=[]
        for n in link:
            if n.tag!=L+"calculationArc":continue
            a=loc.get(n.get(X+"from"),set());b=loc.get(n.get(X+"to"),set())
            if len(b)!=1:continue
            try:w=Decimal(n.get("weight",""))
            except InvalidOperation:w=None
            arcs.append((next(iter(a)) if len(a)==1 else ("",""),next(iter(b)),w))
        fields={};witnesses=[]
        for key,group in prepared["candidate"].items():
            proof=[]
            for item in group["items"]:
                f=item["fact"];target=(f["namespace"],f["tag"])
                relevant=[(p,w) for p,t,w in arcs if t==target]
                if len(relevant)!=1:break
                p,w=relevant[0]
                allowed={item["parent"]}
                if key=="liquidity":allowed.add(AGG)
                if not _GAAP.fullmatch(p[0]) or p[1] not in allowed or w!=1:break
                proof.append({"parent":p[1],"child":target[1],"weight":1})
            if len(proof)!=len(group["items"]):continue
            if key=="liquidity":
                parents={p["parent"] for p in proof}
                if len(parents)!=1:continue
                if parents=={AGG}:
                    agg=group["aggregate"];target=(agg["namespace"],AGG)
                    upward=[(p,w) for p,t,w in arcs if t==target]
                    children=[(t,w) for p,t,w in arcs if p==target]
                    expected_children={(i["fact"]["namespace"],i["fact"]["tag"]) for i in group["items"]}
                    if len(upward)!=1 or not _GAAP.fullmatch(upward[0][0][0]) or upward[0][0][1]!="Assets" or upward[0][1]!=1:continue
                    if len(children)!=len(expected_children) or {t for t,w in children if w==1}!=expected_children:continue
                    proof.append({"parent":"Assets","child":AGG,"weight":1})
            fields[key]=group;witnesses.extend(proof)
        if fields:matched.append((role,fields,witnesses))
    if len(matched)!=1:return None
    role,fields,witnesses=matched[0]
    return {k:v for k,v in prepared.items() if k!="candidate"}|{"method":"same_filing_sector_statement_balance_lines","fields":fields,"calculationUrl":calc_url,"calculationSHA256":hashlib.sha256(calc_raw).hexdigest(),"calculationRole":role,"calculationWitnesses":witnesses,"basis":"Direct sector-specific reported balance sheet lines, not generic corporate cash, comprehensive debt, net cash, current ratio, or leverage. Bank deposits at other banks are assets, not customer deposits; insurer cash is literal reported cash."}
