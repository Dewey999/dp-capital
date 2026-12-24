"""Optional SEC source-confirmed TTM conflict reconciliation.

Called server-side only after normalizer with trusted raw CompanyFacts and
submissions already in memory. At most two SEC raw statement instances, no
additional CompanyFacts request. No ticker-specific facts/URLs or dividends.
No network on import. Never correct covered figures, only withheld conflicting
TTM fields from the explicit FY + current YTD - prior YTD method.
"""
from datetime import date,timedelta,datetime,timezone
from decimal import Decimal,InvalidOperation
import hashlib,io,math,re,xml.etree.ElementTree as ET

ACC=re.compile(r"^\d{10}-\d{2}-\d{6}$")
DOC=re.compile(r"^[A-Za-z0-9_.-]+[.]htm$")
I="{http://www.xbrl.org/2003/instance}"
ALLOWED_FIELDS={"revenue","netIncome","grossProfit","operatingIncome"}

def day(value):
    try:return date.fromisoformat(value)
    except (ValueError,TypeError):return None

def dec(value):
    if type(value) not in (int,float) or not math.isfinite(value):return None
    try:return Decimal(str(value))
    except InvalidOperation:return None

def bound(precision):
    if precision=="INF":return Decimal(0)
    if not isinstance(precision,str) or not re.fullmatch(r"-?\d{1,2}",precision):return None
    n=int(precision)
    if not -12<=n<=8:return None
    return Decimal("0.5")*(Decimal(10)**(-n))

def _source_records(submissions,cik,asof):
    if not isinstance(submissions,dict) or str(submissions.get("cik","")).lstrip("0")!=str(cik):return {}
    recent=submissions.get("filings",{}).get("recent",{})
    result={}
    for form,acc,report,filed,doc in zip(*(recent.get(k,[]) for k in ("form","accessionNumber","reportDate","filingDate","primaryDocument"))):
        report_day=day(report);filed_day=day(filed)
        if form not in ("10-K","10-K/A","10-Q","10-Q/A") or not isinstance(acc,str) or not ACC.fullmatch(acc):continue
        if not report_day or not filed_day or not report_day<=filed_day<=asof or not isinstance(doc,str) or not DOC.fullmatch(doc):continue
        row={"form":form,"report":report,"filed":filed,"path":f"/Archives/edgar/data/{cik}/{acc.replace('-','')}/{doc[:-4]}_htm.xml"}
        if acc in result and result[acc]!=row:return {}
        result[acc]=row
    return result

def _cf_operand(facts,proof):
    tag=proof.get("tag");start=proof.get("start");end=proof.get("end");acc=proof.get("accession")
    if not isinstance(tag,str) or not re.fullmatch(r"[A-Za-z][A-Za-z0-9]*",tag) or not day(start) or not day(end):return None
    if not isinstance(acc,str) or not ACC.fullmatch(acc):return None
    matches=[]
    for row in facts.get(tag,{}).get("units",{}).get("USD",[]):
        if (row.get("start"),row.get("end"),row.get("accn"),row.get("filed"),row.get("form"))!=(start,end,acc,proof.get("filed"),proof.get("form")):continue
        value=dec(row.get("val"))
        if value is None:return None
        matches.append(value)
    if not matches or len(set(matches))!=1:return None
    return tag,start,end,acc,matches[0]

def _exact_xml_facts(raw,cik):
    """Return consolidated dimensionless USD XBRL fact values/precision.
    Repeated contexts or tags with conflicting values/decimals are ambiguous.
    DTD/entity XML, namespace ambiguity, wrong issuer and oversized documents fail closed."""
    if not isinstance(raw,bytes) or len(raw)>12_000_000:raise ValueError("Unsafe issuer XML")
    upper=raw.upper()
    if b"<!DOCTYPE" in upper or b"<!ENTITY" in upper:raise ValueError("Unsafe issuer XML")
    del upper
    prefixes={}
    stream=ET.iterparse(io.BytesIO(raw),events=("start-ns",))
    try:
        for _,item in stream:
            prefix,uri=item;prefixes.setdefault(prefix,set()).add(uri)
        root=stream.root
    except ET.ParseError as exc:raise ValueError("Invalid issuer XML") from exc
    if root is None or root.tag!=I+"xbrl":raise ValueError("Not an issuer XBRL instance")
    contexts={};units=set()
    for el in root:
        if el.tag==I+"context":
            entity=el.find(I+"entity"); period=el.find(I+"period")
            if entity is None or period is None or len(el)!=2 or len(entity)!=1 or len(period)!=2:continue
            ident=entity[0]
            if ident.tag!=I+"identifier" or ident.get("scheme")!="http://www.sec.gov/CIK" or not str(ident.text).strip().isdecimal() or int(ident.text)!=cik:continue
            start=period.findtext(I+"startDate");end=period.findtext(I+"endDate")
            if day(start) and day(end):
                cid=el.get("id")
                if cid in contexts and contexts[cid]!=(start,end):raise ValueError("Ambiguous context ID")
                contexts[cid]=(start,end)
        elif el.tag==I+"unit" and len(el)==1 and el[0].tag==I+"measure":
            unit=el[0].text or ""
            prefix,sep,name=unit.partition(":")
            if sep and name=="USD" and prefixes.get(prefix)=={"http://www.xbrl.org/2003/iso4217"}:units.add(el.get("id"))
    facts={}
    for el in root:
        if not el.tag.startswith("{http://fasb.org/us-gaap/") or el.get("contextRef") not in contexts or el.get("unitRef") not in units or not el.text:continue
        tag=el.tag.split("}",1)[1];start,end=contexts[el.get("contextRef")]
        try:value=Decimal(el.text.strip())
        except InvalidOperation:continue
        precision=el.get("decimals")
        if not value.is_finite():continue
        facts.setdefault((tag,start,end),set()).add((value,precision))
    return facts

def _plan(core,companyfacts,submissions,cik,asof):
    if not isinstance(core,dict) or not isinstance(companyfacts,dict) or str(companyfacts.get("cik","")).lstrip("0")!=str(cik):return {},{}
    t=core.get("ttm",{});end=day(t.get("end"));start=day(t.get("start"))
    if not start or not end or not 350<=(end-start).days+1<=380:return {},{}
    src=_source_records(submissions,cik,asof);facts=companyfacts.get("facts",{}).get("us-gaap",{})
    plans={};paths={}
    for metric,p in t.get("provenance",{}).items():
        if metric not in ALLOWED_FIELDS or t.get(metric) is not None or p.get("method")!="conflicting_ttm_paths":continue
        alternate=p.get("alternate",{});ps=alternate.get("facts",[])
        if alternate.get("method")!="fiscal_year_plus_current_ytd_minus_prior_ytd" or not isinstance(ps,list) or len(ps)!=3:continue
        operands=[_cf_operand(facts,q) for q in ps]
        if any(x is None for x in operands):continue
        fy,now,past=operands
        oldsrc=src.get(fy[3]);newsrc=src.get(now[3])
        if not oldsrc or not newsrc or oldsrc["form"] not in ("10-K","10-K/A") or newsrc["form"] not in ("10-Q","10-Q/A"):continue
        if oldsrc["report"]!=fy[2] or newsrc["report"]!=now[2] or now[3]!=past[3] or fy[3]==now[3]:continue
        if not (fy[0]==now[0]==past[0] and fy[1]==past[1] and day(fy[2])+timedelta(days=1)==day(now[1]) and
                day(now[2])==end and day(past[2])+timedelta(days=1)==start and day(past[2])<day(fy[2])):continue
        fy_len=(day(fy[2])-day(fy[1])).days+1
        now_len=(day(now[2])-day(now[1])).days+1;past_len=(day(past[2])-day(past[1])).days+1
        if not (350<=fy_len<=380 and 70<=now_len<=290 and abs(now_len-past_len)<=7):continue
        cumulative=fy[4]+now[4]-past[4]
        quarters=dec(p.get("quarterSumValue"));original=dec(p.get("alternateValue"))
        if quarters is None or original is None or original!=cumulative or quarters==cumulative:continue
        plans[metric]={"operands":operands,"value":cumulative,"quarterSum":quarters}
        paths[fy[3]]=oldsrc["path"];paths[now[3]]=newsrc["path"]
    # Only one authoritative annual + one current accession may be read.
    if len(paths)!=2 or (len(plans)<2 and not ({"revenue","netIncome"}&plans.keys())):return {},{}
    return plans,paths

def reconcile_ttm(core,companyfacts,submissions,cik,fetch_bytes,asof=None):
    """Return core unchanged unless exact source reconciliation succeeds.
    Transport failures only: mark partial; no retries or source amount guesses."""
    asof=asof or datetime.now(timezone.utc).date()
    plans,paths=_plan(core,companyfacts,submissions,cik,asof)
    if not plans:return core
    sources={}
    try:
        for acc,path in paths.items():
            raw=fetch_bytes(path)
            sources[acc]={"facts":_exact_xml_facts(raw,cik),"url":"https://www.sec.gov"+path,
                          "sha256":hashlib.sha256(raw).hexdigest()}
    except (OSError,RuntimeError):
        return {**core,"partial":True,"limitations":[*core.get("limitations",[]),"TTM precision source unavailable; conflicting values remain withheld."]}
    except (ValueError,TypeError):
        return {**core,"limitations":[*core.get("limitations",[]),"TTM precision source could not be verified; conflicting values remain withheld."]}
    t=dict(core["ttm"]);t["provenance"]=dict(t["provenance"]);resolved=[]
    for metric,p in plans.items():
        details=[];precision_sum=Decimal(0)
        for tag,start,end,acc,value in p["operands"]:
            s=sources[acc];matches=s["facts"].get((tag,start,end),set())
            # Exact match must be sole value and precision for this context;
            # duplicate identical facts are fine, conflicting figures or
            # contradictory decimals are not an authoritative precision basis.
            if len(matches)!=1:break
            matched_value,precision=next(iter(matches));error=bound(precision)
            if matched_value!=value or error is None:break
            precision_sum+=error
            details.append({"tag":tag,"start":start,"end":end,"accession":acc,"value":int(value) if value==value.to_integral_value() else float(value),"unit":"USD","decimals":precision,
                            "precisionSource":{"url":s["url"],"sha256":s["sha256"],"basis":"exact consolidated issuer XBRL fact; declared decimals"}})
        if len(details)!=3 or abs(p["value"]-p["quarterSum"])>precision_sum:continue
        def scalar(n):return int(n) if n==n.to_integral_value() else float(n)
        t[metric]=scalar(p["value"])
        t["provenance"][metric]={"method":"source_verified_cumulative_ttm","facts":details,
            "quarterSumValue":scalar(p["quarterSum"]),"roundingDifference":scalar(p["value"]-p["quarterSum"]),
            "declaredCumulativeRoundingBound":scalar(precision_sum)}
        resolved.append(metric)
    if not resolved:return {**core,"limitations":[*core.get("limitations",[]),"TTM source precision did not resolve conflicting figures."]}
    for margin,numerator in (("grossMargin","grossProfit"),("operatingMargin","operatingIncome"),("netMargin","netIncome"),("fcfMargin","fcf")):
        if t.get(margin) is None and dec(t.get(numerator)) is not None and dec(t.get("revenue")) is not None and t["revenue"]>0:
            t[margin]=t[numerator]/t["revenue"]*100
    remaining=any(p.get("method")=="conflicting_ttm_paths" for p in t["provenance"].values())
    limitations=list(core.get("limitations",[]))
    if not remaining:limitations=[x for x in limitations if x!="Conflicting reported trailing-year paths; affected value withheld."]
    limitations.append("Reported cumulative TTM used where exact source-declared rounding bounds reconcile the quarterly sum; source values and bound disclosed.")
    result={**core,"ttm":t,"limitations":limitations}
    # Opportunistic same-source arithmetic; no new fetch and never overwrites core.
    try:
        from cost_scope_evidence import cost_scope_evidence
        extra=cost_scope_evidence(t,sources)
        if extra:result["reportedRevenueLessCostEvidence"]=extra
    except (ValueError,TypeError,KeyError,ArithmeticError):
        pass
    # Additional exact Q4 cash-flow recovery reuses only the existing verified
    # source bodies; no additional SEC request or TTM recalculation.
    try:
        from q4_cashflow_reconciliation import recover_q4_cashflow,recover_previous_q4_cashflow
        result=recover_q4_cashflow(result,sources,companyfacts,submissions,cik,asof)
        result=recover_previous_q4_cashflow(result,sources,companyfacts,submissions,cik,asof,fetch_bytes)
    except (ValueError,TypeError,KeyError,ArithmeticError):pass
    return result
