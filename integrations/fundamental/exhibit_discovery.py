"""Review-only bounded SEC Item 2.02 earnings exhibit discovery.
No network, no ticker-specific filename rules, no arbitrary hyperlinks."""
from html.parser import HTMLParser
from urllib.parse import urljoin,urlsplit
import datetime as dt,re

ACC=re.compile(r"^\d{10}-\d{2}-\d{6}$")
NAME=re.compile(r"^[A-Za-z0-9_.-]+$")
class Anchors(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True);self.href=None;self.buf=[];self.links=[]
        self.row=None;self.cell=None;self.rows=[];self.rowlinks=[];self.blocks=[];self.block_stack=[]
    def handle_starttag(self,t,a):
        if t in ("div","p","li"):self.block_stack.append((t,[],[]))
        if t=="tr":self.row=[];self.rowlinks=[]
        if t in ("td","th") and self.row is not None:self.cell=[]
        if t=="a":
            attrs=dict(a);self.href=attrs.get("href");self.buf=[]
    def handle_data(self,d):
        if self.href:self.buf.append(d)
        if self.cell is not None:self.cell.append(d)
        if self.block_stack:self.block_stack[-1][1].append(d)
    def handle_endtag(self,t):
        if t=="a" and self.href:
            pair=(self.href," ".join(" ".join(self.buf).split()))
            self.links.append(pair)
            if self.row is not None:self.rowlinks.append(pair)
            if self.block_stack:self.block_stack[-1][2].append(pair)
            self.href=None;self.buf=[]
        if self.block_stack and self.block_stack[-1][0]==t:
            tag,parts,links=self.block_stack.pop();self.blocks.append((" ".join(" ".join(parts).split()),links))
        if t in ("td","th") and self.row is not None and self.cell is not None:
            self.row.append(" ".join(" ".join(self.cell).split()));self.cell=None
        if t=="tr" and self.row is not None:
            self.rows.append((self.row,self.rowlinks));self.row=None;self.cell=None;self.rowlinks=[]

class _PrimaryAnchors:
    """Private same-request parse; never persisted or accepted from request data."""
    __slots__=("raw","parser","strict")
    def __init__(self,raw,parser,strict):
        self.raw=raw;self.parser=parser;self.strict=strict

def parse_primary_anchors(raw,*,strict=False,_parsed=None,limit=15_000_000):
    if not isinstance(raw,bytes) or len(raw)>limit:return None
    if isinstance(_parsed,_PrimaryAnchors) and _parsed.raw is raw:
        return _parsed if not strict or _parsed.strict else None
    try:
        try:
            text=raw.decode("utf-8","strict");valid=True
        except UnicodeError:
            if strict:return None
            text=raw.decode("utf-8",errors="replace");valid=False
        p=Anchors();p.feed(text)
    except (UnicodeError,ValueError):return None
    return _PrimaryAnchors(raw,p,valid)

def official_exhibit_url(raw,cik,accession,primary,*,_parsed=None):
    if not isinstance(raw,bytes) or len(raw)>15_000_000 or not ACC.fullmatch(accession) or not NAME.fullmatch(primary):return None
    shared=parse_primary_anchors(raw,_parsed=_parsed)
    if shared is None:return None
    base=f"https://www.sec.gov/Archives/edgar/data/{cik}/{accession.replace('-','')}/"
    p=shared.parser
    found=set()
    selected=[]
    for cells,links in p.rows:
        first=next((v.strip() for v in cells if v.strip()),"")
        if re.fullmatch(r"(?:exhibit\s*)?99[.]1",first,re.I):
            selected.extend((href,"99.1") for href,_ in links)
    for label,links in p.blocks:
        # Non-tabular exhibit indexes may place the number in a sibling span.
        # Require an exact leading 99.1 label and a single local anchor, never
        # inherit a number from a containing block or choose between links.
        if len(links)==1 and re.match(r"^(?:exhibit\s*)?99[.]1[.]?(?:\s+|$)",label,re.I):
            selected.append((links[0][0],"99.1"))
    for link,caption in selected+p.links:
        text=caption.strip()
        # Number must be explicit, not arbitrary "click here" URL. Many SEC
        # filings link 99.1 by document-description text; deliberately withhold
        # if no exact exhibit number is visible in anchor caption.
        if not re.fullmatch(r"(?:exhibit\s*)?99[.]1(?:\s*[-–—:]?\s*(?:press release|earnings release|financial results|quarterly results|shareholder letter).*)?",text,re.I):
            continue
        url=urljoin(base+primary,link);parts=urlsplit(url)
        if parts.scheme!="https" or parts.netloc!="www.sec.gov" or parts.query or parts.fragment:continue
        prefix=f"/Archives/edgar/data/{cik}/{accession.replace('-','')}/"
        if not parts.path.startswith(prefix):continue
        name=parts.path[len(prefix):]
        if not NAME.fullmatch(name) or name in (".","..",primary) or not name.lower().endswith((".htm",".html")):continue
        found.add(url)
    return next(iter(found)) if len(found)==1 else None

def candidates(submissions,cik,year_end,asof):
    if str(submissions.get("cik","")).lstrip("0")!=str(cik):return []
    rec=submissions.get("filings",{}).get("recent",{})
    out=[]
    for form,acc,filed,doc,items in zip(*(rec.get(k,[]) for k in ("form","accessionNumber","filingDate","primaryDocument","items"))):
        if form not in ("8-K","8-K/A") or not isinstance(acc,str) or not ACC.fullmatch(acc) or not isinstance(doc,str) or not NAME.fullmatch(doc):continue
        if not isinstance(items,str) or "2.02" not in {x.strip() for x in items.split(",")}:continue
        try:d=dt.date.fromisoformat(filed)
        except (ValueError,TypeError):continue
        if 0<(d-year_end).days<=120 and d<=asof:out.append({"form":form,"accession":acc,"filed":filed,"primary":doc})
    return sorted(out,key=lambda x:(x["filed"],x["accession"]))[:2]
