"""Review-only exact TSM issuer evidence. No networking, no API calls, no production fallback."""
import hashlib, io, re, xml.etree.ElementTree as ET
from decimal import Decimal, InvalidOperation
from html.parser import HTMLParser
QURL="https://www.sec.gov/Archives/edgar/data/1046179/000104617926000801/a2026q3consolidatedreport-.htm"
RURL="https://www.sec.gov/Archives/edgar/data/1046179/000104617926000726/a3q26e_withguidancexfinal.htm"
AURL="https://www.sec.gov/Archives/edgar/data/1046179/000162828026025362/tsm-20251231_htm.xml"
I="{http://www.xbrl.org/2003/instance}"
IFRS="{https://xbrl.ifrs.org/taxonomy/2025-03-27/ifrs-full}"
class Text(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True); self.parts=[];self.skip=0
    def handle_starttag(self,tag,attrs):
        if tag in ("script","style","noscript"):self.skip+=1
    def handle_endtag(self,tag):
        if tag in ("script","style","noscript") and self.skip:self.skip-=1
        if tag in ("td","th","tr","p","div","br","table"): self.parts.append(" ")
    def handle_data(self,data):
        if not self.skip:self.parts.append(data)
def text(raw):
    if not isinstance(raw,bytes) or len(raw)>15_000_000 or not raw:return None
    try:
        h=Text();h.feed(raw.decode("utf-8-sig","strict"));h.close()
        return re.sub(r"\s+"," "," ".join(h.parts)).strip()
    except (UnicodeError,ValueError):return None
def sha(raw):return hashlib.sha256(raw).hexdigest()
def only(pat,t):
    m=list(re.finditer(pat,t,re.I))
    if len(m)!=1:return None
    return m[0]
def num(s):
    try:return Decimal(s.replace(",",""))
    except (InvalidOperation,AttributeError):return None
def quarter(qraw,rraw,*,qurl,rurl):
    if (qurl,rurl)!=(QURL,RURL):return None
    q,r=text(qraw),text(rraw)
    if not q or not r:return None
    if not all(re.search(s,q,re.I) for s in (r"Taiwan Semiconductor Manufacturing Company Limited",r"In Thousands of New Taiwan Dollars,? Except Earnings Per Share",r"Taiwan-IFRS Accounting Standards")):return None
    # Require explicit four-column quarter and YTD header before exact revenue
    header=only(r"For the Three Months Ended September 30\s+For the Nine Months Ended September 30\s+2026\s+2025\s+2026\s+2025\s+Amount\s*%\s*Amount\s*%\s*Amount\s*%\s*Amount\s*%\s*NET REVENUE",q)
    if not header:return None
    income=only(r"NET INCOME ATTRIBUTABLE TO\s*:\s*Shareholders of the parent\s*\$?\s*([\d,]+)\s+\d+\s*\$?\s*([\d,]+)",q)
    rev=only(r"NET REVENUE\s*\([^)]*\)\s*\$?\s*([\d,]+)\s+100\s*\$?\s*([\d,]+)\s+100",q)
    eps=only(r"EARNINGS PER SHARE\s*\(NT\$,\s*Note 25\)\s*Basic earnings per share\s*\$?\s*([\d.]+)\s*\$?\s*([\d.]+)\s*\$?\s*([\d.]+)\s*\$?\s*([\d.]+)\s*Diluted earnings per share\s*\$?\s*([\d.]+)\s*\$?\s*([\d.]+)",q)
    ratio=only(r"total issued and outstanding ADSs were\s+([\d,]+)\s+thousand units,?\s+representing\s+([\d,]+)\s+thousand common shares",q)
    if not all([income,rev,eps,ratio]):return None
    iq,ip=map(num,income.groups());rq,rp=map(num,rev.groups());eq,ep=map(num,eps.groups()[4:6]);ads,ordinary=map(num,ratio.groups())
    if not all(v is not None and v>0 for v in [iq,ip,rq,rp,eq,ep,ads,ordinary]) or ordinary!=5*ads:return None
    # Separate issuer release evidence explicitly identifies ticker, actual quarter, native EPS and USD ADR.
    if not re.search(r"TSMC\s*\(TWSE:\s*2330,\s*NYSE:\s*TSM\)",r,re.I):return None
    rel=only(r"consolidated revenue of NT\$([\d,.]+) billion,\s*net income of NT\$([\d,.]+) billion,\s*and diluted earnings per share of NT\$([\d.]+)\s*\(US\$([\d.]+) per ADR unit\)\s*for the third quarter ended September 30,\s*2026",r)
    if not rel:return None
    rr,ri,reps,adr=map(num,rel.groups())
    if None in [rr,ri,reps,adr] or not adr>0 or reps!=eq or abs(rr-rq/1_000_000)>Decimal(".005") or abs(ri-iq/1_000_000)>Decimal(".005"):return None
    return {"status":"review_only_not_merged","ticker":"TSM","currency":"TWD","accountingBasis":"Taiwan-IFRS","security":"ordinary common share","quarterEnd":"2026-09-30","quarterStart":"2026-07-01","revenue":int(rq*1000),"netIncomeAttributableToParent":int(iq*1000),"ordinaryDilutedEps":float(eq),"adrDilutedEps":{"value":float(adr),"currency":"USD","basis":"issuer-reported ADR unit translation","ordinarySharesPerAds":5},"priorSameQuarter":{"revenue":int(rp*1000),"netIncomeAttributableToParent":int(ip*1000),"ordinaryDilutedEps":float(ep)},"sources":[{"url":qurl,"filed":"2026-11-13","sha256":sha(qraw)},{"url":rurl,"filed":"2026-10-15","sha256":sha(rraw)}]}
def annual(raw,*,url):
    if url!=AURL or not isinstance(raw,bytes) or len(raw)>15_000_000 or any(x in raw.upper() for x in (b"<!DOCTYPE",b"<!ENTITY")):return None
    ns={}
    try:
        p=ET.iterparse(io.BytesIO(raw),events=("start-ns","end"))
        for event,n in p:
            if event=="start-ns":ns.setdefault(n[0],set()).add(n[1])
        root=p.root
    except (ET.ParseError,ValueError):return None
    if root.tag!=I+"xbrl":return None
    contexts=set()
    for n in root:
        if n.tag!=I+"context" or len(n)!=2:continue
        e=n.find(I+"entity");p=n.find(I+"period")
        if e is None or p is None or len(e)!=1 or len(p)!=2:continue
        ident=e.find(I+"identifier")
        if ident is None or ident.get("scheme")!="http://www.sec.gov/CIK" or (ident.text or "").lstrip("0")!="1046179":continue
        if p.findtext(I+"startDate")=="2025-01-01" and p.findtext(I+"endDate")=="2025-12-31":contexts.add(n.get("id"))
    def match(q,uri,local):
        a,sep,b=(q or "").strip().partition(":")
        return (ns.get(a)=={uri} and b==local) if sep else (ns.get("")=={uri} and a==local)
    units={}
    for n in root:
        if n.tag!=I+"unit" or len(n)!=1:continue
        u=n[0];kind=None
        if u.tag==I+"measure" and match(u.text,"http://www.xbrl.org/2003/iso4217","TWD"):kind="TWD"
        elif u.tag==I+"divide":
            a=u.find(I+"unitNumerator");b=u.find(I+"unitDenominator")
            if a is not None and b is not None and len(a)==len(b)==1 and match(a[0].text,"http://www.xbrl.org/2003/iso4217","TWD") and match(b[0].text,"http://www.xbrl.org/2003/instance","shares"):kind="TWD/shares"
        if kind:units[n.get("id")]=kind
    tags={"revenue":"RevenueFromContractsWithCustomers","netIncomeAttributableToParent":"ProfitLossAttributableToOwnersOfParent","ordinaryDilutedEps":"DilutedEarningsLossPerShare","grossProfit":"GrossProfit","operatingIncome":"ProfitLossFromOperatingActivities","ocf":"CashFlowsFromUsedInOperatingActivities","capex":"PurchaseOfPropertyPlantAndEquipmentClassifiedAsInvestingActivities"}
    fields={}
    for field,tag in tags.items():
        target="TWD/shares" if field=="ordinaryDilutedEps" else "TWD"
        vals={num(n.text) for n in root if n.tag==IFRS+tag and n.get("contextRef") in contexts and units.get(n.get("unitRef"))==target and n.text}
        if len(vals)!=1 or None in vals:return None
        v=next(iter(vals))
        if not v.is_finite() or abs(v)>Decimal("1e16"):return None
        fields[field]=float(v) if target=="TWD/shares" else int(v)
    return {"status":"review_only_not_merged","ticker":"TSM","periodEnd":"2025-12-31","periodStart":"2025-01-01","accountingBasis":"IASB IFRS (20-F)","currency":"TWD","security":"ordinary common share","fields":fields,"source":{"url":url,"sha256":sha(raw)}}
# Exact reviewed supplemental earnings releases. Historical evidence only.
RELEASES={
"Q4-2025.htm":("fourth","December 31, 2025","2025-12-31","2026-01-15","https://www.sec.gov/Archives/edgar/data/1046179/000104617926000008/a4q25e_withguidancexfinal.htm"),
"Q1-2026.htm":("first","March 31, 2026","2026-03-31","2026-04-16","https://www.sec.gov/Archives/edgar/data/1046179/000104617926000199/a1q26e_withguidancexfinal.htm"),
"Q2-2026.htm":("second","June 30, 2026","2026-06-30","2026-07-16","https://www.sec.gov/Archives/edgar/data/1046179/000104617926000451/a2q26e_withguidancexfinal.htm"),
"Q3-2026.htm":("third","September 30, 2026","2026-09-30","2026-10-15",RURL)}
RATIOURL="https://www.sec.gov/Archives/edgar/data/1046179/000162828026025362/exhibit21.htm"
BASISURL="https://www.sec.gov/Archives/edgar/data/1046179/000104617926000201/tsm_20260416.htm"
def release_evidence(raw,*,name,url,ratio_raw,ratio_url):
    v=RELEASES.get(name)
    if not v or url!=v[4] or ratio_url!=RATIOURL:return None
    t,ratio=text(raw),text(ratio_raw)
    if not t or not ratio or "All figures were prepared in accordance with TIFRS on a consolidated basis." not in t:return None
    if not re.search(r"American Depositary Shares, each representing five\s*\(5\)\s*Common Shares TSM The New York Stock Exchange",ratio):return None
    if not re.search(r"TSMC\s*\(TWSE:\s*2330,\s*NYSE:\s*TSM\)",t,re.I):return None
    m=only(r"diluted earnings per share of NT\$([\d.]+)\s*\(US\$([\d.]+) per ADR unit\)\s*for the "+v[0]+r" quarter ended "+re.escape(v[1]),t)
    if not m:return None
    native,adr=map(num,m.groups())
    if not native or not adr or not(native>0 and adr>0):return None
    return {"periodEnd":v[2],"filed":v[3],"accountingBasis":"Taiwan-IFRS","ordinaryEpsTWD":float(native),"reportedAdrEpsUSD":float(adr),"ordinarySharesPerAds":5,"source":{"url":url,"sha256":sha(raw)},"ratioSource":{"url":ratio_url,"sha256":sha(ratio_raw)}}
