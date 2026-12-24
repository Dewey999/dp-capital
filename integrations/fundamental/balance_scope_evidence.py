"""Narrow same-accession balance-sheet proof for explicitly labelled cash
and current/noncurrent borrowing lines where generic CompanyFacts scope
is ambiguous. Requires exact dimensionaless parent instance, English terse
filing labels, and a single balance-sheet calculation role with +1 arcs.
No requests in this module. No generic cash/total debt/ratio inference."""
import hashlib,re,xml.etree.ElementTree as ET
from decimal import Decimal,InvalidOperation
from latest_statement_evidence import (_latest_period,_scope,_unit,_member,_symbol,_cik,_I,_ID,_GAAP,_DEI,_NIL,_METADATA,_MAX)
from latest_health_evidence import evidence,interval
L="{http://www.xbrl.org/2003/linkbase}"
X="{http://www.w3.org/1999/xlink}"
LANG="{http://www.w3.org/XML/1998/namespace}lang"
TERSE="http://www.xbrl.org/2003/role/terseLabel"
MAX_LABEL_BYTES=8_000_000
MAX_CAL_BYTES=1_500_000
XSD="{http://www.w3.org/2001/XMLSchema}schema"
CASH_COMPOSITE="CashCashEquivalentsAndShortTermInvestments"
CASH_ONLY="Cash"
DIRECT_CASH="CashAndCashEquivalentsAtCarryingValue"
RESTRICTED_AGG="CashCashEquivalentsRestrictedCashAndRestrictedCashEquivalents"
DISPOSAL_AGG="CashCashEquivalentsRestrictedCashAndRestrictedCashEquivalentsIncludingDisposalGroupAndDiscontinuedOperations"
LEASE_CURRENT="LongTermDebtAndCapitalLeaseObligationsCurrent"
LEASE_UNQUALIFIED="LongTermDebtAndCapitalLeaseObligations"
BORROW_EXTENSION="ShortTermBorrowingsAndLongTermDebtCurrent"
LONG_NONCURRENT="LongTermDebtNoncurrent"
REIT_EXTENSION="RevolvingCreditFacilityAndCommercialPaper"
REIT_STANDARD={"LoansPayable","SecuredDebt","NotesPayable"}
STANDARD={CASH_COMPOSITE,CASH_ONLY,DIRECT_CASH,RESTRICTED_AGG,DISPOSAL_AGG,LEASE_CURRENT,LEASE_UNQUALIFIED,LONG_NONCURRENT,"AssetsCurrent","LiabilitiesCurrent","LiabilitiesNoncurrent","Liabilities","StockholdersEquity"}|REIT_STANDARD
COMPETING={"DebtCurrent","DebtNoncurrent","ShortTermBorrowings","OtherShortTermBorrowings","LongTermDebtCurrent","LongTermDebtAndFinanceLeasesCurrent","LongTermDebtAndFinanceLeasesNoncurrent","LongTermDebtAndCapitalLeaseObligationsNoncurrent","DebtAndFinanceLeasesCurrent","DebtAndFinanceLeasesNoncurrent"}
STRONG_LABELS={
CASH_COMPOSITE:re.compile(r"Cash and cash equivalents",re.I),
CASH_ONLY:re.compile(r"Cash",re.I),
LEASE_CURRENT:re.compile(r"Current portion of long-term debt and other borrowings",re.I),
LEASE_UNQUALIFIED:re.compile(r"Long-term debt and other borrowings",re.I),
BORROW_EXTENSION:re.compile(r"Short-term borrowings and current portion of long-term debt",re.I),
LONG_NONCURRENT:re.compile(r"Long-term debt",re.I),
REIT_EXTENSION:re.compile(r"Revolving credit facilities and commercial paper",re.I),
"LoansPayable":re.compile(r"Term loans, net",re.I),
"SecuredDebt":re.compile(r"Mortgages payable, net",re.I),
"NotesPayable":re.compile(r"Notes payable, net",re.I)}
BALANCE_ROLE=re.compile(r"(?:Role_Statement)?(?:Consolidated|CondensedConsolidated)(?:BalanceSheets?|Statements?ofFinancialPosition)$",re.I)

def _safe_xml(raw,cap):
    if not isinstance(raw,bytes) or not 0<len(raw)<=cap or b"\x00" in raw:return False
    upper=raw.upper()
    return b"<!DOCTYPE" not in upper and b"<!ENTITY" not in upper

def _official_locator(href,namespaces,stem):
    if not isinstance(href,str) or href.count("#")!=1:return None
    doc,ident=href.rsplit("#",1)
    prefix,sep,local=ident.partition("_")
    ns=namespaces.get(prefix,set())
    if not sep or len(ns)!=1 or not _ID.fullmatch(local):return None
    uri=next(iter(ns))
    if _GAAP.fullmatch(uri):
        if not re.fullmatch(r"https://xbrl\.fasb\.org/us-gaap/[0-9]{4}/elts/us-gaap-[0-9]{4}\.xsd",doc):return None
        if doc.rsplit("/",1)[-1]!=f"us-gaap-{uri[-4:]}.xsd":return None
    else:
        if doc!=stem+".xsd" or not re.fullmatch(r"https?://[A-Za-z0-9.-]+/[0-9]{8}",uri):return None
    return uri,local

def _label_map(labels,namespaces,stem):
    out={}
    for link in labels.iter(L+"labelLink"):
        loc={}
        for n in link:
            if n.tag!=L+"loc":continue
            key=n.get(X+"label")
            target=_official_locator(n.get(X+"href"),namespaces,stem)
            if target:loc.setdefault(key,set()).add(target)
        lab={}
        for n in link:
            if n.tag!=L+"label" or n.get(X+"role")!=TERSE or n.get(LANG,"").lower() not in ("en","en-us"):continue
            val=" ".join("".join(n.itertext()).split())
            if val and len(val)<200:lab.setdefault(n.get(X+"label"),set()).add(val)
        for n in link:
            if n.tag!=L+"labelArc":continue
            terms=loc.get(n.get(X+"from"),set())
            if len(terms)!=1:continue
            concept=next(iter(terms))
            out.setdefault(concept,set()).update(lab.get(n.get(X+"to"),set()))
    return out

def prepare_balance_scope(raw,root,namespaces,labels_raw,label_root,labels_url,*,submissions,ticker,cik,latest,source_url,asof):
    ticker=_symbol(ticker)
    if not isinstance(raw,bytes) or not 0<len(raw)<=12_000_000 or getattr(root,"tag",None)!=_I+"xbrl" or not isinstance(namespaces,dict):return None
    if not (CASH_COMPOSITE.encode() in raw or CASH_ONLY.encode()+b">" in raw or LEASE_CURRENT.encode() in raw or BORROW_EXTENSION.encode() in raw or REIT_EXTENSION.encode() in raw):return None
    sic=str(submissions.get("sic",""))
    if not re.fullmatch(r"\d{4}",sic) or sic.startswith(("60","61","62","63")) or (sic.startswith("67") and sic!="6798"):return None
    end=_latest_period(submissions,cik,ticker,latest,source_url,asof)
    if not end or not _safe_xml(labels_raw,MAX_LABEL_BYTES):return None
    stem=latest["doc"][:-4];report_end=end.isoformat()
    embedded=labels_url==source_url[:-8]+".xsd" and getattr(label_root,"tag",None)==XSD
    ordinary=labels_url==source_url[:-8]+"_lab.xml" and getattr(label_root,"tag",None)==L+"linkbase"
    if not (embedded or ordinary):return None
    if embedded:
        refs=[n.get(X+"href") for n in root if n.tag==L+"schemaRef"]
        if refs!=[stem+".xsd"] or label_root.get("targetNamespace") not in {u for uris in namespaces.values() for u in uris}:return None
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
    meta={};fields={};tax={};competing=set()
    for n in root:
        uri,_,local=n.tag[1:].partition("}")
        ctx=n.get("contextRef")
        if ctx not in scopes:continue
        start,member=scopes[ctx]
        if member!="dimensionless":continue
        if _DEI.fullmatch(uri) and local in _METADATA and isinstance(n.text,str) and not len(n) and n.get(_NIL) not in ("true","1"):
            meta.setdefault(ctx,{}).setdefault(local,set()).add(" ".join(n.text.split()));continue
        if start is not None:continue
        if _GAAP.fullmatch(uri) and local in COMPETING:
            competing.add(local);continue
        if not ((_GAAP.fullmatch(uri) and local in STANDARD) or (local in (BORROW_EXTENSION,REIT_EXTENSION) and re.fullmatch(r"https?://[A-Za-z0-9.-]+/[0-9]{8}",uri))):continue
        text=(n.text or "").strip();dec=n.get("decimals","");fid=n.get("id","")
        if units.get(n.get("unitRef"))!="USD" or len(n) or n.get(_NIL) in ("true","1") or n.get("precision") is not None or not _ID.fullmatch(fid) or not re.fullmatch(r"-?[0-9]{1,24}(?:\.0{1,12})?",text):return None
        try:value=Decimal(text)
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
        if len({r[:3] for r in rows})!=1:continue
        f=evidence(rows)
        if f:facts[k]={**f,"namespace":next(iter(tax[k]))}
    labels=_label_map(label_root,namespaces,stem)
    def label(k):
        f=facts.get(k)
        if not f:return None
        options=labels.get((f["namespace"],k),set())
        if len(options)!=1:return None
        lbl=next(iter(options))
        return lbl if STRONG_LABELS[k].fullmatch(lbl) else None
    cash=None;debt=None
    if DIRECT_CASH not in fields:
        for candidate,agg in ((CASH_COMPOSITE,RESTRICTED_AGG),(CASH_ONLY,DISPOSAL_AGG)):
            if candidate not in facts or agg not in facts or "AssetsCurrent" not in facts:continue
            if facts[candidate]["value"]!=facts[agg]["value"] or facts[candidate]["contextRef"]!=facts[agg]["contextRef"] or facts[candidate]["decimals"]!=facts[agg]["decimals"] or facts[candidate]["value"]>facts["AssetsCurrent"]["value"] or facts[candidate]["contextRef"]!=facts["AssetsCurrent"]["contextRef"] or facts[candidate]["decimals"]!=facts["AssetsCurrent"]["decimals"]:continue
            lbl=label(candidate)
            if not lbl:continue
            if cash is not None:cash=None;break
            cash={"fact":facts[candidate],"aggregate":facts[agg],"label":lbl,"method":"as_reported_cash_equivalents_composite" if candidate==CASH_COMPOSITE else "as_reported_cash_only"}
    if not competing:
        for current,noncurrent in ((LEASE_CURRENT,LEASE_UNQUALIFIED),(BORROW_EXTENSION,LONG_NONCURRENT)):
            if not {current,noncurrent,"LiabilitiesCurrent"}<=facts.keys():continue
            c,n=facts[current],facts[noncurrent]
            if c["contextRef"]!=n["contextRef"] or c["decimals"]!=n["decimals"] or c["value"]>facts["LiabilitiesCurrent"]["value"] or c["contextRef"]!=facts["LiabilitiesCurrent"]["contextRef"] or c["decimals"]!=facts["LiabilitiesCurrent"]["decimals"]:continue
            cl,nl=label(current),label(noncurrent)
            if not cl or not nl:continue
            if debt is not None:debt=None;break
            debt={"current":c,"noncurrent":n,"currentLabel":cl,"noncurrentLabel":nl,"method":"reported_borrowing_and_lease_obligation_lines" if current==LEASE_CURRENT else "reported_short_and_long_term_borrowing_lines"}
    reit=None
    if sic=="6798" and not competing and REIT_STANDARD|{REIT_EXTENSION,"Liabilities"}<=facts.keys():
        tags=(REIT_EXTENSION,"LoansPayable","SecuredDebt","NotesPayable")
        total=facts["Liabilities"]
        if all((facts[k]["contextRef"],facts[k]["decimals"])==(total["contextRef"],total["decimals"]) and label(k) for k in tags):
            if sum(facts[k]["value"] for k in tags)<=total["value"]:
                reit={"components":[{"fact":facts[k],"label":label(k)} for k in tags],"liabilities":total,"method":"reported_reit_borrowing_sibling_lines"}
    if not cash and not debt and not reit:return None
    return {"ticker":ticker,"issuerCik":cik,"end":report_end,"filed":latest["date"],"accession":latest["accession"],"source":source_url,"sourceSHA256":hashlib.sha256(raw).hexdigest(),"labelsUrl":labels_url,"labelsSHA256":hashlib.sha256(labels_raw).hexdigest(),"currency":"USD","status":"supplemental_not_merged","embeddedCalculation":embedded,"cashCandidate":cash,"debtCandidate":debt,"reitCandidate":reit,"facts":facts}

def finish_balance_scope(prepared,namespaces,calc_raw,calc_url,*,_embedded_root=None):
    if not isinstance(prepared,dict):return None
    embedded=prepared.get("embeddedCalculation") is True
    expected=prepared.get("source","")[:-8]+(".xsd" if embedded else "_cal.xml")
    if calc_url!=expected or not _safe_xml(calc_raw,MAX_LABEL_BYTES if embedded else MAX_CAL_BYTES):return None
    if embedded and hashlib.sha256(calc_raw).hexdigest()!=prepared.get("labelsSHA256"):return None
    try:root=_embedded_root if embedded and _embedded_root is not None else ET.fromstring(calc_raw)
    except ET.ParseError:return None
    if root.tag!=(XSD if embedded else L+"linkbase"):return None
    stem=prepared["source"].rsplit("/",1)[-1][:-8]
    matches=[]
    for link in root.iter(L+"calculationLink"):
        role=link.get(X+"role","")
        if not BALANCE_ROLE.fullmatch(role.rsplit("/",1)[-1]):continue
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
            # A known target with malformed/ambiguous parent or weight is
            # a conflicting witness, never silently ignored.
            try:w=Decimal(n.get("weight",""))
            except InvalidOperation:w=None
            arcs.append((next(iter(a)) if len(a)==1 else ("",""),next(iter(b)),w))
        def arc(f,parent):
            target=(f["namespace"],f["tag"])
            relevant=[(p,w) for p,t,w in arcs if t==target]
            if len(relevant)!=1:return None
            p,w=relevant[0]
            if not _GAAP.fullmatch(p[0]) or p[1]!=parent or w!=1:return None
            return {"parent":p[1],"child":target[1],"weight":1}
        fields={};witnesses=[]
        c=prepared.get("cashCandidate")
        if c:
            proof=arc(c["fact"],"AssetsCurrent")
            if proof:
                fields["cash"]={**c,"assetsCurrent":prepared["facts"]["AssetsCurrent"],"value":c["fact"]["value"],"basis":"As-reported balance sheet label; not standardized cash-equivalent expansion; no securities or bank funding inferred"};witnesses.append(proof)
        d=prepared.get("debtCandidate")
        if d:
            cp=arc(d["current"],"LiabilitiesCurrent")
            np=arc(d["noncurrent"],"LiabilitiesNoncurrent");sibling=None
            nf=prepared["facts"].get("LiabilitiesNoncurrent")
            if np and (not nf or nf["contextRef"]!=d["noncurrent"]["contextRef"] or nf["decimals"]!=d["noncurrent"]["decimals"] or nf["value"]<d["noncurrent"]["value"]):np=None
            # Some statements show long-term debt directly under total
            # liabilities, with current liabilities as a separate sibling.
            if not np:
                nalt=arc(d["noncurrent"],"Liabilities")
                siblings=[(p,t,w) for p,t,w in arcs if _GAAP.fullmatch(p[0]) and _GAAP.fullmatch(t[0]) and p[1]=="Liabilities" and t[1]=="LiabilitiesCurrent"]
                total=prepared["facts"].get("Liabilities");current=prepared["facts"].get("LiabilitiesCurrent")
                if nalt and len(siblings)==1 and siblings[0][2]==1 and total and current and (total["contextRef"],total["decimals"])==(current["contextRef"],current["decimals"])==(d["noncurrent"]["contextRef"],d["noncurrent"]["decimals"]) and total["value"]-current["value"]>=d["noncurrent"]["value"]:np=nalt;sibling={"parent":"Liabilities","child":"LiabilitiesCurrent","weight":1}
            if cp and np:
                fields["borrowings"]={**d,"liabilitiesCurrent":prepared["facts"]["LiabilitiesCurrent"],"noncurrentParentFact":prepared["facts"]["Liabilities" if sibling else "LiabilitiesNoncurrent"],"value":d["current"]["value"]+d["noncurrent"]["value"],"basis":"Sum of explicitly reported current and noncurrent borrowing lines; not comprehensive debt; excludes other obligations"}
                witnesses.extend((cp,np))
                if sibling:witnesses.append(sibling)
        reit=prepared.get("reitCandidate")
        if reit:
            proofs=[arc(c["fact"],"Liabilities") for c in reit["components"]]
            if all(proofs):
                fields["reitBorrowings"]={**reit,"value":sum(c["fact"]["value"] for c in reit["components"]),"basis":"Four disjoint reported REIT liability lines (revolving facilities and commercial paper already combined, term loans, mortgages, notes payable net); not comprehensive debt; excludes other obligations"}
                witnesses.extend(proofs)
        if fields:matches.append((role,fields,witnesses))
    if len(matches)!=1:return None
    role,fields,witnesses=matches[0]
    return {k:v for k,v in prepared.items() if k not in ("cashCandidate","debtCandidate","reitCandidate","facts")}|{"method":"same_filing_label_and_balance_calculation_scope","fields":fields,"calculationUrl":calc_url,"calculationSHA256":hashlib.sha256(calc_raw).hexdigest(),"calculationRole":role,"calculationWitnesses":witnesses}
