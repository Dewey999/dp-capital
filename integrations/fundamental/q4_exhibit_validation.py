"""Review-only parser for official earnings exhibits. No network and no hardcoded
reported values. A strict direct tagged (if available) value can feed validator;
ambiguous HTML table layouts are withheld and require human verification.
Not a production fallback."""
from html.parser import HTMLParser
from datetime import date
from decimal import Decimal,InvalidOperation
import re
from typing import Optional

class Tables(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.depth=0; self.table=None; self.row=None; self.cell=None; self.span=1; self.tables=[]
    def handle_starttag(self,tag,attrs):
        if tag=="table":
            self.depth+=1
            if self.depth==1: self.table=[]
        if self.depth!=1: return
        if tag=="tr": self.row=[]
        elif tag in ("td","th") and self.row is not None:
            self.cell=[]; a=dict(attrs)
            try:self.span=max(1,min(64,int(a.get("colspan","1"))))
            except ValueError:self.span=1
        elif tag=="br" and self.cell is not None:self.cell.append(" ")
    def handle_data(self,data):
        if self.depth==1 and self.cell is not None:self.cell.append(data)
    def handle_endtag(self,tag):
        if tag=="table":
            if self.depth==1 and self.table is not None:
                self.tables.append(self.table);self.table=None;self.row=None;self.cell=None
            self.depth=max(0,self.depth-1);return
        if self.depth!=1:return
        if tag in ("td","th") and self.cell is not None:
            value=" ".join("".join(self.cell).split())
            self.row.append((value,self.span));self.cell=None
        elif tag=="tr" and self.row is not None:
            if self.row:self.table.append(self.row)
            self.row=None

def parse_number(text):
    s=text.strip().replace("$","").replace(",","").replace("−","-").strip()
    if s.startswith("(") and s.endswith(")"): s="-"+s[1:-1].strip()
    if not re.fullmatch(r"-?\d+\.\d{2,4}",s):return None
    try:v=Decimal(s)
    except InvalidOperation:return None
    return float(v) if v.is_finite() and abs(v)<=10000 else None

def expand(row):
    return [value for value,span in row for _ in range(span)]

def classify(label,allow_common_share=False):
    label=" ".join(label.lower().split())
    if "non-gaap" in label or "adjusted" in label:return "no"
    if "diluted" in label and ("per share" in label or "eps" in label or allow_common_share and bool(re.search(r"\bper common share\b",label))):
        return "yes" if "gaap" in label or "net income" in label or "earnings per share" in label else "maybe"
    return "no"

def direct_table_eps(raw,quarter_end,*,_parsed=None,annual=False,allow_common_share=False):
    """Only direct unambiguous matches: column identifies explicit quarter date
    (not annual), row explicit GAAP diluted EPS or direct net income per share.
    No subtraction. If multiple values conflict or grid is ambiguous, return None."""
    if len(raw)>12_000_000:return None
    parser=_parsed
    if parser is None:
        parser=Tables()
        try:parser.feed(raw.decode("utf-8",errors="replace"))
        except (UnicodeError,ValueError):return None
    month=quarter_end.strftime("%B").lower()
    month_short=month[:3]
    date_parts=(month,str(quarter_end.day),str(quarter_end.year))
    date_rx=re.compile(r"\b(?:"+re.escape(month)+r"|"+re.escape(month_short)+r")\.?\s+"+str(quarter_end.day)+r"\s*,?\s*"+str(quarter_end.year)+r"\b",re.I)
    quarter_rx=re.compile(r"\b(?:three months ended|quarter ended|fourth quarter|q4|(?:12|13|14|16|17)[ -]weeks?\s+ended)\b",re.I)
    candidates=[]
    for tab in parser.tables:
        grid=[expand(r) for r in tab]
        for i,row in enumerate(tab):
            label=next((value for value,_ in row if value.strip()),"")
            category=classify(label,allow_common_share)
            if label.strip().lower()=="diluted":
                # Common GAAP consolidated statement layout: "net income per
                # share" parent, followed by basic and diluted rows.
                parent_labels=[next((v for v,_ in r if v.strip()),"").lower() for r in tab[max(0,i-3):i]]
                if any(re.fullmatch(r"(?:net income|earnings|net income \(loss\)) per (?:common )?share:?",v) for v in parent_labels):
                    category="yes"
            if category=="no" and label.strip().lower()=="gaap":
                prev=" ".join(x for x,_ in tab[i-1]) if i else ""
                if classify(prev,allow_common_share)=="yes":category="yes"
            if category!="yes":continue
            explicit_gaap=bool(re.search(r"(?<!non-)\bgaap\b",label,re.I))
            if not explicit_gaap and any(re.fullmatch(r"non[- ]gaap(?:\s+financial\s+results)?",v.strip(),re.I)
                                         for prior in tab[:i] for v,_ in prior):
                continue
            headers=grid[:i]
            if not headers:continue
            expanded=expand(row)
            values=[]
            for col,val in enumerate(expanded):
                value=parse_number(val)
                if value is None:continue
                # Headers at same expanded cell positions, including multirow
                # colspans, must contain exact calendar quarter-end AND quarter label.
                evidence=" ".join(h[col] for h in headers if col<len(h))
                if allow_common_share:
                    # Explicit annual period header may concatenate its month
                    # when adjacent inline text nodes lack a whitespace token.
                    evidence=re.sub(r"\b(years? ended)(?=(?:January|February|March|April|May|June|July|August|September|October|November|December)\b)",r"\1 ",evidence,flags=re.I)
                annual_header=bool(re.search(r"\b(?:year ended|fiscal year ended|twelve months ended|(?:52|53)[ -]weeks?\s+ended)\b",evidence,re.I) or allow_common_share and re.search(r"\byears ended\b",evidence,re.I))
                quarter_header=bool(quarter_rx.search(evidence))
                if date_rx.search(evidence) and ((annual and annual_header and not quarter_header) or (not annual and quarter_header and not annual_header)):
                    values.append(value)
            if len(set(values))==1:candidates.append(values[0])
    # SEC-hosted investor presentations sometimes publish flattened slide text
    # in FONT tags rather than HTML tables. Require a literal consecutive
    # calendar-quarter heading list and exact GAAP diluted EPS row whose numeric
    # count matches column count. Only Dec31 calendar Q4 target allowed.
    if not annual and quarter_end.month==12 and quarter_end.day==31:
        class SlideText(HTMLParser):
            def __init__(self):super().__init__(convert_charrefs=True);self.active=False;self.items=[];self.buf=[]
            def handle_starttag(self,t,a):
                if t=="font" and not self.active:self.active=True;self.buf=[]
            def handle_data(self,v):
                if self.active:self.buf.append(v)
            def handle_endtag(self,t):
                if t=="font" and self.active:self.items.append(" ".join(" ".join(self.buf).split()));self.active=False
        slides=SlideText();slides.feed(raw.decode("utf-8",errors="replace"))
        head=re.compile(r"((?:Q[1-4]-20\d{2}\s+){2,8})YoY\b",re.I)
        row=re.compile(r"\bEPS attributable to common stockholders, diluted \(GAAP\)(?:\s*\(\d+\))*\s+((?:[-+]?\d+\.\d{2,4}\s+){2,8})[-+]?\d+(?:\.\d+)?%\s+",re.I)
        target=f"Q4-{quarter_end.year}"
        for slide in slides.items:
            heads=list(head.finditer(slide));rows=list(row.finditer(slide))
            if len(heads)!=1 or len(rows)!=1 or heads[0].end()>=rows[0].start():continue
            periods=heads[0].group(1).upper().split()
            values=rows[0].group(1).split()
            ords=[int(v[-4:])*4+int(v[1]) for v in periods]
            if len(periods)!=len(values) or target not in periods or len(set(periods))!=len(periods) or any(b-a!=1 for a,b in zip(ords,ords[1:])):continue
            value=parse_number(values[periods.index(target)])
            if value is not None:candidates.append(value)
    return candidates[0] if candidates and len(set(candidates))==1 else None
