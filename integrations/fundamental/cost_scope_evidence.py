"""Scoped cost-of-revenue arithmetic from an already verified TTM source pair.

Not a generic gross-profit inference. A revenue contract tag may differ from
total revenue or issuer-defined gross margin. Only display the exact reported
revenue less exact reported cost-of-revenue, with source labels. No new fetch.
"""
from decimal import Decimal
import re

REVENUE={'Revenues','SalesRevenueNet','RevenueFromContractWithCustomerExcludingAssessedTax'}
COST=('CostOfRevenue','CostOfGoodsAndServicesSold')
PREC=re.compile(r"INF|-?\d{1,2}")
SAFE=2**53-1

def cost_scope_evidence(t,sources):
    if t.get("grossProfit") is not None or t.get("grossMargin") is not None:return None
    p=t.get("provenance",{}).get("revenue",{})
    if p.get("method")!="source_verified_cumulative_ttm":return None
    operands=p.get("facts")
    if not isinstance(operands,list) or len(operands)!=3:return None
    if len({r.get("tag") for r in operands})!=1 or operands[0].get("tag") not in REVENUE:return None
    details=[]
    def bound(d):return Decimal(0) if d=="INF" else Decimal("0.5")*Decimal(10)**(-int(d))
    for r in operands:
        source=sources.get(r.get("accession"),{})
        facts=source.get("facts",{})
        if r.get("unit")!="USD" or not source or r.get("precisionSource",{}).get("sha256")!=source.get("sha256"):return None
        key=(r["start"],r["end"])
        revenue=facts.get((r["tag"],*key),set())
        if len(revenue)!=1 or next(iter(revenue))!=(Decimal(str(r["value"])),r["decimals"]):return None
        available=[(tag,facts[(tag,*key)]) for tag in COST if (tag,*key) in facts]
        if len(available)!=1 or len(available[0][1])!=1:return None
        tag,rows=available[0];value,precision=next(iter(rows))
        if not isinstance(precision,str) or not PREC.fullmatch(precision) or precision!="INF" and not -12<=int(precision)<=8:return None
        if not value.is_finite() or not 0<=value<=SAFE or value!=value.to_integral_value() or type(r["value"]) is not int or not 0<r["value"]<=SAFE:return None
        details.append({"tag":tag,"value":int(value),"unit":"USD","decimals":precision,"start":r["start"],"end":r["end"],"accession":r["accession"],"source":source["url"],"sourceSHA256":source["sha256"],"revenue":r["value"],"revenueTag":r["tag"]})
    if len({r["tag"] for r in details})!=1:return None
    rev=details[0]["revenue"]+details[1]["revenue"]-details[2]["revenue"]
    cost=details[0]["value"]+details[1]["value"]-details[2]["value"]
    if rev!=t.get("revenue") or not 0<rev<=SAFE or not 0<=cost<=SAFE or abs(rev-cost)>SAFE:return None
    cost_bound=sum(bound(r["decimals"]) for r in details)
    rev_bound=sum(bound(r["decimals"]) for r in operands)
    return {"method":"source_verified_reported_revenue_less_cost","status":"supplemental_not_merged","start":t["start"],"end":t["end"],"currency":"USD","revenue":rev,"cost":cost,"value":rev-cost,"margin":(rev-cost)/rev*100,"operands":details,"costRoundingBound":float(cost_bound),"revenueRoundingBound":float(rev_bound),
        "basis":"TTM arithmetic on rounded, reported revenue less the reported cost line only; separate costs (such as amortization or fulfillment) may be excluded. Not an issuer-reported gross-profit subtotal."}
