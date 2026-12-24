"""Strict official earnings exhibit Q4 financial proof, isolated research only.

Caller must verify issuer 8-K/99.1 same accession, fiscal year end and trusted
server-side annual USD GAAP revenue/parent income. This parser never fetches,
mutates statements, guesses currency, or estimates unreported amounts.
"""
import datetime as dt,re
from decimal import Decimal,InvalidOperation
from q4_exhibit_validation import Tables,expand

TITLE=re.compile(r"\b(?:condensed\s+)?consolidated\s+statements?\s+of\s+(?:operations|earnings|income)\b",re.I)
QUARTER=re.compile(r"\b(?:three months ended|quarter ended|(?:12|13|14|16|17)[ -]weeks?\s+ended)\b",re.I)
ANNUAL=re.compile(r"\b(?:twelve months ended|year ended|(?:52|53)[ -]weeks?\s+ended)\b",re.I)
SCALE=re.compile(r"\bin\s+(millions|thousands)\b",re.I)
FORBID=re.compile(r"non[- ]gaap|adjusted|constant.currency|pro forma",re.I)
PERCENT=re.compile(r"%|\bpercent(?:age)?\b|\bchange\b",re.I)
REV=re.compile(r"^(?:total )?(?:net )?(?:revenues?|sales)(?:\s*\(\d+\))?$",re.I)
PARENT=re.compile(r"^net\s+(?:income|earnings)(?:\s*\(loss\))?\s+attributable\s+to\s+(.+)$",re.I)
PLAIN=re.compile(r"^net (?:income|earnings)(?:\s*\(loss\))?$",re.I)

class ContextTables(Tables):
    def __init__(self):super().__init__();self.between=[];self.contexts=[]
    def handle_data(self,data):
        if not self.depth and data.strip():
            self.between.append(" ".join(data.split()))
            self.between=self.between[-40:]
        super().handle_data(data)
    def handle_starttag(self,tag,attrs):
        if tag=="table" and not self.depth:
            self.contexts.append(" ".join(self.between));self.between=[]
        super().handle_starttag(tag,attrs)

def scalar(text,scale):
    t=text.strip().replace("$","").replace(",","").replace("−","-").strip()
    if t.startswith("(") and t.endswith(")"):t="-"+t[1:-1]
    if not re.fullmatch(r"-?\d+(?:\.\d{1,3})?",t):return None
    try:v=Decimal(t)*scale
    except InvalidOperation:return None
    return int(v) if v==v.to_integral_value() and abs(v)<10**16 else None

def company_tokens(value):
    return [x for x in re.findall(r"[a-z0-9]+",str(value).lower()) if x not in {"inc","corporation","corp","company","co","ltd","limited","plc","the","and"}]

def parent_matches(label,issuer):
    a=company_tokens(label);b=company_tokens(issuer)
    # Require actual registrant name (or its complete shortened prefix), not
    # "common stockholders", unrelated subsidiary or noncontrolling interests.
    return bool(a and b and a==b)

def date_pattern(end):
    long=end.strftime("%B");short=long[:3]
    return re.compile(r"\b(?:"+long+"|"+short+r")\.?\s+"+str(end.day)+r"\s*,?\s*"+str(end.year)+r"\b",re.I)

def direct_reported_financials(raw,quarter_end,issuer_name,annual_expected=None,*,_parsed=None):
    """Return source-reported current fiscal Q4 amounts, only if annual USD
    total values match exactly and title/period/GAAP/parent scope unambiguous."""
    if not isinstance(raw,bytes) or len(raw)>12_000_000 or not isinstance(quarter_end,dt.date):return None
    if annual_expected is not None and (not isinstance(annual_expected,dict) or any(type(annual_expected.get(k)) not in (int,float) for k in ("revenue","netIncome"))):return None
    parser=_parsed
    if parser is None:
        parser=ContextTables()
        try:parser.feed(raw.decode("utf-8",errors="replace"))
        except (UnicodeError,ValueError):return None
    dates=date_pattern(quarter_end);candidates=[];prev_heading=None
    for j,table in enumerate(parser.tables):
        external=parser.contexts[j]
        prevtable=parser.tables[j-1] if j else []
        prevtext=" ".join(v for row in prevtable for v,_ in row if v)
        heading=external
        # Some exhibits put title alone in a small preceding layout table.
        if len(prevtext)<=180 and TITLE.search(prevtext):heading=prevtext+" "+external
        title_match=list(TITLE.finditer(heading))
        if title_match:
            position=title_match[-1].start()
            # Require registrant name immediately before the consolidated
            # statement title, not an unrelated acquired-company statement.
            label_tokens=company_tokens(heading[max(0,position-150):position])
            issuer_tokens=company_tokens(issuer_name)
            if not issuer_tokens or label_tokens[-len(issuer_tokens):]!=issuer_tokens:
                prev_heading=None;continue
            heading=heading[position:]
            if len(heading)>260 or FORBID.search(heading):prev_heading=None;continue
            prev_heading=(j,heading); group=j
        elif prev_heading and prev_heading[0]==j-1 and re.fullmatch(r"\s*\d*\s*",external):
            # Quarter and annual statements immediately follow under same
            # title, separated only by page number. Never inherit indefinitely.
            heading=prev_heading[1];group=prev_heading[0]
        else:continue
        grid=[expand(r) for r in table]
        labels=[next((v for v,_ in row if v.strip()),"") for row in table]
        # Header-only summary or segment tables aren't a complete income
        # statement: require both operating expense/income and tax rows.
        if not any(re.search(r"\boperating (?:income|expenses|loss|expense)\b",v,re.I) for v in labels):continue
        if not any(re.search(r"\b(?:income tax(?:es)?|provision for income taxes)\b",v,re.I) for v in labels):continue
        # Remaining adjusted/reconciliation sections may exist elsewhere in
        # exhibit; this statement must be free of non-GAAP section labels.
        if any(FORBID.search(v) for v in labels):continue
        revenue_rows=[i for i,label in enumerate(labels) if REV.fullmatch(label)]
        # Prefer explicit total revenue row before operating expenses; repeated
        # geography tables after income statement cannot create alternative totals.
        ni_rows=[]
        nci=any(re.search(r"noncontrolling|non.controlling|minority interest",v,re.I) for v in labels)
        for i,label in enumerate(labels):
            p=PARENT.fullmatch(label)
            if p and parent_matches(p.group(1),issuer_name):ni_rows.append(i)
            elif not nci and PLAIN.fullmatch(label):ni_rows.append(i)
        if not revenue_rows or len(ni_rows)!=1:continue
        ni=ni_rows[0]
        revenue_rows=[i for i in revenue_rows if i<ni]
        if not revenue_rows:continue
        # Only the earliest complete statement revenue header before earnings.
        # Multiple plausible revenue rows must agree unless a sole explicit total.
        totals=[i for i in revenue_rows if labels[i].lower().startswith("total ")]
        revenue_rows=totals or revenue_rows
        rows={"revenue":revenue_rows,"netIncome":[ni]}
        before=min(revenue_rows)
        # Unit declaration must be in the statement caption or header, not a
        # footnote/revenue narrative later in the report.
        headers=grid[:before]
        basis=heading+" "+" ".join(v for row in table[:before] for v,_ in row)
        basis=re.sub(r"except number of shares,? which are reflected in (?:millions|thousands)","except shares",basis,flags=re.I)
        if re.search(r"\b(?:CAD|AUD|NZD|HKD|TWD|SGD|EUR|GBP|JPY|CNY|RMB|Canadian dollars|Australian dollars)\b|(?:C|CA|A|NZ|HK|NT)\$",basis,re.I):continue
        scales={m.group(1).lower() for m in SCALE.finditer(basis)}
        if len(scales)!=1:continue
        scale=10**6 if "millions" in scales else 10**3
        # USD annual corroboration is mandatory. Require currency marker inside
        # statement, not percentage-only figures or unbound numerical units.
        if not any("$" in v for row in table[:ni+1] for v,_ in row):continue
        periods={}
        # Require exact matching date/period column, excluding percentages.
        for kind,rx in (("quarter",QUARTER),("annual",ANNUAL)):
            values={}
            for field,indices in rows.items():
                found=set()
                for i in indices:
                    for col,v in enumerate(grid[i]):
                        hdr=" ".join(row[col] for row in headers if col<len(row))
                        if not dates.search(hdr) or not rx.search(hdr) or PERCENT.search(hdr):continue
                        if (kind=="quarter" and ANNUAL.search(hdr)) or (kind=="annual" and QUARTER.search(hdr)):continue
                        amount=scalar(v,scale)
                        if amount is not None:found.add(amount)
                if len(found)==1:values[field]=next(iter(found))
            if len(values)==2:periods[kind]=values
        if periods:candidates.append((j,periods,scale,group))
    quarter=[(j,p["quarter"],scale,group) for j,p,scale,group in candidates if "quarter" in p]
    annual=[(j,p["annual"],scale,group) for j,p,scale,group in candidates if "annual" in p]
    # Same exact fiscal end and statement scale, identical title group. Return
    # BOTH reported FY and Q4 for trusted normalized annual corroboration.
    verified=[(q,a,scale) for j,q,scale,group in quarter for k,a,annual_scale,annual_group in annual
              if abs(j-k)<=1 and annual_scale==scale and group==annual_group]
    if not verified or any(v!=verified[0] for v in verified):return None
    q,a,scale=verified[0]
    if annual_expected is not None and a!={k:annual_expected[k] for k in ("revenue","netIncome")}:return None
    return {**q,"method":"reported_earnings_exhibit","end":quarter_end.isoformat(),
            "annualReported":a,"annualEnd":quarter_end.isoformat(),
            "currency":"USD" if annual_expected is not None else None,
            "currencyBasis":"dollar_statement_scale_confirm_against_USD_annual",
            "scale":scale,"requires_annual_corroboration":annual_expected is None}
