"""Review-only supplementary exact direct quarter proof from already captured
official US-GAAP filing instance. Not a production fallback. No networking.
Never joins/overlays stale quarterly rows or computes TTM."""
import datetime as dt,hashlib,io,re,xml.etree.ElementTree as ET
from decimal import Decimal,InvalidOperation
I="{http://www.xbrl.org/2003/instance}"
ISO="http://www.xbrl.org/2003/iso4217";XBRL="http://www.xbrl.org/2003/instance"
ACC=re.compile(r"^\d{10}-\d{2}-\d{6}$")
def extract(raw,*,cik,report_end,filed,accession,source_url,sic):
    if type(cik) is not int or not ACC.fullmatch(accession) or not isinstance(raw,bytes) or len(raw)>12_000_000 or b"<!ENTITY" in raw.upper() or b"<!DOCTYPE" in raw.upper():return None
    prefix=f"https://www.sec.gov/Archives/edgar/data/{cik}/{accession.replace('-','')}/"
    if not isinstance(source_url,str) or not source_url.startswith(prefix) or not re.fullmatch(r"[A-Za-z0-9_.-]+_htm\.xml",source_url[len(prefix):]):return None
    try:
        end=dt.date.fromisoformat(report_end);filing=dt.date.fromisoformat(filed)
        if end>filing:return None
        namespaces={}
        parser=ET.iterparse(io.BytesIO(raw),events=("start-ns","end"))
        for ev,item in parser:
            if ev=="start-ns":
                p,uri=item;namespaces.setdefault(p,set()).add(uri)
        root=parser.root
    except (AttributeError,TypeError,ValueError,ET.ParseError):return None
    if root is None or root.tag!=I+"xbrl":return None
    def qname(text,ns,local):
        p,sep,n=str(text).partition(":")
        if not sep:return p==local and namespaces.get("")=={ns}
        return bool(sep) and n==local and namespaces.get(p)=={ns}
    contexts={};units={}
    for node in root:
        if node.tag==I+"context":
            en=node.find(I+"entity");pe=node.find(I+"period")
            # Exact dimensionless parent entity, not partnership/subsidiary.
            if en is None or pe is None or len(node)!=2 or len(en)!=1 or len(pe)!=2:continue
            ident=en[0]
            if ident.tag!=I+"identifier" or ident.get("scheme")!="http://www.sec.gov/CIK" or not str(ident.text).strip().isdecimal() or int(ident.text)!=cik:continue
            a=pe.findtext(I+"startDate");b=pe.findtext(I+"endDate")
            if b!=report_end:continue
            try:days=(end-dt.date.fromisoformat(a)).days+1
            except (TypeError,ValueError):continue
            if not 70<=days<=125:continue
            cid=node.get("id")
            if cid in contexts and contexts[cid]!=a:return None
            contexts[cid]=a
        if node.tag==I+"unit" and len(node)==1:
            elem=node[0];value=None
            if elem.tag==I+"measure" and qname(elem.text,ISO,"USD"):value="USD"
            elif elem.tag==I+"divide":
                num=elem.find(I+"unitNumerator");den=elem.find(I+"unitDenominator")
                if num is not None and den is not None and len(num)==len(den)==1 and num[0].tag==den[0].tag==I+"measure" and qname(num[0].text,ISO,"USD") and qname(den[0].text,XBRL,"shares"):value="USD/shares"
            if value:
                uid=node.get("id")
                if uid in units and units[uid]!=value:return None
                units[uid]=value
    # Conservative direct totals; utility-specific GAAP consolidated operating
    # revenue is allowed only within electric/gas/sanitary services SIC 49.
    revenue_tags={"Revenues"}
    if str(sic).startswith("49"):revenue_tags.add("RegulatedAndUnregulatedOperatingRevenue")
    tags={"revenue":revenue_tags,"netIncome":{"NetIncomeLoss"},"dilutedEps":{"EarningsPerShareDiluted"}}
    matches={}
    for node in root:
        if not node.tag.startswith("{http://fasb.org/us-gaap/") or not node.text:continue
        tag=node.tag.split("}",1)[1];start=contexts.get(node.get("contextRef"));unit=units.get(node.get("unitRef"))
        if not start or not unit:continue
        for field,allowed in tags.items():
            if tag not in allowed or unit!=("USD/shares" if field=="dilutedEps" else "USD"):continue
            try:value=Decimal(node.text.strip())
            except InvalidOperation:continue
            if not value.is_finite() or abs(value)>Decimal("1e30"):continue
            matches.setdefault((field,start),set()).add((tag,value,unit,node.get("decimals")))
    starts={start for field,start in matches}
    # Require one common direct quarter, exact all requested headline fields.
    if len(starts)!=1:return None
    start=next(iter(starts));fields={}
    for field in tags:
        rows=matches.get((field,start),set())
        vals={r[1] for r in rows}
        if len(vals)!=1:return None
        tag,val,unit,precision=sorted(rows,key=lambda r:(r[0],str(r[3])))[0]
        fields[field]={"value":int(val) if val==val.to_integral_value() else float(val),"tag":tag,"unit":unit,"decimals":precision}
    return {"method":"exact_consolidated_latest_filing_quarter","status":"supplemental_not_merged","start":start,"end":report_end,"filed":filed,"accession":accession,"source":source_url,"sourceSHA256":hashlib.sha256(raw).hexdigest(),"fields":fields}
