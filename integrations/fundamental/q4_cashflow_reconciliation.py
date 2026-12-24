"""Recover same-period Q4 cash flow from exact already-loaded annual and
next-year Q3 comparative XBRL. Applies only when existing TTM precision logic
already fetched both bodies, never adds requests or changes populated fields.
No financial institutions, mixed capital scopes, or successor stitching.
"""
from datetime import timedelta
from decimal import Decimal
from ttm_source_reconciliation import day, dec, bound, _source_records

TAG={"ocf":"NetCashProvidedByUsedInOperatingActivities","capex":"PaymentsToAcquirePropertyPlantAndEquipment"}
ALTERNATE={"NetCashProvidedByUsedInOperatingActivitiesContinuingOperations","PaymentsToAcquireProductiveAssets"}
def recover_q4_cashflow(core,sources,companyfacts,submissions,cik,asof):
    if core.get("partial") is not False or core.get("identityVerified") is not True:return core
    sic=str(submissions.get("sic",""))
    if not sic.isdigit() or sic.startswith(("60","61","62","63","64","65","67","49")):return core
    source_meta=_source_records(submissions,cik,asof)
    proofs=[p for p in core.get("ttm",{}).get("provenance",{}).values() if p.get("method")=="source_verified_cumulative_ttm"]
    routes=set()
    for p in proofs:
        fs=p.get("facts",[])
        if len(fs)==3:
            fy,now,prior=fs
            if fy.get("start")==prior.get("start") and fy.get("accession")!=prior.get("accession")==now.get("accession"):
                routes.add((fy.get("start"),fy.get("end"),prior.get("end"),fy.get("accession"),prior.get("accession"),now.get("end")))
    if len(routes)!=1:return core
    return _recover_route(core,sources,companyfacts,source_meta,next(iter(routes)),asof,older=False)

def _recover_route(core,sources,companyfacts,source_meta,route,asof,*,older):
    start,end,ytd,fy_acc,q_acc,nextytd=route;days=[day(x) for x in (start,end,ytd,nextytd)]
    if any(d is None for d in days):return core
    s,e,y,n=days;qs=(y+timedelta(days=1)).isoformat()
    if not (350<=(e-s).days+1<=380 and 240<=(y-s).days+1<=290 and 70<=(e-y).days<=125 and 350<=(n-y).days<=380):return core
    fym=source_meta.get(fy_acc);qm=source_meta.get(q_acc)
    if not fym or not qm or fym["form"]!="10-K" or qm["form"]!="10-Q" or qm["report"]!=nextytd:return core
    if not older and fym["report"]!=end:return core
    if older and (not 350<=(day(fym["report"])-e).days<=380 or not any(v["form"]=="10-K" and v["report"]==end for v in source_meta.values())):return core
    if any(v["form"].endswith("/A") and v["report"] in (end,ytd,nextytd) for v in source_meta.values()):return core
    if fy_acc not in sources or q_acc not in sources:return core
    facts=companyfacts.get("facts",{}).get("us-gaap",{})
    def stable_fact(tag,begin,finish,accession,source):
        # Require exact official XML and matching CompanyFacts with stable
        # amounts in all valid original and comparative periodic disclosures.
        vals=[]
        for cf in facts.get(tag,{}).get("units",{}).get("USD",[]):
            if cf.get("start")!=begin or cf.get("end")!=finish or cf.get("form") not in ("10-Q","10-Q/A","10-K","10-K/A"):continue
            if day(cf.get("filed")) is None or day(cf["filed"])>asof:continue
            if cf.get("form","").endswith("/A"):return None
            value=dec(cf.get("val"))
            if value is None:return None
            vals.append((value,cf.get("accn"),cf.get("filed"),cf.get("form")))
        if not vals or len({v[0] for v in vals})!=1:return None
        value=vals[0][0];valid=[v for v in vals if v[1]==accession and v[2]==source_meta[accession]["filed"] and v[3]==source_meta[accession]["form"]]
        match=source["facts"].get((tag,begin,finish),set())
        if not valid or len(match)!=1:return None
        xml_v,precision=next(iter(match))
        if xml_v!=value or bound(precision) is None or value!=value.to_integral_value() or abs(value)>2**53-1:return None
        return {"tag":tag,"start":begin,"end":finish,"accession":accession,"filed":source_meta[accession]["filed"],"form":source_meta[accession]["form"],"value":int(value),"unit":"USD","decimals":precision,
                "url":source["url"],"precisionSource":{"url":source["url"],"sha256":source["sha256"],"basis":"exact consolidated issuer XBRL fact; declared decimals"}}
    # Explicit annual and same-year comparative tag only. If competing OCF
    # continuing-only or broad productive assets appears in either exact
    # source period, decline Q4 rather than silently choose a scope.
    if any(sources[acc]["facts"].get((tag,start,finish)) for acc,finish in ((fy_acc,end),(q_acc,ytd)) for tag in ALTERNATE):return core
    operands={}
    for field,tag in TAG.items():
        a=stable_fact(tag,start,end,fy_acc,sources[fy_acc]); b=stable_fact(tag,start,ytd,q_acc,sources[q_acc])
        if not a or not b or a["decimals"]!=b["decimals"]:return core
        if field=="capex" and not (a["value"]>=b["value"]>=0):return core
        # An exact standalone quarter in CompanyFacts must not conflict.
        value=a["value"]-b["value"]
        direct=[dec(r.get("val")) for r in facts.get(tag,{}).get("units",{}).get("USD",[]) if r.get("start")==qs and r.get("end")==end and r.get("form") in ("10-Q","10-K","10-Q/A","10-K/A") and day(r.get("filed")) and day(r["filed"])<=asof]
        if any(v!=value for v in direct):return core
        operands[field]=(value,{"method":"source_verified_fiscal_year_minus_ytd","facts":[a,b]})
    rows=core.get("quarterly",[]);targets=[i for i,r in enumerate(rows) if r.get("start")==qs and r.get("end")==end and r.get("fcf") is None]
    if len(targets)!=1:return core
    i=targets[0];q=rows[i]
    if any(q.get(f) is not None and q[f]!=value for f,(value,_) in operands.items()):return core
    out=dict(q);out["provenance"]=dict(q.get("provenance",{}))
    for f,(value,prov) in operands.items():
        if q.get(f) is None:out[f]=value;out["provenance"][f]=prov
    out["fcf"]=out["ocf"]-out["capex"]
    out["provenance"]["fcf"]={"method":"operating_cash_flow_minus_capex","components":{f:out["provenance"][f] for f in TAG}}
    # Prior populated TTM and comparisons untouched: the recovery only fills
    # the exact quarter in question; no invented same-basis YoY.
    new=list(rows);new[i]=out
    return {**core,"quarterly":new,"limitations":[*core.get("limitations",[]),"A missing fiscal fourth-quarter free cash flow uses exact annual less nine-month reported cash flow and PP&E, verified against the already-loaded annual and comparative quarterly source instances; source rounding disclosed."]}


def recover_previous_q4_cashflow(core,sources,companyfacts,submissions,cik,asof,fetch_bytes):
    """At most one strictly identified older comparative Q3 instance, only
    when the newer Q4 successfully recovered from already-loaded TTM sources.
    Uses exact prior FY comparison in the same annual XBRL already loaded.
    Failure returns existing candidate and emits no paid request or retry.
    A failed optional body is not cached as a complete core result.
    """
    if core.get("partial") is not False or core.get("identityVerified") is not True:return core
    if len(sources)!=2 or not callable(fetch_bytes):return core
    source_meta=_source_records(submissions,cik,asof)
    tagged=[r for r in core.get("quarterly",[]) if r.get("provenance",{}).get("ocf",{}).get("method")=="source_verified_fiscal_year_minus_ytd"]
    if len(tagged)!=1:return core
    new=tagged[0];w=new["provenance"]["ocf"]["facts"]
    if len(w)!=2:return core
    fy,wq=w;fy_acc=fy["accession"];begin=day(fy["start"]);fyend=day(fy["end"]);nextq=day(wq["end"])
    if not begin or not fyend or not nextq:return core
    annuals=[a for a in core.get("annual",[]) if day(a.get("end"))==begin-timedelta(days=1) and day(a.get("start")) and 350<=(day(a["end"])-day(a["start"])).days+1<=380]
    if len(annuals)!=1:return core
    old=annuals[0];s=day(old["start"]);e=day(old["end"])
    candidates=[r for r in core.get("quarterly",[]) if r.get("end")==e.isoformat() and r.get("fcf") is None and day(r.get("start")) and 70<=(e-day(r["start"])).days+1<=125]
    if len(candidates)!=1:return core
    q=candidates[0];y=day(q["start"])-timedelta(days=1)
    if not (240<=(y-s).days+1<=290 and 350<=(nextq-y).days<=380):return core
    # The already-used newest comparative YTD end identifies the actual
    # corresponding original 10-Q report date in the prior fiscal year.
    q3=[(a,v) for a,v in source_meta.items() if v["form"]=="10-Q" and v["report"]==nextq.isoformat()]
    if len(q3)!=1:return core
    q_acc,qm=q3[0]
    if q_acc in sources or fy_acc not in sources or any(v["form"].endswith("/A") and v["report"] in (e.isoformat(),y.isoformat(),nextq.isoformat()) for v in source_meta.values()):return core
    # Pre-admit the exact annual XML comparatives and stable same-period
    # CompanyFacts for both annual and Q3 source; no speculative requests.
    facts=companyfacts.get("facts",{}).get("us-gaap",{})
    for field,tag in TAG.items():
        available=sources[fy_acc]["facts"].get((tag,s.isoformat(),e.isoformat()),set())
        if len(available)!=1:return core
        (annual_value,annual_precision),=available
        if bound(annual_precision) is None:return core
        hist=[]
        for start,finish,accession in ((s.isoformat(),e.isoformat(),fy_acc),(s.isoformat(),y.isoformat(),q_acc)):
            records=[r for r in facts.get(tag,{}).get("units",{}).get("USD",[]) if r.get("start")==start and r.get("end")==finish and r.get("form") in ("10-K","10-Q","10-K/A","10-Q/A") and day(r.get("filed")) and day(r["filed"])<=asof]
            if not records or any(r["form"].endswith("/A") for r in records):return core
            values={dec(r.get("val")) for r in records}
            if len(values)!=1 or None in values or not any(r.get("accn")==accession and r.get("filed")==source_meta[accession]["filed"] and r.get("form")==source_meta[accession]["form"] for r in records):return core
            hist.append(next(iter(values)))
        if hist[0]!=annual_value or field=="capex" and not hist[0]>=hist[1]>=0:return core
    try:
        import hashlib
        from ttm_source_reconciliation import _exact_xml_facts
        raw=fetch_bytes(qm["path"])
        extra={"facts":_exact_xml_facts(raw,cik),"url":"https://www.sec.gov"+qm["path"],"sha256":hashlib.sha256(raw).hexdigest()}
    except (OSError,RuntimeError,ValueError,TypeError):return {**core,"q4CashflowSourceUnavailable":True,"limitations":[*core.get("limitations",[]),"Optional older fiscal fourth-quarter cash-flow source unavailable; prior values retained without retry."]}
    result=_recover_route(core,{**sources,q_acc:extra},companyfacts,source_meta,
                          (s.isoformat(),e.isoformat(),y.isoformat(),fy_acc,q_acc,nextq.isoformat()),asof,older=True)
    return result
