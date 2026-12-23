"""Optional consolidated balance-sheet debt evidence from existing SEC filing
instance and label linkbase; no fetches, no ticker-specific values."""
import datetime as dt
import hashlib,io,re,xml.etree.ElementTree as ET
from decimal import Decimal,InvalidOperation
from urllib.parse import urlsplit

I="{http://www.xbrl.org/2003/instance}"
L="{http://www.xbrl.org/2003/linkbase}"
X="{http://www.w3.org/1999/xlink}"
LANG="{http://www.w3.org/XML/1998/namespace}lang"
ACC=re.compile(r"^\d{10}-\d{2}-\d{6}$")
_PAIR_BYTES=rb"(?:LongTermDebtAndFinanceLeases|DebtAndFinanceLeases|LongTermDebtAndCapitalLeaseObligations)"
_PAIR_CURRENT=re.compile(_PAIR_BYTES+rb"Current\b",re.I)
_PAIR_NONCURRENT=re.compile(_PAIR_BYTES+rb"Noncurrent\b",re.I)
PAIR=re.compile(r"^(?:LongTermDebtAndFinanceLeases|DebtAndFinanceLeases|LongTermDebtAndCapitalLeaseObligations)(Current|Noncurrent)$",re.I)
# Strict label semantics. Standard/terse/documentation may vary in word order.
# Exclude total liabilities, undrawn credit, securities held, and fair values.
CURRENT=re.compile(r"^(?:(?:current portion of (?:long[- ]term )?debt and (?:finance|capital) leases?)|(?:(?:long[- ]term )?debt and (?:finance|capital) leases?[, ]+current))$",re.I)
NONCURRENT=re.compile(r"^(?:(?:(?:long[- ]term )?debt and (?:finance|capital) leases?[, ]+(?:noncurrent|non-current|net of current portion))|(?:long[- ]term portion of debt and (?:finance|capital) leases?))$",re.I)

def _validate_raw(raw):
    if not isinstance(raw,bytes) or len(raw)>12_000_000:raise ValueError("Unsafe SEC XML")
    upper=raw.upper()
    if b"<!DOCTYPE" in upper or b"<!ENTITY" in upper:raise ValueError("Unsafe SEC XML")

def parsed(raw):
    _validate_raw(raw)
    ns={}
    parser=ET.iterparse(io.BytesIO(raw),events=("start-ns","end"))
    for ev,obj in parser:
        if ev=="start-ns":
            prefix,uri=obj;ns.setdefault(prefix,set()).add(uri)
    if parser.root is None:raise ValueError("Missing root")
    return parser.root,ns

def official_path(url,cik,accession,suffix):
    if not isinstance(url,str):return False
    u=urlsplit(url);prefix=f"/Archives/edgar/data/{cik}/{accession.replace('-','')}/"
    if u.scheme!="https" or u.netloc!="www.sec.gov" or u.query or u.fragment or not u.path.startswith(prefix):return False
    return bool(re.fullmatch(r"[A-Za-z0-9_.-]+"+re.escape(suffix),u.path[len(prefix):]))

def label_evidence(raw,namespace_map,*,_root=None):
    if _root is None:root,_=parsed(raw)
    else:
        _validate_raw(raw)
        root=_root
    out={}
    for link in root.iter(L+"labelLink"):
        loc={n.get(X+"label"):n.get(X+"href","").rsplit("#",1)[-1] for n in link if n.tag==L+"loc"}
        labels={}
        for n in link:
            if n.tag!=L+"label" or n.get(LANG,"").lower() not in ("en","en-us"):continue
            role=n.get(X+"role","").rsplit("/",1)[-1]
            if role not in ("label","terseLabel","documentation","totalLabel"):continue
            value=" ".join("".join(n.itertext()).split()).rstrip(".")
            labels.setdefault(n.get(X+"label"),[]).append(value)
        for n in link:
            if n.tag!=L+"labelArc":continue
            locid=loc.get(n.get(X+"from"),"")
            prefix,sep,local=locid.partition("_")
            uris=namespace_map.get(prefix,set())
            if not sep or len(uris)!=1 or not PAIR.fullmatch(local):continue
            out.setdefault((next(iter(uris)),local),set()).update(labels.get(n.get(X+"to"),[]))
    return out

def extract_financial_health_evidence(instance,labels,*,cik,end,accession,filed,instance_url,labels_url,
                                      _parsed_instance=None,_label_root=None):
    """Returns one independently supported debt and finance leases total, or None.
    Does not overwrite CompanyFacts, derive liquidity from deposits, or claim
    pure debt excluding finance leases. Must use same consolidated balance date."""
    if type(cik) is not int or cik<=0 or not isinstance(accession,str) or not ACC.fullmatch(accession):return None
    if not official_path(instance_url,cik,accession,"_htm.xml") or not official_path(labels_url,cik,accession,"_lab.xml"):return None
    # Avoid an additional XML/label parse on most issuers. Only a necessary
    # byte-level concept-name presence check; validated contexts and labels
    # still gate every result. No reported fact is accepted at this stage.
    if not isinstance(instance,bytes) or len(instance)>12_000_000 or not _PAIR_CURRENT.search(instance) or not _PAIR_NONCURRENT.search(instance):return None
    try:
        period=dt.date.fromisoformat(end);filing=dt.date.fromisoformat(filed)
        if period>filing:return None
        if _parsed_instance is None:root,ns=parsed(instance)
        else:
            # Caller owns roots parsed from these exact raw documents in the
            # same filing request. No process cache or changed size guard.
            _validate_raw(instance)
            root,ns=_parsed_instance
        labelmap=label_evidence(labels,ns,_root=_label_root)
    except (TypeError,ValueError,ET.ParseError):return None
    if root.tag!=I+"xbrl":return None
    contexts=set();units=set()
    for e in root:
        if e.tag==I+"context":
            entity=e.find(I+"entity");p=e.find(I+"period")
            if entity is None or p is None or len(e)!=2 or len(entity)!=1 or len(p)!=1:continue
            ident=entity[0]
            if ident.tag!=I+"identifier" or ident.get("scheme")!="http://www.sec.gov/CIK":continue
            if not (ident.text or "").strip().isdecimal() or int(ident.text)!=cik:continue
            if p.findtext(I+"instant")==end:contexts.add(e.get("id"))
        elif e.tag==I+"unit" and len(e)==1 and e[0].tag==I+"measure":
            prefix,sep,name=(e[0].text or "").partition(":")
            if sep and name=="USD" and ns.get(prefix)=={"http://www.xbrl.org/2003/iso4217"}: units.add(e.get("id"))
    by_pair={};standard={}
    for e in root:
        if e.get("contextRef") not in contexts or e.get("unitRef") not in units or not e.text:continue
        if not e.tag.startswith("{") or "}" not in e.tag:continue
        uri,tag=e.tag[1:].split("}",1)
        if uri.startswith("http://fasb.org/us-gaap/") and tag in ("CashAndCashEquivalentsAtCarryingValue","StockholdersEquity"):
            try:sv=Decimal(e.text.strip())
            except InvalidOperation:continue
            if sv.is_finite() and sv==sv.to_integral_value():
                standard.setdefault(tag,set()).add((int(sv),e.get("decimals")))
        m=PAIR.fullmatch(tag)
        if not m:continue
        side=m.group(1).lower();pattern=CURRENT if side=="current" else NONCURRENT
        semantic=sorted(v for v in labelmap.get((uri,tag),set()) if pattern.fullmatch(v))
        if not semantic:continue
        try:value=Decimal(e.text.strip())
        except InvalidOperation:continue
        if not value.is_finite() or value<0 or value!=value.to_integral_value():continue
        key=(uri,tag[:m.start(1)])
        by_pair.setdefault(key,{}).setdefault(side,set()).add((tag,int(value),e.get("decimals"),semantic[0]))
    matched=[]
    for pair,side in by_pair.items():
        a=side.get("current",set());b=side.get("noncurrent",set())
        if len(a)!=1 or len(b)!=1:continue
        current=next(iter(a));noncurrent=next(iter(b))
        matched.append((pair,current,noncurrent))
    # Do not prefer one of multiple conflicting issuer concepts.
    if len(matched)!=1:return None
    pair,a,b=matched[0]
    debt=a[1]+b[1]
    def standard_fact(tag):
        rows=standard.get(tag,set())
        if len(rows)!=1:return None
        value,decimals=next(iter(rows))
        return {"tag":tag,"value":value,"decimals":decimals,"end":end,"accession":accession,"unit":"USD"}
    cash=standard_fact("CashAndCashEquivalentsAtCarryingValue")
    equity=standard_fact("StockholdersEquity")
    return {"reportedDebt":debt,"debt":debt,"currency":"USD","end":end,"filed":filed,"accession":accession,
            "debtBasis":"reported current + noncurrent debt and finance leases (consolidated balance sheet)",
            "basis":"reported current + noncurrent debt and finance leases (consolidated balance sheet)",
            "reportedCash":cash,"reportedEquity":equity,
            "calculatedNetCash":cash["value"]-debt if cash and cash["value"]>=0 else None,
            "calculatedDebtEquity":debt/equity["value"] if equity and equity["value"]>0 else None,
            "method":"sum_of_exact_reported_consolidated_balance_sheet_components",
            "components":[{"kind":kind,"tag":item[0],"namespace":pair[0],"value":item[1],"decimals":item[2],"officialLabel":item[3]}
                          for kind,item in (("current",a),("noncurrent",b))],
            "source":{"instanceUrl":instance_url,"instanceSha256":hashlib.sha256(instance).hexdigest(),
                      "labelsUrl":labels_url,"labelsSha256":hashlib.sha256(labels).hexdigest()}}
