"""Experimental SEC-only normalization. No account, market engine or AI access."""
import datetime as dt
import math
import re
import threading

_LOCKS = tuple(threading.Lock() for _ in range(32))

ACC = re.compile(r"^\d{10}-\d{2}-\d{6}$")
FORMS = {"10-K", "10-Q", "10-K/A", "10-Q/A"}
METRICS = {
    "revenue": ("Revenues", "SalesRevenueNet", "RevenueFromContractWithCustomerExcludingAssessedTax"),
    "netIncome": ("NetIncomeLoss",),
    "dilutedEps": ("EarningsPerShareDiluted",),
    "grossProfit": ("GrossProfit",),
    "operatingIncome": ("OperatingIncomeLoss",),
    "ocf": ("NetCashProvidedByUsedInOperatingActivities",),
    "capex": ("PaymentsToAcquireProductiveAssets", "PaymentsToAcquirePropertyPlantAndEquipment"),
}
HEALTH = {
    "cash": ("CashAndCashEquivalentsAtCarryingValue",),
    "currentAssets": ("AssetsCurrent",),
    "currentLiabilities": ("LiabilitiesCurrent",),
    "equity": ("StockholdersEquity",),
    "debtTotal": ("DebtCurrentAndNoncurrent", "LongTermDebtAndShortTermDebt"),
    "debtCurrent": ("DebtCurrent",),
    "debtNoncurrent": ("LongTermDebtNoncurrent",),
}

def day(value):
    try: return dt.date.fromisoformat(value)
    except (TypeError, ValueError): return None

def number(value):
    return type(value) in (float, int) and math.isfinite(value)

def link(cik, accession):
    return f"https://www.sec.gov/Archives/edgar/data/{cik}/{accession.replace('-', '')}/{accession}-index.htm"

def records(facts, tags, unit, asof, instant=False):
    rows = []
    for rank, tag in enumerate(tags):
        for row in facts.get(tag, {}).get("units", {}).get(unit, []):
            end, start, filed = (day(row.get(k)) for k in ("end", "start", "filed"))
            acc, value = row.get("accn"), row.get("val")
            if (not end or not filed or not end <= filed <= asof or not number(value)
                or not isinstance(acc, str) or not ACC.fullmatch(acc) or row.get("form") not in FORMS):
                continue
            if instant and start is not None: continue
            if not instant and (not start or start > end): continue
            rows.append((start, end, filed, acc, rank, tag, value, (), row.get("decimals")))
    return rows

def pick(rows, start, end, accession=None):
    matches = [r for r in rows if r[0] == start and r[1] == end and (accession is None or r[3] == accession)]
    if not matches: return None
    # Prefer latest filed snapshot, not a stale preferred-tag observation.
    filed = max(r[2] for r in matches)
    matches = [r for r in matches if r[2] == filed]
    rank = min(r[4] for r in matches)
    matches = [r for r in matches if r[4] == rank]
    return matches[0] if len({r[6] for r in matches}) == 1 else None

def duration(row): return (row[1] - row[0]).days + 1

def ratio(n, d, factor=100):
    return n / d * factor if number(n) and number(d) and d > 0 else None

def minus(a, b):
    return a - b if number(a) and number(b) else None

def val(row): return row[6] if row else None

def proof(row,cik):
    result={"tag":row[5],"start":row[0].isoformat() if row[0] else None,
            "end":row[1].isoformat(),"filed":row[2].isoformat(),"accession":row[3],
            "url":link(cik,row[3])}
    if len(row)>7 and row[7]: result["components"]=[proof(r,cik) for r in row[7]]
    if len(row)>8 and row[8] is not None: result["decimals"]=row[8]
    return result

def is_financial(submissions):
    sic=str(submissions.get("sic",""))
    return sic.startswith(("60","61","62")) and len(sic)==4

def finance_revenue(facts,asof):
    # Net interest plus noninterest income is the standard GAAP consolidated
    # net-revenue basis for lenders; never substitute the ASC606 footnote.
    interest=records(facts,("InterestIncomeExpenseNet",),"USD",asof)
    noninterest=records(facts,("NoninterestIncome",),"USD",asof)
    groups={}; interest_groups={}
    for row in noninterest: groups.setdefault(row[:4],[]).append(row)
    for row in interest: interest_groups.setdefault(row[:4],[]).append(row)
    result=[]
    for key,a in interest_groups.items():
        b=groups.get(key,[])
        if len({r[6] for r in a})==1 and b and len({r[6] for r in b})==1:
            result.append((*key,0,"NetInterestPlusNoninterestIncome",a[0][6]+b[0][6],(a[0],b[0])))
    return result

def total_revenue_rows(facts,asof):
    rows=records(facts,METRICS["revenue"],"USD",asof)
    # Any consolidated total on the exact fiscal period is stronger evidence
    # than partial ASC606 contract revenue, even if the latter was filed later.
    totals={(r[0],r[1]) for r in rows if r[5] in ("Revenues","SalesRevenueNet")}
    return [r for r in rows if r[5]!="RevenueFromContractWithCustomerExcludingAssessedTax" or (r[0],r[1]) not in totals]

def stable(rows,start,end,tag,anchor):
    matched=[r for r in rows if r[0]==start and r[1]==end and r[5]==tag]
    same=[r for r in matched if r[3]==anchor[3]]
    if same: return pick(same,start,end,anchor[3])
    # Across separate filings, use only unambiguous, unchanged comparative facts
    # available by the anchor filing. Refuse a conflicting later restatement.
    if len({r[6] for r in matched})!=1: return None
    eligible=[r for r in matched if r[2]<=anchor[2]]
    return pick(eligible,start,end) if eligible else None

def discrete(rows,start,end,anchor,derive,cik):
    exact=pick(rows,start,end,anchor[3])
    if exact: return exact[6],{"method":"reported","facts":[proof(exact,cik)]}
    if not derive: return None,None
    current=[r for r in rows if r[1]==end and r[0]<start and r[3]==anchor[3] and 140<=duration(r)<=380]
    for cur in sorted(current,key=lambda r:r[0]):
        prev=stable(rows,cur[0],start-dt.timedelta(days=1),cur[5],anchor)
        if prev and pick([r for r in rows if r[5]==cur[5]],cur[0],end,anchor[3])==cur:
            return cur[6]-prev[6],{"method":"cumulative_difference","facts":[proof(cur,cik),proof(prev,cik)]}
    return None,None

def period_rows(rows,quarterly,limit,cik):
    revenue=rows["revenue"]
    covered={(r[0],r[1]) for r in revenue}
    anchor_rows=revenue+[r for r in rows["netIncome"] if (r[0],r[1]) not in covered]
    low,high=(70,110) if quarterly else (350,380)
    groups={}
    for r in anchor_rows:
        if low<=duration(r)<=high:
            groups.setdefault(r[1],set()).add(r[0])
    # Fiscal Q4 may not be published as a standalone quarterly fact. Derive an
    # actual quarter boundary from reported FY and nine-month same-tag facts,
    # never from a guessed 90-day interval.
    if quarterly:
        for fy in anchor_rows:
            if not 350<=duration(fy)<=380: continue
            nine=[r for r in anchor_rows if r[0]==fy[0] and r[5]==fy[5] and
                  250<=duration(r)<=290 and 70<=(fy[1]-r[1]).days<=110 and r[2]<=fy[2]]
            boundaries={r[1] for r in nine if stable(anchor_rows,fy[0],r[1],fy[5],fy)}
            if len(boundaries)==1:
                groups.setdefault(fy[1],set()).add(next(iter(boundaries))+dt.timedelta(days=1))
    results=[]
    for end in sorted(groups,reverse=True):
        if len(groups[end])!=1: continue
        start=next(iter(groups[end]))
        anchor=pick(anchor_rows,start,end)
        if not anchor and quarterly:
            fy=[r for r in anchor_rows if r[1]==end and 350<=duration(r)<=380 and
                stable(anchor_rows,r[0],start-dt.timedelta(days=1),r[5],r)]
            if fy:
                starts={r[0] for r in fy}
                if len(starts)==1: anchor=pick(fy,next(iter(starts)),end)
        if not anchor: continue
        fields={}; provenance={}
        for key,candidates in rows.items():
            fields[key],prov=discrete(candidates,start,end,anchor,quarterly and key!="dilutedEps",cik)
            if prov: provenance[key]=prov
        fields.update(start=start.isoformat(),end=end.isoformat(),filed=anchor[2].isoformat(),accession=anchor[3])
        fields["fcf"]=minus(fields["ocf"],fields["capex"]) if number(fields["capex"]) and fields["capex"]>=0 else None
        if fields["fcf"] is not None:
            provenance["fcf"]={"method":"operating_cash_flow_minus_capex","components":{"ocf":provenance["ocf"],"capex":provenance["capex"]}}
        fields["provenance"]=provenance
        results.append(fields)
        if len(results)>=limit: break
    for cur in results:
        matches=[r for r in results if 350<=(day(cur["end"])-day(r["end"])).days<=380 and
                 abs((day(cur["end"])-day(cur["start"])).days-(day(r["end"])-day(r["start"])).days)<=7]
        if len(matches)!=1: continue
        prior=matches[0]
        cur["yearAgo"]={"end":prior["end"],"start":prior["start"]}
        cur["yoy"]={key:ratio(cur[key]-prior[key],abs(prior[key])) if number(cur[key]) and number(prior[key]) and prior[key]>0 and
                         same_basis(cur,prior,key) else None
                    for key in ("revenue","netIncome","dilutedEps","fcf")}
    return results

def fact_tags(evidence):
    if not isinstance(evidence,dict): return frozenset()
    tags=set()
    for fact in evidence.get("facts",[]):
        tags.add(fact.get("tag"))
    components=evidence.get("components")
    if isinstance(components,dict):
        for p in components.values(): tags.update(fact_tags(p))
    return frozenset(t for t in tags if t)

def same_basis(a,b,field):
    ta=fact_tags(a.get("provenance",{}).get(field))
    tb=fact_tags(b.get("provenance",{}).get(field))
    return bool(ta and ta==tb)

def consistent_sum(q, field):
    values = [r[field] for r in q]
    return sum(values) if all(number(x) for x in values) and all(same_basis(q[0],r,field) for r in q[1:]) else None

def rounding_bound(evidence):
    if not isinstance(evidence,dict): return None
    if "facts" in evidence:
        bounds=[]
        for f in evidence["facts"]:
            precision=f.get("decimals")
            if precision=="INF": bounds.append(0)
            else:
                try:
                    d=int(precision)
                    if not -12<=d<=8: return None
                    bounds.append(0.5*10**(-d))
                except (ValueError,TypeError): return None
        return sum(bounds)
    components=evidence.get("components")
    if isinstance(components,dict): components=list(components.values())
    if isinstance(components,list) and components:
        bounds=[rounding_bound(c) for c in components]
        return sum(bounds) if all(x is not None for x in bounds) else None
    return None

def reported_ttm(rows,q,a,cik):
    """Fiscal FY plus current YTD minus reported prior YTD.
    Both YTD values must share one current accession and taxonomy; FY value must
    have the exact prior-YTD fiscal start, finish immediately before the current
    fiscal start and have a stable, pre-anchor filed amount. Never use EPS.
    """
    if not q or not a or q[0]["end"]<=a[0]["end"]: return {}
    end=day(q[0]["end"]); fiscal_end=day(a[0]["end"])
    fiscal_start=day(a[0]["start"]); current_start=fiscal_end+dt.timedelta(days=1)
    accession=q[0]["accession"]
    fields={}
    for field in ("revenue","netIncome","grossProfit","operatingIncome","ocf","capex"):
        pool=rows[field]
        now=pick(pool,current_start,end,accession)
        if not now or not 70<=duration(now)<=290: continue
        prev=[r for r in pool if r[0]==fiscal_start and r[3]==accession and r[5]==now[5] and
              abs(duration(r)-duration(now))<=7 and 350<=(end-r[1]).days<=380]
        bounds={r[1] for r in prev}
        if len(bounds)!=1: continue
        past=pick(prev,fiscal_start,next(iter(bounds)),accession)
        fy=stable(pool,fiscal_start,fiscal_end,now[5],now)
        if not past or not fy or fy[1]+dt.timedelta(days=1)!=current_start: continue
        value=fy[6]+now[6]-past[6]
        fields[field]=(value,{"method":"fiscal_year_plus_current_ytd_minus_prior_ytd",
                              "facts":[proof(fy,cik),proof(now,cik),proof(past,cik)]})
    if "ocf" in fields and "capex" in fields and fields["capex"][0]>=0:
        fields["fcf"]=(fields["ocf"][0]-fields["capex"][0],{"method":"operating_cash_flow_minus_capex",
                       "components":{"ocf":fields["ocf"][1],"capex":fields["capex"][1]}})
    return fields

def normalize(companyfacts, submissions, ticker, cik, *, asof=None):
    asof = asof or dt.datetime.now(dt.timezone.utc).date()
    empty = dict(ticker=ticker,source="SEC EDGAR",asOf=asof.isoformat(),profile={"sector": None},
                 quarterly=[],annual=[],ttm={},health={},segments=[],segmentPeriod=None,filings=[],insiders=[],
                 ownership={"institutionalPct":None,"insiderPct":None,"holders":[],"period":None},
                 limitations=["Segment dimensions are not in SEC CompanyFacts; see the separate filing-detail section.",
                              "Aggregate ownership is not derived from CompanyFacts or Form 4 transactions.",
                              "Missing or incomparable facts remain unavailable."],partial=False)
    def valid(payload,required):
        return isinstance(payload,dict) and str(payload.get("cik","")).lstrip("0")==str(cik) and isinstance(payload.get(required),dict)
    valid_facts=valid(companyfacts,"facts")
    valid_submissions=valid(submissions,"filings")
    if not valid_facts or not valid_submissions: empty["partial"]=True
    # Explicit cross-issuer mismatches fail closed; absent transport responses can
    # still produce a partial result from the remaining known-correct source.
    for payload in (companyfacts,submissions):
        if isinstance(payload,dict) and payload.get("cik") is not None and str(payload["cik"]).lstrip("0")!=str(cik):
            return empty
    if not valid_facts: companyfacts={"facts":{}}
    if not valid_submissions: submissions={}
    facts = companyfacts.get("facts",{}).get("us-gaap",{})
    rows = {k: records(facts,t,"USD/shares" if k=="dilutedEps" else "USD",asof) for k,t in METRICS.items()}
    banking=finance_revenue(facts,asof)
    financial=is_financial(submissions) or bool(banking)
    rows["revenue"]=banking if financial else total_revenue_rows(facts,asof)
    if not valid_submissions and not financial:
        # Without issuer industry, contract revenue may be a footnote subtotal.
        rows["revenue"]=[r for r in rows["revenue"] if r[5] in ("Revenues","SalesRevenueNet")]
        empty["limitations"].append("Industry unavailable; contract-only revenue withheld.")
    empty["profile"]["revenueBasis"]="Net interest + noninterest income" if financial else "Consolidated revenue (USD)"
    if any(r[5]=="PaymentsToAcquireProductiveAssets" for r in rows["capex"]):
        empty["limitations"].append("FCF may use issuer-reported purchases of productive assets (including intangible assets), not just PP&E; source tag is disclosed.")
    if financial:
        empty["limitations"].append("Financial-company revenue uses GAAP net interest plus noninterest income; industrial gross/operating margin and free cash flow may not be comparable.")
        # Cash flow of a lending business is not directly comparable with industrial
        # operating free cash flow. Avoid publishing an industrial-style FCF on loans.
        for key in ("grossProfit","operatingIncome","ocf","capex"): rows[key]=[]
    q = period_rows(rows,True,12,cik)[:8]; a = period_rows(rows,False,6,cik)[:5]
    empty["quarterly"],empty["annual"] = q,a
    latest = q[:4]
    # Only four contiguous actual discrete periods; never sum overlapping YTD observations.
    if len(latest)==4 and all(day(new["start"])-dt.timedelta(days=1)==day(old["end"]) for new,old in zip(latest,latest[1:])):
        t={k:consistent_sum(latest,k) for k in ("revenue","netIncome","fcf","grossProfit","operatingIncome")}
        t.update(end=latest[0]["end"],start=latest[-1]["start"],
                 provenance={k:{"method":"four_contiguous_quarters","components":[r["provenance"].get(k) for r in latest]}
                             for k in t if t[k] is not None})
        for field,numerator in (("grossMargin","grossProfit"),("operatingMargin","operatingIncome"),("netMargin","netIncome"),("fcfMargin","fcf")):
            t[field]=ratio(t[numerator],t["revenue"])
        empty["ttm"]=t
    elif a and (not q or a[0]["end"] >= q[0]["end"]):
        # A completed fiscal year is an exact trailing year only when no newer
        # reported discrete quarter is present. Preserve filed period provenance.
        t={k:a[0][k] for k in ("revenue","netIncome","fcf","grossProfit","operatingIncome")}
        t.update(end=a[0]["end"],start=a[0]["start"],filed=a[0]["filed"],
                 provenance=a[0]["provenance"])
        for field,numerator in (("grossMargin","grossProfit"),("operatingMargin","operatingIncome"),("netMargin","netIncome"),("fcfMargin","fcf")):
            t[field]=ratio(t[numerator],t["revenue"])
        empty["ttm"]=t
    # Useful even when Q4 or a separately filed cash-flow quarter is unavailable.
    # Keep a single latest fiscal period and decline conflicting independent paths.
    alt=reported_ttm(rows,q,a,cik)
    if alt:
        t=empty["ttm"]
        if not t:
            t={"end":q[0]["end"],"start":None,"provenance":{}}
            # Use the explicit prior YTD end rather than guessed 365-day period.
            for _,p in alt.values():
                if p.get("method")=="fiscal_year_plus_current_ytd_minus_prior_ytd":
                    t["start"]=(day(p["facts"][2]["end"])+dt.timedelta(days=1)).isoformat()
                    break
        for field,(value,provenance) in alt.items():
            if field in ("ocf","capex"): continue
            if number(t.get(field)) and t[field]!=value:
                existing=t[field]; prior=t["provenance"].get(field)
                b1=rounding_bound(prior); b2=rounding_bound(provenance)
                if b1 is not None and b2 is not None and abs(existing-value)<=b1+b2:
                    t[field]=value
                    t["provenance"][field]={**provenance,"quarterSumValue":existing,"roundingDifference":value-existing,
                                               "declaredRoundingBound":b1+b2}
                    empty["limitations"].append("Reported cumulative and quarterly sums differ within declared source rounding precision; cumulative basis used.")
                else:
                    t[field]=None
                    t["provenance"][field]={"method":"conflicting_ttm_paths","alternate":provenance,"alternateValue":value,"quarterSumValue":existing}
                    empty["limitations"].append("Conflicting reported trailing-year paths; affected value withheld.")
            elif not number(t.get(field)):
                t[field]=value; t["provenance"][field]=provenance
        for field,numerator in (("grossMargin","grossProfit"),("operatingMargin","operatingIncome"),("netMargin","netIncome"),("fcfMargin","fcf")):
            t[field]=ratio(t.get(numerator),t.get("revenue"))
        empty["ttm"]=t
    healthrows={k:records(facts,t,"USD",asof,True) for k,t in HEALTH.items()}
    if financial:
        healthrows["debtCurrent"]=[]; healthrows["debtNoncurrent"]=[]
        healthrows["currentAssets"]=[]; healthrows["currentLiabilities"]=[]
    end=max((r[1] for group in healthrows.values() for r in group),default=None)
    if end:
        anchor=pick(healthrows["cash"],None,end) or pick(healthrows["equity"],None,end)
        if anchor:
            chosen={k:pick(v,None,end,anchor[3]) for k,v in healthrows.items()}
            h={k:val(r) for k,r in chosen.items()}
            debt=h["debtTotal"]
            if debt is None and number(h["debtCurrent"]) and number(h["debtNoncurrent"]):
                debt=h["debtCurrent"]+h["debtNoncurrent"]
            if number(debt) and debt<0: debt=None
            empty["health"]={"end":end.isoformat(),"filed":anchor[2].isoformat(),"cash":h["cash"],"debt":debt,
                             "netCash":minus(h["cash"],debt),"currentRatio":ratio(h["currentAssets"],h["currentLiabilities"],1),
                             "debtEquity":ratio(debt,h["equity"],1),
                             "provenance":{k:proof(r,cik) for k,r in chosen.items() if r}}
    recent=submissions.get("filings",{}).get("recent",{})
    types={"10-K","10-Q","8-K","4","4/A","10-K/A","10-Q/A","8-K/A"}
    for form,date,acc in zip(recent.get("form",[]),recent.get("filingDate",[]),recent.get("accessionNumber",[])):
        filed=day(date)
        if form not in types or not filed or filed>asof or not isinstance(acc,str) or not ACC.fullmatch(acc): continue
        empty["filings"].append({"form":form,"date":date,"url":link(cik,acc),"description":{"4":"Insider ownership change","4/A":"Amended insider ownership change"}.get(form,form)})
    # Preserve latest examples of each form; floods of Form 4 cannot hide 10-K and 10-Q.
    selected=[]
    for form in ("10-K","10-Q","8-K","4","4/A","10-K/A","10-Q/A","8-K/A"):
        selected.extend(sorted((f for f in empty["filings"] if f["form"]==form),key=lambda f:f["date"],reverse=True)[:3])
    empty["filings"]=sorted(selected,key=lambda f:f["date"],reverse=True)
    # SEC SIC description is an industry, not a standardized sector.
    empty["profile"]["industry"]=submissions.get("sicDescription") if isinstance(submissions.get("sicDescription"),str) else None
    return empty

def fundamentals(data,uid):
    # Lazy dependency import; reuses existing network throttler and cache.
    from market import TICKER,cached
    import edgar
    ticker=data.get("target")
    if not isinstance(ticker,str) or not TICKER.fullmatch(ticker): raise ValueError("Invalid stock symbol.")
    try: directory=cached(("sec-directory",),86400,edgar._directory)
    except RuntimeError: return normalize(None,None,ticker,0)
    if not isinstance(directory,dict): return normalize(None,None,ticker,0)
    cik=directory.get(ticker) or directory.get(ticker.replace(".","-"))
    if not cik:
        result=normalize({}, {},ticker,0); result["partial"]=False
        return result
    def load():
        try: raw=edgar._fundamental_facts(cik)
        except RuntimeError: raw=None
        try: profile=edgar._fundamental_submissions(cik)
        except RuntimeError: profile=None
        return normalize(raw,profile,ticker,cik)
    # Cache compact public facts only, never transient failure payloads. Stripe
    # lock ensures simultaneous calls for a ticker do not fan out within process.
    with _LOCKS[cik%len(_LOCKS)]:
        return cached(("sec-fundamentals-v2",cik,ticker),1800,load,
                      cache_if=lambda value:not value["partial"])
