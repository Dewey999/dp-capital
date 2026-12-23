"""Experimental SEC-only normalization. No account, market engine or AI access."""
import datetime as dt
import math
import re

ACC = re.compile(r"^\d{10}-\d{2}-\d{6}$")
FORMS = {"10-K", "10-Q", "10-K/A", "10-Q/A"}
METRICS = {
    "revenue": ("RevenueFromContractWithCustomerExcludingAssessedTax", "Revenues", "SalesRevenueNet"),
    "netIncome": ("NetIncomeLoss",),
    "dilutedEps": ("EarningsPerShareDiluted",),
    "grossProfit": ("GrossProfit",),
    "operatingIncome": ("OperatingIncomeLoss",),
    "ocf": ("NetCashProvidedByUsedInOperatingActivities",),
    "capex": ("PaymentsToAcquirePropertyPlantAndEquipment",),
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
            rows.append((start, end, filed, acc, rank, tag, value))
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
    return {"tag":row[5],"start":row[0].isoformat() if row[0] else None,
            "end":row[1].isoformat(),"filed":row[2].isoformat(),"accession":row[3],
            "url":link(cik,row[3])}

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
    anchor_rows=rows["revenue"] or rows["netIncome"]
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
            provenance["fcf"]={"method":"operating_cash_flow_minus_capex","components":["ocf","capex"]}
        fields["provenance"]=provenance
        results.append(fields)
        if len(results)>=limit: break
    for cur in results:
        matches=[r for r in results if 350<=(day(cur["end"])-day(r["end"])).days<=380 and
                 abs((day(cur["end"])-day(cur["start"])).days-(day(r["end"])-day(r["start"])).days)<=7]
        if len(matches)!=1: continue
        prior=matches[0]
        cur["yearAgo"]={"end":prior["end"],"start":prior["start"]}
        cur["yoy"]={key:ratio(cur[key]-prior[key],abs(prior[key])) if number(cur[key]) and number(prior[key]) and prior[key]>0 else None
                    for key in ("revenue","netIncome","dilutedEps","fcf")}
    return results

def consistent_sum(q, field):
    values = [r[field] for r in q]
    return sum(values) if all(number(x) for x in values) else None

def normalize(companyfacts, submissions, ticker, cik, *, asof=None):
    asof = asof or dt.datetime.now(dt.timezone.utc).date()
    empty = dict(ticker=ticker,source="SEC EDGAR",asOf=asof.isoformat(),profile={"sector": None},
                 quarterly=[],annual=[],ttm={},health={},segments=[],segmentPeriod=None,filings=[],insiders=[],
                 ownership={"institutionalPct":None,"insiderPct":None,"holders":[],"period":None},
                 limitations=["Segment dimensions are not in SEC companyfacts; verified filing-level extraction pending.",
                              "No verified aggregate ownership or insider transaction parser in this version.",
                              "Missing or incomparable facts remain unavailable."])
    if not isinstance(companyfacts, dict) or not isinstance(submissions, dict): return empty
    if str(companyfacts.get("cik","")).lstrip("0") != str(cik) or str(submissions.get("cik","")).lstrip("0") != str(cik): return empty
    facts = companyfacts.get("facts",{}).get("us-gaap",{})
    rows = {k: records(facts,t,"USD/shares" if k=="dilutedEps" else "USD",asof) for k,t in METRICS.items()}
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
    healthrows={k:records(facts,t,"USD",asof,True) for k,t in HEALTH.items()}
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
    directory=cached(("sec-directory",),86400,edgar._directory)
    cik=directory.get(ticker) or directory.get(ticker.replace(".","-"))
    if not cik: return normalize({}, {},ticker,0)
    def load():
        raw,profile=edgar._raw_company(cik)
        return normalize(raw,profile,ticker,cik)
    # Do not cache invalid empty/partial network failures; shares only public data.
    return cached(("sec-fundamentals-v1",cik,ticker),1800,load,
                  cache_if=lambda value:bool(value["annual"] or value["quarterly"] or value["filings"]))
