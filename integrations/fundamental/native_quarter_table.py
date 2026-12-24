"""Explicit, source-backed native quarterly review (never generic valuation inputs)."""
import re,datetime as dt,hashlib
from decimal import Decimal,InvalidOperation
from reported_quarter_financials import ContextTables
from q4_exhibit_validation import expand
MAX_BYTES=8_000_000
ROWS={
'revenue':r'(?:total revenue|revenue|net sales)',
'gross':r'gross profit',
'operating':r'operating profit(?: \(loss\))?',
'consolidatedProfit':r'(?:net profit|profit(?: \(loss\))? after tax)',
'parentProfit':r'attributable to owners of parent',
'netInterest':r'net interest income',
'bankPreImpairmentRevenue':r'net operating income before change in expected credit losses and other credit impairment charges',
'bankNetOperatingIncome':r'net operating income',
'ordinaryParentHolderProfit':r'[–—-] ordinary shareholders of the parent company',
'issuerDilutedEPS':r'(?:earnings per share, diluted|diluted earnings per share)(?: \((?:in )?(?:€|[A-Z]{3})\))?'}
class NativeTables(ContextTables):
    def __init__(self):super().__init__();self.doc=[];self.skip=0;self.bad=set();self.hidden=None;self.blankLayout=False;self.blankTrailing={}
    def handle_starttag(self,t,a):
        attrs=dict(a)
        if self.hidden:
            if self.blankLayout:self.bad.add(len(self.tables))
            if self.hidden[0]==t:self.hidden[1]+=1
            return
        if t in ('script','style','noscript','ix:header','ix:hidden','template'):self.skip+=1
        if self.skip:return
        hidden=('hidden' in attrs or (attrs.get('aria-hidden') or '').casefold()=='true' or bool(re.search(r'(?:^|;)\s*(?:display\s*:\s*none|visibility\s*:\s*(?:hidden|collapse))\b',attrs.get('style') or '',re.I)))
        if hidden:
            if self.depth==1 and t=='td' and self.row is not None and self.table is not None and len(a)==2 and set(attrs)=={'colspan','style'} and re.fullmatch(r'[1-4]',attrs['colspan'] or '') and re.fullmatch(r'\s*display\s*:\s*none\s*;?\s*',attrs['style'] or '',re.I):
                self.blankLayout=True
                if not any(row and row[0][0]=='Segment Information' for row in self.table):
                    self.blankTrailing.setdefault(len(self.tables),{}).setdefault(len(self.table),[]).append(int(attrs['colspan']))
            elif self.depth:self.bad.add(len(self.tables))
            if t not in ('area','base','br','col','embed','hr','img','input','link','meta','param','source','track','wbr'):self.hidden=[t,1]
            return
        if self.depth==1 and t in ('td','th') and self.table is not None and len(self.table) in self.blankTrailing.get(len(self.tables),{}):self.bad.add(len(self.tables))
        if self.depth and t=='table':self.bad.add(len(self.tables))
        if t in ('td','th') and (attrs.get('rowspan','1')!='1' or not re.fullmatch(r'[1-9]\d?',attrs.get('colspan') or '1') or int(attrs.get('colspan') or '1')>64 or len(attrs)!=len(a)):
            self.bad.add(len(self.tables));a=[(k,v) for k,v in a if k not in ('rowspan','colspan')]
        super().handle_starttag(t,a)
    def handle_endtag(self,t):
        if self.hidden:
            if self.hidden[0]==t:
                self.hidden[1]-=1
                if not self.hidden[1]:self.hidden=None;self.blankLayout=False
            return
        if t in ('script','style','noscript','ix:header','ix:hidden','template') and self.skip:self.skip-=1;return
        if not self.skip:super().handle_endtag(t)
    def handle_data(self,d):
        if self.blankLayout and d.strip():self.bad.add(len(self.tables))
        if not self.skip and not self.hidden:
            self.doc.append(d)
            super().handle_data(d)

def _number(s,scale):
    v=s.strip().replace('−','-').replace('–','-')
    if v.startswith('(') and v.endswith(')'):v='-'+v[1:-1]
    if not re.fullmatch(r'-?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,6})?',v):return None
    try:v=Decimal(v.replace(',',''))*scale
    except InvalidOperation:return None
    return (int(v) if v==int(v) else float(v)) if abs(v)<10**16 else None

def _unit(v,doc):
    m=re.fullmatch(r'(€|[A-Z]{3}) millions?(?:, unless otherwise stated)?',v)
    if m and m[1] in {'€','USD','EUR','DKK','CAD','GBP','TWD','JPY','CHF','AUD','HKD','SGD','SEK','NOK','KRW','CNY','INR','BRL','MXN'}:return ('EUR' if m[1]=='€' else m[1],1_000_000,v)
    if v=='$m' and re.search(r'United States dollar millions/billions/trillions\. We report in US dollars\b',doc):return 'USD',1_000_000,'$m: United States dollar millions/billions/trillions. We report in US dollars'
    return None

def _header(grid,doc,filed):
    found=[]
    for i,r in enumerate(grid[:8]):
        q=[(j,re.fullmatch(r'Q([1-4]) (20\d\d)',v)) for j,v in enumerate(r)]
        q=[(j,int(m[1]),int(m[2])) for j,m in q if m]
        unit=_unit(r[0],doc) if r else None
        if unit and len(q)==2 and q[0][1]==q[1][1] and q[0][2]==q[1][2]+1 and filed.year-1<=q[0][2]<=filed.year:
            found.append((i+1,(q[0][0],q[1][0]),unit,tuple(r[j] for j,_,_ in q)))
        if i==0 or i+1>=len(grid):continue
        dates=[];invalid=False
        for j,v in enumerate(r):
            if j>=len(grid[i-1]) or grid[i-1][j]!='Quarter ended':continue
            try:d=dt.datetime.strptime(v,'%d %b %Y').date()
            except ValueError:invalid=True;break
            if d>filed:invalid=True;break
            dates.append((j,d))
        if invalid or len(dates)<2:continue
        a=max(dates,key=lambda p:p[1]);matches=[b for b in dates if b[1].year==a[1].year-1 and (b[1].month,b[1].day)==(a[1].month,a[1].day)]
        if len(matches)!=1 or sum(d==a[1] for _,d in dates)!=1 or not filed.year-1<=a[1].year<=filed.year:continue
        b=matches[0];cols=(a[0],b[0]);u=[_unit(grid[i+1][j],doc) if j<len(grid[i+1]) else None for j in cols]
        if u[0] and u[0]==u[1]:found.append((i+2,cols,u[0],tuple(r[j] for j in cols)))
    return found[0] if len(found)==1 else None

def _title(c,doc,identity):
    m=re.fullmatch(r'Primary Financial Statements of (.+) \(IFRS\) \(A\) Consolidated Income Statements \(A\.1\) Consolidated Income Statements [–—-] Quarter',c,re.I)
    if m:
        group=re.sub(r'\s+group$','',m[1],flags=re.I).casefold();base=re.sub(r'\s+(?:se|plc|ag|ltd|inc|corporation|corp|sa|a s)$','',identity)
        return group==base
    if re.fullmatch(r'APPENDIX 1: CONDENSED INCOME STATEMENT',c,re.I):return bool(re.search(r'condensed consolidated financial statements included in appendices 1\s*[-–]\s*\d+ .{0,100}prepared in accordance with IAS 34\b',doc,re.I))
    if re.fullmatch(r'Income statement results Summary consolidated income statement',c,re.I):return bool(re.search(r'Our reported results are prepared in accordance with International Financial Reporting Standards\b',doc,re.I))
    return False
def _statement_contexts(p):
    """Compose only the exact immediately preceding split layout captions."""
    contexts=list(p.contexts);witness={}
    if len(contexts)!=len(p.tables):return contexts,witness
    for i in range(2,len(p.tables)):
        if contexts[i] or contexts[i-1] or i-1 in p.bad or i-2 in p.bad:continue
        a,b=p.tables[i-2:i]
        if len(a)!=1 or len(b)!=1 or any(s!=1 for r in (a[0],b[0]) for _,s in r):continue
        if [v for v,_ in a[0] if v]!=['(A)','Consolidated Income Statements']:continue
        if [v for v,_ in b[0] if v]!=['(A.1)','Consolidated Income Statements – Quarter']:continue
        contexts[i]=contexts[i-2]+' (A) Consolidated Income Statements (A.1) Consolidated Income Statements – Quarter'
        witness[i]=[i-2,i-1]
    return contexts,witness

def _uniform_quarter_table(table,doc,blank_trailing):
    """Uniform physical cell compression, not cross-span numerical inference."""
    found=[]
    for j,row in enumerate(table[:8]):
        if not row or not _unit(row[0][0],doc):continue
        if sum(bool(re.fullmatch(r'Q[1-4] 20\d\d',v)) for v,_ in row)!=2:continue
        spans={s for _,s in row}
        if len(spans)!=1 or next(iter(spans)) not in (2,3,4):continue
        found.append((j,len(row),next(iter(spans))))
    if len(found)!=1:return None
    h,width,span=found[0]
    cut=next((j for j,row in enumerate(table[h+1:],h+1) if row and row[0][0]=='Segment Information'),None)
    if cut is None:return None
    hidden=blank_trailing.get(h,[])
    if blank_trailing and (not hidden or any(s!=span for s in hidden) or any(blank_trailing.get(j,[])!=hidden for j in range(cut+1))):return None
    result=[]
    for j,row in enumerate(table[:cut+1]):
        if j<h and all(not v for v,_ in row) and sum(s for _,s in row)==width*span:
            result.append([('',1)]*width);continue
        if len(row)!=width or any(s!=span for _,s in row):return None
        result.append([(v,1) for v,_ in row])
    return result,span

def native_quarter(raw,*,filing,cik,issuer,ticker):
    """Verified same-accession metadata supplied by bounded discovery; no network."""
    if not isinstance(raw,bytes) or not 1<=len(raw)<=MAX_BYTES:return None
    try:
        url=filing['url'];acc=filing['accession'];filed=dt.date.fromisoformat(filing['filed']);metadata=dt.date.fromisoformat(filing['reportDate']);kind=filing['kind']
        name=url.rsplit('/',1)[-1]
        if metadata>filed or not isinstance(ticker,str) or not re.fullmatch(r'[A-Z0-9.-]{1,12}',ticker) or not isinstance(issuer,str):return None
        if not re.fullmatch(r'\d{10}-\d{2}-\d{6}',acc) or not re.fullmatch(r'[A-Za-z0-9_.-]+\.(?:htm|html)',name,re.I) or url!=f'https://www.sec.gov/Archives/edgar/data/{int(cik)}/{acc.replace("-","")}/{name}':return None
        p=NativeTables();p.feed(raw.decode('utf-8-sig','strict'));p.close()
        doc=' '.join(' '.join(p.doc).split());prefix=doc[:12000]
    except (UnicodeError,ValueError,TypeError,KeyError,AttributeError):return None
    if kind not in ('primary','exhibit') or not re.match(r'^'+('6-K' if kind=='primary' else r'EX-99\.1')+r'\s+\d+\s+'+re.escape(name)+r'\b',prefix,re.I):return None
    tokens=lambda x:' '.join(re.findall(r'[a-z0-9]+',x.casefold()))
    identity=tokens(issuer)
    if len(identity)<5 or len(identity.split())<2 or not re.search(r'\b'+re.escape(identity)+r'\b',tokens(prefix[:3000 if kind=='exhibit' else 1200])) or kind=='primary' and not re.search(r'\bFORM 6-K\b',prefix,re.I):return None
    contexts,heading_proofs=_statement_contexts(p)
    if p.hidden or p.skip or len(p.tables)!=len(contexts) or sum(_title(c,doc,identity) for c in contexts)!=1:return None
    results=[]
    for i,table in enumerate(p.tables):
        c=contexts[i]
        if i in p.bad or not _title(c,doc,identity):continue
        grid=[expand(row) for row in table]
        h=_header(grid,doc,filed);span=1;trailing=p.blankTrailing.get(i,{})
        if h and trailing:continue
        if not h:
            normalized=_uniform_quarter_table(table,doc,trailing)
            if not normalized:continue
            table,span=normalized;grid=[expand(row) for row in table]
            h=_header(grid,doc,filed)
        if not h:continue
        start,cols,(currency,scale,currencyEvidence),periods=h; fields={};bad=False;tax=False
        if periods[0].startswith('Q') and not re.search(r'\b'+re.escape(periods[0])+r'\b',prefix):continue
        if filing.get('printedQuarter') is not None:
            ordinal=filing['printedQuarter'];q={'first':'Q1','second':'Q2','third':'Q3','fourth':'Q4'}.get(ordinal)
            try:d=dt.date.fromisoformat(filing['statementEnd'])
            except (ValueError,TypeError,KeyError):continue
            printed=f'{d.strftime("%B")} {d.day}, {d.year}'
            if not q or not periods[0].startswith(q+' ') or d>filed or not re.search(r'\b'+re.escape(ordinal+' quarter ended '+printed)+r'\b',doc,re.I):continue
        for j,row in enumerate(grid[start:],start):
            if not row:continue
            label=row[0]
            if re.fullmatch(r'Segment Information',label,re.I):break
            if re.search(r'\b(?:non[-– ]IFRS|non[-– ]GAAP|adjusted|constant currency|pro forma)\b',label,re.I):bad=True;break
            if re.fullmatch(r'(?:income )?tax(?:es| expense)',label,re.I):tax=True
            key=next((k for k,rx in ROWS.items() if re.fullmatch(rx,re.sub(r'(?<=[A-Za-z)])\d{1,2}$','',label),re.I)),None)
            if not key:
                if not fields and any(x<len(row) and re.search(r'(?:%|\bpercent(?:age)?\b|\bchange\b|\badjusted\b|\bconstant currency\b|\bnon[-– ](?:IFRS|GAAP)\b)',row[x],re.I) for x in cols):bad=True;break
                continue
            spans=[span for _,span in table[j] for _ in range(span)]
            if len(row)!=len(grid[start-1]) or max(cols)>=len(row) or any(spans[x]!=1 for x in cols):bad=True;break
            if key=='issuerDilutedEPS':
                explicit=re.search(r'\((?:in )?(€|[A-Z]{3})\)\d*$',label)
                if explicit:
                    if ('EUR' if explicit[1]=='€' else explicit[1])!=currency:bad=True;break
                elif j<1 or not all(x<len(grid[j-1]) and grid[j-1][x]=='$' for x in cols) and not (j>=2 and all(x<len(grid[j-2]) and grid[j-2][x]=='$' for x in cols)):
                    bad=True;break
            values=[_number(row[x],1 if key=='issuerDilutedEPS' else scale) for x in cols]
            if None in values:bad=True;break
            v=dict(label=label,values=values,raw=[row[x] for x in cols],unit=currency+('/reported share' if key=='issuerDilutedEPS' else ''),rowIndices=[j])
            if key in fields:
                if key!='consolidatedProfit' or fields[key]['values']!=values:bad=True;break
                fields[key]['rowIndices'].append(j)
            else:fields[key]=v
        required={'operating','consolidatedProfit','issuerDilutedEPS'}
        scope={'revenue','gross'} if 'revenue' in fields else {'netInterest','bankPreImpairmentRevenue','bankNetOperatingIncome','ordinaryParentHolderProfit'}
        if not bad and tax and required|scope<=fields.keys() and not ('revenue' in fields and any(k.startswith('bank') for k in fields)):results.append(dict(tableIndex=i,title=c,periods=periods,columnIndices=tuple(x*span for x in cols),currency=currency,currencyEvidence=currencyEvidence,fields=fields,**({'headerCellSpan':span,'blankTrailingCellCount':len(trailing.get(start-1,[]))} if span>1 else {}),**({'headingTableIndices':heading_proofs[i]} if i in heading_proofs else {})))
    if len(results)!=1:return None
    return dict(results[0],ticker=ticker,cik=int(cik),source=url,sourceKind=kind,accession=acc,metadataReportDate=metadata.isoformat(),filed=filed.isoformat(),sha256=hashlib.sha256(raw).hexdigest(),scope='issuer-reported native quarter statement; no generic or ADR conversion')

def quarterly_statement_exhibit(primary,target,submissions,cik):
    """Narrow translated-name 6-K wrapper with explicit attached quarterly statement."""
    if not isinstance(primary,bytes) or not 0<len(primary)<=2_000_000:return None
    from foreign_issuer_evidence import text
    from exhibit_discovery import parse_primary_anchors,official_exhibit_url
    import datetime as dt,re
    t=text(primary)
    name=submissions.get('name')
    if not t or not isinstance(name,str) or len(name.split())<2:return None
    if not re.match(r'^6-K\s+\d+\s+'+re.escape(target['primary'])+r'\s+FORM 6-K\b',t,re.I):return None
    date=r'([A-Za-z]+ \d{1,2}, 20\d{2})'
    m=re.search(r'\b'+re.escape(name)+r'\s+FORM 6-K\s+On '+date+r',\s*'+re.escape(name)+r'\s*,.{0,90}?\bfiled a quarterly statement\b.{0,150}?\bfor the (first|second|third|fourth) quarter ended '+date+r'.{0,120}?\bThe Quarterly Statement is attached as Exhibit 99\.1 hereto and incorporated by reference herein\.',t[:2500],re.I)
    if not m:return None
    try:
        filed=dt.date.fromisoformat(target['filed']);announced=dt.datetime.strptime(m[1],'%B %d, %Y').date();end=dt.datetime.strptime(m[3],'%B %d, %Y').date()
    except (ValueError,KeyError):return None
    if not end<=announced<=filed:return None
    p=parse_primary_anchors(primary,strict=True,limit=2_000_000)
    if p is None:return None
    url=official_exhibit_url(primary,cik,target['accession'],target['primary'],_parsed=p)
    if not url:return None
    rows={tuple(cells) for cells,links in p.parser.rows if cells and re.fullmatch(r'(?:Exhibit\s+)?99\.1',next((v.strip() for v in cells if v.strip()),''),re.I)}
    if len(rows)!=1:return None
    options=[re.fullmatch(r'Quarterly Statement dated '+date,v.strip(),re.I) for v in next(iter(rows))]
    options=[v for v in options if v]
    if len(options)!=1:return None
    try:statement=dt.datetime.strptime(options[0][1],'%B %d, %Y').date()
    except ValueError:return None
    if not end<=statement<=announced:return None
    return dict(url=url,kind='exhibit',accession=target['accession'],filed=target['filed'],reportDate=target['reportDate'],printedQuarter=m[2].lower(),statementEnd=end.isoformat(),statementDate=statement.isoformat())
