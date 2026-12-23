"""Review-only proof for common class A/B/C etc, with explicit same-class
reported diluted EPS table + registered title + annual tagged corroboration.
No production route or request. Deliberately does not infer unlabeled class.
"""
import datetime as dt, hashlib, io, re, xml.etree.ElementTree as ET
from decimal import Decimal
from q4_exhibit_validation import Tables,expand,parse_number
from reported_q4_eps import match_primary_cik,latest_annual,amendment_warnings,relevant_earnings
from exhibit_discovery import official_exhibit_url
from beneficial_extract import _title_key,registered_security_scope
from tsm_evidence_review import text
I="{http://www.xbrl.org/2003/instance}"
def proof(*,primary,exhibit,instance,submissions,cik,ticker,end,prior,asof,primary_name,accession,instance_url,exhibit_url):
    if any(not isinstance(b,bytes) or len(b)>12_000_000 for b in (primary,exhibit,instance)):return None
    if not match_primary_cik(primary,cik) or official_exhibit_url(primary,cik,accession,primary_name)!=exhibit_url:return None
    annual=latest_annual(submissions,cik,asof)
    if not annual or annual[0]!=end or not instance_url.startswith(f"https://www.sec.gov/Archives/edgar/data/{cik}/{annual[2].replace('-','')}/"):return None
    eligible=relevant_earnings(submissions,annual,asof)
    if accession not in {r[2] for r in eligible} or any(amendment_warnings(submissions,annual,eligible,asof)):return None
    rec=submissions["filings"]["recent"]
    prev={d for f,r,d in zip(rec["form"],rec["reportDate"],rec["filingDate"]) if f=="10-K" and r==prior.isoformat() and d<=asof.isoformat()}
    if not prev or not 350<=(end-prior).days<=380:return None
    if b"<!ENTITY" in instance.upper() or b"<!DOCTYPE" in instance.upper():return None
    ns={}
    try:
        p=ET.iterparse(io.BytesIO(instance),events=("start-ns","end"))
        for e,n in p:
            if e=="start-ns":ns.setdefault(n[0],set()).add(n[1])
        root=p.root
    except (ValueError,ET.ParseError):return None
    scope=registered_security_scope(root,issuer_cik=cik,ticker=ticker,source_url=instance_url,filed=annual[1].isoformat(),report_date=end.isoformat())
    if not scope:return None
    key=_title_key(scope["registeredTitle"])
    klass=re.fullmatch(r"class ([a-z]) common stock",key or "")
    if not klass:return None
    letter=klass[1].upper()
    if sum(_title_key(r["title"])==key for r in scope["listedTitles"])!=1:return None
    # Explicit issuer statement that generic EPS references are the selected fully diluted common class.
    t=text(exhibit)
    if not t or not re.search(r"All references to earnings per share assume fully diluted class "+letter+r" share count\.",t,re.I):return None
    p=Tables()
    try:p.feed(exhibit.decode("utf-8-sig","strict"))
    except (UnicodeError,ValueError):return None
    found=[]
    for tab in p.tables:
        for i,row in enumerate(tab):
            lab=next((v for v,_ in row if v),"").lower()
            if lab!="diluted earnings per share":continue
            # Only a contiguous class-specific block; no heuristic nearest row.
            for j in range(i+1,len(tab)):
                label=next((v for v,_ in tab[j] if v),"")
                if not re.match(r"Class [A-Z](?:-\d+)? common stock(?:\(\d+\))?$",label,re.I):break
                if _title_key(label)!=key:continue
                vals={}
                for col,v in enumerate(expand(tab[j])):
                    val=parse_number(v)
                    if val is None:continue
                    h=" ".join(expand(r)[col] for r in tab[:min(i,5)] if col<len(expand(r)))
                    for d in (end,prior):
                        for typ,phrase in (("Q","Three Months Ended"),("FY","Twelve Months Ended")):
                            if re.search(re.escape(phrase+" "+d.strftime("%B")+" "+str(d.day))+r",?\s+"+str(d.year)+r"\b",h,re.I):
                                vals.setdefault((typ,d),set()).add(val)
                if set(vals)!={(typ,d) for typ in ("Q","FY") for d in (end,prior)} or any(len(v)!=1 for v in vals.values()):continue
                found.append({k:next(iter(v)) for k,v in vals.items()})
    if len(found)!=1:return None
    values=found[0]
    # Explicit same release GAAP vs adjusted reconciliation corroboration for both dates.
    for d in (end,prior):
        pools=[]
        for tab in p.tables:
            for j,row in enumerate(tab):
                if not row or next((v for v,_ in row if v),"")!="GAAP":continue
                for col,cell in enumerate(expand(row)):
                    v=parse_number(cell)
                    if v is None:continue
                    header=" ".join(expand(r)[col] for r in tab[:j] if col<len(expand(r)))
                    if re.search(re.escape("Three Months Ended "+d.strftime("%B")+" "+str(d.day))+r",?\s+"+str(d.year)+r"\b",header,re.I) and re.search(r"Diluted\s*Earnings Per Share",header,re.I):
                        pools.append(v)
        if set(pools)!={values[("Q",d)]}:return None
    # Same security class IAS US-GAAP annual diluted EPS dimension and USD/share.
    gaaps={v for urls in ns.values() for v in urls if v.startswith("http://fasb.org/us-gaap/")}
    if len(gaaps)!=1:return None
    gaap=next(iter(gaaps))
    def qname(q,u,k):
        a,sep,b=(q or "").strip().partition(":")
        return bool(sep and ns.get(a)=={u} and b==k) or (not sep and ns.get("")=={u} and a==k)
    C={}
    for node in root:
        if node.tag!=I+"context":continue
        e=node.find(I+"entity");p=node.find(I+"period")
        if e is None or p is None or len(node)!=2 or len(e)!=2 or len(p)!=2:continue
        ident=e.find(I+"identifier");seg=e.find(I+"segment")
        if ident is None or ident.get("scheme")!="http://www.sec.gov/CIK" or (ident.text or "").lstrip("0")!=str(cik) or seg is None or len(seg)!=1:continue
        m=seg[0]
        if m.tag!="{http://xbrl.org/2006/xbrldi}explicitMember" or not qname(m.get("dimension"),gaap,"StatementClassOfStockAxis") or not qname(m.text,gaap,"CommonClass"+letter+"Member"):continue
        for d in (end,prior):
            if p.findtext(I+"endDate")==d.isoformat():
                try:span=(d-dt.date.fromisoformat(p.findtext(I+"startDate"))).days+1
                except (ValueError,TypeError):continue
                if 350<=span<=380:C[node.get("id")]=d
    units=set()
    for node in root:
        if node.tag!=I+"unit" or len(node)!=1 or node[0].tag!=I+"divide":continue
        n=node[0].find(I+"unitNumerator");d=node[0].find(I+"unitDenominator")
        if n is not None and d is not None and len(n)==len(d)==1 and qname(n[0].text,"http://www.xbrl.org/2003/iso4217","USD") and qname(d[0].text,"http://www.xbrl.org/2003/instance","shares"):units.add(node.get("id"))
    for d in (end,prior):
        v={parse_number(n.text or "") for n in root if n.tag=="{"+gaap+"}EarningsPerShareDiluted" and C.get(n.get("contextRef"))==d and n.get("unitRef") in units}
        if v!={values[("FY",d)]}:return None
    return {"status":"review_only_not_merged","ticker":ticker,"issuerCik":cik,"selectedTitle":scope["registeredTitle"],"currency":"USD/share","basis":"reported GAAP diluted EPS for selected Class "+letter+" common stock","current":{"end":end.isoformat(),"eps":values[("Q",end)],"annualCrossCheck":values[("FY",end)]},"prior":{"end":prior.isoformat(),"eps":values[("Q",prior)],"annualCrossCheck":values[("FY",prior)]},"source":exhibit_url,"registeredTitleSource":instance_url,"sha256":{"primary":hashlib.sha256(primary).hexdigest(),"exhibit":hashlib.sha256(exhibit).hexdigest(),"instance":hashlib.sha256(instance).hexdigest()}}
