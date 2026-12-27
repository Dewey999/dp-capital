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

def records(facts, tags, unit, asof, instant=False,*,historical_40f=False,annual_form=None):
    rows = []
    if not isinstance(facts,dict): return rows
    has_registration = False
    for rank, tag in enumerate(tags):
        node=facts.get(tag)
        units=node.get("units") if isinstance(node,dict) else None
        values=units.get(unit) if isinstance(units,dict) else None
        if not isinstance(values,list):continue
        for row in values:
            if not isinstance(row,dict):continue
            if instant and row.get("start") is not None: continue
            end, filed = day(row.get("end")), day(row.get("filed"))
            start = None if instant else day(row.get("start"))
            acc, value = row.get("accn"), row.get("val")
            form=row.get("form")
            if (not end or not filed or not end <= filed <= asof or not number(value)
                or not isinstance(acc, str) or not ACC.fullmatch(acc)):
                continue
            if not instant and (not start or start > end): continue
            is_reg=form in REGISTRATION_FORMS and not instant and 350<=(end-start).days+1<=380
            is_reported_eps=form in EARNINGS_FORMS and tag=="EarningsPerShareDiluted" and not instant and 70<=(end-start).days+1<=125
            is_foreign_annual=((historical_40f and form=="40-F") or (annual_form in ("20-F","40-F") and form==annual_form)) and not instant and 350<=(end-start).days+1<=380
            if form not in FORMS and not is_reg and not is_reported_eps and not is_foreign_annual: continue
            if is_reg: has_registration = True
            rows.append((start, end, filed, acc, rank, tag, value, (), row.get("decimals"),form,row.get("precisionSource")))
    # For the same period, public periodic financial report is stronger than
    # registration/earnings-exhibit facts. Keep registration only to recover
    # otherwise unavailable annual periods. EPS exhibit is used only as fallback.
    if not has_registration: return rows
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

def strict_latest_classified_balance_anchor(facts,submissions,end,cik,asof):
    """Fallback only when the ordinary cash/equity anchor is absent.
    Establish an exact current classified US-GAAP balance-sheet identity
    from direct standard concepts, without inferring cash or parent equity.
    All facts must be from one latest original periodic accession.
    """
    sic=str(submissions.get("sic",""))
    if not re.fullmatch(r"[0-9]{4}",sic) or sic.startswith(("60","61","62","63","67")):return None
    filings=submissions.get("filings",{}).get("recent",{})
    cols=[filings.get(k) for k in ("form","reportDate","filingDate","accessionNumber")]
    if any(not isinstance(a,list) for a in cols) or len({len(a) for a in cols})!=1:return None
    periodic={"10-Q","10-K","10-Q/A","10-K/A","20-F","40-F","20-F/A","40-F/A"}
    entries=[]
    for form,report,filed,acc in zip(*cols):
        if not isinstance(form,str) or form not in periodic:continue
        d,f=day(report),day(filed)
        if not d or not f or d>f or not isinstance(acc,str) or not ACC.fullmatch(acc):return None
        if f<=asof:entries.append((d,f,acc,form))
    if not entries:return None
    latest=max(entries)
    if latest[0]!=end or latest[3] not in ("10-Q","10-K") or entries.count(latest)!=1:return None
    if any(r!=latest and (r[0]>=latest[0] or r[1]>=latest[1]) for r in entries):return None
    def exact(tag):
        node=facts.get(tag,{})
        units=node.get("units") if isinstance(node,dict) else None
        if not isinstance(units,dict) or not isinstance(units.get("USD"),list):return None
        # Guard the raw same-date observations too. A malformed competing
        # record must not disappear through regular normalization.
        raw=[]
        for unit,values in units.items():
            if not isinstance(values,list):return None
            for row in values:
                if not isinstance(row,dict):return None
                if day(row.get("end"))!=end:continue
                when=day(row.get("filed"))
                if when and when>asof:continue
                if unit!="USD" or row.get("start") is not None or (end,when,row.get("accn"),row.get("form"))!=latest:return None
                val=row.get("val")
                if not number(val) or not 0<=val<=9007199254740991 or int(val)!=val:return None
                raw.append(val)
        rows=[r for r in records(facts,(tag,),"USD",asof,True) if r[1]==end]
        if not raw or not rows or any((r[1],r[2],r[3],r[9])!=latest for r in rows):return None
        if len(set(raw))!=1 or {r[6] for r in rows}!=set(raw):return None
        return rows[0]
    tags={"currentAssets":"AssetsCurrent","currentLiabilities":"LiabilitiesCurrent","totalAssets":"Assets","totalLiabilities":"Liabilities","liabilitiesAndEquity":"LiabilitiesAndStockholdersEquity"}
    witnesses={k:exact(tag) for k,tag in tags.items()}
    if any(r is None for r in witnesses.values()):return None
    v=lambda k:witnesses[k][6]
    if not 0<v("currentLiabilities")<=v("totalLiabilities")<=v("totalAssets") or not 0<v("currentAssets")<=v("totalAssets") or v("totalAssets")!=v("liabilitiesAndEquity"):return None
    chosen={"currentAssets":witnesses["currentAssets"],"currentLiabilities":witnesses["currentLiabilities"]}
    # Optional existing direct debt-current + noncurrent path. No aggregate
    # lease/debt fallback, no cash or parent-equity inference. Conflicting
    # totals or other distinct short-term components suppress this subtotal.
    a,b=exact("DebtCurrent"),exact("LongTermDebtNoncurrent")
    if a and b and a[6]<=v("currentLiabilities") and b[6]<=v("totalLiabilities")-v("currentLiabilities"):
        totals=("DebtLongtermAndShorttermCombinedAmount","LongTermDebtAndCapitalLeaseObligationsIncludingCurrentMaturities")
        competing=("ShortTermBorrowings","OtherShortTermBorrowings","LongTermDebtAndCapitalLeaseObligationsCurrent","LongTermDebtAndCapitalLeaseObligationsNoncurrent","LongTermDebtAndCapitalLeaseObligations")
        subtotal=a[6]+b[6]
        conflicts=any(r[1]==end and (r[6]!=subtotal or (r[1],r[2],r[3],r[9])!=latest) for tag in totals for r in records(facts,(tag,),"USD",asof,True))
        competing_present=any(r[1]==end for tag in competing for r in records(facts,(tag,),"USD",asof,True))
        # Unparseable same-period aggregate or competing debt tag must also
        # prevent a purported complete current/noncurrent borrowing pair.
        def raw_present(tag):
            node=facts.get(tag,{})
            units=node.get("units",{}) if isinstance(node,dict) else {}
            return isinstance(units,dict) and any(isinstance(row,dict) and day(row.get("end"))==end and (not day(row.get("filed")) or day(row.get("filed"))<=asof) for rows in units.values() if isinstance(rows,list) for row in rows)
        competing_present=competing_present or any(raw_present(tag) for tag in competing)
        conflicts=conflicts or any(raw_present(tag) and (not exact(tag) or exact(tag)[6]!=subtotal) for tag in totals)
        if not conflicts and not competing_present and subtotal<=9007199254740991:
            chosen.update(debtCurrent=a,debtNoncurrent=b)
    witness={k:{**proof(r,cik),"value":r[6],"unit":"USD"} for k,r in {**witnesses,**chosen}.items()}
    return chosen,{"method":"latest_classified_balance_sheet_asset_liability_anchor","end":end.isoformat(),"filed":latest[1].isoformat(),"accession":latest[2],"form":latest[3],"components":witness,
                   "scope":"Direct current assets and liabilities anchored to exact total assets, liabilities and liabilities plus equity balance; no cash or parent equity inferred."}

def exact_balance_sheet_carrying_debt(facts,submissions,end,anchor,cik,asof):
    """Strict missing debt fallback with a complete reported balance identity.

    Standard current/noncurrent long-term debt-and-capital-lease taxonomy
    facts are carrying balances; explicit zero short-term borrowings and the
    separately reported full current and noncurrent liability components must
    reconcile to total assets and consolidated equity including NCI. Zero
    cannot be imputed from an absent tag. No claim about separately classified
    operating leases, other liabilities or issuer-defined net debt.
    """
    tag_current="LongTermDebtAndCapitalLeaseObligationsCurrent"
    tag_noncurrent="LongTermDebtAndCapitalLeaseObligations"
    # Cheap presence gate: this narrower method must not scan irrelevant
    # issuer fact tables on ordinary FI requests.
    if not all(k in facts for k in (tag_current,tag_noncurrent,"ShortTermBorrowings","AccountsPayableAndAccruedLiabilitiesCurrent","DeferredIncomeTaxLiabilitiesNet","OtherLiabilitiesNoncurrent")):return None
    filings=submissions.get("filings",{}).get("recent",{})
    cols=[filings.get(k) for k in ("form","reportDate","filingDate","accessionNumber")]
    if any(not isinstance(a,list) for a in cols) or len({len(a) for a in cols})!=1:return None
    entries=[]
    for form,report,filed,acc in zip(*cols):
        if form not in ("10-Q","10-K","10-Q/A","10-K/A","20-F","40-F","20-F/A","40-F/A"):continue
        d,f=day(report),day(filed)
        if not d or not f or d>f or not isinstance(acc,str) or not ACC.fullmatch(acc):return None
        if f<=asof:entries.append((d,f,acc,form))
    if not entries:return None
    latest=max(entries)
    if latest[0]!=end or latest[3] not in ("10-Q","10-K") or entries.count(latest)!=1 or (anchor[1],anchor[2],anchor[3],anchor[9])!=latest:return None
    if any(r!=latest and (r[0]>=latest[0] or r[1]>=latest[1]) for r in entries):return None
    def raw_present(tag):
        node=facts.get(tag)
        if node is None:return False
        units=node.get("units") if isinstance(node,dict) else None
        if not isinstance(units,dict) or any(not isinstance(rs,list) for rs in units.values()):return True
        return any(not isinstance(r,dict) or day(r.get("end"))==end and (day(r.get("filed")) is None or day(r["filed"])<=asof) for rs in units.values() for r in rs)
    competing=("DebtCurrent","DebtNoncurrent","DebtCurrentAndNoncurrent","DebtLongtermAndShorttermCombinedAmount","LongTermDebtAndShortTermDebt",
               "LongTermDebtAndCapitalLeaseObligationsIncludingCurrentMaturities","LongTermDebtCurrent","LongTermDebtNoncurrent","LongTermDebt",
               "LongTermDebtAndCapitalLeaseObligationsNoncurrent","DebtAndFinanceLeasesCurrent","DebtAndFinanceLeasesNoncurrent",
               "LongTermDebtAndFinanceLeasesCurrent","LongTermDebtAndFinanceLeasesNoncurrent","OtherShortTermBorrowings","CommercialPaper",
               "FinanceLeaseLiability","FinanceLeaseLiabilityCurrent","FinanceLeaseLiabilityNoncurrent","TemporaryEquityCarryingAmount","RedeemableNoncontrollingInterestEquityCarryingAmount")
    if any(raw_present(tag) for tag in competing):return None
    def exact(tag):
        node=facts.get(tag)
        units=node.get("units") if isinstance(node,dict) else None
        if not isinstance(units,dict) or not isinstance(units.get("USD"),list):return None
        found=[]
        for unit,rs in units.items():
            if not isinstance(rs,list):return None
            for row in rs:
                if not isinstance(row,dict):return None
                if day(row.get("end"))!=end:continue
                filed=day(row.get("filed"))
                if not filed:return None
                if filed>asof:continue
                if unit!="USD" or row.get("start") is not None or (end,filed,row.get("accn"),row.get("form"))!=latest:return None
                v=row.get("val")
                if not number(v) or int(v)!=v or abs(v)>9007199254740991:return None
                found.append(v)
        if not found or len(set(found))!=1:return None
        vv=found[0]
        return {"tag":tag,"value":int(vv),"unit":"USD","start":None,"end":end.isoformat(),"filed":latest[1].isoformat(),"accession":latest[2],"form":latest[3],"url":link(cik,latest[2])}
    tags={"shortTerm":"ShortTermBorrowings","currentDebt":tag_current,"noncurrentDebt":tag_noncurrent,
          "payables":"AccountsPayableAndAccruedLiabilitiesCurrent","currentLiabilities":"LiabilitiesCurrent",
          "deferredTax":"DeferredIncomeTaxLiabilitiesNet","otherNoncurrent":"OtherLiabilitiesNoncurrent",
          "parentEquity":"StockholdersEquity","minorityInterest":"MinorityInterest","totalEquity":"StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest",
          "assets":"Assets","liabilitiesAndEquity":"LiabilitiesAndStockholdersEquity","cash":"CashAndCashEquivalentsAtCarryingValue","currentAssets":"AssetsCurrent"}
    w={k:exact(tag) for k,tag in tags.items()}
    if any(v is None for v in w.values()):return None
    v=lambda k:w[k]["value"]
    if any(v(k)<0 for k in w if k not in ("parentEquity","totalEquity","minorityInterest")) or v("shortTerm")!=0:return None
    if v("currentLiabilities")<=0 or not 0<=v("cash")<=v("currentAssets")<=v("assets"):return None
    if v("shortTerm")+v("currentDebt")+v("payables")!=v("currentLiabilities") or v("parentEquity")+v("minorityInterest")!=v("totalEquity"):return None
    noncurrent=v("noncurrentDebt")+v("deferredTax")+v("otherNoncurrent")
    if v("currentLiabilities")+noncurrent+v("totalEquity")!=v("assets") or v("assets")!=v("liabilitiesAndEquity"):return None
    # Additional direct total liabilities, when present, must independently
    # agree. Reject unparsed or stale competing total rather than ignore it.
    if raw_present("Liabilities"):
        actual=exact("Liabilities")
        if not actual or actual["value"]!=v("currentLiabilities")+noncurrent:return None
        w["liabilities"]=actual
    debt=v("shortTerm")+v("currentDebt")+v("noncurrentDebt")
    if not 0<debt<=9007199254740991:return None
    return {"method":"same_filing_full_balance_identity_reported_carrying_debt","basis":"Reported current and noncurrent long-term carrying debt; short-term borrowings explicitly zero; excludes other liability categories.",
            "debt":debt,"cash":v("cash"),"parentEquity":v("parentEquity"),"end":end.isoformat(),"filed":latest[1].isoformat(),"accession":latest[2],"currency":"USD","components":w}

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

def historical_parent_witnesses(facts,submissions,asof,periods=None):
    """Strict original-quarter direct parent NI with same-accession arithmetic proof.

    This is not a replacement for direct anchor facts or existing derivation.
    Historical direct NetIncomeLoss is retained only after all reported values
    agree, signed NCI reconciles consolidated profit, and common income plus
    exactly reported preferred dividend (if present) independently reconciles.
    """
    tags=("NetIncomeLoss","ProfitLoss","NetIncomeLossAttributableToNoncontrollingInterest",
          "NetIncomeLossAvailableToCommonStockholdersBasic","PreferredStockDividendsIncomeStatementImpact")
    recent=submissions.get("filings",{}).get("recent",{})
    cols=[recent.get(k) for k in ("form","accessionNumber","reportDate","filingDate")]
    if any(not isinstance(c,list) for c in cols) or len({len(c) for c in cols})!=1:return {}
    originals={}; amended=set()
    for form,acc,report,filed in zip(*cols):
        if form not in ("10-Q","10-Q/A","10-K","10-K/A"):continue
        e,f=day(report),day(filed)
        if not e or not f or not e<=f<=asof or not isinstance(acc,str) or not ACC.fullmatch(acc):continue
        if form.endswith("/A"):amended.add(e)
        else:originals.setdefault((e,form),set()).add((f,acc))
    # Standard CompanyFacts USD records, exact finite integer reported values.
    # Do not recover a conflicting period, even if the conflict was later filed.
    pools={}; direct_by_period={}; bad=set()
    target_strings={(s.isoformat(),e.isoformat()) for s,e in periods} if periods is not None else None
    for tag in tags:
        node=facts.get(tag)
        if node is None:continue
        units=node.get("units") if isinstance(node,dict) else None
        if not isinstance(units,dict):return {}
        for unit,raw in units.items():
            if not isinstance(raw,list):return {}
            for r in raw:
                if not isinstance(r,dict):return {}
                if target_strings is not None and (r.get("start"),r.get("end")) not in target_strings:continue
                s,e,f=map(day,(r.get("start"),r.get("end"),r.get("filed")))
                if not s or not e or not 70<=(e-s).days+1<=110 or f and f>asof:continue
                p=(s,e)
                if (unit!="USD" or not f or not e<=f<=asof or not number(r.get("val")) or
                    int(r["val"])!=r["val"] or abs(r["val"])>9007199254740991 or
                    not isinstance(r.get("accn"),str) or not ACC.fullmatch(r["accn"]) or
                    r.get("form") not in ("10-Q","10-K","10-Q/A","10-K/A")):
                    bad.add(p);continue
                row=(s,e,f,r["accn"],0,tag,r["val"],(),r.get("decimals"),r["form"],r.get("precisionSource"))
                pools.setdefault(row[:4],{}).setdefault(tag,[]).append(row)
                if tag==tags[0]:direct_by_period.setdefault(row[:2],set()).add(row[6])
    out={}
    for key,group in pools.items():
        s,e,filed,acc=key
        if key[:2] in bad or e in amended or len(direct_by_period.get(key[:2],()))!=1:continue
        # Other issuers in a joint report must not become a substitute source.
        # The selected issuer CompanyFacts already enforce the CIK.
        if any(len({r[6] for r in rs})!=1 or len({r[9] for r in rs})!=1 for rs in group.values()):continue
        if not all(t in group for t in tags[:4]):continue
        a,b,c,d=(group[t][0] for t in tags[:4])
        p=group.get(tags[4],[None])[0]
        if a[9]!="10-Q" or any(r[9]!=a[9] for r in (b,c,d) if r is not None) or p and p[9]!=a[9]:continue
        if originals.get((e,"10-Q"))!={(filed,acc)}:continue
        if b[6]-c[6]!=a[6] or (p is not None and p[6]<0) or d[6]+(p[6] if p else 0)!=a[6]:continue
        # Guard every complete comparable same-period report, including the
        # later anchor where direct parent tag may no longer be present.
        conflict=False
        for other,components in pools.items():
            if other[:2]!=key[:2]:continue
            if any(len({r[6] for r in rr})!=1 for rr in components.values()):conflict=True;break
            if all(t in components for t in tags[1:4]):
                x,y,z=(components[t][0][6] for t in tags[1:4]);pr=components.get(tags[4],[None])[0]
                if x-y!=a[6] or (pr is not None and pr[6]<0) or z+(pr[6] if pr else 0)!=a[6]:conflict=True;break
        if conflict:continue
        out[key[:2]]=(a,(b,c,d)+( (p,) if p is not None else ()))
    return out

def historical_parent_direct(witnesses,start,end,anchor,cik):
    row=witnesses.get((start,end))
    if row is None:return None,None
    a,parts=row
    if a[2]>anchor[2] or a[3]==anchor[3]:return None,None
    roles=("consolidated_profit_loss","signed_noncontrolling_interest","common_income","preferred_dividend_income_statement_impact")
    return a[6],{"method":"reported_parent_income_exact_historical_quarter",
                 "facts":[proof(a,cik)],
                 "corroboration":[{**proof(r,cik),"value":r[6],"role":role} for r,role in zip(parts,roles)],
                 "revenueAnchorAccession":anchor[3]}

def _verified_original_periods(submissions,asof):
    """Exact original 10-K/10-Q rows, invalidating duplicates and amendments."""
    r=submissions.get("filings",{}).get("recent",{})
    columns=[r.get(k) for k in ("form","accessionNumber","reportDate","filingDate")]
    if any(not isinstance(v,list) for v in columns) or len({len(v) for v in columns})!=1:return {}
    originals={}; amended=set()
    for form,acc,report,filed in zip(*columns):
        if form not in ("10-K","10-K/A","10-Q","10-Q/A"):continue
        e,f=day(report),day(filed)
        if not e or not f or not e<=f<=asof or not isinstance(acc,str) or not ACC.fullmatch(acc):continue
        k=(form[:4],e)
        if form.endswith("/A"):amended.add(k)
        else:originals.setdefault(k,[]).append((acc,f))
    return {k:rs[0] for k,rs in originals.items() if k not in amended and len(rs)==1}

def _exact_parent_period(facts,asof,start,end):
    """Target-period-only direct USD records; no mixed unit, tag or restatement."""
    tags=("NetIncomeLoss","ProfitLoss","NetIncomeLossAttributableToNoncontrollingInterest",
          "NetIncomeLossAvailableToCommonStockholdersBasic","PreferredStockDividendsIncomeStatementImpact")
    key=(start.isoformat(),end.isoformat());out={}
    for tag in tags:
        node=facts.get(tag)
        if node is None:continue
        units=node.get("units") if isinstance(node,dict) else None
        if not isinstance(units,dict):return None
        facts_by_source={}
        for unit,raw in units.items():
            if not isinstance(raw,list):return None
            for r in raw:
                if not isinstance(r,dict):return None
                if (r.get("start"),r.get("end"))!=key:continue
                f=day(r.get("filed"))
                if f and f>asof:continue
                if r.get("form") not in ("10-K","10-Q","10-K/A","10-Q/A"):
                    # Nonperiodic proxy/earnings data are not a compatible
                    # accounting witness, but do not conflict with 10-K/10-Q.
                    continue
                if (unit!="USD" or not f or not end<=f<=asof or not number(r.get("val")) or
                    int(r["val"])!=r["val"] or abs(r["val"])>9007199254740991 or
                    not isinstance(r.get("accn"),str) or not ACC.fullmatch(r["accn"]) or r["form"].endswith("/A")):return None
                row=(start,end,f,r["accn"],0,tag,r["val"],(),r.get("decimals"),r["form"],r.get("precisionSource"))
                facts_by_source.setdefault((r["accn"],f),[]).append(row)
        if not facts_by_source:continue
        # Refuse any inconsistent comparative/restated value for this tag.
        if len({row[6] for rs in facts_by_source.values() for row in rs})!=1:return None
        if any(len({row[9] for row in rs})!=1 for rs in facts_by_source.values()):return None
        out[tag]={k:rs[0] for k,rs in facts_by_source.items()}
    return out

def historical_annual_parent(facts,submissions,asof,start,end,anchor,cik):
    """Recover only exact directly reported parent NI on prior original 10-K.
    The later anchor's consolidated amount is a corroboration, not the value.
    """
    if not 350<=(end-start).days+1<=380:return None,None
    orig=_verified_original_periods(submissions,asof)
    if not orig.get(("10-K",end)):return None,None
    p=_exact_parent_period(facts,asof,start,end)
    if not p:return None,None
    direct=p.get("NetIncomeLoss",{});con=p.get("ProfitLoss",{})
    latest=con.get((anchor[3],anchor[2]))
    if not latest or latest[9]!="10-K":return None,None
    common=p.get("NetIncomeLossAvailableToCommonStockholdersBasic",{})
    preferred=p.get("PreferredStockDividendsIncomeStatementImpact",{})
    nci=p.get("NetIncomeLossAttributableToNoncontrollingInterest",{})
    admitted=[]
    for source,a in direct.items():
        if a[9]!="10-K" or a[2]>anchor[2] or a[3]==anchor[3]:continue
        # Exact issuer original annual (same period or one-year comparative).
        source_ends=[e for (form,e),k in orig.items() if form=="10-K" and k==source and (e==end or 350<=(e-end).days<=380)]
        if len(source_ends)!=1:continue
        b,c,d=con.get(source),common.get(source),preferred.get(source)
        n=nci.get(source)
        if not all((b,c,d)) or any(r[9]!="10-K" for r in (b,c,d)):continue
        if b[6]!=a[6] or latest[6]!=a[6] or d[6]<0 or c[6]+d[6]!=a[6] or n is not None and (n[6]!=0 or n[9]!="10-K"):continue
        parts=(b,c,d)+( (n,) if n is not None else () )
        admitted.append((a,parts))
    if not admitted:return None,None
    a,parts=max(admitted,key=lambda pair:pair[0][2])
    roles=("consolidated_profit_loss","common_income","preferred_dividend_income_statement_impact","signed_noncontrolling_interest")
    return a[6],{"method":"reported_parent_income_prior_original_annual",
                 "facts":[proof(a,cik)],
                 "corroboration":[{**proof(r,cik),"value":r[6],"role":role} for r,role in zip(parts,roles)],
                 "laterAnchorConsolidatedWitness":{**proof(latest,cik),"value":latest[6]},
                 "scope":"Direct prior original 10-K parent-income tag; later consolidated value corroborates but is not a substitute."}

def _parent_source(scope,source,cik,*,direct_required=False,form=None):
    """Exact reported parent or explicit signed NCI/common reconciliation."""
    if scope is None:return None
    d=scope.get("NetIncomeLoss",{}).get(source)
    c=scope.get("ProfitLoss",{}).get(source)
    n=scope.get("NetIncomeLossAttributableToNoncontrollingInterest",{}).get(source)
    b=scope.get("NetIncomeLossAvailableToCommonStockholdersBasic",{}).get(source)
    p=scope.get("PreferredStockDividendsIncomeStatementImpact",{}).get(source)
    if direct_required and d is None:return None
    if not all((c,n,b)) or form and any(x is not None and x[9]!=form for x in (d,c,n,b,p)):return None
    value=c[6]-n[6]
    if d is not None and d[6]!=value or p is not None and p[6]<0 or b[6]+(p[6] if p else 0)!=value:return None
    roles=("consolidated_profit_loss","signed_noncontrolling_interest","common_income","preferred_dividend_income_statement_impact","direct_parent_income")
    pairs=list(zip((c,n,b,p,d),roles))
    witness=[{**proof(r,cik),"value":r[6],"role":role} for r,role in pairs if r is not None]
    return value,witness

def ttm_parent_bridge(facts,submissions,asof,q,a,ttm,cik):
    """Two independently reconciled paths, only for an existing TTM NI gap.
    This does not broaden general same_basis or alter earlier quarter values.
    """
    if not isinstance(ttm,dict) or not ttm.get("start") or not ttm.get("end") or ttm.get("netIncome") is not None or "netIncome" in ttm.get("provenance",{}):return None
    if len(q)<4 or not a:return None
    latest=q[:4]
    if any(not number(r.get("netIncome")) for r in latest):return None
    methods={"reported","calculated_parent_income_with_common_witness","reported_parent_income_exact_historical_quarter","cumulative_difference"}
    def scope_tag(r):
        p=r.get("provenance",{}).get("netIncome",{})
        fs=p.get("facts",[])
        if p.get("method") not in methods or not isinstance(fs,list) or not fs:return False
        tags={x.get("tag") for x in fs}
        if p.get("method")=="calculated_parent_income_with_common_witness":
            return len(fs)==1 and tags=={"ConsolidatedProfitLossLessNoncontrollingInterest"}
        return tags=={"NetIncomeLoss"} and len(fs)==(2 if p.get("method")=="cumulative_difference" else 1)
    if not all(scope_tag(r) for r in latest):return None
    if not any(r.get("provenance",{}).get("netIncome",{}).get("method")=="calculated_parent_income_with_common_witness" for r in latest):return None
    starts=[day(r["start"]) for r in latest];ends=[day(r["end"]) for r in latest]
    if any(not x for x in starts+ends) or not all(s-dt.timedelta(days=1)==e for s,e in zip(starts,ends[1:])):return None
    try:
        fy=a[0];fys,fye=day(fy["start"]),day(fy["end"])
        cs=fye+dt.timedelta(days=1);ce=ends[0];ps=fys;pe=starts[-1]-dt.timedelta(days=1)
        if (not 350<=(fye-fys).days+1<=380 or not 70<=(ce-cs).days+1<=290 or abs((ce-cs).days-(pe-ps).days)>7 or
            starts[-1].isoformat()!=ttm["start"] or ce.isoformat()!=ttm["end"] or fye!=ends[-1] or
            not 350<=(ce-starts[-1]).days+1<=380 or not number(fy.get("netIncome"))):return None
    except (TypeError,KeyError,OverflowError):return None
    orig=_verified_original_periods(submissions,asof)
    fsrc=orig.get(("10-K",fye));qsrc=orig.get(("10-Q",ce));psrc=orig.get(("10-Q",pe))
    if not fsrc or not qsrc or not psrc or fsrc[1]>=qsrc[1] or psrc[1]>=fsrc[1]:return None
    current_src=(latest[0].get("accession"),day(latest[0].get("filed")))
    prior_fy_src=(fy.get("accession"),day(fy.get("filed")))
    if qsrc!=current_src or fsrc!=prior_fy_src:return None
    fyfacts=_exact_parent_period(facts,asof,fys,fye);curfacts=_exact_parent_period(facts,asof,cs,ce);oldfacts=_exact_parent_period(facts,asof,ps,pe)
    y=_parent_source(fyfacts,fsrc,cik,direct_required=True,form="10-K")
    n=_parent_source(curfacts,qsrc,cik,form="10-Q")
    p=_parent_source(oldfacts,qsrc,cik,form="10-Q")
    o=_parent_source(oldfacts,psrc,cik,direct_required=True,form="10-Q")
    if not all((y,n,p,o)) or y[0]!=fy["netIncome"] or p[0]!=o[0]:return None
    result=y[0]+n[0]-p[0]
    if result!=sum(r["netIncome"] for r in latest):return None
    receipt={"method":"parent_income_ttm_dual_exact_paths","quarterSumValue":result,
             "components":[r["provenance"]["netIncome"] for r in latest],
             "cumulativeOperands":[{"role":role,"value":proofset[0],"facts":proofset[1]} for role,proofset in zip(
                 ("original_fiscal_year_parent","current_ytd_parent","same_filing_prior_ytd_parent","original_prior_ytd_parent_corroboration"),(y,n,p,o))],
             "scope":"Same parent income scope; exact four contiguous quarters equals original fiscal-year plus current YTD minus same-filing prior YTD."}
    return result,receipt

def historical_quarter_revenue(rows,start,end,anchor,cik,submissions,asof):
    """Missing historical Q4 only: exact original audited FY minus original Q3 YTD.
    Require stable same-tag values from official exact issuer periods; refuse
    amendment/duplicate, conflicting comparatives and later source than anchor.
    """
    if not isinstance(submissions,dict) or not asof:return None,None
    recent=submissions.get("filings",{}).get("recent",{})
    columns=[recent.get(k) for k in ("form","accessionNumber","reportDate","filingDate")]
    if any(not isinstance(x,list) for x in columns) or len({len(x) for x in columns})!=1:return None,None
    prev=start-dt.timedelta(days=1)
    dates={end:"10-K",prev:"10-Q"}; candidates={end:set(),prev:set()}
    for form,acc,report,filed in zip(*columns):
        e,f=day(report),day(filed)
        if e not in dates or not f or not e<=f<=asof:continue
        if form==dates[e]+"/A":return None,None
        if form==dates[e] and isinstance(acc,str) and ACC.fullmatch(acc):candidates[e].add((f,acc))
    if any(len(v)!=1 for v in candidates.values()):return None,None
    fyf,fya=next(iter(candidates[end]));qf,qa=next(iter(candidates[prev]))
    if not qf<=fyf<=anchor[2]:return None,None
    approved={"Revenues","SalesRevenueNet","RevenueFromContractWithCustomerExcludingAssessedTax"}
    proven=[]
    for a in rows:
        s,e,f,acc=a[:4]
        if e!=end or f!=fyf or acc!=fya or a[5] not in approved or a[9]!="10-K" or not 350<=duration(a)<=380:continue
        matched=[r for r in rows if r[:4]==(s,prev,qf,qa) and r[5]==a[5] and r[9]=="10-Q" and 240<=duration(r)<=290]
        if not matched or len({r[6] for r in matched})!=1:continue
        b=matched[0]
        # Reject conflicting later original/comparative amounts and any exact
        # fiscal revenue tag transition, rather than choose a favorable source.
        if any(r[:2] in (a[:2],b[:2]) and (r[5]!=a[5] or r[6]!=(a[6] if r[:2]==a[:2] else b[6])) for r in rows):continue
        if not 0<=b[6]<=a[6] or abs(a[6])>9007199254740991 or int(a[6])!=a[6] or int(b[6])!=b[6]:continue
        proven.append((a,b))
    if len({(a[:4],a[5],a[6],b[:4],b[6]) for a,b in proven})!=1:return None,None
    a,b=proven[0]
    return a[6]-b[6],{"method":"original_fiscal_year_minus_original_nine_month_revenue",
                       "facts":[proof(a,cik),proof(b,cik)],"historicalAnchorAccession":anchor[3]}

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

def directly_corroborated_utility_totals(facts, utility_rows, asof, cik, submissions):
    """Select reported totals, never construct one from revenue components.

    Narrow fallback for a stale legacy reporting basis. Exact same-filing USD
    component proof is necessary because ASC606 customer revenue may be a subset
    of a regulated issuer's income-statement operating revenue.
    """
    tags=("RegulatedOperatingRevenueElectricNonNuclear","RegulatedOperatingRevenueGas","UnregulatedOperatingRevenue")
    for tag in tags:
        node=facts.get(tag)
        units=node.get("units") if isinstance(node,dict) else None
        if not isinstance(units,dict) or not isinstance(units.get("USD"),list) or any(not isinstance(row,dict) for row in units["USD"]):return [],None
    rec=submissions.get("filings",{}).get("recent",{})
    columns=[rec.get(k) for k in ("form","accessionNumber","reportDate","filingDate")] if isinstance(rec,dict) else []
    if len(columns)!=4 or any(not isinstance(c,list) for c in columns) or len({len(c) for c in columns})!=1:return [],None
    meta={};amended=set()
    for form,acc,report,filed in zip(*columns):
        re,fd=day(report),day(filed)
        if not re or not fd or not re<=fd<=asof:continue
        if form in ("10-K/A","10-Q/A"):
            amended.add((form[:-2],re))
        if form in ("10-K","10-Q","10-K/A","10-Q/A"):
            if not isinstance(acc,str) or not ACC.fullmatch(acc):return [],None
            val=(form,re,fd)
            if acc in meta and meta[acc]!=val:return [],None
            meta[acc]=val
    def key(r): return r[0],r[1],r[2],r[3],r[9]
    def group(rows,for_proof=True):
        out={}
        for row in rows:
            source=meta.get(row[3])
            if source and row[9]==source[0] and row[2]==source[2] and row[1]<=source[1] and (not for_proof or (source[0] in ("10-K","10-Q") and (source[0],source[1]) not in amended)):
                out.setdefault(key(row),set()).add(row[6])
        return out
    totals=group(utility_rows)
    parts=[group(records(facts,(tag,),"USD",asof)) for tag in tags]
    shared=set(totals).intersection(*(set(part) for part in parts))
    if len({k[3] for k in shared})<2 or len({k[:2] for k in shared})<4:
        return [],None
    for k in shared:
        cells=[totals[k],*(part[k] for part in parts)]
        if any(len(cell)!=1 for cell in cells):return [],None
        vs=[next(iter(cell)) for cell in cells]
        if any(v<0 for v in vs) or sum(vs[1:])!=vs[0]:return [],None
    # A later official same-period reported total may supersede an older
    # corroborated statement. Never publish an older conflicting amount merely
    # because the later record has no admissible component proof.
    all_totals=group(utility_rows,False)
    latest_reported={}
    for k,amounts in all_totals.items():
        prior=latest_reported.get(k[:2])
        if prior is None or k[2]>prior[0]:latest_reported[k[:2]]=(k[2],set(amounts))
        elif k[2]==prior[0]:prior[1].update(amounts)
    # Compare each period against its latest proven source, rather than reject
    # periods whose older fully proven observations were legitimately restated.
    latest_proven={}
    for k in shared:
        prior=latest_proven.get(k[:2])
        if prior is None or k[2]>prior[0]:latest_proven[k[:2]]=(k[2],set(totals[k]))
        elif k[2]==prior[0]:prior[1].update(totals[k])
    blocked={p for p,(filed,amounts) in latest_proven.items() if p in latest_reported and latest_reported[p][0]>=filed and (len(amounts)!=1 or latest_reported[p][1]!=amounts)}
    # Protect the active 12-quarter/TTM/YoY and six-annual source windows.
    # Older quarterly conflicts must not poison a separately verified annual.
    newest=max(k[1] for k in shared)
    if any((newest-p[1]).days<=1098 or (350<=(p[1]-p[0]).days+1<=380 and (newest-p[1]).days<=2196) for p in blocked):
        return [],None
    shared={k for k in shared if k[:2] not in blocked}
    if len({k[3] for k in shared})<2 or len({k[:2] for k in shared})<4:return [],None
    out=[r for r in utility_rows if key(r) in shared]
    if not out or max(r[1] for r in out)!=max(r[1] for r in utility_rows):return [],None
    # The generic quarter path may derive an unproved direct Q4 from FY−YTD.
    # Verify resulting active periods against *every* latest reported total
    # when present; disagreement suppresses the fallback rather than exposing
    # a stale derived amount and contaminating comparisons/margins/TTM.
    probe={k:[] for k in METRICS};probe["revenue"]=out
    for quarterly,limit in ((True,12),(False,6)):
        for row in period_rows(probe,quarterly,limit,cik,submissions=submissions,asof=asof):
            p=(day(row["start"]),day(row["end"]))
            latest=latest_reported.get(p)
            if latest and row["revenue"] is not None and latest[1]!={row["revenue"]}:return [],None
    # Proof is independent corroboration of the reported total, not a new tag
    # bridge; retain the original reported fact and its period precision.
    witnesses=[]
    for k in sorted(shared,key=lambda k:(k[1],k[0],k[2],k[3]),reverse=True)[:4]:
        witnesses.append({"start":k[0].isoformat(),"end":k[1].isoformat(),"filed":k[2].isoformat(),"accession":k[3],
            "value":next(iter(totals[k])),"reportedComponents":{tag:next(iter(part[k])) for tag,part in zip(tags,parts)},"url":link(cik,k[3])})
    return out,{"method":"reported_utility_total_same_filing_component_corroboration","matchedOverlapCount":len(shared),"withheldConflictingPeriodCount":len(blocked),"witnesses":witnesses}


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
    if len(row)>9 and row[9] in FORMS|REGISTRATION_FORMS|{"40-F","20-F"}:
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
    permitted={"40-F","20-F"} if historical_40f else {"10-K","10-K/A"}|REGISTRATION_FORMS
    eligible=[r for r in anchor_rows if 350<=duration(r)<=380 and _annual_fact_form(r) in permitted]
    if not eligible:return []
    if not isinstance(submissions,dict):return eligible
    rec=submissions.get("filings",{}).get("recent",{})
    if not isinstance(rec,dict):return eligible
    columns=[rec.get(k,[]) for k in ("form","accessionNumber","reportDate","filingDate")]
    if any(not isinstance(c,list) for c in columns):return []
    meta={};known=set()
    for fo,acc,end,filed in zip(*columns):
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


def period_rows(rows,quarterly,limit,cik,*,submissions=None,asof=None,historical_40f=False,parent_recovery=None,annual_parent_recovery=None):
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
    parent_periods={(next(iter(groups[e])),e) for e in [d for d in sorted(groups,reverse=True) if len(groups[d])==1][:16]} if parent_recovery is not None else None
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
            if (key=="netIncome" and quarterly and len(results)<8 and fields[key] is None and
                    parent_recovery is not None and any(r[0]==start and r[1]==end and r[5]=="NetIncomeLoss" for r in candidates)):
                fields[key],prov=historical_parent_direct(parent_recovery(parent_periods),start,end,anchor,cik)
            if key=="revenue" and quarterly and len(results)<8 and fields[key] is None and parent_recovery is not None:
                fields[key],prov=historical_quarter_revenue(candidates,start,end,anchor,cik,submissions,asof)
            if (key=="netIncome" and not quarterly and len(results)<5 and fields[key] is None and
                    annual_parent_recovery is not None and any(r[0]==start and r[1]==end and r[5]=="NetIncomeLoss" for r in candidates)):
                fields[key],prov=annual_parent_recovery(start,end,anchor)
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

# Verified consolidated statement bases. SIC 61/62 alone does not imply a bank.
# Scope to reviewed fiscal periods. Never substitute partial ASC606 for a broker.
REVIEWED_REVENUE = {
    (1783879, "HOOD", "6211"): "Total net revenues",
    (1679788, "COIN", "6199"): "Total revenue including other revenue",
    (1050446, "MSTR", "6199"): "Total revenues",
}

def reviewed_financial_rows(facts, asof, cik, ticker, sic):
    basis = REVIEWED_REVENUE.get((cik, ticker, sic))
    if not basis:
        return None, []
    tags = ("Revenues",)
    if ticker == "MSTR":
        tags += ("RevenueFromContractWithCustomerExcludingAssessedTax",)
    pool = records(facts, tags, "USD", asof)
    values = {}
    for r in pool:
        values.setdefault(r[:4], set()).add(r[6])
    if ticker == "MSTR":
        pool = [r for r in pool if r[5] == tags[1]]
    eligible = [r for r in pool if r[9] in FORMS and dt.date(2021,1,1) <= r[0]
                and r[1] <= dt.date(2026,9,30) and len(values[r[:4]]) == 1]
    return basis, eligible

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
    if valid_submissions and re.fullmatch(r"49[0-9]{2}",str(submissions.get("sic",""))):
        relevant.update(("RegulatedOperatingRevenueElectricNonNuclear","RegulatedOperatingRevenueGas","UnregulatedOperatingRevenue"))
    if ticker == "HOOD" and cik == 1783879:
        relevant.add("PaymentsToAcquireOtherProductiveAssets")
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
    reviewed = None
    if financial and not banking and empty.get("identityVerified") is True and not empty["partial"]:
        reviewed, totals = reviewed_financial_rows(facts, asof, cik, ticker, str(submissions.get("sic")))
        if reviewed and totals:
            rows["revenue"] = totals
        else:
            reviewed = None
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
        direct_evidence=None
        if not eligible and generic and utility_rows and (max(r[1] for r in utility_rows)-max(r[1] for r in generic)).days>380:
            proven,direct_evidence=directly_corroborated_utility_totals(facts,utility_rows,asof,cik,submissions)
            if proven:
                utility_rows=proven
                eligible=True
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
            if direct_evidence:
                empty["profile"]["revenueBasisEvidence"].update(direct_evidence)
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
    if reviewed:
        empty["profile"]["revenueBasis"] = reviewed + " (USD)"
        empty["limitations"].append("Issuer-specific consolidated revenue through September 2026. Funding and customer balances are excluded from generic debt unless independently verified.")
        # Preserve only reviewed statement lines. Brokerage cash flows can
        # reflect customer movements and do not measure distributable cash.
        if ticker == "HOOD":
            rows["capex"] = records(facts, ("PaymentsToAcquireOtherProductiveAssets",), "USD", asof)
            empty["limitations"].append("HOOD FCF is calculated operating cash flow less purchases of property, software and equipment. Customer activity affects operating cash flow.")
        if ticker == "COIN":
            rows["capex"] = []
        for key in ("grossProfit","operatingIncome","ocf","capex"):
            rows[key] = [r for r in rows[key] if r[9] in FORMS and
                         dt.date(2021,1,1) <= r[0] and r[1] <= dt.date(2026,9,30)]
    elif financial:
        empty["limitations"].append("Financial-company revenue uses GAAP net interest plus noninterest income; industrial gross/operating margin and free cash flow may not be comparable. Reported debt excludes customer deposits; net cash and debt/equity do not describe total funding leverage.")
        # Cash flow of a lending business is not directly comparable with industrial
        # operating free cash flow. Avoid publishing an industrial-style FCF on loans.
        for key in ("grossProfit","operatingIncome","ocf","capex"): rows[key]=[]
    parent_witness_cache=None
    def recover_parent(periods):
        nonlocal parent_witness_cache
        if parent_witness_cache is None:parent_witness_cache=historical_parent_witnesses(facts,submissions,asof,periods)
        return parent_witness_cache
    parent_eligible=valid_submissions and valid_facts and empty.get("identityVerified") is True and not empty.get("partial")
    def annual_parent_recovery(start,end,anchor):
        return historical_annual_parent(facts,submissions,asof,start,end,anchor,cik)
    q = period_rows(rows,True,12,cik,submissions=submissions if valid_submissions else None,asof=asof,
                    parent_recovery=recover_parent if parent_eligible else None)[:8]; a = period_rows(rows,False,6,cik,submissions=submissions if valid_submissions else None,asof=asof,
                    annual_parent_recovery=annual_parent_recovery if parent_eligible else None)[:5]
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
    if parent_eligible:
        t=empty["ttm"]
        recovery=ttm_parent_bridge(facts,submissions,asof,q,a,t,cik)
        if recovery:
            t["netIncome"],t["provenance"]["netIncome"]=recovery
            if t.get("netMargin") is None:t["netMargin"]=ratio(t["netIncome"],t.get("revenue"))
    healthrows={k:records(facts,t,"USD",asof,True) for k,t in HEALTH.items()}
    if financial:
        healthrows["debtCurrent"]=[]; healthrows["debtNoncurrent"]=[]; healthrows["debtAndLeaseNoncurrent"]=[]
        healthrows["currentAssets"]=[]; healthrows["currentLiabilities"]=[]
    end=max((r[1] for group in healthrows.values() for r in group),default=None)
    if end:
        anchor=pick(healthrows["cash"],None,end) or pick(healthrows["equity"],None,end)
        classified_anchor=None
        if not anchor and empty.get("identityVerified") is True and valid_facts and valid_submissions and not empty.get("partial") and industry=="operating":
            classified_anchor=strict_latest_classified_balance_anchor(facts,submissions,end,cik,asof)
            if classified_anchor:anchor=classified_anchor[0]["currentAssets"]
        if anchor:
            chosen={k:pick(v,None,end,anchor[3]) for k,v in healthrows.items()} if not classified_anchor else {k:classified_anchor[0].get(k) for k in healthrows}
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
            carrying_debt=None
            if debt is None and industry=="operating" and valid_facts and valid_submissions and empty.get("identityVerified") is True and not empty.get("partial"):
                candidate=exact_balance_sheet_carrying_debt(facts,submissions,end,anchor,cik,asof)
                # Preserve original cash/equity anchors. The candidate needs
                # independently identical direct facts at the same accession.
                if candidate and h["cash"]==candidate["cash"] and h["equity"]==candidate["parentEquity"]:
                    carrying_debt=candidate;debt=candidate["debt"];debt_basis=candidate["basis"]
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
            if classified_anchor:
                empty["health"]["balanceAnchorEvidence"]=classified_anchor[1]
            if carrying_debt:
                empty["health"]["carryingDebtEvidence"]=carrying_debt
                empty["health"]["provenance"].update({k:carrying_debt["components"][k] for k in ("shortTerm","currentDebt","noncurrentDebt")})
                empty["health"]["netCashBasis"]="Cash and equivalents minus exact reported balance-sheet carrying debt; excludes other obligations and marketable securities."
                empty["health"]["debtEquityBasis"]="Reported carrying debt divided by positive parent book equity; nonpositive parent equity withheld."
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
    # Use only the latest verified foreign annual filing and its own
    # comparatives. Never feed these rows into domestic TTM or quarterly logic.
    latest=(empty.get("statementFreshness") or {}).get("latestPeriodicFiling") or {}
    form=latest.get("form")
    recent=submissions.get("filings",{}).get("recent",{}) if valid_submissions else {}
    amended=any(f==str(form)+"/A" and end==latest.get("end")
                for f,end in zip(recent.get("form",[]) or [],recent.get("reportDate",[]) or [])) if isinstance(recent,dict) else True
    if (parent_eligible and not empty["partial"] and not q and not a and not amended and
            not financial and not insurance and form in ("20-F","40-F") and
            not namespaces.get("ifrs-full")):
        pool={}
        for key in METRICS:
            # EPS per ordinary share may differ from the listed ADR.
            tags={"revenue":("Revenues",),"netIncome":("NetIncomeLoss",),
                  "operatingIncome":("OperatingIncomeLoss",),"grossProfit":("GrossProfit",)}.get(key,())
            pool[key]=[r for r in records(facts,tags,"USD",asof,annual_form=form)
                       if r[9]==form and r[3]==latest["accession"] and
                       r[2].isoformat()==latest["filed"] and r[1].isoformat()<=latest["end"]]
        reported=period_rows(pool,False,3,cik,historical_40f=True)
        if reported and reported[0]["end"]==latest["end"] and number(reported[0].get("revenue")):
            empty["annual"]=reported
            empty["limitations"].append("Annual US-GAAP USD values from "+form+" only. No quarterly or ADR values inferred.")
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
                      cache_if=lambda value:not value["partial"] and value.get("identityVerified") is not False and value.get("q4CashflowSourceUnavailable") is not True)
