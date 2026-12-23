"""Experimental SEC-only normalization. No account, market engine or AI access."""
import datetime as dt
import math
import re
import threading

_LOCKS = tuple(threading.Lock() for _ in range(32))

ACC = re.compile(r"^\d{10}-\d{2}-\d{6}$")
FORMS = {"10-K", "10-Q", "10-K/A", "10-Q/A"}
REGISTRATION_FORMS = {"S-1", "S-1/A", "424B4"}
EARNINGS_FORMS = {"8-K", "8-K/A"}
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
    "debtTotal": ("DebtCurrentAndNoncurrent", "DebtLongtermAndShorttermCombinedAmount", "LongTermDebtAndShortTermDebt", "LongTermDebtAndCapitalLeaseObligationsIncludingCurrentMaturities"),
    "debtCurrent": ("DebtCurrent",),
    "debtNoncurrent": ("LongTermDebtNoncurrent",),
    "debtAndLeaseNoncurrent": ("LongTermDebtAndCapitalLeaseObligations",),
    "longTermDebtTotal": ("LongTermDebt",),
    "longTermDebtCurrent": ("LongTermDebtCurrent",),
    "commercialPaper": ("CommercialPaper",),
}

def day(value):
    try: return dt.date.fromisoformat(value)
    except (TypeError, ValueError): return None

def number(value):
    return type(value) in (float, int) and abs(value)<=1e30 and math.isfinite(value)

def link(cik, accession):
    return f"https://www.sec.gov/Archives/edgar/data/{cik}/{accession.replace('-', '')}/{accession}-index.htm"

def records(facts, tags, unit, asof, instant=False,*,historical_40f=False):
    rows = []
    if not isinstance(facts,dict): return rows
    for rank, tag in enumerate(tags):
        node=facts.get(tag)
        units=node.get("units") if isinstance(node,dict) else None
        values=units.get(unit) if isinstance(units,dict) else None
        if not isinstance(values,list):continue
        for row in values:
            if not isinstance(row,dict):continue
            end, start, filed = (day(row.get(k)) for k in ("end", "start", "filed"))
            acc, value = row.get("accn"), row.get("val")
            form=row.get("form")
            if (not end or not filed or not end <= filed <= asof or not number(value)
                or not isinstance(acc, str) or not ACC.fullmatch(acc)):
                continue
            if instant and row.get("start") is not None: continue
            if not instant and (not start or start > end): continue
            is_reg=form in REGISTRATION_FORMS and not instant and 350<=(end-start).days+1<=380
            is_reported_eps=form in EARNINGS_FORMS and tag=="EarningsPerShareDiluted" and not instant and 70<=(end-start).days+1<=125
            is_legacy_40f=historical_40f and form=="40-F" and not instant and 350<=(end-start).days+1<=380
            if form not in FORMS and not is_reg and not is_reported_eps and not is_legacy_40f: continue
            rows.append((start, end, filed, acc, rank, tag, value, (), row.get("decimals"),form,row.get("precisionSource")))
    # For the same period, public periodic financial report is stronger than
    # registration/earnings-exhibit facts. Keep registration only to recover
    # otherwise unavailable annual periods. EPS exhibit is used only as fallback.
    periodic={(r[0],r[1],r[5]) for r in rows if r[9] in FORMS}
    rows=[r for r in rows if r[9] not in REGISTRATION_FORMS or (r[0],r[1],r[5]) not in periodic]
    return rows

def pick(rows, start, end, accession=None):
    matches = [r for r in rows if r[0] == start and r[1] == end and (accession is None or r[3] == accession)]
    if not matches: return None
    # Prefer latest filed snapshot, not a stale preferred-tag observation.
    filed = max(r[2] for r in matches)
    matches = [r for r in matches if r[2] == filed]
    rank = min(r[4] for r in matches)
    matches = [r for r in matches if r[4] == rank]
    return min(matches,key=lambda r:(r[3],r[5],str(r[8:]),str(r[7]))) if len({r[6] for r in matches}) == 1 else None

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
    if row[5]=="ConsolidatedProfitLossLessNoncontrollingInterest" and len(row[7])==3:
        result["formula"]="consolidated_profit_loss_minus_signed_noncontrolling_interest"
        result["components"]=[{**proof(r,cik),"value":r[6],"role":role} for r,role in zip(row[7],("consolidated_profit_loss","signed_noncontrolling_interest","independent_common_income_equality_witness"))]
    if len(row)>8 and row[8] is not None: result["decimals"]=row[8]
    if len(row)>9: result["form"]=row[9]
    if len(row)>10 and row[10] is not None: result["precisionSource"]=row[10]
    if len(row)>11 and row[11] is not None: result["basisEquivalence"]=row[11]
    return result

def industry_kind(submissions):
    sic=str(submissions.get("sic",""))
    if len(sic)!=4 or not sic.isdecimal():return "unknown"
    if sic.startswith(("60","61","62")):return "bank_or_financial"
    if sic.startswith("63"):return "insurance"
    return "operating"

def is_financial(submissions):
    return industry_kind(submissions)=="bank_or_financial"

def finance_revenue(facts,asof):
    # Prefer directly reported net revenue after interest expense when available.
    # Reconstruct only from complete net interest and noninterest income on the
    # same filing and period. Never use the ASC606 footnote for financial firms.
    direct=records(facts,("RevenuesNetOfInterestExpense",),"USD",asof)
    interest=records(facts,("InterestIncomeExpenseNet",),"USD",asof)
    noninterest=records(facts,("NoninterestIncome",),"USD",asof)
    groups={}; interest_groups={}
    for row in noninterest: groups.setdefault(row[:4],[]).append(row)
    for row in interest: interest_groups.setdefault(row[:4],[]).append(row)
    direct_periods={(row[0],row[1]) for row in direct}
    result=list(direct)
    for key,a in interest_groups.items():
        b=groups.get(key,[])
        if (key[0],key[1]) in direct_periods:continue
        if len({r[6] for r in a})==1 and b and len({r[6] for r in b})==1:
            result.append((*key,0,"NetInterestPlusNoninterestIncome",a[0][6]+b[0][6],(a[0],b[0])))
    return result

def parent_income_rows(facts,asof,direct):
    """Recover parent-attributable net income only from three exact same-
    filing facts with agreeing independent basic common-income numerator.
    Signed NCI is subtracted; common numerator never assumed equivalent when
    preferred dividends or other adjustments cause disagreement. Direct parent
    facts remain preferred and are not replaced across any period."""
    consolidated=records(facts,("ProfitLoss",),"USD",asof)
    noncontrolling=records(facts,("NetIncomeLossAttributableToNoncontrollingInterest",),"USD",asof)
    common=records(facts,("NetIncomeLossAvailableToCommonStockholdersBasic",),"USD",asof)
    if not consolidated or not noncontrolling or not common:return direct
    def unique(pool):
        d={}
        for r in pool:d.setdefault(r[:4],[]).append(r)
        return {k:rows[0] for k,rows in d.items() if len({r[6] for r in rows})==1}
    a=unique(consolidated);b=unique(noncontrolling);c=unique(common)
    covered={r[:2] for r in direct};out=list(direct)
    for key in sorted(a.keys()&b.keys()&c.keys()):
        if key[:2] in covered:continue
        x,y,z=a[key],b[key],c[key]
        if x[6]-y[6]!=z[6] or x[9]!=y[9] or x[9]!=z[9]:continue
        out.append((*key,0,"ConsolidatedProfitLossLessNoncontrollingInterest",z[6],(x,y,z),None,x[9]))
    return out

def total_revenue_rows(facts,asof,cik=None):
    rows=records(facts,METRICS["revenue"],"USD",asof)
    # Any consolidated total on the exact fiscal period is stronger evidence
    # than partial ASC606 contract revenue, even if the latter was filed later.
    # A documented tag transition may preserve comparability only if ALL exact
    # same-accession overlapping facts agree, across multiple filings/periods.
    # No bridging on a single observation, stale evidence, partial or conflicting
    # totals. Preserve real taxonomy names and compact exact witnesses.
    base="Revenues";contract="RevenueFromContractWithCustomerExcludingAssessedTax"
    bytag={t:{} for t in (base,contract)}
    for r in rows:
        if r[5] in bytag:bytag[r[5]].setdefault((r[0],r[1],r[3]),set()).add(r[6])
    overlap=set(bytag[base])&set(bytag[contract])
    valid=bool(overlap) and all(len(bytag[base][key])==1 and bytag[base][key]==bytag[contract][key] for key in overlap)
    if valid and len({key[1] for key in overlap})>=2 and len({key[2] for key in overlap})>=2:
        newest=max(r[1] for r in rows)
        last=max(k[1] for k in overlap)
        if (newest-last).days<=365:
            witness_keys=sorted(overlap,key=lambda k:(k[1],k[0],k[2]),reverse=True)[:4]
            equivalence={"basisKey":"consolidated_revenue_exact_historical_tag_bridge",
                "method":"same_accession_same_period_equal_reported_values",
                "tags":[base,contract],"matchedOverlapCount":len(overlap),
                "witnesses":[{"start":a.isoformat(),"end":b.isoformat(),"accession":acc,
                              "value":next(iter(bytag[base][(a,b,acc)])),"url":link(cik,acc) if cik else None}
                             for a,b,acc in witness_keys]}
            first=min(k[1] for k in overlap)
            rows=[(*r,equivalence) if len(r)==11 and r[5] in (base,contract) and r[1]>=first else r for r in rows]
    totals={(r[0],r[1]) for r in rows if r[5] in ("Revenues","SalesRevenueNet")}
    return [r for r in rows if r[5]!=contract or (r[0],r[1]) not in totals]

def gross_profit_rows(facts,revenue,asof,reported):
    """Recover gross profit only from explicit consolidated revenue and aggregate
    cost of revenue, exact same accession and fiscal period. No partial sales
    revenue, cost-only subtotal, or financial-institution derivation."""
    costs=records(facts,("CostOfRevenue","CostOfGoodsAndServicesSold"),"USD",asof)
    groups={}
    for row in costs: groups.setdefault(row[:4],[]).append(row)
    periods={(r[0],r[1]) for r in reported}
    out=list(reported)
    for r in revenue:
        if (r[0],r[1]) in periods or (r[5] not in ("Revenues","SalesRevenueNet") and not (len(r)>11 and r[11])):continue
        selected=groups.get(r[:4],[])
        if not selected:continue
        rank=min(x[4] for x in selected)
        selected=[x for x in selected if x[4]==rank]
        if len({x[6] for x in selected})!=1 or selected[0][6]<0:continue
        c=selected[0]
        out.append((*r[:4],0,"ConsolidatedRevenueMinusCostOfRevenue",r[6]-c[6],(r,c),None,r[9]))
    return out

def stable(rows,start,end,tag,anchor):
    matched=[r for r in rows if r[0]==start and r[1]==end and r[5]==tag]
    same=[r for r in matched if r[3]==anchor[3]]
    if same: return pick(same,start,end,anchor[3])
    if len(anchor)>9 and anchor[9] in REGISTRATION_FORMS: return None
    # Across separate filings, use only unambiguous, unchanged comparative facts
    # available by the anchor filing. Refuse a conflicting later restatement.
    if len({r[6] for r in matched})!=1: return None
    eligible=[r for r in matched if r[2]<=anchor[2]]
    return pick(eligible,start,end) if eligible else None

def discrete(rows,start,end,anchor,derive,cik):
    exact=pick(rows,start,end,anchor[3])
    if exact: return exact[6],{"method":"calculated_parent_income_with_common_witness" if exact[5]=="ConsolidatedProfitLossLessNoncontrollingInterest" else "reported","facts":[proof(exact,cik)]}
    if not derive:
        # Exact reported diluted EPS from a directly tagged periodic statement or
        # SEC 8-K exhibit. Never infer EPS as FY minus YTD. Reject conflicting
        # facts, do not replace statement data with non-GAAP/vendor values.
        eps=[r for r in rows if r[0]==start and r[1]==end and r[5]=="EarningsPerShareDiluted" and
             len(r)>9 and r[9] in FORMS|EARNINGS_FORMS]
        preferred=[r for r in eps if r[9] in FORMS] or eps
        if preferred and len({r[6] for r in preferred})==1:
            chosen=pick(preferred,start,end)
            if chosen: return chosen[6],{"method":"reported_diluted_eps_exact_period","facts":[proof(chosen,cik)]}
        return None,None
    current=[r for r in rows if r[1]==end and r[0]<start and r[3]==anchor[3] and 140<=duration(r)<=380]
    for cur in sorted(current,key=lambda r:r[0]):
        prev=stable(rows,cur[0],start-dt.timedelta(days=1),cur[5],anchor)
        if prev and pick([r for r in rows if r[5]==cur[5]],cur[0],end,anchor[3])==cur:
            return cur[6]-prev[6],{"method":"cumulative_difference","facts":[proof(cur,cik),proof(prev,cik)]}
    return None,None

def _annual_fact_form(row):
    """Actual reporting-form witness, including same-accession derived facts."""
    if len(row)>9 and row[9] in FORMS|REGISTRATION_FORMS|{"40-F"}:
        return row[9]
    parts=row[7] if len(row)>7 else ()
    if not parts:return None
    forms={_annual_fact_form(p) for p in parts}
    return next(iter(forms)) if len(forms)==1 else None


def fiscal_annual_anchors(anchor_rows,submissions=None,asof=None,*,historical_40f=False):
    """Distinguish actual fiscal years from 12-month rolling 10-Q facts.

    Original annual filing metadata anchors the fiscal end. Comparative
    annual-form facts may extend a unique adjacent fiscal-year chain when
    SEC recent submissions omit older original filings. 10-Q/10-Q/A facts
    never anchor an annual period or derive a fiscal fourth-quarter boundary.
    """
    permitted={"40-F"} if historical_40f else {"10-K","10-K/A"}|REGISTRATION_FORMS
    eligible=[r for r in anchor_rows if 350<=duration(r)<=380 and _annual_fact_form(r) in permitted]
    if not eligible:return []
    if not isinstance(submissions,dict):return eligible
    rec=submissions.get("filings",{}).get("recent",{})
    if not isinstance(rec,dict):return eligible
    meta={};known=set()
    for fo,acc,end,filed in zip(*(rec.get(k,[]) for k in ("form","accessionNumber","reportDate","filingDate"))):
        if fo not in permitted or not isinstance(acc,str) or not ACC.fullmatch(acc):continue
        e,f=day(end),day(filed)
        if not e or not f or e>f or (asof and f>asof):continue
        val=(fo,e,f)
        if acc in meta and meta[acc]!=val:return []
        meta[acc]=val
        if fo in ({"40-F"} if historical_40f else {"10-K"}):known.add(e)
    # Current and comparative fiscal periods of an identified annual source
    # cannot end after that filing's report date or have mismatched metadata.
    eligible=[r for r in eligible if r[3] not in meta or
              (_annual_fact_form(r)==meta[r[3]][0] and r[2]==meta[r[3]][2] and r[1]<=meta[r[3]][1])]
    if not known:
        # Preserve explicit registration-statement annual history if no
        # original annual filing is available yet. Ordinary annual-form
        # facts still require fiscal provenance when metadata is unavailable.
        return [r for r in eligible if _annual_fact_form(r) in REGISTRATION_FORMS] if not historical_40f else eligible
    pairs={}
    for r in eligible:pairs.setdefault(r[1],set()).add(r[0])
    admitted={(next(iter(starts)),end) for end,starts in pairs.items() if end in known and len(starts)==1}
    # Comparative periods not independently indexed as original 10-K may
    # be retained only in an unambiguous adjacent annual-form chain.
    frontier=list(admitted)
    while frontier:
        start,_=frontier.pop()
        pred=start-dt.timedelta(days=1);starts=pairs.get(pred,set())
        if len(starts)!=1:continue
        pair=(next(iter(starts)),pred)
        if pair not in admitted:admitted.add(pair);frontier.append(pair)
    return [r for r in eligible if r[:2] in admitted]


def period_rows(rows,quarterly,limit,cik,*,submissions=None,asof=None,historical_40f=False):
    revenue=rows["revenue"]
    covered={(r[0],r[1]) for r in revenue}
    anchor_rows=revenue+[r for r in rows["netIncome"] if (r[0],r[1]) not in covered]
    annual_anchors=fiscal_annual_anchors(anchor_rows,submissions,asof,historical_40f=historical_40f)
    low,high=(70,110) if quarterly else (350,380)
    groups={}
    for r in anchor_rows if quarterly else annual_anchors:
        if low<=duration(r)<=high:
            groups.setdefault(r[1],set()).add(r[0])
    # Fiscal Q4 may not be published as a standalone quarterly fact. Derive an
    # actual quarter boundary from reported FY and nine-month same-tag facts,
    # never from a guessed 90-day interval.
    if quarterly:
        for fy in annual_anchors:
            nine=[r for r in anchor_rows if r[0]==fy[0] and r[5]==fy[5] and
                  240<=duration(r)<=290 and 70<=(fy[1]-r[1]).days<=125 and r[2]<=fy[2]]
            boundaries={r[1] for r in nine if stable(anchor_rows,fy[0],r[1],fy[5],fy)}
            if len(boundaries)==1:
                groups.setdefault(fy[1],set()).add(next(iter(boundaries))+dt.timedelta(days=1))
    results=[]
    for end in sorted(groups,reverse=True):
        if len(groups[end])!=1: continue
        start=next(iter(groups[end]))
        anchor=pick(anchor_rows if quarterly else annual_anchors,start,end)
        if not anchor and quarterly:
            fy=[r for r in annual_anchors if r[1]==end and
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
        comparisons={}
        for key in ("revenue","netIncome","dilutedEps","fcf"):
            current=cur[key];previous=prior[key]
            if not number(current) or not number(previous) or not same_basis(cur,prior,key):
                comparisons[key]={"status":"unavailable_or_not_comparable","changeAbsolute":None,"percent":None}
            else:
                status="comparable" if previous>0 else "nonpositive_prior"
                comparisons[key]={"status":status,"current":current,"prior":previous,"changeAbsolute":current-previous,
                                  "percent":cur["yoy"][key],"priorEnd":prior["end"],
                                  "priorProvenance":prior["provenance"].get(key)}
        # Prefer an explicitly reported comparative EPS in the CURRENT source
        # filing. The prior displayed row may come from a different restated
        # accession (or split basis); a same-filing direct comparison is safer.
        # Preserve both prior proof/value and distinction from the display row.
        eps_facts=cur.get("provenance",{}).get("dilutedEps",{}).get("facts",[])
        if number(cur["dilutedEps"]) and len(eps_facts)==1 and eps_facts[0].get("tag")=="EarningsPerShareDiluted":
            current_accession=eps_facts[0].get("accession")
            prior_fact=pick(rows["dilutedEps"],day(prior["start"]),day(prior["end"]),current_accession)
            if prior_fact and prior_fact[5]=="EarningsPerShareDiluted":
                previous=prior_fact[6];current=cur["dilutedEps"]
                percent=ratio(current-previous,previous)
                cur["yoy"]["dilutedEps"]=percent
                comparisons["dilutedEps"]={"status":"comparable" if previous>0 else "nonpositive_prior",
                    "current":current,"prior":previous,"changeAbsolute":current-previous,
                    "percent":percent,"priorEnd":prior["end"],
                    "sourceBasis":"same_current_filing_reported_comparative",
                    "priorProvenance":{"method":"reported","facts":[proof(prior_fact,cik)]}}
        cur["yoyComparisons"]=comparisons
    return results

def fact_tags(evidence):
    if not isinstance(evidence,dict): return frozenset()
    tags=set()
    for fact in evidence.get("facts",[]):
        basis=fact.get("basisEquivalence")
        tags.add(basis.get("basisKey") if isinstance(basis,dict) and basis.get("basisKey") else fact.get("tag"))
        for part in fact.get("components",[]):
            tags.update(fact_tags({"facts":[part]}))
    components=evidence.get("components")
    if isinstance(components,dict):
        for p in components.values(): tags.update(fact_tags(p))
    return frozenset(t for t in tags if t)

def same_basis(a,b,field):
    ta=fact_tags(a.get("provenance",{}).get(field))
    tb=fact_tags(b.get("provenance",{}).get(field))
    if field=="dilutedEps":
        pa=a.get("provenance",{}).get(field,{})
        pb=b.get("provenance",{}).get(field,{})
        aa={f.get("accession") for f in pa.get("facts",[])}
        bb={f.get("accession") for f in pb.get("facts",[])}
        if not aa or aa!=bb: return False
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
        if len(fy)>9 and fy[9] in REGISTRATION_FORMS and fy[3]!=now[3]: continue
        trailing_start=past[1]+dt.timedelta(days=1)
        if not 350<=(end-trailing_start).days+1<=380: continue
        value=fy[6]+now[6]-past[6]
        fields[field]=(value,{"method":"fiscal_year_plus_current_ytd_minus_prior_ytd",
                              "facts":[proof(fy,cik),proof(now,cik),proof(past,cik)]})
    if "ocf" in fields and "capex" in fields and fields["capex"][0]>=0:
        fields["fcf"]=(fields["ocf"][0]-fields["capex"][0],{"method":"operating_cash_flow_minus_capex",
                       "components":{"ocf":fields["ocf"][1],"capex":fields["capex"][1]}})
    return fields

def ttm_evidence_period(provenance):
    """Return one exact common start/end for all cumulative TTM operands."""
    if not isinstance(provenance,dict):return None
    if provenance.get("method")=="fiscal_year_plus_current_ytd_minus_prior_ytd":
        facts=provenance.get("facts",[])
        if len(facts)!=3:return None
        past=day(facts[2].get("end"));end=day(facts[1].get("end"))
        if not past or not end:return None
        start=past+dt.timedelta(days=1)
        return (start.isoformat(),end.isoformat()) if 350<=(end-start).days+1<=380 else None
    parts=provenance.get("components")
    if not isinstance(parts,dict) or not parts:return None
    matches={ttm_evidence_period(p) for p in parts.values()}
    return next(iter(matches)) if len(matches)==1 and None not in matches else None

def filing_freshness(result,submissions,cik,asof):
    """Completed-period metadata from verified issuer filings, independent of
    coverage in CompanyFacts. Do not silently relabel stale statement values."""
    if result.get("identityVerified") is not True:return
    recent=submissions.get("filings",{}).get("recent",{})
    arrays=[recent.get(k,[]) for k in ("form","reportDate","filingDate","accessionNumber")]
    if any(not isinstance(a,list) for a in arrays):return
    ordinary={"10-K","10-Q","20-F","40-F"}
    entries=[]
    for form,report,filed,acc in zip(*arrays):
        end=day(report);when=day(filed)
        if form not in ordinary or not end or not when or not end<=when<=asof or not isinstance(acc,str) or not ACC.fullmatch(acc):continue
        entries.append((end,when,acc,form))
    if not entries:return
    latest=max(entries)
    annual=max((r for r in entries if r[3] in {"10-K","20-F","40-F"}),default=None)
    def compact(row):
        return {"end":row[0].isoformat(),"filed":row[1].isoformat(),"accession":row[2],"form":row[3],"url":link(cik,row[2])} if row else None
    refs={"quarterly":latest,"annual":annual,"ttm":latest,"health":latest}
    periods={key:(result[key][0].get("end") if result[key] else None) for key in ("quarterly","annual")}
    periods.update({key:result[key].get("end") for key in ("ttm","health")})
    status={}
    for field,ref in refs.items():
        value=day(periods[field]);target=ref[0] if ref else None
        if not value: state="unavailable"
        elif target and value<target: state="older_than_latest_periodic_filing"
        elif target and value==target: state="period_matches"
        elif target: state="newer_than_latest_periodic_filing"
        else: state="unverified"
        status[field]={"periodEnd":periods[field],"latestFilingPeriodEnd":target.isoformat() if target else None,"status":state,
                       "daysBehindFilingPeriod":(target-value).days if target and value and value<target else None}
    result["statementFreshness"]={"latestPeriodicFiling":compact(latest),"latestAnnualFiling":compact(annual),"sections":status}
    if any(x["status"]=="older_than_latest_periodic_filing" for x in status.values()):
        result["limitations"].append("Some structured SEC facts predate the latest completed periodic filing; dates shown are the actual older statement periods, not current figures.")
def historical_40f_annual(facts,submissions,annual,cik,asof):
    """Only older US-GAAP USD annual statements for a current domestic filer.
    Require verified original filing metadata and two same-period complete
    headline equality witnesses against domestic annual statements. Never
    augment quarterly, TTM or current annual values; no foreign FX/ADR input."""
    if not 2<=len(annual)<5:return [],None
    rec=submissions.get("filings",{}).get("recent",{})
    cols=[rec.get(k,[]) for k in ("form","accessionNumber","reportDate","filingDate")]
    if any(not isinstance(c,list) for c in cols) or len({len(c) for c in cols})!=1:return [],None
    metadata={};domestic=[];amended=set()
    for form,acc,reported,filed in zip(*cols):
        end=day(reported);when=day(filed)
        if not end or not when or not end<=when<=asof or not isinstance(acc,str) or not ACC.fullmatch(acc):continue
        if form=="10-K":domestic.append((end,when,acc))
        if form=="40-F/A":amended.add(end)
        if form=="40-F":
            value=(end,when)
            if acc in metadata and metadata[acc]!=value:return [],None
            metadata[acc]=value
    if not domestic or not metadata or max(d[0] for d in domestic)<max(a[0] for a in metadata.values()):return [],None
    if amended:return [],None
    pool={}
    for field,tags in METRICS.items():
        rr=records(facts,tags,"USD/shares" if field=="dilutedEps" else "USD",asof,historical_40f=True)
        pool[field]=[r for r in rr if r[9]=="40-F" and r[3] in metadata and r[2]==metadata[r[3]][1] and r[1]<=metadata[r[3]][0] and 0<=(metadata[r[3]][0]-r[1]).days<=760]
    old=period_rows(pool,False,8,cik,submissions=submissions,asof=asof,historical_40f=True)
    fields=("revenue","netIncome","dilutedEps","fcf")
    def complete(row):
        return all(number(row.get(k)) for k in fields)
    oldmap={r["end"]:r for r in old};annualmap={r["end"]:r for r in annual}
    overlap=set(oldmap)&set(annualmap)
    domestic_accessions={r[2] for r in domestic}
    def all_from_row(r,form,accessions):
        if r.get("accession") not in accessions:return False
        p=r.get("provenance",{})
        facts=[f for key in ("revenue","netIncome","dilutedEps") for f in p.get(key,{}).get("facts",[])]
        facts.extend(f for part in p.get("fcf",{}).get("components",{}).values() for f in part.get("facts",[]))
        return len(facts)==5 and all(f.get("form")==form and f.get("accession")==r["accession"] and f.get("filed")==r["filed"] for f in facts)
    comparable=[k for k in overlap if complete(oldmap[k]) and complete(annualmap[k]) and
                all_from_row(oldmap[k],"40-F",metadata) and all_from_row(annualmap[k],"10-K",domestic_accessions)]
    if len(comparable)<2 or any(oldmap[k]["start"]!=annualmap[k]["start"] or
        any(oldmap[k][f]!=annualmap[k][f] for f in fields) for k in comparable):return [],None
    def safe_later_comparative(row):
        # Never fall back to an older original/share basis if a later
        # same-period comparative was invalid, malformed or only partial.
        selected=row["accession"];selected_date=day(row["filed"])
        if selected not in metadata or not selected_date or not metadata[selected][0]>day(row["end"]):return False
        for field in ("revenue","netIncome","dilutedEps","ocf","capex"):
            unit="USD/shares" if field=="dilutedEps" else "USD"
            for tag in METRICS[field]:
                node=facts.get(tag,{});units=node.get("units",{}) if isinstance(node,dict) else {}
                raw=units.get(unit,[]) if isinstance(units,dict) else []
                if not isinstance(raw,list):return False
                for r in raw:
                    if not isinstance(r,dict):return False
                    if r.get("form")!="40-F" or r.get("start")!=row["start"] or r.get("end")!=row["end"]:continue
                    when=day(r.get("filed"));acc=r.get("accn")
                    if not when or not isinstance(acc,str) or not ACC.fullmatch(acc):return False
                    if when>asof:continue
                    if when>selected_date or (when==selected_date and acc!=selected):return False
                    if acc==selected and when!=selected_date:return False
        return True
    boundary=min(r["end"] for r in annual)
    admitted=[]
    for row in old:
        if row["end"]>=boundary:continue
        if not 350<=(day(boundary)-day(row["end"])).days<=380 or not complete(row) or not all_from_row(row,"40-F",metadata) or not safe_later_comparative(row):break
        admitted.append(row);boundary=row["end"]
        if len(admitted)>=5-len(annual):break
    if not admitted:return [],None
    for row in admitted:
        # Keep only this legacy row's own reporting provenance; period_rows
        # computed comparisons only inside its homogeneous legacy source pool.
        row["historicalBasis"]="later-filed audited US-GAAP USD 40-F comparative; no ADR/FX conversion"
    evidence={"method":"same_period_four_headline_fields_equal_across_40F_and_10K",
              "witnesses":[{"end":k,"values":{f:oldmap[k][f] for f in fields},"legacyAccession":oldmap[k]["accession"],"domesticAccession":annualmap[k]["accession"]} for k in sorted(comparable,reverse=True)]}
    return admitted,evidence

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
    # A ticker may move to a legally distinct successor CIK after redomiciliation.
    # If official submissions list symbols, demand exact class-normalized symbol
    # membership; never silently present predecessor statements as current issuer.
    reported_tickers=submissions.get("tickers")
    if isinstance(reported_tickers,list):
        normalized=lambda v:v.upper().replace(".","-") if isinstance(v,str) else None
        identity=normalized(ticker) in {normalized(v) for v in reported_tickers if isinstance(v,str)}
        empty["identityVerified"]=identity
        if not identity:
            empty["limitations"].append("Requested ticker is not listed for this SEC issuer; predecessor or stale issuer data withheld.")
            return empty
    else:
        empty["identityVerified"]=None
    namespaces=companyfacts.get("facts",{})
    if isinstance(namespaces,dict) and "ifrs-full" in namespaces and not namespaces.get("us-gaap"):
        result_ifrs=namespaces.get("ifrs-full")
        empty["profile"]["accountingStandard"]="IFRS"
        empty["limitations"].append("IFRS reporting is present but this USD US-GAAP normalizer does not convert foreign-currency statements or ordinary-share EPS into ADR values; unsupported metrics remain unavailable.")
    facts = namespaces.get("us-gaap",{}) if isinstance(namespaces,dict) else {}
    if not isinstance(facts,dict):
        empty["partial"]=True;facts={}
    filing_recent=submissions.get("filings",{}).get("recent",{})
    if valid_submissions and (not isinstance(filing_recent,dict) or any(not isinstance(filing_recent.get(k,[]),list) for k in ("form","filingDate","accessionNumber"))):
        empty["partial"]=True
        submissions={**submissions,"filings":{"recent":{}}}
    # A malformed relevant fact node is a transient/integrity fault, never a
    # successfully cached inherent N/A. Leave valid neighboring metrics visible.
    relevant={t for values in (*METRICS.values(),*HEALTH.values()) for t in values}
    relevant.update(("RevenuesNetOfInterestExpense","InterestIncomeExpenseNet","NoninterestIncome","CostOfRevenue","CostOfGoodsAndServicesSold","RegulatedAndUnregulatedOperatingRevenue","ProfitLoss","NetIncomeLossAttributableToNoncontrollingInterest","NetIncomeLossAvailableToCommonStockholdersBasic"))
    for tag in relevant.intersection(facts):
        node=facts[tag];units=node.get("units") if isinstance(node,dict) else None
        if not isinstance(units,dict) or any(not isinstance(arr,list) or any(not isinstance(row,dict) for row in arr) for arr in units.values()):
            empty["partial"]=True
            empty["limitations"].append("Malformed SEC fact structure; affected metrics may be incomplete.")
            break
    rows = {k: records(facts,t,"USD/shares" if k=="dilutedEps" else "USD",asof) for k,t in METRICS.items()}
    rows["netIncome"]=parent_income_rows(facts,asof,rows["netIncome"])
    if any(r[5]=="ConsolidatedProfitLossLessNoncontrollingInterest" for r in rows["netIncome"]):
        empty["limitations"].append("Parent-attributable net income recovered as consolidated profit/loss less signed noncontrolling interest, independently equal to reported basic common-stockholder income in the same filing.")
    banking=finance_revenue(facts,asof)
    industry=industry_kind(submissions)
    financial=industry=="bank_or_financial" or (industry=="unknown" and bool(banking))
    insurance=industry=="insurance"
    rows["revenue"]=banking if financial else total_revenue_rows(facts,asof,cik)
    utility=False
    sic=str(submissions.get("sic",""))
    if valid_submissions and empty.get("identityVerified") is True and len(sic)==4 and sic.isdecimal() and sic.startswith("49"):
        utility_rows=records(facts,("RegulatedAndUnregulatedOperatingRevenue",),"USD",asof)
        generic=rows["revenue"]
        # Never override a newer or recently overlapping generic reporting
        # basis. If a legacy generic concept exists, require old same-filing
        # equality witnesses across multiple periods/filings and no conflict.
        # NEE's older generic revenue ended 2013, identical to its overlapping
        # utility facts; the current utility concept continues through 2026.
        def values(pool):
            mapped={}
            for r in pool:mapped.setdefault((r[0],r[1],r[3]),set()).add(r[6])
            return mapped
        generic_values=values(generic);utility_values=values(utility_rows)
        overlap=set(generic_values)&set(utility_values)
        same_legacy=(len({k[1] for k in overlap})>=2 and len({k[2] for k in overlap})>=2 and
                     all(len(generic_values[k])==1 and generic_values[k]==utility_values[k] for k in overlap))
        eligible=bool(utility_rows) and (not generic or (same_legacy and
            (max(r[1] for r in utility_rows)-max(r[1] for r in generic)).days>380))
        if eligible:
            # This standard consolidated utility operating-revenue concept is
            # distinct from ASC606 subtotals (including/excluding assessed tax).
            # One consistent historical basis; never combine older generic
            # totals or silently bridge different taxonomy scopes.
            rows["revenue"]=utility_rows;utility=True
            empty["profile"]["revenueBasisEvidence"]={"method":"legacy_same_accession_same_period_equality" if generic else "only_reported_utility_operating_revenue_basis",
                "legacyLatestEnd":max(r[1] for r in generic).isoformat() if generic else None,
                "utilityLatestEnd":max(r[1] for r in utility_rows).isoformat(),
                "matchedOverlapCount":len(overlap),
                "witnesses":[{"start":a.isoformat(),"end":b.isoformat(),"accession":acc,"value":next(iter(utility_values[(a,b,acc)])),"url":link(cik,acc)} for a,b,acc in sorted(overlap,key=lambda k:(k[1],k[0],k[2]),reverse=True)[:4]]}
            empty["limitations"].append("Utility revenue represents reported regulated and unregulated operating revenue; other revenue concepts are not combined.")
    if (not valid_submissions or insurance) and not financial:
        rows["revenue"]=[r for r in rows["revenue"] if r[5] in ("Revenues","SalesRevenueNet")]
        empty["limitations"].append("Insurance revenue uses reported consolidated totals; contract-only revenue withheld." if insurance else "Industry unavailable; contract-only revenue withheld.")
    if any(len(r)>11 and r[11] for r in rows["revenue"]):
        empty["limitations"].append("Reported revenue tag transition reconciled using identical historical same-filing totals; original tags and matching witnesses retained.")
    if not financial and not insurance:
        rows["grossProfit"]=gross_profit_rows(facts,rows["revenue"],asof,rows["grossProfit"])
        if any(r[5]=="ConsolidatedRevenueMinusCostOfRevenue" for r in rows["grossProfit"]):
            empty["limitations"].append("Calculated gross profit uses consolidated revenue minus reported aggregate cost of goods/services; may differ from issuer-defined merchandise gross margin.")
    empty["profile"]["revenueBasis"]="Reported net revenue or net interest + noninterest income" if financial else "Reported consolidated insurance revenue (USD)" if insurance else "Reported regulated and unregulated operating revenue (USD)" if utility else "Consolidated revenue (USD)"
    if insurance:
        empty["limitations"].append("Insurance gross margin is not reconstructed from premium/service cost subtotals; only directly reported gross profit is shown.")
    if any(r[5]=="PaymentsToAcquireProductiveAssets" for r in rows["capex"]):
        empty["limitations"].append("FCF may use issuer-reported purchases of productive assets (including intangible assets), not just PP&E; source tag is disclosed.")
    if financial:
        empty["limitations"].append("Financial-company revenue uses GAAP net interest plus noninterest income; industrial gross/operating margin and free cash flow may not be comparable. Reported debt excludes customer deposits; net cash and debt/equity do not describe total funding leverage.")
        # Cash flow of a lending business is not directly comparable with industrial
        # operating free cash flow. Avoid publishing an industrial-style FCF on loans.
        for key in ("grossProfit","operatingIncome","ocf","capex"): rows[key]=[]
    q = period_rows(rows,True,12,cik,submissions=submissions if valid_submissions else None,asof=asof)[:8]; a = period_rows(rows,False,6,cik,submissions=submissions if valid_submissions else None,asof=asof)[:5]
    if empty.get("identityVerified") is True and not financial and not insurance and valid_submissions:
        old,evidence=historical_40f_annual(facts,submissions,a,cik,asof)
        if old:
            a=a+old
            empty["profile"]["historicalAnnualBasisEvidence"]=evidence
            empty["limitations"].append("Older annual US-GAAP USD 40-F comparatives admitted only after matching two complete annual headline periods to later domestic 10-K filings. Reported cash-flow and split-basis revisions are not back-adjusted by the engine.")
    empty["quarterly"],empty["annual"] = q,a
    if any(f.get("form") in REGISTRATION_FORMS for row in a for p in row["provenance"].values()
           for f in p.get("facts",[])):
        empty["limitations"].append("Pre-IPO annual values may originate in SEC registration statements; comparability across restructurings or scope changes is not established.")
    latest = q[:4]
    # Only four contiguous actual discrete periods; never sum overlapping YTD observations.
    if len(latest)==4 and 350<=(day(latest[0]["end"])-day(latest[-1]["start"])).days+1<=380 and all(day(new["start"])-dt.timedelta(days=1)==day(old["end"]) for new,old in zip(latest,latest[1:])):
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
            candidates={ttm_evidence_period(p) for _,p in alt.values()}
            candidates.discard(None)
            if len(candidates)==1:
                start,end=next(iter(candidates))
                t={"end":end,"start":start,"provenance":{}}
            else:
                empty["limitations"].append("Cumulative trailing paths do not identify one common fiscal period.")
        for field,(value,provenance) in alt.items():
            if field in ("ocf","capex"): continue
            if not t or ttm_evidence_period(provenance)!=(t.get("start"),t.get("end")):
                empty["limitations"].append("Incompatible cumulative trailing period withheld.")
                continue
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
        if t:
            for field,numerator in (("grossMargin","grossProfit"),("operatingMargin","operatingIncome"),("netMargin","netIncome"),("fcfMargin","fcf")):
                t[field]=ratio(t.get(numerator),t.get("revenue"))
            empty["ttm"]=t
    healthrows={k:records(facts,t,"USD",asof,True) for k,t in HEALTH.items()}
    if financial:
        healthrows["debtCurrent"]=[]; healthrows["debtNoncurrent"]=[]; healthrows["debtAndLeaseNoncurrent"]=[]
        healthrows["currentAssets"]=[]; healthrows["currentLiabilities"]=[]
    end=max((r[1] for group in healthrows.values() for r in group),default=None)
    if end:
        anchor=pick(healthrows["cash"],None,end) or pick(healthrows["equity"],None,end)
        if anchor:
            chosen={k:pick(v,None,end,anchor[3]) for k,v in healthrows.items()}
            h={k:val(r) for k,r in chosen.items()}
            debt=h["debtTotal"]; debt_basis=None; recognized_lease_basis=False
            if number(debt):
                tag=chosen["debtTotal"][5]
                debt_basis="reported debt including finance leases" if tag=="LongTermDebtAndCapitalLeaseObligationsIncludingCurrentMaturities" else "reported total debt"
            if debt is None and number(h["debtCurrent"]) and number(h["debtNoncurrent"]):
                debt=h["debtCurrent"]+h["debtNoncurrent"]; debt_basis="reported current debt + noncurrent long-term debt"
            if debt is None and not financial and all(number(h[k]) and h[k]>=0 and chosen[k][2]==anchor[2] for k in ("debtCurrent","debtAndLeaseNoncurrent")):
                # Standard GAAP noncurrent debt and capital lease obligations
                # are disjoint from DebtCurrent. Never add separate finance
                # lease facts (already included in the noncurrent component).
                debt=h["debtCurrent"]+h["debtAndLeaseNoncurrent"]; recognized_lease_basis=True
                debt_basis="Reported current debt + noncurrent long-term debt and capital lease obligations; excludes other obligations"
            if debt is None and not financial and number(h["longTermDebtCurrent"]) and number(h["debtNoncurrent"]) and h["commercialPaper"]==0:
                debt=h["longTermDebtCurrent"]+h["debtNoncurrent"]; debt_basis="reported long-term debt incl current maturities; commercial paper reported zero; other obligations excluded"
            if number(debt) and debt<0: debt=None; debt_basis=None
            # The new component basis may produce net cash and D/E only with
            # independently matched cash/equity on the exact same filing date.
            strict_cash=h["cash"] if not recognized_lease_basis or chosen["cash"] and chosen["cash"][2]==anchor[2] and h["cash"]>=0 else None
            strict_equity=h["equity"] if not recognized_lease_basis or chosen["equity"] and chosen["equity"][2]==anchor[2] else None
            partial_long_debt=None; partial_long_debt_basis=None; partial_long_debt_proof=[]
            if debt is None and not financial:
                if number(h["longTermDebtTotal"]) and h["longTermDebtTotal"]>=0:
                    direct=h["longTermDebtTotal"]
                    if not (number(h["longTermDebtCurrent"]) and number(h["debtNoncurrent"])) or direct==h["longTermDebtCurrent"]+h["debtNoncurrent"]:
                        partial_long_debt=direct
                        partial_long_debt_basis=("Reported long-term debt reconciled to current and noncurrent maturities; not total debt" if number(h["longTermDebtCurrent"]) and number(h["debtNoncurrent"]) else "Reported long-term debt tag; maturity scope not independently verified; not total debt")
                        partial_long_debt_proof=[proof(chosen["longTermDebtTotal"],cik)]
                elif number(h["longTermDebtCurrent"]) and number(h["debtNoncurrent"]) and min(h["longTermDebtCurrent"],h["debtNoncurrent"])>=0:
                    partial_long_debt=h["longTermDebtCurrent"]+h["debtNoncurrent"]
                    partial_long_debt_basis="Long-term debt current maturities plus noncurrent portion; not total debt"
                    partial_long_debt_proof=[proof(chosen[k],cik) for k in ("longTermDebtCurrent","debtNoncurrent")]
            # Strict disjoint borrowing-component evidence. Long-term total
            # must independently equal both current/noncurrent maturities,
            # all from the same accession/instant. CP is separately reported.
            # The sum is explicitly *not* comprehensive debt and never drives
            # Net Cash or D/E; other borrowings and finance leases may exist.
            reported_borrowings=None
            borrowing_keys=("commercialPaper","longTermDebtTotal","longTermDebtCurrent","debtNoncurrent")
            if debt is None and not financial and all(number(h[k]) and h[k]>=0 and chosen[k][2]==anchor[2] for k in borrowing_keys) and h["longTermDebtTotal"]==h["longTermDebtCurrent"]+h["debtNoncurrent"]:
                reported_borrowings={"value":h["commercialPaper"]+h["longTermDebtTotal"],
                    "basis":"Reported commercial paper plus reconciled current and noncurrent term debt; not comprehensive debt; excludes other borrowings and separately reported lease obligations",
                    "method":"commercial_paper_plus_reported_long_term_maturities",
                    "end":end.isoformat(),"accession":anchor[3],"currency":"USD",
                    "components":[{**proof(chosen[k],cik),"value":h[k]} for k in ("commercialPaper","longTermDebtCurrent","debtNoncurrent")],
                    "termDebtCorroboration":{**proof(chosen["longTermDebtTotal"],cik),"value":h["longTermDebtTotal"]}}
            if number(h["equity"]) and h["equity"]<=0:
                empty["limitations"].append("Debt-to-equity ratio is unavailable for nonpositive reported equity.")
            empty["health"]={"reportedBorrowingComponents":reported_borrowings,"reportedLongTermDebt":partial_long_debt,"reportedLongTermDebtBasis":partial_long_debt_basis,"reportedLongTermDebtProvenance":partial_long_debt_proof,"end":end.isoformat(),"filed":anchor[2].isoformat(),"cash":h["cash"],"debt":debt,"debtBasis":debt_basis,
                             "netCash":minus(strict_cash,debt),"currentRatio":ratio(h["currentAssets"],h["currentLiabilities"],1),
                             "debtEquity":ratio(debt,strict_equity,1),
                             "provenance":{k:proof(r,cik) for k,r in chosen.items() if r}}
            # Proof-only targeted corroboration for optional same-filing
            # borrowing disclosure; never changes base debt, cash or ratio.
            # Keep the original balance-sheet anchor unchanged.
            if debt is None and not financial and not insurance and chosen.get("debtNoncurrent") and chosen["debtNoncurrent"][2]==anchor[2]:
                short=pick(records(facts,("ShortTermBorrowings",),"USD",asof,True),None,end,anchor[3])
                if short and short[2]==anchor[2] and number(short[6]) and short[6]>=0:
                    for key in ("cash","equity","debtNoncurrent"):
                        r=chosen.get(key)
                        if r and r[2]==anchor[2] and number(r[6]):
                            empty["health"]["provenance"][key]={**proof(r,cik),"value":r[6],"unit":"USD"}
                    empty["health"]["provenance"]["shortTermBorrowings"]={**proof(short,cik),"value":short[6],"unit":"USD"}
            if recognized_lease_basis:
                empty["health"]["debtComponents"]=[{**proof(chosen[k],cik),"value":h[k],"unit":"USD"} for k in ("debtCurrent","debtAndLeaseNoncurrent")]
                empty["health"]["netCashBasis"]="Cash and cash equivalents only minus reported debt basis; not issuer-defined net debt including securities"
                empty["health"]["debtEquityBasis"]="Reported debt basis / parent stockholders' equity; not issuer debt-to-capital"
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
    filing_freshness(empty,submissions,cik,asof)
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
        result=normalize(raw,profile,ticker,cik)
        if result.get("identityVerified") is False:
            # Revoke only the stale SEC symbol directory cache entry where the
            # dedicated reliability cache exposes exact-key invalidation.
            # No immediate network retry; next explicit manual load may refresh.
            try:
                from sec_reliability import invalidate
                invalidate(("sec-directory",))
            except (ImportError,RuntimeError):
                pass
            return result
        # The shared SEC transport is installed separately in the integrated
        # review bundle. Only explicit core requests with conflicts qualify.
        fetch_bytes=getattr(edgar,"_fundamental_bytes",None)
        if callable(fetch_bytes) and not result["partial"]:
            from ttm_source_reconciliation import reconcile_ttm
            result=reconcile_ttm(result,raw,profile,cik,fetch_bytes)
        return result
    # Cache compact public facts only, never transient failure payloads. Stripe
    # lock ensures simultaneous calls for a ticker do not fan out within process.
    with _LOCKS[cik%len(_LOCKS)]:
        return cached(("sec-fundamentals-v5",cik,ticker),1800,load,
                      cache_if=lambda value:not value["partial"] and value.get("identityVerified") is not False)
